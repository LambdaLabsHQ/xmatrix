"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");

const {
  memoryTransclusionEditAuthority,
  memoryTransclusionRenderMode,
  memoryTransclusionUnplaceEffect,
} = require("@xmatrix/core-mbt");
const {
  extractMemorySectionSlice,
  formatMemorySectionForSave,
} = require("./memory-live-block-window.tsx");

test("Z3-proved memory transclusion render mode enforces Depth = 1 and no self-reference", () => {
  assert.equal(memoryTransclusionRenderMode({ depth: 0, isSameContainer: false, canReadHome: true }), "live_window");
  assert.equal(memoryTransclusionRenderMode({ depth: 1, isSameContainer: false, canReadHome: true }), "chip_only");
  assert.equal(memoryTransclusionRenderMode({ depth: 3, isSameContainer: false, canReadHome: true }), "chip_only");
  assert.equal(memoryTransclusionRenderMode({ depth: 0, isSameContainer: true, canReadHome: true }), "chip_only");
  assert.equal(memoryTransclusionRenderMode({ depth: 0, isSameContainer: false, canReadHome: false }), "unavailable");
});

test("Z3-proved memory transclusion edit authority follows home Memory page rules", () => {
  assert.equal(memoryTransclusionEditAuthority({ canEditHome: false, isAgent: false, agentSuggestOnly: false }), "read_only");
  assert.equal(memoryTransclusionEditAuthority({ canEditHome: true, isAgent: true, agentSuggestOnly: true }), "suggest_only");
  assert.equal(memoryTransclusionEditAuthority({ canEditHome: true, isAgent: false, agentSuggestOnly: true }), "direct_edit");
  assert.equal(memoryTransclusionEditAuthority({ canEditHome: true, isAgent: true, agentSuggestOnly: false }), "direct_edit");
});

test("Z3-proved memory transclusion unplace never deletes home container truth", () => {
  assert.equal(memoryTransclusionUnplaceEffect({ isHomeContainer: true, canWriteHost: true }), "deny");
  assert.equal(memoryTransclusionUnplaceEffect({ isHomeContainer: false, canWriteHost: false }), "deny");
  assert.equal(memoryTransclusionUnplaceEffect({ isHomeContainer: false, canWriteHost: true }), "remove_window_only");
});

test("extractMemorySectionSlice isolates target heading section and preserves heading on save", () => {
  const body = "# Architecture\n\n## Status\n\nPlanned for Friday.\n\n## Risks\n\nLatency spikes.\n";
  const statusSlice = extractMemorySectionSlice(body, "status");
  assert.equal(statusSlice.sectionId, "status");
  assert.equal(statusSlice.sectionTitle, "Status");
  assert.equal(statusSlice.headingLine, "## Status");
  assert.equal(statusSlice.markdown, "## Status\n\nPlanned for Friday.");

  assert.equal(
    formatMemorySectionForSave("## Status", "Shipped on Thursday."),
    "## Status\n\nShipped on Thursday.\n",
  );
  assert.equal(
    formatMemorySectionForSave("## Status", "## Status\n\nShipped on Thursday."),
    "## Status\n\nShipped on Thursday.\n",
  );

  const fallback = extractMemorySectionSlice(body, "nonexistent");
  assert.equal(fallback.sectionId, null);
  assert.equal(fallback.headingLine, null);
  assert.equal(fallback.markdown, body.trimEnd());
});
