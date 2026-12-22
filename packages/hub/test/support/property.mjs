// Zero-dependency deterministic seeded PRNG and property test runner.
// Keeps every randomized test 100% reproducible across CI shards and machines.

/** Deterministic Xorshift32 PRNG with small combinators for property tests. */
export function createPrng(seed = 0x5eed1234) {
  let state = (seed >>> 0) || 0x9e3779b9;
  const next = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
  return {
    next,
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    bool(probability = 0.5) {
      return next() < probability;
    },
    pick(items) {
      return items[Math.floor(next() * items.length)];
    },
    shuffle(items) {
      const copy = [...items];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
    text(length, alphabet = "abcdefghijklmnopqrstuvwxyz0123456789") {
      let out = "";
      for (let i = 0; i < length; i += 1) {
        out += alphabet[Math.floor(next() * alphabet.length)];
      }
      return out;
    },
  };
}

/** Run `count` deterministic seeded trials, tagging any failure with the exact seed and trial index. */
export async function forAll(seed, count, body) {
  const rng = createPrng(seed);
  for (let trial = 0; trial < count; trial += 1) {
    try {
      await body(rng, trial);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(`Property failed at seed=0x${(seed >>> 0).toString(16)} trial=${trial}: ${detail}`, {
        cause: error,
      });
    }
  }
}
