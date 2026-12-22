import * as mbt from "#mbt/connectors_and_product_core";
import { canonicalJsonStringify, sha256Hex } from "@xmatrix/protocol";
import { shieldJson, unshieldValue } from "../../mbt-json";
import { base64UrlDecode, base64UrlEncodeValue } from "../../relay-v2-primitives";
import { appleResource, relatedId, relation, type AppleResource, type AppStoreConnectApi } from "../app-store-connect-api";
import { text } from "../event-format";
import { ProviderRequestError } from "../http";
import type { ConnectorAction } from "../provider";
import { appAction, appCursorStatement, openSubmissions } from "./app-store-connect";

const READY = "READY_TO_SUBMIT";
const FINISHED: ReadonlySet<string> = new Set(["APPROVED", "ACCEPTED", "REPLACED_WITH_NEW_VERSION"]);
const VERSIONED = {
  subscriptions: { list: "/v1/subscriptions", versionType: "subscriptionVersions", parent: "subscription", item: "subscriptionVersion" },
  subscriptionGroups: { list: "/v1/subscriptionGroups", versionType: "subscriptionGroupVersions", parent: "subscriptionGroup", item: "subscriptionGroupVersion" },
  inAppPurchases: { list: "/v2/inAppPurchases", versionType: "inAppPurchaseVersions", parent: "inAppPurchase", item: "inAppPurchaseVersion" },
} as const;
export type VersionedKind = keyof typeof VERSIONED;
export interface CatalogProduct { id: string; productId: string; state: string }
interface FrozenDraftItem { kind: VersionedKind; id: string; versionId?: string }
interface SubmitReadyOptions<T extends CatalogProduct> {
  singular: string; plural: string; listAction: string;
  load: () => Promise<T[]>;
  draftItems: (chosen: T[]) => ReadonlyArray<{ kind: VersionedKind; id: string }>;
}

async function listItemVersions(api: AppStoreConnectApi, kind: VersionedKind, id: string) {
  const { list, versionType } = VERSIONED[kind];
  return (await api.listComplete(`${list}/${encodeURIComponent(id)}/versions`, { [`fields[${versionType}]`]: "state", limit: "50" })).rows;
}

async function pendingVersion(api: AppStoreConnectApi, kind: VersionedKind, id: string): Promise<AppleResource | undefined> {
  const { versionType, parent } = VERSIONED[kind], rows = await listItemVersions(api, kind, id);
  const pending = rows.find(row => !FINISHED.has(text(row.attributes.state)));
  if (pending) return pending;
  if (kind === "subscriptionGroups" && rows.some(row => text(row.attributes.state) === "APPROVED")) return undefined;
  const created = await api.request(`/v1/${versionType}`, {
    method: "POST", data: { type: versionType, relationships: { [parent]: relation(kind, id) } },
  }).then(r => appleResource(r.data), (e: unknown) => {
    const inFlight = e instanceof ProviderRequestError && e.status === 409 ? mbt.ascExtractInflightVersionId(e.message) : "";
    if (!inFlight) throw e;
    return { type: versionType, id: inFlight, attributes: {} } as AppleResource;
  });
  if (!created) throw new ProviderRequestError(502, "App Store Connect did not return the new version");
  return created;
}

async function draftPresentIds(api: AppStoreConnectApi, draftId: string): Promise<Set<string>> {
  const keys = Object.values(VERSIONED).map(e => e.item);
  const items = (await api.listComplete(`/v1/reviewSubmissions/${encodeURIComponent(draftId)}/items`, { "fields[reviewSubmissionItems]": keys.join(","), limit: "200" })).rows;
  return new Set(items.flatMap(item => keys.map(k => relatedId(item, k))).filter((id): id is string => Boolean(id)));
}

async function inspectOpenDraft(api: AppStoreConnectApi, appId: string): Promise<AppleResource | undefined> {
  const open = await openSubmissions(api, appId, "IOS");
  if (open.length > 1) throw new ProviderRequestError(409, "More than one review submission is open; settle them in App Store Connect first");
  const state = text(open[0]?.attributes.state);
  if (open[0] && state !== "READY_FOR_REVIEW") throw new ProviderRequestError(409, `The open review submission is ${state}; wait for it or cancel it first`);
  return open[0];
}

export async function addVersionsToDraft(api: AppStoreConnectApi, appId: string, products: ReadonlyArray<{ kind: VersionedKind; id: string }>) {
  const draft = await inspectOpenDraft(api, appId) ?? appleResource((await api.request("/v1/reviewSubmissions", {
    method: "POST", data: { type: "reviewSubmissions", attributes: { platform: "IOS" }, relationships: { app: relation("apps", appId) } },
  })).data);
  if (!draft) throw new ProviderRequestError(502, "App Store Connect did not return the review submission");
  const present = await draftPresentIds(api, draft.id);
  const versions = await Promise.all(products.map(async ({ kind, id }) => ({ ...VERSIONED[kind], version: await pendingVersion(api, kind, id) })));
  for (const { item, versionType, version } of versions) {
    if (!version || present.has(version.id)) continue;
    await api.request("/v1/reviewSubmissionItems", {
      method: "POST", data: { type: "reviewSubmissionItems", relationships: { reviewSubmission: relation("reviewSubmissions", draft.id), [item]: relation(versionType, version.id) } },
    });
  }
}

export function productsStatement(statement: { target: string; text: string }): Record<string, string> | string {
  const res = JSON.parse(mbt.ascParseProductsStatementJson(statement.target, statement.text)) as { ok: boolean; value?: Record<string, string>; error?: string };
  return res.ok ? res.value! : res.error!;
}

function selectReadyProducts<T extends CatalogProduct>(rows: T[], input: Record<string, string>, options: Pick<SubmitReadyOptions<T>, "singular" | "plural" | "listAction">): T[] {
  const res = JSON.parse(mbt.ascSelectReadyProductsJson(
    shieldJson(rows).json, input.app!, input.products ?? "", options.singular, options.plural, options.listAction,
  )) as { ok: boolean; indices?: number[]; status?: number; error?: string };
  if (!res.ok) throw new ProviderRequestError(res.status ?? 409, res.error ?? "Invalid products");
  return res.indices!.map(i => rows[i]!);
}

export async function prepareReadyProducts<T extends CatalogProduct>(api: AppStoreConnectApi, appId: string, input: Record<string, string>, options: SubmitReadyOptions<T>): Promise<Record<string, string>> {
  const chosen = selectReadyProducts(await options.load(), input, options);
  if (!chosen.length) throw new ProviderRequestError(409, `No ${options.singular} of ${input.app} is ${READY}; nothing to approve.`);
  await inspectOpenDraft(api, appId);
  const frozenItems: FrozenDraftItem[] = await Promise.all(options.draftItems(chosen).map(async item => {
    const existing = (await listItemVersions(api, item.kind, item.id)).find(row => !FINISHED.has(text(row.attributes.state)));
    return existing ? { ...item, versionId: existing.id } : { ...item };
  }));
  const frozenProducts = chosen.map(row => ({ id: row.id, productId: row.productId, state: row.state }));
  const digest = await sha256Hex(canonicalJsonStringify({ appId, products: frozenProducts, items: frozenItems }));
  return {
    ...input, appId, preparedProducts: canonicalJsonStringify(frozenProducts), preparedItems: canonicalJsonStringify(frozenItems), preparedDigest: digest,
    preview: mbt.ascBuildReadyPreviewJson(input.app!, appId, JSON.stringify(frozenProducts), JSON.stringify(frozenItems), digest),
  };
}

export async function submitReadyProducts<T extends CatalogProduct>(api: AppStoreConnectApi, appId: string, input: Record<string, string>, options: SubmitReadyOptions<T>): Promise<string> {
  if (input.preparedProducts) {
    let frozenProducts: CatalogProduct[], frozenItems: FrozenDraftItem[];
    try { frozenProducts = JSON.parse(input.preparedProducts) as CatalogProduct[]; frozenItems = JSON.parse(input.preparedItems ?? "[]") as FrozenDraftItem[]; }
    catch { throw new ProviderRequestError(409, "The approved product snapshot is malformed; ask again"); }
    const expectedDigest = await sha256Hex(canonicalJsonStringify({ appId: input.appId, products: frozenProducts, items: frozenItems }));
    if (input.appId !== appId || expectedDigest !== input.preparedDigest || !Array.isArray(frozenProducts) || !frozenProducts.length) {
      throw new ProviderRequestError(409, "The approved product snapshot no longer matches this app; ask again");
    }
    const byId = new Map((await options.load()).map(row => [row.id, row]));
    const openDraft = await inspectOpenDraft(api, appId);
    const present = openDraft ? await draftPresentIds(api, openDraft.id) : new Set<string>();
    for (const frozen of frozenProducts) {
      const live = byId.get(frozen.id);
      if (!live || live.productId !== frozen.productId) throw new ProviderRequestError(409, `Approved ${options.singular} ${frozen.productId} (${frozen.id}) no longer matches the catalog; ask again`);
      if (live.state !== READY) {
        const item = frozenItems.find(c => c.id === frozen.id);
        const pending = item ? (await listItemVersions(api, item.kind, item.id)).find(row => !FINISHED.has(text(row.attributes.state))) : undefined;
        if (!pending || !present.has(pending.id)) throw new ProviderRequestError(409, `Approved ${options.singular} ${frozen.productId} is now ${live.state}; ask again`);
      }
    }
    await addVersionsToDraft(api, appId, frozenItems.map(({ kind, id }) => ({ kind, id })));
    return `Added ${frozenProducts.map(r => r.productId).join(", ")} of ${input.app} to the draft review submission. Run submit for the app version to send them to App Review with it.`;
  }
  const chosen = selectReadyProducts(await options.load(), input, options);
  if (!chosen.length) return `No ${options.singular} of ${input.app} is ${READY}; nothing was submitted.`;
  await addVersionsToDraft(api, appId, options.draftItems(chosen));
  return `Added ${chosen.map(r => r.productId).join(", ")} of ${input.app} to the draft review submission. Run submit for the app version to send them to App Review with it.`;
}

interface SubscriptionReadCursor { groupCursor?: string; groupId?: string; groupName?: string; subCursor?: string; pendingGroups?: Array<{ groupId: string; groupName?: string; subCursor: string }> }
type SubRow = { id: string; groupId: string; group: string; productId: string; name: string; state: string; level: string; period: string };

const nextPendingSubCursor = (pending: ReadonlyArray<{ groupId: string; groupName?: string; subCursor: string }>, groupCursor?: string): string | undefined => {
  const json = mbt.ascPlanNextSubCursorJson(JSON.stringify(pending), groupCursor ?? "");
  return json ? base64UrlEncodeValue(json) : undefined;
};

const mapSubRows = (groupId: string, groupName: string, rows: AppleResource[]): SubRow[] => {
  const s = shieldJson(rows);
  return unshieldValue(JSON.parse(mbt.ascMapSubscriptionRowsJson(groupId, groupName, s.json)) as SubRow[], s.shielded);
};

async function subscriptions(api: AppStoreConnectApi, appId: string, complete: boolean, cursorToken?: string) {
  const fetchList = (path: string, query: Record<string, string>, cursor?: string) => complete
    ? api.listComplete(path, query, { incompleteMessage: "Apple returned more subscriptions than this action can inspect; no subscriptions were submitted" })
      .then(result => ({ ...result, incomplete: false, cursor: undefined as string | undefined }))
    : api.listPreview(path, query, cursor ? { cursor } : undefined);
  const subQuery = { "fields[subscriptions]": "productId,name,state,groupLevel,subscriptionPeriod", limit: "200" };
  let groupCursor: string | undefined;
  if (!complete && cursorToken) {
    let decoded: string;
    try { decoded = base64UrlDecode(cursorToken); } catch { throw new ProviderRequestError(400, "Invalid subscription pagination cursor"); }
    const res = JSON.parse(mbt.ascValidateSubCursorJson(decoded)) as { ok: boolean; state?: SubscriptionReadCursor; status?: number; error?: string };
    if (!res.ok || !res.state) throw new ProviderRequestError(res.status ?? 400, res.error ?? "Invalid subscription pagination cursor");
    const state = res.state;
    if (state.groupId && state.subCursor) {
      if (!/^[A-Za-z0-9._-]{1,128}$/u.test(state.groupId)) throw new ProviderRequestError(400, "Invalid subscription pagination cursor");
      const list = await fetchList(`/v1/subscriptionGroups/${encodeURIComponent(state.groupId)}/subscriptions`, subQuery, state.subCursor);
      const nextQueue = list.cursor
        ? [{ groupId: state.groupId, ...(state.groupName ? { groupName: state.groupName } : {}), subCursor: list.cursor }, ...(state.pendingGroups ?? [])]
        : (state.pendingGroups ?? []);
      return { rows: mapSubRows(state.groupId, state.groupName ?? state.groupId, list.rows), incomplete: Boolean(list.incomplete || nextQueue.length > 0 || state.groupCursor), cursor: nextPendingSubCursor(nextQueue, state.groupCursor) };
    }
    if (!state.groupCursor) throw new ProviderRequestError(400, "Invalid subscription pagination cursor");
    groupCursor = state.groupCursor;
  }
  const groupList = await fetchList(`/v1/apps/${encodeURIComponent(appId)}/subscriptionGroups`, { "fields[subscriptionGroups]": "referenceName", limit: "50" }, groupCursor);
  const lists = await Promise.all(groupList.rows.map(g => fetchList(`/v1/subscriptionGroups/${encodeURIComponent(g.id)}/subscriptions`, subQuery)));
  const rows = groupList.rows.flatMap((g, i) => mapSubRows(g.id, text(g.attributes.referenceName), lists[i]!.rows));
  const truncatedGroups = groupList.rows.flatMap((g, i) => lists[i]!.incomplete && lists[i]!.cursor
    ? [{ groupId: g.id, ...(text(g.attributes.referenceName) ? { groupName: text(g.attributes.referenceName) } : {}), subCursor: lists[i]!.cursor! }] : []);
  return { rows, incomplete: Boolean(groupList.incomplete || lists.some(l => l.incomplete)), cursor: nextPendingSubCursor(truncatedGroups, groupList.cursor) };
}

const subscriptionSubmitOptions = (api: AppStoreConnectApi, appId: string) => ({
  singular: "subscription", plural: "subscriptions", listAction: "subscriptions",
  load: async () => (await subscriptions(api, appId, true)).rows,
  draftItems: (chosen: SubRow[]) => [
    ...[...new Set(chosen.map(r => r.groupId))].map(id => ({ kind: "subscriptionGroups" as const, id })),
    ...chosen.map(r => ({ kind: "subscriptions" as const, id: r.id })),
  ],
});

export const APP_STORE_CONNECT_SUBSCRIPTION_ACTIONS: Record<string, ConnectorAction> = {
  subscriptions: appAction("read", appCursorStatement, async ({ api, app, input }) => {
    const { rows, incomplete, cursor } = await subscriptions(api, app.id, false, input.cursor);
    const s = shieldJson(rows);
    return unshieldValue(mbt.ascFormatSubscriptionsSummary(input.app!, s.json, incomplete, cursor ?? ""), s.shielded);
  }),
  submit_subscriptions: appAction("write", productsStatement,
    async ({ api, app, input }) => submitReadyProducts(api, app.id, input, subscriptionSubmitOptions(api, app.id)),
    async ({ api, app, input }) => prepareReadyProducts(api, app.id, input, subscriptionSubmitOptions(api, app.id))),
};
