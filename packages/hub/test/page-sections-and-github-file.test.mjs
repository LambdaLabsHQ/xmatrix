import assert from "node:assert/strict";
import test from "node:test";
import { pageGitHubFileReadGate, pageSectionEditGate } from "@xmatrix/core-mbt";
import {
  gitHubFileReferenceHref,
  gitHubFileReferences,
  pageOutline,
  pageSection,
  parseGitHubFileReference,
  replacePageSection,
  SettledCache,
} from "@xmatrix/protocol";

test("pageSectionEditGate proves heading and existence precedence across all 8 inputs", () => {
  for (const hasSectionId of [false, true]) {
    for (const hasHeadingLine of [false, true]) {
      for (const sectionFound of [false, true]) {
        const expected = hasSectionId && !hasHeadingLine
          ? "deny_heading_required"
          : !sectionFound
            ? "deny_section_not_found"
            : "allow";
        assert.equal(pageSectionEditGate({ hasSectionId, hasHeadingLine, sectionFound }), expected);
      }
    }
  }
});

test("page outline, section slice, and section replacement preserve sibling sections", () => {
  const body = "# Relay\n\n## Status\n\nIn progress\n\n### Risks\n\nnone\n\n## Notes\n\n- none\n";
  assert.deepEqual(
    pageOutline(body).map((entry) => [entry.id, entry.depth]),
    [["relay", 1], ["status", 2], ["risks", 3], ["notes", 2]],
  );

  const status = pageSection(body, "status");
  assert.ok(status);
  assert.equal(status.title, "Status");
  assert.equal(body.slice(status.start, status.end), "## Status\n\nIn progress\n\n### Risks\n\nnone\n\n");
  assert.equal(pageSection(body, "absent"), null);

  const rewritten = replacePageSection(body, "status", "## Status\n\nShipped\n\n### Risks\n\nnone\n");
  assert.equal(rewritten, "# Relay\n\n## Status\n\nShipped\n\n### Risks\n\nnone\n\n## Notes\n\n- none\n");
  assert.equal(replacePageSection(body, "absent", "## Absent\n\nx\n"), null);
});

test("pageGitHubFileReadGate proves invalid ref, unreferenced file, and missing connection precedence", () => {
  for (const hasValidRef of [false, true]) {
    for (const isReferenced of [false, true]) {
      for (const hasConfiguredConnection of [false, true]) {
        const expected = !hasValidRef
          ? "deny_invalid_ref"
          : !isReferenced
            ? "deny_not_referenced"
            : !hasConfiguredConnection
              ? "deny_connection_required"
              : "allow";
        assert.equal(
          pageGitHubFileReadGate({ hasValidRef, isReferenced, hasConfiguredConnection }),
          expected,
        );
      }
    }
  }
});

test("GitHub file embeds parse strictly and version-scoped cache invalidates on grant rotation", async () => {
  const reference = "xmatrix:github-file/acme/widgets/docs/prompt.md";
  const parsed = parseGitHubFileReference(reference);
  assert.ok(parsed);
  assert.equal(parsed.repository, "acme/widgets");
  assert.equal(parsed.path, "docs/prompt.md");
  assert.equal(parseGitHubFileReference("https://github.com/acme/widgets"), null);

  const href = gitHubFileReferenceHref(parsed);
  const body = `[prompt.md](${reference})\n`;
  assert.equal(gitHubFileReferences(body).includes(href), true);
  assert.equal(gitHubFileReferences("No file is embedded.\n").includes(href), false);

  const cache = new SettledCache(8);
  let loads = 0;
  const load = (version) => cache.read(`conn\u0000${version}\u0000${href}`, 60_000, async () => {
    loads += 1;
    return `v${version}-load${loads}`;
  });
  assert.equal(await load(1), "v1-load1");
  assert.equal(await load(1), "v1-load1");
  assert.equal(await load(2), "v2-load2");
  assert.equal(loads, 2);
});
