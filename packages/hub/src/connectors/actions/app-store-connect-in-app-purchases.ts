import type { AppStoreConnectApi } from "../app-store-connect-api";
import { text } from "../event-format";
import type { ConnectorAction } from "../provider";
import { appAction, appCursorStatement, ascTable } from "./app-store-connect";
import { prepareReadyProducts, productsStatement, submitReadyProducts } from "./app-store-connect-subscriptions";
import { quoteRetrievedText } from "./common";
import { cell } from "./google-report";

async function inAppPurchases(api: AppStoreConnectApi, appId: string, complete: boolean, cursor?: string) {
  const path = `/v1/apps/${encodeURIComponent(appId)}/inAppPurchasesV2`;
  const query = { "fields[inAppPurchases]": "productId,name,inAppPurchaseType,state", limit: "200" };
  const result = complete
    ? {
      ...await api.listComplete(path, query, {
        incompleteMessage: "Apple returned more In-App Purchases than this action can inspect; no purchases were submitted",
      }),
      incomplete: false, cursor: undefined as string | undefined,
    }
    : await api.listPreview(path, query, cursor ? { cursor } : undefined);
  return {
    incomplete: result.incomplete, cursor: result.cursor,
    rows: result.rows.map(r => ({
      id: r.id, productId: text(r.attributes.productId), name: text(r.attributes.name),
      type: text(r.attributes.inAppPurchaseType), state: text(r.attributes.state) || "UNKNOWN",
    })),
  };
}

const purchaseSubmitOptions = (api: AppStoreConnectApi, appId: string) => ({
  singular: "In-App Purchase", plural: "In-App Purchases", listAction: "in_app_purchases",
  load: async () => (await inAppPurchases(api, appId, true)).rows,
  draftItems: (chosen: Awaited<ReturnType<typeof inAppPurchases>>["rows"]) => chosen.map(r => ({ kind: "inAppPurchases" as const, id: r.id })),
});

export const APP_STORE_CONNECT_IN_APP_PURCHASE_ACTIONS: Record<string, ConnectorAction> = {
  in_app_purchases: appAction("read", appCursorStatement, async ({ api, app, input }) => {
    const { rows, incomplete, cursor } = await inAppPurchases(api, app.id, false, input.cursor);
    const lines = rows.map(r => [cell(r.productId), cell(r.name), cell(r.type), cell(r.state)].join("\t"));
    return `One-time In-App Purchases of ${input.app}:\n`
      + quoteRetrievedText(ascTable("product id\tname\ttype\tstate", lines, "(none)"))
      + (incomplete ? `\nApple returned more purchases; this list is incomplete.${cursor ? ` Continue with cursor:${cursor}` : ""}` : "");
  }),
  submit_in_app_purchases: appAction("write", productsStatement,
    async ({ api, app, input }) => submitReadyProducts(api, app.id, input, purchaseSubmitOptions(api, app.id)),
    async ({ api, app, input }) => prepareReadyProducts(api, app.id, input, purchaseSubmitOptions(api, app.id))),
};
