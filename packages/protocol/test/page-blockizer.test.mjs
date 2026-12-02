import assert from "node:assert/strict";
import test from "node:test";
import {
  pageBlocks,
  pageOutline,
  pageReferencesIn,
  pageTitleLine,
  reassemblePageMarkdownFromBlocks,
  splitPageMarkdownToBlocks,
} from "../dist/index.js";
import { canonicalPageMarkdown } from "../dist/page-document.js";

const COMPLEX_PAGE = `# Design Spec

Intro paragraph referencing page:bdc4bf6c-8e7d-47c2-aa2a-1ecaf2bcecea and [Spec Link][ref-1].

## Overview

| Column A | Column B |
| --- | --- |
| cell 1 | \`inline | pipe\` |
| cell 2 | value |

\`\`\`ts
// # Not a heading inside fenced code!

export const answer = 42;
\`\`\`

## Norn Programs

\`\`\`norn 1 lib Shared
def helper() = "ok"
\`\`\`

\`\`\`norn 1 facts Status
status: "active"
\`\`\`

\`\`\`norn 1 run watcher
on schedule "0 * * * *"
  say "tick"
\`\`\`

## Overview

- first item
  - nested item
- [x] done task
- [ ] open task

> Quoted block with **bold** and
> second line.

---

[ref-1]: https://xmatrix.sh/docs
`;

test("splitPageMarkdownToBlocks -> reassemblePageMarkdownFromBlocks is lossless across canonical, outline, Norn, and page_links", () => {
  const blocks = splitPageMarkdownToBlocks(COMPLEX_PAGE);
  assert.ok(blocks.length >= 10);

  // Code block with internal `#` comment and blank lines stays atomic.
  const tsBlock = blocks.find((b) => b.nodeType === "code" && b.body.includes("export const answer"));
  assert.ok(tsBlock);
  assert.equal(tsBlock.nornKind, null);

  // Norn run / lib / facts classified cleanly.
  assert.deepEqual(
    blocks.filter((b) => b.nornKind !== null).map((b) => [b.nornKind, b.nornName]),
    [
      ["lib", "Shared"],
      ["facts", "Status"],
      ["run", "watcher"],
    ],
  );

  // Duplicate heading slugs match pageBlocks (`overview` and `overview-1`).
  assert.deepEqual(
    blocks.filter((b) => b.headingSlug !== null).map((b) => [b.depth, b.headingSlug]),
    [
      [1, "design-spec"],
      [2, "overview"],
      [2, "norn-programs"],
      [2, "overview-1"],
    ],
  );

  const reassembled = reassemblePageMarkdownFromBlocks(blocks);
  assert.equal(canonicalPageMarkdown(reassembled), canonicalPageMarkdown(COMPLEX_PAGE));
  assert.deepEqual(pageOutline(reassembled), pageOutline(COMPLEX_PAGE));
  assert.deepEqual(
    pageBlocks(reassembled).map(({ id, title, depth }) => ({ id, title, depth })),
    pageBlocks(COMPLEX_PAGE).map(({ id, title, depth }) => ({ id, title, depth })),
  );
  assert.deepEqual(pageReferencesIn(reassembled), pageReferencesIn(COMPLEX_PAGE));
  assert.equal(pageTitleLine(reassembled)?.title, pageTitleLine(COMPLEX_PAGE)?.title);

  // Idempotent on second round-trip.
  assert.equal(
    reassemblePageMarkdownFromBlocks(splitPageMarkdownToBlocks(reassembled)),
    reassembled,
  );
});

test("splitPageMarkdownToBlocks handles empty, whitespace-only, and CRLF markdown cleanly", () => {
  assert.deepEqual(splitPageMarkdownToBlocks(""), []);
  assert.deepEqual(splitPageMarkdownToBlocks("   \n\n\t  "), []);
  assert.equal(reassemblePageMarkdownFromBlocks([]), "");

  const crlf = "# Title\r\n\r\nLine 1\r\nLine 2\r\n";
  const blocks = splitPageMarkdownToBlocks(crlf);
  assert.equal(blocks.length, 2);
  assert.equal(reassemblePageMarkdownFromBlocks(blocks), "# Title\n\nLine 1\nLine 2\n");
});
