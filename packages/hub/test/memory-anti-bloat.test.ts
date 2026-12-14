import assert from "node:assert/strict";
import { test } from "node:test";
import {
  memoryNornAutoRetireDecision,
  memoryPageWriteBudgetDecision,
} from "@xmatrix/core-mbt";
import { measurePageWriteBudget, PAGE_WRITE_BUDGET } from "@xmatrix/protocol";

test("memoryNornAutoRetireDecision auto-retires completed matching page programs after grace", () => {
  const graceMs = 24 * 60 * 60 * 1000;
  assert.equal(
    memoryNornAutoRetireDecision({
      isPageProgram: true,
      stateCompleted: true,
      hasStopOrError: false,
      sourceMatches: true,
      isGovernance: false,
      agentSuggestOnly: false,
      elapsedMs: graceMs,
      graceMs,
    }),
    "auto_retire",
  );
  assert.equal(
    memoryNornAutoRetireDecision({
      isPageProgram: true,
      stateCompleted: true,
      hasStopOrError: false,
      sourceMatches: true,
      isGovernance: true,
      agentSuggestOnly: false,
      elapsedMs: graceMs,
      graceMs,
    }),
    "defer_human",
  );
  assert.equal(
    memoryNornAutoRetireDecision({
      isPageProgram: true,
      stateCompleted: true,
      hasStopOrError: false,
      sourceMatches: true,
      isGovernance: false,
      agentSuggestOnly: false,
      elapsedMs: graceMs - 1,
      graceMs,
    }),
    "keep",
  );
  assert.equal(
    memoryNornAutoRetireDecision({
      isPageProgram: true,
      stateCompleted: false,
      hasStopOrError: false,
      sourceMatches: true,
      isGovernance: false,
      agentSuggestOnly: false,
      elapsedMs: graceMs,
      graceMs,
    }),
    "keep",
  );
});

test("memoryPageWriteBudgetDecision never blocks humans or shrink/flat edits", () => {
  assert.equal(
    memoryPageWriteBudgetDecision({
      principalIsAgent: false,
      pageNetGrew: true,
      pageAfterOverHard: true,
      pageGrowthSignificant: true,
      sectionHardGrowth: true,
      softWarn: true,
    }),
    "allow",
  );
  assert.equal(
    memoryPageWriteBudgetDecision({
      principalIsAgent: true,
      pageNetGrew: false,
      pageAfterOverHard: true,
      pageGrowthSignificant: false,
      sectionHardGrowth: false,
      softWarn: false,
    }),
    "allow",
  );
  assert.equal(
    memoryPageWriteBudgetDecision({
      principalIsAgent: true,
      pageNetGrew: true,
      pageAfterOverHard: true,
      pageGrowthSignificant: true,
      sectionHardGrowth: false,
      softWarn: true,
    }),
    "block_growth",
  );
  assert.equal(
    memoryPageWriteBudgetDecision({
      principalIsAgent: true,
      pageNetGrew: true,
      pageAfterOverHard: false,
      pageGrowthSignificant: false,
      sectionHardGrowth: true,
      softWarn: true,
    }),
    "block_growth",
  );
  assert.equal(
    memoryPageWriteBudgetDecision({
      principalIsAgent: true,
      pageNetGrew: true,
      pageAfterOverHard: false,
      pageGrowthSignificant: false,
      sectionHardGrowth: false,
      softWarn: true,
    }),
    "allow_with_warning",
  );
});

test("measurePageWriteBudget + decision block oversized agent section growth", () => {
  const pad = (n: number) => "x".repeat(n);
  const before = `## Status\n\n${pad(200)}\n`;
  const after = `## Status\n\n${pad(PAGE_WRITE_BUDGET.sectionHard + 100)}\n`;
  const measured = measurePageWriteBudget(before, after);
  assert.equal(measured.sectionHardGrowth, true);
  assert.equal(
    memoryPageWriteBudgetDecision({
      principalIsAgent: true,
      pageNetGrew: measured.pageNetGrew,
      pageAfterOverHard: measured.pageAfterOverHard,
      pageGrowthSignificant: measured.pageGrowthSignificant,
      sectionHardGrowth: measured.sectionHardGrowth,
      softWarn: measured.softWarn,
    }),
    "block_growth",
  );
});
