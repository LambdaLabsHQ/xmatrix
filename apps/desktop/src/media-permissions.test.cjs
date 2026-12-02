const assert = require("node:assert/strict");
const test = require("node:test");

const trusted = (url) => url.startsWith("https://beta.xmatrix.sh") || url.startsWith("https://xmatrix.sh");

test("desktop grants audio-only microphone requests to trusted xMatrix origins and denies camera or untrusted origins", async () => {
  const { desktopPermissionDecision, desktopPermissionCheckDecision } = await import("./media-permissions.ts");

  assert.equal(
    desktopPermissionDecision({
      permission: "media",
      requestingUrl: "https://beta.xmatrix.sh/app",
      mediaTypes: ["audio"],
      isTrustedUrl: trusted,
    }),
    "ask-macos-microphone",
  );
  assert.equal(
    desktopPermissionDecision({
      permission: "media",
      requestingUrl: "https://beta.xmatrix.sh/app",
      mediaTypes: ["audio", "video"],
      isTrustedUrl: trusted,
    }),
    "deny",
  );
  assert.equal(
    desktopPermissionDecision({
      permission: "media",
      requestingUrl: "https://evil.example/app",
      mediaTypes: ["audio"],
      isTrustedUrl: trusted,
    }),
    "deny",
  );
  assert.equal(
    desktopPermissionDecision({
      permission: "notifications",
      requestingUrl: "https://xmatrix.sh/app",
      isTrustedUrl: trusted,
    }),
    "allow",
  );

  assert.equal(
    desktopPermissionCheckDecision({
      permission: "media",
      requestingOrigin: "https://beta.xmatrix.sh",
      mediaType: "audio",
      isTrustedOrigin: trusted,
      macosMicrophoneStatus: "granted",
    }),
    true,
  );
  assert.equal(
    desktopPermissionCheckDecision({
      permission: "media",
      requestingOrigin: "https://beta.xmatrix.sh",
      mediaType: "audio",
      isTrustedOrigin: trusted,
      macosMicrophoneStatus: "denied",
    }),
    false,
  );
  assert.equal(
    desktopPermissionCheckDecision({
      permission: "media",
      requestingOrigin: "https://beta.xmatrix.sh",
      mediaType: "video",
      isTrustedOrigin: trusted,
      macosMicrophoneStatus: "granted",
    }),
    false,
  );
  assert.equal(
    desktopPermissionCheckDecision({
      permission: "media",
      requestingOrigin: "https://evil.example",
      mediaType: "audio",
      isTrustedOrigin: trusted,
    }),
    false,
  );
});
