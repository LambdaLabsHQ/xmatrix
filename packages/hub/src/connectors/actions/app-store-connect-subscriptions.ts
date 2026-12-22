import { canonicalJsonStringify, sha256Hex } from "@xmatrix/protocol";
import { base64UrlDecode, base64UrlEncodeValue } from "../../relay-v2-primitives";
import { ascCreate, ascData, relatedId, relation, type AppleResource, type AppStoreConnectApi } from "../app-store-connect-api";
import { text } from "../event-format";
import { ProviderRequestError } from "../http";
import type { ConnectorAction } from "../provider";
import { appAction, appCursorStatement, bundleId, openSubmissions } from "./app-store-connect";
import { quoteRetrievedText } from "./common";
import { cell } from "./google-report";

const PRODUCT_ID = /^[A-Za-z0-9._-]{1,100}$/u;
const GROUP_ID = /^[A-Za-z0-9._-]{1,128}$/u;
const MAX_NAMED = 20;
const READY = "READY_TO_SUBMIT";
const FINISHED: ReadonlySet<string> = new Set(["APPROVED", "ACCEPTED", "REPLACED_WITH_NEW_VERSION"]);
const IN_FLIGHT = /already an inflight version with id '([A-Za-z0-9-]{1,64})'/u;

const VERSIONED = {
  subscriptions: { list: "/v1/subscriptions", versionType: "subscriptionVersions", parent: "subscription", item: "subscriptionVersion" },
  subscriptionGroups: { list: "/v1/subscriptionGroups", versionType: "subscriptionGroupVersions", parent: "subscriptionGroup", item: "subscriptionGroupVersion" },
  inAppPurchases: { list: "/v2/inAppPurchases", versionType: "inAppPurchaseVersions", parent: "inAppPurchase", item: "inAppPurchaseVersion" },
} as const;
export type VersionedKind = keyof typeof VERSIONED;
const VERSIONED_KEYS = Object.values(VERSIONED).map(e => e.item);

async function listVersions(api: AppStoreConnectApi, kind: VersionedKind, id: string) {
  const { list, versionType } = VERSIONED[kind];
  const { rows } = await api.listComplete(`${list}/${encodeURIComponent(id)}/versions`, { [`fields[${versionType}]`]: "state", limit: "50" });
  return { rows, pending: rows.find(r => !FINISHED.has(text(r.attributes.state))) };
}

async function pendingVersion(api: AppStoreConnectApi, kind: VersionedKind, id: string): Promise<AppleResource | undefined> {
  const { versionType, parent } = VERSIONED[kind], { rows, pending } = await listVersions(api, kind, id);
  if (pending) return pending;
  if (kind === "subscriptionGroups" && rows.some(r => text(r.attributes.state) === "APPROVED")) return undefined;
  return ascCreate(api, versionType, { relationships: { [parent]: relation(kind, id) } })
    .then(res => ascData(res, "App Store Connect did not return the new version"), (error: unknown) => {
      const inFlight = error instanceof ProviderRequestError && error.status === 409 ? IN_FLIGHT.exec(error.message)?.[1] : undefined;
      if (!inFlight) throw error;
      return { type: versionType, id: inFlight, attributes: {} } as AppleResource;
    });
}

async function presentDraftItems(api: AppStoreConnectApi, draftId: string): Promise<Set<string>> {
  const { rows } = await api.listComplete(`/v1/reviewSubmissions/${encodeURIComponent(draftId)}/items`,
    { "fields[reviewSubmissionItems]": VERSIONED_KEYS.join(","), limit: "200" });
  return new Set(rows.flatMap(item => VERSIONED_KEYS.map(k => relatedId(item, k))).filter((id): id is string => Boolean(id)));
}

export async function addVersionsToDraft(api: AppStoreConnectApi, appId: string, products: ReadonlyArray<{ kind: VersionedKind; id: string }>) {
  const draft = await inspectOpenDraft(api, appId) ?? ascData(await ascCreate(api, "reviewSubmissions", {
    attributes: { platform: "IOS" }, relationships: { app: relation("apps", appId) },
  }), "App Store Connect did not return the review submission");
  const present = await presentDraftItems(api, draft.id);
  const versions = await Promise.all(products.map(async ({ kind, id }) => ({ ...VERSIONED[kind], version: await pendingVersion(api, kind, id) })));
  for (const { item, versionType, version } of versions) {
    if (!version || present.has(version.id)) continue;
    await ascCreate(api, "reviewSubmissionItems", {
      relationships: { reviewSubmission: relation("reviewSubmissions", draft.id), [item]: relation(versionType, version.id) },
    });
  }
}

export function productsStatement(statement: { target: string; text: string }): Record<string, string> | string {
  const app = bundleId(statement.target), named = statement.text.trim().split(/\s+/u).filter(Boolean);
  return app && named.length <= MAX_NAMED && named.every(id => PRODUCT_ID.test(id))
    ? { app, products: named.join(" ") }
    : "name an app and, optionally, the product ids to submit (default: every one ready to submit): <com.example.app> [<product id> …]";
}

export interface CatalogProduct { id: string; productId: string; state: string }
interface FrozenDraftItem { kind: VersionedKind; id: string; versionId?: string }
interface SubmitReadyOptions<T extends CatalogProduct> {
  singular: string; plural: string; listAction: string;
  load: () => Promise<T[]>;
  draftItems: (chosen: T[]) => ReadonlyArray<{ kind: VersionedKind; id: string }>;
}

const existingPendingVersion = async (api: AppStoreConnectApi, kind: VersionedKind, id: string) =>
  (await listVersions(api, kind, id)).pending;

async function inspectOpenDraft(api: AppStoreConnectApi, appId: string): Promise<AppleResource | undefined> {
  const open = await openSubmissions(api, appId, "IOS");
  if (open.length > 1) throw new ProviderRequestError(409, "More than one review submission is open; settle them in App Store Connect first");
  const state = text(open[0]?.attributes.state);
  if (open[0] && state !== "READY_FOR_REVIEW") throw new ProviderRequestError(409, `The open review submission is ${state}; wait for it or cancel it first`);
  return open[0];
}

function selectReadyProducts<T extends CatalogProduct>(rows: T[], input: Record<string, string>,
  options: Pick<SubmitReadyOptions<T>, "singular" | "plural" | "listAction">): T[] {
  const named = input.products ? input.products.split(" ") : [];
  const missing = named.filter(id => !rows.some(r => r.productId === id));
  if (missing.length) throw new ProviderRequestError(404, `${input.app} has no ${options.singular} ${missing.join(", ")}; ${options.listAction} lists them`);
  const chosen = named.length ? rows.filter(r => named.includes(r.productId)) : rows.filter(r => r.state === READY);
  const blocked = chosen.filter(r => r.state !== READY);
  if (blocked.length) {
    throw new ProviderRequestError(409, `Only ${READY} ${options.plural} can be submitted; ${blocked.map(r => `${r.productId} is ${r.state}`).join(", ")}`);
  }
  return chosen;
}

export async function prepareReadyProducts<T extends CatalogProduct>(
  api: AppStoreConnectApi, appId: string, input: Record<string, string>, options: SubmitReadyOptions<T>,
): Promise<Record<string, string>> {
  const chosen = selectReadyProducts(await options.load(), input, options);
  if (!chosen.length) throw new ProviderRequestError(409, `No ${options.singular} of ${input.app} is ${READY}; nothing to approve.`);
  await inspectOpenDraft(api, appId);
  const frozenItems: FrozenDraftItem[] = await Promise.all(options.draftItems(chosen).map(async item => {
    const existing = await existingPendingVersion(api, item.kind, item.id);
    return existing ? { ...item, versionId: existing.id } : { ...item };
  }));
  const frozenProducts: CatalogProduct[] = chosen.map(r => ({ id: r.id, productId: r.productId, state: r.state }));
  const digest = await sha256Hex(canonicalJsonStringify({ appId, products: frozenProducts, items: frozenItems }));
  return {
    ...input, appId, preparedProducts: canonicalJsonStringify(frozenProducts),
    preparedItems: canonicalJsonStringify(frozenItems), preparedDigest: digest,
    preview: JSON.stringify({
      app: `${input.app} (${appId})`,
      products: frozenProducts.map(r => `${r.productId} (${r.id})`).join(", "),
      versions: frozenItems.map(i => `${i.kind}:${i.id}${i.versionId ? `@${i.versionId}` : "@new"}`).join(", "),
      digest: digest.slice(0, 12),
    }),
  };
}

export async function submitReadyProducts<T extends CatalogProduct>(
  api: AppStoreConnectApi, appId: string, input: Record<string, string>, options: SubmitReadyOptions<T>,
): Promise<string> {
  const doneMsg = (products: readonly CatalogProduct[]) =>
    `Added ${products.map(r => r.productId).join(", ")} of ${input.app} to the draft review submission. `
    + "Run submit for the app version to send them to App Review with it.";
  if (input.preparedProducts) {
    let frozenProducts: CatalogProduct[], frozenItems: FrozenDraftItem[];
    try {
      frozenProducts = JSON.parse(input.preparedProducts) as CatalogProduct[];
      frozenItems = JSON.parse(input.preparedItems ?? "[]") as FrozenDraftItem[];
    } catch { throw new ProviderRequestError(409, "The approved product snapshot is malformed; ask again"); }
    const expectedDigest = await sha256Hex(canonicalJsonStringify({ appId: input.appId, products: frozenProducts, items: frozenItems }));
    if (input.appId !== appId || expectedDigest !== input.preparedDigest || !Array.isArray(frozenProducts) || !frozenProducts.length) {
      throw new ProviderRequestError(409, "The approved product snapshot no longer matches this app; ask again");
    }
    const byId = new Map((await options.load()).map(r => [r.id, r]));
    const openDraft = await inspectOpenDraft(api, appId);
    const present = openDraft ? await presentDraftItems(api, openDraft.id) : new Set<string>();
    for (const frozen of frozenProducts) {
      const live = byId.get(frozen.id);
      if (!live || live.productId !== frozen.productId) {
        throw new ProviderRequestError(409, `Approved ${options.singular} ${frozen.productId} (${frozen.id}) no longer matches the catalog; ask again`);
      }
      if (live.state !== READY) {
        const item = frozenItems.find(c => c.id === frozen.id);
        const pending = item ? await existingPendingVersion(api, item.kind, item.id) : undefined;
        if (!pending || !present.has(pending.id)) {
          throw new ProviderRequestError(409, `Approved ${options.singular} ${frozen.productId} is now ${live.state}; ask again`);
        }
      }
    }
    await addVersionsToDraft(api, appId, frozenItems.map(({ kind, id }) => ({ kind, id })));
    return doneMsg(frozenProducts);
  }
  const chosen = selectReadyProducts(await options.load(), input, options);
  if (!chosen.length) return `No ${options.singular} of ${input.app} is ${READY}; nothing was submitted.`;
  await addVersionsToDraft(api, appId, options.draftItems(chosen));
  return doneMsg(chosen);
}

interface PendingGroup { groupId: string; groupName?: string; subCursor: string }
interface SubscriptionReadCursor { groupCursor?: string; groupId?: string; groupName?: string; subCursor?: string; pendingGroups?: PendingGroup[] }

function badCursor(): never {
  throw new ProviderRequestError(400, "Invalid subscription pagination cursor");
}
const encodeSubCursor = (state: SubscriptionReadCursor): string | undefined => {
  const json = JSON.stringify(state);
  return json.length <= 2_400 ? base64UrlEncodeValue(json) : undefined;
};

function decodeSubCursor(token: string): SubscriptionReadCursor {
  let parsed: unknown;
  try { parsed = JSON.parse(base64UrlDecode(token)); } catch { badCursor(); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) badCursor();
  const row = parsed as Record<string, unknown>;
  const str = (key: string) => {
    const v = row[key];
    if (v === undefined) return undefined;
    if (typeof v !== "string" || !v.trim() || v.length > 1400) badCursor();
    return v;
  };
  let pendingGroups: PendingGroup[] | undefined;
  if (row.pendingGroups !== undefined) {
    if (!Array.isArray(row.pendingGroups) || row.pendingGroups.length > 50) badCursor();
    pendingGroups = row.pendingGroups.map(entry => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) badCursor();
      const item = entry as Record<string, unknown>;
      const groupId = typeof item.groupId === "string" ? item.groupId.trim() : "";
      const subCursor = typeof item.subCursor === "string" ? item.subCursor.trim() : "";
      const groupName = typeof item.groupName === "string" && item.groupName.trim() ? item.groupName.trim().slice(0, 200) : undefined;
      if (!GROUP_ID.test(groupId) || !subCursor || subCursor.length > 1400) badCursor();
      return { groupId, ...(groupName ? { groupName } : {}), subCursor };
    });
  }
  return { groupCursor: str("groupCursor"), groupId: str("groupId"), groupName: str("groupName"), subCursor: str("subCursor"), pendingGroups };
}

function nextPendingSubCursor(pending: readonly PendingGroup[], groupCursor?: string): string | undefined {
  if (pending.length) {
    const [head, ...rest] = pending;
    return encodeSubCursor({
      groupId: head!.groupId, ...(head!.groupName ? { groupName: head!.groupName } : {}), subCursor: head!.subCursor,
      ...(rest.length ? { pendingGroups: rest } : {}), ...(groupCursor ? { groupCursor } : {}),
    });
  }
  return groupCursor ? encodeSubCursor({ groupCursor }) : undefined;
}

const mapSubRow = (row: AppleResource, groupId: string, group: string) => ({
  id: row.id, groupId, group, productId: text(row.attributes.productId), name: text(row.attributes.name),
  state: text(row.attributes.state) || "UNKNOWN", level: text(row.attributes.groupLevel), period: text(row.attributes.subscriptionPeriod),
});

async function subscriptions(api: AppStoreConnectApi, appId: string, complete: boolean, cursorToken?: string) {
  const fetchList = (path: string, query: Record<string, string>, cursor?: string) => complete
    ? api.listComplete(path, query, { incompleteMessage: "Apple returned more subscriptions than this action can inspect; no subscriptions were submitted" })
      .then(result => ({ ...result, incomplete: false, cursor: undefined as string | undefined }))
    : api.listPreview(path, query, cursor ? { cursor } : undefined);
  const subQuery = { "fields[subscriptions]": "productId,name,state,groupLevel,subscriptionPeriod", limit: "200" };
  let groupCursor: string | undefined;
  if (!complete && cursorToken) {
    const state = decodeSubCursor(cursorToken);
    if (state.groupId && state.subCursor) {
      if (!GROUP_ID.test(state.groupId)) badCursor();
      const list = await fetchList(`/v1/subscriptionGroups/${encodeURIComponent(state.groupId)}/subscriptions`, subQuery, state.subCursor);
      const restPending = state.pendingGroups ?? [];
      const nextQueue = list.cursor
        ? [{ groupId: state.groupId, ...(state.groupName ? { groupName: state.groupName } : {}), subCursor: list.cursor }, ...restPending]
        : restPending;
      return {
        rows: list.rows.map(r => mapSubRow(r, state.groupId!, state.groupName ?? state.groupId!)),
        incomplete: Boolean(list.incomplete || nextQueue.length || state.groupCursor),
        cursor: nextPendingSubCursor(nextQueue, state.groupCursor),
      };
    }
    if (!state.groupCursor) badCursor();
    groupCursor = state.groupCursor;
  }
  const groupList = await fetchList(`/v1/apps/${encodeURIComponent(appId)}/subscriptionGroups`,
    { "fields[subscriptionGroups]": "referenceName", limit: "50" }, groupCursor);
  const groups = groupList.rows;
  const lists = await Promise.all(groups.map(g => fetchList(`/v1/subscriptionGroups/${encodeURIComponent(g.id)}/subscriptions`, subQuery)));
  const rows = groups.flatMap((g, i) => lists[i]!.rows.map(r => mapSubRow(r, g.id, text(g.attributes.referenceName))));
  const truncatedGroups = groups.map((g, i) => ({ g, list: lists[i]! }))
    .filter(({ list }) => list.incomplete && list.cursor)
    .map(({ g, list }) => {
      const groupName = text(g.attributes.referenceName);
      return { groupId: g.id, ...(groupName ? { groupName } : {}), subCursor: list.cursor! };
    });
  return {
    rows,
    incomplete: Boolean(groupList.incomplete || lists.some(l => l.incomplete)),
    cursor: nextPendingSubCursor(truncatedGroups, groupList.cursor),
  };
}

const subscriptionSubmitOptions = (api: AppStoreConnectApi, appId: string) => ({
  singular: "subscription", plural: "subscriptions", listAction: "subscriptions",
  load: async () => (await subscriptions(api, appId, true)).rows,
  draftItems: (chosen: Awaited<ReturnType<typeof subscriptions>>["rows"]) => [
    ...[...new Set(chosen.map(r => r.groupId))].map(id => ({ kind: "subscriptionGroups" as const, id })),
    ...chosen.map(r => ({ kind: "subscriptions" as const, id: r.id })),
  ],
});

export const APP_STORE_CONNECT_SUBSCRIPTION_ACTIONS: Record<string, ConnectorAction> = {
  subscriptions: appAction("read", appCursorStatement, async ({ api, app, input }) => {
    const { rows, incomplete, cursor } = await subscriptions(api, app.id, false, input.cursor);
    const lines = rows.map(r => [cell(r.group), cell(r.productId), cell(r.name), cell(r.period), cell(r.level), cell(r.state)].join("\t"));
    return `Subscriptions of ${input.app}:\n`
      + quoteRetrievedText(lines.length ? ["group\tproduct id\tname\tperiod\tlevel\tstate", ...lines].join("\n") : "(none)")
      + (incomplete ? `\nApple returned more subscription groups or products; this list is incomplete.${cursor ? ` Continue with cursor:${cursor}` : ""}` : "");
  }),
  submit_subscriptions: appAction("write", productsStatement,
    async ({ api, app, input }) => submitReadyProducts(api, app.id, input, subscriptionSubmitOptions(api, app.id)),
    async ({ api, app, input }) => prepareReadyProducts(api, app.id, input, subscriptionSubmitOptions(api, app.id))),
};
