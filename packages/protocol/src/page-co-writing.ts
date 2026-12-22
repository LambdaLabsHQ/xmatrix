/**
 * Live co-writing (docs/design/pages-live-document.md §4.2): an Agent writes
 * into a page as its words come, like a person beside you in a shared
 * document. Backed by `#mbt/markdown_ast`.
 */
import {
  coWriteParserFinish,
  coWriteParserInit,
  coWriteParserPush,
  parsePageCoWriteReplyJson,
  type CoWriteParserState,
  type RawCoWriteEvent,
} from "#mbt/markdown_ast";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "./plain-record.js";

/** A frame on a page session's WebSocket carrying co-writing JSON (after sync 0, awareness 1, notice 2). */
export const PAGE_MESSAGE_CO_WRITE = 3;
export const PAGE_COWRITE_INPUT_CAPABILITY = "page_cowrite_input_v1";

/**
 * What an Agent wrote stays marked in its colour this long, as a highlighter marks it: for whoever is on
 * the page while it writes, and whoever opens the page meanwhile. A reader who looks away, or comes later,
 * still sees which paragraphs each Agent wrote.
 */
export const PAGE_AGENT_INK_MS = 5 * 60_000;

/**
 * How fast a page's session takes the words an Agent writes into it live (pages-live-document.md §4.2),
 * counted in characters (code points) of what the runtime sends.
 */
export const PAGE_CO_WRITE_RATE = { chunkChars: 10, charsPerSecond: 20, burstChars: 20 } as const;

export type PageCoWriteAction = "after" | "replace" | "note";

export type PageCoWriteEvent =
  | { type: "start"; action: PageCoWriteAction; quote: string }
  | { type: "text"; text: string }
  | { type: "end" }
  | { type: "pass" };

/**
 * The live session asks; the runtime hands it to the Agent's harness as its next input.
 */
export type PageCoWriteRequest =
  | { type: "turn"; turn: number; text: string; outputSession?: string; initial?: boolean }
  | { type: "interrupt"; turn: number }
  | { type: "outcome"; turn: number; problems: string[] }
  | { type: "limited"; turn: number; at: number; retryAfterMs: number };

/**
 * The runtime answers with the harness's text as it comes, and when the harness's turn ends.
 */
export type PageCoWriteReply =
  | { type: "write"; turn: number; atOnce?: boolean }
  | { type: "started"; turn: number }
  | { type: "delta"; turn: number; text: string; paced?: { at: number } }
  | { type: "done"; turn: number; paced?: { at: number } }
  | { type: "failed"; turn: number; reason?: string; paced?: { at: number } };

function toCoWriteEvent(raw: RawCoWriteEvent): PageCoWriteEvent {
  if (raw.event_type === "start") {
    return { type: "start", action: raw.action as PageCoWriteAction, quote: raw.quote };
  }
  if (raw.event_type === "text") return { type: "text", text: raw.text };
  if (raw.event_type === "pass") return { type: "pass" };
  return { type: "end" };
}

/**
 * Reads an Agent's answer as it streams. Text arrives in pieces cut anywhere,
 * a marker included; a marker is acted on once it is whole, and the text after
 * it is passed on as it comes. Text outside an action, and markers it does not
 * know, never reach the page.
 */
export class PageCoWriteParser {
  private state: CoWriteParserState = coWriteParserInit();

  push(text: string): PageCoWriteEvent[] {
    const res = coWriteParserPush(this.state, text);
    this.state = res.state;
    return res.events.map(toCoWriteEvent);
  }

  /** The answer ended: what is left is text, and an open action closes. */
  finish(): PageCoWriteEvent[] {
    const res = coWriteParserFinish(this.state);
    this.state = res.state;
    return res.events.map(toCoWriteEvent);
  }
}

export function parsePageCoWriteReply(value: unknown): PageCoWriteReply | null {
  if (!value || typeof value !== "object") return null;
  const raw = parsePageCoWriteReplyJson(encodeMbtSentinelJson(value));
  if (!raw) return null;
  if (raw.reply_type === "write") {
    return { type: "write", turn: raw.turn, ...(raw.has_at_once && raw.at_once ? { atOnce: true } : {}) };
  }
  if (raw.reply_type === "started") return { type: "started", turn: raw.turn };
  const paced = raw.has_paced_at ? { paced: { at: raw.paced_at } } : {};
  if (raw.reply_type === "delta") {
    return { type: "delta", turn: raw.turn, text: unshieldLoneSurrogatesInValue(raw.text), ...paced };
  }
  if (raw.reply_type === "done") return { type: "done", turn: raw.turn, ...paced };
  return {
    type: "failed",
    turn: raw.turn,
    ...(raw.has_reason ? { reason: unshieldLoneSurrogatesInValue(raw.reason) } : {}),
    ...paced,
  };
}
