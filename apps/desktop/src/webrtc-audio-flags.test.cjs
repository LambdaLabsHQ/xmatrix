const assert = require("node:assert/strict");
const test = require("node:test");

function createFakeCommandLine(initial = {}) {
  const switches = new Map(Object.entries(initial));
  const appended = [];
  return {
    switches,
    appended,
    getSwitchValue(name) {
      return switches.get(name) ?? "";
    },
    appendSwitch(name, value = "") {
      switches.set(name, value);
      appended.push([name, value]);
    },
  };
}

test("desktop enables ChromeWideEchoCancellation and disables WebRtcAllowInputVolumeAdjustment by default", async () => {
  const { configureDesktopWebRtcAudioFlags } = await import("./webrtc-audio-flags.ts");
  const cli = createFakeCommandLine();

  configureDesktopWebRtcAudioFlags(cli);

  assert.equal(cli.getSwitchValue("enable-features"), "ChromeWideEchoCancellation");
  assert.equal(cli.getSwitchValue("disable-features"), "WebRtcAllowInputVolumeAdjustment");
});

test("desktop preserves existing feature switches without duplicates and respects explicit opposite overrides", async () => {
  const { configureDesktopWebRtcAudioFlags } = await import("./webrtc-audio-flags.ts");
  const cli = createFakeCommandLine({
    "enable-features": "SomeFeature,WebRtcAllowInputVolumeAdjustment:param/1",
    "disable-features": "OtherFeature,ChromeWideEchoCancellation",
  });

  configureDesktopWebRtcAudioFlags(cli);

  assert.equal(
    cli.getSwitchValue("enable-features"),
    "SomeFeature,WebRtcAllowInputVolumeAdjustment:param/1",
  );
  assert.equal(
    cli.getSwitchValue("disable-features"),
    "OtherFeature,ChromeWideEchoCancellation",
  );
  assert.deepEqual(cli.appended, []);

  const mergeCli = createFakeCommandLine({
    "enable-features": "CustomFeatureA",
    "disable-features": "CustomFeatureB",
  });
  configureDesktopWebRtcAudioFlags(mergeCli);
  assert.equal(
    mergeCli.getSwitchValue("enable-features"),
    "CustomFeatureA,ChromeWideEchoCancellation",
  );
  assert.equal(
    mergeCli.getSwitchValue("disable-features"),
    "CustomFeatureB,WebRtcAllowInputVolumeAdjustment",
  );
});
