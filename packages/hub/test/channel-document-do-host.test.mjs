import assert from "node:assert/strict";
import test from "node:test";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";

test("document access outages close for reconnect, while confirmed revocation stops the editor", async () => {
  const { ChannelDocumentDoHost } = await loadCommonJsSourceModule(
    new URL("../src/channel-document-do-host.ts", import.meta.url),
    name => {
      if (name === "./channel-document-session") return { ChannelDocumentSession: class {
        hasClient() { return true; }
      } };
      if (name === "./postgres-message-authority") return {
        channelDocumentSessionAccess: async env => env.read(),
        postgresMessageFailure: error => ({ status: error.status ?? 500 }),
      };
      return {};
    },
  );
  const attachment = { kind: "channel-doc", connectionId: "one", principal: { id: "alice" },
    channelId: "flow", windowScopeHash: "scope", canEdit: true, canAppend: true };
  for (const [read, expected, status] of [
    [() => { throw new Error("database unavailable"); }, 1013, 503],
    [() => { throw Object.assign(new Error("missing"), { status: 404 }); }, 4003, 403],
    [() => ({ canRead: false, canWrite: true }), 4003, 403],
    [() => ({ canRead: true, canWrite: false }), 4003, 403],
    [() => ({ canRead: true, canWrite: true }), "pong"],
  ]) {
    const events = [];
    const socket = { deserializeAttachment: () => attachment,
      send: text => events.push(text), close: code => events.push(code) };
    const host = new ChannelDocumentDoHost({ getWebSockets: () => [socket] }, { read });
    await host.onRequest(new Request("https://session/internal/channel-doc/ticket", {
      method: "POST", body: JSON.stringify({ ...attachment, ticket: "one" }),
    }));
    await host.onSocketMessage(socket, "ping");
    assert.deepEqual(events, [expected]);
    await host.revalidate();
    if (status) {
      assert.deepEqual(events, [expected, expected]);
      const upgrade = await host.onRequest(new Request("https://session/ws-channel-doc", {
        headers: { upgrade: "websocket", "x-xmatrix-channel-doc-ticket": "one" },
      }));
      assert.equal(upgrade.status, status);
    } else assert.deepEqual(events, ["pong"]);
  }
});
