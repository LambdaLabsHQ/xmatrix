#!/usr/bin/env node
// Production channel loading, in-app switch, and SQL wire-byte baseline check,
// reading Cloudflare Analytics Engine (`xmatrix_diagnostics` startup_timing /
// channel_switch_timing and `xmatrix_relay_authority_observability` DB session
// + query byte telemetry).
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
  /** In-app Channel switch (`channel_switch_timing`) p95 visible-frame budgets in ms. */
  switchHitVisibleP95Ms: 100,
  switchPreloadVisibleP95Ms: 450,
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

export function loadingBudgetQueries(hours) {
  const since = `timestamp > NOW() - INTERVAL '${hours}' HOUR`;
  const opList = Object.keys(LOADING_PERFORMANCE_BUDGETS.operations)
    .map((op) => `'${op}'`)
    .join(",");
  const byteOpList = Object.keys(LOADING_PERFORMANCE_BUDGETS.queryBytes)
    .map((op) => `'${op}'`)
    .join(",");
  return {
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
      sum(if(double5 >= 0, _sample_interval, 0)) AS with_list,
      sum(if(double6 >= 0, _sample_interval, 0)) AS with_messages,
      sum(if(double8 >= 0, _sample_interval, 0)) AS with_visible,
      sum(if(double5 >= 0 AND double7 >= 0, _sample_interval, 0)) AS with_entry_to_list,
      sum(if(double8 >= 0 AND double7 >= 0, _sample_interval, 0)) AS with_entry_to_visible,
      sum(if(double6 >= 0 AND double8 < 0, _sample_interval, 0)) AS missing_visible
      FROM ${STARTUP_DATASET}
      WHERE blob1 = 'startup' AND blob3 = 'startup_timing' AND ${since}
      GROUP BY cache FORMAT JSON`,
    switches: `SELECT blob4 AS cache,
      count() AS samples,
      quantileExactWeighted(0.5)(double3, if(double3 >= 0, _sample_interval, 0)) AS visible_p50,
      quantileExactWeighted(0.95)(double3, if(double3 >= 0, _sample_interval, 0)) AS visible_p95,
      quantileExactWeighted(0.5)(double4, if(double4 >= 0, _sample_interval, 0)) AS messages_p50,
      quantileExactWeighted(0.95)(double4, if(double4 >= 0, _sample_interval, 0)) AS messages_p95,
      sum(if(double3 >= 0, _sample_interval, 0)) AS with_visible,
      sum(if(double4 >= 0, _sample_interval, 0)) AS with_messages
      FROM ${STARTUP_DATASET}
      WHERE blob1 = 'channel' AND blob3 = 'channel_switch_timing' AND ${since}
      GROUP BY cache FORMAT JSON`,
    operations: `SELECT blob11 AS operation,
      sum(double4) AS sessions,
      sum(double1 * double4) / sum(double4) AS avg_ms,
      sum(if(double1 >= 1000, double4, 0.0)) AS over_1s,
      sum(double13 * double4) / sum(double4) AS round_trips
      FROM ${AUTHORITY_DATASET}
      WHERE blob1 = 'session' AND blob11 IN (${opList}) AND ${since}
      GROUP BY operation ORDER BY avg_ms DESC FORMAT JSON`,
    queryBytes: `SELECT blob11 AS operation,
      sum(double4) AS queries,
      sum(double5 * double4) / sum(double4) AS avg_bytes,
      quantileExactWeighted(0.95)(double5, _sample_interval) AS p95_bytes,
      max(double5) AS max_bytes
      FROM ${AUTHORITY_DATASET}
      WHERE blob1 = 'query' AND blob11 IN (${byteOpList}) AND ${since}
      GROUP BY operation ORDER BY max_bytes DESC FORMAT JSON`,
  };
}

function finiteNumber(value) {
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

/** Evaluates startup, switch, session-latency, and SQL byte measurements against `LOADING_PERFORMANCE_BUDGETS`. */
export function assessLoadingReport(
  { startup, switches = [], operations, queryBytes = [] },
  budgets = LOADING_PERFORMANCE_BUDGETS,
) {
  const failures = [];
  const insufficientSamples = [];
  const startupByCache = new Map(startup.map((row) => [String(row.cache ?? ""), row]));
  for (const [cache, thresholds] of [
    ["warm", {
      list: budgets.warmListP95Ms,
      messages: budgets.warmMessagesP95Ms,
      visible: budgets.warmVisibleP95Ms,
      entryToList: budgets.warmEntryToListP95Ms,
      entryToVisible: budgets.warmEntryToVisibleP95Ms,
    }],
    ["cold", { list: budgets.coldListP95Ms, messages: budgets.coldMessagesP95Ms, visible: budgets.coldVisibleP95Ms }],
  ]) {
    const row = startupByCache.get(cache);
    const samples = finiteNumber(row?.samples) ?? 0;
    if (!row || samples < budgets.minSamples) {
      if (samples > 0) {
        insufficientSamples.push(`${cache} startup has ${samples.toFixed(0)} sample(s) (< minSamples ${budgets.minSamples})`);
      }
      continue;
    }
    const listP95 = stageMetric(row, "list_p95", "with_list");
    const messagesP95 = stageMetric(row, "messages_p95", "with_messages");
    const visibleP95 = stageMetric(row, "visible_p95", "with_visible");
    const entryToListP95 = stageMetric(row, "entry_to_list_p95", "with_entry_to_list");
    const entryToVisibleP95 = stageMetric(row, "entry_to_visible_p95", "with_entry_to_visible");
    if (listP95 !== null && listP95 > thresholds.list) {
      failures.push(`${cache} startup list p95 is ${listP95.toFixed(0)} ms (budget ${thresholds.list} ms, n=${samples})`);
    }
    if (messagesP95 !== null && messagesP95 > thresholds.messages) {
      failures.push(`${cache} startup messages p95 is ${messagesP95.toFixed(0)} ms (budget ${thresholds.messages} ms, n=${samples})`);
    }
    if (visibleP95 !== null && visibleP95 > thresholds.visible) {
      failures.push(`${cache} startup visible p95 is ${visibleP95.toFixed(0)} ms (budget ${thresholds.visible} ms, n=${samples})`);
    }
    if (thresholds.entryToList !== undefined && entryToListP95 !== null && entryToListP95 > thresholds.entryToList) {
      failures.push(`${cache} startup entry->list p95 is ${entryToListP95.toFixed(0)} ms (budget ${thresholds.entryToList} ms, n=${samples})`);
    }
    if (thresholds.entryToVisible !== undefined && entryToVisibleP95 !== null && entryToVisibleP95 > thresholds.entryToVisible) {
      failures.push(`${cache} startup entry->visible p95 is ${entryToVisibleP95.toFixed(0)} ms (budget ${thresholds.entryToVisible} ms, n=${samples})`);
    }
    const withMessages = finiteNumber(row.with_messages) ?? 0;
    const missingVisible = finiteNumber(row.missing_visible) ?? 0;
    if (withMessages >= budgets.minSamples) {
      const share = missingVisible / withMessages;
      if (share > budgets.maxMissingVisibleShare) {
        failures.push(
          `${cache} startup missing-visible share is ${(share * 100).toFixed(1)}% (${missingVisible}/${withMessages}, budget ${(budgets.maxMissingVisibleShare * 100).toFixed(0)}%)`,
        );
      }
    }
  }

  const switchByCache = new Map(switches.map((row) => [String(row.cache ?? ""), row]));
  for (const [cache, maxVisibleP95] of [
    ["hit", budgets.switchHitVisibleP95Ms],
    ["preload", budgets.switchPreloadVisibleP95Ms],
  ]) {
    if (maxVisibleP95 === undefined) continue;
    const row = switchByCache.get(cache);
    const samples = finiteNumber(row?.samples) ?? 0;
    if (!row || samples < budgets.minSamples) {
      if (samples > 0) {
        insufficientSamples.push(`channel_switch_timing(${cache}) has ${samples.toFixed(0)} sample(s) (< minSamples ${budgets.minSamples})`);
      }
      continue;
    }
    const visibleP95 = stageMetric(row, "visible_p95", "with_visible");
    if (visibleP95 !== null && visibleP95 > maxVisibleP95) {
      failures.push(`channel switch (${cache}) visible p95 is ${visibleP95.toFixed(0)} ms (budget ${maxVisibleP95} ms, n=${samples})`);
    }
  }

  for (const row of operations) {
    const op = String(row.operation ?? "");
    const rule = budgets.operations[op];
    if (!rule) continue;
    const sessions = finiteNumber(row.sessions) ?? 0;
    if (sessions < budgets.minSamples) {
      if (sessions > 0) {
        insufficientSamples.push(`${op} session count is ${sessions.toFixed(0)} (< minSamples ${budgets.minSamples})`);
      }
      continue;
    }
    const avgMs = finiteNumber(row.avg_ms) ?? 0;
    const over1s = finiteNumber(row.over_1s) ?? 0;
    const over1sShare = sessions > 0 ? over1s / sessions : 0;
    if (avgMs > rule.maxAvgMs) {
      failures.push(`${op} avg duration is ${avgMs.toFixed(0)} ms (budget ${rule.maxAvgMs} ms, n=${sessions.toFixed(0)})`);
    }
    if (over1sShare > rule.maxOver1sShare) {
      failures.push(
        `${op} >=1s share is ${(over1sShare * 100).toFixed(1)}% (${over1s.toFixed(0)}/${sessions.toFixed(0)}, budget ${(rule.maxOver1sShare * 100).toFixed(0)}%)`,
      );
    }
  }

  for (const row of queryBytes) {
    const op = String(row.operation ?? "");
    const rule = budgets.queryBytes?.[op];
    if (!rule) continue;
    const count = finiteNumber(row.queries) ?? 0;
    if (count < budgets.minSamples) {
      if (count > 0) {
        insufficientSamples.push(`${op} query-bytes count is ${count.toFixed(0)} (< minSamples ${budgets.minSamples})`);
      }
      continue;
    }
    const avgBytes = finiteNumber(row.avg_bytes) ?? 0;
    const p95Bytes = finiteNumber(row.p95_bytes) ?? 0;
    if (rule.maxAvgBytes !== undefined && avgBytes > rule.maxAvgBytes) {
      failures.push(
        `${op} avg wire bytes is ${(avgBytes / 1024).toFixed(0)} KiB (budget ${(rule.maxAvgBytes / 1024).toFixed(0)} KiB, n=${count.toFixed(0)})`,
      );
    }
    if (rule.maxP95Bytes !== undefined && p95Bytes > rule.maxP95Bytes) {
      failures.push(
        `${op} p95 wire bytes is ${(p95Bytes / 1024).toFixed(0)} KiB (budget ${(rule.maxP95Bytes / 1024).toFixed(0)} KiB, n=${count.toFixed(0)})`,
      );
    }
  }

  return { startup, switches, operations, queryBytes, failures, insufficientSamples };
}

async function analyticsSql(account, token, sql, fetchImpl) {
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
  return (await response.json()).data ?? [];
}

export async function loadingBudgetReport({ account, token, hours = 24 }, fetchImpl = fetch) {
  const queries = loadingBudgetQueries(hours);
  const [startup, switches, operations, queryBytes] = await Promise.all([
    analyticsSql(account, token, queries.startup, fetchImpl),
    analyticsSql(account, token, queries.switches, fetchImpl),
    analyticsSql(account, token, queries.operations, fetchImpl),
    analyticsSql(account, token, queries.queryBytes, fetchImpl),
  ]);
  return { hours, ...assessLoadingReport({ startup, switches, operations, queryBytes }) };
}

export function formatLoadingBudgetReport(report) {
  const lines = [
    `Channel loading performance baseline, last ${report.hours} h`,
    "",
    "cache | samples | list p50/p95 ms | messages p50/p95 ms | visible p50/p95 ms | entry->list p50/p95 ms | entry->visible p50/p95 ms | missing visible",
    "--- | --- | --- | --- | --- | --- | --- | ---",
    ...report.startup.map((row) => {
      const withMessages = Number(row.with_messages ?? 0);
      const missingVisible = Number(row.missing_visible ?? 0);
      const missingPct = withMessages > 0 ? `${((missingVisible / withMessages) * 100).toFixed(1)}%` : "0.0%";
      const fmt = (metricKey, countKey) => {
        const value = stageMetric(row, metricKey, countKey);
        return value === null ? "-" : value.toFixed(0);
      };
      return `${row.cache} | ${Number(row.samples ?? 0).toFixed(0)} | ${fmt("list_p50", "with_list")}/${fmt("list_p95", "with_list")} | ${fmt("messages_p50", "with_messages")}/${fmt("messages_p95", "with_messages")} | ${fmt("visible_p50", "with_visible")}/${fmt("visible_p95", "with_visible")} | ${fmt("entry_to_list_p50", "with_entry_to_list")}/${fmt("entry_to_list_p95", "with_entry_to_list")} | ${fmt("entry_to_visible_p50", "with_entry_to_visible")}/${fmt("entry_to_visible_p95", "with_entry_to_visible")} | ${missingPct}`;
    }),
  ];

  if (report.switches?.length) {
    lines.push(
      "",
      "switch cache | samples | visible p50/p95 ms | messages p50/p95 ms",
      "--- | --- | --- | ---",
      ...report.switches.map((row) => {
        const fmt = (metricKey, countKey) => {
          const value = stageMetric(row, metricKey, countKey);
          return value === null ? "-" : value.toFixed(0);
        };
        return `${row.cache} | ${Number(row.samples ?? 0).toFixed(0)} | ${fmt("visible_p50", "with_visible")}/${fmt("visible_p95", "with_visible")} | ${fmt("messages_p50", "with_messages")}/${fmt("messages_p95", "with_messages")}`;
      }),
    );
  }

  lines.push(
    "",
    "operation | sessions | avg ms | over 1 s | round trips",
    "--- | --- | --- | --- | ---",
    ...report.operations.map((row) => {
      const sessions = Number(row.sessions ?? 0);
      const over1s = Number(row.over_1s ?? 0);
      const share = sessions > 0 ? `${((over1s / sessions) * 100).toFixed(1)}%` : "0.0%";
      return `${row.operation} | ${sessions.toFixed(0)} | ${Number(row.avg_ms ?? 0).toFixed(0)} | ${over1s.toFixed(0)} (${share}) | ${Number(row.round_trips ?? 0).toFixed(1)}`;
    }),
  );

  if (report.queryBytes?.length) {
    lines.push(
      "",
      "query op | queries | avg KiB | p95 KiB | peak KiB",
      "--- | --- | --- | --- | ---",
      ...report.queryBytes.map((row) => {
        const avgKiB = (Number(row.avg_bytes ?? 0) / 1024).toFixed(0);
        const p95KiB = (Number(row.p95_bytes ?? 0) / 1024).toFixed(0);
        const peakKiB = (Number(row.max_bytes ?? 0) / 1024).toFixed(0);
        return `${row.operation} | ${Number(row.queries ?? 0).toFixed(0)} | ${avgKiB} | ${p95KiB} | ${peakKiB}`;
      }),
    );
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
      : "Within budget.",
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
  const report = await loadingBudgetReport({ account, token, hours });
  console.log(formatLoadingBudgetReport(report));
  process.exit(report.failures.length ? 1 : 0);
}
