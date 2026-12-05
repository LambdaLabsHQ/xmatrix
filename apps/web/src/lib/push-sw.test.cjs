const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SOURCE = fs.readFileSync(path.join(__dirname, "../../public/push-sw.js"), "utf8");

function loadWorker({ cachedShell, freshShell }) {
  const listeners = new Map();
  const store = new Map(cachedShell ? [["/app", cachedShell]] : []);
  const fetched = [];
  const response = (body) => ({
    ok: true,
    type: "basic",
    body,
    headers: { get: () => "text/html" },
    clone() { return response(body); },
  });
  const context = {
    URL,
    self: {
      location: { origin: "https://beta.xmatrix.sh" },
      addEventListener: (type, listener) => listeners.set(type, listener),
    },
    caches: {
      open: async () => ({
        match: async (key) => (store.has(key) ? response(store.get(key)) : undefined),
        put: async (key, value) => { store.set(key, value.body); },
      }),
    },
    Request: class { constructor(url) { this.url = url; } },
    fetch: async (request) => {
      fetched.push(typeof request === "string" ? request : request.url);
      return response(freshShell);
    },
  };
  vm.runInNewContext(SOURCE, context);
  const navigate = async (cache) => {
    let responded = null;
    const waits = [];
    listeners.get("fetch")({
      request: { method: "GET", url: "https://beta.xmatrix.sh/app", mode: "navigate", cache },
      respondWith: (promise) => { responded = promise; },
      waitUntil: (promise) => waits.push(promise),
    });
    const result = await responded;
    await Promise.all(waits);
    return result.body;
  };
  return { navigate, fetched, store };
}

test("an ordinary open serves the cached shell at once and refreshes it behind", async () => {
  const worker = loadWorker({ cachedShell: "old", freshShell: "new" });
  assert.equal(await worker.navigate("default"), "old");
  assert.equal(worker.store.get("/app"), "new");
});

test("a reload the person asks for (\u2318R no-cache, hard reload) gets the live deploy, not the cached shell", async () => {
  for (const mode of ["no-cache", "reload"]) {
    const worker = loadWorker({ cachedShell: "old", freshShell: "new" });
    assert.equal(await worker.navigate(mode), "new", `${mode} reload must reach the network`);
    assert.equal(worker.store.get("/app"), "new");
  }
});
