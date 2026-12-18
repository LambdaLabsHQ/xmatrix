const assert = require("node:assert/strict");
const test = require("node:test");
const { desktopUpdaterEventStep } = require("@xmatrix/protocol/desktop");

let readableUpdateErrorMessage;

test.before(async () => {
  const loaded = await import("./update-errors.ts");
  readableUpdateErrorMessage = loaded.readableUpdateErrorMessage;
});

test("readableUpdateErrorMessage explains macOS signature validation failures", () => {
  assert.match(
    readableUpdateErrorMessage(
      new Error("Code signature at URL file:///tmp/xMatrix.app did not pass validation")
    ),
    /reinstall it once; automatic updates will resume afterwards/
  );
  assert.match(
    readableUpdateErrorMessage(new Error("code failed to satisfy specified code requirement(s)")),
    /macOS could not verify this update/
  );
  assert.match(
    readableUpdateErrorMessage(new Error("Cannot download latest-linux.yml: 404")),
    /missing its platform manifest/
  );
});

test("readableUpdateErrorMessage preserves bounded actionable errors", () => {
  assert.equal(
    readableUpdateErrorMessage(new Error("network unavailable")),
    "network unavailable"
  );
  assert.match(
    readableUpdateErrorMessage(new Error("x".repeat(241))),
    /See the desktop logs/
  );
});

test("desktopUpdaterEventStep retains manual update context through download and native macOS validation", () => {
  const available = desktopUpdaterEventStep({
    event: "update_available",
    manualCheck: true,
    manualDownload: false,
    currentStatus: "checking",
  });
  assert.equal(available.nextStatus, "downloading");
  assert.equal(available.nextManualCheck, false);
  assert.equal(available.nextManualDownload, true);
  assert.equal(available.notifyUser, true);

  const downloaded = desktopUpdaterEventStep({
    event: "update_downloaded",
    manualCheck: available.nextManualCheck,
    manualDownload: available.nextManualDownload,
    currentStatus: available.nextStatus,
  });
  assert.equal(downloaded.nextStatus, "downloaded");
  assert.equal(downloaded.nextManualDownload, true);
  assert.equal(downloaded.notifyUser, true);

  const errorAfterManualDownload = desktopUpdaterEventStep({
    event: "update_error",
    manualCheck: false,
    manualDownload: downloaded.nextManualDownload,
    currentStatus: downloaded.nextStatus,
  });
  assert.equal(errorAfterManualDownload.showRecoveryDialog, true);
  assert.equal(errorAfterManualDownload.nextManualDownload, false);

  const errorDuringInstall = desktopUpdaterEventStep({
    event: "update_error",
    manualCheck: false,
    manualDownload: false,
    currentStatus: "installing",
  });
  assert.equal(errorDuringInstall.showRecoveryDialog, true);

  const quietBackgroundError = desktopUpdaterEventStep({
    event: "update_error",
    manualCheck: false,
    manualDownload: false,
    currentStatus: "downloading",
  });
  assert.equal(quietBackgroundError.showRecoveryDialog, false);
});
