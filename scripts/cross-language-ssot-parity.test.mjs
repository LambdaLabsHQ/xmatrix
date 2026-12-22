import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("Phase 2.2 SSOT: iOS Swift, Android Java, and Desktop share wire-contracts.json connectReturnKeys", () => {
  const wire = JSON.parse(fs.readFileSync(path.join(repoRoot, "packages/protocol/src/wire-contracts.json"), "utf8"));
  const expected = wire.connectReturnKeys;
  assert.ok(Array.isArray(expected) && expected.length > 0);

  const iosSrc = fs.readFileSync(path.join(repoRoot, "apps/ios/xMatrix/AppConfiguration.swift"), "utf8");
  const iosMatch = /static let connectReturnKeys\s*=\s*\[([^\]]+)\]/u.exec(iosSrc);
  assert.ok(iosMatch, "Expected connectReturnKeys in apps/ios/xMatrix/AppConfiguration.swift");
  const iosKeys = [...iosMatch[1].matchAll(/"([^"]+)"/gu)].map((m) => m[1]);
  assert.deepEqual(iosKeys, expected, "iOS connectReturnKeys drifted from wire-contracts.json");

  const androidSrc = fs.readFileSync(
    path.join(repoRoot, "apps/android/app/src/main/java/sh/xmatrix/app/AppConfiguration.java"),
    "utf8",
  );
  const androidMatch = /CONNECT_RETURN_PARAMS\s*=\s*List\.of\(([^)]+)\)/u.exec(androidSrc);
  assert.ok(androidMatch, "Expected CONNECT_RETURN_PARAMS in Android AppConfiguration.java");
  const androidKeys = [...androidMatch[1].matchAll(/"([^"]+)"/gu)].map((m) => m[1]);
  assert.deepEqual(androidKeys, expected, "Android CONNECT_RETURN_PARAMS drifted from wire-contracts.json");

  const desktopSrc = fs.readFileSync(path.join(repoRoot, "apps/desktop/src/deep-link.ts"), "utf8");
  assert.match(desktopSrc, /CONNECT_RETURN_KEYS/u, "Desktop deep-link.ts must import CONNECT_RETURN_KEYS from @xmatrix/protocol/desktop");
});

test("Phase 2.2 SSOT: Rust CLI HTTP/WebSocket headers & platform normalization align with client-compatibility-policy.json", async () => {
  const { CLIENT_COMPATIBILITY_HEADERS, CLIENT_COMPATIBILITY_POLICY, CLIENT_UPGRADE_REQUIRED_CLOSE_CODE } =
    await import("../packages/protocol/dist/client-compatibility.js");
  const rustHttp = fs.readFileSync(path.join(repoRoot, "packages/cli-rs/crates/core/src/http.rs"), "utf8");

  assert.match(
    rustHttp,
    new RegExp(`CLIENT_COMPATIBILITY_PROTOCOL_VERSION:\\s*u32\\s*=\\s*${CLIENT_COMPATIBILITY_POLICY.protocolVersion}\\b`),
  );
  assert.match(
    rustHttp,
    new RegExp(`CLIENT_UPGRADE_REQUIRED_CLOSE_CODE:\\s*u16\\s*=\\s*${CLIENT_UPGRADE_REQUIRED_CLOSE_CODE}\\b`),
  );
  for (const value of Object.values(CLIENT_COMPATIBILITY_HEADERS)) {
    assert.ok(rustHttp.includes(`"${value}"`), `Rust http.rs missing compatibility header "${value}"`);
  }
  assert.equal(
    /CLIENT_PLATFORM_HEADER,\s*std::env::consts::OS/u.test(rustHttp),
    false,
    "Rust WebSocket handshake must normalize std::env::consts::OS via client_platform_name()",
  );
});

test("Phase 2.2 SSOT: parseReleaseChannel and extractProbeVersionToken handle semver prerelease/build metadata", async () => {
  const { extractProbeVersionToken, parseReleaseChannel } = await import("../packages/protocol/dist/desktop.js");
  assert.equal(parseReleaseChannel("5.1.6-beta.6"), "dev");
  assert.equal(parseReleaseChannel("5.1.6-beta.6+build.42"), "dev");
  assert.equal(parseReleaseChannel("5.1.5"), "stable");
  assert.equal(parseReleaseChannel("5.1.5+20261222-sha"), "stable");
  assert.equal(extractProbeVersionToken("xmatrix-cli v1.2.3-beta.4 (linux)"), "1.2.3-beta.4");
  assert.equal(extractProbeVersionToken("no version here"), undefined);
});
