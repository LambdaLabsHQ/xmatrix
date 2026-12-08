import { useEffect, useRef, useState } from "react";

/* A reply being written arrives in bursts: a frame carries whatever the Agent
   wrote since the last one, a few words or a whole paragraph at once, and the
   row drew each burst in the frame it came. The words now come out at an even
   pace instead (user 2026-12-02: "把流式的那个东西做丝滑就可以了"): each
   animation frame shows a little more of what has arrived, fast enough that
   what is still to show is gone in about STREAM_DRAIN_MS, never slower than
   STREAM_MIN_CHARS_PER_MS, so the pace follows the Agent's own and the words
   never lag far behind it.

   Because Channels carry an inline collaborative caret at the writing tip,
   `useSmoothStreamState` also reports:
   - `advancing`: true while characters are actively emerging (plus a brief
     grace window across consecutive 80–120ms network bursts) so the caret
     stays steady while moving instead of strobing.
   - `frontierChunks`: recent monotonic reveal spans so newly written words
     emerge softly (`opacity: 0.32 → 1`) directly from the caret's left edge
     without leaving a blank gap behind the cursor or replaying on old text. */

/** About how long what has arrived and is not shown yet takes to come out. */
export const STREAM_DRAIN_MS = 240;
/** The slowest the words come out, per ms: a short burst still reads as typing, not as a crawl. */
export const STREAM_MIN_CHARS_PER_MS = 0.1;
/** A frame further apart than this (a hidden tab) is counted as this long, so nothing leaps. */
const STREAM_LONGEST_FRAME_MS = 64;
/** Keep the caret solid across consecutive network frames so it never strobes while writing. */
export const STREAM_TYPING_GRACE_MS = 200;
/** Group reveal frames into short buckets so the frontier stays <= a handful of spans. */
const STREAM_FRONTIER_BUCKET_MS = 55;
/** How long a freshly revealed frontier span takes to settle before it can compact into plain text. */
const STREAM_FRONTIER_SETTLE_MS = 180;
/** Hard cap on retained frontier buckets inside a single unbroken paragraph. */
const STREAM_FRONTIER_MAX_CHUNKS = 24;
/** Max lookahead/lookbehind when avoiding a mid-URL markdown link flash. */
const LINK_DESTINATION_LOOKAHEAD = 140;

export type StreamReveal = Readonly<{ target: string; shown: number }>;
type StreamFrontierChunk = Readonly<{ start: number; end: number; bornAt: number }>;
export type SmoothStreamState = Readonly<{
  text: string | undefined;
  advancing: boolean;
  frontierChunks: readonly StreamFrontierChunk[];
}>;

const NO_FRONTIER_CHUNKS: readonly StreamFrontierChunk[] = [];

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

  // If `shown` landed inside a buffered Markdown link destination `](url)`, step past `)`.
  const lookbackStart = Math.max(0, shown - LINK_DESTINATION_LOOKAHEAD);
  const opener = text.lastIndexOf("](", shown - 1);
  if (opener >= lookbackStart) {
    const between = text.slice(opener + 2, shown);
    if (!between.includes(")") && !between.includes("\n")) {
      const closeLimit = Math.min(text.length, shown + LINK_DESTINATION_LOOKAHEAD);
      const close = text.indexOf(")", shown);
      if (close !== -1 && close < closeLimit) {
        const rest = text.slice(shown, close);
        if (!rest.includes("\n")) {
          shown = atCharBoundary(text, close + 1);
        }
      }
    }
  }

  return shown;
}

/**
 * The reveal once `next` has arrived. Words appended keep what was shown; a
 * text that does not continue what was shown (its start clipped, or
 * rewritten) keeps only how far behind the reveal was.
 */
export function retargetStreamReveal(reveal: StreamReveal, next: string): StreamReveal {
  if (next === reveal.target) return reveal;
  if (next.startsWith(reveal.target.slice(0, reveal.shown))) {
    return { target: next, shown: Math.min(reveal.shown, next.length) };
  }
  const behind = reveal.target.length - reveal.shown;
  return { target: next, shown: atCharBoundary(next, Math.max(0, next.length - behind)) };
}

/** The reveal `elapsedMs` later. */
export function advanceStreamReveal(reveal: StreamReveal, elapsedMs: number): StreamReveal {
  const backlog = reveal.target.length - reveal.shown;
  if (backlog <= 0) return reveal;
  const elapsed = Math.min(Math.max(elapsedMs, 0), STREAM_LONGEST_FRAME_MS);
  const rate = Math.max(STREAM_MIN_CHARS_PER_MS, backlog / STREAM_DRAIN_MS);
  const step = Math.max(1, Math.round(rate * elapsed));
  const nextShown = atSafeRevealBoundary(reveal.target, Math.min(reveal.target.length, reveal.shown + step));
  return { target: reveal.target, shown: nextShown };
}

/**
 * Appends or extends the monotonic frontier chunk ring for newly revealed
 * characters `[prevShown, nextShown)` without mutating indices of still-fading chunks.
 */
export function recordFrontierAdvance(
  chunks: readonly StreamFrontierChunk[],
  prevShown: number,
  nextShown: number,
  now: number,
): readonly StreamFrontierChunk[] {
  if (nextShown <= prevShown) return chunks;
  let next = chunks;
  // Compact only when all retained chunks have already settled (or the cap is hit)
  // so an actively animating span never shifts element index mid-fade.
  if (next.length > 0 && now - next[next.length - 1]!.bornAt >= STREAM_FRONTIER_SETTLE_MS) {
    next = NO_FRONTIER_CHUNKS;
  } else if (next.length >= STREAM_FRONTIER_MAX_CHUNKS) {
    const firstActive = next.findIndex((c) => now - c.bornAt < STREAM_FRONTIER_SETTLE_MS);
    next = firstActive === -1 ? NO_FRONTIER_CHUNKS : next.slice(firstActive);
  }

  const last = next[next.length - 1];
  if (last && last.end === prevShown && now - last.bornAt < STREAM_FRONTIER_BUCKET_MS) {
    const updated = next.slice(0, -1);
    updated.push({ start: last.start, end: nextShown, bornAt: last.bornAt });
    return updated;
  }
  return [...next, { start: prevShown, end: nextShown, bornAt: now }];
}

const IDLE_SMOOTH_STREAM_STATE: SmoothStreamState = {
  text: undefined,
  advancing: false,
  frontierChunks: NO_FRONTIER_CHUNKS,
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
  if (text === undefined || reduced) return null;
  if (!active) {
    if (!prev) return null;
    const next = retargetStreamReveal(prev, text);
    return next.shown < next.target.length ? next : null;
  }
  if (!prev) return { target: text, shown: text.length };
  return retargetStreamReveal(prev, text);
}

/**
 * Smoothly paces live-streaming text and drains monotonically through the
 * `streaming -> persisted` checkpoint boundary so prose never jumps or replays.
 */
export function useSmoothStreamState(text: string | undefined, active = true): SmoothStreamState {
  const revealRef = useRef<StreamReveal | null>(null);
  const frontierRef = useRef<readonly StreamFrontierChunk[]>(NO_FRONTIER_CHUNKS);
  const [typingGrace, setTypingGrace] = useState(false);
  const [, setFrame] = useState(0);

  const reduced = text === undefined ? false : motionReduced();
  const prev = revealRef.current;
  const next = reconcileSmoothStreamTarget(prev, text, active, reduced);
  if (!next) {
    revealRef.current = null;
    frontierRef.current = NO_FRONTIER_CHUNKS;
  } else {
    if (prev && !text!.startsWith(prev.target.slice(0, prev.shown))) {
      frontierRef.current = NO_FRONTIER_CHUNKS;
    }
    revealRef.current = next;
  }

  const reveal = revealRef.current;
  const behind = reveal ? reveal.target.length - reveal.shown : 0;

  useEffect(() => {
    if (reduced || behind <= 0 || typeof requestAnimationFrame !== "function") return;
    setTypingGrace(true);
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const current = revealRef.current;
      if (!current) return;
      const advanced = advanceStreamReveal(current, now - last);
      last = now;
      if (advanced.shown > current.shown) {
        frontierRef.current = recordFrontierAdvance(frontierRef.current, current.shown, advanced.shown, now);
      }
      revealRef.current = advanced;
      setFrame((count) => count + 1);
      if (advanced.shown < advanced.target.length) {
        frame = requestAnimationFrame(step);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [reduced, behind > 0, reveal?.target]); // eslint-disable-line react-hooks/exhaustive-deps

  // Release solid-caret typing grace shortly after the buffer drains so a real
  // pause lets the caret breathe calmly again, and compact settled frontier chunks.
  useEffect(() => {
    if (!typingGrace) return;
    if (!active && behind === 0) {
      frontierRef.current = NO_FRONTIER_CHUNKS;
      setTypingGrace(false);
      return;
    }
    if (behind > 0) return;
    const timer = window.setTimeout(() => {
      frontierRef.current = NO_FRONTIER_CHUNKS;
      setTypingGrace(false);
    }, STREAM_TYPING_GRACE_MS);
    return () => window.clearTimeout(timer);
  }, [active, typingGrace, behind > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!reveal) return IDLE_SMOOTH_STREAM_STATE;
  return {
    text: reveal.target.slice(0, reveal.shown),
    advancing: !reduced && (behind > 0 || (active && typingGrace)),
    frontierChunks: reduced ? NO_FRONTIER_CHUNKS : frontierRef.current,
  };
}
