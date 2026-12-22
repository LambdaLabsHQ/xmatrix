/**
 * Zero-dependency deterministic seeded property-based testing (PBT) harness.
 * Fixed seeds guarantee bit-exact reproducibility across runs and CI shards.
 */

export function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  constructor(seed) {
    this.next = mulberry32(seed);
  }
  int(min, max) {
    return min + Math.floor(this.next() * (max - min + 1));
  }
  bool(prob = 0.5) {
    return this.next() < prob;
  }
  pick(items) {
    return items[this.int(0, items.length - 1)];
  }
  chance(prob, fn, fallback = undefined) {
    return this.bool(prob) ? fn() : fallback;
  }
  array(min, max, gen) {
    const len = this.int(min, max);
    return Array.from({ length: len }, (_, i) => gen(this, i));
  }
  str(min, max, alphabet = ALPHA_MIX) {
    const len = this.int(min, max);
    let out = "";
    for (let i = 0; i < len; i += 1) out += alphabet[this.int(0, alphabet.length - 1)];
    return out;
  }
  hex(len) {
    return this.str(len, len, "0123456789abcdef");
  }
  uuid() {
    return `${this.hex(8)}-${this.hex(4)}-4${this.hex(3)}-a${this.hex(3)}-${this.hex(12)}`;
  }
  id(prefix = "id") {
    return `${prefix}-${this.str(4, 10, ALPHA_ID)}`;
  }
  iso(baseMs = 1_760_000_000_000) {
    return new Date(baseMs + this.int(-86_400_000 * 30, 86_400_000 * 30)).toISOString();
  }
  word() {
    return this.pick(SAMPLE_WORDS);
  }
  sentence(min = 2, max = 8) {
    return this.array(min, max, () => this.word()).join(" ");
  }
  markdown() {
    const blocks = this.array(1, 5, () => {
      const kind = this.int(0, 6);
      if (kind === 0) return `${"#".repeat(this.int(1, 3))} ${this.sentence(1, 4)}`;
      if (kind === 1) return `${this.sentence(2, 6)} **${this.word()}** *${this.word()}* \`${this.str(2, 8, ALPHA_ID)}\``;
      if (kind === 2) return this.array(1, 3, () => `- ${this.sentence(1, 5)}`).join("\n");
      if (kind === 3) return `\`\`\`ts\nconst x = ${this.int(0, 99)};\n\`\`\``;
      if (kind === 4) return `> ${this.sentence(2, 5)}`;
      if (kind === 5) return `| A | B |\n| --- | --- |\n| ${this.word()} | ${this.word()} |`;
      return `${this.word()} [${this.word()}](https://example.com/${this.str(3, 8, ALPHA_ID)})`;
    });
    return blocks.join("\n\n");
  }
  weird() {
    return this.pick(WEIRD_VALUES);
  }
  json(depth = 2) {
    if (depth <= 0) return this.pick([null, true, false, this.int(-1000, 1000), this.str(0, 12)]);
    const kind = this.int(0, 5);
    if (kind <= 3) return this.json(0);
    if (kind === 4) return this.array(0, 4, () => this.json(depth - 1));
    const obj = {};
    for (const k of this.array(0, 4, () => this.str(1, 8, ALPHA_ID))) obj[k] = this.json(depth - 1);
    return obj;
  }
}

export const ALPHA_ID = "abcdefghijklmnopqrstuvwxyz0123456789_-";
export const ALPHA_MIX = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 _-./:@#*中文测试";
export const SAMPLE_WORDS = [
  "alpha", "beta", "gamma", "delta", "launch", "status", "review", "merge",
  "commit", "deploy", "channel", "page", "内存", "文档", "协作", "状态", "发布",
];
export const WEIRD_VALUES = [
  undefined, null, false, true, 0, -1, 1.5, NaN, Infinity, -Infinity,
  "", "   ", "\u0000bad", "a\nb", "中文🚀", [], {}, { __proto__: null },
  ["x"], { a: 1 }, "x".repeat(500),
];

function pbtFailure(seed, run, error) {
  const msg = error instanceof Error ? error.message : String(error);
  return new Error(`PBT failed (seed=${seed}, run=${run}): ${msg}`, { cause: error });
}

export function forAll(seed, runs, gen, prop) {
  const rng = new Rng(seed);
  for (let i = 0; i < runs; i += 1) {
    try { prop(gen(rng, i), rng, i); } catch (error) { throw pbtFailure(seed, i, error); }
  }
}

export async function forAllAsync(seed, runs, gen, prop) {
  const rng = new Rng(seed);
  for (let i = 0; i < runs; i += 1) {
    try { await prop(gen(rng, i), rng, i); } catch (error) { throw pbtFailure(seed, i, error); }
  }
}
