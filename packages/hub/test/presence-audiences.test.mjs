import assert from "node:assert/strict";
import { test } from "node:test";

import { PresenceAudiences } from "../src/runtime-transport/presence-audiences.ts";

const INACTIVE_DO_MESSAGE =
  "Connection closed: this Durable Object instance is no longer active. Reconnect or retry the request.";

test("PresenceAudiences degrades cleanly on transient Durable Object teardown storage failures", async () => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);
  try {
    const syncInactiveStorage = {
      get() { throw new Error(INACTIVE_DO_MESSAGE); },
      put() { throw new Error(INACTIVE_DO_MESSAGE); },
      delete() { throw new Error(INACTIVE_DO_MESSAGE); },
      list() { throw new Error(INACTIVE_DO_MESSAGE); },
    };
    const audiences = new PresenceAudiences(syncInactiveStorage);
    const registration = { ownerUserId: "user-1", machineId: "machine-1", harness: "codex" };
    const audience = {
      channelId: "channel-1",
      spaceId: "space-1",
      readAt: Date.now(),
      registration,
      quotaCheckedThrough: 0,
    };

    await audiences.remember("instance-1", audience);
    assert.deepEqual(await audiences.audience("instance-1"), audience);
    await audiences.forget("instance-1");
    assert.equal(await audiences.audience("instance-1"), undefined);

    await audiences.rememberQuota(registration, undefined);
    assert.equal((await audiences.quota(registration))?.quota, undefined);
    await audiences.forgetSpace("space-1");

    assert.equal(warnings.length >= 4, true);
    assert.equal(
      warnings.every(([msg]) => msg === "Presence audience cache storage skipped during transient Durable Object failure"),
      true,
    );
  } finally {
    console.warn = originalWarn;
  }
});

test("PresenceAudiences rethrows non-transient storage failures", async () => {
  const audiences = new PresenceAudiences({
    async get() { throw new Error("disk corruption"); },
    async put() { throw new Error("disk corruption"); },
    async delete() { throw new Error("disk corruption"); },
    async list() { throw new Error("disk corruption"); },
  });
  await assert.rejects(() => audiences.forget("instance-1"), /disk corruption/u);
});
