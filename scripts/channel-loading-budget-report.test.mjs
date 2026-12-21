import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

import {
  assessLoadingReport,
  formatLoadingBudgetReport,
  loadingBudgetQueries,
  loadingBudgetReport,
} from "./channel-loading-budget-report.mjs";

// Run the generated expressions and predicates. Substitute only Analytics
// Engine's time/format syntax and curried weighted percentile aggregate.
function replay(sql, fixture) {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(fixture);
    db.function("if", (condition, yes, no) => condition ? yes : no);
    db.aggregate("weighted", {
      start: () => [],
      step(rows, p, value, weight) {
        if (weight > 0) rows.push({ p, value, weight });
        return rows;
      },
      result(rows) {
        if (!rows.length) return 0;
        let rank = rows[0].p * rows.reduce((sum, row) => sum + row.weight, 0);
        return rows.sort((a, b) => a.value - b.value).find(row => (rank -= row.weight) <= 0).value;
      },
    });
    const query = sql.replaceAll(/quantileExactWeighted\(([\d.]+)\)\(/gu, "weighted($1, ")
      .replace("NOW() - INTERVAL '1' HOUR", "0").replace(" FORMAT JSON", "");
    return db.prepare(query).all();
  } finally {
    db.close();
  }
}

function initialReplay(inserts) {
  const [row] = replay(loadingBudgetQueries(1).initialOpen, `
    CREATE TABLE xmatrix_relay_authority_observability (
      timestamp INTEGER DEFAULT 1, index1 TEXT DEFAULT 'channel_open_observability_v1',
      blob1 TEXT DEFAULT 'ok', blob3 TEXT DEFAULT 'initial', _sample_interval INTEGER DEFAULT 1,
      ${Array.from({ length: 16 }, (_, i) => `double${i + 1} REAL DEFAULT 0`).join(", ")}
    );
    INSERT INTO xmatrix_relay_authority_observability (blob1, blob3, double1) VALUES
      ('ok', 'older_region', 5000), ('server_error', 'initial', 6000);
    ${inserts}`);
  return row;
}

test("disjoint slow stages break percentile addition, so replay each request before weighting", () => {
  const row = initialReplay(`
    INSERT INTO xmatrix_relay_authority_observability (double1,double2,double3,double5,_sample_interval)
    VALUES (20,10,10,10,92), (70,60,10,10,4), (70,10,60,60,4);`);
  assert.equal(row.samples, 3);
  assert.equal(row.requests, 100);
  assert.equal(row.path_p50, 20);
  assert.equal(row.first_wave_p95, 10);
  assert.equal(row.no_edits_p95, 10);
  assert.equal(row.path_p95, 70);
  assert.equal(row.residual_max, 0);
  assert.equal(row.inconsistent, 0);
});

test("Memory overlaps history, only edits wait for both and the parent bundle is not added twice", () => {
  const row = initialReplay(`
    INSERT INTO xmatrix_relay_authority_observability (double1,double2,double3,double4,double5,double6,double7)
      VALUES (230,50,175,110,80,90,145);`);
  assert.equal(row.first_wave_p50, 145);
  assert.equal(row.no_edits_p50, 160);
  assert.equal(row.path_p50, 225);
  assert.equal(row.residual_p95, 5);
  assert.equal(row.inconsistent, 0);
  const tail = initialReplay(`
    INSERT INTO xmatrix_relay_authority_observability (double1,double2,double3,double5)
      VALUES (3224,39,175,175);`);
  assert.equal(tail.outside_max, 3010);
  const report = assessLoadingReport({ startup: [], operations: [], initialOpen: tail });
  assert.deepEqual(report.failures, []);
  assert.match(report.modelGaps.join(" "), /3010/u);

  const fullDag = initialReplay(`
    INSERT INTO xmatrix_relay_authority_observability (double1,double2,double3,double4,double5,double6,double7,double13,double14,double15)
      VALUES (137,21,98,0,46,61,73,18,0,101);`);
  assert.equal(fullDag.path_p50, 137);
  assert.equal(fullDag.residual_max, 0);
  assert.equal(fullDag.outside_max, 0);
  assert.equal(fullDag.inconsistent, 0);
});

test("impossible nested observations fail individually even in a quiet window", () => {
  const initialOpen = initialReplay(`
    INSERT INTO xmatrix_relay_authority_observability (double1,double2,double3,double4,double5,double6,double7,double10)
      VALUES (50,30,21,0,0,0,0,0), (50,30,20,0,10,0,45,0),
             (50,10,20,0,0,21,0,0), (50,10,20,10,0,0,0,11);`);
  assert.equal(initialOpen.inconsistent, 4);
  const report = assessLoadingReport({ startup: [], operations: [], initialOpen });
  assert.match(report.failures.join(" "), /4 sample.*exceeding/u);
});

test("count only ordered pairs for post-message time and retain all visible samples, including outliers", () => {
  const switches = replay(loadingBudgetQueries(1, { appVersion: "5.1.29-beta.42" }).switches, `
    CREATE TABLE xmatrix_diagnostics (
      timestamp INTEGER DEFAULT 1, blob1 TEXT DEFAULT 'channel', blob3 TEXT DEFAULT 'channel_switch_timing', blob13 TEXT DEFAULT '',
      blob4 TEXT, blob5 TEXT DEFAULT '5.1.29-beta.42', _sample_interval INTEGER DEFAULT 1, double3 REAL, double4 REAL
    );
    INSERT INTO xmatrix_diagnostics (blob4,double3,double4) VALUES
      ('hit',50,0), ('hit',75,24), ('hit',1200,-1), ('hit',40,41), ('hit',70,70), ('miss',25,-1);
    INSERT INTO xmatrix_diagnostics (blob4,blob5,double3,double4) VALUES ('hit','5.1.29-beta.420',9999,1);`);
  const hit = switches.find(row => row.cache === "hit");
  assert.equal(hit.samples, 5);
  assert.equal(hit.paired, 3);
  assert.equal(hit.late_after_messages, 1);
  assert.equal(hit.after_messages_p50, 50);
  assert.equal(hit.after_messages_p95, 51);
  assert.equal(hit.visible_p95, 1200);
  const report = assessLoadingReport({ switches, startup: [], operations: [] });
  assert.match(report.modelGaps.join(" "), /hit has 3\/5/u);
  assert.match(formatLoadingBudgetReport(report), /miss \| 1 \| 25\/25 \| -\/- \| 0 \| -\/- \| -/u);
  assert.match(formatLoadingBudgetReport(report), /\[1, 2\]\/5 \(over 5% even in best case\)/u);
});

test("one weighted observation in twenty is exactly the allowed tail, even with missing stages", () => {
  const switches = replay(loadingBudgetQueries(1).switches, `
    CREATE TABLE xmatrix_diagnostics (
      timestamp INTEGER DEFAULT 1, blob1 TEXT DEFAULT 'channel', blob3 TEXT DEFAULT 'channel_switch_timing', blob13 TEXT DEFAULT '',
      blob4 TEXT DEFAULT 'miss', _sample_interval INTEGER, double3 REAL, double4 REAL
    );
    INSERT INTO xmatrix_diagnostics (_sample_interval,double3,double4) VALUES
      (1,51,0), (10,30,0), (3,50,-1), (4,1200,-1), (2,-1,-1);`);
  const text = formatLoadingBudgetReport(assessLoadingReport({ switches, startup: [], operations: [] }));
  assert.match(text, /\[1, 7\]\/20/u);
  assert.doesNotMatch(text, /over 5% even in best case/u);
});

test("startup, switch, session, and query-byte measurements inside every budget pass with zero failures", () => {
  const result = assessLoadingReport({
    startup: [
      { cache: "cold", samples: 20, list_p95: 700, messages_p95: 1200, visible_p95: 1400, with_list: 20, with_messages: 20, with_visible: 20, missing_visible: 0 },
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
        with_list: 24,
        with_messages: 24,
        with_visible: 24,
        with_entry_to_list: 24,
        with_entry_to_visible: 24,
        missing_visible: 1,
      },
    ],
    switches: [
      { cache: "hit", samples: 30, paired: 30, visible_p50: 18, visible_p95: 42, messages_p50: 0, messages_p95: 0, with_visible: 30, with_messages: 30 },
      { cache: "preload", samples: 12, paired: 12, visible_p50: 30, visible_p95: 50, messages_p50: 10, messages_p95: 20, with_visible: 12, with_messages: 12 },
      { cache: "miss", samples: 6, paired: 6, visible_p50: 23, visible_p95: 45, with_visible: 6 },
    ],
    operations: [
      { operation: "page.open_bundle_edits_and_pages", samples: 50, sessions: 50, avg_ms: 125, over_1s: 1, round_trips: 3 },
      { operation: "message.batch-tails", samples: 50, sessions: 50, avg_ms: 190, over_1s: 1, round_trips: 1.0 },
      { operation: "message.history", samples: 120, sessions: 120, avg_ms: 110, over_1s: 2, round_trips: 1.0 },
      { operation: "channel-catalog.page", samples: 40, sessions: 40, avg_ms: 180, over_1s: 1, round_trips: 2.0 },
    ],
    queryBytes: [
      { operation: "message.batch-tails", samples: 50, queries: 50, avg_bytes: 420_000, p95_bytes: 760_000, max_bytes: 980_000 },
      { operation: "message.history", samples: 120, queries: 120, avg_bytes: 140_000, p95_bytes: 410_000, max_bytes: 720_000 },
    ],
  });
  assert.deepEqual(result.failures, []);
  assert.deepEqual(result.insufficientSamples, []);
  assert.match(formatLoadingBudgetReport(result), /Within budget\./u);
  assert.match(formatLoadingBudgetReport({ ...result, modelGaps: ["unknown wait"] }), /INCONCLUSIVE/u);
});

test("catches warm startup stalls, slow hit switches, unrecorded visible timeline, and oversized batch-tails payloads", () => {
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
        with_list: 10,
        with_visible: 10,
        with_messages: 10,
        missing_visible: 4,
      },
    ],
    switches: [
      { cache: "hit", samples: 15, visible_p50: 30, visible_p95: 240, with_visible: 15 },
    ],
    operations: [
      { operation: "message.batch-tails", samples: 20, sessions: 20, avg_ms: 2_400, over_1s: 12, round_trips: 2.0 },
    ],
    queryBytes: [
      { operation: "message.batch-tails", samples: 20, queries: 20, avg_bytes: 2_400_000, p95_bytes: 3_215_584, max_bytes: 4_133_694 },
    ],
  });
  assert.equal(result.failures.length, 9);
  assert.match(result.failures[0], /warm startup list p95 is 9270 ms/);
  assert.match(result.failures[1], /warm startup messages p95 is 11490 ms/);
  assert.match(result.failures[2], /warm startup visible p95 is 12000 ms/);
  assert.match(result.failures[3], /warm startup missing-visible share is 40\.0%/);
  assert.match(result.failures[4], /channel switch \(hit\) visible p95 is 240 ms/);
  assert.match(result.failures[5], /message\.batch-tails avg duration is 2400 ms/);
  assert.match(result.failures[6], /message\.batch-tails >=1s share is 60\.0%/);
  assert.match(result.failures[7], /message\.batch-tails avg wire bytes is 2344 KiB/);
  assert.match(result.failures[8], /message\.batch-tails p95 wire bytes is 3140 KiB/);
});

test("skips noisy buckets below minSamples while explicitly recording INSUFFICIENT SAMPLES notices", () => {
  const result = assessLoadingReport({
    startup: [
      { cache: "warm", samples: 2, list_p95: 9_999, messages_p95: 9_999, visible_p95: 9_999, with_messages: 2, missing_visible: 2 },
    ],
    switches: [
      { cache: "hit", samples: 3, visible_p95: 999, with_visible: 3 },
    ],
    operations: [
      { operation: "message.batch-tails", samples: 2, sessions: 2, avg_ms: 5_820, over_1s: 2, round_trips: 2.0 },
    ],
    queryBytes: [
      { operation: "message.batch-tails", samples: 4, queries: 4, avg_bytes: 3_000_000, max_bytes: 4_000_000 },
    ],
  });
  assert.deepEqual(result.failures, []);
  const text = formatLoadingBudgetReport({ hours: 4, ...result });
  assert.match(text, /INCONCLUSIVE/u);
  assert.match(text, /INSUFFICIENT SAMPLES/);
  assert.match(text, /warm startup has 2 sample\(s\)/);
  assert.match(text, /channel_switch_timing\(hit\) has 3 sample\(s\)/);
});

test("loadingBudgetReport queries Analytics Engine datasets for startup, switches, sessions, and query bytes", async () => {
  const queries = [];
  const fetchImpl = async (url, init) => {
    const sql = String(init.body);
    queries.push({ url: String(url), sql });
    if (sql.includes("startup_timing")) {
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
            entry_to_list_p50: 32,
            entry_to_list_p95: 78,
            entry_to_visible_p50: 70,
            entry_to_visible_p95: 140,
            with_list: 12,
            with_messages: 12,
            with_visible: 12,
            with_entry_to_list: 12,
            with_entry_to_visible: 12,
            missing_visible: 0,
          },
        ],
      });
    }
    if (sql.includes("channel_switch_timing")) {
      return Response.json({
        data: [{ cache: "hit", samples: 10, visible_p50: 22, visible_p95: 38, messages_p50: 0, messages_p95: 0, with_visible: 10, with_messages: 10 }],
      });
    }
    if (sql.includes("channel_open_observability_v1")) {
      return Response.json({ data: [{ samples: 20, requests: 32, total_p50: 158, total_p95: 638,
        path_p50: 155, path_p95: 628, residual_max: 3010, outside_max: 3010, inconsistent: 0 }] });
    }
    if (sql.includes("blob1 = 'query'")) {
      // Run the production grouping and predicates, adapting only the time
      // expression and output format to SQLite. A checkout shares the same
      // operation as its statement and would dominate the mean if included.
      const db = new DatabaseSync(":memory:");
      try {
        db.exec(`CREATE TABLE xmatrix_relay_authority_observability (
          timestamp INTEGER DEFAULT 1, blob1 TEXT DEFAULT 'query', blob11 TEXT DEFAULT 'message.batch-tails',
          blob3 TEXT, double5 INTEGER, double4 REAL, _sample_interval INTEGER
        );
        INSERT INTO xmatrix_relay_authority_observability (blob3, double5, double4, _sample_interval)
          VALUES ('phase.pool_checkout', 0, 10, 50), ('message.sql', 3000000, 1, 1),
            ('message.sql', 100000, 10, 2), ('message.sql', 100000, 10, 2),
            ('message.sql', 100000, 1, 5), ('message.sql', 100000, 1, 5);
        INSERT INTO xmatrix_relay_authority_observability (blob11, blob3, double5, double4, _sample_interval)
          VALUES ('message.history', 'history.sql', 1024, 1, 1);`);
        const query = sql.replace("NOW() - INTERVAL '24' HOUR", "0").replace(" FORMAT JSON", "");
        return Response.json({ data: db.prepare(query).all() });
      } finally {
        db.close();
      }
    }
    return Response.json({
      data: [{ operation: "message.batch-tails", samples: 20, sessions: 20, avg_ms: 210, over_1s: 0, round_trips: 1.0 }],
    });
  };
  const report = await loadingBudgetReport({ account: "a".repeat(32), token: "t", hours: 24 }, fetchImpl);
  assert.equal(queries.length, 5);
  const [batch, history] = report.queryBytes;
  assert.equal(history.avg_bytes, 1024);
  assert.equal(batch.samples, 5);
  assert.equal(batch.queries, 51);
  assert.equal(batch.avg_bytes, 8_000_000 / 51);
  assert.equal(batch.p95_bytes, 100_000);
  assert.equal(batch.max_bytes, 3_000_000);
  assert.equal(report.failures.length, 1);
  const text = formatLoadingBudgetReport(report);
  assert.match(text, /Channel loading performance baseline, last 24 h/);
  assert.match(text, /entry->list p50\/p95 ms/);
  assert.match(text, /32\/78 \| 70\/140/);
  assert.match(text, /switch cache \| samples \| visible p50\/p95 ms/);
  assert.match(text, /20 samples \/ 32 estimated requests/u);
  assert.match(text, /Known dependencies \| 155\/628/u);
  assert.match(text, /query op \| samples \/ estimated queries \| avg KiB \| p95 KiB \| peak KiB/);
  assert.match(text, /OVER BUDGET:\n- warm startup list p95 is 1400 ms/);
});

test("startup and switch SQL filter missing -1 stages with zero weights instead of nullable if(..., NULL)", () => {
  const { startup, switches } = loadingBudgetQueries(24);
  assert.doesNotMatch(startup, /\bNULL\b/iu, "Cloudflare Analytics Engine rejects nullable if(..., NULL) in quantileExactWeighted");
  assert.doesNotMatch(switches, /\bNULL\b/iu);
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
        with_entry_to_list: 0,
        with_entry_to_visible: 0,
        missing_visible: 10,
      },
    ],
    operations: [],
  });
  assert.equal(report.failures.length, 1);
  assert.match(report.failures[0], /warm startup missing-visible share is 100\.0%/u);
  const text = formatLoadingBudgetReport({ hours: 24, ...report });
  assert.match(text, /warm \| 10 \| 400\/700 \| 600\/850 \| -\/- \| -\/- \| -\/- \| 100\.0%/u);
});

test("a list-only start has no missing-visible denominator, even alongside successful starts", () => {
  const report = assessLoadingReport({
    startup: [
      { cache: "cold", samples: 1, with_messages: 0, message_weight: 0, missing_visible: 0 },
      { cache: "warm", samples: 7, with_messages: 7, message_weight: 7, missing_visible: 0 },
    ],
    operations: [],
  });
  const text = formatLoadingBudgetReport({ hours: 24, ...report });
  assert.match(text, /^cold \| 1 .* \| -$/mu);
  assert.match(text, /^warm \| 7 .* \| 0\.0%$/mu);
  assert.match(text, /INCONCLUSIVE/u);
});

test("loadingBudgetReport surfaces Analytics Engine error details on non-2xx responses", async () => {
  const fetchImpl = async () => new Response("type mismatch in if(double8 >= 0, double8, NULL)\n", { status: 422 });
  await assert.rejects(
    () => loadingBudgetReport({ account: "a".repeat(32), token: "t", hours: 24 }, fetchImpl),
    /Analytics Engine answered 422: type mismatch in if\(double8 >= 0, double8, NULL\)/u,
  );
});

test("no data and partially missing metrics never produce an all-clear", () => {
  const empty = assessLoadingReport({ startup: [], operations: [] });
  const text = formatLoadingBudgetReport(empty);
  assert.match(text, /channel_switch_timing\(hit\) has 0 sample/u);
  assert.match(text, /message\.history query-bytes.*0/u);
  assert.doesNotMatch(text, /Within budget/u);
  const report = assessLoadingReport({
    startup: [{ cache: "warm", samples: 25, with_visible: 1, visible_p95: 12000 }],
    switches: [{ cache: "hit", samples: 30, with_visible: 30, visible_p50: null, visible_p95: 25 }],
    operations: [{ operation: "message.history", sessions: 50, samples: 2, avg_ms: 2000 }],
    queryBytes: [{ operation: "message.batch-tails", queries: 100, samples: 1, avg_bytes: 3000000 }],
  });
  assert.deepEqual(report.failures, []);
  assert.match(report.insufficientSamples.join("\n"), /warm startup visible.*1 sample/u);
  assert.match(report.insufficientSamples.join("\n"), /hit.*p50/u);
});

test("enforces the full switch target independently for warm, in-flight, and uncached opens", () => {
  const report = assessLoadingReport({
    startup: [], operations: [],
    switches: [
      { cache: "hit", samples: 30, with_visible: 30, visible_p50: 31, visible_p95: 49 },
      { cache: "preload", samples: 30, with_visible: 30, visible_p50: 29, visible_p95: 51 },
      { cache: "miss", samples: 30, with_visible: 30, visible_p50: 3000, visible_p95: 5000 },
    ],
  });
  assert.equal(report.failures.length, 4);
  assert.match(report.failures[0], /hit.*p50.*31 ms.*30 ms/u);
  assert.match(report.failures[1], /preload.*p95.*51 ms.*50 ms/u);
  assert.match(report.failures[3], /miss.*p95.*5000 ms/u);
});

test("loadingBudgetQueries scopes startup and switch SQL to a specific appVersion when requested", () => {
  const scoped = loadingBudgetQueries(6, { appVersion: "5.1.29-beta.25" });
  assert.match(scoped.startup, /AND blob5 = '5\.1\.29-beta\.25'/u);
  assert.match(scoped.switches, /AND blob5 = '5\.1\.29-beta\.25'/u);
  assert.doesNotMatch(scoped.operations, /5\.1\.29-beta\.25/u);
  assert.doesNotMatch(scoped.queryBytes, /5\.1\.29-beta\.25/u);
  assert.doesNotMatch(scoped.initialOpen, /5\.1\.29-beta\.25/u);
  assert.throws(() => loadingBudgetQueries(6, { appVersion: "5.1.29'; DROP TABLE x; --" }), /Invalid --app-version/u);

  const formatted = formatLoadingBudgetReport({
    hours: 6,
    appVersion: "5.1.29-beta.25",
    ...assessLoadingReport({
      startup: [],
      switches: [{ cache: "hit", samples: 5, with_visible: 5, visible_p50: 20, visible_p95: 35 }],
      operations: [],
      queryBytes: [],
    }),
  });
  assert.match(formatted, /client startup\/switch appVersion=5\.1\.29-beta\.25; server SQL spans all versions/u);
  assert.match(formatted, /Client startup_timing \[appVersion=5\.1\.29-beta\.25\]/u);
  assert.match(formatted, /Client channel_switch_timing \[appVersion=5\.1\.29-beta\.25\]/u);
  assert.match(formatted, /Server PostgreSQL sessions & wire bytes \[all versions in window\]/u);
});

test("a single one-second switch survives the sample floor and a fast weighted p95", () => {
  const switches = replay(loadingBudgetQueries(1).switches, `
    CREATE TABLE xmatrix_diagnostics (
      timestamp INTEGER DEFAULT 1, blob1 TEXT DEFAULT 'channel', blob3 TEXT DEFAULT 'channel_switch_timing', blob13 TEXT DEFAULT '',
      blob4 TEXT, _sample_interval INTEGER, double3 REAL, double4 REAL
    );
    INSERT INTO xmatrix_diagnostics (blob4,_sample_interval,double3,double4) VALUES
      ('hit', 8, 1000, -1), ('preload', 1, 999, 0), ('miss', 1, 2400, 1000),
      ('miss', 50, 25, 0), ('miss', 5, 30, 0), ('miss', 1, 26, 0), ('miss', 1, 27, 0);`);
  const report = assessLoadingReport({ startup: [], switches, operations: [] });
  assert.equal(report.failures.length, 2);
  assert.match(report.failures[0], /hit.*1 stall.*1000 ms/u);
  assert.match(report.failures[1], /miss.*1 stall.*2400 ms/u);
  assert.match(report.insufficientSamples.join(" "), /channel_switch_timing\(hit\)/u);
});

test("one in-progress wait triggers independently and cannot alter completed switch percentiles", () => {
  const switches = replay(loadingBudgetQueries(1).switches, `
    CREATE TABLE xmatrix_diagnostics (
      timestamp INTEGER DEFAULT 1, blob1 TEXT DEFAULT 'channel', blob3 TEXT, blob4 TEXT DEFAULT 'miss',
      blob13 TEXT DEFAULT '', _sample_interval INTEGER DEFAULT 1, double3 REAL, double4 REAL
    );
    INSERT INTO xmatrix_diagnostics (blob3,blob13,double3,double4) VALUES
      ('channel_switch_waiting','messages',1001,-1), ('channel_switch_waiting','context',1021,0),
      ('channel_switch_timing','',45,10), ('other','messages',20000,0);`);
  const report = assessLoadingReport({ startup: [], switches, operations: [] });
  assert.equal(report.switches.length, 1);
  assert.equal(report.switches[0].samples, 1);
  assert.equal(report.switches[0].visible_p95, 45);
  assert.equal(report.waits.length, 2);
  assert.match(report.failures.join(" "), /context.*1021/u);
  assert.match(report.failures.join(" "), /messages.*1001/u);
  assert.match(formatLoadingBudgetReport(report), /may overlap/u);
});
