import type { AppUpdater } from "electron-updater";
import { desktopUpdaterInitStep, type DesktopUpdateState } from "@xmatrix/protocol/desktop";

type UpdaterModule = typeof import("./updater-module");
type UpdaterInitPhase = "uninit" | "initializing" | "ready" | "disabled";

export function loadAutoUpdater(): AppUpdater {
  // Load our ahead-of-time compiled static-import wrapper via CommonJS
  // require() so electron-updater stays off the cold-launch path without
  // crossing Node's ESM cjs-module-lexer heuristic.
  const { getElectronAutoUpdater }: UpdaterModule = require("./updater-module");
  const updater = getElectronAutoUpdater();
  if (!updater || typeof updater.checkForUpdates !== "function") {
    throw new Error("electron-updater did not export autoUpdater.");
  }
  return updater;
}

export function createAutoUpdaterInitializer<T>(options: {
  readonly checksEnabled: () => boolean;
  readonly isQuitting: () => boolean;
  readonly getCurrentStatus: () => DesktopUpdateState;
  readonly onStatusChange: (status: DesktopUpdateState) => void;
  readonly setup: () => Promise<T | null>;
}): () => Promise<T | null> {
  let initPhase: UpdaterInitPhase = "uninit";
  let inFlight: Promise<T | null> | null = null;
  let configured: T | null = null;

  return () => {
    const begin = desktopUpdaterInitStep({
      initPhase,
      event: "begin_init",
      checksEnabled: options.checksEnabled(),
      isQuitting: options.isQuitting(),
      currentStatus: options.getCurrentStatus(),
    });
    initPhase = begin.nextInitPhase;
    if (begin.statusChanged) {
      options.onStatusChange(begin.nextStatus);
    }
    if (begin.waitInFlight && inFlight) {
      return inFlight;
    }
    if (!begin.shouldRunSetup) {
      return Promise.resolve(configured);
    }
    inFlight = options
      .setup()
      .then((result) => {
        const done = desktopUpdaterInitStep({
          initPhase,
          event: result && !options.isQuitting() ? "init_succeeded" : "init_aborted_quitting",
          checksEnabled: options.checksEnabled(),
          isQuitting: options.isQuitting(),
          currentStatus: options.getCurrentStatus(),
        });
        initPhase = done.nextInitPhase;
        configured = done.nextInitPhase === "ready" ? result : null;
        if (done.statusChanged) {
          options.onStatusChange(done.nextStatus);
        }
        if (done.nextInitPhase !== "ready") {
          inFlight = null;
        }
        return configured;
      })
      .catch((error) => {
        const failed = desktopUpdaterInitStep({
          initPhase,
          event: "init_failed",
          checksEnabled: options.checksEnabled(),
          isQuitting: options.isQuitting(),
          currentStatus: options.getCurrentStatus(),
        });
        initPhase = failed.nextInitPhase;
        configured = null;
        inFlight = null;
        throw error;
      });
    return inFlight;
  };
}
