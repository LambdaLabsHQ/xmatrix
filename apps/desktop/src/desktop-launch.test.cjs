const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");

function slowWindow() {
  const window = new EventEmitter();
  window.loadURL = test.mock.fn(() => new Promise(() => {}));
  window.show = test.mock.fn(() => window.emit("show"));
  return window;
}

test("New Window starts loading and shows immediately, without taking focus again on first paint", async t => {
  const { loadDesktopWindow } = await import("./desktop-launch.ts");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const window = slowWindow();
  const url = "https://beta.xmatrix.page/app";
  loadDesktopWindow(window, url, slowWindow());
  assert.deepEqual(window.loadURL.mock.calls.map(call => call.arguments), [[url]]);
  assert.equal(window.show.mock.callCount(), 1);
  t.mock.timers.tick(2_000);
  window.emit("ready-to-show");
  assert.equal(window.show.mock.callCount(), 1);
});

test("a slow startup shows once at the deadline, even with a late first paint", async t => {
  const { loadDesktopWindow } = await import("./desktop-launch.ts");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const window = slowWindow();
  loadDesktopWindow(window, "https://xmatrix.page/app", null);
  t.mock.timers.tick(1_499);
  assert.equal(window.show.mock.callCount(), 0);
  t.mock.timers.tick(1);
  assert.equal(window.show.mock.callCount(), 1);
  window.emit("ready-to-show");
  assert.equal(window.show.mock.callCount(), 1);
});

test("first paint, early reveal and close each cancel the startup deadline", async t => {
  const { loadDesktopWindow } = await import("./desktop-launch.ts");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const event of ["ready-to-show", "show", "closed"]) {
    const window = slowWindow();
    loadDesktopWindow(window, "https://xmatrix.page/app", null);
    window.emit(event);
    const expected = event === "ready-to-show" ? 1 : 0;
    assert.equal(window.show.mock.callCount(), expected, event);
    window.emit("ready-to-show");
    t.mock.timers.tick(2_000);
    assert.equal(window.show.mock.callCount(), expected, event);
  }
});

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
