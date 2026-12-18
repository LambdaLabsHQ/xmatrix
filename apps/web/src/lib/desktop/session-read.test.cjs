const assert = require("node:assert/strict");
const test = require("node:test");
require("../../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

test("nativeSessionRead.take consumes an inlined window slot once and clears it", async (t) => {
  const prevWindow = globalThis.window;
  const fakeResponse = new Response(JSON.stringify({ session: null }), { status: 200 });
  const fakePromise = Promise.resolve(fakeResponse);
  globalThis.window = {
    __xmatrixNativeSessionRead: fakePromise,
    setTimeout: () => 0,
  };
  t.after(() => { globalThis.window = prevWindow; });

  const { nativeSessionRead } = require("./session-read.ts");
  const taken = await nativeSessionRead.take(false);
  assert.equal(taken, fakeResponse);
  assert.equal("__xmatrixNativeSessionRead" in globalThis.window, false);
});
