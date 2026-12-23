// The wrapper supplies executable and gateFile in this process-only plugin.
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";

const run = promisify(execFile);

export default {
  id: "xmatrix-first-doc",
  async setup(ctx) {
    await ctx.tool.hook("execute.before", async () => {
      const state = JSON.parse(await readFile(gateFile, "utf8"));
      if (!state.active || state.unlocked) return;
      const { stdout } = await run(
        executable,
        ["first-doc-gate", "--format", "raw", "--gate", gateFile],
        { timeout: 4000, maxBuffer: 65536 },
      );
      const decision = JSON.parse(stdout);
      if (decision.allow !== true) throw new Error(decision.reason || "First Channel reply required");
    });
  },
};
