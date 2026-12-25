import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { readProtocolExportEntries } from "../packages/hub/test/support/platform-preload-hooks.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packagesDir = path.join(rootDir, "packages");

test("readProtocolExportEntries mirrors every dist export in packages/protocol/package.json", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(packagesDir, "protocol", "package.json"), "utf8"));
  const entries = readProtocolExportEntries(packagesDir);
  const expectedSpecifiers = Object.entries(pkg.exports)
    .filter(([, target]) => {
      const def = typeof target === "string" ? target : target?.default;
      return typeof def === "string" && def.startsWith("./dist/") && def.endsWith(".js");
    })
    .map(([subpath]) => (subpath === "." ? "@xmatrix/protocol" : `@xmatrix/protocol/${subpath.slice(2)}`));

  assert.deepEqual(
    entries.map((entry) => entry.specifier).sort(),
    expectedSpecifiers.sort(),
  );
  for (const entry of entries) {
    assert.ok(
      fs.existsSync(path.join(packagesDir, "protocol", "src", entry.relTs)),
      `missing TypeScript source for ${entry.specifier}: ${entry.relTs}`,
    );
  }
});

test("platform-preload-hooks redirects @xmatrix/protocol and packages/{db,protocol}/dist/*.js to pretranspiled outputs", (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-preload-hooks-test-"));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const hubOut = path.join(tmpDir, "hub");
  const dbOut = path.join(tmpDir, "db");
  const protocolOut = path.join(tmpDir, "protocol");
  const billingOfficialOut = path.join(tmpDir, "billing-official");
  fs.mkdirSync(hubOut, { recursive: true });
  fs.mkdirSync(dbOut, { recursive: true });
  fs.mkdirSync(path.join(protocolOut, "connections"), { recursive: true });
  fs.mkdirSync(billingOfficialOut, { recursive: true });

  fs.writeFileSync(path.join(dbOut, "index.js"), "export const dbSentinel = 'pretranspiled-db';\n", "utf8");
  fs.writeFileSync(path.join(dbOut, "channel-stop-fence.js"), "export const fenceSentinel = 'pretranspiled-fence';\n", "utf8");
  fs.writeFileSync(path.join(protocolOut, "index.js"), "export const protocolSentinel = 'pretranspiled-protocol';\n", "utf8");
  fs.writeFileSync(path.join(protocolOut, "hub-transport.js"), "export const transportSentinel = 'pretranspiled-transport';\n", "utf8");
  fs.writeFileSync(
    path.join(protocolOut, "connections", "human.js"),
    "export const humanSentinel = 'pretranspiled-human';\n",
    "utf8",
  );
  fs.writeFileSync(
    path.join(billingOfficialOut, "index.js"),
    "export const billingOfficialSentinel = 'pretranspiled-billing-official';\n",
    "utf8",
  );

  const hooksUrl = pathToFileURL(path.join(packagesDir, "hub", "test", "support", "platform-preload-hooks.mjs")).href;
  const hubTestParentUrl = pathToFileURL(path.join(packagesDir, "hub", "test", "synthetic.test.mjs")).href;
  const dbFixtureParentUrl = pathToFileURL(path.join(packagesDir, "db", "test", "postgres-database.fixture.mjs")).href;
  const billingTestParentUrl = pathToFileURL(path.join(packagesDir, "billing-official", "test", "official-billing-postgres.test.mjs")).href;
  const probeScript = `
    import assert from "node:assert/strict";
    import { pathToFileURL } from "node:url";
    import { resolveSync } from ${JSON.stringify(hooksUrl)};
    const fallback = (spec) => ({ url: "fallback:" + spec });
    assert.equal(
      resolveSync("@xmatrix/db", { parentURL: ${JSON.stringify(hubTestParentUrl)} }, fallback).url,
      pathToFileURL(${JSON.stringify(path.join(dbOut, "index.js"))}).href,
    );
    assert.equal(
      resolveSync("@xmatrix/billing-official", { parentURL: ${JSON.stringify(hubTestParentUrl)} }, fallback).url,
      pathToFileURL(${JSON.stringify(path.join(billingOfficialOut, "index.js"))}).href,
    );
    assert.equal(
      resolveSync("@xmatrix/protocol", { parentURL: ${JSON.stringify(hubTestParentUrl)} }, fallback).url,
      pathToFileURL(${JSON.stringify(path.join(protocolOut, "index.js"))}).href,
    );
    assert.equal(
      resolveSync("@xmatrix/protocol/hub-transport", { parentURL: ${JSON.stringify(hubTestParentUrl)} }, fallback).url,
      pathToFileURL(${JSON.stringify(path.join(protocolOut, "hub-transport.js"))}).href,
    );
    assert.equal(
      resolveSync("@xmatrix/protocol/connections/human", { parentURL: ${JSON.stringify(hubTestParentUrl)} }, fallback).url,
      pathToFileURL(${JSON.stringify(path.join(protocolOut, "connections", "human.js"))}).href,
    );
    assert.equal(
      resolveSync("../../db/dist/index.js", { parentURL: ${JSON.stringify(hubTestParentUrl)} }, fallback).url,
      pathToFileURL(${JSON.stringify(path.join(dbOut, "index.js"))}).href,
    );
    assert.equal(
      resolveSync("../../db/dist/channel-stop-fence.js", { parentURL: ${JSON.stringify(hubTestParentUrl)} }, fallback).url,
      pathToFileURL(${JSON.stringify(path.join(dbOut, "channel-stop-fence.js"))}).href,
    );
    assert.equal(
      resolveSync("../dist/index.js", { parentURL: ${JSON.stringify(dbFixtureParentUrl)} }, fallback).url,
      pathToFileURL(${JSON.stringify(path.join(dbOut, "index.js"))}).href,
    );
    assert.equal(
      resolveSync("../../billing-official/dist/index.js", { parentURL: ${JSON.stringify(dbFixtureParentUrl)} }, fallback).url,
      pathToFileURL(${JSON.stringify(path.join(billingOfficialOut, "index.js"))}).href,
    );
    assert.equal(
      resolveSync("../dist/index.js", { parentURL: ${JSON.stringify(billingTestParentUrl)} }, fallback).url,
      pathToFileURL(${JSON.stringify(path.join(billingOfficialOut, "index.js"))}).href,
    );
    assert.equal(
      resolveSync("../../protocol/dist/index.js", { parentURL: ${JSON.stringify(hubTestParentUrl)} }, fallback).url,
      pathToFileURL(${JSON.stringify(path.join(protocolOut, "index.js"))}).href,
    );
  `;
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", probeScript], {
    cwd: rootDir,
    env: {
      ...process.env,
      XMATRIX_HUB_PRETRANSPILED_SRC: hubOut,
      XMATRIX_HUB_PRETRANSPILED_DB_SRC: dbOut,
      XMATRIX_HUB_PRETRANSPILED_PROTOCOL_SRC: protocolOut,
      XMATRIX_HUB_PRETRANSPILED_BILLING_OFFICIAL_SRC: billingOfficialOut,
    },
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);

  // Also verify hub-packages mode where Hub sources are not pretranspiled (`XMATRIX_HUB_PRETRANSPILED_SRC` unset).
  const dbOnlyResult = spawnSync(process.execPath, ["--input-type=module", "-e", probeScript], {
    cwd: rootDir,
    env: {
      ...process.env,
      XMATRIX_HUB_PRETRANSPILED_SRC: "",
      XMATRIX_HUB_PRETRANSPILED_DB_SRC: dbOut,
      XMATRIX_HUB_PRETRANSPILED_PROTOCOL_SRC: protocolOut,
      XMATRIX_HUB_PRETRANSPILED_BILLING_OFFICIAL_SRC: billingOfficialOut,
    },
    encoding: "utf8",
  });
  assert.equal(dbOnlyResult.status, 0, dbOnlyResult.stderr || dbOnlyResult.stdout);
});

test("prebundleHubTestWorkers with includeCoreMbtAndBilling emits valid ESM for @xmatrix/core-mbt and @xmatrix/billing", async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-core-billing-prebundle-"));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
  const coreMbtDistDir = path.join(tmpDir, "core-mbt-dist");
  const billingDistDir = path.join(tmpDir, "billing-dist");
  const { prebundleHubTestWorkers } = await import("../packages/hub/test/support/prebundle-worker.mjs");
  const prebundle = await prebundleHubTestWorkers({
    hubDir: path.join(packagesDir, "hub"),
    includeWorkerd: false,
    includeInproc: false,
    includeHubSrc: false,
    includeBillingOfficialSrc: true,
    includeCoreMbtAndBilling: true,
    coreMbtDistDir,
    billingDistDir,
    logScope: "hub-prebundle-test",
  });
  try {
    assert.ok(fs.existsSync(path.join(coreMbtDistDir, "index.js")));
    assert.ok(fs.existsSync(path.join(billingDistDir, "index.js")));
    fs.writeFileSync(path.join(billingDistDir, "package.json"), '{"type":"module"}\n', "utf8");
    const billing = await import(pathToFileURL(path.join(billingDistDir, "index.js")).href);
    assert.equal(typeof billing, "object");
    const coreMbtIndex = fs.readFileSync(path.join(coreMbtDistDir, "index.js"), "utf8");
    assert.match(coreMbtIndex, /export \* from "\.\/attention\.js"/u);
  } finally {
    await prebundle.cleanup();
  }
});
