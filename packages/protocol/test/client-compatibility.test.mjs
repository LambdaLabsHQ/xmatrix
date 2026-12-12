import assert from "node:assert/strict";
import test from "node:test";

import { loadTypescriptModule } from "./load-typescript-module.mjs";

const compatibility = await loadTypescriptModule(
  new URL("../src/client-compatibility.ts", import.meta.url),
);

test("client versions use strict SemVer precedence", () => {
  assert.equal(compatibility.compareClientVersions("0.15.53", "0.15.52"), 1);
  assert.equal(compatibility.compareClientVersions("0.15.53-rc.1", "0.15.53"), -1);
  assert.equal(compatibility.compareClientVersions("0.15.53+build.7", "0.15.53"), 0);
  assert.equal(compatibility.compareClientVersions("0.15", "0.15.52"), undefined);
  assert.equal(compatibility.compareClientVersions("0.15.053", "0.15.52"), undefined);
});

test("the exact-authority cutover admits only current app, CLI, and daemon clients", () => {
  // The CLI and its daemon start at the published hostname-only producer release.
  const minimum = { app: ["5.0.2", "5.0.1"], cli: ["0.16.698", "0.16.697"], daemon: ["0.16.698", "0.16.697"] };
  for (const [component, [floor, below]] of Object.entries(minimum)) {
    assert.equal(compatibility.evaluateClientCompatibility({
      component, version: floor, protocolVersion: 2,
    }).compatible, true);
    const rejected = compatibility.evaluateClientCompatibility({
      component, version: below, protocolVersion: 2,
    });
    assert.equal(rejected.compatible, false);
    assert.equal(rejected.minimumVersion, floor);
    assert.equal(rejected.updateCommand, component === "app" ? undefined : "xmatrix update");
    assert.equal(rejected.retryable, false);
  }
});

test("missing, malformed, and unsupported identities fail closed", () => {
  assert.equal(compatibility.missingClientCompatibilityDecision().reason, "identity_missing");
  assert.equal(compatibility.evaluateClientCompatibility({
    component: "app", version: "not-a-version", protocolVersion: 2,
  }).reason, "identity_invalid");
  assert.equal(compatibility.evaluateClientCompatibility({
    component: "app", version: "99.0.0", protocolVersion: 1,
  }).reason, "protocol_unsupported");
});

test("browser WebSocket URLs carry the same non-secret compatibility identity", () => {
  const result = new URL(compatibility.withClientCompatibilityQuery(
    "wss://hub.example/ws/humans",
    { component: "app", version: "5.0.2", protocolVersion: 2, platform: "ios" },
  ));
  assert.equal(result.pathname, "/ws/humans");
  assert.equal(result.searchParams.get("x-xmatrix-client-component"), "app");
  assert.equal(result.searchParams.get("x-xmatrix-client-version"), "5.0.2");
  assert.equal(result.searchParams.get("x-xmatrix-client-protocol"), "2");
  assert.equal(result.searchParams.get("x-xmatrix-client-platform"), "ios");
});

test("compatible clients below the recommended .page release receive a non-blocking advisory", () => {
  const oldApp = compatibility.evaluateClientCompatibility({
    component: "app", version: "5.0.1", protocolVersion: 2, platform: "ios",
  });
  assert.equal(oldApp.compatible, false);
  assert.equal(oldApp.reason, "version_too_old");
  assert.equal(oldApp.minimumVersion, "5.0.2");

  const oldCli = compatibility.evaluateClientCompatibility({
    component: "cli", version: "5.0.1", protocolVersion: 2, platform: "darwin-arm64",
  });
  assert.equal(oldCli.compatible, true);
  assert.equal(oldCli.advisory?.code, "client_update_recommended");
  assert.equal(oldCli.advisory?.recommendedVersion, "5.0.2");
  assert.equal(oldCli.advisory?.updateCommand, "xmatrix update");
  assert.equal(oldCli.advisory?.upgradeUrl, "https://xmatrix.page/download");

  const currentApp = compatibility.evaluateClientCompatibility({
    component: "app", version: "5.0.2", protocolVersion: 2, platform: "ios",
  });
  assert.equal(currentApp.compatible, true);
  assert.equal(currentApp.advisory, undefined);
});
