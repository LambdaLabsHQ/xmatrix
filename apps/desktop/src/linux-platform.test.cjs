const assert = require("node:assert/strict");
const test = require("node:test");

let mod;

test.before(async () => {
  mod = await import("./linux-platform.ts");
});

function fakeCommandLine(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    hasSwitch(name) {
      return values.has(name);
    },
    getSwitchValue(name) {
      return values.get(name) ?? "";
    },
    appendSwitch(name, value = "") {
      values.set(name, value);
    },
  };
}

test("configureLinuxWaylandFlags sets ozone-platform-hint=auto on Linux unless overridden", () => {
  const macCli = fakeCommandLine();
  assert.equal(mod.configureLinuxWaylandFlags(macCli, { platform: "darwin", env: {} }), false);
  assert.equal(macCli.values.size, 0);

  const linuxCli = fakeCommandLine();
  assert.equal(mod.configureLinuxWaylandFlags(linuxCli, { platform: "linux", env: {} }), true);
  assert.equal(linuxCli.getSwitchValue("ozone-platform-hint"), "auto");

  const withEnv = fakeCommandLine();
  assert.equal(
    mod.configureLinuxWaylandFlags(withEnv, {
      platform: "linux",
      env: { ELECTRON_OZONE_PLATFORM_HINT: "x11" },
    }),
    false,
  );
  assert.equal(withEnv.values.size, 0);

  const withExplicitPlatform = fakeCommandLine({ "ozone-platform": "wayland" });
  assert.equal(
    mod.configureLinuxWaylandFlags(withExplicitPlatform, { platform: "linux", env: {} }),
    false,
  );
  assert.equal(withExplicitPlatform.values.has("ozone-platform-hint"), false);

  const withExplicitHint = fakeCommandLine({ "ozone-platform-hint": "x11" });
  assert.equal(
    mod.configureLinuxWaylandFlags(withExplicitHint, { platform: "linux", env: {} }),
    false,
  );
  assert.equal(withExplicitHint.getSwitchValue("ozone-platform-hint"), "x11");
});

test("linuxPlatformSupportsUpdateChecks requires a non-empty APPIMAGE env var", () => {
  assert.equal(mod.linuxPlatformSupportsUpdateChecks({}), false);
  assert.equal(mod.linuxPlatformSupportsUpdateChecks({ APPIMAGE: "   " }), false);
  assert.equal(
    mod.linuxPlatformSupportsUpdateChecks({ APPIMAGE: "/home/dev/Applications/xMatrix.AppImage" }),
    true,
  );
});

test("stripAppImageEnv removes AppImage variables and AppDir LD_LIBRARY_PATH entries", () => {
  const plain = { PATH: "/usr/bin", LD_LIBRARY_PATH: "/usr/local/lib" };
  assert.deepEqual(mod.stripAppImageEnv(plain), plain);

  const inside = {
    PATH: "/usr/bin",
    APPIMAGE: "/home/dev/xMatrix.AppImage",
    APPDIR: "/tmp/.mount_xMatri123",
    ARGV0: "/home/dev/xMatrix.AppImage",
    OWD: "/home/dev",
    LD_LIBRARY_PATH: "/tmp/.mount_xMatri123/usr/lib:/opt/custom/lib:/tmp/.mount_xMatri123",
  };
  assert.deepEqual(mod.stripAppImageEnv(inside), {
    PATH: "/usr/bin",
    LD_LIBRARY_PATH: "/opt/custom/lib",
  });

  const onlyAppDir = {
    APPDIR: "/tmp/.mount_xMatri123",
    LD_LIBRARY_PATH: "/tmp/.mount_xMatri123/usr/lib",
  };
  assert.deepEqual(mod.stripAppImageEnv(onlyAppDir), {});
});

test("findColdLaunchDeepLink picks the first matching protocol argument", () => {
  assert.equal(mod.findColdLaunchDeepLink(["/opt/xmatrix/xmatrix", "--foo"]), null);
  assert.equal(
    mod.findColdLaunchDeepLink([
      "/opt/xmatrix/xmatrix",
      "--ozone-platform=wayland",
      "xmatrix://channel/abc",
      "xmatrix://channel/def",
    ]),
    "xmatrix://channel/abc",
  );
  assert.equal(mod.findColdLaunchDeepLink(["xmatrix://ignored-argv0"]), null);
});

test("linuxSystemdUnitPath respects XDG_CONFIG_HOME", () => {
  assert.equal(
    mod.linuxSystemdUnitPath("/home/dev", {}),
    "/home/dev/.config/systemd/user/xmatrix-daemon.service",
  );
  assert.equal(
    mod.linuxSystemdUnitPath("/home/dev", { XDG_CONFIG_HOME: "/home/dev/.xdg" }),
    "/home/dev/.xdg/systemd/user/xmatrix-daemon.service",
  );
});

test("posixPsDaemonArgs filters by UID when available", () => {
  assert.deepEqual(mod.posixPsDaemonArgs(1000), ["-u", "1000", "-o", "pid=,command="]);
  assert.deepEqual(mod.posixPsDaemonArgs(0), ["-u", "0", "-o", "pid=,command="]);
  assert.deepEqual(mod.posixPsDaemonArgs(undefined), ["-axo", "pid=,command="]);
});
