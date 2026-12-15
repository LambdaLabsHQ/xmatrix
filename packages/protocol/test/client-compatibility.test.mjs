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

  for (const platform of ["ios", "android"]) {
    const legacyMobile = compatibility.evaluateClientCompatibility({
      component: "app", version: "5.0.2", protocolVersion: 2, platform,
    });
    assert.equal(legacyMobile.compatible, true, platform);
    assert.equal(legacyMobile.advisory?.code, "client_update_recommended", platform);
    assert.equal(legacyMobile.advisory?.recommendedVersion, "5.1.5", platform);
    assert.equal(legacyMobile.advisory?.upgradeUrl, "https://xmatrix.page/download", platform);

    const currentMobile = compatibility.evaluateClientCompatibility({
      component: "app", version: "5.1.5", protocolVersion: 2, platform,
    });
    assert.equal(currentMobile.compatible, true, platform);
    assert.equal(currentMobile.advisory, undefined, platform);
  }
});

test("desktop platforms require fixed #3177 updater builds without blocking mobile or extension shells", () => {
  for (const platform of ["darwin", "win32"]) {
    for (const [version, expectedMin] of [
      ["4.16.1-beta.256", "5.1.6-beta.6"],
      ["5.1.4", "5.1.5"],
      ["5.1.6-beta.5", "5.1.6-beta.6"],
    ]) {
      const rejected = compatibility.evaluateClientCompatibility({
        component: "app",
        version,
        protocolVersion: 2,
        platform,
      });
      assert.equal(rejected.compatible, false, `${platform} ${version}`);
      assert.equal(rejected.reason, "version_too_old");
      assert.equal(rejected.minimumVersion, expectedMin);
    }

    for (const version of ["5.1.5", "5.1.6", "5.1.6-beta.6", "5.1.6-beta.30"]) {
      const admitted = compatibility.evaluateClientCompatibility({
        component: "app",
        version,
        protocolVersion: 2,
        platform,
      });
      assert.equal(admitted.compatible, true, `${platform} ${version}`);
    }
  }

  for (const platform of ["ios", "android", "chrome-extension", "macOS"]) {
    assert.equal(
      compatibility.evaluateClientCompatibility({
        component: "app",
        version: "5.0.2",
        protocolVersion: 2,
        platform,
      }).compatible,
      true,
      platform,
    );
  }
});
