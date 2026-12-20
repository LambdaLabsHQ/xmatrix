import assert from "node:assert/strict";
import test from "node:test";
import { sampleChannels } from "./channel-release-sample.mjs";
import { releaseEvidence, releaseSwitchQuery } from "./channel-release-evidence.mjs";
import { releaseTag } from "./channel-release-probe.mjs";

const id = i => "08c78995-bd09-999c-6885-" + String(i).padStart(12, "0");
const row = (i, count, mode = "open", title = "Confidential") =>
  [title.padEnd(24), mode.padEnd(8), String(count).padEnd(9), "-".padEnd(24), id(i)].join(" ");
const history = Array.from({ length: 3 }, (_, i) =>
  `2026-12-19T20:00:11Z (1m ago) #${i + 1} Member [user] [messageId=private]\n  ${i ? "secret" : "x".repeat(3100)}\n`).join("");
const seed = "abcdef01";
test("sampled tails are stable under list reordering and expose only bounded shapes", async () => {
  const rows = [row(0, 4), row(1, 400), row(2, 510), row(3, 8100), row(4, 11), row(5, 16, "closed"),
    row(6, 30, "closed", "open     27"), row(7, 30, "open", "closed 77"), row(8, 1)];
  const selected = [];
  const cli = async args => {
    if (args[0] === "channels") return rows.join("\n");
    assert.deepEqual(args, ["channel", "history", args[2], "--limit", "44"]);
    selected.push(args[2]);
    return history;
  };
  const shapes = await sampleChannels(seed, cli);
  assert.equal(shapes.length, 4);
  const first = selected.slice();
  rows.reverse();
  assert.deepEqual(await sampleChannels(seed, cli), shapes);
  assert.deepEqual(first, selected.slice(4));
  assert.ok(first[0] === id(0) || first[0] === id(4));
  assert.deepEqual(first.slice(1), [id(1), id(2), id(3)]);
  for (const shape of shapes) assert.deepEqual(shape, { count: shape.count, lengths: [2048, 16, 16] });
  assert.deepEqual(shapes.slice(1).map(shape => shape.count), [500, 5000, 50_000]);
});

test("missing or malformed Space evidence never produces a successful empty run", async () => {
  await assert.rejects(sampleChannels("not-a-build", assert.fail), /build ID/u);
  await assert.rejects(sampleChannels(seed, async args => args[0] === "channels" ? row(1, 88) : "unknown format"), /No usable/u);
  await assert.rejects(sampleChannels(seed, async () => row(2, 88, "closed")), /No usable/u);
});

const version = "5.1.33-beta.8";
const point = { device: "phone", client: version, receiver: "5.1.32", cache: "hit", scale: "small",
  samples: "1", weight: "100", p50: "1200", p95: 1200, worst: 1200, slow: 100, stalls: 1 };
test("a sampled stall stays visible without claiming percentile confidence or recovery", () => {
  const [cohort] = releaseEvidence("web", version, [point]).cohorts;
  assert.equal(cohort.status, "insufficient");
  assert.equal(cohort.stalls, 1);
  assert.equal(cohort.slowShare, 1);
  assert.equal(releaseEvidence("hub", version, [point]).observed, false);
  assert.equal(releaseEvidence("web", version, []).observed, false);
  const evidence = releaseEvidence("hub", point.receiver, [
    { ...point, samples: 5, p50: 30, p95: 50, slow: 5 },
    { ...point, samples: 10, cache: "preload", p50: 30, p95: 51 },
  ]);
  assert.deepEqual(evidence.cohorts.map(c => c.status), ["within-budget", "over-budget"]);
  assert.throws(() => releaseEvidence("web", version, [{ ...point, p95: null }]), /Invalid/u);
});

test("version filters distinguish the reporting Hub from the client and reject non-release input", () => {
  assert.equal(releaseTag(version), "xmatrix-v5.1.33-beta.8");
  assert.match(releaseSwitchQuery("hub", [version]), /blob12 IN/u);
  assert.match(releaseSwitchQuery("web", [version, "5.1.32"]), /blob5 IN/u);
  assert.throws(() => releaseSwitchQuery("web", [version, "bad'input"]), /version/u);
  assert.throws(() => releaseSwitchQuery("unknown", [version]), /Supply/u);
});

test("pending waits are evidence of a stall even when a release has no visible frames", () => {
  const pending = { ...point, event: "channel_switch_waiting", stage: "context" };
  const report = releaseEvidence("web", version, [pending]);
  assert.equal(report.observed, false);
  assert.equal(report.cohorts.length, 0);
  assert.equal(report.waits[0].stage, "context");
  assert.equal(report.waits[0].samples, 1);
  assert.equal(releaseEvidence("hub", version, [pending]).waits.length, 0);
  assert.equal(releaseEvidence("web", version, [point, pending]).cohorts.length, 1);
});
