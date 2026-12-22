import {
  appResultRetentionDays as mbtAppResultRetentionDays,
  appResultRetentionNotice as mbtAppResultRetentionNotice,
  connectorFixSettled as mbtConnectorFixSettled,
  connectorReceiptBody as mbtConnectorReceiptBody,
  connectorReceiptFixesOfJson as mbtConnectorReceiptFixesOfJson,
  connectorReceiptMessageId as mbtConnectorReceiptMessageId,
  connectorReceiptPreview as mbtConnectorReceiptPreview,
  parseConnectorReceipt as mbtParseConnectorReceipt,
  proposedValueStr as mbtProposedValueStr,
  settingAddress as mbtSettingAddress,
  settingAddressFixJson as mbtSettingAddressFixJson,
} from "#mbt/connector_manifests";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "./plain-record.js";

/** Both modes record the invocation; private originals stay outside shared history. */
export type ConnectorResultVisibility = "public" | "private";

export function connectorReceiptMessageId(executionMessageId: string, appId: string): string {
  return mbtConnectorReceiptMessageId(executionMessageId, appId);
}

export const PRIVATE_CONNECTOR_RESULT = "Result: [hidden — private call]";

export type ConnectorReceiptStatus =
  | "completed"
  | "failed"
  | "blocked"
  | "denied"
  | "queued"
  | "ignored";

/** One statement's outcome in a connector receipt, as a reader draws it. */
export interface ConnectorReceiptEntry {
  /** What ran, in the provider's own words when its manifest declares the action. */
  subject: string;
  status?: ConnectorReceiptStatus;
  /** What it returned or why it did not run; empty when the outcome says it all. */
  detail: string;
  /** A private call: shared readers receive a mask, with a separate Human owner view. */
  private: boolean;
}

/** Days a provider's terms let what it returned stay stored, when they bound it (`resultRetentionDays`). */
export function appResultRetentionDays(appId: string): number | undefined {
  return mbtAppResultRetentionDays(appId);
}

/** What an Agent is told about such a provider's results: when they are deleted, and that records kept from them are the Customer's. */
export function appResultRetentionNotice(appId: string): string | undefined {
  return mbtAppResultRetentionNotice(appId);
}

export function connectorReceiptBody(lines: readonly string[]): string {
  return mbtConnectorReceiptBody(lines);
}

/** The entries of a receipt `connectorReceiptBody` wrote. Only the Hub writes
 * one, so callers read it only on an App's system fact. */
export function parseConnectorReceipt(body: string): ConnectorReceiptEntry[] | undefined {
  const entries = mbtParseConnectorReceipt(body);
  if (entries === undefined) return undefined;
  return entries.map((entry) => ({
    subject: entry.subject,
    ...(entry.status !== undefined ? { status: entry.status as ConnectorReceiptStatus } : {}),
    detail: entry.detail,
    private: entry.isPrivate,
  }));
}

/** A conversation row's one line for a receipt, from its truncated preview:
 * its first statement's action and outcome. */
export function connectorReceiptPreview(preview: string): string | undefined {
  return mbtConnectorReceiptPreview(preview);
}

/**
 * What stopped a statement that a person can fix right under its receipt: the
 * credential field to save or the connection to make again. The Hub stores
 * these under a metadata key only it writes (`xmatrixConnectorFixes`), so the
 * card they draw names the Hub's own fix, never one a message invented.
 */
export interface ConnectorReceiptFix {
  providerId: string;
  actionId: string;
  /** The execution whose read can run again once the fix is in; none on a card an Agent asked for. */
  executionId?: string;
  remedy: { kind: "credential"; field: string } | { kind: "reconnect" };
  /** A value the asking Agent suggests for a plain field, which a person confirms before it is saved. */
  proposed?: string;
}

/** Metadata key of a receipt's fixes. */
export const CONNECTOR_RECEIPT_FIXES_KEY = "xmatrixConnectorFixes";

/** A suggested plain value: one short line of printable text. */
export function proposedValue(value: unknown): string | undefined {
  return typeof value === "string" ? mbtProposedValueStr(value) : undefined;
}

/** A receipt's fixes, keeping only well-formed ones for a known App. */
export function connectorReceiptFixesOf(metadata: Record<string, unknown> | undefined): ConnectorReceiptFix[] {
  if (!metadata) return [];
  const raw = mbtConnectorReceiptFixesOfJson(encodeMbtSentinelJson(metadata));
  return unshieldLoneSurrogatesInValue(JSON.parse(raw) as ConnectorReceiptFix[]);
}

/** Metadata key of a card an Agent posted to ask for settings (`xmatrix request settings`). */
export const SETTINGS_REQUEST_KEY = "xmatrixSettingsRequest";

/** Where a fix's setting lives: `connector:<app>/<field>`, or `connector:<app>/connect` for the connection itself. */
export function settingAddress(fix: Pick<ConnectorReceiptFix, "providerId" | "remedy">): string {
  return mbtSettingAddress(
    fix.providerId,
    fix.remedy.kind,
    fix.remedy.kind === "credential" ? fix.remedy.field : undefined,
  );
}

/** The fix a setting address names, when it names a known App's typed field or its connection. */
export function settingAddressFix(address: string): Omit<ConnectorReceiptFix, "executionId"> | undefined {
  const raw = mbtSettingAddressFixJson(address);
  return raw !== undefined ? (JSON.parse(raw) as Omit<ConnectorReceiptFix, "executionId">) : undefined;
}

/** The connection as a settings card reads it. */
export interface SettingsConnectionState {
  status: string;
  lastCheckedAt?: string;
  credentialFields?: string[];
}

/**
 * Whether a connection now has what a fix asked for: the Hub checked it after
 * the card was written, the check passed, and a field it lacked is saved.
 */
export function connectorFixSettled(
  fix: Pick<ConnectorReceiptFix, "remedy">,
  connection: SettingsConnectionState | undefined,
  askedAt: string,
): boolean {
  return mbtConnectorFixSettled(
    fix.remedy.kind,
    fix.remedy.kind === "credential" ? fix.remedy.field : undefined,
    connection !== undefined,
    connection?.status ?? "",
    connection?.lastCheckedAt,
    connection?.credentialFields !== undefined,
    connection?.credentialFields ?? [],
    askedAt,
  );
}
