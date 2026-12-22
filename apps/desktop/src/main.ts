import { execFile, spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import {
  desktopUpdaterCheckAdmission,
  desktopUpdaterEventStep,
  releaseNotesPath,
} from "@xmatrix/protocol/desktop";
import { installAgentPreset } from "./agent-preset-install";
import os from "node:os";
import path from "node:path";
import {
  app,
  BrowserWindow,
  Menu,
  Notification,
  clipboard,
  dialog,
  ipcMain,
  nativeImage,
  nativeTheme,
  powerMonitor,
  pushNotifications,
  screen,
  session,
  systemPreferences,
  type IpcMainInvokeEvent,
  type MessageBoxOptions,
  type MenuItemConstructorOptions,
  net,
  shell,
} from "electron";
import {
  desktopPermissionCheckDecision,
  desktopPermissionDecision,
} from "./media-permissions";
import { configureDesktopWebRtcAudioFlags } from "./webrtc-audio-flags";
import {
  LINUX_DAEMON_SYSTEMD_UNIT,
  configureLinuxWaylandFlags,
  findColdLaunchDeepLink,
  linuxPlatformSupportsUpdateChecks,
  linuxSystemdUnitPath,
  posixPsDaemonArgs,
  stripAppImageEnv,
} from "./linux-platform";
import {
  commandLooksLikeXmatrixDaemon,
  daemonLockReadRefused,
  daemonStatusChanged,
  parseDaemonLockPid,
  parsePsDaemonProcesses,
  windowsDaemonTaskForceStopScript,
  windowsPowerShellCommand,
  type ExistingDaemonProcess,
} from "./daemon-owner";
import {
  augmentPath as augmentCliPath,
  extractProbeVersion,
  resolveCliExecutable as resolveCliExecutablePath,
  resolveLauncherCandidates,
} from "./cli-executable";
import {
  desktopCliSeedPath,
  installCliFromSeed,
  seedInstallUsedWindowsRunKey,
  type DesktopCliInstallResult,
} from "./cli-seed-install";
import {
  daemonProcessChangeTracker,
  defaultCliRunner,
  importCliSession,
  readCliContext,
  readCliPrivacySettings,
  resolveSessionCli,
  writeCliPrivacySetting,
  type DesktopCliContext,
  type DesktopCliPrivacyKey,
  type DesktopCliPrivacySettings,
} from "./cli-context";
import {
  type DesktopCliSessionPayload,
  type DesktopCliSessionSaveResult,
  type DesktopSessionHandoff,
} from "./cli-session";
import type {
  DesktopAgentPresetDiscovery,
  DesktopAgentPresetInput,
  DesktopDaemonFailure,
  DesktopDaemonFailureStage,
  DesktopDaemonState,
  DesktopDaemonStatus,
  DesktopLauncherProbeAttempt,
  DesktopSetupStatus,
  DesktopUpdateState,
  DesktopUpdateStatus,
  DesktopWorkspaceCandidate,
} from "./desktop-ipc-types";
import {
  dockBadgeText,
  planNotification,
  type DesktopBadgeState,
  type DesktopNotificationPayload,
} from "./notifications";
import { readableUpdateErrorMessage } from "./update-errors";
import { createAutoUpdaterInitializer, loadAutoUpdater } from "./auto-updater";
import { installWhenIdle } from "./idle-update-install";
import { DesktopLaunchClock, loadDesktopWindow, startupOrigins } from "./desktop-launch";
import { desktopUpdateFeedUrl, desktopWebUrl, isDesktopWebOrigin } from "./release-channel";
import { daemonFailureNeedsLogin, redactDaemonDetail } from "./daemon-failure";
import { DEFAULT_SHELL_BACKGROUND_COLOR, desktopTitleBarOptions } from "./window-chrome";
import { isVisibleLoadFailure, loadFailurePage } from "./load-failure";
import { planWindowOpen } from "./window-navigation";
import { deepLinkAppPath } from "./deep-link";
import { signInServiceId } from "./sign-in-services";
import { clearAllSignInServiceSessions, signInWithWindow } from "./sign-in-window";
import {
  authorizeInBrowser,
  cancelBrowserAuthorization,
  hubSignInStartUrl,
  isRedirectParam,
  type BrowserAuthorizationRequest,
} from "./browser-authorization";
import {
  aggregateBadge,
  appSpaceKey,
  cascadeBounds,
  findWindowForTarget,
  pickPrimaryWindowId,
  resolveInternalAppUrl,
} from "./window-registry";

const APP_PROTOCOL = "xmatrix";
const SITE_ORIGIN = "https://xmatrix.page";
const CLI_INSTALL_URL = `${SITE_ORIGIN}/docs`;
const MANUAL_DOWNLOAD_URL = `${SITE_ORIGIN}/download`;
const UPDATE_CHECK_DELAY_MS = 15_000;
const UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;
const DAEMON_HEARTBEAT_INTERVAL_MS = 30_000;
const DAEMON_RESTART_DELAY_MS = 2_000;
// Windows scans through PowerShell and CIM, whose cold start alone can pass
// two seconds; a scan cut short reads as "no daemon" while one runs.
const DAEMON_PROCESS_SCAN_TIMEOUT_MS = process.platform === "win32" ? 10_000 : 2_000;
const DAEMON_ONLINE_WAIT_ATTEMPTS = 8;
const DAEMON_ONLINE_WAIT_DELAY_MS = 500;
const DAEMON_OUTPUT_MAX_CHARS = 4_000;
const DAEMON_LOCK_FILE_NAME = "daemon.lock";
const DESKTOP_SETUP_VERSION = 1;
const MAC_DAEMON_LAUNCH_AGENT_LABEL = "sh.xmatrix.daemon";
const WINDOWS_DAEMON_TASK_NAME = "xmatrix-daemon";
const WINDOWS_DAEMON_RUN_KEY_PATH = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const WINDOWS_DAEMON_RUN_VALUE_NAME = "xMatrixDaemon";
/** The page lays its window frame out around these (apps/web globals.css,
 * "The window frame"): the lights are centred on the rail and on the 52px
 * band across the top. The page owns all frame CSS; the shell injects none. */
const MAC_TRAFFIC_LIGHT_POSITION = { x: 12, y: 19 };

type DesktopNotificationReply = {
  channelId: string;
  body: string;
  /**
   * The window that raised the notification. A reply belongs to the window that
   * was showing that Space, not to whichever window happens to be focused when
   * the user answers the banner.
   */
  targetWindowId?: number;
};

type DesktopPathValidationResult = {
  ok: boolean;
  path?: string;
  canonicalCwd?: string;
  displayName?: string;
  error?: string;
};

type DesktopRuntimeCheckResult = {
  ok: boolean;
  runtime: string;
  path?: string;
  version?: string;
  error?: string;
};

/**
 * Every open shell window, oldest first. The shell is multi-window so one user
 * can work in two Spaces at once; a Space is only a web route, so a second
 * Space is a second window in the same Electron session (shared cookies,
 * and IndexedDB — exactly like a second browser tab).
 */
const appWindows: BrowserWindow[] = [];
let lastFocusedWindowId: number | null = null;
/** Each window's own unread report; the dock carries one badge for all of them. */
const windowBadges = new Map<number, DesktopBadgeState>();
type PendingLaunchRoute = { kind: "deep-link" | "app-url"; url: string };
const pendingLaunchRoutes: PendingLaunchRoute[] = [];
let desktopSessionEpoch = 0;
let cliContextGeneration = 0;
let cliSessionQueue: Promise<unknown> = Promise.resolve();
const pendingNotificationReplies: DesktopNotificationReply[] = [];
let updateCheckTimer: NodeJS.Timeout | null = null;
let checkingForUpdates = false;
let manualUpdateCheck = false;
let updateDownloadStartedFromManualCheck = false;
let updateStatus: DesktopUpdateStatus = createUpdateStatus("idle");
let daemonStatus: DesktopDaemonStatus = createDaemonStatus("stopped");
let daemonProcess: ChildProcess | null = null;
let daemonHeartbeatTimer: NodeJS.Timeout | null = null;
let daemonHeartbeatInFlight = false;
let daemonRestartTimer: NodeJS.Timeout | null = null;
let daemonKeepAliveEnabled = false;
let daemonStartInFlight: Promise<DesktopDaemonStatus> | null = null;
/** Why the last start failed; shown and reported until the daemon runs again. */
let lastDaemonFailure: DesktopDaemonFailure | null = null;
/** Last session import outcome, scoped to the caller's userId (no tokens or prior owner info). */
let lastSessionHandoff: DesktopSessionHandoff | null = null;
/** Installing the seed failed: keep-alive restarts leave it until the person retries. */
let seedInstallFailure: { message: string; failure: DesktopDaemonFailure } | null = null;
/** The CLI reported this Machine has no name yet (session import): setup from the seed names it. */
let machineNameRequired = false;
let appIsQuitting = false;
// The CLI's answer to `session show` (including the token the sync transport needs).
let selectedCliContext: DesktopCliContext | null = null;
let desktopCliContextReady: Promise<void> = Promise.resolve();

// Dev-only: an isolated userData dir lets an unpackaged dev instance run
// (and take its own single-instance lock) while the installed app is open.
const devUserDataDir = process.env.XMATRIX_DESKTOP_USER_DATA_DIR;
if (devUserDataDir && !app.isPackaged) {
  app.setPath("userData", devUserDataDir);
}

const singleInstanceLock = app.requestSingleInstanceLock();

if (!singleInstanceLock) {
  app.quit();
}

app.setName("xMatrix");
configureDesktopWebRtcAudioFlags(app.commandLine);
configureLinuxWaylandFlags(app.commandLine, { platform: process.platform, env: process.env });

if (singleInstanceLock && process.platform !== "darwin") {
  const initialDeepLink = findColdLaunchDeepLink(process.argv, APP_PROTOCOL);
  if (initialDeepLink) {
    pendingLaunchRoutes.push({ kind: "deep-link", url: initialDeepLink });
  }
}

/** The page a window opens: this build's channel's Web, unless a development override names another. */
function getStartUrl(): string {
  return normalizeAppUrl(
    process.env.XMATRIX_DESKTOP_DEV_URL ||
      process.env.XMATRIX_DESKTOP_WEB_URL ||
      desktopWebUrl(app.getVersion())
  );
}

function getWebOrigin(): string {
  const url = new URL(getStartUrl());
  return url.origin;
}

function normalizeAppUrl(value: string): string {
  const url = new URL(value);
  if (url.pathname === "/" || url.pathname === "") {
    url.pathname = "/app";
  }
  return url.toString();
}

function isTrustedAppUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol === `${APP_PROTOCOL}:`) {
      return true;
    }

    if (!["http:", "https:"].includes(url.protocol)) {
      return false;
    }

    return isTrustedWebOrigin(url) || isLocalDevOrigin(url);
  } catch {
    return false;
  }
}

/** This build's own channel's Web; an override of the start page never widens this. */
function isTrustedWebOrigin(url: URL): boolean {
  return isDesktopWebOrigin(url, app.getVersion());
}

function isLocalDevOrigin(url: URL): boolean {
  if (app.isPackaged || !["http:", "https:"].includes(url.protocol)) {
    return false;
  }

  return url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "::1";
}

function trustedSenderOrigin(event: IpcMainInvokeEvent): string | null {
  const frameUrl = event.senderFrame?.url || event.sender.getURL();
  try {
    const url = new URL(frameUrl);
    return isTrustedWebOrigin(url) || isLocalDevOrigin(url) ? url.origin : null;
  } catch {
    return null;
  }
}

function isTrustedSender(event: IpcMainInvokeEvent): boolean {
  return trustedSenderOrigin(event) !== null;
}

function openExternalUrl(value: string): void {
  const plan = planWindowOpen(value);
  if (plan.kind === "external") {
    void shell.openExternal(plan.url);
  }
}

function secureIpc<T extends unknown[], R>(
  handler: (event: IpcMainInvokeEvent, ...args: T) => R
) {
  return async (event: IpcMainInvokeEvent, ...args: T) => {
    if (!isTrustedSender(event)) {
      throw new Error("Untrusted xMatrix desktop bridge caller");
    }
    // Page assets may load during CLI startup, but the bridge must never
    // observe an uninitialized CLI context.
    await desktopCliContextReady;
    if (!isTrustedSender(event)) {
      throw new Error("Untrusted xMatrix desktop bridge caller");
    }
    return handler(event, ...args);
  };
}

function applyDesktopNativeTheme(): void {
  if (process.platform !== "win32") return;
  nativeTheme.themeSource = "light";
}

function liveWindows(): BrowserWindow[] {
  return appWindows.filter((window) => !window.isDestroyed());
}

/**
 * The window a window-less action belongs to: a menu command, a deep link, a
 * dialog with no obvious parent. Follows the focused window so the user's
 * attention decides, and falls back to the last one they touched.
 */
function primaryWindow(): BrowserWindow | null {
  const id = pickPrimaryWindowId(
    appWindows.map((window) => ({
      id: window.id,
      destroyed: window.isDestroyed(),
      focused: !window.isDestroyed() && window.isFocused(),
    })),
    lastFocusedWindowId
  );
  return id === null ? null : appWindows.find((window) => window.id === id) ?? null;
}

function canReceive(window: BrowserWindow | null): window is BrowserWindow {
  return Boolean(window && !window.isDestroyed() && !window.webContents.isDestroyed());
}

/** Shell state (update, daemon, profile) is process-wide: every window hears it. */
function broadcastToWindows(channel: string, payload: unknown): void {
  for (const window of liveWindows()) {
    if (canReceive(window)) window.webContents.send(channel, payload);
  }
}

function senderWindow(event: IpcMainInvokeEvent): BrowserWindow | null {
  return BrowserWindow.fromWebContents(event.sender);
}

function newWindowPosition(openedFrom: BrowserWindow | null) {
  const size = { width: 1280, height: 860 };
  const anchor = openedFrom && !openedFrom.isDestroyed() ? openedFrom.getBounds() : null;
  const display = anchor
    ? screen.getDisplayMatching(anchor)
    : screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  return cascadeBounds(anchor, display.workArea, size);
}

const firstLaunch = new DesktopLaunchClock();

function preconnectStartupOrigins(startUrl: string): void {
  for (const url of startupOrigins(startUrl)) {
    try {
      session.defaultSession.preconnect({ url, numSockets: 2 });
    } catch {
      // Preconnect is a best-effort warm-up hint.
    }
  }
}

function resolveLinuxWindowIcon(): string | undefined {
  if (process.platform !== "linux") return undefined;
  const candidates = app.isPackaged
    ? [path.join(process.resourcesPath, "icon.png")]
    : [path.join(__dirname, "..", "build", "icon-source.png"), path.join(process.resourcesPath, "icon.png")];
  return candidates.find((candidate) => fs.existsSync(candidate));
}

function createWindow(targetUrl?: string): BrowserWindow {
  applyDesktopNativeTheme();
  const startUrl = targetUrl || getStartUrl();
  preconnectStartupOrigins(startUrl);
  const openedFrom = primaryWindow();
  const { x, y } = newWindowPosition(openedFrom);
  const linuxIcon = resolveLinuxWindowIcon();
  const window = new BrowserWindow({
    width: 1280,
    height: 860,
    x,
    y,
    minWidth: 980,
    minHeight: 680,
    show: false,
    title: "xMatrix",
    ...(linuxIcon ? { icon: linuxIcon } : {}),
    ...desktopTitleBarOptions(process.platform, MAC_TRAFFIC_LIGHT_POSITION),
    backgroundColor: DEFAULT_SHELL_BACKGROUND_COLOR,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      additionalArguments: [`--xmatrix-app-version=${app.getVersion()}`],
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // A window put away on a Mac still holds the connection that notifies;
      // its timers must keep their pace for the connection to stay alive.
      backgroundThrottling: false,
    },
  });
  appWindows.push(window);
  const launchId = window.webContents.id;
  if (firstLaunch.claim(launchId)) {
    window.webContents.on("did-start-navigation", details => {
      if (details.isMainFrame && !details.isSameDocument) firstLaunch.navigated();
    });
    window.once("show", () => firstLaunch.shown());
  }

  // A failed load is not handled by the page, which never arrived: the window
  // shows what happened in the app's paper and tries again on its own.
  window.webContents.on("did-fail-load", (_event, errorCode, _description, validatedUrl, isMainFrame) => {
    if (!isVisibleLoadFailure(errorCode, isMainFrame, validatedUrl)) return;
    const failedUrl = validatedUrl || startUrl;
    void window.loadURL(loadFailurePage(failedUrl, !net.isOnline(), DEFAULT_SHELL_BACKGROUND_COLOR))
      .catch(() => undefined);
    if (!window.isVisible()) window.show();
  });
  window.webContents.on("render-process-gone", (_event, details) => {
    clearPendingAppLinksForWindow(window.id);
    if (details.reason !== "clean-exit" && !window.isDestroyed()) window.webContents.reload();
  });

  window.webContents.on("did-finish-load", () => {
    sendUpdateStatus();
    sendDaemonStatus();
    flushPendingNotificationReplies();
    scheduleEvidenceShots(window);
  });

  window.on("focus", () => {
    lastFocusedWindowId = window.id;
  });

  // Native full screen hides the traffic lights; the page drops their band.
  window.on("enter-full-screen", () => {
    window.webContents.send("desktop:full-screen-changed", true);
  });
  window.on("leave-full-screen", () => {
    window.webContents.send("desktop:full-screen-changed", false);
  });

  window.webContents.setWindowOpenHandler(({ url }) => {
    openExternalUrl(url);
    return { action: "deny" };
  });

  window.webContents.on("will-navigate", (event, url) => {
    if (isTrustedAppUrl(url)) {
      return;
    }

    event.preventDefault();
    openExternalUrl(url);
  });

  // On a Mac, closing the last window puts it away and the app goes on running
  // with its connection, as chat apps do there: a message that arrives is
  // still notified. Quitting closes it for good.
  window.on("close", (event) => {
    if (process.platform !== "darwin" || appIsQuitting || liveWindows().length !== 1) return;
    event.preventDefault();
    if (window.isFullScreen()) {
      window.once("leave-full-screen", () => window.hide());
      window.setFullScreen(false);
    } else {
      window.hide();
    }
  });

  window.on("closed", () => {
    clearPendingAppLinksForWindow(window.id);
    const index = appWindows.indexOf(window);
    if (index >= 0) appWindows.splice(index, 1);
    if (lastFocusedWindowId === window.id) lastFocusedWindowId = null;
    // A closed window's unreads are no longer on screen anywhere; drop them
    // from the badge rather than leaving a count nothing can clear.
    windowBadges.delete(window.id);
    refreshDockBadge();
  });

  loadDesktopWindow(window, startUrl, openedFrom);
  window.once("ready-to-show", () => {
    while (pendingLaunchRoutes.length > 0) {
      const next = pendingLaunchRoutes.shift();
      if (!next) break;
      if (next.kind === "deep-link") {
        openDeepLink(next.url);
      } else {
        openAppPath(next.url, window);
      }
    }
  });
  return window;
}

/**
 * Open `targetUrl` in a window of its own, unless a window already holds that
 * Space — then raise that one instead of creating a duplicate view of it.
 *
 * `navigateExisting` says whether the reused window should also be sent to the
 * exact URL. A deep link or notification names a destination and must land on
 * it; "open this Space in a new window" only names a Space, so navigating
 * would yank an already-open window off the channel the user is reading.
 */
// Links the page was asked to open itself, each with what to do if it cannot.
type PendingAppLinkEntry = {
  windowId: number;
  timer: NodeJS.Timeout;
  fallback: () => void;
};
const pendingAppLinks = new Map<number, PendingAppLinkEntry>();
let nextAppLinkId = 1;
const OPEN_IN_PAGE_TIMEOUT_MS = 10_000;

function clearPendingAppLinksForWindow(windowId: number): void {
  for (const [id, entry] of Array.from(pendingAppLinks.entries())) {
    if (entry.windowId !== windowId) continue;
    clearTimeout(entry.timer);
    pendingAppLinks.delete(id);
  }
}

/**
 * Take an open window to an address inside the app. The page is asked to go
 * there itself, which keeps what it holds (a draft, its scroll, its
 * connection); only a page that cannot is loaded afresh.
 */
function openInPage(window: BrowserWindow, targetUrl: string) {
  const id = nextAppLinkId++;
  const fallback = () => {
    if (!window.isDestroyed()) void window.loadURL(targetUrl);
  };
  const timer = setTimeout(() => {
    const entry = pendingAppLinks.get(id);
    if (!entry) return;
    pendingAppLinks.delete(id);
    entry.fallback();
  }, OPEN_IN_PAGE_TIMEOUT_MS);
  pendingAppLinks.set(id, { windowId: window.id, timer, fallback });
  window.webContents.send("desktop:open-app-link", id, targetUrl);
}

function openWindowForUrl(
  targetUrl: string,
  { navigateExisting }: { navigateExisting: boolean }
): BrowserWindow {
  const existingId = findWindowForTarget(
    appWindows.map((window) => ({
      id: window.id,
      destroyed: window.isDestroyed(),
      focused: !window.isDestroyed() && window.isFocused(),
      url: window.isDestroyed() ? "" : window.webContents.getURL(),
    })),
    targetUrl
  );
  const existing = existingId === null
    ? null
    : appWindows.find((window) => window.id === existingId) ?? null;
  if (existing && !existing.isDestroyed()) {
    if (navigateExisting && existing.webContents.getURL() !== targetUrl) {
      openInPage(existing, targetUrl);
    }
    revealWindow(existing);
    return existing;
  }
  return createWindow(targetUrl);
}

/**
 * Dev-only capture hook for automated desktop UI verification: when
 * XMATRIX_DESKTOP_SHOT_PATH is set (and the app is unpackaged), write a
 * capture of the main window page there a few seconds after load.
 */
function scheduleEvidenceShots(window: BrowserWindow) {
  const shotPath = process.env.XMATRIX_DESKTOP_SHOT_PATH;
  if (!shotPath || app.isPackaged) return;
  const delayMs = Number(process.env.XMATRIX_DESKTOP_SHOT_DELAY_MS || "6000");
  setTimeout(() => {
    void (async () => {
      try {
        if (window.isDestroyed()) return;
        const page = await window.webContents.capturePage();
        fs.writeFileSync(shotPath, page.toPNG());
        console.log(`xMatrix evidence shots written to ${shotPath}`);
      } catch (error) {
        console.warn("xMatrix evidence shot failed", error);
      }
    })();
  }, delayMs);
}

function buildMenu() {
  const updateMenuItem = desktopUpdateMenuItem(updateStatus);
  const template: MenuItemConstructorOptions[] = [
    {
      label: "xMatrix",
      submenu: [
        { role: "about" },
        ...updateMenuItem,
        { type: "separator" },
        {
          // Leave Ctrl/⌘+N to the Web workspace's New flow shortcut; native
          // macOS menu accelerators run before renderer keydown.
          label: "New Window",
          click: () => {
            // A bare /app window lands in the working Space; switching Space in
            // it is what gives the user two Spaces side by side.
            createWindow();
          },
        },
        {
          // macOS keeps Close in the app/File menu, not in the Window menu the
          // windowMenu role builds; without it a second window can only be
          // closed from the traffic light.
          label: "Close Window",
          accelerator: "CommandOrControl+W",
          role: "close",
        },
        { type: "separator" },
        {
          label: "Open xMatrix",
          accelerator: "CommandOrControl+1",
          click: () => openAppPath("/app"),
        },
        {
          label: "Open Overview",
          accelerator: "CommandOrControl+2",
          click: () => openAppPath("/app?view=overview"),
        },
        {
          label: "Open Docs",
          accelerator: "CommandOrControl+3",
          click: () => openAppPath("/docs"),
        },
        { type: "separator" },
        {
          label: "Check xMatrix CLI",
          click: () => {
            void (async () => {
              const result = await checkCliInstalled();
              const options = {
                type: result.installed ? "info" : "warning",
                message: result.installed ? "xMatrix CLI is installed" : "xMatrix CLI was not found",
                detail: result.installed
                  ? [result.version, result.path ? `Location: ${result.path}` : ""]
                      .filter(Boolean)
                      .join("\n") || "The xmatrix command is available."
                  : "Install it from the docs, then reopen xMatrix.",
                buttons: result.installed ? ["OK"] : ["Open Docs", "OK"],
              } as const;
              const response = await showMessageBox(options);
              if (!result.installed && response.response === 0) {
                openExternalUrl(CLI_INSTALL_URL);
              }
            })();
          },
        },
        {
          label: "Start Daemon",
          click: () => {
            void startDaemonBestEffort();
          },
        },
        {
          label: "Stop Daemon",
          click: () => {
            void stopDaemon();
          },
        },
        {
          label: "Restart Daemon",
          click: () => {
            void restartDaemon();
          },
        },
        {
          label: "Daemon Status...",
          click: () => {
            const status = getDaemonStatus();
            const options: MessageBoxOptions = {
              type: status.state === "running" ? "info" : "warning",
              message: `xMatrix daemon: ${status.state}`,
              detail: [status.pid ? `PID: ${status.pid}` : "", status.message || ""]
                .filter(Boolean)
                .join("\n"),
              buttons: ["OK"],
            };
            void showMessageBox(options);
          },
        },
        {
          type: "separator",
        },
        { role: "hide" },
        { role: "hideOthers" },
        { role: "unhide" },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "forceReload" },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    {
      label: "Window",
      // macOS keeps the live list of open windows in whichever menu carries the
      // windowMenu role; with more than one window that list is how the user
      // moves between Spaces, so let the platform own this menu.
      ...(process.platform === "darwin"
        ? { role: "windowMenu" as const }
        : {
            submenu: [
              { role: "minimize" as const },
              { role: "zoom" as const },
              { role: "close" as const },
            ],
          }),
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function desktopUpdateMenuItem(status: DesktopUpdateStatus): MenuItemConstructorOptions[] {
  const targetVersion = formatAppVersion(status.version);

  if (status.state === "downloaded") {
    return [
      {
        label: targetVersion ? `Install ${targetVersion}...` : "Install Update...",
        click: () => {
          void installDownloadedUpdate();
        },
      },
    ];
  }

  if (status.state === "downloading") {
    const progress = status.percent === undefined ? "" : ` ${Math.round(status.percent)}%`;
    return [
      {
        label: targetVersion
          ? `Downloading ${targetVersion}${progress}`
          : `Downloading Update${progress}`,
        enabled: false,
      },
    ];
  }

  if (status.state === "available") {
    return [
      {
        label: targetVersion ? `Update to ${targetVersion}...` : "Update xMatrix...",
        click: () => {
          void installDownloadedUpdate();
        },
      },
    ];
  }

  if (status.state === "checking") {
    return [
      {
        label: "Checking for Updates...",
        enabled: false,
      },
    ];
  }

  if (status.state === "installing") {
    return [
      {
        label: targetVersion ? `Installing ${targetVersion}...` : "Installing Update...",
        enabled: false,
      },
    ];
  }

  if (status.state === "error") {
    return [
      {
        label: "Check for Updates...",
        click: () => void checkForUpdates(true),
      },
      {
        label: "Download Update Manually...",
        click: () => openExternalUrl(MANUAL_DOWNLOAD_URL),
      },
    ];
  }

  return [
    {
      label: "Check for Updates...",
      click: () => void checkForUpdates(true),
    },
  ];
}

function refreshApplicationMenu() {
  if (!app.isReady()) return;
  buildMenu();
}

function formatAppVersion(version: string | undefined) {
  const value = version?.trim();
  if (!value) return "";
  return /^v/i.test(value) ? value : `v${value}`;
}

function openAppPath(pathname: string, inWindow?: BrowserWindow | null) {
  const url = new URL(pathname, getWebOrigin());
  const window = inWindow && !inWindow.isDestroyed() ? inWindow : primaryWindow();
  if (window) {
    openInPage(window, url.toString());
    revealWindow(window);
  } else if (app.isReady()) {
    createWindow(url.toString());
  } else {
    pendingLaunchRoutes.push({ kind: "app-url", url: url.toString() });
  }
}

function openDeepLink(value: string) {
  if (!value.startsWith(`${APP_PROTOCOL}:`)) return;
  openAppPath(deepLinkAppPath(value, APP_PROTOCOL));
}

function setDockBadge(state: DesktopBadgeState) {
  if (process.platform !== "darwin" || !app.dock) {
    return;
  }
  app.dock.setBadge(dockBadgeText(state));
}

/**
 * Recompute the single dock badge from what every open window last reported.
 * A window reports the Space it is showing, so two Spaces add up and two
 * windows on one Space do not.
 */
function refreshDockBadge() {
  const reports = liveWindows().flatMap((window) => {
    const state = windowBadges.get(window.id);
    if (!state) return [];
    const url = window.webContents.isDestroyed() ? "" : window.webContents.getURL();
    return [{
      key: appSpaceKey(url) ?? `window:${window.id}`,
      mentionCount: state.mentionCount ?? 0,
    }];
  });
  setDockBadge(aggregateBadge(reports));
}

function showMessageBox(options: MessageBoxOptions) {
  const parent = primaryWindow();
  return parent ? dialog.showMessageBox(parent, options) : dialog.showMessageBox(options);
}

function revealWindow(window: BrowserWindow) {
  if (window.isDestroyed()) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

function focusMainWindow() {
  const window = primaryWindow();
  if (!window) {
    createWindow();
    return;
  }

  revealWindow(window);
}

function openNotificationTarget(
  payload: DesktopNotificationPayload,
  originWindowId?: number
) {
  const originWindow = originWindowId === undefined
    ? null
    : appWindows.find((window) => window.id === originWindowId) ?? null;
  const rawUrl = typeof payload.url === "string" ? payload.url.trim() : "";
  if (rawUrl) {
    try {
      const target = new URL(rawUrl, getWebOrigin()).toString();
      if (isTrustedAppUrl(target)) {
        // Land in the window that already holds this Space rather than
        // navigating whichever window is focused away from its own Space.
        openWindowForUrl(target, { navigateExisting: true });
        return;
      }
    } catch {
      // Fall through to channel/app focus.
    }
  }

  const channelId = typeof payload.channelId === "string" ? payload.channelId.trim() : "";
  if (channelId) {
    openAppPath(`/app?channel=${encodeURIComponent(channelId)}`, originWindow);
    return;
  }

  if (originWindow && !originWindow.isDestroyed()) {
    revealWindow(originWindow);
    return;
  }
  focusMainWindow();
}

function getNotificationSettings() {
  const supported = Notification.isSupported();
  return {
    supported,
    permission: supported ? "granted" : "unsupported",
    alert: supported,
    badge: process.platform === "darwin",
    sound: supported,
  };
}

function updateChecksEnabled() {
  return (
    app.isPackaged &&
    platformSupportsUpdateChecks() &&
    process.env.XMATRIX_DESKTOP_DISABLE_UPDATES !== "1"
  );
}

function platformSupportsUpdateChecks() {
  if (process.platform === "darwin" || process.platform === "win32") return true;
  if (process.platform === "linux") return linuxPlatformSupportsUpdateChecks(process.env);
  return false;
}

function automaticUpdateUnavailableMessage() {
  if (!app.isPackaged) {
    return "Build and install the packaged xMatrix app to use automatic updates.";
  }

  if (process.platform === "linux" && !linuxPlatformSupportsUpdateChecks(process.env)) {
    return "Automatic updates are only available for AppImage builds. Update xMatrix with your package manager or download the latest release.";
  }

  if (!platformSupportsUpdateChecks()) {
    return "Automatic updates are not available on this platform.";
  }

  return "Automatic updates are disabled for this build.";
}

function createUpdateStatus(
  state: DesktopUpdateState,
  status: Partial<Omit<DesktopUpdateStatus, "state" | "enabled" | "currentVersion" | "updatedAt">> = {}
): DesktopUpdateStatus {
  return {
    state,
    enabled: updateChecksEnabled(),
    currentVersion: app.getVersion(),
    ...status,
    updatedAt: new Date().toISOString(),
  };
}

function getUpdateStatus() {
  return {
    ...updateStatus,
    enabled: updateChecksEnabled(),
    currentVersion: app.getVersion(),
  };
}

function setUpdateStatus(
  state: DesktopUpdateState,
  status: Partial<Omit<DesktopUpdateStatus, "state" | "enabled" | "currentVersion" | "updatedAt">> = {}
) {
  updateStatus = createUpdateStatus(state, status);
  refreshApplicationMenu();
  sendUpdateStatus();
  return getUpdateStatus();
}

async function showUpdateErrorDialog(message: string) {
  const response = await showMessageBox({
    type: "warning",
    message: "Could not update xMatrix",
    detail: message,
    buttons: ["Download Manually...", "OK"],
    defaultId: 0,
    cancelId: 1,
  });
  if (response.response === 0) {
    openExternalUrl(MANUAL_DOWNLOAD_URL);
  }
}

function sendUpdateStatus() {
  broadcastToWindows("desktop:update-status", getUpdateStatus());
}

function createDaemonStatus(
  state: DesktopDaemonState,
  status: Partial<Omit<DesktopDaemonStatus, "state" | "updatedAt">> = {}
): DesktopDaemonStatus {
  return {
    state,
    ...(state !== "starting" && !status.phase ? { phase: state } : {}),
    ...status,
    updatedAt: new Date().toISOString(),
  };
}

function getDaemonStatus() {
  if (isDaemonProcessAlive(daemonProcess)) {
    return createDaemonStatus("running", {
      pid: daemonProcess.pid,
      message: "xMatrix daemon is running.",
    });
  }

  return daemonStatus;
}

function setDaemonStatus(
  state: DesktopDaemonState,
  status: Partial<Omit<DesktopDaemonStatus, "state" | "updatedAt">> = {}
) {
  if (state === "running" || state === "stopped") lastDaemonFailure = null;
  else if (status.failure) lastDaemonFailure = status.failure;
  const next = createDaemonStatus(state, { ...status, ...(lastDaemonFailure ? { failure: lastDaemonFailure } : {}) });
  if (daemonStatusChanged(daemonStatus, next)) {
    daemonStatus = next;
    sendDaemonStatus();
  }
  return getDaemonStatus();
}

function sendDaemonStatus() {
  broadcastToWindows("desktop:daemon-status", getDaemonStatus());
}

function isDaemonProcessAlive(child: ChildProcess | null): child is ChildProcess {
  if (!child || child.killed || typeof child.pid !== "number") {
    return false;
  }

  if (child.exitCode !== null || child.signalCode !== null) {
    return false;
  }

  try {
    process.kill(child.pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

function rememberDaemonOutput(current: string, chunk: Buffer | string) {
  const next = `${current}${chunk.toString()}`;
  return next.length > DAEMON_OUTPUT_MAX_CHARS ? next.slice(-DAEMON_OUTPUT_MAX_CHARS) : next;
}

function daemonOutputSummary(output: string) {
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-4)
    .join(" ");
}


function daemonLoginRequiredMessage(output: string) {
  const summary = daemonOutputSummary(output);
  return [
    "xMatrix daemon needs a fresh CLI session. Sign in from the desktop app or run xmatrix login.",
    summary,
  ].filter(Boolean).join(" ");
}

function daemonFailure(stage: DesktopDaemonFailureStage, output: string, exitCode?: number | null): DesktopDaemonFailure {
  return {
    stage,
    detail: redactDaemonDetail(output, app.getPath("home")),
    ...(typeof exitCode === "number" && Number.isSafeInteger(exitCode) ? { exitCode } : {}),
  };
}

function daemonExitMessage(message: string, output: string) {
  const summary = daemonOutputSummary(output);
  return summary ? `${message} ${summary}` : message;
}

function clearDaemonRestartTimer() {
  if (!daemonRestartTimer) {
    return;
  }

  clearTimeout(daemonRestartTimer);
  daemonRestartTimer = null;
}

const daemonProcessChanged = daemonProcessChangeTracker();

/** After the CLI context is read again, windows hear the daemon is running and
 * read the desktop context that now carries the Machine id. */
function rereadCliContextForNewDaemon(pid?: number) {
  if (daemonProcessChanged(pid)) void refreshCliContext().then(sendDaemonStatus, () => undefined);
}

function runningLocalDaemonStatus(pid?: number, managed = false) {
  // The daemon owns its Hub socket, backoff, and fresh-socket catch-up. Desktop
  // supervises only local process liveness so a temporary Hub outage cannot
  // make macOS LaunchAgent restart the daemon and reset that reconnect state.
  rereadCliContextForNewDaemon(pid);
  return setDaemonStatus("running", {
    pid,
    message: managed && pid
      ? `xMatrix daemon is managed by the local service (pid ${pid}); Hub reconnection is managed by the daemon.`
      : "xMatrix daemon process is running locally; Hub reconnection is managed by the daemon.",
  });
}

function enableDaemonKeepAlive() {
  daemonKeepAliveEnabled = true;
  startDaemonHeartbeat();
}

function disableDaemonKeepAlive() {
  daemonKeepAliveEnabled = false;
  clearDaemonRestartTimer();
  stopDaemonHeartbeat();
}

function scheduleDaemonRestart(message: string) {
  if (appIsQuitting || !daemonKeepAliveEnabled || daemonRestartTimer) {
    return;
  }

  setDaemonStatus("starting", { phase: "restarting", message });
  daemonRestartTimer = setTimeout(() => {
    daemonRestartTimer = null;
    void restartDaemonIfUnavailable(message);
  }, DAEMON_RESTART_DELAY_MS);
}

async function restartDaemonIfUnavailable(message: string) {
  if (appIsQuitting || !daemonKeepAliveEnabled) {
    return getDaemonStatus();
  }

  if (isDaemonProcessAlive(daemonProcess)) {
    return getDaemonStatus();
  }

  if (daemonProcess) {
    daemonProcess = null;
  }

  const existing = await findExistingDaemonProcess();
  if (existing) {
    return runningLocalDaemonStatus(existing.pid, true);
  }

  setDaemonStatus("starting", { phase: "restarting", message });
  return startDaemonBestEffort();
}

function startDaemonHeartbeat() {
  if (daemonHeartbeatTimer) {
    return;
  }

  daemonHeartbeatTimer = setInterval(() => {
    void runDaemonHeartbeat();
  }, DAEMON_HEARTBEAT_INTERVAL_MS);
}

function stopDaemonHeartbeat() {
  if (!daemonHeartbeatTimer) {
    return;
  }

  clearInterval(daemonHeartbeatTimer);
  daemonHeartbeatTimer = null;
}

async function runDaemonHeartbeat() {
  if (daemonHeartbeatInFlight || appIsQuitting || !daemonKeepAliveEnabled) {
    return;
  }

  daemonHeartbeatInFlight = true;
  try {
    if (isDaemonProcessAlive(daemonProcess)) {
      runningLocalDaemonStatus(daemonProcess.pid);
      return;
    }

    if (daemonProcess) {
      daemonProcess = null;
    }
    const existing = await findExistingDaemonProcess();
    if (existing) {
      runningLocalDaemonStatus(existing.pid, true);
      return;
    }
    scheduleDaemonRestart("xMatrix daemon process is not alive; restarting daemon...");
  } finally {
    daemonHeartbeatInFlight = false;
  }
}

/**
 * Where an inline notification reply is delivered: the window that raised the
 * notification, because that is the window signed into the Space the channel
 * lives in. If that window is gone, fall back to the primary one — dropping the
 * reply the user already typed would be worse than sending it from elsewhere.
 */
function notificationReplyTarget(targetWindowId?: number): BrowserWindow | null {
  const origin = targetWindowId === undefined
    ? null
    : appWindows.find((window) => window.id === targetWindowId) ?? null;
  if (canReceive(origin)) return origin;
  const fallback = primaryWindow();
  return canReceive(fallback) ? fallback : null;
}

function sendNotificationReply(channelId: string, body: string, targetWindowId?: number) {
  const trimmed = body.trim();
  if (!channelId || !trimmed) {
    return;
  }
  const target = notificationReplyTarget(targetWindowId);
  if (!target) {
    pendingNotificationReplies.push({ channelId, body: trimmed, targetWindowId });
    createWindow();
    return;
  }
  target.webContents.send("desktop:notification-reply", { channelId, body: trimmed });
}

function flushPendingNotificationReplies() {
  if (pendingNotificationReplies.length === 0) return;
  const deliverable = pendingNotificationReplies.filter((reply) =>
    Boolean(notificationReplyTarget(reply.targetWindowId))
  );
  if (deliverable.length === 0) return;
  for (const reply of deliverable) {
    const index = pendingNotificationReplies.indexOf(reply);
    if (index >= 0) pendingNotificationReplies.splice(index, 1);
    notificationReplyTarget(reply.targetWindowId)?.webContents.send(
      "desktop:notification-reply",
      { channelId: reply.channelId, body: reply.body }
    );
  }
}

/**
 * macOS asks whether an app may notify the first time it posts a notification.
 * Post one once someone is signed in, so the question comes then and not after
 * a missed message.
 */
function askToNotifyOnce() {
  if (!Notification.isSupported()) return;
  try {
    // "wx" fails when the marker exists, so the question is asked only once.
    fs.writeFileSync(path.join(app.getPath("userData"), "notifications-asked"), new Date().toISOString(), { flag: "wx" });
    new Notification({
      title: "xMatrix notifications are on",
      body: "You will be told here when something is addressed to you.",
    }).show();
  } catch {
    // A profile that cannot be written is asked again next time.
  }
}

/**
 * The Mac is not pushed to. Apple's push reached a Mac but macOS did not show
 * it, so the app notifies for itself while it runs, as its own notifications
 * always did, and keeps running when its window is closed. An address an
 * earlier build registered is given up, so the Hub stops sending to it.
 */
function macPushDevice() {
  if (process.platform === "darwin" && app.isPackaged) {
    askToNotifyOnce();
    try { pushNotifications.unregisterForAPNSNotifications(); } catch { /* never registered */ }
  }
  return null;
}

function showNativeNotification(
  payload: DesktopNotificationPayload,
  originWindowId?: number
) {
  const plan = planNotification(payload);
  if (!Notification.isSupported() || !plan.show) {
    return false;
  }

  const notification = new Notification(plan.options);
  notification.on("click", () => {
    openNotificationTarget(payload, originWindowId);
  });
  if (plan.canReply) {
    notification.on("reply", (_event, reply) => {
      sendNotificationReply(
        plan.channelId,
        typeof reply === "string" ? reply : "",
        originWindowId
      );
    });
  }
  notification.show();
  // Standard macOS chat-app behavior (WeChat / Lark / Slack): the native banner
  // plus the dock badge are the notification. Do NOT bounce the dock — the dock
  // bounce ("come deal with this now") is reserved for explicit attention requests
  // and reads as intrusive for routine messages.
  return true;
}

function getUpdateNotificationCopy(status = getUpdateStatus()) {
  switch (status.state) {
    case "checking":
      return {
        title: "Checking for xMatrix updates",
        body: `Current version ${status.currentVersion}.`,
      };
    case "available":
      return {
        title: "xMatrix update is available",
        body: status.version
          ? `Version ${status.version} is ready to download.`
          : "A new version is ready to download.",
      };
    case "downloading":
      return {
        title: "xMatrix update downloading",
        body: status.version
          ? `Version ${status.version} is downloading in the background.`
          : "A new version is downloading in the background.",
      };
    case "downloaded":
      return {
        title: "xMatrix update is ready",
        body: status.version
          ? `Version ${status.version} is ready. Quit and reopen xMatrix to install it.`
          : "Quit and reopen xMatrix to install the update.",
      };
    case "not-available":
      return {
        title: "xMatrix is up to date",
        body: `You are running version ${status.currentVersion}.`,
      };
    case "error":
      return {
        title: "Could not check for updates",
        body: status.message,
      };
    case "disabled":
      return {
        title: "xMatrix automatic updates are unavailable",
        body: status.message || "Updates run in the packaged xMatrix app.",
      };
    default:
      return {
        title: "xMatrix automatic updates",
        body: updateChecksEnabled()
          ? `Current version ${status.currentVersion}. xMatrix checks automatically in the background.`
          : "Updates run in the packaged xMatrix app.",
      };
  }
}

function showUpdateNotification(payload?: DesktopNotificationPayload) {
  const copy = getUpdateNotificationCopy();
  return showNativeNotification({
    title: payload?.title || copy.title,
    body: payload?.body || copy.body,
    url: payload?.url,
    silent: payload?.silent,
  });
}

let cancelIdleUpdateInstall: (() => void) | undefined;

const configureAutoUpdates = createAutoUpdaterInitializer({
  checksEnabled: updateChecksEnabled,
  isQuitting: () => appIsQuitting,
  getCurrentStatus: () => updateStatus.state,
  onStatusChange: (status) => {
    if (status === "disabled") {
      setUpdateStatus("disabled", {
        message: automaticUpdateUnavailableMessage(),
      });
    } else if (status === "idle") {
      setUpdateStatus("idle", {
        message: "xMatrix checks for updates automatically in the background.",
      });
    }
  },
  setup: async () => {
    const autoUpdater = loadAutoUpdater();
    if (appIsQuitting) return null;
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    // The packaged app-update.yml names the stable feed; a beta build follows dev.
    const isBetaVersion = (app.getVersion().split("+", 1)[0] ?? "").includes("-");
    if (isBetaVersion && "updaterCacheDirName" in autoUpdater) {
      (autoUpdater as unknown as { updaterCacheDirName: string }).updaterCacheDirName =
        "@xmatrixdesktop-updater-dev";
    }
    autoUpdater.setFeedURL({ provider: "generic", url: desktopUpdateFeedUrl(app.getVersion()) });

    autoUpdater.on("checking-for-update", () => {
      checkingForUpdates = true;
      setUpdateStatus("checking", { message: "Checking for updates." });
    });

    autoUpdater.on("update-available", (info) => {
      checkingForUpdates = false;
      const step = desktopUpdaterEventStep({
        event: "update_available",
        manualCheck: manualUpdateCheck,
        manualDownload: updateDownloadStartedFromManualCheck,
        currentStatus: updateStatus.state,
      });
      manualUpdateCheck = step.nextManualCheck;
      updateDownloadStartedFromManualCheck = step.nextManualDownload;
      setUpdateStatus(step.nextStatus, {
        version: info.version,
        message: "A new version is downloading in the background.",
      });
      if (step.notifyUser) {
        void showMessageBox({
          type: "info",
          message: "xMatrix update found",
          detail: `Version ${info.version} is downloading in the background.`,
          buttons: ["OK", "Release notes"],
        }).then((response) => {
          const notesPath = releaseNotesPath(info.version);
          if (response.response === 1 && notesPath) openExternalUrl(`${SITE_ORIGIN}${notesPath}`);
        });
      }
    });

    autoUpdater.on("update-not-available", () => {
      checkingForUpdates = false;
      const step = desktopUpdaterEventStep({
        event: "update_not_available",
        manualCheck: manualUpdateCheck,
        manualDownload: updateDownloadStartedFromManualCheck,
        currentStatus: updateStatus.state,
      });
      manualUpdateCheck = step.nextManualCheck;
      updateDownloadStartedFromManualCheck = step.nextManualDownload;
      setUpdateStatus(step.nextStatus, {
        message: `You are running version ${app.getVersion()}.`,
      });
      if (step.notifyUser) {
        void showMessageBox({
          type: "info",
          message: "xMatrix is up to date",
          detail: `You are running version ${app.getVersion()}.`,
          buttons: ["OK"],
        });
      }
    });

    autoUpdater.on("download-progress", (progress) => {
      setUpdateStatus("downloading", {
        version: updateStatus.version,
        percent: progress.percent,
        message: `Downloading update (${Math.round(progress.percent)}%).`,
      });
    });

    autoUpdater.on("update-downloaded", (info) => {
      checkingForUpdates = false;
      const step = desktopUpdaterEventStep({
        event: "update_downloaded",
        manualCheck: manualUpdateCheck,
        manualDownload: updateDownloadStartedFromManualCheck,
        currentStatus: updateStatus.state,
      });
      manualUpdateCheck = step.nextManualCheck;
      updateDownloadStartedFromManualCheck = step.nextManualDownload;
      setUpdateStatus(step.nextStatus, {
        version: info.version,
        percent: 100,
        message: "The update installs by itself once you step away from the computer.",
      });
      cancelIdleUpdateInstall?.();
      cancelIdleUpdateInstall = installWhenIdle({ powerMonitor, install: () => void installDownloadedUpdate() });
      if (step.notifyUser) {
        showUpdateNotification();
        void showMessageBox({
          type: "info",
          message: "xMatrix update is ready",
          detail: `Version ${info.version} has been downloaded. Restart xMatrix to install it now.`,
          buttons: ["Restart", "Later", "Release notes"],
          defaultId: 0,
          cancelId: 1,
        }).then((response) => {
          if (response.response === 0) {
            void installDownloadedUpdate();
          } else if (response.response === 2) {
            const notesPath = releaseNotesPath(info.version);
            if (notesPath) openExternalUrl(`${SITE_ORIGIN}${notesPath}`);
          }
        });
      }
    });

    autoUpdater.on("error", (error) => {
      const step = desktopUpdaterEventStep({
        event: "update_error",
        manualCheck: manualUpdateCheck,
        manualDownload: updateDownloadStartedFromManualCheck,
        currentStatus: updateStatus.state,
      });
      checkingForUpdates = false;
      manualUpdateCheck = step.nextManualCheck;
      updateDownloadStartedFromManualCheck = step.nextManualDownload;
      console.warn("xMatrix update check failed", error);
      const message = readableUpdateErrorMessage(error);
      setUpdateStatus(step.nextStatus, { message });
      if (step.showRecoveryDialog) {
        void showUpdateErrorDialog(message);
      }
    });

    setTimeout(() => {
      if (!appIsQuitting) void checkForUpdates();
    }, UPDATE_CHECK_DELAY_MS);
    updateCheckTimer = setInterval(() => {
      if (!appIsQuitting) void checkForUpdates();
    }, UPDATE_CHECK_INTERVAL_MS);
    return autoUpdater;
  },
});

async function checkForUpdates(manual = false) {
  const admission = desktopUpdaterCheckAdmission({
    checksEnabled: updateChecksEnabled(),
    currentStatus: updateStatus.state,
    checkingInFlight: checkingForUpdates,
    manualCheck: manual,
  });

  if (admission.decision === "disabled") {
    const status = setUpdateStatus("disabled", {
      message: automaticUpdateUnavailableMessage(),
    });
    if (admission.showManualNotice) {
      await showMessageBox({
        type: "info",
        message: "Updates are checked in the packaged xMatrix app",
        detail: automaticUpdateUnavailableMessage(),
        buttons: ["OK"],
      });
    }
    return status;
  }

  if (admission.decision === "already_downloaded") {
    if (admission.showManualNotice) {
      await showMessageBox({
        type: "info",
        message: "xMatrix update is ready",
        detail: updateStatus.version
          ? `Version ${updateStatus.version} has been downloaded. Quit and reopen xMatrix to install it.`
          : "Quit and reopen xMatrix to install the downloaded update.",
        buttons: ["OK"],
      });
    }
    return getUpdateStatus();
  }

  if (admission.decision === "already_downloading") {
    if (admission.showManualNotice) {
      await showMessageBox({
        type: "info",
        message: "xMatrix update is downloading",
        detail: updateStatus.percent
          ? `Download is ${Math.round(updateStatus.percent)}% complete.`
          : "The update is downloading in the background.",
        buttons: ["OK"],
      });
    }
    return getUpdateStatus();
  }

  if (admission.decision === "already_available") {
    if (admission.showManualNotice) {
      await showMessageBox({
        type: "info",
        message: "xMatrix update is available",
        detail: updateStatus.version
          ? `Version ${updateStatus.version} is available. Click Update to download it.`
          : "A new version is available. Click Update to download it.",
        buttons: ["OK"],
      });
    }
    return getUpdateStatus();
  }

  if (admission.decision === "already_checking") {
    if (admission.showManualNotice) {
      await showMessageBox({
        type: "info",
        message: "Already checking for updates",
        buttons: ["OK"],
      });
    }
    return getUpdateStatus();
  }

  checkingForUpdates = admission.nextChecking;
  manualUpdateCheck = manualUpdateCheck || manual;
  setUpdateStatus("checking", { message: "Checking for updates." });

  try {
    const autoUpdater = await configureAutoUpdates();
    if (!autoUpdater) {
      checkingForUpdates = false;
      manualUpdateCheck = false;
      return getUpdateStatus();
    }
    await autoUpdater.checkForUpdates();
  } catch (error) {
    checkingForUpdates = false;
    manualUpdateCheck = false;
    console.warn("xMatrix update check failed", error);
    const message = readableUpdateErrorMessage(error);
    const status = setUpdateStatus("error", { message });
    if (manual) {
      await showMessageBox({
        type: "warning",
        message: "Could not check for updates",
        detail: message,
        buttons: ["OK"],
      });
    }
    return status;
  }

  return getUpdateStatus();
}

async function installDownloadedUpdate() {
  if (updateStatus.state === "available") {
    const version = updateStatus.version;
    setUpdateStatus("downloading", {
      version,
      message: "Downloading update.",
    });
    try {
      const autoUpdater = loadAutoUpdater();
      await autoUpdater.downloadUpdate();
    } catch (error) {
      const message = readableUpdateErrorMessage(error);
      console.warn("xMatrix update download failed", error);
      return setUpdateStatus("error", { version, message });
    }
    return getUpdateStatus();
  }

  const installStep = desktopUpdaterEventStep({
    event: "install_requested",
    manualCheck: manualUpdateCheck,
    manualDownload: updateDownloadStartedFromManualCheck,
    currentStatus: updateStatus.state,
  });
  if (installStep.nextStatus !== "installing") {
    return getUpdateStatus();
  }

  const status = setUpdateStatus(installStep.nextStatus, {
    version: updateStatus.version,
    percent: 100,
    message: "Restarting xMatrix to install the downloaded update.",
  });

  const autoUpdater = loadAutoUpdater();
  setImmediate(() => {
    try {
      // The updater closes every window before it quits; say so first, or a
      // Mac would only put its last window away and never restart.
      appIsQuitting = true;
      autoUpdater.quitAndInstall(false, true);
    } catch (error) {
      appIsQuitting = false;
      const message = readableUpdateErrorMessage(error);
      console.warn("xMatrix update install failed", error);
      setUpdateStatus("error", { message });
      updateDownloadStartedFromManualCheck = false;
      void showUpdateErrorDialog(message);
    }
  });

  return status;
}

function resolveCliExecutable() {
  return resolveCliExecutablePath({
    platform: process.platform,
    homeDir: app.getPath("home"),
    envPath: process.env.PATH,
    envCliPath: process.env.XMATRIX_CLI_PATH,
    desktopExecPath: process.execPath,
  });
}

type ExecFileOutcome = { error: Error | null; stdout: string; stderr: string };

function runExecFile(
  file: string,
  args: string[],
  options: Parameters<typeof execFile>[2] = {},
  unref = false,
): Promise<ExecFileOutcome> {
  return new Promise((resolve) => {
    try {
      const child = execFile(file, args, { encoding: "utf8", ...options }, (error, stdout, stderr) => {
        resolve({ error, stdout: String(stdout ?? ""), stderr: String(stderr ?? "") });
      });
      if (unref) child.unref();
    } catch (error) {
      resolve({ error: error instanceof Error ? error : new Error(String(error)), stdout: "", stderr: "" });
    }
  });
}

async function checkCliInstalled(): Promise<{ installed: boolean; version?: string; path?: string }> {
  const executable = resolveCliExecutable();
  if (!executable) return { installed: false };
  const { error, stdout, stderr } = await runExecFile(executable, ["--version"], { timeout: 3000, windowsHide: true });
  return error ? { installed: false } : { installed: true, path: executable, version: (stdout || stderr).trim() };
}

/**
 * Installs the CLI from the seed the release packaged under Resources/cli.
 * The seed copies itself into the user's bin directory and registers the
 * daemon; the App then adopts that daemon like any other start.
 */
async function installCliFromDesktopSeed(): Promise<DesktopCliInstallResult> {
  const cleanEnv = stripAppImageEnv(process.env);
  const result = await installCliFromSeed({
    seedPath: desktopCliSeedPath({ resourcesPath: process.resourcesPath, platform: process.platform }),
    platform: process.platform,
    env: { ...cleanEnv, PATH: augmentPath(cleanEnv.PATH) },
  });
  if (result.ok) {
    seedInstallFailure = null;
    machineNameRequired = false;
    await startDaemonBestEffort();
  } else {
    // The same failure as the automatic install: shown with its lines and
    // reported, not only returned to the button that asked.
    seedInstallFailure = { message: result.message, failure: daemonFailure("cli_install", result.message, result.exitCode) };
    setDaemonStatus("error", seedInstallFailure);
  }
  return result;
}

function desktopPathOptions() {
  return {
    platform: process.platform,
    homeDir: app.getPath("home"),
    localAppData: process.env.LOCALAPPDATA,
    xdgDataHome: process.env.XDG_DATA_HOME,
    programFiles: process.env.ProgramFiles,
  };
}

function augmentPath(value?: string) {
  return augmentCliPath(value, desktopPathOptions());
}

function daemonEnvironment() {
  const baseEnv = stripAppImageEnv(process.env);
  const env: NodeJS.ProcessEnv = {
    ...baseEnv,
    PATH: augmentPath(baseEnv.PATH),
    XMATRIX_APP_VERSION: app.getVersion(),
  };
  if (process.env.XMATRIX_HUB_URL || process.env.XMATRIX_DESKTOP_HUB_URL) {
    env.XMATRIX_HUB_URL = process.env.XMATRIX_HUB_URL || process.env.XMATRIX_DESKTOP_HUB_URL || "";
  }
  return env;
}

/** The selected profile's Machine; another profile's id never stands in for it. */
function cliMachineId(): string | undefined {
  return selectedCliContext?.machineId ?? undefined;
}

function unixNowSecs() {
  return Math.floor(Date.now() / 1000);
}

function normalizeRequiredString(record: Record<string, unknown>, key: string) {
  const value = record[key];
  return typeof value === "string" ? value.trim() : "";
}

function normalizeSessionUrl(value: string, allowedProtocols: string[], label: string) {
  try {
    const url = new URL(value);
    if (!allowedProtocols.includes(url.protocol)) {
      throw new Error(`${label} must use ${allowedProtocols.join(" or ")}`);
    }
    return url.toString().replace(/\/+$/, "");
  } catch (error) {
    if (error instanceof Error && error.message.includes("must use")) {
      throw error;
    }
    throw new Error(`${label} is invalid`);
  }
}

function normalizeCliSessionPayload(value: unknown): DesktopCliSessionPayload {
  if (!value || typeof value !== "object") {
    throw new Error("Invalid CLI session payload");
  }

  const record = value as Record<string, unknown>;
  const token = normalizeRequiredString(record, "token");
  const refreshToken = normalizeRequiredString(record, "refreshToken");
  const hubUrl = normalizeSessionUrl(
    normalizeRequiredString(record, "hubUrl"),
    ["http:", "https:"],
    "Hub URL"
  );
  const relayUrl = normalizeSessionUrl(
    normalizeRequiredString(record, "relayUrl"),
    ["ws:", "wss:"],
    "Relay URL"
  );
  const userRecord = record.user && typeof record.user === "object"
    ? record.user as Record<string, unknown>
    : {};
  const user = {
    id: normalizeRequiredString(userRecord, "id"),
    email: normalizeRequiredString(userRecord, "email"),
    name: normalizeRequiredString(userRecord, "name") || undefined,
    avatarUrl: normalizeRequiredString(userRecord, "avatarUrl") || undefined,
  };

  if (!token || !refreshToken || !user.id || !user.email) {
    throw new Error("CLI session payload is incomplete");
  }

  return {
    token,
    refreshToken,
    user,
    hubUrl,
    relayUrl,
    ...(record.forceReplaceOwner === true ? { forceReplaceOwner: true } : {}),
  };
}

function sessionCliExecutable(): string | null {
  return resolveSessionCli({
    installed: resolveCliExecutable(),
    seed: desktopCliSeedPath({ resourcesPath: process.resourcesPath, platform: process.platform }),
    exists: (candidate) => fs.existsSync(candidate),
    isAbsolute: (candidate) => path.isAbsolute(candidate),
  });
}

function cliRunEnv(): NodeJS.ProcessEnv {
  return { ...process.env, PATH: augmentPath(process.env.PATH) };
}

function enqueueCliMutation<T>(work: () => Promise<T>): Promise<T> {
  const next = cliSessionQueue.then(work, work);
  cliSessionQueue = next.then(() => undefined, () => undefined);
  return next;
}

/** Re-asks the CLI for the current installation context, fencing out-of-order subprocess replies. */
async function refreshCliContext(): Promise<void> {
  const generation = ++cliContextGeneration;
  const epoch = desktopSessionEpoch;
  const executable = sessionCliExecutable();
  if (!executable) {
    if (generation === cliContextGeneration && epoch === desktopSessionEpoch) {
      selectedCliContext = null;
    }
    return;
  }
  const result = await readCliContext({
    executable,
    withToken: true,
    env: cliRunEnv(),
    run: defaultCliRunner,
  });
  if (generation !== cliContextGeneration || epoch !== desktopSessionEpoch) {
    return;
  }
  selectedCliContext = result;
}

// The CLI saves the session and hot-reloads it into the running daemon.
// Periodic refresh must never restart the daemon because that would
// invalidate the broker URL held by live agent wrappers.
function importCliSessionPayload(
  value: unknown,
  requireDaemon: boolean,
): Promise<DesktopCliSessionSaveResult> {
  const capturedEpoch = desktopSessionEpoch;
  return enqueueCliMutation(async () => {
    if (capturedEpoch !== desktopSessionEpoch) {
      return { ok: false, updatedAt: String(unixNowSecs()) };
    }
    const payload = normalizeCliSessionPayload(value);
    const executable = sessionCliExecutable();
    if (!executable) {
      // No installed CLI and no seed (a dev build): the web session still
      // works; this machine simply has no CLI sign-in to keep.
      return { ok: false, updatedAt: String(unixNowSecs()) };
    }
    if (!requireDaemon && !isDaemonProcessAlive(daemonProcess) && daemonStatus.state !== "running") {
      setDaemonStatus("starting", {
        phase: "saving_session",
        message: "Saving your sign-in on this computer...",
      });
    }
    const seed = desktopCliSeedPath({ resourcesPath: process.resourcesPath, platform: process.platform });
    const outcome = await importCliSession({
      executable,
      recoverySeed: app.isPackaged && fs.existsSync(seed) ? seed : undefined,
      // Only the App's sign-in sets up a new owner's Machine. A periodic
      // refresh must never interrupt a profile or choose a Machine name.
      payload: {
        ...payload,
        setupMachine: !requireDaemon,
        forceReplaceOwner: !requireDaemon && payload.forceReplaceOwner === true,
      },
      env: cliRunEnv(),
      run: defaultCliRunner,
    });
    if (capturedEpoch !== desktopSessionEpoch) {
      return { ok: false, updatedAt: String(unixNowSecs()) };
    }
    if (outcome.daemon === "unsupported") {
      throw new Error(
        requireDaemon
          ? "The running xMatrix daemon does not support live session reload yet."
          : "Update the xMatrix daemon once to enable live session reload.",
      );
    }
    // A Machine still without a name (an earlier install stopped at naming,
    // before the CLI named new Machines after their hostname) is set up again
    // from the seed, which names it, the next time the daemon is started.
    machineNameRequired = outcome.daemon === "machine-name-required";
    if (requireDaemon && outcome.daemon === "machine-name-required") {
      throw new Error("Name this machine in setup before starting the daemon.");
    }
    if (requireDaemon && outcome.daemon === "unavailable") {
      throw new Error("The local xMatrix daemon auth broker is unavailable.");
    }
    const updatedAt = outcome.updatedAt || String(unixNowSecs());
    if (outcome.daemon === "owner-busy") {
      lastSessionHandoff = {
        userId: payload.user.id,
        daemon: "owner-busy",
        ...(typeof outcome.activeRuns === "number" ? { activeRuns: outcome.activeRuns } : {}),
        updatedAt,
      };
      sendDaemonStatus();
      return {
        ok: false,
        updatedAt,
        daemon: "owner-busy",
        ...(typeof outcome.activeRuns === "number" ? { activeRuns: outcome.activeRuns } : {}),
      };
    }
    lastSessionHandoff =
      outcome.daemon === "reloaded" || outcome.daemon === "already-current"
        ? null
        : { userId: payload.user.id, daemon: outcome.daemon, updatedAt };
    await refreshCliContext();
    if (!requireDaemon) {
      sendDaemonStatus();
    }
    return {
      ok: true,
      machineId: cliMachineId(),
      updatedAt,
      daemon: outcome.daemon,
    };
  });
}

async function signOutDesktopSession(senderWebContentsId?: number): Promise<void> {
  desktopSessionEpoch += 1;
  cliContextGeneration += 1;
  cancelBrowserAuthorization();
  selectedCliContext = null;
  lastSessionHandoff = null;
  machineNameRequired = false;
  windowBadges.clear();
  refreshDockBadge();
  disableDaemonKeepAlive();
  await enqueueCliMutation(async () => {
    const executable = sessionCliExecutable();
    if (executable) {
      await defaultCliRunner(executable, ["logout"], { env: cliRunEnv(), timeout: 8_000 }).catch(() => undefined);
    }
  });
  await Promise.allSettled([
    session.defaultSession.clearStorageData(),
    session.defaultSession.clearCache(),
    clearAllSignInServiceSessions(),
  ]);
  for (const window of liveWindows()) {
    if (window.webContents.isDestroyed() || window.webContents.id === senderWebContentsId) continue;
    window.webContents.send("desktop:auth-changed", { signedOut: true });
  }
}

function saveCliSession(value: unknown): Promise<DesktopCliSessionSaveResult> {
  return importCliSessionPayload(value, false);
}

function refreshCliSession(value: unknown): Promise<DesktopCliSessionSaveResult> {
  return importCliSessionPayload(value, true);
}

function daemonLockPath() {
  return path.join(xmatrixConfigDir(), DAEMON_LOCK_FILE_NAME);
}

function processIsAlive(pid: number) {
  if (!Number.isSafeInteger(pid) || pid <= 0 || pid === process.pid) {
    return false;
  }

  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

function readDaemonLockOwnerPid() {
  try {
    return parseDaemonLockPid(fs.readFileSync(daemonLockPath(), "utf8"));
  } catch {
    return null;
  }
}

async function lookupProcessCommand(pid: number): Promise<string> {
  const { error, stdout } = await runExecFile("ps", ["-p", String(pid), "-o", "command="], { timeout: DAEMON_PROCESS_SCAN_TIMEOUT_MS });
  return error ? "" : stdout.trim();
}

async function findWindowsDaemonProcess(): Promise<ExistingDaemonProcess | null> {
  const pipeline = [
    "Get-CimInstance Win32_Process -Filter \"Name = 'xmatrix.exe'\"",
    `Where-Object { $_.ProcessId -ne ${process.pid} -and $_.CommandLine -match '(^|\\s)daemon(\\s|$)' }`,
    "Sort-Object ProcessId",
    "Select-Object -First 1 @{Name='pid';Expression={$_.ProcessId}}, @{Name='command';Expression={$_.CommandLine}}",
    "ConvertTo-Json -Compress",
  ].join(" | ");
  const command = windowsPowerShellCommand(["-Command", `$ErrorActionPreference = 'SilentlyContinue'; ${pipeline}`], DAEMON_PROCESS_SCAN_TIMEOUT_MS);
  const { error, stdout } = await runExecFile(command.file, command.args, command.options, true);
  if (error || !stdout.trim()) return null;
  try {
    const parsed = JSON.parse(stdout.trim()) as { pid?: unknown; command?: unknown };
    const pid = typeof parsed.pid === "number" ? parsed.pid : Number(parsed.pid);
    const cmd = typeof parsed.command === "string" ? parsed.command : "";
    return Number.isSafeInteger(pid) && pid > 0 && commandLooksLikeXmatrixDaemon(cmd)
      ? { pid, command: cmd, source: "process-scan" } : null;
  } catch {
    return null;
  }
}

async function findExistingDaemonProcess(): Promise<ExistingDaemonProcess | null> {
  if (process.platform === "win32") {
    // The held lock is the daemon's own word that it runs; the scan only adds its pid.
    const held = daemonLockReadRefused(() => fs.readFileSync(daemonLockPath()));
    const scanned = await findWindowsDaemonProcess();
    return scanned ?? (held ? { command: "", source: "lock" } : null);
  }

  const lockPid = readDaemonLockOwnerPid();
  if (lockPid && processIsAlive(lockPid)) {
    const command = await lookupProcessCommand(lockPid);
    if (!command || commandLooksLikeXmatrixDaemon(command)) {
      return { pid: lockPid, command, source: "lock" };
    }
  }

  const psArgs = posixPsDaemonArgs(typeof process.getuid === "function" ? process.getuid() : undefined);
  const { error, stdout } = await runExecFile("ps", psArgs, { timeout: DAEMON_PROCESS_SCAN_TIMEOUT_MS }, true);
  return error ? null : (parsePsDaemonProcesses(stdout, process.pid)[0] || null);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForExistingDaemonProcess() {
  for (let attempt = 0; attempt < DAEMON_ONLINE_WAIT_ATTEMPTS; attempt += 1) {
    const existing = await findExistingDaemonProcess();
    if (existing) return existing;
    await sleep(DAEMON_ONLINE_WAIT_DELAY_MS);
  }
  return null;
}

function powershellSingleQuoted(value: string) {
  return `'${value.replace(/'/g, "''")}'`;
}

function runWindowsDaemonTaskCommand(scriptBody: string, timeoutMs = 5_000): Promise<boolean> {
  return runWindowsDaemonTaskCommandOutcome(scriptBody, timeoutMs).then((outcome) => outcome.started);
}

async function runWindowsDaemonTaskCommandOutcome(scriptBody: string, timeoutMs = 5_000): Promise<ManagedStart> {
  if (process.platform !== "win32") return { started: false, output: "" };
  const command = windowsPowerShellCommand(["-ExecutionPolicy", "Bypass", "-Command", scriptBody], timeoutMs);
  const { error, stdout, stderr } = await runExecFile(command.file, command.args, command.options);
  return { started: !error, output: `${stdout}${stderr}` };
}

function windowsDaemonTaskIsInstalled(): Promise<boolean> {
  return runWindowsDaemonTaskCommand(
    `$ErrorActionPreference='Stop'; Get-ScheduledTask -TaskName ${powershellSingleQuoted(WINDOWS_DAEMON_TASK_NAME)} | Out-Null`
  );
}

function windowsDaemonRunKeyIsInstalled(): Promise<boolean> {
  return runWindowsDaemonTaskCommand(
    `$ErrorActionPreference='Stop'; Get-ItemProperty -Path ${powershellSingleQuoted(WINDOWS_DAEMON_RUN_KEY_PATH)} -Name ${powershellSingleQuoted(WINDOWS_DAEMON_RUN_VALUE_NAME)} | Out-Null`
  );
}

function startWindowsDaemonTaskIfInstalled(): Promise<ManagedStart> {
  return runWindowsDaemonTaskCommandOutcome(
    [
      "$ErrorActionPreference='Stop'",
      `$taskName=${powershellSingleQuoted(WINDOWS_DAEMON_TASK_NAME)}`,
      "Get-ScheduledTask -TaskName $taskName | Out-Null",
      "Start-ScheduledTask -TaskName $taskName",
    ].join("; ")
  );
}

type ManagedStart = { started: boolean; output: string; exitCode?: number };

async function finishInstalledDaemonStartup(start: ManagedStart, errorMessage: string, notUpMessage: string) {
  if (!start.started) {
    return setDaemonStatus("error", { message: errorMessage, failure: daemonFailure("service_start", start.output, start.exitCode) });
  }
  setDaemonStatus("starting", {
    phase: "waiting_for_service",
    message: "Waiting for the background service to start...",
  });
  const since = Date.now();
  const existing = await waitForExistingDaemonProcess();
  if (existing) return runningLocalDaemonStatus(existing.pid, true);
  const windowsTask = await windowsDaemonTaskResult();
  return setDaemonStatus("error", { message: notUpMessage, failure: daemonFailure("service_not_up",
    windowsTask?.detail ?? managedDaemonLogTail(since), windowsTask?.lastResult) });
}

/**
 * What Windows says the daemon task last did. The task writes no log of its
 * own, so its state and last result are the only account of a daemon that
 * never came up (0x41301 is "running", 0x8007052E a refused sign-in).
 */
async function windowsDaemonTaskResult(): Promise<{ detail: string; lastResult?: number } | null> {
  if (process.platform !== "win32") return null;
  const outcome = await runWindowsDaemonTaskCommandOutcome([
    "$ErrorActionPreference='Stop'",
    `$taskName=${powershellSingleQuoted(WINDOWS_DAEMON_TASK_NAME)}`,
    "$info=Get-ScheduledTaskInfo -TaskName $taskName",
    "$task=Get-ScheduledTask -TaskName $taskName",
    "'state=' + $task.State + ' lastTaskResult=0x' + ('{0:X}' -f $info.LastTaskResult) + ' lastRunTime=' + $info.LastRunTime.ToUniversalTime().ToString('o')",
  ].join("; "));
  const detail = outcome.output.trim();
  if (!outcome.started || !detail) return null;
  const hex = detail.match(/lastTaskResult=0x([0-9A-F]+)/iu)?.[1];
  const lastResult = hex ? Number.parseInt(hex, 16) : undefined;
  return { detail: `Windows scheduled task: ${detail}`, ...(Number.isSafeInteger(lastResult) ? { lastResult } : {}) };
}

async function startWindowsDaemonTaskIfAvailable(options: { force?: boolean } = {}) {
  // When Task Scheduler denied registration and setup fell back to the per-user
  // HKCU Run key, do not judge startup or `service_not_up` against an
  // inaccessible or stale Scheduled Task; let direct daemon supervision handle it.
  if (await windowsDaemonRunKeyIsInstalled()) {
    return null;
  }
  if (!(await windowsDaemonTaskIsInstalled())) {
    return null;
  }

  daemonProcess = null;
  setDaemonStatus("starting", {
    phase: "starting_service",
    message: "Starting xMatrix daemon through the Windows scheduled task...",
  });

  if (options.force) {
    await runWindowsDaemonTaskCommand(
      windowsDaemonTaskForceStopScript(WINDOWS_DAEMON_TASK_NAME),
      10_000,
    );
  }

  const started = await startWindowsDaemonTaskIfInstalled();
  return finishInstalledDaemonStartup(started,
    "xMatrix daemon task is installed, but Windows could not start it.",
    "Windows started the xMatrix daemon task, but the daemon did not come up.",
  );
}

function macDaemonLaunchAgentTarget() {
  if (process.platform !== "darwin" || typeof process.getuid !== "function") {
    return null;
  }
  return `gui/${process.getuid()}/${MAC_DAEMON_LAUNCH_AGENT_LABEL}`;
}

async function macDaemonLaunchAgentIsInstalled(): Promise<boolean> {
  const target = macDaemonLaunchAgentTarget();
  return target ? !(await runExecFile("launchctl", ["print", target], { timeout: 5_000 })).error : false;
}

async function runManagedDaemonCommand(
  file: string,
  args: string[],
  options: Parameters<typeof runExecFile>[2] = { timeout: 5_000 },
): Promise<ManagedStart> {
  const { error, stdout, stderr } = await runExecFile(file, args, options);
  const code: unknown = (error as { code?: unknown } | null)?.code;
  return {
    started: !error,
    output: `${stdout}${stderr}${error ? `\n${error.message}` : ""}`,
    ...(typeof code === "number" ? { exitCode: code } : {}),
  };
}

async function kickstartMacDaemonLaunchAgent(options: { force?: boolean } = {}): Promise<ManagedStart> {
  const target = macDaemonLaunchAgentTarget();
  if (!target) return { started: false, output: "" };
  const args = ["kickstart", ...(options.force ? ["-k"] : []), target];
  return runManagedDaemonCommand("launchctl", args, { timeout: 5_000 });
}

/** The managed service's own log, as far as it was written since `since`. */
function managedDaemonLogTail(since: number): string {
  if (process.platform !== "darwin") return "";
  const logPath = path.join(app.getPath("home"), "Library", "Logs", "xmatrix-daemon.err.log");
  let handle: number | undefined;
  try {
    handle = fs.openSync(logPath, "r");
    const stat = fs.fstatSync(handle);
    if (stat.mtimeMs < since - 1_000) return "";
    const length = Math.min(stat.size, DAEMON_OUTPUT_MAX_CHARS);
    const buffer = Buffer.alloc(length);
    const read = fs.readSync(handle, buffer, 0, length, stat.size - length);
    return buffer.subarray(0, read).toString("utf8");
  } catch {
    return "";
  } finally {
    if (handle !== undefined) fs.closeSync(handle);
  }
}

async function startMacDaemonLaunchAgentIfAvailable(options: { force?: boolean } = {}) {
  if (!(await macDaemonLaunchAgentIsInstalled())) {
    return null;
  }

  daemonProcess = null;
  setDaemonStatus("starting", {
    phase: "starting_service",
    message: "Starting xMatrix daemon through the macOS LaunchAgent...",
  });

  const started = await kickstartMacDaemonLaunchAgent(options);
  return finishInstalledDaemonStartup(started,
    "xMatrix daemon LaunchAgent is installed, but macOS could not start it.",
    "macOS started the xMatrix daemon LaunchAgent, but the daemon did not come up.",
  );
}

function linuxDaemonSystemdIsInstalled(): boolean {
  if (process.platform !== "linux") return false;
  return fs.existsSync(linuxSystemdUnitPath(app.getPath("home"), process.env));
}

async function startLinuxDaemonSystemd(options: { force?: boolean } = {}): Promise<ManagedStart> {
  if (process.platform !== "linux") return { started: false, output: "" };
  const args = ["--user", options.force ? "restart" : "start", LINUX_DAEMON_SYSTEMD_UNIT];
  return runManagedDaemonCommand("systemctl", args, {
    timeout: 5_000,
    env: stripAppImageEnv(process.env),
  });
}

async function startLinuxDaemonSystemdIfAvailable(options: { force?: boolean } = {}) {
  if (!linuxDaemonSystemdIsInstalled()) {
    return null;
  }

  daemonProcess = null;
  setDaemonStatus("starting", {
    phase: "starting_service",
    message: "Starting xMatrix daemon through systemd...",
  });

  const started = await startLinuxDaemonSystemd(options);
  return finishInstalledDaemonStartup(started,
    "xMatrix daemon systemd service is installed, but systemd could not start it.",
    "systemd started the xMatrix daemon service, but the daemon did not come up.",
  );
}

function startDaemonBestEffort() {
  if (process.env.XMATRIX_DESKTOP_DISABLE_DAEMON === "1" && !app.isPackaged) {
    // Dev-only: leave the installed app's daemon supervision alone entirely.
    return Promise.resolve(getDaemonStatus());
  }
  enableDaemonKeepAlive();
  clearDaemonRestartTimer();

  if (daemonStartInFlight) {
    return daemonStartInFlight;
  }

  daemonStartInFlight = startDaemonBestEffortInner().finally(() => {
    daemonStartInFlight = null;
  });
  return daemonStartInFlight;
}

async function startDaemonBestEffortInner() {
  if (isDaemonProcessAlive(daemonProcess)) {
    return getDaemonStatus();
  }

  if (daemonProcess) {
    daemonProcess = null;
  }

  setDaemonStatus("starting", { phase: "checking_existing", message: "Checking for an existing xMatrix daemon..." });

  const existing = await findExistingDaemonProcess();
  if (existing) {
    return runningLocalDaemonStatus(existing.pid, true);
  }

  const managedStatus = await startMacDaemonLaunchAgentIfAvailable();
  if (managedStatus) {
    return managedStatus;
  }

  const windowsManagedStatus = await startWindowsDaemonTaskIfAvailable();
  if (windowsManagedStatus) {
    return windowsManagedStatus;
  }

  const linuxManagedStatus = await startLinuxDaemonSystemdIfAvailable();
  if (linuxManagedStatus) {
    return linuxManagedStatus;
  }

  const executable = resolveCliExecutable();
  if (!executable || !path.isAbsolute(executable) || machineNameRequired) {
    const seeded = await installSeedCliForDaemon();
    if (seeded) return seeded;
  }
  if (!executable) {
    return setDaemonStatus("missing", {
      message: "xMatrix CLI was not found. Install the xMatrix CLI to run the local daemon.",
    });
  }
  return spawnDaemon(executable);
}

/**
 * A fresh App has no installed CLI: it signs in through its seed, but nothing
 * on PATH can run the daemon. Once signed in, it installs the seed, which
 * registers the login-session service, and starts that. A failed install waits
 * for the person's retry rather than repeating on every keep-alive check.
 */
async function installSeedCliForDaemon(): Promise<DesktopDaemonStatus | null> {
  const seedPath = desktopCliSeedPath({ resourcesPath: process.resourcesPath, platform: process.platform });
  if (!selectedCliContext?.session || !fs.existsSync(seedPath)) return null;
  if (seedInstallFailure) return setDaemonStatus("error", seedInstallFailure);
  setDaemonStatus("starting", { phase: "installing_cli", message: "Installing the xMatrix CLI from this App..." });
  const cleanEnv = stripAppImageEnv(process.env);
  const result = await installCliFromSeed({
    seedPath,
    platform: process.platform,
    env: { ...cleanEnv, PATH: augmentPath(cleanEnv.PATH) },
  });
  if (!result.ok) {
    seedInstallFailure = { message: result.message, failure: daemonFailure("cli_install", result.message, result.exitCode) };
    return setDaemonStatus("error", seedInstallFailure);
  }
  machineNameRequired = false;
  if (seedInstallUsedWindowsRunKey(result)) {
    // HKCU Run fallback already launched the daemon directly without Task
    // Scheduler; wait for it rather than probing a denied Scheduled Task.
    const existing = await waitForExistingDaemonProcess();
    return existing ? runningLocalDaemonStatus(existing.pid, true) : spawnDaemon(result.installedPath);
  }
  return (await startMacDaemonLaunchAgentIfAvailable())
    ?? (await startWindowsDaemonTaskIfAvailable())
    ?? (await startLinuxDaemonSystemdIfAvailable())
    ?? (await findExistingDaemonProcess().then((found) => found ? runningLocalDaemonStatus(found.pid, true) : null))
    ?? spawnDaemon(result.installedPath);
}

function spawnDaemon(executable: string) {
  setDaemonStatus("starting", { phase: "spawning_daemon", message: `Starting xMatrix daemon from ${executable}...` });
  try {
    daemonProcess = spawn(executable, ["daemon"], {
      detached: false,
      stdio: ["ignore", "pipe", "pipe"],
      env: daemonEnvironment(),
      windowsHide: true,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not start xMatrix daemon.";
    setDaemonStatus("error", { message, failure: daemonFailure("spawn", message) });
    scheduleDaemonRestart("Could not start xMatrix daemon; retrying...");
    return getDaemonStatus();
  }

  const child = daemonProcess;
  let daemonOutput = "";
  child.stdout?.on("data", (chunk: Buffer | string) => {
    daemonOutput = rememberDaemonOutput(daemonOutput, chunk);
  });
  child.stderr?.on("data", (chunk: Buffer | string) => {
    daemonOutput = rememberDaemonOutput(daemonOutput, chunk);
  });
  rereadCliContextForNewDaemon(child.pid);
  setDaemonStatus(child.pid ? "running" : "starting", {
    phase: child.pid ? "running" : "spawning_daemon",
    pid: child.pid,
    message: child.pid
      ? `xMatrix daemon is running from ${executable}.`
      : `Starting xMatrix daemon from ${executable}.`,
  });

  child.on("error", (error: NodeJS.ErrnoException) => {
    const missing = error.code === "ENOENT";
    if (daemonProcess === child) {
      daemonProcess = null;
    }
    const message = missing
      ? "xmatrix CLI was not found on PATH."
      : daemonExitMessage(error.message || "Could not start xMatrix daemon.", daemonOutput);
    const needsLogin = daemonFailureNeedsLogin(`${message} ${daemonOutput}`);
    setDaemonStatus(missing ? "missing" : "error", {
      message,
      ...(!missing && !needsLogin ? { failure: daemonFailure("spawn", `${daemonOutput}\n${error.message}`) } : {}),
    });
    if (!missing && !needsLogin) {
      scheduleDaemonRestart("xMatrix daemon start failed; retrying...");
    }
  });
  child.on("exit", (code, signal) => {
    if (daemonProcess === child) {
      daemonProcess = null;
    } else {
      return;
    }
    const message = signal
      ? `xMatrix daemon stopped by ${signal}.`
      : code === 0
        ? "xMatrix daemon stopped."
        : `xMatrix daemon exited with code ${code ?? "unknown"}.`;
    if (daemonFailureNeedsLogin(`${message} ${daemonOutput}`)) {
      setDaemonStatus("error", {
        message: daemonLoginRequiredMessage(daemonOutput),
      });
      return;
    }
    if (code !== 0 && !signal) {
      // The local service the setup registered stops older daemons when it
      // starts its own (Windows ends them with 0xFFFFFFFF): this one was
      // replaced, not broken. Only a daemon nobody replaced has failed.
      void findExistingDaemonProcess().then((found) => {
        if (daemonProcess) return;
        if (found) {
          runningLocalDaemonStatus(found.pid, true);
          return;
        }
        setDaemonStatus("error", {
          message: daemonExitMessage(message, daemonOutput),
          failure: daemonFailure("exit", daemonOutput, code),
        });
      }, () => setDaemonStatus("error", {
        message: daemonExitMessage(message, daemonOutput),
        failure: daemonFailure("exit", daemonOutput, code),
      }));
    } else {
      setDaemonStatus("stopped", { message: daemonExitMessage(message, daemonOutput) });
    }
    scheduleDaemonRestart(
      signal
        ? daemonExitMessage("xMatrix daemon stopped unexpectedly; restarting daemon...", daemonOutput)
        : code === 0
          ? daemonExitMessage("xMatrix daemon exited; checking heartbeat before restart...", daemonOutput)
          : daemonExitMessage("xMatrix daemon crashed; restarting daemon...", daemonOutput)
    );
  });

  return getDaemonStatus();
}

/** The person asked to start it again: a failed seed install is tried again too. */
function retryDaemonStart() {
  seedInstallFailure = null;
  return startDaemonBestEffort();
}

async function stopDaemon(options: { disableKeepAlive?: boolean } = {}) {
  if (options.disableKeepAlive !== false) {
    disableDaemonKeepAlive();
  } else {
    clearDaemonRestartTimer();
  }

  if (!daemonProcess || !isDaemonProcessAlive(daemonProcess)) {
    daemonProcess = null;
    const existing = await findExistingDaemonProcess();
    if (existing) {
      return setDaemonStatus("running", {
        pid: existing.pid,
        message: existing.pid
          ? `xMatrix daemon is managed outside this app (pid ${existing.pid}).`
          : "xMatrix daemon is managed outside this app.",
      });
    }
    return setDaemonStatus("stopped", { message: "xMatrix daemon is stopped." });
  }

  const child = daemonProcess;
  daemonProcess = null;
  child.kill();
  return setDaemonStatus("stopped", { message: "xMatrix daemon stopped by desktop app." });
}

async function restartDaemon() {
  seedInstallFailure = null;
  if (lastSessionHandoff?.daemon === "owner-busy") {
    lastSessionHandoff = null;
  }
  enableDaemonKeepAlive();
  clearDaemonRestartTimer();

  if (!(await windowsDaemonRunKeyIsInstalled()) && (await windowsDaemonTaskIsInstalled())) {
    if (isDaemonProcessAlive(daemonProcess)) {
      daemonProcess.kill();
    }
    daemonProcess = null;

    const managedStatus = await startWindowsDaemonTaskIfAvailable({ force: true });
    if (managedStatus) {
      return managedStatus;
    }
  }

  if (await macDaemonLaunchAgentIsInstalled()) {
    if (isDaemonProcessAlive(daemonProcess)) {
      daemonProcess.kill();
    }
    daemonProcess = null;

    const managedStatus = await startMacDaemonLaunchAgentIfAvailable({ force: true });
    if (managedStatus) {
      return managedStatus;
    }
  }

  if (linuxDaemonSystemdIsInstalled()) {
    if (isDaemonProcessAlive(daemonProcess)) {
      daemonProcess.kill();
    }
    daemonProcess = null;

    const managedStatus = await startLinuxDaemonSystemdIfAvailable({ force: true });
    if (managedStatus) {
      return managedStatus;
    }
  }

  await stopDaemon({ disableKeepAlive: false });
  return startDaemonBestEffort();
}

function xmatrixConfigDir() {
  const configured = process.env.XMATRIX_CONFIG_DIR?.trim();
  if (configured) return configured;
  return path.join(app.getPath("home"), ".config", "xmatrix");
}

function desktopSettingsPath() {
  return path.join(xmatrixConfigDir(), "desktop.json");
}

function normalizeSetupStatus(value: unknown): DesktopSetupStatus {
  const record = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const completedAt = typeof record.completedAt === "string" ? record.completedAt.trim() : "";
  const updatedAt = typeof record.updatedAt === "string" ? record.updatedAt.trim() : "";
  const setupVersion = typeof record.setupVersion === "number" && Number.isFinite(record.setupVersion)
    ? Math.max(1, Math.floor(record.setupVersion))
    : DESKTOP_SETUP_VERSION;

  return {
    setupVersion,
    ...(completedAt ? { completedAt } : {}),
    updatedAt: updatedAt || new Date().toISOString(),
  };
}

async function getDesktopSetupStatus(): Promise<DesktopSetupStatus> {
  const settingsPath = desktopSettingsPath();
  try {
    const raw = await fs.promises.readFile(settingsPath, "utf8");
    return normalizeSetupStatus(JSON.parse(raw));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return {
        setupVersion: DESKTOP_SETUP_VERSION,
        updatedAt: new Date().toISOString(),
      };
    }
    if (error instanceof SyntaxError) {
      const corruptPath = `${settingsPath}.corrupt-${Date.now()}`;
      await fs.promises.rename(settingsPath, corruptPath).catch(() => undefined);
      return {
        setupVersion: DESKTOP_SETUP_VERSION,
        updatedAt: new Date().toISOString(),
      };
    }
    throw error;
  }
}

async function saveDesktopSetupStatus(value: unknown): Promise<DesktopSetupStatus> {
  const status = normalizeSetupStatus({
    ...(value && typeof value === "object" ? value as Record<string, unknown> : {}),
    setupVersion: DESKTOP_SETUP_VERSION,
    updatedAt: new Date().toISOString(),
  });
  const settingsPath = desktopSettingsPath();
  await fs.promises.mkdir(path.dirname(settingsPath), { recursive: true });
  const tempPath = `${settingsPath}.tmp-${process.pid}-${Date.now()}`;
  const serialized = `${JSON.stringify(status, null, 2)}\n`;
  let handle: fs.promises.FileHandle | null = null;
  try {
    handle = await fs.promises.open(tempPath, "wx", 0o600);
    await handle.writeFile(serialized, "utf8");
    await handle.sync();
    await handle.close();
    handle = null;
    await fs.promises.rename(tempPath, settingsPath);
  } catch (error) {
    if (handle) await handle.close().catch(() => undefined);
    await fs.promises.unlink(tempPath).catch(() => undefined);
    throw error;
  }
  return status;
}

function normalizeWorkspacePathForStorage(value: string): string {
  const normalized = path.normalize(value);
  if (process.platform === "win32") {
    if (normalized.startsWith("\\\\?\\UNC\\")) return `\\\\${normalized.slice(8)}`;
    if (normalized.startsWith("\\\\?\\")) return normalized.slice(4);
  }
  return normalized;
}

function workspaceDisplayName(workspacePath: string): string {
  return path.basename(workspacePath) || workspacePath;
}

async function execFileText(
  executable: string,
  args: string[],
  options: { cwd?: string; timeout?: number } = {}
): Promise<string> {
  const useShell = process.platform === "win32" && /\.(?:cmd|bat)$/i.test(executable);
  const { error, stdout, stderr } = await runExecFile(executable, args, {
    cwd: options.cwd,
    timeout: options.timeout ?? 3_000,
    env: { ...process.env, PATH: augmentPath(process.env.PATH) },
    shell: useShell,
    windowsHide: true,
  });
  return error ? "" : (stdout || stderr).trim();
}

async function gitOutput(cwd: string, args: string[]): Promise<string | undefined> {
  // Name the directory with -C instead of starting git inside it: Windows
  // cannot start a process whose working directory passes MAX_PATH (260),
  // while git itself reads long paths once core.longpaths is on.
  const output = await execFileText(
    "git",
    ["-c", "core.longpaths=true", "-C", cwd, ...args],
    { timeout: 2_000 }
  );
  return output || undefined;
}

async function workspaceCandidateFromPath(workspacePath: string): Promise<DesktopWorkspaceCandidate> {
  const trimmed = workspacePath.trim();
  if (!trimmed) throw new Error("Workspace path is required");
  if (!path.isAbsolute(trimmed)) throw new Error("Workspace path must be absolute");

  const canonicalPath = await fs.promises.realpath(trimmed);
  const stat = await fs.promises.stat(canonicalPath);
  if (!stat.isDirectory()) {
    throw new Error("Workspace path is not a directory");
  }

  const machineId = cliMachineId();
  const hostname = os.hostname();
  const [repoRoot, gitRemote, gitBranch] = await Promise.all([
    gitOutput(canonicalPath, ["rev-parse", "--show-toplevel"]),
    gitOutput(canonicalPath, ["remote", "get-url", "origin"]),
    gitOutput(canonicalPath, ["branch", "--show-current"]),
  ]);

  return {
    path: canonicalPath,
    canonicalCwd: normalizeWorkspacePathForStorage(canonicalPath),
    displayName: workspaceDisplayName(canonicalPath),
    machineId,
    hostname,
    repoRoot,
    gitRemote,
    gitBranch,
  };
}

function expandHomePath(value: string): string {
  if (value === "~") return os.homedir();
  if (value.startsWith("~/") || value.startsWith("~\\")) {
    return path.join(os.homedir(), value.slice(2));
  }
  return value;
}

function decodeClaudeProjectDirName(name: string): string | null {
  const trimmed = name.replace(/^-+|-+$/g, "");
  if (!trimmed) return null;
  const decoded = path.sep + trimmed.replace(/-/g, path.sep);
  return path.isAbsolute(decoded) ? decoded : null;
}

function collectWorkspacePathsFromJson(value: unknown, output: Set<string>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectWorkspacePathsFromJson(item, output);
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    const lower = key.toLowerCase();
    if (
      ["cwd", "currentdir", "current_dir", "canonicalcwd", "canonical_cwd", "workspaceroot", "workspace_root", "workspace"]
        .includes(lower) &&
      typeof item === "string" &&
      path.isAbsolute(item)
    ) {
      output.add(item);
    }
    collectWorkspacePathsFromJson(item, output);
  }
}

/** The file's text, or "" when it is missing, unreadable or over `maxBytes`. */
async function readSmallFile(filePath: string, maxBytes: number): Promise<string> {
  const handle = await fs.promises.open(filePath, "r").catch(() => null);
  if (!handle) return "";
  try {
    const { size } = await handle.stat();
    return size > maxBytes ? "" : await handle.readFile("utf8");
  } catch {
    return "";
  } finally {
    await handle.close();
  }
}

async function scanJsonWorkspaceFile(filePath: string, output: Set<string>): Promise<void> {
  const raw = await readSmallFile(filePath, 2_000_000);
  if (!raw) return;
  const isJsonl = filePath.endsWith(".jsonl");
  for (const line of raw.split(/\r?\n/).slice(0, 2_000)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      collectWorkspacePathsFromJson(JSON.parse(trimmed), output);
    } catch {
      // Ignore non-JSON lines in mixed history files.
    }
  }
  if (!isJsonl) {
    try {
      collectWorkspacePathsFromJson(JSON.parse(raw), output);
    } catch {
      // Ignore malformed config files.
    }
  }
}

async function scanClassicWorkspacePaths(root: string): Promise<string[]> {
  const output = new Set<string>();
  const stack: Array<{ dir: string; depth: number }> = [{ dir: root, depth: 0 }];
  let visited = 0;
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current.depth > 5 || visited > 1_500) continue;
    visited += 1;
    const entries = await fs.promises.readdir(current.dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      const entryPath = path.join(current.dir, entry.name);
      if (entry.isDirectory()) {
        if (path.basename(path.dirname(entryPath)) === "projects") {
          const decoded = decodeClaudeProjectDirName(entry.name);
          if (decoded) output.add(decoded);
        }
        stack.push({ dir: entryPath, depth: current.depth + 1 });
      } else if (entry.isFile() && (entry.name.endsWith(".json") || entry.name.endsWith(".jsonl"))) {
        await scanJsonWorkspaceFile(entryPath, output);
      }
    }
  }

  const valid: string[] = [];
  for (const candidate of output) {
    const stat = await fs.promises.stat(candidate).catch(() => null);
    if (stat?.isDirectory()) valid.push(candidate);
  }
  return Array.from(new Set(valid)).sort((left, right) => left.localeCompare(right));
}

// Matches the CLI's Windows probe budget and covers cold-start OS verification
// of large standalone/npm agent binaries (e.g. macOS Gatekeeper/syspolicyd).
const DISCOVERY_PROBE_TIMEOUT_MS = 15_000;
const DISCOVERY_CONCURRENCY = 6;

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = Array.from<R>({ length: items.length });
  let nextIndex = 0;
  async function runWorker() {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await worker(items[index]!);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => runWorker()));
  return results;
}

function displayProbePath(candidate: string, homeDir: string): string {
  const trimmedHome = homeDir.replace(/[\\/]+$/u, "");
  if (!trimmedHome) return candidate;
  const normalizedCandidate = process.platform === "win32" ? candidate.toLowerCase() : candidate;
  const normalizedHome = process.platform === "win32" ? trimmedHome.toLowerCase() : trimmedHome;
  if (normalizedCandidate === normalizedHome) return "~";
  if (normalizedCandidate.startsWith(`${normalizedHome}/`) || normalizedCandidate.startsWith(`${normalizedHome}\\`)) {
    return `~${candidate.slice(trimmedHome.length)}`;
  }
  return candidate;
}

const ALLOWED_VERSION_ARGS = new Set(["--version", "version", "-v", "-V"]);
const SAFE_COMMAND_NAME = /^[a-zA-Z0-9._-]+$/u;

function presetVersionArgs(preset: DesktopAgentPresetInput): string[] {
  const args = preset.management?.version?.args;
  if (Array.isArray(args) && args.length > 0 && args.length <= 2 && args.every((arg) => typeof arg === "string" && ALLOWED_VERSION_ARGS.has(arg))) {
    return [...args];
  }
  return ["--version"];
}

/** For ACP adapter presets whose CLI version lives on a companion binary
 * (e.g. `pi-acp` → `pi`, `vibe-acp` → `vibe`), return that safe bare command
 * when it is distinct from the preset's own launcher names. */
function companionVersionCommand(preset: DesktopAgentPresetInput): string | undefined {
  const cmd = preset.management?.version?.command?.trim();
  if (!cmd || !SAFE_COMMAND_NAME.test(cmd)) return undefined;
  const ownNames = new Set([preset.runtime, ...(preset.launcherNames || [])].map((name) => name.toLowerCase()));
  if (ownNames.has(cmd.toLowerCase())) return undefined;
  return cmd;
}

async function probeLauncherCandidate(executable: string, homeDir: string, versionArgs: readonly string[]): Promise<DesktopLauncherProbeAttempt> {
  const startedAt = Date.now();
  const useShell = process.platform === "win32" && /\.(?:cmd|bat)$/i.test(executable);
  const { error, stdout, stderr } = await runExecFile(executable, [...versionArgs], {
    timeout: DISCOVERY_PROBE_TIMEOUT_MS,
    env: { ...process.env, PATH: augmentPath(process.env.PATH) },
    shell: useShell,
    windowsHide: true,
  });
  const durationMs = Math.max(0, Date.now() - startedAt);
  const reportedPath = displayProbePath(executable, homeDir);
  const output = (stdout || stderr).trim();
  if (!error && output) {
    const version = extractProbeVersion(output);
    return { path: reportedPath, status: "ok", durationMs, exitCode: 0, ...(version ? { version } : {}) };
  }
  const execError = error as (Error & { killed?: boolean; code?: string | number | null }) | null;
  const exitCode = !error ? 0 : typeof execError?.code === "number" ? execError.code : null;
  const status = execError && (execError.killed || execError.code === "ETIMEDOUT") ? "timeout" : "error";
  return { path: reportedPath, status, durationMs, exitCode };
}

async function discoverSingleAgentPreset(preset: DesktopAgentPresetInput): Promise<DesktopAgentPresetDiscovery> {
  const configDirs: string[] = [];
  for (const dir of preset.classicConfigDirs || []) {
    const expanded = expandHomePath(dir);
    const stat = await fs.promises.stat(expanded).catch(() => null);
    if (stat?.isDirectory()) configDirs.push(expanded);
  }
  const workspacePaths = Array.from(new Set((await Promise.all(configDirs.map(scanClassicWorkspacePaths))).flat()));
  const workspaces: DesktopWorkspaceCandidate[] = [];
  for (const workspacePath of workspacePaths) {
    try {
      workspaces.push(await workspaceCandidateFromPath(workspacePath));
    } catch {
      // Ignore paths that disappeared or fail git/path inspection.
    }
  }
  const pathOptions = desktopPathOptions();
  const versionArgs = presetVersionArgs(preset);
  const candidates = resolveLauncherCandidates([preset.runtime, ...(preset.launcherNames || [])], {
    ...pathOptions,
    presetId: preset.id,
    envPath: process.env.PATH,
    desktopExecPath: process.execPath,
  });
  const companion = companionVersionCommand(preset);
  const companionCandidates = companion
    ? resolveLauncherCandidates([companion], {
        ...pathOptions,
        envPath: process.env.PATH,
        desktopExecPath: process.execPath,
      })
    : [];
  // For companion-backed ACP adapters (e.g. pi-acp + pi), require the adapter
  // launcher AND probe every copy of the companion CLI (never substitute the
  // adapter's version when the companion CLI is missing).
  const probeTargets = companion
    ? (candidates.length > 0 ? companionCandidates : [])
    : candidates;
  const runtimeProbes: DesktopLauncherProbeAttempt[] = [];
  const timedOutCandidates: string[] = [];
  let runtimeAvailable = false;
  for (let index = 0; index < probeTargets.length; index += 1) {
    const target = probeTargets[index]!;
    const attempt = await probeLauncherCandidate(target, pathOptions.homeDir, versionArgs);
    runtimeProbes.push(attempt);
    if (attempt.status === "ok") {
      runtimeAvailable = true;
      // Record remaining copies without launching them so the UI can flag
      // duplicate installations without paying a cold-start probe cost.
      for (const remaining of probeTargets.slice(index + 1)) {
        runtimeProbes.push({
          path: displayProbePath(remaining, pathOptions.homeDir),
          status: "not_probed",
          durationMs: 0,
        });
      }
      break;
    }
    if (attempt.status === "timeout") {
      timedOutCandidates.push(target);
    }
  }
  // If every candidate failed and the first timed out (e.g. cold-start OS
  // verification of a newly installed/updated binary), retry it once automatically.
  if (!runtimeAvailable && timedOutCandidates.length > 0) {
    await sleep(500);
    const retry = await probeLauncherCandidate(timedOutCandidates[0]!, pathOptions.homeDir, versionArgs);
    runtimeProbes.push(retry);
    if (retry.status === "ok") {
      runtimeAvailable = true;
    }
  }
  return {
    presetId: preset.id,
    displayName: preset.displayName,
    runtime: preset.runtime,
    backend: preset.backend,
    runtimeAvailable,
    configDirs,
    workspaces,
    runtimeProbes,
  };
}

async function discoverAgentPresets(presets: DesktopAgentPresetInput[]): Promise<DesktopAgentPresetDiscovery[]> {
  const knownPresets = Array.isArray(presets) ? presets.filter((preset) => preset.id !== "custom") : [];
  return mapWithConcurrency(knownPresets, DISCOVERY_CONCURRENCY, discoverSingleAgentPreset);
}

async function chooseWorkspaceDirectory(): Promise<DesktopWorkspaceCandidate | null> {
  const parentWindow = primaryWindow();
  const result = parentWindow
    ? await dialog.showOpenDialog(parentWindow, {
        properties: ["openDirectory", "createDirectory"],
        title: "Add xMatrix workspace",
      })
    : await dialog.showOpenDialog({
        properties: ["openDirectory", "createDirectory"],
        title: "Add xMatrix workspace",
      });
  if (result.canceled || !result.filePaths[0]) return null;
  return workspaceCandidateFromPath(result.filePaths[0]);
}

async function validateWorkspacePath(value: string): Promise<DesktopPathValidationResult> {
  try {
    const candidate = await workspaceCandidateFromPath(value);
    return {
      ok: true,
      path: candidate.path,
      canonicalCwd: candidate.canonicalCwd,
      displayName: candidate.displayName,
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Workspace path is invalid",
    };
  }
}

async function revealWorkspacePath(value: string): Promise<boolean> {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed || !path.isAbsolute(trimmed)) return false;
  try {
    const info = await fs.promises.stat(trimmed);
    if (!info.isDirectory()) return false;
  } catch {
    return false;
  }
  const error = await shell.openPath(trimmed);
  return !error;
}

async function checkRuntime(runtime: string): Promise<DesktopRuntimeCheckResult> {
  const executable = typeof runtime === "string" ? runtime.trim() : "";
  if (!executable) return { ok: false, runtime: executable, error: "Runtime is required" };
  if (executable.startsWith("-")) return { ok: false, runtime: executable, error: "Runtime cannot start with a flag" };
  const { error, stdout, stderr } = await runExecFile(executable, ["--version"], {
    timeout: 3_000,
    windowsHide: true,
    env: { ...process.env, PATH: augmentPath(process.env.PATH) },
  });
  if (error) return { ok: false, runtime: executable, error: error.message || "Runtime was not found" };
  return { ok: true, runtime: executable, path: executable, version: (stdout || stderr).trim() || undefined };
}

function registerIpcHandlers() {
  ipcMain.on("desktop:open-app-link-result", (event, id: number, handled: boolean) => {
    const entry = pendingAppLinks.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    pendingAppLinks.delete(id);
    // Only a page of the app is believed when it says it went there itself.
    const went = handled === true && trustedSenderOrigin(event as unknown as IpcMainInvokeEvent) !== null;
    if (!went) entry.fallback();
  });

  ipcMain.handle("desktop:launch-timing", secureIpc(event => firstLaunch.read(event.sender.id)));
  ipcMain.handle("desktop:get-context", secureIpc(() => {
    return {
      client: "desktop",
      platform: process.platform,
      machineId: cliMachineId(),
      hostname: os.hostname(),
      version: app.getVersion(),
      isPackaged: app.isPackaged,
      startUrl: getStartUrl(),
      ...(lastSessionHandoff ? { sessionHandoff: lastSessionHandoff } : {}),
    };
  }));
  ipcMain.handle("desktop:get-full-screen", secureIpc((event) => {
    return BrowserWindow.fromWebContents(event.sender)?.isFullScreen() ?? false;
  }));

  ipcMain.handle("desktop:set-badge", secureIpc((event, state: DesktopBadgeState) => {
    const window = senderWindow(event);
    if (!window) return;
    windowBadges.set(window.id, {
      mentionCount: state?.mentionCount ?? 0,
    });
    refreshDockBadge();
  }));

  ipcMain.handle("desktop:set-title", secureIpc((event, title: string) => {
    if (typeof title === "string" && title.trim()) {
      // Per window: each window titles itself after the Space it is showing.
      senderWindow(event)?.setTitle(title.trim());
    }
  }));

  /**
   * Open an in-app route in its own window — how the web Space switcher offers
   * "Open in New Window". The renderer names a path, never an origin; anything
   * that could leave the app origin is refused rather than normalized.
   */
  ipcMain.handle("desktop:open-window", secureIpc((_event, requestedPath?: string) => {
    if (typeof requestedPath !== "string" || !requestedPath.trim()) {
      createWindow();
      return true;
    }
    const target = resolveInternalAppUrl(getStartUrl(), requestedPath);
    if (!target) return false;
    openWindowForUrl(target, { navigateExisting: false });
    return true;
  }));

  ipcMain.handle("desktop:get-notification-settings", secureIpc(() => getNotificationSettings()));
  ipcMain.handle("desktop:request-notifications", secureIpc(() => getNotificationSettings()));

  ipcMain.handle("desktop:push-device", secureIpc(() => macPushDevice()));

  ipcMain.handle("desktop:notify", secureIpc((event, payload: DesktopNotificationPayload) => {
    return showNativeNotification(payload || {}, senderWindow(event)?.id);
  }));

  ipcMain.handle(
    "desktop:write-clipboard-image",
    secureIpc(
      (
        _event,
        image: {
          name?: string;
          mimeType: string;
          size: number;
          dataUrl: string;
        },
      ) => {
        if (!image?.dataUrl || typeof image.dataUrl !== "string" || !image.dataUrl.startsWith("data:")) {
          throw new Error("Invalid clipboard image data URL");
        }
        // Bound payload size (~12 MiB base64) so a bad caller cannot pin the main process.
        if (image.dataUrl.length > 16 * 1024 * 1024) {
          throw new Error("Clipboard image payload is too large");
        }
        const native = nativeImage.createFromDataURL(image.dataUrl);
        if (native.isEmpty()) {
          throw new Error("Could not decode clipboard image");
        }
        clipboard.writeImage(native);
      },
    ),
  );

  ipcMain.handle("desktop:open-external", secureIpc((_event, url: string) => {
    if (typeof url === "string") {
      openExternalUrl(url);
    }
  }));

  ipcMain.handle("desktop:check-cli-installed", secureIpc(() => checkCliInstalled()));

  ipcMain.handle("desktop:save-cli-session", secureIpc((_event, payload: DesktopCliSessionPayload) =>
    saveCliSession(payload)
  ));

  ipcMain.handle("desktop:refresh-cli-session", secureIpc((_event, payload: DesktopCliSessionPayload) =>
    refreshCliSession(payload)
  ));

  ipcMain.handle("desktop:open-cli-install", secureIpc(() => {
    openExternalUrl(CLI_INSTALL_URL);
  }));
  ipcMain.handle("desktop:install-cli", secureIpc(() => installCliFromDesktopSeed()));

  ipcMain.handle("desktop:get-daemon-status", secureIpc(() => getDaemonStatus()));
  ipcMain.handle("desktop:start-daemon", secureIpc(() => retryDaemonStart()));
  ipcMain.handle("desktop:stop-daemon", secureIpc(() => stopDaemon()));
  ipcMain.handle("desktop:restart-daemon", secureIpc(() => restartDaemon()));
  ipcMain.handle("desktop:get-local-privacy-settings", secureIpc(async (): Promise<DesktopCliPrivacySettings | null> => {
    const executable = sessionCliExecutable();
    if (!executable) return null;
    return readCliPrivacySettings({
      executable,
      env: cliRunEnv(),
      run: defaultCliRunner,
    });
  }));
  ipcMain.handle("desktop:set-local-privacy-setting", secureIpc(async (
    _event,
    key: unknown,
    enabled: unknown,
  ): Promise<DesktopCliPrivacySettings | null> => {
    if ((key !== "telemetry" && key !== "quotaProbes") || typeof enabled !== "boolean") return null;
    const executable = sessionCliExecutable();
    if (!executable) return null;
    return writeCliPrivacySetting({
      executable,
      key: key as DesktopCliPrivacyKey,
      enabled,
      env: cliRunEnv(),
      run: defaultCliRunner,
    });
  }));
  ipcMain.handle("desktop:get-setup-status", secureIpc(() => getDesktopSetupStatus()));
  ipcMain.handle("desktop:save-setup-status", secureIpc((_event, status: DesktopSetupStatus) =>
    saveDesktopSetupStatus(status)
  ));
  ipcMain.handle("desktop:choose-workspace-directory", secureIpc(() => chooseWorkspaceDirectory()));
  ipcMain.handle("desktop:validate-workspace-path", secureIpc((_event, workspacePath: string) =>
    validateWorkspacePath(workspacePath)
  ));
  ipcMain.handle("desktop:discover-agent-presets", secureIpc((_event, presets: DesktopAgentPresetInput[]) =>
    discoverAgentPresets(presets)
  ));
  ipcMain.handle("desktop:install-agent-preset", secureIpc((_event, presetId: unknown) =>
    installAgentPreset(presetId, { ...process.env, PATH: augmentPath(process.env.PATH) })
  ));
  ipcMain.handle("desktop:reveal-path", secureIpc((_event, workspacePath: string) =>
    revealWorkspacePath(workspacePath)
  ));
  ipcMain.handle("desktop:check-runtime", secureIpc((_event, runtime: string) => checkRuntime(runtime)));
  ipcMain.handle("desktop:service-sign-in", secureIpc((event, service: unknown, options: unknown) => {
    const id = signInServiceId(service);
    if (!id) throw new Error("Unknown sign-in service");
    const fresh = typeof options === "object" && options !== null && (options as { fresh?: unknown }).fresh === true;
    return signInWithWindow(id, BrowserWindow.fromWebContents(event.sender), { fresh });
  }));

  ipcMain.handle("desktop:authorize-in-browser", secureIpc((event, request: unknown) => {
    const { url, redirectParam } = (typeof request === "object" && request !== null ? request : {}) as
      Partial<BrowserAuthorizationRequest>;
    const start = hubSignInStartUrl(url, { allowLocal: !app.isPackaged });
    if (!start || !isRedirectParam(redirectParam)) throw new Error("Not an xMatrix sign-in page");
    const window = BrowserWindow.fromWebContents(event.sender);
    return authorizeInBrowser(start, redirectParam, (page) => shell.openExternal(page), () => {
      // The browser answered: bring the app that asked back in front of it.
      if (window && !window.isDestroyed()) {
        if (window.isMinimized()) window.restore();
        window.show();
        window.focus();
      }
    });
  }));
  ipcMain.handle("desktop:cancel-browser-auth", secureIpc(() => {
    cancelBrowserAuthorization();
  }));
  ipcMain.handle("desktop:sign-out", secureIpc((event) => signOutDesktopSession(event.sender.id)));

  ipcMain.handle("desktop:check-for-updates", secureIpc(() => checkForUpdates(true)));
  // The Web saw a newer release than this App: fetch it now, without dialogs.
  ipcMain.handle("desktop:check-for-updates-quietly", secureIpc(() => checkForUpdates(false)));
  ipcMain.handle("desktop:get-update-status", secureIpc(() => getUpdateStatus()));
  ipcMain.handle("desktop:install-update", secureIpc(() => installDownloadedUpdate()));
  ipcMain.handle("desktop:show-update-notification", secureIpc((_event, payload?: DesktopNotificationPayload) =>
    showUpdateNotification(payload)
  ));
}

if (process.defaultApp && process.argv.length >= 2) {
  app.setAsDefaultProtocolClient(APP_PROTOCOL, process.execPath, [path.resolve(process.argv[1])]);
} else {
  app.setAsDefaultProtocolClient(APP_PROTOCOL);
}

app.on("second-instance", (_event, argv) => {
  const link = argv.find((value) => value.startsWith(`${APP_PROTOCOL}:`));
  if (link) {
    openDeepLink(link);
    return;
  }

  // Relaunching the app with every window closed must give the user a window
  // back; otherwise just raise the one they were last in.
  const window = primaryWindow();
  if (window) {
    revealWindow(window);
  } else {
    createWindow();
  }
});

app.on("open-url", (event, url) => {
  event.preventDefault();
  if (liveWindows().length > 0) {
    openDeepLink(url);
  } else if (app.isReady()) {
    if (url.startsWith(`${APP_PROTOCOL}:`)) {
      const target = new URL(deepLinkAppPath(url, APP_PROTOCOL), getWebOrigin()).toString();
      createWindow(target);
    }
  } else {
    pendingLaunchRoutes.push({ kind: "deep-link", url });
  }
});

function dispatchNativePowerEvent(eventName: "xmatrix:native-suspend" | "xmatrix:native-resume") {
  for (const window of liveWindows()) {
    const contents = window.webContents;
    if (!contents.isDestroyed()) {
      void contents.executeJavaScript(`window.dispatchEvent(new Event(${JSON.stringify(eventName)}));`).catch(() => undefined);
    }
  }
}

function handleDesktopSuspend() {
  dispatchNativePowerEvent("xmatrix:native-suspend");
}

function dropStaleRendererConnections() {
  // Mac sleep leaves Chromium holding dead HTTP/2 sockets. The next send then
  // hangs until the 15s deadline and the catalog fetch reports Failed to fetch.
  // Windows share one session, but closing it once per window is harmless and
  // keeps this correct if a window is ever given its own partition.
  for (const window of liveWindows()) {
    const contents = window.webContents;
    if (!contents.isDestroyed()) void contents.session.closeAllConnections();
  }
  dispatchNativePowerEvent("xmatrix:native-resume");
}

function installDesktopPermissionHandlers(): void {
  const defaultSession = session.defaultSession;
  defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
    const origin = requestingOrigin || (webContents && !webContents.isDestroyed() ? webContents.getURL() : "");
    const macosMicrophoneStatus =
      process.platform === "darwin" && permission === "media"
        ? systemPreferences.getMediaAccessStatus("microphone")
        : undefined;
    return desktopPermissionCheckDecision({
      permission,
      requestingOrigin: origin,
      mediaType: details.mediaType,
      isTrustedOrigin: isTrustedAppUrl,
      macosMicrophoneStatus,
    });
  });

  defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const requestingUrl =
      details.requestingUrl || (!webContents.isDestroyed() ? webContents.getURL() : "");
    const mediaTypes = "mediaTypes" in details ? details.mediaTypes : undefined;
    const decision = desktopPermissionDecision({
      permission,
      requestingUrl,
      mediaTypes,
      isTrustedUrl: isTrustedAppUrl,
    });
    if (decision === "deny") {
      callback(false);
      return;
    }
    if (decision === "ask-macos-microphone" && process.platform === "darwin") {
      void systemPreferences
        .askForMediaAccess("microphone")
        .then((granted) => callback(granted), () => callback(false));
      return;
    }
    callback(true);
  });
}

void app.whenReady().then(async () => {
  applyDesktopNativeTheme();
  installDesktopPermissionHandlers();
  desktopCliContextReady = refreshCliContext();
  registerIpcHandlers();
  createWindow();
  await desktopCliContextReady;
  if (appIsQuitting) return;
  buildMenu();
  void startDaemonBestEffort();
  void configureAutoUpdates().catch((error) => {
    console.warn("xMatrix auto-update setup failed", error);
  });
  powerMonitor.on("suspend", handleDesktopSuspend);
  powerMonitor.on("lock-screen", handleDesktopSuspend);
  powerMonitor.on("resume", dropStaleRendererConnections);
  powerMonitor.on("unlock-screen", dropStaleRendererConnections);

  app.on("activate", () => {
    const windows = liveWindows();
    if (windows.length === 0) {
      createWindow();
    } else if (!windows.some((window) => window.isVisible())) {
      revealWindow(windows[0]);
    }
  });
});

app.on("before-quit", () => {
  appIsQuitting = true;
  cancelBrowserAuthorization();
  cancelIdleUpdateInstall?.();
  cancelIdleUpdateInstall = undefined;
  disableDaemonKeepAlive();
  stopDaemonHeartbeat();
  if (updateCheckTimer) {
    clearInterval(updateCheckTimer);
    updateCheckTimer = null;
  }
  if (daemonProcess && !daemonProcess.killed) {
    daemonProcess.kill();
    daemonProcess = null;
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

