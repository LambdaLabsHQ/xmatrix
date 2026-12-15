// Read only a GitHub API run selected by numeric ID, never a caller-supplied
// target, checkout ref or artifact. Writes are isolated in the workflow.
import { appendFileSync } from "node:fs";
import { json } from "node:stream/consumers";
import { gitOutput } from "./git-output.mjs";
import { stableUpdate } from "./release-branches.mjs";

const root = process.cwd();
const run = await json(process.stdin);
const current = gitOutput(root, ["for-each-ref", "--format=%(objectname)", "refs/remotes/origin/stable"]);
const plan = stableUpdate(root, {
  run, current, runId: process.env.RELEASE_RUN, repository: process.env.GITHUB_REPOSITORY,
  development: process.env.GITHUB_SHA, bootstrap: process.env.GITHUB_EVENT_NAME === "workflow_dispatch",
});
if (plan) {
  appendFileSync(process.env.GITHUB_OUTPUT, `expected=${plan.expected}\ntarget=${plan.target}\n`);
  console.log(`${run.head_branch}: ${plan.expected || "initial"} -> ${plan.target}`);
} else {
  console.log(`Already at the source of ${run.head_branch} (${current})`);
}
