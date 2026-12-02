import { useEffect, useRef, useState } from "react";

/* A reply being written arrives in bursts: a frame carries whatever the Agent
   wrote since the last one, a few words or a whole paragraph at once, and the
   row drew each burst in the frame it came. The words now come out at an even
   pace instead (user 2026-12-02: "把流式的那个东西做丝滑就可以了"): each
   animation frame shows a little more of what has arrived, fast enough that
   what is still to show is gone in about STREAM_DRAIN_MS, never slower than
   STREAM_MIN_CHARS_PER_MS, so the pace follows the Agent's own and the words
   never lag far behind it. */

/** About how long what has arrived and is not shown yet takes to come out. */
export const STREAM_DRAIN_MS = 360;
/** The slowest the words come out, per ms: a short burst still reads as typing, not as a crawl. */
export const STREAM_MIN_CHARS_PER_MS = 0.06;
/** A frame further apart than this (a hidden tab) is counted as this long, so nothing leaps. */
const STREAM_LONGEST_FRAME_MS = 64;

export type StreamReveal = Readonly<{ target: string; shown: number }>;

/** Where `shown` may stop in `text` without splitting a surrogate pair. */
function atCharBoundary(text: string, shown: number): number {
  if (shown <= 0 || shown >= text.length) return Math.max(0, Math.min(shown, text.length));
  const code = text.charCodeAt(shown);
  return code >= 0xdc00 && code <= 0xdfff ? shown + 1 : shown;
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
  return { target: reveal.target, shown: atCharBoundary(reveal.target, Math.min(reveal.target.length, reveal.shown + step)) };
}

function motionReduced(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * `text` as it comes out evenly. Words already there when the row first draws
 * them (opening a conversation mid-reply, scrolling back to it) are shown at
 * once; only what arrives while it is drawn comes out over time.
 */
export function useSmoothStreamText(text: string | undefined): string | undefined {
  const revealRef = useRef<StreamReveal | null>(null);
  const [, setFrame] = useState(0);
  if (text === undefined) revealRef.current = null;
  else if (!revealRef.current || motionReduced()) revealRef.current = { target: text, shown: text.length };
  else revealRef.current = retargetStreamReveal(revealRef.current, text);
  const reveal = revealRef.current;
  const behind = reveal ? reveal.target.length - reveal.shown : 0;

  useEffect(() => {
    if (behind <= 0 || typeof requestAnimationFrame !== "function") return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const current = revealRef.current;
      if (!current) return;
      const next = advanceStreamReveal(current, now - last);
      last = now;
      revealRef.current = next;
      setFrame((count) => count + 1);
      if (next.shown < next.target.length) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [behind > 0, reveal?.target]); // eslint-disable-line react-hooks/exhaustive-deps

  return reveal ? reveal.target.slice(0, reveal.shown) : undefined;
}
