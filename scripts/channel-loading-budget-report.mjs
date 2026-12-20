#!/usr/bin/env node
// Production channel loading, in-app switch, and SQL wire-byte baseline check,
// reading Cloudflare Analytics Engine (`xmatrix_diagnostics` startup_timing /
// channel_switch_timing and `xmatrix_relay_authority_observability` DB session
// + query byte telemetry and successful HTTP initial opens).
//
//   CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... \
//     node scripts/channel-loading-budget-report.mjs [--hours 24]
//
// Exits 1 when any budget in LOADING_PERFORMANCE_BUDGETS is exceeded so the
// scheduled workflow alerts via `GitHub.ciFailed` at zero Agent cost when green.
import process from "node:process";
import { pathToFileURL } from "node:url";

export const STARTUP_DATASET = "xmatrix_diagnostics";
export const AUTHORITY_DATASET = "xmatrix_relay_authority_observability";

/** Hard production budgets for startup, in-app switching, and hot DB operations. */
export const LOADING_PERFORMANCE_BUDGETS = {
  /** Minimum samples before enforcing a percentile/rate budget (avoids noise on quiet days). */
  minSamples: 5,
  /** Warm startup (cached catalog/tail) p95 latency budgets in ms (navigation-relative & JS-entry-relative). */
  warmListP95Ms: 950,
  warmMessagesP95Ms: 950,
  warmVisibleP95Ms: 1_000,
  /** Millisecond-level local-first warm paint budgets measured from JS entry (`entry -> stage`). */
  warmEntryToListP95Ms: 150,
  warmEntryToVisibleP95Ms: 400,
  /** Cold startup p95 latency budgets in ms. */
  coldListP95Ms: 4_000,
  coldMessagesP95Ms: 5_000,
  coldVisibleP95Ms: 6_000,
  /** Maximum fraction of startups that reached `messages` without recording `visible`. */
  maxMissingVisibleShare: 0.15,
  /** Apply the same user-visible target to each cache outcome, including network time. */
  switchVisibleP50Ms: 30,
  switchVisibleP95Ms: 50,
  switchStallMs: 1_000,
  /** Hot channel-loading PostgreSQL operations: max avg ms & max share of sessions >= 1 s. */
  operations: {
    "message.batch-tails": { maxAvgMs: 500, maxOver1sShare: 0.10 },
    "message.history": { maxAvgMs: 250, maxOver1sShare: 0.08 },
    "channel-catalog.page": { maxAvgMs: 300, maxOver1sShare: 0.10 },
    "page.open_bundle_edits_and_pages": { maxAvgMs: 250, maxOver1sShare: 0.08 },
  },
  /** SQL query wire-byte budgets (`double5` in `blob1 = 'query'`) to catch multi-MB payload leaks. */
  queryBytes: {
    "message.batch-tails": { maxAvgBytes: 1_048_576, maxP95Bytes: 1_835_008 },
    "message.history": { maxAvgBytes: 524_288, maxP95Bytes: 2_097_152 },
  },
};

const BYTE_GROUP_LIMIT = 10_000;

const APP_VERSION_PATTERN = /^\d{1,6}(?:\.\d{1,6}){0,3}(?:-[0-9a-z._-]{1,32})?$/iu;

// Compute each path on one successful initial HTTP open before weighting
// percentiles. History and Memory overlap. Edits wait for both, launches
// and private results wait for history. Parent bundle time includes them.
function initialOpenQuery(since) {
  const later = (a, b) => `if(${a} >= ${b}, ${a}, ${b})`;
  const firstWave = later("double2", "double7");
  const afterHistory = `(double2 + ${later("double4", "double6")})`;
  const coreWaves = later(later(`(${firstWave} + double5)`, afterHistory), "double15");
  const coreNoEdits = later(later(firstWave, afterHistory), "double15");
  const path = `(double13 + ${coreWaves} + double14)`;
  const metrics = {
    total: "double1",
    path,
    no_edits: `(double13 + ${coreNoEdits} + double14)`,
    first_wave: firstWave,
    residual: `(double1 - ${path})`,
  };
  const percentiles = Object.entries(metrics).flatMap(([name, expression]) =>
    [50, 95].map(p => `quantileExactWeighted(${p / 100})(${expression}, _sample_interval) AS ${name}_p${p}`));
  // Test individual observations, even for a branch that did not win the max.
  // Allow 1 us for floating-point subtraction of wall-clock timestamps.
  const enclosedBody = later("(double2 + double3)", "double15");
  const contradictions = [
    `${path} > double1 + 0.001`,
    `double13 + ${enclosedBody} + double14 > double1 + 0.001`,
    ...["double4", "double5", "double6"].map(phase => `${phase} > double3 + 0.001`),
    "double10 + double11 + double12 > double4 + 0.001",
  ];
  return `SELECT count() AS samples, sum(_sample_interval) AS requests,
      ${percentiles.join(",\n      ")},
      max(double1 - double13 - ${enclosedBody} - double14) AS outside_max,
      max(${metrics.residual}) AS residual_max,
      sum(if(${contradictions.join(" OR ")}, 1, 0)) AS inconsistent
    FROM ${AUTHORITY_DATASET}
    WHERE index1 = 'channel_open_observability_v1' AND blob1 = 'ok' AND blob3 = 'initial'
      AND ${since} FORMAT JSON`;
}

export function loadingBudgetQueries(hours, options = {}) {
  const since = `timestamp > NOW() - INTERVAL '${hours}' HOUR`;
  const paired = "double4 >= 0 AND double4 <= double3";
  const limit = LOADING_PERFORMANCE_BUDGETS.switchVisibleP95Ms;
  const late = `double4 >= 0 AND double3 - double4 > ${limit}`;
  const uncertain = `(double4 < 0 OR double4 > double3) AND (double3 < 0 OR double3 > ${limit})`;
  const rawVersion = typeof options.appVersion === "string" ? options.appVersion.trim().toLowerCase() : "";
  if (rawVersion && !APP_VERSION_PATTERN.test(rawVersion)) {
    throw new Error(`Invalid --app-version: ${options.appVersion}`);
  }
  const versionClause = rawVersion ? ` AND blob5 = '${rawVersion}'` : "";
  const opList = Object.keys(LOADING_PERFORMANCE_BUDGETS.operations)
    .map((op) => `'${op}'`)
    .join(",");
  const byteOpList = Object.keys(LOADING_PERFORMANCE_BUDGETS.queryBytes)
    .map((op) => `'${op}'`)
    .join(",");
  return {
    initialOpen: initialOpenQuery(since),
    startup: `SELECT blob4 AS cache,
      count() AS samples,
      quantileExactWeighted(0.5)(double5, if(double5 >= 0, _sample_interval, 0)) AS list_p50,
      quantileExactWeighted(0.95)(double5, if(double5 >= 0, _sample_interval, 0)) AS list_p95,
      quantileExactWeighted(0.5)(double6, if(double6 >= 0, _sample_interval, 0)) AS messages_p50,
      quantileExactWeighted(0.95)(double6, if(double6 >= 0, _sample_interval, 0)) AS messages_p95,
      quantileExactWeighted(0.5)(double8, if(double8 >= 0, _sample_interval, 0)) AS visible_p50,
      quantileExactWeighted(0.95)(double8, if(double8 >= 0, _sample_interval, 0)) AS visible_p95,
      quantileExactWeighted(0.5)(if(double5 >= double7, double5 - double7, 0.0), if(double5 >= 0 AND double7 >= 0, _sample_interval, 0)) AS entry_to_list_p50,
      quantileExactWeighted(0.95)(if(double5 >= double7, double5 - double7, 0.0), if(double5 >= 0 AND double7 >= 0, _sample_interval, 0)) AS entry_to_list_p95,
      quantileExactWeighted(0.5)(if(double8 >= double7, double8 - double7, 0.0), if(double8 >= 0 AND double7 >= 0, _sample_interval, 0)) AS entry_to_visible_p50,
      quantileExactWeighted(0.95)(if(double8 >= double7, double8 - double7, 0.0), if(double8 >= 0 AND double7 >= 0, _sample_interval, 0)) AS entry_to_visible_p95,
      sum(if(double5 >= 0, 1, 0)) AS with_list,
      sum(if(double6 >= 0, 1, 0)) AS with_messages,
      sum(if(double8 >= 0, 1, 0)) AS with_visible,
      sum(if(double5 >= 0 AND double7 >= 0, 1, 0)) AS with_entry_to_list,
      sum(if(double8 >= 0 AND double7 >= 0, 1, 0)) AS with_entry_to_visible,
      sum(if(double6 >= 0, _sample_interval, 0)) AS message_weight,
      sum(if(double6 >= 0 AND double8 < 0, _sample_interval, 0)) AS missing_visible
      FROM ${STARTUP_DATASET}
      WHERE blob1 = 'startup' AND blob3 = 'startup_timing' AND ${since}${versionClause}
      GROUP BY cache FORMAT JSON`,
    switches: `SELECT blob4 AS cache, blob3 AS event, blob13 AS stage,
      count() AS samples,
      quantileExactWeighted(0.5)(double3, if(double3 >= 0, _sample_interval, 0)) AS visible_p50,
      quantileExactWeighted(0.95)(double3, if(double3 >= 0, _sample_interval, 0)) AS visible_p95,
      quantileExactWeighted(0.5)(double4, if(double4 >= 0, _sample_interval, 0)) AS messages_p50,
      quantileExactWeighted(0.95)(double4, if(double4 >= 0, _sample_interval, 0)) AS messages_p95,
      quantileExactWeighted(0.5)(double3 - double4, if(${paired}, _sample_interval, 0)) AS after_messages_p50,
      quantileExactWeighted(0.95)(double3 - double4, if(${paired}, _sample_interval, 0)) AS after_messages_p95,
      sum(if(double3 >= ${LOADING_PERFORMANCE_BUDGETS.switchStallMs}, 1, 0)) AS stalls,
      max(double3) AS worst_ms,
      sum(if(${paired}, 1, 0)) AS paired,
      sum(if(${late}, 1, 0)) AS late_after_messages,
      sum(_sample_interval) AS switch_weight,
      sum(if(${late}, _sample_interval, 0)) AS late_weight,
      sum(if(${uncertain}, _sample_interval, 0)) AS uncertain_weight,
      sum(if(double3 >= 0, 1, 0)) AS with_visible,
      sum(if(double4 >= 0, 1, 0)) AS with_messages
      FROM ${STARTUP_DATASET}
      WHERE blob1 = 'channel' AND blob3 IN ('channel_switch_timing', 'channel_switch_waiting') AND ${since}${versionClause}
      GROUP BY cache, event, stage FORMAT JSON`,
    operations: `SELECT blob11 AS operation,
      count() AS samples,
      sum(double4 * _sample_interval) AS sessions,
      sum(double1 * double4 * _sample_interval) / sum(double4 * _sample_interval) AS avg_ms,
      sum(if(double1 >= 1000, double4 * _sample_interval, 0.0)) AS over_1s,
      sum(double13 * double4 * _sample_interval) / sum(double4 * _sample_interval) AS round_trips
      FROM ${AUTHORITY_DATASET}
      WHERE blob1 = 'session' AND blob11 IN (${opList}) AND ${since}
      GROUP BY operation ORDER BY avg_ms DESC FORMAT JSON`,
    queryBytes: `SELECT blob11 AS operation, double5 AS bytes,
      count() AS samples, sum(double4 * _sample_interval) AS weight
      FROM ${AUTHORITY_DATASET}
      WHERE blob1 = 'query' AND blob3 IN ('history.sql','message.sql')
        AND blob11 IN (${byteOpList}) AND ${since}
      GROUP BY operation, bytes LIMIT ${BYTE_GROUP_LIMIT} FORMAT JSON`,
  };
}

function finiteNumber(value) {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function stageMetric(row, metricKey, countKey) {
  if (row[countKey] !== undefined) {
    const count = finiteNumber(row[countKey]) ?? 0;
    if (count <= 0) return null;
  }
  const value = finiteNumber(row[metricKey]);
  return value !== null && value >= 0 ? value : null;
}

// The Hub samples normal queries and retains every slow one. Analytics Engine
// applies another weight, and rejects Float64 weights in quantileExactWeighted.
// Keep one aggregate per observed byte length and find the weighted rank here.
function summarizeQueryBytes(rows) {
  if (rows.length >= BYTE_GROUP_LIMIT) throw new Error("SQL byte distribution may be truncated. Use a shorter --hours window.");
  const groups = new Map();
  for (const row of rows) {
    const bytes = finiteNumber(row.bytes);
    const samples = finiteNumber(row.samples);
    const weight = finiteNumber(row.weight);
    if (bytes === null || bytes < 0 || !(samples > 0 && weight >= samples)) {
      throw new Error("Invalid SQL byte distribution");
    }
    if (!groups.has(row.operation)) groups.set(row.operation, []);
    groups.get(row.operation).push({ bytes, samples, weight });
  }
  return Array.from(groups, ([operation, sizes]) => {
    sizes.sort((a, b) => a.bytes - b.bytes);
    const samples = sizes.reduce((sum, row) => sum + row.samples, 0);
    const queries = sizes.reduce((sum, row) => sum + row.weight, 0);
    const total = sizes.reduce((sum, row) => sum + row.bytes * row.weight, 0);
    const rank = Math.ceil(queries * 0.95);
    let cumulative = 0;
    const p95 = sizes.find(row => {
      cumulative += row.weight;
      return cumulative >= rank;
    });
    return {
      operation, samples, queries, avg_bytes: total / queries,
      p95_bytes: p95.bytes, max_bytes: sizes.at(-1).bytes,
    };
  }).sort((a, b) => b.max_bytes - a.max_bytes);
}

/** Evaluates startup, switch, session-latency, and SQL byte measurements against `LOADING_PERFORMANCE_BUDGETS`. */
export function assessLoadingReport(
  { startup, switches: observations = [], operations, queryBytes = [], initialOpen },
  budgets = LOADING_PERFORMANCE_BUDGETS,
) {
  // A pending visit can later paint. Keep its lower bound out of all
  // completed-frame statistics, including the sample floor.
  const switches = observations.filter(row => row.event !== "channel_switch_waiting");
  const waits = observations.filter(row => row.event === "channel_switch_waiting")
    .map(row => ({ cache: row.cache, stage: row.stage, samples: row.samples, elapsed: row.worst_ms }));
  const failures = waits.map(row =>
    `channel switch (${row.cache}) waiting at ${row.stage}, ${row.samples} checkpoint(s), longest wait at least ${row.elapsed} ms`);
  const insufficientSamples = [];
  const modelGaps = [];
  function enough(label, count) {
    const n = finiteNumber(count) ?? 0;
    if (n >= budgets.minSamples) return true;
    insufficientSamples.push(`${label} has ${n} sample(s) (< minSamples ${budgets.minSamples})`);
    return false;
  }
  function checkLatency(row, label, metric, limits) {
    const countKey = `with_${metric}`;
    const n = finiteNumber(row[countKey]) ?? 0;
    if (!enough(label, n)) return;
    for (const [percentile, limit] of Object.entries(limits)) {
      const ms = stageMetric(row, `${metric}_${percentile}`, countKey);
      if (ms === null) insufficientSamples.push(`${label} ${percentile} unavailable`);
      else if (ms > limit) failures.push(`${label} ${percentile} is ${ms.toFixed(0)} ms (budget ${limit} ms, n=${n})`);
    }
  }

  for (const cache of ["warm", "cold"]) {
    const row = startup.find(entry => entry.cache === cache);
    const label = `${cache} startup`;
    if (!enough(label, row?.samples)) continue;
    for (const [metric, limit] of [
      ["list", budgets[`${cache}ListP95Ms`]],
      ["messages", budgets[`${cache}MessagesP95Ms`]],
      ["visible", budgets[`${cache}VisibleP95Ms`]],
      ["entry_to_list", budgets[`${cache}EntryToListP95Ms`]],
      ["entry_to_visible", budgets[`${cache}EntryToVisibleP95Ms`]],
    ]) {
      if (limit !== undefined) checkLatency(row, `${label} ${metric.replace("_to_", "->")}`, metric, { p95: limit });
    }
    const withMessages = finiteNumber(row.message_weight ?? row.with_messages) ?? 0;
    const missingVisible = finiteNumber(row.missing_visible) ?? 0;
    if (Number(row.with_messages) >= budgets.minSamples && withMessages > 0) {
      const share = missingVisible / withMessages;
      if (share > budgets.maxMissingVisibleShare) {
        failures.push(
          `${cache} startup missing-visible share is ${(share * 100).toFixed(1)}% (${missingVisible}/${withMessages}, budget ${(budgets.maxMissingVisibleShare * 100).toFixed(0)}%)`,
        );
      }
    }
  }

  for (const cache of ["hit", "preload", "miss"]) {
    const row = switches.find(entry => entry.cache === cache);
    if (row && Number(row.paired) !== Number(row.samples)) {
      modelGaps.push(`${cache} has ${row.paired ?? 0}/${row.samples} valid messages-to-visible pairs`);
    }
    // Individual observed stalls have no percentile or weighting requirement.
    // Keep reporting insufficient coverage independently of the spike alert.
    if (Number(row?.stalls) > 0) {
      failures.push(`channel switch (${cache}) ${row.stalls} stall(s) >= ${budgets.switchStallMs} ms, worst ${row.worst_ms} ms`);
    }
    if (!enough(`channel_switch_timing(${cache})`, row?.samples)) continue;
    const label = `channel switch (${cache}) visible`;
    checkLatency(row, label, "visible", { p50: budgets.switchVisibleP50Ms, p95: budgets.switchVisibleP95Ms });
  }

  if (initialOpen) {
    enough("Hub initial /open", initialOpen.samples);
    const inconsistent = finiteNumber(initialOpen.inconsistent);
    if (inconsistent > 0) {
      failures.push(`Hub initial /open has ${inconsistent} sample(s) with phases exceeding their enclosing duration`);
    }
    if (Number(initialOpen.samples) > 0) {
      if (inconsistent === null || finiteNumber(initialOpen.residual_max) === null) {
        modelGaps.push("Hub initial /open phase coverage unavailable");
      } else if (Number(initialOpen.residual_max) > 0.001) {
        modelGaps.push(`Hub initial /open has up to ${Number(initialOpen.residual_max).toFixed(3)} ms outside the modeled path`);
      }
    }
  }

  for (const [op, rule] of Object.entries(budgets.operations)) {
    const row = operations.find(entry => entry.operation === op);
    if (!enough(`${op} session`, row?.samples)) continue;
    const sessions = finiteNumber(row.sessions) ?? 0;
    const avgMs = finiteNumber(row.avg_ms);
    const over1s = finiteNumber(row.over_1s);
    const over1sShare = sessions > 0 && over1s !== null ? over1s / sessions : null;
    if (avgMs === null || over1sShare === null) insufficientSamples.push(`${op} session metrics unavailable`);
    if (avgMs !== null && avgMs > rule.maxAvgMs) {
      failures.push(`${op} avg duration is ${avgMs.toFixed(0)} ms (budget ${rule.maxAvgMs} ms, n=${row.samples})`);
    }
    if (over1sShare !== null && over1sShare > rule.maxOver1sShare) {
      failures.push(
        `${op} >=1s share is ${(over1sShare * 100).toFixed(1)}% (${over1s.toFixed(0)}/${sessions.toFixed(0)}, budget ${(rule.maxOver1sShare * 100).toFixed(0)}%)`,
      );
    }
  }

  for (const [op, rule] of Object.entries(budgets.queryBytes)) {
    const row = queryBytes.find(entry => entry.operation === op);
    if (!enough(`${op} query-bytes`, row?.samples)) continue;
    const avgBytes = finiteNumber(row.avg_bytes);
    const p95Bytes = finiteNumber(row.p95_bytes);
    if (avgBytes === null || p95Bytes === null) insufficientSamples.push(`${op} query-byte metrics unavailable`);
    if (rule.maxAvgBytes !== undefined && avgBytes !== null && avgBytes > rule.maxAvgBytes) {
      failures.push(
        `${op} avg wire bytes is ${(avgBytes / 1024).toFixed(0)} KiB (budget ${(rule.maxAvgBytes / 1024).toFixed(0)} KiB, n=${row.samples})`,
      );
    }
    if (rule.maxP95Bytes !== undefined && p95Bytes !== null && p95Bytes > rule.maxP95Bytes) {
      failures.push(
        `${op} p95 wire bytes is ${(p95Bytes / 1024).toFixed(0)} KiB (budget ${(rule.maxP95Bytes / 1024).toFixed(0)} KiB, n=${row.samples})`,
      );
    }
  }

  return { startup, switches, waits, operations, queryBytes, initialOpen, modelGaps, failures, insufficientSamples };
}

export async function analyticsSql(account, token, sql, fetchImpl) {
  const response = await fetchImpl(
    `https://api.cloudflare.com/client/v4/accounts/${account}/analytics_engine/sql`,
    { method: "POST", headers: { authorization: `Bearer ${token}` }, body: sql },
  );
  if (!response.ok) {
    const detail = (await response.text()).trim().replace(/\s+/gu, " ").slice(0, 300);
    throw new Error(
      detail
        ? `Analytics Engine answered ${response.status}: ${detail}`
        : `Analytics Engine answered ${response.status}`,
    );
  }
  const { data } = await response.json();
  if (!Array.isArray(data)) throw new Error("Analytics Engine returned no dataset");
  return data;
}

export async function loadingBudgetReport({ account, token, hours = 24, appVersion }, fetchImpl = fetch) {
  const normalizedVersion = typeof appVersion === "string" && appVersion.trim() ? appVersion.trim().toLowerCase() : undefined;
  const queries = loadingBudgetQueries(hours, { appVersion: normalizedVersion });
  const [startup, switches, operations, queryBytes, initialRows] = await Promise.all([
    analyticsSql(account, token, queries.startup, fetchImpl),
    analyticsSql(account, token, queries.switches, fetchImpl),
    analyticsSql(account, token, queries.operations, fetchImpl),
    analyticsSql(account, token, queries.queryBytes, fetchImpl),
    analyticsSql(account, token, queries.initialOpen, fetchImpl),
  ]);
  return {
    hours,
    ...(normalizedVersion ? { appVersion: normalizedVersion } : {}),
    ...assessLoadingReport({
      startup, switches, operations, queryBytes: summarizeQueryBytes(queryBytes),
      initialOpen: initialRows[0] ?? { samples: 0 },
    }),
  };
}

// Even an unpaired switch fits when its entire duration fits. Otherwise
// let it fall on either side of the target. Keep the fraction exact.
function postMessageTail(row) {
  const total = finiteNumber(row.switch_weight);
  const late = finiteNumber(row.late_weight);
  const unknown = finiteNumber(row.uncertain_weight);
  if (total === null || late === null || unknown === null ||
      total <= 0 || late < 0 || unknown < 0 || late + unknown > total) return "-";
  const range = unknown ? `[${late}, ${late + unknown}]` : String(late);
  return `${range}/${total}${20 * late > total ? " (over 5% even in best case)" : ""}`;
}

function stagePair(row, metric, countKey) {
  const fmt = percentile => stageMetric(row, `${metric}_${percentile}`, countKey)?.toFixed(0) ?? "-";
  return `${fmt("p50")}/${fmt("p95")}`;
}

export function formatLoadingBudgetReport(report) {
  const versionHeader = report.appVersion
    ? ` (client startup/switch appVersion=${report.appVersion}; server SQL spans all versions)`
    : "";
  const clientScopeNote = report.appVersion ? ` [appVersion=${report.appVersion}]` : "";
  const sqlScopeNote = report.appVersion ? " [all versions in window]" : "";
  const lines = [
    `Channel loading performance baseline, last ${report.hours} h${versionHeader}`,
    ...(report.appVersion ? ["", `Client startup_timing${clientScopeNote}`] : []),
    "",
    "cache | samples | list p50/p95 ms | messages p50/p95 ms | visible p50/p95 ms | entry->list p50/p95 ms | entry->visible p50/p95 ms | missing visible",
    "--- | --- | --- | --- | --- | --- | --- | ---",
    ...report.startup.map((row) => {
      const withMessages = Number(row.message_weight ?? row.with_messages ?? 0);
      const missingVisible = Number(row.missing_visible ?? 0);
      const missingPct = withMessages > 0 ? `${((missingVisible / withMessages) * 100).toFixed(1)}%` : "0.0%";
      const fmt = (metricKey, countKey) => {
        const value = stageMetric(row, metricKey, countKey);
        return value === null ? "-" : value.toFixed(0);
      };
      return `${row.cache} | ${Number(row.samples ?? 0).toFixed(0)} | ${fmt("list_p50", "with_list")}/${fmt("list_p95", "with_list")} | ${fmt("messages_p50", "with_messages")}/${fmt("messages_p95", "with_messages")} | ${fmt("visible_p50", "with_visible")}/${fmt("visible_p95", "with_visible")} | ${fmt("entry_to_list_p50", "with_entry_to_list")}/${fmt("entry_to_list_p95", "with_entry_to_list")} | ${fmt("entry_to_visible_p50", "with_entry_to_visible")}/${fmt("entry_to_visible_p95", "with_entry_to_visible")} | ${missingPct}`;
    }),
  ];

  if (report.waits?.length) {
    lines.push("", "Pending checkpoints may overlap later completions. Only completed frames enter percentiles.");
  }
  if (report.switches?.length) {
    lines.push(
      ...(report.appVersion ? ["", `Client channel_switch_timing${clientScopeNote}`] : []),
      "",
      `switch cache | samples | visible p50/p95 ms | messages p50/p95 ms | paired | messages->visible p50/p95 ms | pairs over ${LOADING_PERFORMANCE_BUDGETS.switchVisibleP95Ms} ms | weighted share over target (unpaired unknown)`,
      "--- | --- | --- | --- | --- | --- | --- | ---",
      ...report.switches.map(row => [
        row.cache, row.samples, stagePair(row, "visible", "with_visible"), stagePair(row, "messages", "with_messages"),
        row.paired ?? "-", stagePair(row, "after_messages", "paired"),
        Number(row.paired) > 0 ? row.late_after_messages ?? "-" : "-", postMessageTail(row),
      ].join(" | ")),
      "Bounds apply to recorded switches only. Abandoned switches are absent.",
    );
  }

  const open = report.initialOpen;
  if (open && Number(open.samples) > 0) {
    const ms = key => finiteNumber(open[key])?.toFixed(0) ?? "-";
    lines.push(
      "",
      `Hub initial /open [all versions in window, includes preloads] — ${open.samples} samples / ${open.requests} estimated requests`,
      "Per-request replay | p50/p95 ms",
      "--- | ---",
      ...Object.entries({
        total: "Observed total",
        path: "Known dependencies",
        no_edits: "Same dependencies with edits/pages set to zero",
        first_wave: "History and Memory only",
        residual: "Total minus known dependencies",
      }).map(([metric, name]) => `${name} | ${ms(metric + "_p50")}/${ms(metric + "_p95")}`),
      `Max outside history + bundle was ${ms("outside_max")} ms. Inconsistent samples = ${open.inconsistent ?? "-"}.`,
      "Replay holds other durations fixed. It cannot predict a deployment or establish a physical minimum.",
    );
  }

  lines.push(
    ...(report.appVersion ? ["", `Server PostgreSQL sessions & wire bytes${sqlScopeNote}`] : []),
    "",
    "operation | samples / estimated sessions | avg ms | over 1 s | round trips",
    "--- | --- | --- | --- | ---",
    ...report.operations.map((row) => {
      const sessions = Number(row.sessions ?? 0);
      const over1s = Number(row.over_1s ?? 0);
      const share = sessions > 0 ? `${((over1s / sessions) * 100).toFixed(1)}%` : "0.0%";
      return `${row.operation} | ${row.samples ?? "-"} / ${sessions.toFixed(0)} | ${Number(row.avg_ms ?? 0).toFixed(0)} | ${over1s.toFixed(0)} (${share}) | ${Number(row.round_trips ?? 0).toFixed(1)}`;
    }),
  );

  if (report.queryBytes?.length) {
    lines.push(
      "",
      "query op | samples / estimated queries | avg KiB | p95 KiB | peak KiB",
      "--- | --- | --- | --- | ---",
      ...report.queryBytes.map((row) => {
        const avgKiB = (Number(row.avg_bytes ?? 0) / 1024).toFixed(0);
        const p95KiB = (Number(row.p95_bytes ?? 0) / 1024).toFixed(0);
        const peakKiB = (Number(row.max_bytes ?? 0) / 1024).toFixed(0);
        return `${row.operation} | ${row.samples ?? "-"} / ${Number(row.queries ?? 0).toFixed(0)} | ${avgKiB} | ${p95KiB} | ${peakKiB}`;
      }),
    );
  }

  if (report.modelGaps?.length) {
    lines.push("", "MODEL GAPS", ...report.modelGaps.map(note => `- ${note}`));
  }
  if (report.insufficientSamples?.length) {
    lines.push(
      "",
      `INSUFFICIENT SAMPLES (percentile enforcement skipped below n=${LOADING_PERFORMANCE_BUDGETS.minSamples}):`,
      ...report.insufficientSamples.map((note) => `- ${note}`),
    );
  }

  lines.push(
    "",
    report.failures.length
      ? `OVER BUDGET:\n${report.failures.map((failure) => `- ${failure}`).join("\n")}`
      : report.insufficientSamples?.length || report.modelGaps?.length
        ? "INCONCLUSIVE — incomplete coverage." : "Within budget.",
  );
  return lines.join("\n");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const flag = (name) => {
    const index = process.argv.indexOf(name);
    return index < 0 ? undefined : process.argv[index + 1];
  };
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!account || !token) {
    console.error("CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are required");
    process.exit(2);
  }
  const hours = Number(flag("--hours") ?? 24);
  if (!Number.isInteger(hours) || hours < 1 || hours > 720) {
    console.error("--hours must be 1-720");
    process.exit(2);
  }
  const appVersion = flag("--app-version");
  const report = await loadingBudgetReport({ account, token, hours, appVersion });
  console.log(formatLoadingBudgetReport(report));
  if (process.env.GITHUB_ACTIONS && (report.insufficientSamples.length || report.modelGaps.length)) {
    console.warn("::warning::Channel loading has incomplete coverage. See the measurements and model gaps in the report.");
  }
  process.exit(report.failures.length ? 1 : 0);
}
