import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import { MessageAuthorityError } from "@xmatrix/db";
import {
  registerBlockRevisionRoutes,
  sanitizeBlockRevisionHistory,
} from "../src/index-routes-block-revisions.ts";

function revision(overrides) {
  return {
    blockId: "msg-1",
    revision: 1,
    kind: "create",
    basedOnRevision: null,
    authors: [{ kind: "user", id: "user-1", label: "Daniel" }],
    body: "Original human block",
    payloadBundleBase64: "secret-bundle",
    createdAt: "2026-12-02T17:00:00.000Z",
    updatedAt: "2026-12-02T17:00:00.000Z",
    ...overrides,
  };
}

function buildApp(deps) {
  const app = new Hono();
  registerBlockRevisionRoutes(app, {
    requireAuth: async () => ({ id: "user-1", email: "daniel@example.test" }),
    mutationActor: async () => ({
      principal: { kind: "user", id: "user-1" },
      from: { kind: "user", id: "user-1", label: "Daniel" },
    }),
    ...deps,
  });
  return app;
}

test("sanitizeBlockRevisionHistory strips payloadBundleBase64 and redacts recall/delete history", () => {
  const sanitized = sanitizeBlockRevisionHistory({
    blockId: "msg-1",
    channelId: "ch-1",
    homeContainerId: "ch-1",
    currentVersion: 3,
    recalledAt: null,
    revisions: [
      revision({ revision: 3, kind: "edit", basedOnRevision: 2, body: "After recall" }),
      revision({ revision: 2, kind: "recall", basedOnRevision: 1, body: null }),
      revision({ revision: 1, kind: "create", body: "Pre-recall sensitive text" }),
    ],
  });
  assert.equal("payloadBundleBase64" in sanitized.revisions[0], false);
  assert.equal(sanitized.revisions[0].body, "After recall");
  assert.equal(sanitized.revisions[1].body, null);
  assert.equal(sanitized.revisions[2].body, null);
});

test("GET /revisions clamps limit and returns sanitized revision history", async () => {
  let receivedInput = null;
  const app = buildApp({
    history: async (_env, input) => {
      receivedInput = input;
      return {
        blockId: input.blockId,
        channelId: input.channelId,
        homeContainerId: input.channelId,
        currentVersion: 2,
        recalledAt: null,
        revisions: [
          revision({
            revision: 2,
            kind: "edit",
            basedOnRevision: 1,
            authors: [{ kind: "agent", id: "agent:claude", label: "claude:1" }],
            body: "Agent revised block",
          }),
          revision({ revision: 1, kind: "create", body: "Original human block" }),
        ],
      };
    },
  });

  const res = await app.request("/api/channels/ch-1/messages/msg-1/revisions?limit=999", {
    method: "GET",
  });
  assert.equal(res.status, 200);
  assert.equal(receivedInput.limit, 50);
  const json = await res.json();
  assert.equal(json.currentVersion, 2);
  assert.equal(json.revisions.length, 2);
  assert.equal(json.revisions[0].body, "Agent revised block");
  assert.equal("payloadBundleBase64" in json.revisions[0], false);
});

test("POST /undo forwards targetRevision/expectedEntityVersion and surfaces 409 conflicts", async () => {
  let receivedUndo = null;
  const app = buildApp({
    undo: async (_env, channelId, input) => {
      receivedUndo = { channelId, input };
      if (input.expectedEntityVersion === 1) {
        throw new MessageAuthorityError("block_undo_conflict", 409, "Concurrent edit detected");
      }
      return {
        entityVersion: 3,
        restoredFromRevision: 1,
        message: {
          messageId: "msg-1",
          channelId,
          body: "Original human block",
          editedAt: "2026-12-02T17:10:00.000Z",
          editedBy: { kind: "user", label: "Daniel", userId: "user-1" },
        },
      };
    },
  });

  const okRes = await app.request("/api/channels/ch-1/messages/msg-1/undo", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ targetRevision: 1, expectedEntityVersion: 2 }),
  });
  assert.equal(okRes.status, 200);
  const okJson = await okRes.json();
  assert.equal(okJson.ok, true);
  assert.equal(okJson.message.body, "Original human block");
  assert.equal(receivedUndo.input.targetRevision, 1);
  assert.equal(receivedUndo.input.expectedEntityVersion, 2);

  const conflictRes = await app.request("/api/channels/ch-1/messages/msg-1/undo", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ expectedEntityVersion: 1 }),
  });
  assert.equal(conflictRes.status, 409);
  const conflictJson = await conflictRes.json();
  assert.equal(conflictJson.code, "block_undo_conflict");
});
