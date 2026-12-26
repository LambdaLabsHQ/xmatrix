// Runs inside the authorized Space's agent. The browser receives only bounded
// numbers. Never write CLI output (including errors), names or IDs to disk.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { runCliMain } from "./cli-entrypoint.mjs";

const exec = promisify(execFile);
const bounds = [50, 500, 5000, Infinity];
const bySeed = (seed, id) => createHash("sha256").update(seed + ":" + id).digest("hex");
// The CLI uses an eight-character MODE column. Reject ambiguous rows
// (e.g. a Channel named "open 234" with a real closed MODE).
const row = /^.{24,} open {5}([0-9]+) +.+ ([a-f0-9-]{36})$/u;
const tailLimit = 44;

// Activity headers change with the CLI. The document view supplies UTF-16
// offsets for visible blocks, excluding deleted content and activity.
function documentLengths(raw, id) {
  let view;
  try {
    view = JSON.parse(raw);
  } catch {
    // A native JSON error may quote private Channel text.
    throw new Error("Invalid Channel document JSON. No performance evidence.");
  }
  if (view?.channelId !== id || typeof view.text !== "string" || !Array.isArray(view.blocks)
    || view.blocks.length > tailLimit) throw new Error("Invalid Channel document window.");
  return view.blocks.map((block, index) => {
    const { start, end } = block ?? {};
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end < start
      || start < (index ? view.blocks[index - 1].end : 0) || end > view.text.length) {
      throw new Error("Invalid Channel document span.");
    }
    return Math.min(2048, Math.max(16, 16 * Math.ceil((end - start) / 16)));
  });
}

async function read(args) {
  try {
    return (await exec("xmatrix", args, { maxBuffer: 8 * 1024 * 1024, timeout: 60_000 })).stdout;
  } catch {
    throw new Error("Space read failed. Check the Run's channel access.");
  }
}

export async function sampleChannels(seed, cli = read) {
  if (typeof seed !== "string" || !/^[a-f0-9]{8,64}$/u.test(seed)) throw new Error("Provide the deployed build ID as seed.");
  const buckets = bounds.map(() => []);
  for (const line of (await cli(["channels"])).split("\n")) {
    const matches = line.match(row);
    if (!matches || [...line.matchAll(/\b(?:open|closed) +\d+\b/gu)].length !== 1) continue;
    const count = Number(matches[1]);
    const id = matches[2];
    if (!Number.isSafeInteger(count) || count < 3 || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(id)) continue;
    buckets[bounds.findIndex(bound => count <= bound)].push({ count, id, order: bySeed(seed, id) });
  }
  const shapes = [];
  for (const bucket of buckets) {
    bucket.sort((a, b) => a.order.localeCompare(b.order));
    for (const { id, count } of bucket.slice(0, 3)) {
      const tail = await cli(["channel", "doc", "read", id, "--limit", String(tailLimit), "--json"]);
      const lengths = documentLengths(tail, id);
      if (lengths.length < 3 || lengths.length > count) continue;
      // Keep a representative sequence head for long histories.
      shapes.push({ count: count <= tailLimit ? count : bounds.find(n => n >= count && Number.isFinite(n)) ?? 50_000, lengths });
      break;
    }
  }
  if (!shapes.length) throw new Error("No usable open Channel tails. No performance evidence.");
  return shapes;
}

await runCliMain(import.meta.url, async () => {
  const shapes = await sampleChannels(process.argv[2]);
  process.stdout.write(JSON.stringify(shapes) + "\n");
});
