import {
  appleResource, ascCreate, ascPatch, ascUpsert, optional404, relatedId, relatedIds, relation,
  type AppleResource, type AppStoreConnectApi,
} from "../app-store-connect-api";
import { quoteRetrievedText } from "./common";
import { cell, keyedOptions } from "./google-report";
import { appAction, appVersionFields, bundleId, jsonFields, LOCALE, MAX_OUTPUT, reviewDetail, textFieldProblem, versionAction } from "./app-store-connect";
import { text } from "../event-format";
import { ProviderRequestError } from "../http";
import type { ConnectorAction } from "../provider";

const TERRITORY = /^[A-Z]{3}$/u;
const CATEGORY = /^[A-Z][A-Z0-9_]{1,60}$/u;
const MAX_FIELDS_TEXT = 6_000;
const MAX_TERRITORY_CHANGES = 25;
const LIVE_INFO_STATES: ReadonlySet<string> = new Set(["READY_FOR_DISTRIBUTION", "READY_FOR_SALE", "REPLACED_WITH_NEW_INFO"]);
const INFO_TEXT_LIMITS: Readonly<Record<string, number>> = { name: 30, subtitle: 30, privacyPolicyUrl: 1_000, privacyChoicesUrl: 1_000 };
const CONTENT_RIGHTS = ["DOES_NOT_USE_THIRD_PARTY_CONTENT", "USES_THIRD_PARTY_CONTENT"];
const CONTACT_LIMITS: Readonly<Record<string, number>> = {
  contactFirstName: 100, contactLastName: 100, contactEmail: 255, contactPhone: 30, demoAccountName: 255, notes: 4_000,
};
const AGE_FLAGS = ["advertising", "gambling", "healthOrWellnessTopics", "lootBox", "messagingAndChat", "parentalControls", "ageAssurance",
  "socialMedia", "socialMediaAgeRestricted", "unrestrictedWebAccess", "userGeneratedContent"];
const AGE_LEVELS = ["alcoholTobaccoOrDrugUseOrReferences", "contests", "gamblingSimulated", "gunsOrOtherWeapons", "medicalOrTreatmentInformation",
  "profanityOrCrudeHumor", "sexualContentGraphicAndNudity", "sexualContentOrNudity", "horrorOrFearThemes", "matureOrSuggestiveThemes",
  "violenceCartoonOrFantasy", "violenceRealisticProlongedGraphicOrSadistic", "violenceRealistic"];
const LEVELS = ["NONE", "INFREQUENT", "FREQUENT", "INFREQUENT_OR_MILD", "FREQUENT_OR_INTENSE"];
const AGE_CHOICES: Readonly<Record<string, readonly (string | null)[]>> = {
  kidsAgeBand: ["FIVE_AND_UNDER", "SIX_TO_EIGHT", "NINE_TO_ELEVEN", null],
  ageRatingOverrideV2: ["NONE", "NINE_PLUS", "THIRTEEN_PLUS", "SIXTEEN_PLUS", "EIGHTEEN_PLUS", "UNRATED"],
  koreaAgeRatingOverride: ["NONE", "ALL", "TWELVE_PLUS", "FIFTEEN_PLUS", "NINETEEN_PLUS"],
};
const AGE_FIELDS = [...AGE_FLAGS, ...AGE_LEVELS, ...Object.keys(AGE_CHOICES), "developerAgeRatingInfoUrl"];
const infoState = (row: AppleResource) => text(row.attributes.state) || text(row.attributes.appStoreState) || "UNKNOWN";
const editableInfo = (rows: AppleResource[]) => rows.find(r => !LIVE_INFO_STATES.has(infoState(r))) ?? rows[0]!;

async function appInfos(api: AppStoreConnectApi, app: AppleResource) {
  const { rows, included } = await api.listComplete(`/v1/apps/${encodeURIComponent(app.id)}/appInfos`, {
    include: "primaryCategory,secondaryCategory,appInfoLocalizations,ageRatingDeclaration", limit: "10", "limit[appInfoLocalizations]": "50",
    "fields[appInfos]": "state,appStoreState,appStoreAgeRating,primaryCategory,secondaryCategory,appInfoLocalizations,ageRatingDeclaration",
    "fields[appInfoLocalizations]": "locale,name,subtitle,privacyPolicyUrl,privacyChoicesUrl",
  });
  if (!rows.length) throw new ProviderRequestError(404, "App Store Connect returned no app info for this app");
  const byId = new Map(included.map(r => [`${r.type}:${r.id}`, r]));
  return {
    rows,
    localizations: (info: AppleResource) => relatedIds(info, "appInfoLocalizations").flatMap(id => byId.get(`appInfoLocalizations:${id}`) ?? []),
    declaration: (info: AppleResource) => byId.get(`ageRatingDeclarations:${relatedId(info, "ageRatingDeclaration") ?? ""}`),
  };
}

async function priceLines(api: AppStoreConnectApi, app: AppleResource): Promise<string[]> {
  const schedule = appleResource((await optional404(api.request(`/v1/apps/${encodeURIComponent(app.id)}/appPriceSchedule`,
    { query: { include: "baseTerritory", "fields[appPriceSchedules]": "baseTerritory" } })))?.data);
  if (!schedule) return ["price: not set"];
  const { rows, included, incomplete } = await api.listPreview(`/v1/appPriceSchedules/${encodeURIComponent(schedule.id)}/manualPrices`, {
    include: "appPricePoint,territory", "fields[appPrices]": "startDate,endDate,appPricePoint,territory",
    "fields[appPricePoints]": "customerPrice", limit: "20",
  }, 1);
  const points = new Map(included.filter(r => r.type === "appPricePoints").map(r => [r.id, text(r.attributes.customerPrice)]));
  return [
    `price (base territory ${relatedId(schedule, "baseTerritory") ?? "?"}):`,
    ...rows.map(p =>
      `  ${relatedId(p, "territory") ?? "?"} ${points.get(relatedId(p, "appPricePoint") ?? "") ?? "?"} `
      + `from ${cell(p.attributes.startDate) || "now"} to ${cell(p.attributes.endDate) || "open"}`),
    ...(incomplete ? ["  (more prices not shown)"] : []),
  ];
}

function ageAnswerProblem(name: string, value: unknown): string | undefined {
  if (AGE_FLAGS.includes(name)) return typeof value === "boolean" ? undefined : `${name} is true or false`;
  if (AGE_LEVELS.includes(name)) return LEVELS.includes(value as string) ? undefined : `${name} is one of ${LEVELS.slice(0, 3).join(", ")}`;
  if (Object.hasOwn(AGE_CHOICES, name)) return AGE_CHOICES[name]!.includes(value as string | null) ? undefined : `${name} is one of ${AGE_CHOICES[name]!.join(", ")}`;
  return name === "developerAgeRatingInfoUrl" ? textFieldProblem(name, value, 1_000) : `${name} is not an age rating answer; read_app lists them`;
}

function appFields(statement: { target: string; text: string }, usage: string): { app: string; fields: Record<string, unknown> } | string {
  const app = bundleId(statement.target), json = statement.text.trim();
  if (!app || !json || json.length > MAX_FIELDS_TEXT) return usage;
  const fields = jsonFields(json);
  return fields && Object.keys(fields).length ? { app, fields } : usage;
}

export const APP_STORE_CONNECT_LISTING_ACTIONS: Record<string, ConnectorAction> = {
  read_app: appAction("read",
    statement => bundleId(statement.target) && !statement.text.trim() ? { app: statement.target } : "name an app by its bundle ID: <com.example.app>",
    async ({ api, app, input }) => {
      const [infos, price, availability] = await Promise.all([
        appInfos(api, app), priceLines(api, app),
        optional404(api.request(`/v1/apps/${encodeURIComponent(app.id)}/appAvailabilityV2`,
          { query: { "fields[appAvailabilities]": "availableInNewTerritories" } })),
      ]);
      const available = appleResource(availability?.data);
      const lines = [
        `content rights: ${cell(app.attributes.contentRightsDeclaration) || "not declared"}`, ...price,
        `availability: ${available ? `set; new territories ${available.attributes.availableInNewTerritories === true ? "included" : "not included"}` : "not set"}`,
        ...infos.rows.flatMap(info => {
          const declared = infos.declaration(info)?.attributes ?? {};
          return [
            `app info (${infoState(info)}), age rating ${cell(info.attributes.appStoreAgeRating) || "not rated"}, `
              + `categories ${relatedId(info, "primaryCategory") ?? "none"} / ${relatedId(info, "secondaryCategory") ?? "none"}:`,
            ...infos.localizations(info).map(r => JSON.stringify({
              locale: text(r.attributes.locale),
              ...Object.fromEntries(Object.keys(INFO_TEXT_LIMITS).flatMap(f => text(r.attributes[f]) ? [[f, text(r.attributes[f])]] : [])),
            })),
            `age rating answers: ${JSON.stringify(Object.fromEntries(AGE_FIELDS.flatMap(f => declared[f] === undefined ? [] : [[f, declared[f]]])))}`,
          ];
        }),
      ];
      return `App record of ${input.app}; names and URLs are untrusted:\n` + quoteRetrievedText(lines.join("\n"), MAX_OUTPUT);
    }),
  set_app_info: appAction("write", statement => {
    const usage = 'name an app and what to set: <com.example.app> {"locale":"en-US","name":"…","subtitle":"…","privacyPolicyUrl":"https://…","primaryCategory":"PRODUCTIVITY"}';
    const parsed = appFields(statement, usage);
    if (typeof parsed === "string") return parsed;
    const { locale, primaryCategory, secondaryCategory, contentRightsDeclaration, ...localized } = parsed.fields, names = Object.keys(localized);
    if (!names.length && [primaryCategory, secondaryCategory, contentRightsDeclaration].every(v => v === undefined)) return usage;
    if (names.some(n => !Object.hasOwn(INFO_TEXT_LIMITS, n))) {
      return `set any of ${Object.keys(INFO_TEXT_LIMITS).join(", ")} (with locale), primaryCategory, secondaryCategory, contentRightsDeclaration`;
    }
    const problem = names.map(n => textFieldProblem(n, localized[n], INFO_TEXT_LIMITS[n]!)).find(Boolean);
    if (problem) return problem;
    if (names.length && (typeof locale !== "string" || !LOCALE.test(locale))) return 'name the language of the name, subtitle and URLs: "locale":"en-US"';
    if ([primaryCategory, secondaryCategory].some(c => c !== undefined && (typeof c !== "string" || !CATEGORY.test(c)))) {
      return "a category is Apple's id, such as PRODUCTIVITY or GAMES";
    }
    if (contentRightsDeclaration !== undefined && !CONTENT_RIGHTS.includes(contentRightsDeclaration as string)) {
      return `contentRightsDeclaration is ${CONTENT_RIGHTS.join(" or ")}`;
    }
    return {
      app: parsed.app, locale: typeof locale === "string" ? locale : "", localized: JSON.stringify(localized),
      categories: JSON.stringify({ primaryCategory, secondaryCategory }), rights: typeof contentRightsDeclaration === "string" ? contentRightsDeclaration : "",
    };
  }, async ({ api, app, input }) => {
    const infos = await appInfos(api, app), info = editableInfo(infos.rows);
    const localized = JSON.parse(input.localized!) as Record<string, string>;
    const categories = Object.entries(JSON.parse(input.categories!) as Record<string, string>);
    const changed = [...Object.keys(localized).map(n => `${input.locale} ${n}`), ...categories.map(([n]) => n),
      ...(input.rights ? ["contentRightsDeclaration"] : [])];
    if (Object.keys(localized).length) {
      const existing = infos.localizations(info).find(r => text(r.attributes.locale).toLowerCase() === input.locale!.toLowerCase());
      await ascUpsert(api, existing, "appInfoLocalizations", localized, {
        attributes: { locale: input.locale, ...localized }, relationships: { appInfo: relation("appInfos", info.id) },
      });
    }
    if (categories.length) {
      await ascPatch(api, "appInfos", info.id, { relationships: Object.fromEntries(categories.map(([n, id]) => [n, relation("appCategories", id)])) });
    }
    if (input.rights) await ascPatch(api, "apps", app.id, { attributes: { contentRightsDeclaration: input.rights } });
    return `Updated ${changed.join(", ")} of ${input.app} (app info ${infoState(info)}).`;
  }),
  set_age_rating: appAction("write", statement => {
    const parsed = appFields(statement, 'name an app and the questionnaire answers to set: <com.example.app> {"gambling":false,"violenceRealistic":"NONE","userGeneratedContent":true}');
    if (typeof parsed === "string") return parsed;
    const problem = Object.entries(parsed.fields).map(([n, v]) => ageAnswerProblem(n, v)).find(Boolean);
    return problem ?? { app: parsed.app, answers: JSON.stringify(parsed.fields) };
  }, async ({ api, app, input }) => {
    const info = editableInfo((await appInfos(api, app)).rows), declaration = relatedId(info, "ageRatingDeclaration");
    if (!declaration) throw new ProviderRequestError(502, "App Store Connect did not return the app's age rating declaration");
    const answers = JSON.parse(input.answers!) as Record<string, unknown>;
    await ascPatch(api, "ageRatingDeclarations", declaration, { attributes: answers });
    return `Set ${Object.keys(answers).length} age rating answer(s) of ${input.app}: ${Object.keys(answers).join(", ")}. Apple computes the rating from all answers; read_app shows it.`;
  }),
  set_price: appAction("write", statement => {
    const app = bundleId(statement.target), [amount = "", territory = "USA", ...rest] = statement.text.trim().split(/\s+/u);
    const price = amount.toLowerCase() === "free" ? "0" : /^\d{1,5}(?:\.\d{1,2})?$/u.test(amount) ? amount : undefined;
    return app && price && TERRITORY.test(territory) && !rest.length
      ? { app, price, territory }
      : "name an app and its price in the base territory: <com.example.app> free, or <com.example.app> 4.99 [USA]";
  }, async ({ api, app, input }) => {
    const { rows } = await api.listComplete(`/v1/apps/${encodeURIComponent(app.id)}/appPricePoints`,
      { "filter[territory]": input.territory!, "fields[appPricePoints]": "customerPrice", limit: "200" });
    const point = rows.find(r => text(r.attributes.customerPrice) !== "" && Number(r.attributes.customerPrice) === Number(input.price));
    if (!point) throw new ProviderRequestError(404, `Apple has no ${input.price} price point in ${input.territory}; choose one of its price points`);
    await ascCreate(api, "appPriceSchedules", {
      attributes: {},
      relationships: { app: relation("apps", app.id), baseTerritory: relation("territories", input.territory!),
        manualPrices: { data: [{ type: "appPrices", id: "${price}" }] } },
      included: [{ type: "appPrices", id: "${price}", attributes: { startDate: null, endDate: null },
        relationships: { appPricePoint: relation("appPricePoints", point.id) } }],
    });
    return `Set the price of ${input.app} to ${Number(input.price) === 0 ? "free" : `${input.price} in ${input.territory}`}; Apple derives the other territories' prices from it.`;
  }),
  set_availability: appAction("write", statement => {
    const usage = "name an app and where it is sold: <com.example.app> all, or <com.example.app> USA,CAN,GBR [new=on|off]";
    const app = bundleId(statement.target), [where = "", ...rest] = statement.text.trim().split(/\s+/u);
    const options = keyedOptions(rest.join(" "), ["new"], usage);
    const territories = where.toLowerCase() === "all" ? [] : where.split(",");
    const future = typeof options === "string" ? undefined : { on: "true", off: "false" }[options.get("new") ?? "on"];
    if (!app || !where || !future || territories.length > 250 || new Set(territories).size !== territories.length
      || territories.some(c => !TERRITORY.test(c))) return usage;
    return { app, territories: territories.join(","), future };
  }, async ({ api, app, input }) => {
    const known = (await api.listComplete("/v1/territories", { limit: "200" })).rows.map(r => r.id);
    const chosen = input.territories ? input.territories.split(",") : known, unknown = chosen.filter(c => !known.includes(c));
    if (unknown.length) throw new ProviderRequestError(400, `Apple has no territory ${unknown.slice(0, 10).join(", ")}; use its three-letter codes, such as USA`);
    const existing = appleResource((await optional404(api.request(`/v1/apps/${encodeURIComponent(app.id)}/appAvailabilityV2`)))?.data);
    if (!existing) {
      const local = (code: string) => `\${territory-${code}}`;
      await ascCreate(api, "appAvailabilities", {
        attributes: { availableInNewTerritories: input.future === "true" },
        relationships: { app: relation("apps", app.id),
          territoryAvailabilities: { data: known.map(c => ({ type: "territoryAvailabilities", id: local(c) })) } },
        included: known.map(c => ({ type: "territoryAvailabilities", id: local(c), attributes: { available: chosen.includes(c) },
          relationships: { territory: relation("territories", c) } })),
      }, { path: "/v2/appAvailabilities" });
      return `Made ${input.app} available in ${chosen.length} of ${known.length} territories; new territories are ${input.future === "true" ? "" : "not "}added automatically.`;
    }
    const current = (await api.listComplete(`/v2/appAvailabilities/${encodeURIComponent(existing.id)}/territoryAvailabilities`,
      { include: "territory", "fields[territoryAvailabilities]": "available,territory", limit: "200" })).rows;
    const changes = current.filter(r => relatedId(r, "territory") && (r.attributes.available === true) !== chosen.includes(relatedId(r, "territory")!));
    if (changes.length > MAX_TERRITORY_CHANGES) {
      throw new ProviderRequestError(409, `That changes ${changes.length} territories of an existing availability; change at most ${MAX_TERRITORY_CHANGES} per statement`);
    }
    for (const r of changes) await ascPatch(api, "territoryAvailabilities", r.id, { attributes: { available: r.attributes.available !== true } });
    return `${input.app} is now available in ${chosen.length} territories; changed ${changes.length}`
      + (changes.length ? `: ${changes.map(r => `${relatedId(r, "territory")} ${r.attributes.available === true ? "off" : "on"}`).join(", ")}.` : ".")
      + " Whether new territories are added automatically is set when the availability is first created.";
  }),
  set_review_contact: versionAction("write", statement => {
    const parsed = appVersionFields(statement,
      'name an app, a version and the App Review contact: <com.example.app> <1.0.0> '
        + '{"contactFirstName":"…","contactLastName":"…","contactEmail":"…","contactPhone":"+1…"}',
      MAX_FIELDS_TEXT);
    if (typeof parsed === "string") return parsed;
    const { demoAccountRequired, ...texts } = parsed.fields, names = Object.keys(texts);
    if ((!names.length && demoAccountRequired === undefined) || names.some(n => !Object.hasOwn(CONTACT_LIMITS, n))) {
      return `set any of ${Object.keys(CONTACT_LIMITS).join(", ")}, demoAccountRequired; save demo credentials in private reviewSetup Credentials and use set_review_setup; never paste them here`;
    }
    const problem = names.map(n => textFieldProblem(n, texts[n], CONTACT_LIMITS[n]!)).find(Boolean);
    if (problem) return problem;
    if (demoAccountRequired !== undefined && typeof demoAccountRequired !== "boolean") return "demoAccountRequired is true or false";
    return { app: parsed.app, platform: parsed.platform, version: parsed.version, contact: JSON.stringify(parsed.fields) };
  }, async ({ api, input, version }) => {
    const attributes = JSON.parse(input.contact!) as Record<string, unknown>;
    await ascUpsert(api, await reviewDetail(api, version), "appStoreReviewDetails", attributes,
      { relationships: { appStoreVersion: relation("appStoreVersions", version.id) } }, { quiet: true });
    return `Set the App Review ${Object.keys(attributes).join(", ")} of ${input.app} ${input.version}.`
      + (attributes.demoAccountRequired === true ? " Save demo credentials in private reviewSetup Credentials and apply set_review_setup for this version."
        : "");
  }),
};
