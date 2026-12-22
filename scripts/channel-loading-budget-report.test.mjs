import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import {
  assessLoadingReport,
  formatLoadingBudgetReport,
  loadingBudgetQueries,
  loadingBudgetReport,
} from "./channel-loading-budget-report.mjs";

function replay(sql, fixture) {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(fixture);
    db.function("if", (condition, yes, no) => (condition ? yes : no));
    db.aggregate("weighted", {
      start: () => [],
      step(rows, p, value, weight) {
        if (weight > 0) rows.push({ p, value, weight });
        return rows;
      },
      result(rows) {
        if (!rows.length) return 0;
        let rank = rows[0].p * rows.reduce((sum, row) => sum + row.weight, 0);
        return rows.sort((a, b) => a.value - b.value).find((row) => (rank -= row.weight) <= 0).value;
      },
    });
    const query = sql
      .replaceAll(/quantileExactWeighted\(([\d.]+)\)\(/gu, "weighted($1, ")
      .replace("NOW() - INTERVAL '1' HOUR", "0")
      .replace(" FORMAT JSON", "");
    return db.prepare(query).all();
  } finally {
    db.close();
  }
}

const initialReplay = (inserts) =>
  replay(
    loadingBudgetQueries(1).initialOpen,
    `CREATE TABLE xmatrix_relay_authority_observability (
      timestamp INTEGER DEFAULT 1, index1 TEXT DEFAULT 'channel_open_observability_v1',
      blob1 TEXT DEFAULT 'ok', blob3 TEXT DEFAULT 'initial', _sample_interval INTEGER DEFAULT 1,
      ${Array.from({ length: 16 }, (_, i) => `double${i + 1} REAL DEFAULT 0`).join(", ")}
    );
    INSERT INTO xmatrix_relay_authority_observability (blob1, blob3, double1) VALUES
      ('ok', 'older_region', 5000), ('server_error', 'initial', 6000);
    ${inserts}`,
  )[0];

const switchReplay = (inserts, opts = {}) =>
  replay(
    loadingBudgetQueries(1, opts).switches,
    `CREATE TABLE xmatrix_diagnostics (
      timestamp INTEGER DEFAULT 1, blob1 TEXT DEFAULT 'channel', blob3 TEXT DEFAULT 'channel_switch_timing',
      blob13 TEXT DEFAULT '', blob4 TEXT DEFAULT 'miss', blob5 TEXT DEFAULT '${opts.appVersion ?? ""}',
      _sample_interval INTEGER DEFAULT 1, double3 REAL, double4 REAL
    );
    ${inserts}`,
  );

const startupRow = (cache, samples, extra = {}) => ({
  cache,
  samples,
  with_list: samples,
  with_messages: samples,
  with_visible: samples,
  missing_visible: 0,
  ...extra,
});

test("initialOpen DAG SQL weights per-request critical path, models Memory overlap, and flags impossible nested timings", () => {
  const weighted = initialReplay(`
    INSERT INTO xmatrix_relay_authority_observability (double1,double2,double3,double5,_sample_interval)
    VALUES (20,10,10,10,92), (70,60,10,10,4), (70,10,60,60,4);`);
  assert.deepEqual(
    [weighted.samples, weighted.requests, weighted.path_p50, weighted.first_wave_p95, weighted.no_edits_p95, weighted.path_p95, weighted.residual_max, weighted.inconsistent],
    [3, 100, 20, 10, 10, 70, 0, 0],
  );

  const overlap = initialReplay(`
    INSERT INTO xmatrix_relay_authority_observability (double1,double2,double3,double4,double5,double6,double7)
    VALUES (230,50,175,110,80,90,145);`);
  assert.deepEqual([overlap.first_wave_p50, overlap.no_edits_p50, overlap.path_p50, overlap.residual_p95, overlap.inconsistent], [145, 160, 225, 5, 0]);

  const tail = initialReplay(`
    INSERT INTO xmatrix_relay_authority_observability (double1,double2,double3,double5)
    VALUES (3224,39,175,175);`);
  assert.equal(tail.outside_max, 3010);
  const tailReport = assessLoadingReport({ startup: [], operations: [], initialOpen: tail });
  assert.deepEqual(tailReport.failures, []);
  assert.match(tailReport.modelGaps.join(" "), /3010/u);

  const fullDag = initialReplay(`
    INSERT INTO xmatrix_relay_authority_observability (double1,double2,double3,double4,double5,double6,double7,double13,double14,double15)
    VALUES (137,21,98,0,46,61,73,18,0,101);`);
  assert.deepEqual([fullDag.path_p50, fullDag.residual_max, fullDag.outside_max, fullDag.inconsistent], [137, 0, 0, 0]);

  const bad = initialReplay(`
    INSERT INTO xmatrix_relay_authority_observability (double1,double2,double3,double4,double5,double6,double7,double10)
    VALUES (50,30,21,0,0,0,0,0), (50,30,20,0,10,0,45,0), (50,10,20,0,0,21,0,0), (50,10,20,10,0,0,0,11);`);
  assert.equal(bad.inconsistent, 4);
  assert.match(assessLoadingReport({ startup: [], operations: [], initialOpen: bad }).failures.join(" "), /4 sample.*exceeding/u);
});

test("switch SQL pairs ordered stages, bounds tail share, surfaces 1s stalls, and isolates in-progress waits", () => {
  const switches = switchReplay(`
    INSERT INTO xmatrix_diagnostics (blob4,double3,double4) VALUES
      ('hit',50,0), ('hit',75,24), ('hit',1200,-1), ('hit',40,41), ('hit',70,70), ('miss',25,-1);
    INSERT INTO xmatrix_diagnostics (blob4,blob5,double3,double4) VALUES ('hit','5.1.29-beta.420',9999,1);
  `, { appVersion: "5.1.29-beta.42" });
  const hit = switches.find((r) => r.cache === "hit");
  assert.deepEqual([hit.samples, hit.paired, hit.late_after_messages, hit.after_messages_p50, hit.after_messages_p95, hit.visible_p95], [5, 3, 1, 50, 51, 1200]);
  const r1 = assessLoadingReport({ switches, startup: [], operations: [] });
  assert.match(r1.modelGaps.join(" "), /hit has 3\/5/u);
  const f1 = formatLoadingBudgetReport(r1);
  assert.match(f1, /miss \| 1 \| 25\/25 \| -\/- \| 0 \| -\/- \| -/u);
  assert.match(f1, /\[1, 2\]\/5 \(over 5% even in best case\)/u);

  const boundary = formatLoadingBudgetReport(assessLoadingReport({
    switches: switchReplay(`INSERT INTO xmatrix_diagnostics (_sample_interval,double3,double4) VALUES (1,51,0), (10,30,0), (3,50,-1), (4,1200,-1), (2,-1,-1);`),
    startup: [],
    operations: [],
  }));
  assert.match(boundary, /\[1, 7\]\/20/u);
  assert.doesNotMatch(boundary, /over 5% even in best case/u);

  const stalls = assessLoadingReport({
    startup: [],
    operations: [],
    switches: switchReplay(`
      INSERT INTO xmatrix_diagnostics (blob4,_sample_interval,double3,double4) VALUES
        ('hit', 8, 1000, -1), ('preload', 1, 999, 0), ('miss', 1, 2400, 1000),
        ('miss', 50, 25, 0), ('miss', 5, 30, 0), ('miss', 1, 26, 0), ('miss', 1, 27, 0);`),
  });
  assert.equal(stalls.failures.length, 2);
  assert.match(stalls.failures[0], /hit.*1 stall.*1000 ms/u);
  assert.match(stalls.failures[1], /miss.*1 stall.*2400 ms/u);
  assert.match(stalls.insufficientSamples.join(" "), /channel_switch_timing\(hit\)/u);

  const waits = assessLoadingReport({
    startup: [],
    operations: [],
    switches: switchReplay(`
      INSERT INTO xmatrix_diagnostics (blob3,blob13,double3,double4) VALUES
        ('channel_switch_waiting','messages',1001,-1), ('channel_switch_waiting','context',1021,0),
        ('channel_switch_timing','',45,10), ('other','messages',20000,0);`),
  });
  assert.equal(waits.switches.length, 1);
  assert.equal(waits.switches[0].visible_p95, 45);
  assert.equal(waits.waits.length, 2);
  assert.match(waits.failures.join(" "), /context.*1021.*messages.*1001|messages.*1001.*context.*1021/u);
  assert.match(formatLoadingBudgetReport(waits), /may overlap/u);
});

test("assessLoadingReport enforces budgets, catches violations, flags insufficient samples, and renders missing denominators", () => {
  const within = assessLoadingReport({
    startup: [
      startupRow("cold", 20, { list_p95: 700, messages_p95: 1200, visible_p95: 1400 }),
      startupRow("warm", 24, { list_p50: 420, list_p95: 720, messages_p50: 520, messages_p95: 800, visible_p50: 560, visible_p95: 850, entry_to_list_p50: 25, entry_to_list_p95: 90, entry_to_visible_p50: 80, entry_to_visible_p95: 220, with_entry_to_list: 24, with_entry_to_visible: 24, missing_visible: 1 }),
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
  assert.deepEqual(within.failures, []);
  assert.deepEqual(within.insufficientSamples, []);
  assert.match(formatLoadingBudgetReport(within), /Within budget\./u);
  assert.match(formatLoadingBudgetReport({ ...within, modelGaps: ["unknown wait"] }), /INCONCLUSIVE/u);

  const over = assessLoadingReport({
    startup: [startupRow("warm", 10, { list_p50: 3_000, list_p95: 9_270, messages_p50: 4_000, messages_p95: 11_490, visible_p50: 4_500, visible_p95: 12_000, missing_visible: 4 })],
    switches: [{ cache: "hit", samples: 15, visible_p50: 30, visible_p95: 240, with_visible: 15 }],
    operations: [{ operation: "message.batch-tails", samples: 20, sessions: 20, avg_ms: 2_400, over_1s: 12, round_trips: 2.0 }],
    queryBytes: [{ operation: "message.batch-tails", samples: 20, queries: 20, avg_bytes: 2_400_000, p95_bytes: 3_215_584, max_bytes: 4_133_694 }],
  });
  assert.equal(over.failures.length, 9);
  for (const [i, re] of [
    [0, /warm startup list p95 is 9270 ms/],
    [1, /warm startup messages p95 is 11490 ms/],
    [2, /warm startup visible p95 is 12000 ms/],
    [3, /warm startup missing-visible share is 40\.0%/],
    [4, /channel switch \(hit\) visible p95 is 240 ms/],
    [5, /message\.batch-tails avg duration is 2400 ms/],
    [6, /message\.batch-tails >=1s share is 60\.0%/],
    [7, /message\.batch-tails avg wire bytes is 2344 KiB/],
    [8, /message\.batch-tails p95 wire bytes is 3140 KiB/],
  ]) assert.match(over.failures[i], re);

  const low = assessLoadingReport({
    startup: [{ cache: "warm", samples: 2, list_p95: 9_999, messages_p95: 9_999, visible_p95: 9_999, with_messages: 2, missing_visible: 2 }],
    switches: [{ cache: "hit", samples: 3, visible_p95: 999, with_visible: 3 }],
    operations: [{ operation: "message.batch-tails", samples: 2, sessions: 2, avg_ms: 5_820, over_1s: 2, round_trips: 2.0 }],
    queryBytes: [{ operation: "message.batch-tails", samples: 4, queries: 4, avg_bytes: 3_000_000, max_bytes: 4_000_000 }],
  });
  assert.deepEqual(low.failures, []);
  assert.match(formatLoadingBudgetReport({ hours: 4, ...low }), /INSUFFICIENT SAMPLES[\s\S]*warm startup has 2 sample[\s\S]*channel_switch_timing\(hit\) has 3 sample[\s\S]*INCONCLUSIVE/);

  const zeroVis = assessLoadingReport({
    startup: [startupRow("warm", 10, { list_p50: 400, list_p95: 700, messages_p50: 600, messages_p95: 850, visible_p50: Number.NaN, visible_p95: 0, with_visible: 0, with_entry_to_list: 0, with_entry_to_visible: 0, missing_visible: 10 })],
    operations: [],
  });
  assert.equal(zeroVis.failures.length, 1);
  assert.match(formatLoadingBudgetReport({ hours: 24, ...zeroVis }), /warm \| 10 \| 400\/700 \| 600\/850 \| -\/- \| -\/- \| -\/- \| 100\.0%/u);

  const listOnly = formatLoadingBudgetReport({
    hours: 24,
    ...assessLoadingReport({
      startup: [
        { cache: "cold", samples: 1, with_messages: 0, message_weight: 0, missing_visible: 0 },
        { cache: "warm", samples: 7, with_messages: 7, message_weight: 7, missing_visible: 0 },
      ],
      operations: [],
    }),
  });
  assert.match(listOnly, /^cold \| 1 .* \| -$/mu);
  assert.match(listOnly, /^warm \| 7 .* \| 0\.0%$/mu);

  const empty = formatLoadingBudgetReport(assessLoadingReport({ startup: [], operations: [] }));
  assert.match(empty, /channel_switch_timing\(hit\) has 0 sample/u);
  assert.doesNotMatch(empty, /Within budget/u);

  const partial = assessLoadingReport({
    startup: [{ cache: "warm", samples: 25, with_visible: 1, visible_p95: 12000 }],
    switches: [{ cache: "hit", samples: 30, with_visible: 30, visible_p50: null, visible_p95: 25 }],
    operations: [{ operation: "message.history", sessions: 50, samples: 2, avg_ms: 2000 }],
    queryBytes: [{ operation: "message.batch-tails", queries: 100, samples: 1, avg_bytes: 3000000 }],
  });
  assert.deepEqual(partial.failures, []);
  assert.match(partial.insufficientSamples.join("\n"), /warm startup visible.*1 sample[\s\S]*hit.*p50/u);

  const swTargets = assessLoadingReport({
    startup: [],
    operations: [],
    switches: [
      { cache: "hit", samples: 30, with_visible: 30, visible_p50: 31, visible_p95: 49 },
      { cache: "preload", samples: 30, with_visible: 30, visible_p50: 29, visible_p95: 51 },
      { cache: "miss", samples: 30, with_visible: 30, visible_p50: 3000, visible_p95: 5000 },
    ],
  });
  assert.equal(swTargets.failures.length, 4);
  assert.match(swTargets.failures[0], /hit.*p50.*31 ms.*30 ms/u);
  assert.match(swTargets.failures[1], /preload.*p95.*51 ms.*50 ms/u);
  assert.match(swTargets.failures[3], /miss.*p95.*5000 ms/u);
});

test("loadingBudgetQueries SQL guards, appVersion scoping, Analytics Engine fetch, and error surfacing", async () => {
  const { startup, switches } = loadingBudgetQueries(24);
  assert.doesNotMatch(startup + switches, /\bNULL\b/iu);
  assert.match(startup, /if\(double5 >= double7, double5 - double7, 0\.0\)/u);
  for (const col of ["double5", "double6", "double8"]) {
    assert.match(startup, new RegExp(`quantileExactWeighted\\(0\\.5\\)\\(${col}, if\\(${col} >= 0, _sample_interval, 0\\)\\)`, "u"));
    assert.match(startup, new RegExp(`quantileExactWeighted\\(0\\.95\\)\\(${col}, if\\(${col} >= 0, _sample_interval, 0\\)\\)`, "u"));
  }

  const scoped = loadingBudgetQueries(6, { appVersion: "5.1.29-beta.25" });
  assert.match(scoped.startup, /AND blob5 = '5\.1\.29-beta\.25'/u);
  assert.match(scoped.switches, /AND blob5 = '5\.1\.29-beta\.25'/u);
  assert.doesNotMatch(scoped.operations + scoped.queryBytes + scoped.initialOpen, /5\.1\.29-beta\.25/u);
  assert.throws(() => loadingBudgetQueries(6, { appVersion: "5.1.29'; DROP TABLE x; --" }), /Invalid --app-version/u);

  const scopedText = formatLoadingBudgetReport({
    hours: 6,
    appVersion: "5.1.29-beta.25",
    ...assessLoadingReport({ startup: [], switches: [{ cache: "hit", samples: 5, with_visible: 5, visible_p50: 20, visible_p95: 35 }], operations: [], queryBytes: [] }),
  });
  assert.match(scopedText, /client startup\/switch appVersion=5\.1\.29-beta\.25; server SQL spans all versions[\s\S]*Client startup_timing \[appVersion=5\.1\.29-beta\.25\][\s\S]*Server PostgreSQL sessions & wire bytes \[all versions in window\]/u);

  const queries = [];
  const report = await loadingBudgetReport({ account: "a".repeat(32), token: "t", hours: 24 }, async (url, init) => {
    const sql = String(init.body);
    queries.push({ url: String(url), sql });
    if (sql.includes("startup_timing")) {
      return Response.json({ data: [startupRow("warm", 12, { list_p50: 400, list_p95: 1_400, messages_p50: 500, messages_p95: 800, visible_p50: 550, visible_p95: 900, entry_to_list_p50: 32, entry_to_list_p95: 78, entry_to_visible_p50: 70, entry_to_visible_p95: 140, with_entry_to_list: 12, with_entry_to_visible: 12 })] });
    }
    if (sql.includes("channel_switch_timing")) {
      return Response.json({ data: [{ cache: "hit", samples: 10, visible_p50: 22, visible_p95: 38, messages_p50: 0, messages_p95: 0, with_visible: 10, with_messages: 10 }] });
    }
    if (sql.includes("channel_open_observability_v1")) {
      return Response.json({ data: [{ samples: 20, requests: 32, total_p50: 158, total_p95: 638, path_p50: 155, path_p95: 628, residual_max: 3010, outside_max: 3010, inconsistent: 0 }] });
    }
    if (sql.includes("blob1 = 'query'")) {
      const db = new DatabaseSync(":memory:");
      try {
        db.exec(`CREATE TABLE xmatrix_relay_authority_observability (
          timestamp INTEGER DEFAULT 1, blob1 TEXT DEFAULT 'query', blob11 TEXT DEFAULT 'message.batch-tails',
          blob3 TEXT, double5 INTEGER, double4 REAL, _sample_interval INTEGER
        );
        INSERT INTO xmatrix_relay_authority_observability (blob3, double5, double4, _sample_interval) VALUES
          ('phase.pool_checkout', 0, 10, 50), ('message.sql', 3000000, 1, 1),
          ('message.sql', 100000, 10, 2), ('message.sql', 100000, 10, 2),
          ('message.sql', 100000, 1, 5), ('message.sql', 100000, 1, 5);
        INSERT INTO xmatrix_relay_authority_observability (blob11, blob3, double5, double4, _sample_interval) VALUES ('message.history', 'history.sql', 1024, 1, 1);`);
        return Response.json({ data: db.prepare(sql.replace("NOW() - INTERVAL '24' HOUR", "0").replace(" FORMAT JSON", "")).all() });
      } finally {
        db.close();
      }
    }
    return Response.json({ data: [{ operation: "message.batch-tails", samples: 20, sessions: 20, avg_ms: 210, over_1s: 0, round_trips: 1.0 }] });
  });
  assert.equal(queries.length, 5);
  const [batch, history] = report.queryBytes;
  assert.deepEqual([history.avg_bytes, batch.samples, batch.queries, batch.avg_bytes, batch.p95_bytes, batch.max_bytes], [1024, 5, 51, 8_000_000 / 51, 100_000, 3_000_000]);
  assert.equal(report.failures.length, 1);
  assert.match(formatLoadingBudgetReport(report), /32\/78 \| 70\/140[\s\S]*20 samples \/ 32 estimated requests[\s\S]*Known dependencies \| 155\/628[\s\S]*OVER BUDGET:\n- warm startup list p95 is 1400 ms/u);

  await assert.rejects(
    () => loadingBudgetReport({ account: "a".repeat(32), token: "t", hours: 24 }, async () => new Response("type mismatch in if(double8 >= 0, double8, NULL)\n", { status: 422 })),
    /Analytics Engine answered 422: type mismatch/u,
  );
});
