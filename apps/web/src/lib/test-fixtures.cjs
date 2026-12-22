"use strict";

/**
 * Shared fixtures for apps/web/src/lib unit tests: storage doubles,
 * mock fetch helpers, and deterministic global patching with clean restore.
 */

/** In-memory Web Storage double (localStorage / sessionStorage). */
function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial).map(([k, v]) => [String(k), String(v)]));
  return {
    get length() {
      return store.size;
    },
    key(index) {
      return [...store.keys()][index] ?? null;
    },
    getItem(key) {
      return store.has(String(key)) ? store.get(String(key)) : null;
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    },
    removeItem(key) {
      store.delete(String(key));
    },
    clear() {
      store.clear();
    },
    snapshot() {
      return Object.fromEntries(store.entries());
    },
  };
}

/** Build a minimal JSON Response for fetch stubs. */
function jsonResponse(body, init = {}) {
  const status = init.status ?? 200;
  const headers = new Headers(init.headers ?? { "content-type": "application/json" });
  return new Response(JSON.stringify(body), { status, headers });
}

/** Temporarily patch properties on `target` and return a restore function. */
function patchGlobals(entries, target = globalThis) {
  const saved = [];
  for (const [key, value] of Object.entries(entries)) {
    const hadOwn = Object.prototype.hasOwnProperty.call(target, key);
    const descriptor = hadOwn ? Object.getOwnPropertyDescriptor(target, key) : undefined;
    saved.push({ key, hadOwn, descriptor });
    if (value === undefined) {
      delete target[key];
    } else {
      Object.defineProperty(target, key, {
        value,
        configurable: true,
        writable: true,
        enumerable: true,
      });
    }
  }
  return () => {
    for (let i = saved.length - 1; i >= 0; i -= 1) {
      const { key, hadOwn, descriptor } = saved[i];
      if (hadOwn && descriptor) {
        Object.defineProperty(target, key, descriptor);
      } else {
        delete target[key];
      }
    }
  };
}

module.exports = {
  createMemoryStorage,
  jsonResponse,
  patchGlobals,
};
