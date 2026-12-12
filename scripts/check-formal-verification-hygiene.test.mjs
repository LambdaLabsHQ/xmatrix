import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  scanMoonBitFormalHygiene,
  scanRepoFormalVerificationHygiene,
  scanTsConstantOracleCalls,
} from "./check-formal-verification-hygiene.mjs";

test("detects unreachable-constant tautology proofs in MoonBit modules", () => {
  const theater = `
pub fn fake_oracle(flag : Bool) -> Int where {
  proof_ensure: result => result != 2 && result != 3,
} {
  if flag { 1 } else { 0 }
}
`;
  const violations = scanMoonBitFormalHygiene(theater, "fake.mbt");
  assert.equal(violations.length, 2);
  assert.match(violations[0], /result != 2/);
  assert.match(violations[1], /result != 3/);
});

test("allows genuine MoonBit invariants referencing reachable domain values", () => {
  const real = `
pub fn real_transition(remove : Bool, conflict : Bool) -> Int where {
  proof_ensure: result => !remove || result == 4,
  proof_ensure: result => !(!remove && conflict) || result != 4,
} {
  if remove { 4 } else if conflict { 5 } else { 1 }
}
`;
  assert.deepEqual(scanMoonBitFormalHygiene(real, "real.mbt"), []);
});

test("detects constant-literal @xmatrix/core-mbt oracle calls while allowing real dynamic calls", () => {
  const sample = `
import { fakePolicy, realAlgebra, tableScrollWrapperTabIndex } from "@xmatrix/core-mbt";
if (fakePolicy({ surface: "dialog", canWrite: true }) === "ok") {}
if (realAlgebra(false, false)) {}
if (realAlgebra(isEditing, hasTarget)) {}
const tabIndex = tableScrollWrapperTabIndex(false);
`;
  const violations = scanTsConstantOracleCalls(sample, "sample.ts");
  assert.equal(violations.length, 2);
  assert.match(violations[0], /fakePolicy/);
  assert.match(violations[1], /realAlgebra\(false, false\)/);
});

test("detects trivial tautology postconditions and unconstrained return struct fields", () => {
  const weak = `
pub(all) struct WeakOut {
  code : Int
  extra : Bool
}

pub fn tautology_fn(x : Int) -> Bool where {
  proof_ensure: res => res || !res,
} {
  x > 0
}

pub fn missing_field_fn(x : Int) -> WeakOut where {
  proof_ensure: out => out.code >= 0,
} {
  { code: if x > 0 { 1 } else { 0 }, extra: x > 5 }
}

pub fn unbound_param_field_fn(input : WeakOut) -> WeakOut where {
  proof_ensure: res => res.code >= 0 && (res.code == 1 || !input.extra),
} {
  { code: 1, extra: input.extra }
}
`;
  const violations = scanMoonBitFormalHygiene(weak, "weak.mbt");
  assert.equal(violations.length, 3);
  assert.match(violations[0], /trivial tautology postcondition/);
  assert.match(violations[1], /leaves field\(s\) \[extra\] completely unconstrained/);
  assert.match(violations[2], /unbound_param_field_fn.*\[extra\]/);
});

test("whole-repo formal verification hygiene passes with zero violations", () => {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  assert.deepEqual(scanRepoFormalVerificationHygiene(repoRoot), []);
});
