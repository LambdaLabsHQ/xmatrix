export function agentLauncherStem(value) {
  const fileName = String(value).replace(/\\/gu, "/").split("/").pop() || String(value);
  return fileName.toLowerCase().replace(/\.(exe|cmd|bat)$/u, "");
}

export function buildAgentFaceAvatarsModule(jsonText) {
  const presets = JSON.parse(jsonText);
  const avatars = Object.create(null);
  const matched = Object.create(null);
  const claim = (key, avatarUrl) => {
    if (!key || Object.prototype.hasOwnProperty.call(matched, key)) return;
    matched[key] = true;
    if (typeof avatarUrl === "string" && avatarUrl) {
      avatars[key] = avatarUrl;
    }
  };
  for (const preset of presets) {
    if (!preset || preset.id === "custom") continue;
    const url = preset.avatarUrl;
    claim(preset.id, url);
    if (preset.agentType) claim(preset.agentType, url);
    if (preset.runtime) claim(agentLauncherStem(preset.runtime), url);
    for (const launcher of preset.launcherNames || []) {
      claim(agentLauncherStem(launcher), url);
    }
  }
  return [
    `const AVATARS = Object.assign(Object.create(null), ${JSON.stringify(avatars)});`,
    "function stem(value) {",
    '  const fileName = value.replace(/\\\\/gu, "/").split("/").pop() || value;',
    '  return fileName.toLowerCase().replace(/\\.(exe|cmd|bat)$/u, "");',
    "}",
    "export function agentPresetForLauncher(runtimeOrType) {",
    '  const raw = runtimeOrType == null ? "" : String(runtimeOrType).trim();',
    "  if (!raw) return undefined;",
    "  const avatarUrl = AVATARS[stem(raw)];",
    '  return typeof avatarUrl === "string" && avatarUrl ? { avatarUrl } : undefined;',
    "}",
  ].join("\n");
}
