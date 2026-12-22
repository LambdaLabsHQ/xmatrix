import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { connectorActionCatalog } from "../../src/connectors/action-catalog.ts";

/** Verify table-driven valid and invalid connector action statements. */
export function assertStatementContract(parse, { valid = [], invalid = [] }) {
  for (const [body, expected] of valid) {
    const actual = parse(body);
    if (typeof expected === "function") {
      expected(actual, body);
    } else {
      assert.deepEqual(actual, expected, body);
    }
  }
  for (const entry of invalid) {
    const [body, pattern] = Array.isArray(entry) ? entry : [entry, null];
    const actual = parse(body);
    assert.equal(typeof actual, "string", `expected parse error for: ${body}`);
    if (pattern) assert.match(actual, pattern, body);
  }
}

/** Verify every entry in a table rejects with its expected pattern/predicate. */
export async function assertRejectedCases(cases, runCase) {
  for (const entry of cases) {
    const [spec, expected, label] = entry;
    await assert.rejects(() => Promise.resolve(runCase(spec)), expected, label ?? JSON.stringify(spec));
  }
}

/** Verify an action fails closed without performing any write requests. */
export async function assertRefusedWithoutWrites(withDouble, routes, runAction, pattern, getWrites) {
  const outcome = await withDouble(routes, () => assert.rejects(runAction, pattern));
  assert.deepEqual(getWrites(outcome.calls), []);
  return outcome;
}

/** Assert none of the forbidden secret patterns appear in a serialized output. */
export function assertNoSecretLeak(value, patterns) {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  for (const pattern of patterns) {
    if (pattern instanceof RegExp) assert.doesNotMatch(text, pattern);
    else assert.ok(!text.includes(pattern), `leaked secret fragment: ${pattern}`);
  }
}

/** Compute an HMAC hex digest for webhook signature fixtures. */
export function hmacHex(secret, payload, algorithm = "sha256") {
  return createHmac(algorithm, secret).update(payload).digest("hex");
}

/** Verify every declared connector action matches its implementation keys. */
export function assertActionCatalogComplete(providerId, actions) {
  const catalog = connectorActionCatalog(providerId, actions);
  assert.deepEqual([...catalog.keys()].sort(), Object.keys(actions).sort());
}
