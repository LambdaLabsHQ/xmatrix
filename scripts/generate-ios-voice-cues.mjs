// Bundle the same fixed PCM cues as Web. The iOS bridge accepts only cue
// names, never audio bytes, paths or URLs from a page.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
require("../apps/web/src/components/dashboard/typescript-require.cjs").installTypeScriptRequire();
const audio = require("../apps/web/src/components/voice/voice-call-audio.ts");

for (const [name, synthesize] of Object.entries({
  ringback: audio.synthesizeCallRingbackWav,
  connected: audio.synthesizeCallConnectedWav,
  ended: audio.synthesizeCallEndedWav,
})) {
  const dir = path.join(import.meta.dirname, "../apps/ios/xMatrix/Assets.xcassets", `voice-${name}.dataset`);
  const filename = `${name}.wav`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, filename), synthesize());
  const asset = { data: [{ filename, idiom: "universal" }], info: { author: "xcode", version: 1 } };
  fs.writeFileSync(path.join(dir, "Contents.json"), JSON.stringify(asset, null, 2) + "\n");
}
