import * as mbt from "#mbt/connectors_and_product_core";
import { shieldJson, shieldText, unshieldValue } from "../../mbt-json";
import { appleResource, optional404, relatedId, relatedIds, relation, type AppleResource, type AppStoreConnectApi } from "../app-store-connect-api";
import { text } from "../event-format";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionStatement } from "../provider";
import { appAction, reviewDetail, versionAction } from "./app-store-connect";
import { cell } from "./google-report";

const infoState = (row: AppleResource) => text(row.attributes.state) || text(row.attributes.appStoreState) || "UNKNOWN";

const parseListingAction = (name: string, stmt: ConnectorActionStatement): Record<string, string> | string => {
  const a = shieldText(stmt.target), b = shieldText(stmt.text);
  const out = unshieldValue(JSON.parse(mbt.ascParseListingActionJson(name, a.text, b.text)) as { ok: boolean; value?: Record<string, string>; error?: string }, a.shielded || b.shielded);
  return out.ok ? out.value! : out.error!;
};

async function appInfos(api: AppStoreConnectApi, app: AppleResource) {
  const { rows, included } = await api.listComplete(`/v1/apps/${encodeURIComponent(app.id)}/appInfos`, {
    include: "primaryCategory,secondaryCategory,appInfoLocalizations,ageRatingDeclaration", limit: "10", "limit[appInfoLocalizations]": "50",
    "fields[appInfos]": "state,appStoreState,appStoreAgeRating,primaryCategory,secondaryCategory,appInfoLocalizations,ageRatingDeclaration",
    "fields[appInfoLocalizations]": "locale,name,subtitle,privacyPolicyUrl,privacyChoicesUrl",
  });
  if (!rows.length) throw new ProviderRequestError(404, "App Store Connect returned no app info for this app");
  const byId = new Map(included.map(row => [`${row.type}:${row.id}`, row]));
  return {
    rows, included,
    localizations: (info: AppleResource) => relatedIds(info, "appInfoLocalizations").flatMap(id => byId.get(`appInfoLocalizations:${id}`) ?? []),
  };
}

function editableInfo(rows: AppleResource[]): AppleResource {
  return rows[mbt.ascSelectEditableInfoIndex(shieldJson(rows).json)] ?? rows[0]!;
}

async function priceLines(api: AppStoreConnectApi, app: AppleResource): Promise<string[]> {
  const schedule = appleResource((await optional404(api.request(`/v1/apps/${encodeURIComponent(app.id)}/appPriceSchedule`,
    { query: { include: "baseTerritory", "fields[appPriceSchedules]": "baseTerritory" } })))?.data);
  if (!schedule) return ["price: not set"];
  const { rows, included, incomplete } = await api.listPreview(`/v1/appPriceSchedules/${encodeURIComponent(schedule.id)}/manualPrices`, {
    include: "appPricePoint,territory", "fields[appPrices]": "startDate,endDate,appPricePoint,territory", "fields[appPricePoints]": "customerPrice", limit: "20",
  }, 1);
  const points = new Map(included.filter(row => row.type === "appPricePoints").map(row => [row.id, text(row.attributes.customerPrice)]));
  return [
    `price (base territory ${relatedId(schedule, "baseTerritory") ?? "?"}):`,
    ...rows.map(price => `  ${relatedId(price, "territory") ?? "?"} ${points.get(relatedId(price, "appPricePoint") ?? "") ?? "?"} from ${cell(price.attributes.startDate) || "now"} to ${cell(price.attributes.endDate) || "open"}`),
    ...(incomplete ? ["  (more prices not shown)"] : []),
  ];
}

export const APP_STORE_CONNECT_LISTING_ACTIONS: Record<string, ConnectorAction> = {
  read_app: appAction("read", s => parseListingAction("read_app", s), async ({ api, app, input }) => {
    const [infos, price, availability] = await Promise.all([
      appInfos(api, app), priceLines(api, app),
      optional404(api.request(`/v1/apps/${encodeURIComponent(app.id)}/appAvailabilityV2`, { query: { "fields[appAvailabilities]": "availableInNewTerritories" } })),
    ]);
    const sA = shieldJson(app), sR = shieldJson(infos.rows), sI = shieldJson(infos.included), sP = shieldJson(price), sAv = shieldJson(appleResource(availability?.data) ?? null);
    return unshieldValue(
      mbt.ascFormatReadAppJson(input.app!, sA.json, sR.json, sI.json, sP.json, sAv.json),
      sA.shielded || sR.shielded || sI.shielded || sP.shielded || sAv.shielded,
    );
  }),
  set_app_info: appAction("write", s => parseListingAction("set_app_info", s), async ({ api, app, input }) => {
    const infos = await appInfos(api, app), info = editableInfo(infos.rows);
    const localized = JSON.parse(input.localized!) as Record<string, string>;
    const categories = Object.entries(JSON.parse(input.categories!) as Record<string, string>);
    const changed = [...Object.keys(localized).map(name => `${input.locale} ${name}`), ...categories.map(([name]) => name), ...(input.rights ? ["contentRightsDeclaration"] : [])];
    if (Object.keys(localized).length) {
      const existing = infos.localizations(info).find(row => text(row.attributes.locale).toLowerCase() === input.locale!.toLowerCase());
      if (existing) {
        await api.request(`/v1/appInfoLocalizations/${encodeURIComponent(existing.id)}`, { method: "PATCH", data: { type: "appInfoLocalizations", id: existing.id, attributes: localized } });
      } else {
        await api.request("/v1/appInfoLocalizations", {
          method: "POST", data: { type: "appInfoLocalizations", attributes: { locale: input.locale, ...localized }, relationships: { appInfo: relation("appInfos", info.id) } },
        });
      }
    }
    if (categories.length) {
      await api.request(`/v1/appInfos/${encodeURIComponent(info.id)}`, {
        method: "PATCH", data: { type: "appInfos", id: info.id, relationships: Object.fromEntries(categories.map(([name, id]) => [name, relation("appCategories", id)])) },
      });
    }
    if (input.rights) {
      await api.request(`/v1/apps/${encodeURIComponent(app.id)}`, { method: "PATCH", data: { type: "apps", id: app.id, attributes: { contentRightsDeclaration: input.rights } } });
    }
    return `Updated ${changed.join(", ")} of ${input.app} (app info ${infoState(info)}).`;
  }),
  set_age_rating: appAction("write", s => parseListingAction("set_age_rating", s), async ({ api, app, input }) => {
    const info = editableInfo((await appInfos(api, app)).rows);
    const declaration = relatedId(info, "ageRatingDeclaration");
    if (!declaration) throw new ProviderRequestError(502, "App Store Connect did not return the app's age rating declaration");
    const answers = JSON.parse(input.answers!) as Record<string, unknown>;
    await api.request(`/v1/ageRatingDeclarations/${encodeURIComponent(declaration)}`, {
      method: "PATCH", data: { type: "ageRatingDeclarations", id: declaration, attributes: answers },
    });
    return `Set ${Object.keys(answers).length} age rating answer(s) of ${input.app}: ${Object.keys(answers).join(", ")}. Apple computes the rating from all answers; read_app shows it.`;
  }),
  set_price: appAction("write", s => parseListingAction("set_price", s), async ({ api, app, input }) => {
    const { rows } = await api.listComplete(`/v1/apps/${encodeURIComponent(app.id)}/appPricePoints`, { "filter[territory]": input.territory!, "fields[appPricePoints]": "customerPrice", limit: "200" });
    const point = rows.find(row => text(row.attributes.customerPrice) !== "" && Number(row.attributes.customerPrice) === Number(input.price));
    if (!point) throw new ProviderRequestError(404, `Apple has no ${input.price} price point in ${input.territory}; choose one of its price points`);
    await api.request("/v1/appPriceSchedules", {
      method: "POST",
      data: { type: "appPriceSchedules", attributes: {}, relationships: { app: relation("apps", app.id), baseTerritory: relation("territories", input.territory!), manualPrices: { data: [{ type: "appPrices", id: "${price}" }] } } },
      included: [{ type: "appPrices", id: "${price}", attributes: { startDate: null, endDate: null }, relationships: { appPricePoint: relation("appPricePoints", point.id) } }],
    });
    return `Set the price of ${input.app} to ${Number(input.price) === 0 ? "free" : `${input.price} in ${input.territory}`}; Apple derives the other territories' prices from it.`;
  }),
  set_availability: appAction("write", s => parseListingAction("set_availability", s), async ({ api, app, input }) => {
    const known = (await api.listComplete("/v1/territories", { limit: "200" })).rows.map(row => row.id);
    const existing = appleResource((await optional404(api.request(`/v1/apps/${encodeURIComponent(app.id)}/appAvailabilityV2`)))?.data);
    const current = existing
      ? (await api.listComplete(`/v2/appAvailabilities/${encodeURIComponent(existing.id)}/territoryAvailabilities`,
        { include: "territory", "fields[territoryAvailabilities]": "available,territory", limit: "200" })).rows
      : [];
    const plan = JSON.parse(mbt.ascPlanAvailabilityChangesJson(input.territories ?? "", JSON.stringify(known), shieldJson(current).json)) as {
      ok: boolean; chosen?: string[]; changes?: Array<{ id: string; available: boolean }>; changeSummary?: string; status?: number; error?: string;
    };
    if (!plan.ok) throw new ProviderRequestError(plan.status ?? 400, plan.error ?? "Invalid availability");
    const chosen = plan.chosen!;
    if (!existing) {
      const local = (code: string) => `\${territory-${code}}`;
      await api.request("/v2/appAvailabilities", {
        method: "POST",
        data: {
          type: "appAvailabilities", attributes: { availableInNewTerritories: input.future === "true" },
          relationships: { app: relation("apps", app.id), territoryAvailabilities: { data: known.map(code => ({ type: "territoryAvailabilities", id: local(code) })) } },
        },
        included: known.map(code => ({
          type: "territoryAvailabilities", id: local(code), attributes: { available: chosen.includes(code) },
          relationships: { territory: relation("territories", code) },
        })),
      });
      return `Made ${input.app} available in ${chosen.length} of ${known.length} territories; new territories are ${input.future === "true" ? "" : "not "}added automatically.`;
    }
    for (const ch of plan.changes!) {
      await api.request(`/v1/territoryAvailabilities/${encodeURIComponent(ch.id)}`, {
        method: "PATCH", data: { type: "territoryAvailabilities", id: ch.id, attributes: { available: ch.available } },
      });
    }
    return `${input.app} is now available in ${chosen.length} territories; changed ${plan.changes!.length}` +
      (plan.changes!.length ? `: ${plan.changeSummary}.` : ".") +
      " Whether new territories are added automatically is set when the availability is first created.";
  }),
  set_review_contact: versionAction("write", s => parseListingAction("set_review_contact", s), async ({ api, input, version }) => {
    const attributes = JSON.parse(input.contact!) as Record<string, unknown>;
    const existing = await reviewDetail(api, version);
    if (existing) {
      await api.request(`/v1/appStoreReviewDetails/${encodeURIComponent(existing.id)}`, { method: "PATCH", quiet: true, data: { type: "appStoreReviewDetails", id: existing.id, attributes } });
    } else {
      await api.request("/v1/appStoreReviewDetails", {
        method: "POST", quiet: true, data: { type: "appStoreReviewDetails", attributes, relationships: { appStoreVersion: relation("appStoreVersions", version.id) } },
      });
    }
    return `Set the App Review ${Object.keys(attributes).join(", ")} of ${input.app} ${input.version}.` +
      (attributes.demoAccountRequired === true ? " Save demo credentials in private reviewSetup Credentials and apply set_review_setup for this version." : "");
  }),
};
