import assert from "node:assert/strict";
import { test } from "node:test";

import {
  assessLoadingReport,
  formatLoadingBudgetReport,
  loadingBudgetQueries,
  loadingBudgetReport,
} from "./channel-loading-budget-report.mjs";

test("startup and DB measurements inside every budget pass with zero failures", () => {
  const result = assessLoadingReport({
    startup: [
      {
        cache: "warm",
        samples: 24,
        list_p50: 420,
        list_p95: 720,
        messages_p50: 520,
        messages_p95: 800,
        visible_p50: 560,
        visible_p95: 850,
        entry_to_list_p50: 25,
        entry_to_list_p95: 90,
        entry_to_visible_p50: 80,
        entry_to_visible_p95: 220,
        with_messages: 24,
        missing_visible: 1,
      },
    ],
    operations: [
      { operation: "message.batch-tails", sessions: 50, avg_ms: 190, over_1s: 1, round_trips: 1.0 },
      { operation: "message.history", sessions: 120, avg_ms: 110, over_1s: 2, round_trips: 1.0 },
      { operation: "channel-catalog.page", sessions: 40, avg_ms: 180, over_1s: 1, round_trips: 2.0 },
    ],
  });
  assert.deepEqual(result.failures, []);
});

test("catches warm startup stalls, unrecorded visible timeline, and slow batch-tails regressions", () => {
  const result = assessLoadingReport({
    startup: [
      {
        cache: "warm",
        samples: 10,
        list_p50: 3_000,
        list_p95: 9_270,
        messages_p50: 4_000,
        messages_p95: 11_490,
        visible_p50: 4_500,
        visible_p95: 12_000,
        with_messages: 10,
        missing_visible: 4,
      },
    ],
    operations: [
      { operation: "message.batch-tails", sessions: 20, avg_ms: 2_400, over_1s: 12, round_trips: 2.0 },
    ],
  });
  assert.equal(result.failures.length, 6);
  assert.match(result.failures[0], /warm startup list p95 is 9270 ms/);
  assert.match(result.failures[1], /warm startup messages p95 is 11490 ms/);
  assert.match(result.failures[2], /warm startup visible p95 is 12000 ms/);
  assert.match(result.failures[3], /warm startup missing-visible share is 40\.0%/);
  assert.match(result.failures[4], /message\.batch-tails avg duration is 2400 ms/);
  assert.match(result.failures[5], /message\.batch-tails >=1s share is 60\.0%/);
});

test("skips noisy buckets below minSamples", () => {
  const result = assessLoadingReport({
    startup: [
      { cache: "warm", samples: 2, list_p95: 9_999, messages_p95: 9_999, visible_p95: 9_999, with_messages: 2, missing_visible: 2 },
    ],
    operations: [
      { operation: "message.batch-tails", sessions: 2, avg_ms: 5_820, over_1s: 2, round_trips: 2.0 },
    ],
  });
  assert.deepEqual(result.failures, []);
});

test("loadingBudgetReport queries both Analytics Engine datasets and formats OVER BUDGET summary", async () => {
  const queries = [];
  const fetchImpl = async (url, init) => {
    queries.push({ url: String(url), sql: String(init.body) });
    if (String(init.body).includes("startup_timing")) {
      return Response.json({
        data: [
          {
            cache: "warm",
            samples: 12,
            list_p50: 400,
            list_p95: 1_400,
            messages_p50: 500,
            messages_p95: 800,
            visible_p50: 550,
            visible_p95: 900,
            with_messages: 12,
            missing_visible: 0,
          },
        ],
      });
    }
    return Response.json({
      data: [{ operation: "message.batch-tails", sessions: 20, avg_ms: 210, over_1s: 0, round_trips: 1.0 }],
    });
  };
  const report = await loadingBudgetReport({ account: "a".repeat(32), token: "t", hours: 24 }, fetchImpl);
  assert.equal(queries.length, 2);
  assert.equal(report.failures.length, 1);
  const text = formatLoadingBudgetReport(report);
  assert.match(text, /Channel loading performance baseline, last 24 h/);
  assert.match(text, /OVER BUDGET:\n- warm startup list p95 is 1400 ms/);
});

test("startup SQL filters missing -1 stages with zero weights instead of nullable if(..., NULL)", () => {
  const { startup } = loadingBudgetQueries(24);
  assert.doesNotMatch(startup, /\bNULL\b/iu, "Cloudflare Analytics Engine rejects nullable if(..., NULL) in quantileExactWeighted");
  assert.match(startup, /if\(double5 >= double7, double5 - double7, 0\.0\)/u, "Analytics Engine requires matching Double 0.0 branch in if()");
  for (const col of ["double5", "double6", "double8"]) {
    assert.match(
      startup,
      new RegExp(`quantileExactWeighted\\(0\\.5\\)\\(${col}, if\\(${col} >= 0, _sample_interval, 0\\)\\)`, "u"),
    );
    assert.match(
      startup,
      new RegExp(`quantileExactWeighted\\(0\\.95\\)\\(${col}, if\\(${col} >= 0, _sample_interval, 0\\)\\)`, "u"),
    );
  }
});

test("zero valid visible samples render as '-' without tripping p95 while still enforcing missing-visible share", () => {
  const report = assessLoadingReport({
    startup: [
      {
        cache: "warm",
        samples: 10,
        list_p50: 400,
        list_p95: 700,
        messages_p50: 600,
        messages_p95: 850,
        visible_p50: Number.NaN,
        visible_p95: 0,
        with_list: 10,
        with_messages: 10,
        with_visible: 0,
        missing_visible: 10,
      },
    ],
    operations: [],
  });
  assert.equal(report.failures.length, 1);
  assert.match(report.failures[0], /warm startup missing-visible share is 100\.0%/u);
  const text = formatLoadingBudgetReport({ hours: 24, ...report });
  assert.match(text, /warm \| 10 \| 400\/700 \| 600\/850 \| -\/- \| 100\.0%/u);
});

test("loadingBudgetReport surfaces Analytics Engine error details on non-2xx responses", async () => {
  const fetchImpl = async () => new Response("type mismatch in if(double8 >= 0, double8, NULL)\n", { status: 422 });
  await assert.rejects(
    () => loadingBudgetReport({ account: "a".repeat(32), token: "t", hours: 24 }, fetchImpl),
    /Analytics Engine answered 422: type mismatch in if\(double8 >= 0, double8, NULL\)/u,
  );
});
