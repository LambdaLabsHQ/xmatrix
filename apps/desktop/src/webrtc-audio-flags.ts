/**
 * Chromium feature switches for desktop WebRTC live voice audio quality.
 *
 * - `ChromeWideEchoCancellation` defaults to disabled in upstream Chromium
 *   source (Google Chrome enables it via Finch). Enabling it in Electron moves
 *   WebRTC AEC3 into the audio service so remote `<audio>` playback is mixed
 *   into the echo-cancellation reference loop instead of leaking speaker
 *   transients back into the microphone.
 * - Disabling `WebRtcAllowInputVolumeAdjustment` prevents Chromium AGC from
 *   manipulating the OS hardware microphone gain slider during silence, which
 *   otherwise boosts quiet room clicks and residual echo past server VAD.
 */

const DESKTOP_WEBRTC_ENABLE_FEATURES = ["ChromeWideEchoCancellation"] as const;
const DESKTOP_WEBRTC_DISABLE_FEATURES = ["WebRtcAllowInputVolumeAdjustment"] as const;

export interface ElectronCommandLineLike {
  getSwitchValue(name: string): string;
  appendSwitch(name: string, value?: string): void;
}

function parseFeatureList(raw: string): string[] {
  return raw
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function featureBaseName(entry: string): string {
  const colonIndex = entry.indexOf(":");
  return colonIndex === -1 ? entry : entry.slice(0, colonIndex);
}

function mergeFeatureSwitch(
  existing: string,
  additions: readonly string[],
  blockedByOpposite: string,
): string {
  const current = parseFeatureList(existing);
  const existingNames = new Set(current.map(featureBaseName));
  const oppositeNames = new Set(parseFeatureList(blockedByOpposite).map(featureBaseName));
  const merged = [...current];
  for (const feature of additions) {
    const base = featureBaseName(feature);
    if (existingNames.has(base) || oppositeNames.has(base)) continue;
    existingNames.add(base);
    merged.push(feature);
  }
  return merged.join(",");
}

export function configureDesktopWebRtcAudioFlags(commandLine: ElectronCommandLineLike): void {
  const existingEnable = commandLine.getSwitchValue("enable-features");
  const existingDisable = commandLine.getSwitchValue("disable-features");

  const nextEnable = mergeFeatureSwitch(
    existingEnable,
    DESKTOP_WEBRTC_ENABLE_FEATURES,
    existingDisable,
  );
  if (nextEnable && nextEnable !== existingEnable) {
    commandLine.appendSwitch("enable-features", nextEnable);
  }

  const nextDisable = mergeFeatureSwitch(
    existingDisable,
    DESKTOP_WEBRTC_DISABLE_FEATURES,
    existingEnable,
  );
  if (nextDisable && nextDisable !== existingDisable) {
    commandLine.appendSwitch("disable-features", nextDisable);
  }
}
