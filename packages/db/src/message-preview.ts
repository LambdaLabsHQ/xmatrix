import {
  classifyReadMessagePreview,
  encodeStoredMessagePreview,
} from "#mbt/db_core";
import { encodeMbtSentinelJson, shieldLoneSurrogatesInString } from "@xmatrix/protocol";

import { DatabaseContractError } from "./errors.js";

/**
 * What chat lists show of a message: its one-line body and its sender as they
 * were when it was written. The writer derives it from the payload it stores
 * in the same statement; it is only ever shown, never read as the message.
 */
export interface MessagePreview {
  bodyPreview: string;
  senderSnapshot: Record<string, unknown>;
}

function plainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function shieldObjectForMbt(value: unknown, state: { shielded: boolean }): unknown {
  if (typeof value === "string") {
    const res = shieldLoneSurrogatesInString(value);
    if (res.shielded) state.shielded = true;
    return res.text;
  }
  if (Array.isArray(value)) {
    return value.map((entry) => shieldObjectForMbt(entry, state));
  }
  if (plainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (entry === undefined) continue;
      const shieldedKey = shieldLoneSurrogatesInString(key);
      if (shieldedKey.shielded) state.shielded = true;
      out[shieldedKey.text] = shieldObjectForMbt(entry, state);
    }
    return out;
  }
  return value;
}

/** A preview as it is stored: bounded JSON of exactly its two fields. */
export function storedMessagePreview(value: MessagePreview): string {
  if (!plainObject(value) || typeof value.bodyPreview !== "string" || !plainObject(value.senderSnapshot)) {
    throw new DatabaseContractError("message preview is invalid");
  }
  const shieldState = { shielded: false };
  const shieldedSnapshot = shieldObjectForMbt(value.senderSnapshot, shieldState);
  const res = encodeStoredMessagePreview(
    value.bodyPreview,
    encodeMbtSentinelJson(shieldedSnapshot),
    shieldState.shielded,
  );
  if (!res.ok) {
    throw new DatabaseContractError(
      res.error_kind === "too_large" ? "message preview is too large" : "message preview is invalid",
    );
  }
  return res.stored_json;
}

/** A stored preview, or null for a message written before previews were kept. */
export function readMessagePreview(value: unknown): MessagePreview | null {
  const isNullish = value === null || value === undefined;
  const isObj = plainObject(value);
  const kind = classifyReadMessagePreview(
    isNullish,
    isObj,
    isObj && typeof value.bodyPreview === "string",
    isObj && plainObject(value.senderSnapshot),
  );
  if (kind === 0) return null;
  if (kind === 1) {
    const record = value as MessagePreview;
    return { bodyPreview: record.bodyPreview, senderSnapshot: record.senderSnapshot };
  }
  throw new DatabaseContractError("stored message preview is invalid");
}

/**
 * A newest-message read for a list preview: the stored preview, and the
 * payload only for a message that has none.
 */
export function messagePreviewColumnsSql(alias: string): string {
  return `${alias}.preview_json,
    CASE WHEN ${alias}.preview_json IS NULL THEN ${alias}.payload_bundle_base64 END AS payload_bundle_base64,
    CASE WHEN ${alias}.preview_json IS NULL THEN ${alias}.legacy_body END AS legacy_body`;
}
