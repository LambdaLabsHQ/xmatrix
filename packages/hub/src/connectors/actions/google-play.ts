import * as mbt from "#mbt/connectors_and_product_core";
import { shieldJson, shieldText, unshieldValue } from "../../mbt-json";
import { play, playApps, playRequest } from "../google-play-api";
import { record, text } from "../event-format";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionStatement } from "../provider";
import { GOOGLE_PLAY_ANALYTICS_ACTIONS } from "./google-play-analytics";
import { GOOGLE_PLAY_OPERATION_ACTIONS, playOutput } from "./google-play-operations";

function parsePlayAction(action: string, statement: ConnectorActionStatement): Record<string, string> | string {
  const sT = shieldText(statement.target), sX = shieldText(statement.text);
  const res = unshieldValue(JSON.parse(mbt.gplayParseActionJson(action, sT.text, sX.text)) as {
    ok: boolean; value?: Record<string, string>; bodyObj?: Record<string, unknown>; priceObj?: Record<string, unknown>; error?: string;
  }, sT.shielded || sX.shielded);
  if (!res.ok) return res.error!;
  const val = res.value!;
  if (action === "release") {
    try { playRequest("edits.tracks.update", { path: { packageName: val.packageName!, editId: "e", track: val.track! }, body: res.bodyObj }); }
    catch (error) { return error instanceof Error ? error.message : "invalid release"; }
  } else if (action === "base_plan" || action === "one_time_product") {
    try { playRequest("monetization.convertRegionPrices", { path: { packageName: val.packageName! }, body: { price: res.priceObj } }); }
    catch (error) { return error instanceof Error ? error.message : "invalid price"; }
  }
  return val;
}

async function regionPrices(credentials: Readonly<Record<string, string>>, packageName: string, region: string, price: Record<string, unknown>) {
  const converted = await play(credentials, "monetization.convertRegionPrices", { path: { packageName }, body: { price } });
  const res = JSON.parse(mbt.gplayProcessRegionPricesJson(region, JSON.stringify(price), shieldJson(converted).json)) as {
    ok: boolean; regions?: Array<Record<string, unknown>>; home?: Record<string, unknown>; version?: string;
    other?: Record<string, unknown>; status?: number; error?: string;
  };
  if (!res.ok) throw new ProviderRequestError(res.status ?? 400, res.error ?? "Google Play did not return converted region prices");
  return { regions: res.regions!, home: res.home!, version: res.version!, other: res.other! };
}

export const GOOGLE_PLAY_ACTIONS: Record<string, ConnectorAction> = {
  ...GOOGLE_PLAY_OPERATION_ACTIONS,
  ...GOOGLE_PLAY_ANALYTICS_ACTIONS,
  list_apps: {
    effect: "read", requires: ["oauthToken"], parse: s => parsePlayAction("list_apps", s),
    async execute({ credentials }, input) {
      const { apps, nextPageToken } = await playApps(credentials, input.pageToken || undefined);
      return { summary: `${apps.length} app${apps.length === 1 ? "" : "s"} this sign-in can see${nextPageToken ? ` (more: pass pageToken ${nextPageToken})` : ""}:\n${playOutput(apps)}` };
    },
  },
  tracks: {
    effect: "read", requires: ["oauthToken"], parse: s => parsePlayAction("tracks", s),
    async execute({ credentials }, input) {
      const packageName = input.packageName!;
      if (input.editId) {
        const s = shieldJson(await play(credentials, "edits.tracks.list", { path: { packageName, editId: input.editId } }));
        return { summary: `${packageName} tracks as edit ${input.editId} holds them:\n${playOutput(unshieldValue(JSON.parse(mbt.gplayProjectTracksJson(true, s.json)), s.shielded))}` };
      }
      const listed = await Promise.all((JSON.parse(input.tracks!) as string[]).map(async track => ({
        track, listed: await play(credentials, "applications.tracks.releases.list", { path: { parent: `applications/${packageName}/tracks/${track}` } }),
      })));
      const s = shieldJson(listed);
      return { summary: `${packageName} releases per track (no edit opened; name a custom track to include it):\n${playOutput(unshieldValue(JSON.parse(mbt.gplayProjectTracksJson(false, s.json)), s.shielded))}` };
    },
  },
  base_plans: {
    effect: "read", requires: ["oauthToken"], parse: s => parsePlayAction("base_plans", s),
    async execute({ credentials }, input) {
      const s = shieldJson(await play(credentials, "monetization.subscriptions.get", { path: { packageName: input.packageName!, productId: input.productId! } }));
      const plans = unshieldValue(JSON.parse(mbt.gplayProjectBasePlansJson(input.region!, s.json)) as unknown[], s.shielded);
      return { summary: `${input.productId} has ${plans.length} base plan${plans.length === 1 ? "" : "s"}, as Google Play stores them (price shown for ${input.region}):\n${playOutput(plans)}` };
    },
  },
  base_plan: {
    effect: "write", requires: ["oauthToken"], parse: s => parsePlayAction("base_plan", s),
    async execute(context, input) {
      const { credentials } = context, packageName = input.packageName!, productId = input.productId!, basePlanId = input.basePlanId!;
      const path = { packageName, productId };
      const subscription = await play(credentials, "monetization.subscriptions.get", { path });
      const existing = (Array.isArray(subscription.basePlans) ? subscription.basePlans : []).map(record);
      if (existing.some(plan => plan.basePlanId === basePlanId)) {
        throw new ProviderRequestError(409, `${productId} already has base plan ${basePlanId}; change it with api_plan and api_write`);
      }
      const { regions, home, version, other } = await regionPrices(credentials, packageName, input.region!, JSON.parse(input.price!) as Record<string, unknown>);
      const plan = {
        basePlanId, autoRenewingBasePlanType: { billingPeriodDuration: input.period! },
        regionalConfigs: regions.map(region => ({ regionCode: region.regionCode, newSubscriberAvailability: true, price: region.price })),
        otherRegionsConfig: { usdPrice: other.usdPrice, eurPrice: other.eurPrice, newSubscriberAvailability: true },
      };
      await context.authorizeWrite?.();
      await play(credentials, "monetization.subscriptions.patch", {
        path, query: { updateMask: "basePlans", "regionsVersion.version": version },
        body: { packageName, productId, basePlans: [...existing.map(({ state: _state, ...kept }) => kept), plan] },
      });
      const activated = input.activate ? await play(credentials, "monetization.subscriptions.basePlans.activate",
        { path: { ...path, basePlanId }, body: { packageName, productId, basePlanId } }) : undefined;
      const state = activated ? text(record((Array.isArray(activated.basePlans) ? activated.basePlans : []).map(record).find(item => item.basePlanId === basePlanId)).state) : "DRAFT";
      return {
        summary: `Google Play saved base plan ${basePlanId} on ${productId}: ${input.period}, ${state || "saved"}, priced in ${regions.length} regions (regions version ${version}).\n` +
          playOutput({ [text(home.regionCode)]: home.price, otherRegions: plan.otherRegionsConfig }) +
          "\nRead monetization.subscriptions.get to see every regional price.",
      };
    },
  },
  one_time_product: {
    effect: "write", requires: ["oauthToken"], parse: s => parsePlayAction("one_time_product", s),
    async execute(context, input) {
      const { credentials } = context, packageName = input.packageName!, productId = input.productId!, purchaseOptionId = input.purchaseOptionId!;
      const path = { packageName, productId };
      const existing = await play(credentials, "monetization.onetimeproducts.get", { path }).catch(error => {
        if (error instanceof ProviderRequestError && error.status === 404) return undefined;
        throw error;
      });
      if (existing) throw new ProviderRequestError(409, `${packageName} already has one-time product ${productId}; change it with api_plan and api_write`);
      const { regions, home, version, other } = await regionPrices(credentials, packageName, input.region!, JSON.parse(input.price!) as Record<string, unknown>);
      const product = {
        packageName, productId, listings: [{ languageCode: input.language!, title: input.title!, description: input.description! }],
        purchaseOptions: [{
          purchaseOptionId, buyOption: { legacyCompatible: true },
          regionalPricingAndAvailabilityConfigs: regions.map(region => ({ regionCode: region.regionCode, price: region.price, availability: "AVAILABLE" })),
          newRegionsConfig: { usdPrice: other.usdPrice, eurPrice: other.eurPrice, availability: "AVAILABLE" },
        }],
      };
      await context.authorizeWrite?.();
      await play(credentials, "monetization.onetimeproducts.patch", { path, query: { allowMissing: true, updateMask: "listings,purchaseOptions", "regionsVersion.version": version }, body: product });
      const activated = input.activate ? await play(credentials, "monetization.onetimeproducts.purchaseOptions.batchUpdateStates", {
        path, body: { requests: [{ activatePurchaseOptionRequest: { packageName, productId, purchaseOptionId } }] },
      }) : undefined;
      const state = activated ? text(record((Array.isArray(activated.oneTimeProducts) ? activated.oneTimeProducts : []).map(record)
        .flatMap(item => Array.isArray(item.purchaseOptions) ? item.purchaseOptions.map(record) : []).find(option => option.purchaseOptionId === purchaseOptionId)).state) : "DRAFT";
      return {
        summary: `Google Play saved one-time product ${productId} (purchase option ${purchaseOptionId}): ${state || "saved"}, priced in ${regions.length} regions (regions version ${version}).\n` +
          playOutput({ [text(home.regionCode)]: home.price, newRegions: product.purchaseOptions[0]!.newRegionsConfig }) +
          "\nRead monetization.onetimeproducts.get to see every regional price.",
      };
    },
  },
  release: {
    effect: "write", requires: ["oauthToken"], parse: s => parsePlayAction("release", s),
    async execute(context, input) {
      const { credentials } = context, packageName = input.packageName!;
      await context.authorizeWrite?.();
      const opened = !input.editId;
      const editId = input.editId ?? text((await play(credentials, "edits.insert", { path: { packageName }, body: {} })).id);
      if (!mbt.gplayIsValidEditId(editId)) throw new ProviderRequestError(502, "Google Play did not open an edit");
      try {
        const track = await play(credentials, "edits.tracks.update", { path: { packageName, editId, track: input.track! }, body: JSON.parse(input.body!) });
        const committed = await play(credentials, "edits.commit", {
          path: { packageName, editId }, ...(input.changesNotSentForReview ? { query: { changesNotSentForReview: true } } : {}),
        });
        return { summary: `Google Play committed edit ${text(committed.id) || editId}: ${input.track} now has\n${playOutput(track.releases)}\nRun tracks to see the published state.` };
      } catch (error) {
        if (opened) await play(credentials, "edits.delete", { path: { packageName, editId } }).catch(() => undefined);
        throw error;
      }
    },
  },
};
