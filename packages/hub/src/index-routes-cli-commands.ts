import type { Hono } from "hono";
import { CliRouteError, commandsListing, runCliCommand, type CliCommand } from "./cli-commands";
import { BROWSE_COMMAND, CONNECTOR_CALL_COMMAND } from "./cli-commands-call";
import { NORN_REQUEST_COMMANDS } from "./cli-commands-requests";
import { SETTINGS_COMMANDS, SETTINGS_GROUP } from "./cli-commands-settings";
import { SUPPORT_COMMANDS, SUPPORT_GROUP } from "./cli-commands-support";
import { plainObject, PRIVATE_NO_STORE, readJsonObjectOrNull, withHubRoute } from "./route-helpers";
import type { Env } from "./types";

const COMMANDS: CliCommand[] = [
  { path: ["commands"], about: "List the commands the Hub defines", run: async () => ({ stdout: commandsListing(COMMANDS, GROUPS) }) },
  CONNECTOR_CALL_COMMAND,
  BROWSE_COMMAND,
  ...NORN_REQUEST_COMMANDS,
  ...SETTINGS_COMMANDS,
  ...SUPPORT_COMMANDS,
];
const GROUPS: Record<string, string> = { ...SETTINGS_GROUP, ...SUPPORT_GROUP };
const MAX_ARGV = 64;
const MAX_WORD = 16 * 1024;

export function registerCliCommandRoutes(app: Hono<{ Bindings: Env }>): void {
  app.post("/api/cli/commands/run", withHubRoute({ auth: "any", headers: PRIVATE_NO_STORE }, async ({ c }) => {
    const argv = (await readJsonObjectOrNull(c))?.argv;
    if (!Array.isArray(argv) || !argv.length || argv.length > MAX_ARGV
        || !argv.every((word) => typeof word === "string" && word.length <= MAX_WORD)) {
      return c.json({ error: "argv must be 1 to 64 strings", code: "invalid_request" }, 400);
    }
    const call = async (method: string, route: string, payload?: unknown) => {
      const headers = new Headers(c.req.raw.headers);
      headers.delete("content-length");
      if (payload === undefined) headers.delete("content-type");
      else headers.set("content-type", "application/json");
      const response = await app.fetch(new Request(new URL(route, c.req.url), {
        method, headers, ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
      }), c.env, c.executionCtx);
      const text = await response.text();
      let parsed: unknown = null;
      try { parsed = text ? JSON.parse(text) : null; } catch { /* plain text */ }
      if (!response.ok) {
        const parsedObj = plainObject(parsed);
        const message = typeof parsedObj?.error === "string" ? parsedObj.error : text || `HTTP ${response.status}`;
        throw new CliRouteError(response.status, `${message} (HTTP ${response.status})`);
      }
      return parsed;
    };
    const output = await runCliCommand(COMMANDS, GROUPS, argv as string[], call);
    if (!output) return { unknownCommand: true };
    return { stdout: output.stdout, ...(output.stderr ? { stderr: output.stderr } : {}), exitCode: output.exitCode ?? 0 };
  }));
}
