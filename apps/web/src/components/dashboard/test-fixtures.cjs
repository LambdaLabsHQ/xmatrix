"use strict";

/**
 * Shared fixtures for dashboard unit tests: deterministic clocks, fake sockets,
 * message/row/instance/channel factories, and minimal DOM/React-SSR stubs.
 */

const fs = require("node:fs");
const path = require("node:path");
const { transpileTypeScript } = require("./typescript-require.cjs");

const WEB_SRC = path.resolve(__dirname, "../..");

/** Deterministic manual clock for setTimeout/clearTimeout-driven logic. */
function createTestClock(initialNow = 0) {
  let now = initialNow;
  let nextTimerId = 0;
  const timers = new Map();
  return {
    now: () => now,
    setTimeout(callback, delay = 0) {
      const id = ++nextTimerId;
      timers.set(id, { callback, at: now + Math.max(0, delay) });
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    advance(targetMs) {
      while (true) {
        const next = [...timers.entries()]
          .filter(([, timer]) => timer.at <= targetMs)
          .sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        now = next[1].at;
        timers.delete(next[0]);
        next[1].callback();
      }
      now = targetMs;
    },
    advanceBy(deltaMs) {
      this.advance(now + deltaMs);
    },
    pending: () => timers.size,
  };
}

/** Minimal WebSocket-like double supporting open, binary/text frames, and close. */
function createFakeWebSocket() {
  const listeners = new Map();
  const sent = [];
  const socket = {
    readyState: 0,
    sent,
    closed: false,
    closeCode: undefined,
    addEventListener(type, listener, options) {
      const list = listeners.get(type) ?? [];
      list.push({ listener, once: Boolean(options?.once) });
      listeners.set(type, list);
    },
    removeEventListener(type, listener) {
      const list = listeners.get(type);
      if (!list) return;
      listeners.set(type, list.filter((entry) => entry.listener !== listener));
    },
    emit(type, event = {}) {
      const list = listeners.get(type) ?? [];
      const remaining = [];
      for (const entry of list) {
        entry.listener(event);
        if (!entry.once) remaining.push(entry);
      }
      listeners.set(type, remaining);
    },
    open() {
      socket.readyState = 1;
      socket.emit("open", {});
    },
    send(data) {
      sent.push(data);
    },
    receiveBinary(bytes) {
      const copy = bytes.slice();
      socket.emit("message", { data: copy.buffer });
    },
    receiveJson(payload) {
      socket.emit("message", { data: JSON.stringify(payload) });
    },
    close(code = 1000, reason = "") {
      if (socket.closed) return;
      socket.closed = true;
      socket.closeCode = code;
      socket.readyState = 3;
      socket.emit("close", { code, reason });
    },
  };
  return socket;
}

/** Factory for a persisted timeline message object. */
function makeMessage(seq, extra = {}) {
  const id = extra.id ?? extra.messageId ?? `msg-${seq}`;
  return {
    id,
    messageId: id,
    sequence: seq,
    channelId: "ch-1",
    author: "Daniel",
    senderKind: "user",
    body: `Message ${seq}`,
    sentAt: `2026-12-03T20:00:${String(seq % 60).padStart(2, "0")}.000Z`,
    ...extra,
  };
}

/** Factory for a timeline row used by attention/view/folding projections. */
function makeTimelineRow(id, extra = {}) {
  return {
    id: `message:${id}`,
    messageId: id,
    author: "Daniel",
    body: `Body of ${id}`,
    sentAt: "2026-12-03T20:00:00.000Z",
    senderKind: "user",
    ...extra,
  };
}

/** Factory for an online agent instance fixture. */
function makeOnlineInstance(id, label = "claude:1", extra = {}) {
  const [agentName = "claude", channelInstanceId = "1"] = label.split(":");
  return {
    id,
    channelId: "ch-1",
    channelInstanceId,
    label,
    agentName,
    status: "busy",
    registration: { ownerUserId: "user-1", machineId: "m-1", harness: agentName },
    connectedAt: "2026-12-03T19:00:00.000Z",
    lastSeenAt: "2026-12-03T20:00:00.000Z",
    ...extra,
  };
}

/** Factory for a workspace channel summary. */
function makeChannel(id, extra = {}) {
  return {
    id,
    name: id,
    updatedAt: "2026-12-03T20:00:00.000Z",
    ...extra,
  };
}

/** Isolated module loader with dependency overrides for React SSR component tests. */
function createIsolatedTsLoader(baseDir, overrides = {}) {
  const modules = new Map();
  function resolveLocal(fromDir, id) {
    const base = id.startsWith("@/")
      ? path.join(WEB_SRC, id.slice(2))
      : path.resolve(fromDir, id);
    const candidates = [
      `${base}.ts`,
      `${base}.tsx`,
      path.join(base, "index.ts"),
      path.join(base, "index.tsx"),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) return candidate;
    }
    return null;
  }
  function load(file) {
    const abs = path.resolve(baseDir, file);
    if (modules.has(abs)) return modules.get(abs);
    const compiled = transpileTypeScript(fs.readFileSync(abs, "utf8"), { fileName: abs, jsx: true });
    const mod = { exports: {} };
    modules.set(abs, mod.exports);
    const { pathToFileURL } = require("node:url");
    const wrapped = `${compiled}\n//# sourceURL=${pathToFileURL(abs).href}`;
    new Function("exports", "require", "module", wrapped)(
      mod.exports,
      (id) => {
        if (Object.prototype.hasOwnProperty.call(overrides, id)) return overrides[id];
        if (id.startsWith(".") || id.startsWith("@/")) {
          const target = resolveLocal(path.dirname(abs), id);
          if (target) {
            const relKey = path.relative(baseDir, target);
            if (Object.prototype.hasOwnProperty.call(overrides, relKey)) return overrides[relKey];
            return load(target);
          }
        }
        return require(id);
      },
      mod,
    );
    modules.set(abs, mod.exports);
    return mod.exports;
  }
  return { load };
}

function flushMicrotasks(delayMs = 15) {
  return new Promise((resolve) => setTimeout(resolve, delayMs));
}

module.exports = {
  createTestClock,
  createFakeWebSocket,
  makeMessage,
  makeTimelineRow,
  makeOnlineInstance,
  makeChannel,
  createIsolatedTsLoader,
  flushMicrotasks,
};
