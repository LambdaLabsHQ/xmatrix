import { asRecord, decodeRecord, filterArr, oneOf } from "./codec.js";

/*
 * An App event as a card in the message stream. The Hub writes it on the
 * message's metadata; the Web draws it in the reader's own language, so every
 * text comes in each language a reader can choose. Text an App wrote itself (a
 * decline message, an id) is the same in both.
 */

export const EVENT_CARD_METADATA_KEY = "xmatrixEventCard";

export interface EventCardWords { en: string; zh: string }

export interface EventCard {
  /** How it ended: `bad` needs someone's attention, `good` and `plain` do not. */
  tone: "good" | "bad" | "plain";
  /** Canonical connector provider id (`appstoreconnect`, `stripe`, `vercel`, …) for its mark. */
  provider?: string;
  /** What happened; the card's first and largest line. */
  title: EventCardWords;
  /** The one figure the event is about, beside the title: an amount. */
  value?: string;
  /** Why, in a sentence, under the title. */
  note?: EventCardWords;
  /** Optional bounded detail excerpt (comment body, alert text, commit list). */
  excerpt?: string;
  /** Small facts that tell this event from the next: a status, an account. */
  meta: EventCardWords[];
  /** The event's page at the App. */
  link?: { url: string; label: EventCardWords };
}

const PROVIDER_ID = /^[a-z0-9-]{1,64}$/u;
const MAX_EXCERPT_CHARS = 1_200;
const nonEmptyRaw = (v: unknown) => (typeof v === "string" && v ? v : undefined);
const words = (value: unknown): EventCardWords | undefined =>
  decodeRecord(value, { en: nonEmptyRaw, zh: nonEmptyRaw });

/** The card on a message's metadata, or nothing when it is absent or not one this build draws. */
export function eventCardOf(metadata: unknown): EventCard | undefined {
  const card = asRecord(asRecord(metadata)?.[EVENT_CARD_METADATA_KEY]);
  if (!card) return undefined;
  const head = decodeRecord(card, { tone: oneOf(["good", "bad", "plain"] as const), title: words });
  if (!head) return undefined;
  const provider = typeof card.provider === "string" && PROVIDER_ID.test(card.provider) ? card.provider : undefined;
  const excerpt = typeof card.excerpt === "string" && card.excerpt.trim()
    ? card.excerpt.trim().slice(0, MAX_EXCERPT_CHARS) : undefined;
  const link = decodeRecord(card.link, {
    url: (v) => (typeof v === "string" && v.startsWith("https://") ? v : undefined),
    label: words,
  });
  const note = words(card.note);
  const value = nonEmptyRaw(card.value);
  return {
    ...head,
    ...(provider ? { provider } : {}),
    ...(value ? { value } : {}),
    ...(note ? { note } : {}),
    ...(excerpt ? { excerpt } : {}),
    meta: filterArr(words)(card.meta) ?? [],
    ...(link ? { link } : {}),
  };
}
