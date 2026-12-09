import assert from "node:assert/strict";
import { test } from "node:test";
import {
  extractActionBindings,
  extractAppRequestEffect,
  nornValueToEvaluatedValue,
  summarizeNornValueShape,
  unwrapAnsweredValue,
} from "../src/norn-evaluated-value.ts";
import { text, variant } from "../src/vendor/norn/runtime/value.ts";

test("nornValueToEvaluatedValue unwraps Answered(v) and bounds large lists cleanly", () => {
  const rec = {
    type: "record",
    fields: {
      total: { type: "int", value: "20" },
      siteOwner: { type: "int", value: "19" },
      ok: { type: "bool", value: true },
    },
  };
  const wrapped = variant("Answered", rec);
  assert.deepEqual(unwrapAnsweredValue(wrapped), rec);

  const evaluated = nornValueToEvaluatedValue(wrapped);
  assert.equal(evaluated.kind, "record");
  assert.equal(evaluated.typeLabel, "record(3)");
  assert.deepEqual(evaluated.value, { total: 20, siteOwner: 19, ok: true });
  assert.equal(evaluated.truncated, undefined);

  const bigList = {
    type: "list",
    values: Array.from({ length: 120 }, (_, i) => ({ type: "int", value: String(i) })),
  };
  const bounded = nornValueToEvaluatedValue(bigList);
  assert.equal(bounded.kind, "list");
  assert.equal(bounded.typeLabel, "list<120>");
  assert.equal(bounded.totalItems, 120);
  assert.equal(bounded.truncated, true);
  assert.equal(bounded.value.length, 100);
});

test("extractAppRequestEffect captures REPL signature, binding, and zero-data shape without leaking private payloads", () => {
  const source = `
    let sites = Actions.read(readSites, { target: "/webmasters/v3/sites", text: "select=siteEntry[].{siteUrl}" })->wait?
    let planned = Actions.read(planPatch, { target: "PATCH:/v1/pages/123", text: "intent=\\"Archive\\"" })->wait?
    let ready = Actions.prepare(writePatch, { target: "PATCH:/v1/pages/123", text: "digest=abc intent=\\"Archive\\"" })->wait?
  `;
  assert.deepEqual(extractActionBindings(source), [
    { verb: "read", binding: "sites" },
    { verb: "read", binding: "planned" },
    { verb: "prepare", binding: "ready" },
  ]);

  const replyValue = {
    type: "record",
    fields: {
      summary: text("SECRET_CUSTOMER_EMAIL@example.com"),
      body: {
        type: "list",
        values: [
          { type: "record", fields: { siteUrl: text("sc-domain:secret.example") } },
          { type: "record", fields: { siteUrl: text("sc-domain:two.example") } },
        ],
      },
    },
  };
  assert.equal(summarizeNornValueShape(replyValue), "list<2>");
  assert.doesNotMatch(JSON.stringify(summarizeNornValueShape(replyValue)), /SECRET_CUSTOMER_EMAIL|secret\.example/u);

  const effect = extractAppRequestEffect({
    id: "r1",
    verb: "read",
    holder: "app:googlesearchconsole",
    candidates: null,
    excluded: [],
    delegatedBy: null,
    epoch: 0,
    text: "api_read",
    conditions: {},
    about: null,
    context: null,
    options: null,
    form: null,
    action: {
      app: "googlesearchconsole",
      name: "api_read",
      input: {
        type: "record",
        fields: {
          target: text("/webmasters/v3/sites"),
          text: text("select=siteEntry[].{siteUrl,permissionLevel}"),
        },
      },
      prepared: null,
    },
    by: null,
    openedAt: 1_000,
    reply: { tag: "Answered", value: replyValue },
    settledAt: 1_240,
    detached: false,
  }, "Google Search Console", "sites");

  assert.deepEqual(effect, {
    appId: "googlesearchconsole",
    appName: "Google Search Console",
    action: "api_read",
    verb: "read",
    binding: "sites",
    method: "GET",
    target: "/webmasters/v3/sites",
    select: "siteEntry[].{siteUrl,permissionLevel}",
    shape: "list<2>",
    private: true,
  });
});
