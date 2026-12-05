import assert from "node:assert/strict";
import test from "node:test";
import { routingDefaultCatalogRow, routingLaunchBackfillModel } from "../dist/agent-routing.js";

test("routingDefaultCatalogRow enforces authoritative isDefault ahead of earlier parameterModel", () => {
  const catalog = [
    { model: "claude-opus-5-5", description: "", efforts: [], quotaScopes: ["Claude & GPT"] },
    { model: "gemini-4-neon-high", description: "", efforts: [], isDefault: true, quotaScopes: ["Gemini"] },
  ];
  assert.equal(routingDefaultCatalogRow(catalog, "claude-opus-5-5")?.model, "gemini-4-neon-high");
  assert.equal(
    routingDefaultCatalogRow(catalog, "claude-opus-5-5", { allowParameterFallback: false })?.model,
    "gemini-4-neon-high",
  );
  const withoutDefault = catalog.map(({ isDefault: _drop, ...rest }) => rest);
  assert.equal(routingDefaultCatalogRow(withoutDefault, "claude-opus-5-5")?.model, "claude-opus-5-5");
  assert.equal(
    routingDefaultCatalogRow(withoutDefault, "claude-opus-5-5", { allowParameterFallback: false }),
    undefined,
  );
});

test("routingLaunchBackfillModel never fabricates model: from another instance's parameterModel on multi-model harnesses", () => {
  const multiWithoutDefault = [
    { model: "claude-opus-5-5", description: "", efforts: [], quotaScopes: ["Claude & GPT"] },
    { model: "gemini-4-neon-high", description: "", efforts: [], quotaScopes: ["Gemini"] },
  ];
  const multiWithDefault = [
    multiWithoutDefault[0],
    { ...multiWithoutDefault[1], isDefault: true },
  ];

  assert.equal(
    routingLaunchBackfillModel({
      hasExplicitTag: false,
      useRuntimeDefault: true,
      supportsNativeModel: true,
      catalog: multiWithoutDefault,
      parameterModel: "claude-opus-5-5",
    }),
    undefined,
    "multi-model runtime-default launch without authoritative isDefault must omit model backfill",
  );
  assert.equal(
    routingLaunchBackfillModel({
      hasExplicitTag: false,
      useRuntimeDefault: true,
      supportsNativeModel: true,
      catalog: multiWithDefault,
      parameterModel: "claude-opus-5-5",
    }),
    "gemini-4-neon-high",
  );
  assert.equal(
    routingLaunchBackfillModel({
      hasExplicitTag: false,
      useRuntimeDefault: true,
      writtenModel: "claude-opus-5-5",
      supportsNativeModel: true,
      catalog: multiWithDefault,
      parameterModel: "gemini-4-neon-high",
    }),
    "claude-opus-5-5",
  );
  assert.equal(
    routingLaunchBackfillModel({
      hasExplicitTag: true,
      useRuntimeDefault: true,
      supportsNativeModel: true,
      catalog: multiWithDefault,
      parameterModel: "gemini-4-neon-high",
    }),
    undefined,
  );
  assert.equal(
    routingLaunchBackfillModel({
      hasExplicitTag: false,
      useRuntimeDefault: true,
      supportsNativeModel: true,
      catalog: [{ model: "single-model", description: "", efforts: [] }],
      parameterModel: "single-model",
    }),
    "single-model",
  );
});
