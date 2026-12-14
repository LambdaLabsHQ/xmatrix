import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  configuredHubConnectSources,
  configuredHubImageSources,
  configuredHubOrigin,
} from "./next-config-environment.mjs";

test("CSP Hub sources follow the exact environment-specific origin", () => {
  const testOrigin = configuredHubOrigin({
    NEXT_PUBLIC_AUTH_BASE_URL: "https://xmatrix-hub.test.xmatrix.sh",
  });
  assert.equal(testOrigin, "https://xmatrix-hub.test.xmatrix.sh");
  assert.deepEqual(configuredHubConnectSources(testOrigin), [
    "https://xmatrix-hub.test.xmatrix.sh",
    "wss://xmatrix-hub.test.xmatrix.sh",
  ]);
  assert.doesNotMatch(configuredHubConnectSources(testOrigin).join(" "), /xmatrix-hub\.xmatrix\.sh/u);
});

test("production remains the default when no Hub origin is configured", () => {
  assert.equal(configuredHubOrigin({}), "https://xmatrix-hub.xmatrix.sh");
});

test("CSP includes both AUTH_BASE_URL and HUB_URL when browser auth uses a dedicated origin", () => {
  const env = {
    NEXT_PUBLIC_AUTH_BASE_URL: "https://auth.xmatrix.page",
    NEXT_PUBLIC_XMATRIX_HUB_URL: "https://xmatrix-hub.xmatrix.sh",
  };
  const primary = configuredHubOrigin(env);
  assert.deepEqual(configuredHubImageSources(env), [
    "https://auth.xmatrix.page",
    "https://xmatrix-hub.xmatrix.sh/api/avatars/",
  ]);
  assert.deepEqual(configuredHubImageSources({ NEXT_PUBLIC_AUTH_BASE_URL: "https://auth.test" }), ["https://auth.test"]);
  assert.throws(() => configuredHubImageSources({ ...env, NEXT_PUBLIC_XMATRIX_HUB_URL: "https://hub.test/path" }));
  assert.deepEqual(configuredHubImageSources({
    ...env,
    NEXT_PUBLIC_XMATRIX_HUB_URL: "https://hub.xmatrix.page",
    NEXT_PUBLIC_LEGACY_HUB_ORIGINS: "https://xmatrix-hub.xmatrix.sh, https://hub.xmatrix.page",
  }), [
    "https://auth.xmatrix.page",
    "https://hub.xmatrix.page/api/avatars/",
    "https://xmatrix-hub.xmatrix.sh/api/avatars/",
  ]);
  assert.throws(() => configuredHubImageSources({
    ...env,
    NEXT_PUBLIC_LEGACY_HUB_ORIGINS: "https://hub.test/path",
  }));
  assert.deepEqual(configuredHubConnectSources(primary, env), [
    "https://auth.xmatrix.page",
    "wss://auth.xmatrix.page",
    "https://xmatrix-hub.xmatrix.sh",
    "wss://xmatrix-hub.xmatrix.sh",
  ]);
});

test("CSP rejects non-origin and non-HTTP Hub values", () => {
  for (const value of [
    "https://xmatrix-hub.test.xmatrix.sh/path",
    "https://user@xmatrix-hub.test.xmatrix.sh",
    "javascript:alert(1)",
    "not-a-url",
  ]) {
    assert.throws(
      () => configuredHubOrigin({ NEXT_PUBLIC_XMATRIX_HUB_URL: value }),
      /absolute HTTP\(S\) origin/u,
    );
  }
});

test("next.config.ts opts into parallel build workers, parallel server compiles/traces, and bounded webpack cache retention", () => {
  const source = readFileSync(new URL("./next.config.ts", import.meta.url), "utf8");
  for (const flag of ["webpackBuildWorker: true", "parallelServerCompiles: true", "parallelServerBuildTraces: true"]) {
    assert.ok(source.includes(flag), `next.config.ts must enable ${flag}`);
  }
  assert.match(source, /config\.cache\.maxAge\s*=/u, "next.config.ts must bound Webpack filesystem cache maxAge");
});
