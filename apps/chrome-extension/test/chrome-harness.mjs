export function makeJwt(expSeconds, sub = "user-1") {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ sub, exp: expSeconds })).toString("base64url");
  return `${header}.${payload}.sig`;
}

export function createStorageArea(initial = {}, { asyncYield = false, clone = false } = {}) {
  const data = clone ? structuredClone(initial) : { ...initial };
  const readValue = (k) => (clone ? structuredClone(data[k]) : data[k]);
  return {
    data,
    peek(key) {
      return data[key];
    },
    async get(keys) {
      let out;
      if (keys == null) out = clone ? structuredClone(data) : { ...data };
      else if (typeof keys === "string") out = keys in data ? { [keys]: readValue(keys) } : {};
      else if (Array.isArray(keys)) {
        out = {};
        for (const k of keys) if (k in data) out[k] = readValue(k);
      } else {
        out = {};
        for (const [k, def] of Object.entries(keys)) out[k] = k in data ? readValue(k) : def;
      }
      if (asyncYield) {
        const snapshot = structuredClone(out);
        await new Promise((resolve) => setImmediate(resolve));
        return snapshot;
      }
      return out;
    },
    async set(patch) {
      for (const [k, v] of Object.entries(patch)) {
        data[k] = clone ? structuredClone(v) : v;
      }
    },
    async remove(keys) {
      for (const k of Array.isArray(keys) ? keys : [keys]) delete data[k];
    },
  };
}

export function createEvent() {
  const listeners = [];
  return {
    listeners,
    addListener(fn) {
      listeners.push(fn);
    },
    fire(...args) {
      return listeners.map((fn) => fn(...args));
    },
  };
}

export function fakeAlarms() {
  const active = new Map();
  return {
    active,
    async create(name, info) {
      active.set(name, info);
    },
    async clear(name) {
      return active.delete(name);
    },
  };
}

export function fakeClock(start = 1_700_000_000_000) {
  let current = start;
  let nextId = 1;
  const timers = new Map();
  return {
    now: () => current,
    setTimer(fn, ms) {
      const id = nextId++;
      timers.set(id, { at: current + ms, fn });
      return id;
    },
    clearTimer(id) {
      timers.delete(id);
    },
    async advance(ms) {
      current += ms;
      for (const [id, timer] of Array.from(timers.entries())) {
        if (timer.at <= current) {
          timers.delete(id);
          await timer.fn();
        }
      }
    },
  };
}

export function mockTabsChrome({ tabs = [], session = {}, local = {} } = {}) {
  const calls = { updatedTabs: [], focusedWindows: [], createdTabs: [] };
  const localArea = createStorageArea(local);
  const sessionArea = createStorageArea(session);
  const api = {
    tabs: {
      async get(id) {
        const found = tabs.find((tab) => tab.id === id);
        if (!found) throw new Error("No tab with id");
        return found;
      },
      async query(filter = {}) {
        return tabs.filter((tab) => filter.active === undefined || tab.active === filter.active);
      },
      async update(id, props) {
        calls.updatedTabs.push({ id, props });
        return { id, ...props };
      },
      async create(props) {
        calls.createdTabs.push(props);
        return { id: 999, ...props };
      },
    },
    windows: {
      async update(id, props) {
        calls.focusedWindows.push({ id, props });
        return { id, ...props };
      },
    },
    storage: { local: localArea, session: sessionArea },
  };
  return { api, calls, local: localArea.data, session: sessionArea.data };
}

export function fakeHub(routes) {
  const calls = [];
  const fetch = async (url, init) => {
    const { pathname, search } = new URL(url);
    calls.push({
      path: pathname + search,
      method: init.method,
      headers: init.headers,
      credentials: init.credentials,
      body: init.body && JSON.parse(init.body),
    });
    const answer = await routes[`${init.method} ${pathname}`]?.(calls.at(-1));
    if (!answer) return new Response(JSON.stringify({ error: "not found" }), { status: 404 });
    return new Response(JSON.stringify(answer.json ?? {}), { status: answer.status ?? 200 });
  };
  return { calls, deps: { fetch, hubUrl: "https://hub.test", version: "4.7.3" } };
}
