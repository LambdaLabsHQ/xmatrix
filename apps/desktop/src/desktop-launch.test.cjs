const test = require("node:test");
const assert = require("node:assert/strict");

test("the desktop connects to the app, the current Hub and sign-in origins", async () => {
  const { startupOrigins } = await import("./desktop-launch.ts");
  assert.deepEqual([...startupOrigins("https://beta.xmatrix.page/app")],
    ["https://beta.xmatrix.page", "https://hub.xmatrix.page", "https://auth.xmatrix.page"]);
  assert.deepEqual([...startupOrigins("http://localhost:3001/app")], ["http://localhost:3001"]);
  assert.equal(startupOrigins("file:///app").size, 0);
});

test("process timings belong only to the first document of the first window", async () => {
  const { DesktopLaunchClock } = await import("./desktop-launch.ts");
  let now = 250;
  const clock = new DesktopLaunchClock(() => now);
  assert.ok(clock.claim(9));
  assert.equal(clock.read(9), null);
  clock.navigated();
  now = 600;
  clock.shown();
  now = 800;
  clock.shown();
  assert.deepEqual(clock.read(9), { processToNavigation: 250, windowShown: 600 });
  assert.equal(clock.claim(10), false);
  assert.equal(clock.read(10), null);
  clock.navigated();
  assert.equal(clock.read(9), null);
  assert.equal(clock.claim(11), false);
});
