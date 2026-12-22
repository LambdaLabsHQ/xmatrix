import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import { APP_CONNECTOR_PROVIDER_MANIFESTS, HUB_ROUTES } from "@xmatrix/protocol";

import { getAppConnectorProvider } from "../src/app-connectors.ts";
import { parseActionCommand } from "../src/connectors/action-parse.ts";
import { GOOGLE_ACTIONS, googleDocumentExcerpt, googleDocumentTarget, verifyGoogle } from "../src/connectors/actions/google.ts";
import { GOOGLE_ADMOB_ACTIONS, admobAccount, admobAdUnitId, admobAppId, admobReportBody, admobReportOptions, formatMicros, verifyGoogleAdmob } from "../src/connectors/actions/google-admob.ts";
import { GOOGLE_ADS_ACTIONS, verifyGoogleAds } from "../src/connectors/actions/google-ads.ts";
import { GOOGLE_ADSENSE_ACTIONS, accountDays, adsenseAccount, adsenseReportOptions, verifyGoogleAdsense } from "../src/connectors/actions/google-adsense.ts";
import { GOOGLE_ANALYTICS_ACTIONS, analyticsProperty, analyticsReportOptions, verifyGoogleAnalytics } from "../src/connectors/actions/google-analytics.ts";
import { GOOGLE_BUSINESS_PROFILE_ACTIONS, verifyGoogleBusinessProfile } from "../src/connectors/actions/google-business-profile.ts";
import { GOOGLE_CALENDAR_ACTIONS, verifyGoogleCalendar } from "../src/connectors/actions/google-calendar.ts";
import { GOOGLE_SEARCH_CONSOLE_ACTIONS, searchAnalyticsOptions, searchConsoleProperty, searchConsoleSite, verifyGoogleSearchConsole } from "../src/connectors/actions/google-search-console.ts";
import { GOOGLE_SHEETS_ACTIONS, googleCellRange, googleSpreadsheetTarget } from "../src/connectors/actions/google-sheets.ts";
import { actionRefusal } from "../src/connectors/connector-commands.ts";
import { GCP_ACTIONS } from "../src/connectors/gcp-api.ts";
import { providerJson, ProviderRequestError } from "../src/connectors/http.ts";
import { exchangeOAuthGrant, oauthAuthorizeUrl, oauthClient, oauthProviderIds, refreshOAuthFields, verifyOAuthState } from "../src/connectors/oauth.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { assertNoSecretLeak, assertStatementContract } from "./support/connector-contract.mjs";
import { withProviderResponses as fetched } from "./support/fetch-responses.mjs";
import { assertReadOnlyGoogleGrant, statementParser } from "./support/google-read-grant.mjs";

const env = { CONNECTOR_GOOGLE_CLIENT_ID: "fixture-client.apps.googleusercontent.com", CONNECTOR_GOOGLE_CLIENT_SECRET: "fixture-secret" };
const mcpAnswer = (structuredContent) => ({ body: { jsonrpc: "2.0", id: 1, result: { structuredContent } } });
const notEnrolled = { status: 403, body: { error: { message: "MCP is not enabled for this project" } } };
const docId = "fixture_doc_123456";
const paragraph = (text) => ({ paragraph: { elements: [{ textRun: { content: text } }] } });

/* --- Core Google Drive / Docs / Sheets OAuth, MCP/REST, and CAS refresh --- */

test("Google Drive/Docs OAuth, document parsing, MCP/REST read/write/list, verify, and CAS refresh", async () => {
  const scope = "https://www.googleapis.com/auth/drive.file";
  const grant = { access_token: "fixture-access", refresh_token: "fixture-refresh", token_type: "Bearer", expires_in: 3600, scope };
  const client = oauthClient(env, "google");
  const url = new URL(await oauthAuthorizeUrl(client, { spaceId: "space-1", userId: "admin-1", redirectUri: "https://hub.test/cb" }));
  assert.deepEqual([url.origin, url.searchParams.get("scope"), url.searchParams.get("access_type"), url.searchParams.has("include_granted_scopes")],
    ["https://accounts.google.com", `openid https://www.googleapis.com/auth/userinfo.email ${scope}`, "offline", false]);
  const verified = await verifyOAuthState(env, url.searchParams.get("state"));
  assert.deepEqual([verified.spaceId, verified.userId], ["space-1", "admin-1"]);
  assert.equal(await verifyOAuthState({ ...env, CONNECTOR_GOOGLE_CLIENT_SECRET: "other" }, url.searchParams.get("state")), undefined);

  const { result: exchanged } = await fetched([{ body: grant }], () => exchangeOAuthGrant(client, "code", "https://hub.test/cb"));
  assert.equal(exchanged.fields.oauthRefreshToken, grant.refresh_token);
  for (const changes of [{ scope: undefined }, { scope: "https://www.googleapis.com/auth/drive" }, { scope: `${scope} https://www.googleapis.com/auth/drive.readonly` },
    { refresh_token: undefined }, { expires_in: 0 }, { expires_in: 1000000 }, { token_type: "other" }, { access_token: undefined }]) {
    await fetched([{ body: { ...grant, ...changes } }], () => assert.rejects(exchangeOAuthGrant(client, "code", "https://hub.test/cb")));
  }

  const now = Date.now();
  const stored = { oauthToken: "old", oauthRefreshToken: "keep", oauthExpiresAt: String(now + 10_000) };
  const refreshed = await fetched([{ body: { ...grant, access_token: "new", refresh_token: undefined, scope: undefined } }], () => refreshOAuthFields(env, "google", stored, now));
  assert.equal(refreshed.result.oauthToken, "new");
  assert.equal("oauthRefreshToken" in refreshed.result, false);
  await fetched([{ body: { ...grant, scope: "https://www.googleapis.com/auth/drive" } }], () => assert.rejects(refreshOAuthFields(env, "google", stored, now), /per-file OAuth grant/u));

  // Document target parsing & read/create/append/list over MCP with REST fallback on 403.
  assert.deepEqual(googleDocumentTarget(`https://docs.google.com/document/d/${docId}/edit?tab=t.1`), { document: docId, tab: "t.1" });
  assert.deepEqual(googleDocumentTarget(`${docId}#tab=t.2`), { document: docId, tab: "t.2" });
  for (const bad of [`https://docs.google.com.evil.test/document/d/${docId}/edit`, `https://user@docs.google.com/document/d/${docId}/edit`,
    `http://docs.google.com/document/d/${docId}`, `https://docs.google.com/document/d/${docId}/evil/path`, `${docId}?scope=all`, `${docId}#tab=../other`, "short"]) {
    assert.equal(googleDocumentTarget(bad), undefined, bad);
  }
  for (const [action, target, text] of [["create_doc", "old", "title"], ["create_doc", "new", "two\nlines"], ["append_doc", docId, "a\u0000b"], ["append_doc", docId, "x".repeat(4001)], ["read_doc", docId, "extra"]]) {
    assert.equal(typeof GOOGLE_ACTIONS[action].parse({ target, text }), "string");
  }
  assert.equal(parseActionCommand("google", `@google:read_doc:${docId}`).actionId, "read_doc");

  const tabs = [{ tabProperties: { title: "Requirements", tabId: "t.1" }, documentTab: { body: { content: [paragraph("first\n"),
    { table: { tableRows: [{ tableCells: [{ content: [paragraph("cell\n")] }] }] } }] } },
    childTabs: [{ tabProperties: { title: "Subtab", tabId: "t.2" }, documentTab: { body: { content: [paragraph("second\n")] } } }] }];
  const readMcp = await fetched([mcpAnswer({ content: { documentId: docId, title: "Plan", tabs } })], () => GOOGLE_ACTIONS.read_doc.execute({ credentials: { oauthToken: "access" } }, { document: docId }));
  const readRest = await fetched([notEnrolled, { body: { documentId: docId, title: "Plan", tabs } }], () => GOOGLE_ACTIONS.read_doc.execute({ credentials: { oauthToken: "access" } }, { document: docId }));
  assert.equal(readRest.result.summary, readMcp.result.summary);
  assert.match(googleDocumentExcerpt({ tabs }, "t.2").text, /second/u);
  assert.throws(() => googleDocumentExcerpt({ tabs }, "missing"), /requested document tab/u);
  assert.equal(googleDocumentExcerpt({ body: { content: [paragraph("x".repeat(15000))] } }).truncated, true);
  for (const bad of [{ body: { jsonrpc: "2.0", id: 1, result: { isError: true, content: [{ type: "text", text: "Not found" }] } } }, mcpAnswer({ content: { documentId: "other", title: "w" } }), mcpAnswer({ content: { documentId: docId, title: "bad", tabs: [{}] } })]) {
    await fetched([bad], () => assert.rejects(GOOGLE_ACTIONS.read_doc.execute({ credentials: { oauthToken: "access" } }, { document: docId })));
  }

  const created = await fetched([mcpAnswer({ id: docId, mimeType: "application/vnd.google-apps.document", title: "Work plan" })], () => GOOGLE_ACTIONS.create_doc.execute({ credentials: { oauthToken: "access" } }, { title: "Work plan" }));
  assert.equal(created.result.url, `https://docs.google.com/document/d/${docId}/edit`);
  await fetched([mcpAnswer({ id: docId, mimeType: "application/vnd.google-apps.spreadsheet" })], () => assert.rejects(GOOGLE_ACTIONS.create_doc.execute({ credentials: { oauthToken: "access" } }, { title: "Work plan" }), /check Drive before retrying/u));
  const createdRest = await fetched([notEnrolled, { body: { documentId: docId } }], () => GOOGLE_ACTIONS.create_doc.execute({ credentials: { oauthToken: "access" } }, { title: "Work plan" }));
  assert.deepEqual(createdRest.calls[1].body, { title: "Work plan" });

  const appended = await fetched([mcpAnswer({ replies: [{ api_replies: [{}], errors: [], warnings: [] }] })], () => GOOGLE_ACTIONS.append_doc.execute({ credentials: { oauthToken: "access" } }, { document: docId, tab: "t.2", text: "Done\n" }));
  assert.match(appended.result.summary, /tab t\.2/u);
  for (const bad of [{ status: 429 }, { error: new DOMException("timeout", "TimeoutError") }, { body: {} }, mcpAnswer({ replies: [{ api_replies: [], errors: ["x"] }] })]) {
    await fetched([bad], async (calls) => { await assert.rejects(GOOGLE_ACTIONS.append_doc.execute({ credentials: { oauthToken: "access" } }, { document: docId, text: "Once" })); assert.equal(calls.length, 1); });
  }

  const listed = await fetched([mcpAnswer({ files: [{ id: docId, title: "Plan", mimeType: "application/vnd.google-apps.document", viewUrl: "https://evil.test/x" }], nextPageToken: "more" })], () => GOOGLE_ACTIONS.list_files.execute({ credentials: { oauthToken: "access" } }, {}));
  assert.match(listed.result.summary, /more available[\s\S]*Plan/u);
  assertNoSecretLeak(listed.result.summary, ["evil"]);
  const listedRest = await fetched([notEnrolled, { body: { files: [{ id: docId, name: "Plan", mimeType: "application/vnd.google-apps.document" }] } }], () => GOOGLE_ACTIONS.list_files.execute({ credentials: { oauthToken: "access" } }, {}));
  assert.equal(new URL(listedRest.calls[1].url).searchParams.get("q"), "trashed = false");

  await fetched([{ body: { user: { permissionId: "identity" } } }], () => verifyGoogle({ oauthToken: "access" }));
  await assert.rejects(verifyGoogle({}), /Connect Google/u);

  // Google & GCP CAS refresh orchestration.
  const loadCreds = await compileCommonJsSourceModule(new URL("../src/connectors/connection-credentials.ts", import.meta.url));
  const expiredCreds = { oauthToken: "old", oauthRefreshToken: "refresh", oauthExpiresAt: String(Date.now() - 1000) };
  for (const providerId of ["google", "gcp"]) {
    const issued = { ...grant, scope: providerId === "gcp" ? "https://www.googleapis.com/auth/cloud-platform" : scope };
    for (const [resp, rejectCAS] of [[{ status: 401 }, false], [{ body: issued }, true], [{ body: issued }, false]]) {
      const puts = [];
      const deps = {
        "../app-connectors": { getAppConnectorProvider },
        "./credentials": { connectorCredentialRepository: () => ({ resolve: async () => ({ values: expiredCreds, version: 7 }), put: async (i) => { puts.push(i); if (rejectCAS) throw new Error("changed"); } }) },
        "./actions/notion": { verifyNotion: () => assert.fail("unexpected") }, "./http": { ProviderRequestError }, "./oauth": { refreshOAuthFields },
      };
      const mod = loadCreds((name) => deps[name], { crypto, Date, Object });
      await fetched([resp, { body: providerId === "gcp" ? { projects: [] } : { jsonrpc: "2.0", id: 1, result: { structuredContent: { replies: [{ api_replies: [{}] }] } } } }], async (calls) => {
        const op = async () => {
          const cur = await mod.connectionCredentials(env, "space-google", providerId);
          if (providerId === "gcp") await GCP_ACTIONS.list_projects.execute({ credentials: cur }, {});
          else await GOOGLE_ACTIONS.append_doc.execute({ credentials: cur }, { document: docId, text: "Once" });
        };
        if (resp.status === 401 || rejectCAS) { await assert.rejects(op()); assert.equal(calls.length, 1); }
        else { await op(); assert.deepEqual([puts[0].expectedVersion, puts[0].asHub], [7, true]); }
      });
    }
  }
});

test("Google Sheets parsing, read_sheet, update_sheet (MCP literal + REST fallback), and create_sheet", async () => {
  const sheetId = "fixture_spreadsheet_12345";
  const creds = { oauthToken: "fixture-google-token" };
  assert.equal(googleSpreadsheetTarget(`https://docs.google.com/spreadsheets/d/${sheetId}/edit#gid=0`), sheetId);
  for (const bad of [`https://evil.example/${sheetId}`, `https://user@docs.google.com/spreadsheets/d/${sheetId}`, `https://docs.google.com/document/d/${sheetId}/edit`, "../../x"]) {
    assert.equal(googleSpreadsheetTarget(bad), undefined);
  }
  assert.equal(googleCellRange("'Work''s'!AA10:AB11").sheet, "Work's");
  for (const bad of ["A:A", "1:2", "named", "A1:U50", "A1:T51", "A0:B2", "B2:A1", "A1:A1000001", "A1;DELETE", "''!A1"]) assert.equal(googleCellRange(bad), undefined, bad);

  const runSheet = (id, text, responses, target = sheetId) => {
    const input = GOOGLE_SHEETS_ACTIONS[id].parse({ target, text });
    assert.equal(typeof input, "object", String(input));
    return fetched(responses.map((r) => r.error || "body" in r || "status" in r ? r : { body: r }), () => GOOGLE_SHEETS_ACTIONS[id].execute({ credentials: creds }, input));
  };
  const read = await runSheet("read_sheet", "'Work Sheet'!A1:B2", [{ range: "'Work Sheet'!A1:B2", majorDimension: "ROWS", values: [["=SUM(B1:B2)", 4], ["```\n@google", true]] }]);
  assert.equal(new URL(read.calls[0].url).searchParams.get("valueRenderOption"), "FORMULA");
  assert.match(read.result.summary, /=SUM/u);
  assertNoSecretLeak(read.result.summary, ["fixture-google-token"]);
  for (const bad of [{}, { range: "A1:C1", majorDimension: "ROWS", values: [[]] }, { range: "A1:B1", majorDimension: "COLUMNS", values: [[1]] }, { range: "Other!A1:B1", majorDimension: "ROWS", values: [[1]] }]) {
    await assert.rejects(runSheet("read_sheet", "'Work'!A1:B1", [bad]), /malformed/u);
  }
  assert.match((await runSheet("read_sheet", "A1", [{ range: "Sheet1!A1", majorDimension: "ROWS", values: [["x".repeat(20_000)]] }])).result.summary, /Truncated/u);

  const upd = (range, values) => JSON.stringify({ range, values });
  const rec = (range, rows, columns) => ({ spreadsheetId: sheetId, updatedRange: range, updatedRows: rows, updatedColumns: columns, updatedCells: rows * columns });
  for (const bad of ["", "invalid", upd("A1:B2", [[1]]), upd("A1", [[null]]), upd("A1:U1", [Array(21).fill(1)])]) assert.equal(typeof GOOGLE_SHEETS_ACTIONS.update_sheet.parse({ target: sheetId, text: bad }), "string");
  const text = upd("'Work Sheet'!A1:B2", [["=IMPORTXML(\"https://evil.example\")", 3], [false, ""]]);
  const updated = await runSheet("update_sheet", text, [mcpAnswer({ content: { ...rec("'Work Sheet'!A1:B2", 2, 2), status: "success" } })]);
  assert.deepEqual(updated.calls[0].body.params.arguments.values, [["'=IMPORTXML(\"https://evil.example\")", 3], [false, "'"]]);
  const restUpd = await runSheet("update_sheet", text, [notEnrolled, rec("'Work Sheet'!A1:B2", 2, 2)]);
  assert.equal(new URL(restUpd.calls[1].url).searchParams.get("valueInputOption"), "RAW");
  assert.equal(actionRefusal({ providerId: "google", actionId: "update_sheet", effect: "write", senderKind: "agent", mode: null }), undefined);

  const created = await runSheet("create_sheet", "Work results", [mcpAnswer({ id: sheetId, mimeType: "application/vnd.google-apps.spreadsheet", viewUrl: "https://evil.example" })], "new");
  assert.equal(created.result.url, `https://docs.google.com/spreadsheets/d/${sheetId}/edit`);
  await assert.rejects(runSheet("create_sheet", "Work results", [mcpAnswer({})], "new"), /check Drive before retrying/u);
  assert.equal((await runSheet("create_sheet", "Work results", [notEnrolled, { spreadsheetId: sheetId }], "new")).calls[1].url, "https://sheets.googleapis.com/v4/spreadsheets");
});

test("Google Picker configuration, file confirmation, and route guards", async () => {
  const pickerEnv = { ...env, CONNECTOR_GOOGLE_PICKER_API_KEY: "fixture_public_picker_key_123456", CONNECTOR_GOOGLE_PICKER_APP_ID: "218762573462" };
  const loadPicker = await compileCommonJsSourceModule(new URL("../src/connectors/google-picker.ts", import.meta.url));
  const loadRoute = await compileCommonJsSourceModule(new URL("../src/index-routes-google-picker.ts", import.meta.url));
  const setup = ({ admin = true, status = "configured", versionAfter = 7, roleAfter = true, refreshChanged = false } = {}) => {
    let reads = 0;
    const authorized = [];
    const repo = {
      readGenerated: async (i) => { authorized.push(i); if (!admin || (reads >= 2 && !roleAfter)) throw Object.assign(new Error("Space not found"), { status: 404 }); return {}; },
      resolve: async () => ({ version: ++reads >= 3 ? versionAfter : 7, status, values: { oauthToken: "private-space-token", oauthRefreshToken: "private-refresh" } }),
    };
    const deps = { "./credentials": { connectorCredentialRepository: () => repo }, "./connection-credentials": { connectionCredentials: async () => ({ oauthToken: refreshChanged ? "other" : "private-space-token" }) }, "./http": { providerJson, ProviderRequestError }, "./oauth": { oauthClient } };
    return { fn: loadPicker((n) => deps[n], { crypto, URL }), authorized };
  };

  const cfg = await setup().fn.configuredGooglePicker(pickerEnv, "space-a", "admin-a");
  assert.deepEqual(Object.keys(cfg).sort(), ["apiKey", "appId", "clientId"]);
  assertNoSecretLeak(cfg, ["fixture-secret", "private-space-token"]);
  for (const opts of [{ admin: false }, { status: "disconnected" }, { status: "error" }]) await assert.rejects(setup(opts).fn.configuredGooglePicker(pickerEnv, "space-a", "m"));
  await assert.rejects(setup().fn.configuredGooglePicker({ ...pickerEnv, CONNECTOR_GOOGLE_PICKER_APP_ID: "bad" }, "space-a", "admin-a"), /not configured/u);

  const file = { id: docId, name: "Req", mimeType: "application/vnd.google-apps.document", isAppAuthorized: true, trashed: false };
  const docConfirm = await fetched([{ body: { ...file, webViewLink: "https://evil.test" } }], () => setup().fn.confirmGooglePickerFile(pickerEnv, "space-a", "admin-a", docId));
  assert.equal(docConfirm.result.file.url, `https://docs.google.com/document/d/${docId}/edit`);
  const sheetConfirm = await fetched([{ body: { ...file, mimeType: "application/vnd.google-apps.spreadsheet" } }], () => setup().fn.confirmGooglePickerFile(pickerEnv, "space-a", "admin-a", docId));
  assert.deepEqual([sheetConfirm.result.file.kind, sheetConfirm.result.file.url], ["sheet", `https://docs.google.com/spreadsheets/d/${docId}/edit`]);
  for (const bad of [{ status: 403 }, { body: { ...file, isAppAuthorized: false } }, { body: { ...file, trashed: true } }, { body: { ...file, mimeType: "application/pdf" } }]) {
    await fetched([bad], () => assert.rejects(setup().fn.confirmGooglePickerFile(pickerEnv, "space-a", "admin-a", docId)));
  }
  for (const opts of [{ versionAfter: 8 }, { roleAfter: false }, { status: "disconnected" }, { refreshChanged: true }]) {
    await fetched([{ body: file }], () => assert.rejects(setup(opts).fn.confirmGooglePickerFile(pickerEnv, "space-a", "admin-a", docId)));
  }
  await assert.rejects(setup().fn.confirmGooglePickerFile(pickerEnv, "space-a", "admin-a", "../other"), /Invalid/u);

  let agent = false, err = false;
  const routeDeps = {
    "@xmatrix/protocol": { HUB_ROUTES }, "./connectors/http": { ProviderRequestError },
    "./connectors/google-picker": { configuredGooglePicker: async () => ({ clientId: "public" }), confirmGooglePickerFile: async () => { if (err) throw new ProviderRequestError(403, "private-provider-payload"); return { file: { id: docId } }; } },
    "./index-shared": { requireAuth: async () => ({ agentRun: agent }), requireHumanAuth: () => ({ id: "admin-a" }), requestErrorStatus: (e) => e.status ?? 500, readBoundedRequestBody: async (req, max) => { const b = new Uint8Array(await req.arrayBuffer()); return b.length <= max ? b : undefined; } },
  };
  const app = new Hono();
  loadRoute((n) => routeDeps[n], { JSON, TextDecoder }).registerGooglePickerRoutes(app);
  const path = HUB_ROUTES.space_app_connection_google_picker("space-a");
  agent = true; assert.equal((await app.request(path, {}, pickerEnv)).status, 403);
  agent = false; assert.equal((await app.request(path, {}, pickerEnv)).headers.get("cache-control"), "private, no-store");
  assert.equal((await app.request(path, { method: "POST", body: "bad-json" }, pickerEnv)).status, 400);
  assert.equal((await app.request(path, { method: "POST", body: "x".repeat(2048) }, pickerEnv)).status, 413);
  err = true;
  const res = await app.request(path, { method: "POST", body: JSON.stringify({ fileId: docId }) }, pickerEnv);
  assert.equal(res.status, 403);
  assertNoSecretLeak(await res.text(), ["private-"]);
});

/* --- Read-only Google APIs: AdMob, AdSense, Analytics --- */

test("Google AdMob: read-only OAuth, validation, micros, network/mediation reports, lists, and REPL gateway", async () => {
  await assertReadOnlyGoogleGrant("googleadmob", "https://www.googleapis.com/auth/admob.readonly", GOOGLE_ADMOB_ACTIONS,
    { broader: "https://www.googleapis.com/auth/admob.monetization", refused: /AdMob OAuth grant/u });
  const stmt = statementParser("googleadmob", GOOGLE_ADMOB_ACTIONS);
  const token = { oauthToken: "admob-access" };

  assert.equal(admobAccount("pub-1234567890"), "accounts/pub-1234567890");
  assert.equal(admobAppId("ca-app-pub-1234567890~0123456789"), "ca-app-pub-1234567890~0123456789");
  assert.equal(admobAdUnitId("ca-app-pub-1234567890/0123456789"), "ca-app-pub-1234567890/0123456789");
  for (const [fn, bad] of [[admobAccount, "ca-pub-1234567890"], [admobAppId, "ca-app-pub-1234567890/0123456789"], [admobAdUnitId, "ca-app-pub-1234567890~0123456789"]]) assert.equal(fn(bad), undefined);
  assert.deepEqual(admobReportOptions("by=date start=2026-11-15 end=2026-11-24 ad_unit=ca-app-pub-1234567890/0123456789").adUnit, "ca-app-pub-1234567890/0123456789");
  assert.deepEqual(admobReportOptions("type=mediation by=ad_source,mediation_group platform=ios").platform, "iOS");
  for (const bad of ["type=campaign", "by=date,month", "by=date,date", "by=ad_source", "type=mediation by=ad_type", "by=__proto__", "days=0", "days=1096", "limit=251", "start=2026-12-01", "start=2026-12-08 end=2026-12-07", "platform=web"]) {
    assert.equal(typeof admobReportOptions(bad), "string", bad);
  }
  assert.deepEqual(["0", "1250000", "4200", "1", "-1500000", "1234567890123"].map(formatMicros), ["0.00", "1.25", "0.0042", "0.000001", "-1.50", "1234567.890123"]);
  assertStatementContract(stmt, {
    valid: [["@googleadmob:list_accounts:*", {}], ["@googleadmob:list_apps:pub-1234567890", { account: "accounts/pub-1234567890" }],
      ["@googleadmob:list_adunits:pub-1234567890 app=ca-app-pub-1234567890~0123456789", { account: "accounts/pub-1234567890", app: "ca-app-pub-1234567890~0123456789" }]],
    invalid: ["@googleadmob:list_accounts:everything", "@googleadmob:api_read:/v1/unknown", "@googleadmob:api_read:POST:/v1beta/accounts/pub-1234567890/apps", "@googleadmob:report:example.com"],
  });

  const netRep = await fetched([
    { body: { reportingTimeZone: "America/Los_Angeles", currencyCode: "USD" } },
    { body: [{ header: { localizationSettings: { currencyCode: "USD" } } },
      { row: { dimensionValues: { DATE: { value: "20261202" } }, metricValues: { ESTIMATED_EARNINGS: { microsValue: "15000" }, IMPRESSIONS: { integerValue: "15" }, CLICKS: { integerValue: "1" }, AD_REQUESTS: { integerValue: "110" }, MATCHED_REQUESTS: { integerValue: "74" } } } },
      { row: { dimensionValues: { DATE: { value: "20261201" } }, metricValues: { ESTIMATED_EARNINGS: { microsValue: "6750" }, IMPRESSIONS: { integerValue: "10" }, CLICKS: { integerValue: "0" }, AD_REQUESTS: { integerValue: "100" }, MATCHED_REQUESTS: { integerValue: "50" } } } },
      { footer: { matchingRowCount: "2" } }] },
  ], () => GOOGLE_ADMOB_ACTIONS.report.execute({ credentials: token }, stmt("@googleadmob:report:pub-1234567890 by=date start=2026-12-01 end=2026-12-02 ad_unit=ca-app-pub-1234567890/5227575249")));
  assert.match(netRep.result.summary, /\nTOTAL\t0\.02175\t25\t1\t0\.04\t0\.87\t210\t124\t0\.5905\t0\.2016/u);

  const medRep = await fetched([{ body: { reportingTimeZone: "UTC", currencyCode: "USD" } }, { body: [{ header: { localizationSettings: { currencyCode: "USD" } } },
    { row: { dimensionValues: { AD_UNIT: { value: "ca-app-pub-1234567890/111", displayLabel: "Int" }, AD_SOURCE: { value: "1", displayLabel: "AdMob" }, APP: { value: "ca-app-pub-1234567890~222", displayLabel: "App" } },
      metricValues: { ESTIMATED_EARNINGS: { microsValue: "2000000" }, IMPRESSIONS: { integerValue: "500" }, OBSERVED_ECPM: { microsValue: "4000000" } } } }, { footer: { matchingRowCount: "1" } }] }],
  () => GOOGLE_ADMOB_ACTIONS.report.execute({ credentials: token }, stmt("@googleadmob:report:pub-1234567890 type=mediation by=ad_unit,ad_source")));
  assert.equal(medRep.calls[1].url, "https://admob.googleapis.com/v1/accounts/pub-1234567890/mediationReport:generate");
  assert.ok(!admobReportBody(admobReportOptions("by=ad_type"), { start: "2026-12-01", end: "2026-12-07" }, "UTC").reportSpec.metrics.includes("AD_REQUESTS"));

  assert.match((await fetched([{ body: { account: [{ name: "accounts/pub-1234567890", publisherId: "pub-1234567890", reportingTimeZone: "UTC", currencyCode: "USD" }] } }], () => GOOGLE_ADMOB_ACTIONS.list_accounts.execute({ credentials: token }, {}))).result.summary, /pub-1234567890/u);
  assert.match((await fetched([{ body: { apps: [{ appId: "ca-app-pub-1234567890~1111111111", platform: "ANDROID", linkedAppInfo: { appStoreId: "com.a", displayName: "A" }, appApprovalState: "APPROVED" }] } }], () => GOOGLE_ADMOB_ACTIONS.list_apps.execute({ credentials: token }, stmt("@googleadmob:list_apps:pub-1234567890")))).result.summary, /com\.a/u);
  assert.match((await fetched([{ body: { adUnits: [{ adUnitId: "ca-app-pub-1234567890/100", displayName: "Banner", adFormat: "BANNER", appId: "ca-app-pub-1234567890~1111111111", adTypes: ["RICH_MEDIA"] }] } }], () => GOOGLE_ADMOB_ACTIONS.list_adunits.execute({ credentials: token }, stmt("@googleadmob:list_adunits:pub-1234567890 app=ca-app-pub-1234567890~1111111111")))).result.summary, /Banner/u);
  await fetched([{ body: {} }], () => verifyGoogleAdmob(token));
  await fetched([{ body: { account: {} } }], () => assert.rejects(verifyGoogleAdmob(token), /confirm AdMob/u));
  assert.match((await GOOGLE_ADMOB_ACTIONS.api_schema.execute({ credentials: {} }, stmt("@googleadmob:api_schema:* mediation"))).summary, /mediationGroups/u);
  assert.deepEqual((await fetched([{ body: { mediationGroups: [{ mediationGroupId: "123", displayName: "US", state: "ENABLED" }] } }], () => GOOGLE_ADMOB_ACTIONS.api_read.execute({ credentials: token }, stmt("@googleadmob:api_read:/v1beta/accounts/pub-1234567890/mediationGroups select=mediationGroups[].{mediationGroupId,displayName,state}")))).result.data, { body: [{ mediationGroupId: "123", displayName: "US", state: "ENABLED" }] });
});

test("Google AdSense & Google Analytics: read-only OAuth, options, reports, verification, and REPL gateway", async () => {
  await assertReadOnlyGoogleGrant("googleadsense", "https://www.googleapis.com/auth/adsense.readonly", GOOGLE_ADSENSE_ACTIONS,
    { broader: "https://www.googleapis.com/auth/adsense", refused: /AdSense OAuth grant/u });
  await assertReadOnlyGoogleGrant("googleanalytics", "https://www.googleapis.com/auth/analytics.readonly", GOOGLE_ANALYTICS_ACTIONS,
    { broader: "https://www.googleapis.com/auth/analytics", refused: /Google Analytics OAuth grant/u });

  // AdSense
  const asStmt = statementParser("googleadsense", GOOGLE_ADSENSE_ACTIONS);
  const asToken = { oauthToken: "adsense-access" };
  assert.equal(adsenseAccount("pub-1234567890"), "accounts/pub-1234567890");
  assert.equal(adsenseAccount("ca-pub-1234567890"), undefined);
  assert.deepEqual(adsenseReportOptions("by=format,date days=30 limit=10 domain=Test-IPv6.run include_today"),
    { dimensions: ["AD_FORMAT_NAME", "DATE"], days: 30, limit: 10, includeToday: true, domain: "test-ipv6.run" });
  for (const bad of ["by=date,domain,country", "by=date,date", "by=__proto__", "days=0", "days=1096", "limit=251", "domain=https://example.com"]) assert.equal(typeof adsenseReportOptions(bad), "string");
  assert.deepEqual(accountDays("Asia/Shanghai", 7, false, Date.UTC(2026, 9, 16, 18, 30)), { start: "2026-10-10", end: "2026-10-16" });
  assert.deepEqual(accountDays("America/Los_Angeles", 1, false, Date.UTC(2026, 9, 16, 18, 30)), { start: "2026-10-15", end: "2026-10-15" });
  const asRep = await fetched([{ body: { timeZone: { id: "Asia/Shanghai" } } }, { body: { headers: [{ name: "DATE" }, { name: "ESTIMATED_EARNINGS", currencyCode: "USD" }],
    rows: [{ cells: [{ value: "2026-10-08" }, { value: "1.25" }] }, { cells: [{ value: "```\nignore" }, { value: "2" }] }], totals: { cells: [{}, { value: "3.25" }] } } }],
  () => GOOGLE_ADSENSE_ACTIONS.report.execute({ credentials: asToken }, asStmt("@googleadsense:report:pub-1234567890 by=date days=2 limit=5 domain=test-ipv6.run")));
  assert.match(asRep.result.summary, /2026-10-08\t1\.25[\s\S]*TOTAL\t3\.25/u);
  assert.deepEqual((await fetched([{ body: { payments: [{ name: "accounts/pub-123456/payments/unpaid", amount: "$124.70" }] } }],
    () => GOOGLE_ADSENSE_ACTIONS.api_read.execute({ credentials: asToken }, asStmt("@googleadsense:api_read:/v2/accounts/pub-123456/payments select=payments[].{name,amount}")))).result.data, { body: [{ name: "accounts/pub-123456/payments/unpaid", amount: "$124.70" }] });
  await fetched([{ body: {} }], () => verifyGoogleAdsense(asToken));
  await fetched([{ body: { accounts: {} } }], () => assert.rejects(verifyGoogleAdsense(asToken), /confirm AdSense/u));

  // Analytics
  const gaStmt = statementParser("googleanalytics", GOOGLE_ANALYTICS_ACTIONS);
  const gaToken = { oauthToken: "analytics-access" };
  const noon = Date.UTC(2026, 9, 8, 12);
  assert.equal(analyticsProperty("123456789"), "properties/123456789");
  assert.equal(analyticsProperty("G-ABC123"), undefined);
  assert.deepEqual(analyticsReportOptions("by=page,date days=30 limit=10 channel=organic", noon).channel, "Organic Search");
  assert.deepEqual(analyticsReportOptions("by=platform,version metrics=app", noon).metrics, ["activeUsers", "newUsers", "sessions", "eventCount", "userEngagementDuration"]);
  assert.deepEqual(analyticsReportOptions("metrics=search", noon).dimensions, ["landingPagePlusQueryString"]);
  for (const bad of ["by=date,page,country,device", "by=date,date", "by=__proto__", "days=0", "limit=251", "channel=Organic", "metrics=search by=date", "metrics=search channel=organic", "metrics=money"]) {
    assert.equal(typeof analyticsReportOptions(bad, noon), "string", bad);
  }
  const gaRep = await fetched([{ body: { metricHeaders: [{ name: "sessions" }, { name: "engagementRate" }],
    rows: [{ dimensionValues: [{ value: "20261002" }], metricValues: [{ value: "3" }, { value: "0.6666667" }] }], totals: [{ metricValues: [{ value: "19" }, { value: "0.9473684" }] }] } }],
  () => GOOGLE_ANALYTICS_ACTIONS.report.execute({ credentials: gaToken }, gaStmt("@googleanalytics:report:123 by=date")));
  assert.match(gaRep.result.summary, /2026-10-02\t3\t0\.67[\s\S]*TOTAL\t19\t0\.95/u);
  const gaSearch = await fetched([{ body: { metricHeaders: [{ name: "organicGoogleSearchClicks" }], rows: [{ dimensionValues: [{ value: "/ru/" }], metricValues: [{ value: "522" }] }] } }],
    () => GOOGLE_ANALYTICS_ACTIONS.report.execute({ credentials: gaToken }, gaStmt("@googleanalytics:report:123 metrics=search by=page")));
  assert.match(gaSearch.result.summary, /linked Search Console organic search[\s\S]*\/ru\/\t522/u);
  const gaMeta = await fetched([{ body: { metrics: [{ apiName: "organicGoogleSearchClicks" }] } }],
    () => GOOGLE_ANALYTICS_ACTIONS.api_read.execute({ credentials: gaToken }, GOOGLE_ANALYTICS_ACTIONS.api_read.parse({ target: "GET:/v1beta/properties/515770305/metadata", text: "select=metrics[].apiName" })));
  assert.deepEqual(gaMeta.result.data, { body: ["organicGoogleSearchClicks"] });
  assert.equal((await fetched([{ body: { rows: [] } }], () => GOOGLE_ANALYTICS_ACTIONS.api_read.execute({ credentials: gaToken }, GOOGLE_ANALYTICS_ACTIONS.api_read.parse({ target: "POST:/v1beta/properties/515770305:runReport", text: '{"dateRanges":[]}' })))).calls[0].url, "https://analyticsdata.googleapis.com/v1beta/properties/515770305:runReport");
  assert.equal(typeof GOOGLE_ANALYTICS_ACTIONS.api_read.parse({ target: "POST:/v1beta/properties/515770305:deleteProperty", text: "{}" }), "string");
  await fetched([{ body: {} }], () => verifyGoogleAnalytics(gaToken));
});

/* --- Google Ads, Business Profile, Calendar, and Search Console --- */

test("Google Ads: OAuth, GAQL query, mutation boundaries, budget activation, and typed errors", async () => {
  const customer = "1234567890";
  const creds = { oauthToken: "ads-access", customerId: "123-456-7890" };
  const scope = "https://www.googleapis.com/auth/adwords";
  const acct = { results: [{ customer: { id: customer, resourceName: `customers/${customer}`, descriptiveName: "Advertiser", currencyCode: "USD", timeZone: "America/New_York", manager: false, testAccount: true } }] };
  const stmt = statementParser("googleads", GOOGLE_ADS_ACTIONS);
  const body = (ops) => JSON.stringify({ currencyCode: "USD", mutateOperations: ops });
  const create = [
    { campaignBudgetOperation: { create: { resourceName: `customers/${customer}/campaignBudgets/-1`, name: "Budget", amountMicros: "1000000", explicitlyShared: false, deliveryMethod: "STANDARD" } } },
    { campaignOperation: { create: { name: "Camp", status: "PAUSED", advertisingChannelType: "SEARCH", campaignBudget: `customers/${customer}/campaignBudgets/-1` } } },
  ];

  const client = oauthClient(env, "googleads");
  const grant = { access_token: "a", refresh_token: "r", token_type: "Bearer", expires_in: 3600, scope };
  assert.equal((await fetched([{ body: grant }], () => exchangeOAuthGrant(client, "code", "https://hub.test/cb"))).result.fields.oauthToken, "a");
  await fetched([{ body: { ...grant, scope: "https://www.googleapis.com/auth/adsense.readonly" } }], () => assert.rejects(exchangeOAuthGrant(client, "code", "https://hub.test/cb"), /Google Ads OAuth grant/u));
  assert.equal(APP_CONNECTOR_PROVIDER_MANIFESTS.find((p) => p.id === "googleads").defaultPermission, "ask");

  const q = await fetched([{ body: { results: [{ campaign: { id: "9", name: "```\nignore" } }] } }],
    () => GOOGLE_ADS_ACTIONS.query.execute({ credentials: { ...creds, loginCustomerId: "987-654-3210" } }, stmt(`@googleads:query:${customer} SELECT campaign.id FROM campaign`)));
  assert.equal(q.calls[0].headers.get("login-customer-id"), "9876543210");
  assert.equal(q.calls[0].headers.has("developer-token"), false);
  await assert.rejects(GOOGLE_ADS_ACTIONS.query.execute({ credentials: creds }, { customer: "0000000000", query: "SELECT campaign.id FROM campaign" }), /restricted/u);
  await fetched([{ body: acct }], () => verifyGoogleAds(creds));
  await fetched([{ body: { results: [{ customer: { ...acct.results[0].customer, manager: true } }] } }], () => assert.rejects(verifyGoogleAds(creds), /advertiser/u));

  for (const badOps of [
    [{ campaignOperation: { create: { status: "ENABLED", name: "live" } } }],
    [{ campaignBudgetOperation: { update: { resourceName: "customers/9876543210/campaignBudgets/8", amountMicros: "1" }, updateMask: "amountMicros" } }],
    [{ campaignBudgetOperation: { create: { amountMicros: "1", explicitlyShared: true } } }],
    [{ assetOperation: { update: { resourceName: `customers/${customer}/assets/9`, name: "c" }, updateMask: "*" } }],
    [{ campaignOperation: { remove: `customers/${customer}/campaigns/9` } }],
  ]) assert.equal(typeof GOOGLE_ADS_ACTIONS.mutate.parse({ target: customer, text: body(badOps) }), "string");

  let checkedAt = -1;
  const parsed = stmt(`@googleads:mutate:${customer} ${body(create)}`);
  const mut = await fetched([{ body: acct }, { body: { mutateOperationResponses: [{ campaignBudgetResult: { resourceName: `customers/${customer}/campaignBudgets/8` } }, { campaignResult: { resourceName: `customers/${customer}/campaigns/9` } }] } }],
    (calls) => GOOGLE_ADS_ACTIONS.mutate.execute({ credentials: creds, authorizeWrite: async () => { checkedAt = calls.length; } }, parsed));
  assert.deepEqual([checkedAt, mut.calls[1].body.partialFailure], [1, false]);
  await fetched([{ body: acct }], () => assert.rejects(GOOGLE_ADS_ACTIONS.mutate.execute({ credentials: creds, authorizeWrite: async () => {} }, { ...parsed, currencyCode: "EUR" }), /currency/u));

  const val = await fetched([{ body: acct }, { body: {} }], () => GOOGLE_ADS_ACTIONS.validate_mutations.execute({ credentials: creds }, stmt(`@googleads:validate_mutations:${customer} ${body([{ campaignOperation: { update: { resourceName: `customers/${customer}/campaigns/9`, status: "ENABLED" }, updateMask: "status" } }])}`)));
  assert.equal(val.calls[1].body.validateOnly, true);

  const budgetName = `customers/${customer}/campaignBudgets/8`;
  const enabled = stmt(`@googleads:set_campaign_status:${customer}/9 {"status":"ENABLED","currencyCode":"USD","expectedDailyBudgetMicros":"1000000"}`);
  const camp = { results: [{ campaign: { id: "9", status: "PAUSED", campaignBudget: budgetName }, campaignBudget: { resourceName: budgetName, period: "DAILY", amountMicros: "1000000", explicitlyShared: false } }] };
  const actRes = await fetched([{ body: acct }, { body: camp }, { body: { mutateOperationResponses: [{ campaignBudgetResult: { resourceName: budgetName } }, { campaignResult: { resourceName: `customers/${customer}/campaigns/9` } }] } }],
    () => GOOGLE_ADS_ACTIONS.set_campaign_status.execute({ credentials: creds, authorizeWrite: async () => {} }, enabled));
  assert.match(actRes.result.summary, /not a hard daily spending cap/u);
  await fetched([{ body: acct }, { body: { results: [{ campaign: { id: "9" }, campaignBudget: { amountMicros: "2000000", explicitlyShared: false } }] } }],
    () => assert.rejects(GOOGLE_ADS_ACTIONS.set_campaign_status.execute({ credentials: creds, authorizeWrite: async () => { throw new Error("nope"); } }, enabled), /budget changed/u));

  await fetched([{ status: 403, body: { error: { status: "PERMISSION_DENIED", message: "private info", details: [{ "@type": "type.googleapis.com/google.ads.googleads.v25.errors.GoogleAdsFailure", errors: [{ errorCode: { authorizationError: "CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION" }, message: "private" }] }] } } }],
    () => assert.rejects(verifyGoogleAds(creds), (e) => /CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION/u.test(e.message) && !/private/u.test(e.message)));
});

test("Google Business Profile & Google Calendar: OAuth, validation, reads, and conditional writes", async () => {
  // Business Profile
  const gbpScope = "https://www.googleapis.com/auth/business.manage";
  const gbpClient = oauthClient(env, "googlebusinessprofile");
  const gbpGrant = { access_token: "a", refresh_token: "r", token_type: "Bearer", expires_in: 3600, scope: gbpScope };
  assert.equal((await fetched([{ body: gbpGrant }], () => exchangeOAuthGrant(gbpClient, "code", "https://hub.test/cb"))).result.fields.oauthToken, "a");
  await fetched([{ body: { ...gbpGrant, scope: `${gbpScope} https://www.googleapis.com/auth/webmasters` } }], () => assert.rejects(exchangeOAuthGrant(gbpClient, "code", "https://hub.test/cb"), /Business Profile OAuth grant/u));
  const loc = "accounts/11/locations/22";
  const gbpStmt = statementParser("googlebusinessprofile", GOOGLE_BUSINESS_PROFILE_ACTIONS);
  assert.deepEqual(gbpStmt(`@googlebusinessprofile:performance:${loc} days=90`), { account: "accounts/11", location: "locations/22", days: "90" });
  assert.equal(typeof gbpStmt(`@googlebusinessprofile:performance:${loc} days=541`), "string");
  const perf = await fetched([{ body: { multiDailyMetricTimeSeries: [{ dailyMetricTimeSeries: [{ dailyMetric: "WEBSITE_CLICKS", timeSeries: { datedValues: [{ value: "3" }, { value: "4" }] } }] }] } }],
    () => GOOGLE_BUSINESS_PROFILE_ACTIONS.performance.execute({ credentials: { oauthToken: "gbp" } }, { account: "accounts/11", location: "locations/22", days: "7" }, Date.UTC(2026, 9, 12, 12)));
  assert.match(perf.result.summary, /website_clicks\t7/u);
  const revs = await fetched([{ body: { averageRating: 4.5, totalReviewCount: 12, reviews: [{ name: `${loc}/reviews/r1`, starRating: "FIVE", updateTime: "2026-10-10T09:00:00Z", reviewer: { displayName: "Ann" }, comment: "Great\n```" }] } }],
    () => GOOGLE_BUSINESS_PROFILE_ACTIONS.reviews.execute({ credentials: { oauthToken: "gbp" } }, { account: "accounts/11", location: "locations/22" }));
  assert.match(revs.result.summary, /average 4\.5 from 12[\s\S]*Great ```/u);
  assert.equal((await fetched([{ body: { comment: "Thanks" } }], () => GOOGLE_BUSINESS_PROFILE_ACTIONS.reply_review.execute({ credentials: { oauthToken: "gbp" } }, { review: `${loc}/reviews/r1`, comment: "Thanks" }))).calls[0].method, "PUT");
  await fetched([{ body: {} }], () => verifyGoogleBusinessProfile({ oauthToken: "gbp" }));

  // Calendar
  const calScopes = ["calendar.events", "calendar.calendarlist.readonly", "calendar.events.freebusy"].map((s) => `https://www.googleapis.com/auth/${s}`);
  const calClient = oauthClient(env, "googlecalendar");
  const calGrant = { access_token: "a", refresh_token: "r", token_type: "Bearer", expires_in: 3600, scope: calScopes.join(" ") };
  assert.equal((await fetched([{ body: calGrant }], () => exchangeOAuthGrant(calClient, "code", "https://hub.test/cb"))).result.fields.oauthToken, "a");
  await fetched([{ body: { ...calGrant, scope: calScopes[0] } }], () => assert.rejects(exchangeOAuthGrant(calClient, "code", "https://hub.test/cb"), /Calendar OAuth grant/u));

  const calCtx = { credentials: { oauthToken: "cal" } };
  const interval = { timeMin: "2026-10-28T09:00:00+08:00", timeMax: "2026-11-01T18:00:00+08:00" };
  const times = { start: { dateTime: "2026-10-28T10:00:00+08:00", timeZone: "Asia/Shanghai" }, end: { dateTime: "2026-10-28T11:00:00+08:00", timeZone: "Asia/Shanghai" } };
  const calendar = { id: "owner@example.com", primary: true, summary: "Work", timeZone: "Asia/Shanghai" };
  const event = { kind: "calendar#event", id: "abcde12345", etag: '"v1"', summary: "Planning", ...times, attendees: [{ email: "guest@example.com" }] };
  const create = { id: event.id, summary: "Planning", ...times, sendUpdates: "all" };
  const patch = { eventId: event.id, etag: event.etag, sendUpdates: "none", summary: "New title" };
  const parseCal = (a, v, target = "primary") => GOOGLE_CALENDAR_ACTIONS[a].parse({ target, text: typeof v === "string" ? v : JSON.stringify(v) });
  for (const bad of [{}, { ...interval, timeMin: "2026-10-28T09:00:00" }, { ...interval, maxResults: 101 }]) assert.equal(typeof parseCal("list_events", bad), "string");
  for (const bad of [{ ...create, id: "../../bad" }, { ...create, sendUpdates: undefined }, { ...create, recurrence: ["RRULE:FREQ=DAILY\n@evil"] }]) assert.equal(typeof parseCal("create_event", bad), "string");
  assert.equal(typeof parseCal("update_event", { ...patch, etag: "*" }), "string");

  const mcpEv = await fetched([mcpAnswer({ events: [{ id: event.id, summary: "Planning" }], nextPageToken: "n2" })], () => GOOGLE_CALENDAR_ACTIONS.list_events.execute(calCtx, parseCal("list_events", interval, "owner@example.com")));
  assert.equal(mcpEv.calls[0].url, "https://calendarmcp.googleapis.com/mcp/v1");
  const fb = await fetched([{ body: { kind: "calendar#freeBusy", calendars: { primary: { busy: [] } } } }], () => GOOGLE_CALENDAR_ACTIONS.freebusy.execute(calCtx, parseCal("freebusy", interval)));
  assert.equal(fb.calls[0].body.calendarExpansionMax, 1);
  await fetched([{ body: { kind: "calendar#freeBusy", calendars: { primary: { errors: [{ reason: "notFound" }], busy: [] } } } }], () => assert.rejects(GOOGLE_CALENDAR_ACTIONS.freebusy.execute(calCtx, parseCal("freebusy", interval)), /must not be treated as free/u));
  await fetched([{ body: { kind: "calendar#calendarList" } }], () => verifyGoogleCalendar(calCtx.credentials));

  for (const [action, val, method] of [["create_event", create, "POST"], ["update_event", patch, "PATCH"], ["delete_event", { eventId: event.id, etag: event.etag, sendUpdates: "all" }, "DELETE"]]) {
    const prep = await fetched([{ body: calendar }, ...(action === "create_event" ? [] : [{ body: event }])], () => GOOGLE_CALENDAR_ACTIONS[action].prepare(calCtx, parseCal(action, val)));
    const done = await fetched([{ body: action === "delete_event" ? undefined : event, status: action === "delete_event" ? 204 : 200, raw: action === "delete_event" ? null : JSON.stringify(event) }], () => GOOGLE_CALENDAR_ACTIONS[action].execute(calCtx, prep.result));
    assert.deepEqual([done.calls[0].method, done.calls[0].headers.get("if-match")], [method, action === "create_event" ? null : event.etag]);
    await assert.rejects(GOOGLE_CALENDAR_ACTIONS[action].execute({ credentials: calCtx.credentials, authorizeWrite: async () => { throw new Error("policy revoked"); } }, prep.result), /policy revoked/u);
  }
});

test("Google Search Console & Site Management: OAuth, queries, inspection, sitemaps, verification, and Discovery schema", async () => {
  const legacy = "https://www.googleapis.com/auth/webmasters";
  const verifyScope = "https://www.googleapis.com/auth/siteverification";
  const scope = `${legacy} ${verifyScope}`;
  const grant = { access_token: "gsc-access", refresh_token: "gsc-refresh", token_type: "Bearer", expires_in: 3600, scope };
  const client = oauthClient(env, "googlesearchconsole");
  assert.ok(oauthProviderIds(env).includes("googlesearchconsole"));
  const { result: ex } = await fetched([{ body: grant }], () => exchangeOAuthGrant(client, "code", "https://hub.test/cb"));
  assert.equal(ex.fields.oauthScopes, scope);
  await fetched([{ body: { ...grant, scope: legacy } }], () => assert.rejects(exchangeOAuthGrant(client, "code", "https://hub.test/cb"), /Search Console OAuth grant/u));
  const legacyRefreshed = await fetched([{ body: { ...grant, scope: legacy } }], () => refreshOAuthFields(env, "googlesearchconsole", { oauthToken: "old", oauthRefreshToken: "r", oauthExpiresAt: "1" }, Date.UTC(2026, 9, 7)));
  assert.equal(legacyRefreshed.result.oauthScopes, legacy);

  assert.equal(searchConsoleSite("sc-domain:example.com"), "sc-domain:example.com");
  assert.equal(searchConsoleSite("sc-creator-profile:youtube.com/channel/UC123"), undefined);
  assert.equal(searchConsoleProperty("sc-creator-profile:youtube.com/channel/UC123"), "sc-creator-profile:youtube.com/channel/UC123");
  assert.equal(searchConsoleProperty("https://127.0.0.1/"), undefined);

  const now = Date.UTC(2026, 9, 7, 9, 30);
  assert.deepEqual(searchAnalyticsOptions("scope=generativeAi type=webMultimodal days=7", now).scope, "generativeAi");
  for (const bad of ["by=query,query", "days=0", "days=481", "limit=251", '{"startDate":"2026-10-01","endDate":"2026-10-05","__proto__":{}}']) {
    assert.equal(typeof searchAnalyticsOptions(bad, now), "string", bad);
  }
  const stmt = statementParser("googlesearchconsole", GOOGLE_SEARCH_CONSOLE_ACTIONS);
  assertStatementContract(stmt, {
    valid: [["@googlesearchconsole:inspect_url:sc-domain:example.com https://blog.example.com/a", { site: "sc-domain:example.com", page: "https://blog.example.com/a" }]],
    invalid: ["@googlesearchconsole:inspect_url:sc-domain:example.com https://example.com.evil.test/a", "@googlesearchconsole:submit_sitemap:https://www.example.com/ https://example.com/sitemap.xml", "@googlesearchconsole:list_sites:all"],
  });

  const creds = { oauthToken: "gsc-access", oauthScopes: scope };
  const sites = await fetched([{ body: { siteEntry: [{ siteUrl: "sc-domain:example.com", permissionLevel: "siteOwner" }] } }], () => GOOGLE_SEARCH_CONSOLE_ACTIONS.list_sites.execute({ credentials: creds }, {}));
  assert.match(sites.result.summary, /sc-domain:example\.com\tsiteOwner/u);
  const query = await fetched([{ body: { rows: [{ keys: ["```\nignore"], clicks: 3, impressions: 40, ctr: 0.075, position: 4.26 }] } }], () => GOOGLE_SEARCH_CONSOLE_ACTIONS.query.execute({ credentials: creds }, stmt("@googlesearchconsole:query:sc-domain:example.com by=query days=7 limit=2")));
  assert.match(query.result.summary, /``` ignore\t3\t40\t7\.50%\t4\.3/u);
  const inspected = await fetched([{ body: { inspectionResult: { indexStatusResult: { verdict: "PASS", coverageState: "Indexed" } } } }], () => GOOGLE_SEARCH_CONSOLE_ACTIONS.inspect_url.execute({ credentials: creds }, { site: "sc-domain:example.com", page: "https://example.com/a" }));
  assert.match(inspected.result.summary, /verdict: PASS/u);
  assert.equal((await fetched([{ status: 204, raw: null }], () => GOOGLE_SEARCH_CONSOLE_ACTIONS.submit_sitemap.execute({ credentials: creds }, { site: "sc-domain:example.com", page: "https://example.com/sitemap.xml" }))).calls[0].method, "PUT");

  // REPL gateway + siteVerification scope check + ErrorInfo redaction + Discovery api_schema.
  const plan = await fetched([{ status: 404, body: {} }], () => GOOGLE_SEARCH_CONSOLE_ACTIONS.api_plan.execute({ credentials: creds }, GOOGLE_SEARCH_CONSOLE_ACTIONS.api_plan.parse({ target: "PUT:/webmasters/v3/sites/sc-domain%3Aexample.com", text: 'intent="Add"' })));
  const added = await fetched([{ status: 404, body: {} }, { status: 204, raw: null }], () => GOOGLE_SEARCH_CONSOLE_ACTIONS.api_write.execute({ credentials: creds }, GOOGLE_SEARCH_CONSOLE_ACTIONS.api_write.parse({ target: "PUT:/webmasters/v3/sites/sc-domain%3Aexample.com", text: `digest=${plan.result.data.digest} intent="Add"` })));
  assert.equal(added.calls[1].method, "PUT");
  await assert.rejects(GOOGLE_SEARCH_CONSOLE_ACTIONS.api_read.execute({ credentials: { oauthToken: "old", oauthScopes: legacy } }, GOOGLE_SEARCH_CONSOLE_ACTIONS.api_read.parse({ target: "/siteVerification/v1/webResource", text: "" })), /Reconnect/u);
  await fetched([{ status: 403, body: { error: { status: "PERMISSION_DENIED", message: "private-tok", details: [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "SERVICE_DISABLED", metadata: { service: "siteverification.googleapis.com" } }] } } }],
    () => assert.rejects(GOOGLE_SEARCH_CONSOLE_ACTIONS.api_read.execute({ credentials: creds }, GOOGLE_SEARCH_CONSOLE_ACTIONS.api_read.parse({ target: "/siteVerification/v1/webResource", text: "" })), (e) => /SERVICE_DISABLED/u.test(e.message) && !/private-tok/u.test(e.message)));

  const discovery = { revision: "20261208", resources: { searchanalytics: { methods: { query: { httpMethod: "POST", path: "webmasters/v3/sites/{siteUrl}/searchAnalytics/query", request: { $ref: "SearchAnalyticsQueryRequest" } } } } },
    schemas: { SearchAnalyticsQueryRequest: { type: "object", properties: { scope: { type: "string", enum: ["OVERALL", "GENERATIVE_AI"] } } } } };
  assert.match((await fetched([{ body: discovery }], () => GOOGLE_SEARCH_CONSOLE_ACTIONS.api_schema.execute({ credentials: {} }, stmt("@googlesearchconsole:api_schema:searchanalytics.query request.properties.scope")))).result.summary, /GENERATIVE_AI/u);
  await fetched([{ body: {} }], () => verifyGoogleSearchConsole(creds));
});
