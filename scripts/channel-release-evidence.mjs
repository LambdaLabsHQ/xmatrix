// One bounded query. No follow-up timer, no synthetic traffic, no identifiers.
import { analyticsSql, LOADING_PERFORMANCE_BUDGETS as budget, STARTUP_DATASET } from "./channel-loading-budget-report.mjs";
import { releaseTag } from "./channel-release-probe.mjs";
import { runCliMain } from "./cli-entrypoint.mjs";

export function releaseSwitchQuery(component, versions) {
  if (!["web", "hub"].includes(component) || versions.length < 1 || versions.length > 2) {
    throw new Error("Supply web or hub and one or two release versions.");
  }
  for (const version of versions) releaseTag(version);
  // The server marker identifies the Hub receiving diagnostics, not necessarily
  // the one serving a past open. Keep the client cohort fixed for Hub comparisons.
  const dimension = component === "hub" ? "blob12" : "blob5";
  return `SELECT blob5 AS client, blob12 AS receiver, blob2 AS device, blob4 AS cache, blob11 AS scale,
    blob3 AS event, blob13 AS stage,
    count() AS samples, sum(_sample_interval) AS weight,
    quantileExactWeighted(0.50)(double3, _sample_interval) AS p50,
    quantileExactWeighted(0.95)(double3, _sample_interval) AS p95,
    max(double3) AS worst,
    sum(if(double3 > ${budget.switchVisibleP95Ms}, _sample_interval, 0)) AS slow,
    sum(if(double3 >= ${budget.switchStallMs}, 1, 0)) AS stalls
    FROM ${STARTUP_DATASET}
    WHERE blob1 = 'channel' AND blob3 IN ('channel_switch_timing', 'channel_switch_waiting')
      AND timestamp > NOW() - INTERVAL '24' HOUR AND double3 >= 0
      AND ${dimension} IN (${versions.map(version => "'" + version + "'").join(", ")})
    GROUP BY client, receiver, device, cache, scale, event, stage FORMAT JSON`;
}

export function releaseEvidence(component, version, rows) {
  const matching = rows.filter(row => (component === "web" ? row.client : row.receiver) === version);
  const waits = matching.filter(row => row.event === "channel_switch_waiting").map(row => ({
    client: row.client, receiver: row.receiver, device: row.device, cache: row.cache, scale: row.scale,
    stage: row.stage, samples: Number(row.samples), elapsedAtLeastMs: Number(row.worst),
  }));
  const cohorts = matching.filter(row => row.event !== "channel_switch_waiting").map(row => {
    const [samples, weight, p50, p95, worst, slow, stalls] = ["samples", "weight", "p50", "p95", "worst", "slow", "stalls"]
      .map(key => row[key] == null || row[key] === "" ? NaN : Number(row[key]));
    if (![samples, weight, p50, p95, worst, slow, stalls].every(n => Number.isFinite(n) && n >= 0)
      || samples < 1 || weight < samples || slow > weight || stalls > samples || p50 > p95 || p95 > worst) {
      throw new Error("Invalid Channel aggregates");
    }
    const status = samples < budget.minSamples ? "insufficient"
      : p50 > budget.switchVisibleP50Ms || p95 > budget.switchVisibleP95Ms ? "over-budget" : "within-budget";
    return { client: row.client, receiver: row.receiver, device: row.device, cache: row.cache, scale: row.scale,
      samples, p50, p95, worst, slowShare: slow / weight, stalls, status };
  });
  return { version, observed: cohorts.length > 0, cohorts, waits };
}

await runCliMain(import.meta.url, async () => {
  const [, , component, ...versions] = process.argv;
  const sql = releaseSwitchQuery(component, versions);
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!token) throw new Error("Missing Analytics Engine read access.");
  let account = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!account) {
    const response = await fetch("https://api.cloudflare.com/client/v4/accounts", {
      headers: { authorization: "Bearer " + token }, signal: AbortSignal.timeout(15_000),
    });
    const { result } = await response.json();
    if (!response.ok || result?.length !== 1) throw new Error("Select one analytics account.");
    account = result[0].id;
  }
  const rows = await analyticsSql(account, token, sql, fetch);
  console.log(JSON.stringify({ component, hours: 24, until: new Date().toISOString(),
    releases: versions.map(version => releaseEvidence(component, version, rows)) }));
});
