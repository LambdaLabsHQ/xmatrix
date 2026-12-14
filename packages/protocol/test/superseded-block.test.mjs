import test from "node:test";
import assert from "node:assert/strict";
import { parseSupersededBlock } from "../dist/index.js";

test("parseSupersededBlock parses header fields and preserves original body verbatim", () => {
  const original = "### Old Proposal\n\n- Keep right sidebar\n- Hover to reveal diff";
  const body = "```superseded\nby: #2\nreason: Mobile-first single column supersedes right-drawer plan\n```\n" + original;

  assert.deepEqual(parseSupersededBlock(body), {
    by: "#2",
    reason: "Mobile-first single column supersedes right-drawer plan",
    originalBody: original,
  });

  // Missing reason falls back cleanly; ordinary prose returns null.
  assert.deepEqual(parseSupersededBlock("```superseded\nby: #4\n```\nOld body"), {
    by: "#4",
    reason: "Superseded by upstream edit",
    originalBody: "Old body",
  });
  assert.equal(parseSupersededBlock("Ordinary paragraph\n\nNo fence."), null);
});
