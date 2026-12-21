"use strict";

/**
 * Zero-dependency deterministic seeded property-testing harness.
 * Fixed seeds guarantee 100% reproducible CI runs while exercising wide input spaces.
 */

function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function int(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function bool(rng, p = 0.5) {
  return rng() < p;
}

function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

function shuffle(rng, list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function forAll(seed, count, gen, property) {
  const rng = mulberry32(seed);
  for (let i = 0; i < count; i += 1) {
    const input = gen(rng, i);
    try {
      property(input, i);
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      err.message = `[PBT seed=${seed} case=${i}] ${msg}`;
      throw err;
    }
  }
}

module.exports = { mulberry32, int, bool, pick, shuffle, forAll };
