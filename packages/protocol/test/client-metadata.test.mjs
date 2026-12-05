import test from "node:test";
import assert from "node:assert/strict";
import {
  CLIENT_PLATFORMS,
  CLIENT_RELEASE_CHANNELS,
  HUB_CAPABILITY_CHANNEL_DOCUMENT_V1,
  HUB_CAPABILITY_WORKING_PRESENCE_CHAR_SPAN_V1,
  HUMAN_CLIENT_WORKING_PRESENCE_CHAR_SPAN,
  inferClientReleaseChannel,
  normalizeClientPlatform,
  normalizeReleaseVersion,
} from "../dist/index.js";

test("normalizeClientPlatform collapses OS/browser hints to 5 coarse privacy-safe enums and drops fingerprints", () => {
  assert.deepEqual(CLIENT_PLATFORMS, ["macos", "windows", "linux", "ios", "android"]);
  assert.equal(normalizeClientPlatform("MacIntel"), "macos");
  assert.equal(normalizeClientPlatform("darwin"), "macos");
  assert.equal(normalizeClientPlatform("macOS"), "macos");
  assert.equal(normalizeClientPlatform("Win32"), "windows");
  assert.equal(normalizeClientPlatform("Windows NT 10.0"), "windows");
  assert.equal(normalizeClientPlatform("Linux x86_64"), "linux");
  assert.equal(normalizeClientPlatform("iPhone"), "ios");
  assert.equal(normalizeClientPlatform("iPadOS"), "ios");
  assert.equal(normalizeClientPlatform("Android 15"), "android");
  // Arbitrary device models / fingerprints / user-agents must be dropped cleanly.
  assert.equal(normalizeClientPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"), undefined);
  assert.equal(normalizeClientPlatform("CustomDeviceModel-XYZ-123"), undefined);
  assert.equal(normalizeClientPlatform("   "), undefined);
  assert.equal(normalizeClientPlatform(null), undefined);
});

test("inferClientReleaseChannel derives stable/beta/dev from semver and honors valid explicit values", () => {
  assert.deepEqual(CLIENT_RELEASE_CHANNELS, ["stable", "beta", "dev"]);
  assert.equal(inferClientReleaseChannel("4.16.1-beta.339"), "beta");
  assert.equal(inferClientReleaseChannel("4.16.1-rc.1"), "beta");
  assert.equal(inferClientReleaseChannel("4.16.1"), "stable");
  assert.equal(inferClientReleaseChannel("0.0.0"), "dev");
  assert.equal(inferClientReleaseChannel("4.16.1-dev.12"), "dev");
  assert.equal(inferClientReleaseChannel("4.16.1", "beta"), "beta");
  assert.equal(inferClientReleaseChannel("4.16.1-beta.1", "invalid"), "beta");
  assert.equal(inferClientReleaseChannel("not-a-semver"), undefined);
});

test("normalizeReleaseVersion strips tag prefixes and validates semver", () => {
  assert.equal(normalizeReleaseVersion("xmatrix-v4.16.1-beta.343"), "4.16.1-beta.343");
  assert.equal(normalizeReleaseVersion("v4.16.1"), "4.16.1");
  assert.equal(normalizeReleaseVersion("4.16.1"), "4.16.1");
  assert.equal(normalizeReleaseVersion("not-a-version"), undefined);
  assert.equal(HUMAN_CLIENT_WORKING_PRESENCE_CHAR_SPAN, "working_presence_char_span_v1");
  assert.equal(HUB_CAPABILITY_WORKING_PRESENCE_CHAR_SPAN_V1, "working_presence_char_span_v1");
  assert.equal(HUB_CAPABILITY_CHANNEL_DOCUMENT_V1, "channel_document_v1");
});
