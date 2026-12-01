import { HUB_ROUTES, SETTING_ADDRESS_FORMS, type SettingDescriptor } from "@xmatrix/protocol";
import type { CliCommand } from "./cli-commands";

const ADDRESSES = `Setting addresses: ${SETTING_ADDRESS_FORMS.join(", ")}`;

/** One line per setting: address, state, and who makes it; a value is never printed. */
function settingLines(settings: readonly SettingDescriptor[]): string {
  return settings.map((setting) => `${setting.address}\t${setting.satisfied ? "in" : setting.state}\t${setting.scope}: ${setting.label}` +
    `${setting.problem ? ` (${setting.problem})` : ""}`).join("\n");
}

/**
 * `xmatrix settings status`: read-only status check for person-only settings.
 * Opening a settings card lives exclusively in the token stream
 * (`⟦say card settings setting:<addr>...⟧<reason>⟦/say⟧`).
 */
export const SETTINGS_COMMANDS: CliCommand[] = [
  {
    path: ["settings", "status"],
    about: "Show where settings stand: missing, set, verified, invalid, or in as asked",
    positionals: [{ name: "setting", variadic: true, help: `Setting addresses. ${ADDRESSES}` }],
    options: [{ name: "since", kind: "string", help: "When they were asked for (ISO time); in means made after it" },
      { name: "json", kind: "flag", help: "Print the Hub's answer as JSON" }],
    async run(call, { lists, options }) {
      const query = new URLSearchParams((lists.setting ?? []).map((setting) => ["setting", setting]));
      if (typeof options.since === "string") query.set("since", options.since);
      const answer = await call("GET", `${HUB_ROUTES.settings_request_status}?${query}`) as
        { settled: boolean; settings: SettingDescriptor[] };
      return { stdout: options.json ? `${JSON.stringify(answer)}\n` : `${settingLines(answer.settings)}\n` };
    },
  },
];

export const SETTINGS_GROUP: Record<string, string> = {
  settings: "Check where person-only settings stand (sign-ins, credentials, secrets, harness logins)",
};
