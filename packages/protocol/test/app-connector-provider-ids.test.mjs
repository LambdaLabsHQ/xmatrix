import assert from "node:assert/strict";
import test from "node:test";
import { CONNECTOR_MANIFESTS_BY_ID, SPACE_CONNECTOR, SPACE_FLOW_SOURCE, SPACE_PAGE_SOURCE } from "../dist/index.js";
import { APP_CONNECTOR_PROVIDER_IDS, APP_CONNECTOR_PROVIDER_ID_SET } from "../dist/app-connector-provider-ids.js";

test("APP_CONNECTOR_PROVIDER_IDS stays in exact 1:1 parity with CONNECTOR_MANIFESTS_BY_ID", () => {
  const manifestIds = [...CONNECTOR_MANIFESTS_BY_ID.keys()].sort();
  const declaredIds = [...APP_CONNECTOR_PROVIDER_IDS].sort();
  assert.equal(APP_CONNECTOR_PROVIDER_ID_SET.size, APP_CONNECTOR_PROVIDER_IDS.length, "provider ids must be unique");
  assert.deepEqual(declaredIds, manifestIds);
  assert.equal(CONNECTOR_MANIFESTS_BY_ID.get("space"), SPACE_CONNECTOR);
  assert.equal(SPACE_FLOW_SOURCE, "space:flows");
  assert.equal(SPACE_PAGE_SOURCE, "space:pages");
});
