import { whilePageActive } from "@/lib/connectivity/connectivity";
import { useEffect, useRef, useState } from "react";
import { resolveStreamRevealIntervalMs } from "./mobile-dock-policy";
import {
  STREAM_DEFAULT_VELOCITY_CHARS_PER_MS,
  STREAM_MIN_VELOCITY_CHARS_PER_MS,
  computeStreamFadeDurationMs,
  computeStreamFadeFloor,
  updateStreamVelocity,
  type StreamVelocitySample,
} from "./stream-reveal-chunks";

/* A reply being written arrives in bursts: a frame carries whatever the Agent
   wrote since the last one, a few words or a whole paragraph at once. Instead
   of snapping each burst or sprinting through it and freezing until the next
   packet, we track the real incoming token velocity (EWMA `chars/ms`) and drain
   with a sub-character fractional accumulator locked to that true speed (only
   gently accelerating when a large backlog builds up). Newly emerging segments
   at the reveal frontier receive a velocity-coupled GPU `opacity: 0 -> 1` fade.

   Because Channels carry an inline collaborative caret at the writing tip,
   `useSmoothStreamState` also reports `advancing`: true while characters are
   actively emerging (plus a brief grace window across consecutive 80–120ms
   network bursts) so the caret stays steady while moving instead of strobing. */

/** About how long a large burst backlog takes to catch up so display never lags far behind. */
export const STREAM_DRAIN_MS = 240;
/** A frame further apart than this (a hidden tab) is counted as this long, so nothing leaps. */
const STREAM_LONGEST_FRAME_MS = 64;
/** Keep the caret solid across consecutive network frames so it never strobes while writing. */
export const STREAM_TYPING_GRACE_MS = 200;
/** Max lookahead/lookbehind when avoiding a mid-URL markdown link flash. */
const LINK_DESTINATION_LOOKAHEAD = 512;
/** When backlog stays within this many milliseconds of true velocity, glide at true velocity. */
const VELOCITY_HORIZON_MS = 280;

export type StreamReveal = Readonly<{ target: string; shown: number }>;
export type SmoothStreamState = Readonly<{
  text: string | undefined;
  advancing: boolean;
  /** Velocity-coupled opacity fade duration (`ms`) for emerging frontier chunks. */
  fadeDurationMs?: number;
  /** UTF-16 offset floor below which already-settled text renders without fade spans. */
  fadeFloorOffset?: number;
}>;

/** Where `shown` may stop in `text` without splitting a surrogate pair. */
function atCharBoundary(text: string, shown: number): number {
  if (shown <= 0 || shown >= text.length) return Math.max(0, Math.min(shown, text.length));
  const code = text.charCodeAt(shown);
  return code >= 0xdc00 && code <= 0xdfff ? shown + 1 : shown;
}

/**
 * Adjusts `shown` so the caret never pauses mid-surrogate, mid-double-delimiter
 * (`**`, `__`, `~~`), or mid-link-destination (`](https://...)`) when the
 * closing token is already buffered in `text`.
 */
export function atSafeRevealBoundary(text: string, rawShown: number): number {
  let shown = atCharBoundary(text, rawShown);
  if (shown <= 0 || shown >= text.length) return shown;

  // Never split a paired delimiter (`**`, `__`, `~~`) in half.
  const prev = text.charCodeAt(shown - 1);
  const curr = text.charCodeAt(shown);
  if ((prev === 42 /* * */ || prev === 95 /* _ */ || prev === 126 /* ~ */) && curr === prev) {
    shown = atCharBoundary(text, shown + 1);
  }
  if (shown >= text.length) return shown;

  // If `shown` landed inside a buffered GFM task prefix (`- [ ] ` / `- [x] `), step past it
  // so raw `[x` never flashes before rendering as a checklist step.
  const lineStart = text.lastIndexOf("\n", shown - 1) + 1;
  const lineOffset = shown - lineStart;
  if (lineOffset > 0 && lineOffset < 8) {
    const taskPrefix = /^[ \t]{0,3}[-*+][ \t]+\[[ xX]\][ \t]/u.exec(text.slice(lineStart, Math.min(text.length, lineStart + 12)));
    if (taskPrefix && lineOffset < taskPrefix[0].length) {
      shown = atCharBoundary(text, lineStart + taskPrefix[0].length);
    }
  }
  if (shown >= text.length) return shown;

  // Never pause right between `]` and `(` of a buffered Markdown link (`[label](...`),
  // so `[label]` never flashes for one frame before entering the pending/closed link.
  if (text.charCodeAt(shown - 1) === 93 /* ] */ && text.charCodeAt(shown) === 40 /* ( */) {
    shown = atCharBoundary(text, shown + 1);
  }
  if (shown >= text.length) return shown;

  // If `shown` landed inside a buffered Markdown link destination `](url)`, step past
  // the matching `)` (accounting for balanced nested parentheses inside the URL).
  const lookbackStart = Math.max(0, shown - LINK_DESTINATION_LOOKAHEAD);
  const opener = text.lastIndexOf("](", shown - 1);
  if (opener >= lookbackStart) {
    let depth = 1;
    let aborted = false;
    for (let i = opener + 2; i < shown; i += 1) {
      const code = text.charCodeAt(i);
      if (code === 10 /* \n */ || code === 13 /* \r */) {
        aborted = true;
        break;
      }
      if (code === 40 /* ( */) depth += 1;
      else if (code === 41 /* ) */) {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    if (!aborted && depth > 0) {
      const closeLimit = Math.min(text.length, shown + LINK_DESTINATION_LOOKAHEAD);
      for (let i = shown; i < closeLimit; i += 1) {
        const code = text.charCodeAt(i);
        if (code === 10 /* \n */ || code === 13 /* \r */) break;
        if (code === 40 /* ( */) depth += 1;
        else if (code === 41 /* ) */) {
          depth -= 1;
          if (depth === 0) {
            shown = atCharBoundary(text, i + 1);
            break;
          }
        }
      }
    }
  }

  return shown;
}

/**
 * The reveal once `next` has arrived. Words appended keep what was shown; a
 * text that does not continue what was shown (head-clipped or rewritten
 * shorter) never collapses non-empty prose back to `""` on the first frame.
 */
export function retargetStreamReveal(reveal: StreamReveal, next: string): StreamReveal {
  if (next === reveal.target) return reveal;
  if (next.startsWith(reveal.target.slice(0, reveal.shown))) {
    return { target: next, shown: Math.min(reveal.shown, next.length) };
  }
  const behind = reveal.target.length - reveal.shown;
  const nextShown = Math.min(next.length, Math.max(reveal.shown, next.length - behind));
  return { target: next, shown: atCharBoundary(next, nextShown) };
}

export interface VelocityAdvanceResult {
  readonly reveal: StreamReveal;
  readonly carry: number;
}

/**
 * Velocity-locked sub-character reveal advancement:
 * glides at the model's real EWMA output speed (`velocityCharsPerMs`) using a
 * fractional accumulator (`carry`) so 60Hz/120Hz displays never sprint-and-freeze
 * on small network bursts, while smoothly accelerating to `backlog / STREAM_DRAIN_MS`
 * whenever a large burst arrives so display never falls far behind.
 */
export function advanceStreamRevealWithVelocity(
  reveal: StreamReveal,
  elapsedMs: number,
  velocityCharsPerMs: number | undefined,
  carry = 0,
  longestFrameMs = STREAM_LONGEST_FRAME_MS,
): VelocityAdvanceResult {
  const backlog = reveal.target.length - reveal.shown;
  if (backlog <= 0) return { reveal, carry: 0 };
  const elapsed = Math.min(Math.max(elapsedMs, 0), longestFrameMs);
  const baseVelocity = Math.max(
    STREAM_MIN_VELOCITY_CHARS_PER_MS,
    velocityCharsPerMs ?? STREAM_DEFAULT_VELOCITY_CHARS_PER_MS,
  );
  // Glide ~6% above measured velocity to drain intra-burst buffering cleanly,
  // and blend up to catch-up rate whenever backlog exceeds VELOCITY_HORIZON_MS.
  const velocityPace = baseVelocity * 1.06;
  const catchUpPace = backlog / STREAM_DRAIN_MS;
  const effectiveRate = backlog > velocityPace * VELOCITY_HORIZON_MS
    ? Math.max(velocityPace, catchUpPace)
    : velocityPace;
  const totalBudget = Math.max(0, carry) + effectiveRate * elapsed;
  const wholeChars = Math.floor(totalBudget);
  if (wholeChars < 1) {
    return { reveal, carry: totalBudget };
  }
  const nextCarry = totalBudget - wholeChars;
  const nextShown = atSafeRevealBoundary(
    reveal.target,
    Math.min(reveal.target.length, reveal.shown + wholeChars),
  );
  return {
    reveal: { target: reveal.target, shown: nextShown },
    carry: nextShown >= reveal.target.length ? 0 : nextCarry,
  };
}

const IDLE_SMOOTH_STREAM_STATE: SmoothStreamState = {
  text: undefined,
  advancing: false,
};

const reducedMotionByWindow = new WeakMap<Window, { matches: boolean }>();

function motionReduced(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  let entry = reducedMotionByWindow.get(window);
  if (!entry) {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    entry = { matches: query.matches };
    reducedMotionByWindow.set(window, entry);
    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", (event: MediaQueryListEvent) => {
        entry!.matches = event.matches;
      });
    }
  }
  return entry.matches;
}

/**
 * Pure monotonic reveal reconciliation across streaming deltas and the
 * `streaming -> persisted` checkpoint handoff:
 * - Static non-streaming text (`!active && !prev`) stays idle (`null`) with zero animation.
 * - While `active`, keeps already-revealed characters and paces only newly arrived suffix.
 * - When `active` flips to `false` on persist, smoothly drains any remaining buffered
 *   suffix to `target.length` before returning `null` instead of snapping or replaying.
 */
export function reconcileSmoothStreamTarget(
  prev: StreamReveal | null,
  text: string | undefined,
  active: boolean,
  reduced: boolean,
): StreamReveal | null {
  // A marker or whitespace alone must not start pacing before the first words.
  if (text === undefined || reduced || (active && !text.trimStart())) return null;
  if (!active) {
    if (!prev) return null;
    // Once persisted, a non-prefix rewrite (e.g. voice goodbye substitution or
    // shortened revision) paints immediately in full rather than rewinding.
    if (!text.startsWith(prev.target.slice(0, prev.shown))) return null;
    const next = retargetStreamReveal(prev, text);
    return next.shown < next.target.length ? next : null;
  }
  if (!prev) return { target: text, shown: text.length };
  return retargetStreamReveal(prev, text);
}

/**
 * Runs `step` once, either on the next display frame (`intervalMs` 0) or after
 * `intervalMs` on mobile shells, so a phone streaming a reply wakes at the
 * policy's 10 Hz instead of at 60-120 Hz. Returns how to call it off.
 */
export function scheduleRevealStep(intervalMs: number, step: (now: number) => void): () => void {
  if (intervalMs > 0 || typeof requestAnimationFrame !== "function") {
    const timer = setTimeout(() => step(performance.now()), Math.max(intervalMs, 16));
    return () => clearTimeout(timer);
  }
  const frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}

/**
 * Smoothly paces live-streaming text locked to the model's real incoming token
 * velocity and drains monotonically through the `streaming -> persisted` boundary
 * so prose emerges with a liquid opacity frontier and never jumps or replays.
 */
export function useSmoothStreamState(text: string | undefined, active = true): SmoothStreamState {
  const revealRef = useRef<StreamReveal | null>(null);
  const velocityRef = useRef<StreamVelocitySample | null>(null);
  const carryRef = useRef(0);
  const originRef = useRef<number | null>(null);
  const [typingGrace, setTypingGrace] = useState(false);
  const [, setFrame] = useState(0);

  const reduced = text === undefined ? false : motionReduced();
  const prevReveal = revealRef.current;
  const nextReveal = reconcileSmoothStreamTarget(prevReveal, text, active, reduced);

  if (!nextReveal) {
    velocityRef.current = null;
    carryRef.current = 0;
    originRef.current = null;
  } else {
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (!prevReveal) {
      // Paint the first words at full opacity. Only later additions fade in.
      originRef.current = nextReveal.shown;
      velocityRef.current = updateStreamVelocity(null, nextReveal.target.length, nowMs);
      carryRef.current = 0;
    } else if (nextReveal.target.length > prevReveal.target.length) {
      velocityRef.current = updateStreamVelocity(
        velocityRef.current,
        nextReveal.target.length - prevReveal.target.length,
        nowMs,
      );
    }
  }
  revealRef.current = nextReveal;

  const reveal = revealRef.current;
  const behind = reveal ? reveal.target.length - reveal.shown : 0;

  useEffect(() => {
    if (reduced || behind <= 0) return;
    setTypingGrace(true);
    const intervalMs = resolveStreamRevealIntervalMs();
    // A 100 ms mobile step must count as 100 ms, or the reveal would lag the stream.
    const longestFrameMs = Math.max(STREAM_LONGEST_FRAME_MS, intervalMs * 2);
    // New packets replace the target in the ref. Restarting the timer on
    // each packet starves the reveal when packets arrive faster than 100 ms.
    return whilePageActive(() => {
      let last = performance.now();
      let cancel = scheduleRevealStep(intervalMs, function step(now) {
        const current = revealRef.current;
        if (!current || current.shown >= current.target.length) return;
        const { reveal: advanced, carry } = advanceStreamRevealWithVelocity(
          current,
          now - last,
          velocityRef.current?.velocity,
          carryRef.current,
          longestFrameMs,
        );
        last = now;
        carryRef.current = carry;
        revealRef.current = advanced;
        if (advanced.shown !== current.shown) {
          setFrame((count) => count + 1);
        }
        // Cleanup cancels the next tick after a drained render. If a new
        // packet joins that same render the clock must remain scheduled.
        cancel = scheduleRevealStep(intervalMs, step);
      });
      return () => cancel();
    });
  }, [reduced, behind > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // Release solid-caret typing grace shortly after the buffer drains so a real
  // pause lets the caret breathe calmly again.
  useEffect(() => {
    if (!typingGrace) return;
    if (!active && behind === 0) {
      setTypingGrace(false);
      return;
    }
    if (behind > 0) return;
    const timer = window.setTimeout(() => {
      setTypingGrace(false);
    }, STREAM_TYPING_GRACE_MS);
    return () => window.clearTimeout(timer);
  }, [active, typingGrace, behind > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!reveal) return IDLE_SMOOTH_STREAM_STATE;
  const advancing = !reduced && (behind > 0 || (active && typingGrace));
  const originOffset = originRef.current ?? reveal.shown;
  return {
    text: reveal.target.slice(0, reveal.shown),
    advancing,
    ...(active || behind > 0
      ? {
          fadeDurationMs: computeStreamFadeDurationMs(velocityRef.current?.velocity),
          fadeFloorOffset: computeStreamFadeFloor(reveal.shown, originOffset),
        }
      : {}),
  };
}
