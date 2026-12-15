const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SOURCE = fs.readFileSync(path.join(__dirname, "../../public/push-sw.js"), "utf8");

function loadWorker({ cachedShell, freshShell, fetchImpl, putError = null, onLine = true, openCache } = {}) {
  const listeners = new Map();
  const store = new Map(cachedShell ? [["/app", cachedShell]] : []);
  const fetched = [];
  const putCalls = [];
  const clientMessages = [];
  const response = (body, { status = 200, type = "basic", contentType = "text/html" } = {}) => ({
    ok: status >= 200 && status < 300,
    status,
    type,
    body,
    text: async () => body,
    headers: { get: () => contentType },
    clone() { return response(body, { status, type, contentType }); },
  });
  const keyOf = (key) => (typeof key === "string" ? key : key.url);
  const context = {
    URL,
    Response,
    Map,
    Set,
    Promise,
    Date,
    setTimeout,
    clearTimeout,
    self: {
      location: { origin: "https://beta.xmatrix.sh" },
      navigator: { onLine },
      clients: {
        matchAll: async () => [{ postMessage: (msg) => clientMessages.push(msg) }],
        claim: async () => {},
      },
      addEventListener: (type, listener) => listeners.set(type, listener),
    },
    caches: {
      open: openCache ?? (async () => ({
        match: async (key) => {
          const k = keyOf(key);
          return store.has(k) ? response(store.get(k)) : undefined;
        },
        put: async (key, value) => {
          const k = keyOf(key);
          putCalls.push({ key: k, status: value.status });
          if (putError) throw putError;
          store.set(k, value.body);
        },
        keys: async () => [...store.keys()],
        delete: async (key) => store.delete(keyOf(key)),
      })),
    },
    Request: class { constructor(url) { this.url = url; } },
    fetch: async (request, init) => {
      fetched.push({ url: typeof request === "string" ? request : request.url, init });
      if (fetchImpl) return fetchImpl(request, init);
      return response(freshShell);
    },
  };
  vm.runInNewContext(SOURCE, context);
  const dispatch = async (req) => {
    let responded = null;
    const waits = [];
    listeners.get("fetch")({
      request: req,
      respondWith: (promise) => { responded = promise; },
      waitUntil: (promise) => waits.push(Promise.resolve(promise)),
    });
    const result = await responded;
    await Promise.all(waits);
    return result;
  };
  const navigate = async (cache) => {
    const result = await dispatch({ method: "GET", url: "https://beta.xmatrix.sh/app", mode: "navigate", cache });
    return result.body;
  };
  const fetchStatic = (pathname, opts = {}) =>
    dispatch({
      method: "GET",
      url: `https://beta.xmatrix.sh${pathname}`,
      mode: "cors",
      credentials: "same-origin",
      ...opts,
    });
  const prepare = async (url = "https://beta.xmatrix.sh/app", origin = new URL(url).origin) => {
    const waits = [];
    listeners.get("message")({ origin, data: { type: "PREPARE_APP" }, source: { url }, waitUntil: p => waits.push(p) });
    await Promise.all(waits);
  };
  return { prepare, navigate, fetchStatic, fetched, putCalls, clientMessages, store, response };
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

test("a manual reload reaches the network immediately even if Cache Storage is unavailable", async () => {
  for (const mode of ["no-cache", "reload"]) {
    const worker = loadWorker({
      freshShell: "live",
      openCache: async () => { throw new Error("storage unavailable"); },
    });
    const loading = worker.navigate(mode);
    const requestsAtDispatch = worker.fetched.length;
    assert.equal(await loading, "live");
    assert.equal(requestsAtDispatch, 1);
    const script = await worker.fetchStatic("/assets/opening-12345678.js");
    assert.equal(script.status, 200);
  }
});

test("offline reload falls back to the last complete shell", async () => {
  const worker = loadWorker({ cachedShell: "held", fetchImpl: async () => { throw new Error("offline"); } });
  assert.equal(await worker.navigate("no-cache"), "held");
  assert.deepEqual(worker.clientMessages, []);
});

test("Cache.put NetworkError never breaks static chunk delivery or shell navigation", async () => {
  const putError = Object.assign(
    new Error("Failed to execute 'put' on 'Cache': Cache.put() encountered a network error"),
    { name: "NetworkError" },
  );
  const worker = loadWorker({
    freshShell: "<html>shell</html>",
    putError,
    fetchImpl: async (req) => {
      const url = typeof req === "string" ? req : req.url;
      if (url.includes("/assets/") || url.includes("/static/mermaid/") || url.includes("/_astro/")) {
        return worker.response("export const chunk = 1;", { contentType: "application/javascript" });
      }
      return worker.response("<html>shell</html>");
    },
  });

  const staticRes = await worker.fetchStatic("/assets/app-b6G8_k1-.js");
  assert.equal(staticRes.body, "export const chunk = 1;");
  const mermaidRes = await worker.fetchStatic("/static/mermaid/12.4.1/mermaid.esm.min.mjs");
  assert.equal(mermaidRes.body, "export const chunk = 1;");
  assert.equal(await worker.navigate("reload"), "<html>shell</html>");
  assert.equal(worker.putCalls.length, 3);
});

test("deduplicates concurrent static chunk fetches and skips non-200 Cache.put", async () => {
  let resolveFetch;
  let markStarted;
  const started = new Promise((resolve) => { markStarted = resolve; });
  const worker = loadWorker({
    fetchImpl: () => new Promise((resolve) => { resolveFetch = resolve; markStarted(); }),
  });

  const p1 = worker.fetchStatic("/_astro/main.xY7_9mCa.js");
  const p2 = worker.fetchStatic("/_astro/main.xY7_9mCa.js");
  await started;
  resolveFetch(worker.response("chunk-body", { contentType: "application/javascript" }));
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(worker.fetched.length, 1);
  assert.equal(worker.putCalls.length, 1);
  assert.equal(r1.body, "chunk-body");
  assert.equal(r2.body, "chunk-body");

  const partialWorker = loadWorker({
    fetchImpl: async () => partialWorker.response("partial", { status: 206, contentType: "application/javascript" }),
  });
  const partialRes = await partialWorker.fetchStatic("/assets/part-abcdef12.js");
  assert.equal(partialRes.status, 206);
  assert.equal(partialWorker.putCalls.length, 0);
});

test("retries a transient static chunk failure once and relays throttled SW_ERROR only on persistent failure", async () => {
  let attempts = 0;
  const recovering = loadWorker({
    fetchImpl: async () => {
      attempts += 1;
      if (attempts === 1) throw new TypeError("Failed to fetch");
      return recovering.response("recovered", { contentType: "application/javascript" });
    },
  });
  const ok = await recovering.fetchStatic("/assets/retry-1234abcd.js");
  assert.equal(attempts, 2);
  assert.equal(ok.body, "recovered");
  assert.equal(recovering.clientMessages.length, 0);

  const failing = loadWorker({
    fetchImpl: async () => { throw new TypeError("Failed to fetch"); },
  });
  const errRes = await failing.fetchStatic("/assets/broken-1234abcd.js");
  assert.equal(errRes.type, "error");
  assert.equal(failing.fetched.length, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(failing.clientMessages)), [
    { type: "SW_ERROR", kind: "static_asset_fetch_failed", path: "/assets/broken-1234abcd.js" },
  ]);

  // Same path within cooldown is throttled; aborted client request skips retry and reporting.
  await failing.fetchStatic("/assets/broken-1234abcd.js");
  assert.equal(failing.clientMessages.length, 1);

  const ac = new AbortController();
  ac.abort();
  const aborted = await failing.fetchStatic("/assets/aborted-1234abcd.js", { signal: ac.signal });
  assert.equal(aborted.type, "error");
  assert.equal(failing.clientMessages.length, 1);
});

test("a first visit stages the complete shell and a broken deployment cannot evict it", async () => {
  const shell = name => '<meta name="xmatrix-opening-files" content="/assets/' + name + '-12345678.js /assets/theme-abcdefgh.css">';
  let version = "first";
  let broken = false;
  const worker = loadWorker({ fetchImpl: async (req, init) => {
    const url = typeof req === "string" ? req : req.url;
    if (url === "/app") return worker.response(shell(version));
    assert.equal(init.credentials, "omit");
    if (url.endsWith(".css")) return worker.response("style", { contentType: "text/css" });
    if (broken) return worker.response("not a JS file");
    return worker.response(version, { contentType: "application/javascript" });
  } });
  await worker.prepare();
  assert.equal(worker.store.get("/app"), shell("first"));
  assert.equal(worker.putCalls.at(-1).key, "/app");
  version = "second";
  broken = true;
  assert.equal(await worker.navigate("default"), shell("first"));
  assert.equal(worker.store.get("/app"), shell("first"));
  assert.equal(worker.store.get("/assets/first-12345678.js"), "first");
  broken = false;
  assert.equal(await worker.navigate("default"), shell("first"));
  assert.equal(worker.store.get("/app"), shell("second"));
  assert.equal(worker.store.get("/assets/second-12345678.js"), "second");
  assert.equal(worker.fetched.filter(r => r.url.endsWith(".css")).length, 1);
});

test("shell staging accepts only same-origin hashed assets and app clients", async () => {
  for (const entry of ["/api/session", "//other.test/app.js", "/assets/../api/stored-12345678.js", "/assets/a.js"]) {
    const worker = loadWorker({ cachedShell: "held", freshShell: '<meta name="xmatrix-opening-files" content="' + entry + '">' });
    await worker.prepare("https://other.test/app");
    await worker.prepare("https://beta.xmatrix.sh/app", "https://other.test");
    await worker.prepare("https://beta.xmatrix.sh/app", "");
    await worker.prepare("https://beta.xmatrix.sh/login");
    assert.equal(worker.fetched.length, 0);
    await worker.prepare();
    assert.deepEqual(worker.fetched.map(r => r.url), ["/app"]);
    assert.equal(worker.store.get("/app"), "held");
  }
});
