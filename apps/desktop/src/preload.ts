import type { DesktopNotification, DesktopBadgeState, DesktopNotificationReply, DesktopClipboardImage } from "@xmatrix/protocol";
import { contextBridge, ipcRenderer } from "electron";
import type { DesktopCliSessionPayload } from "./cli-session";
import type {
  DesktopAgentPresetDiscovery,
  DesktopAgentPresetInput,
  DesktopDaemonStatus,
  DesktopSetupStatus,
  DesktopUpdateStatus,
} from "./desktop-ipc-types";

// The page's own way of going to an address inside the app. The main process
// is always answered, so a page without one is loaded afresh instead.
let openAppLink: ((href: string) => boolean) | null = null;
ipcRenderer.on("desktop:open-app-link", (_event, id: number, href: string) => {
  let handled = false;
  try {
    handled = openAppLink?.(href) === true;
  } catch {
    handled = false;
  }
  ipcRenderer.send("desktop:open-app-link-result", id, handled);
});

function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  const handler = (_event: Electron.IpcRendererEvent, payload: T) => listener(payload);
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.removeListener(channel, handler);
  };
}

// Buffer macOS inline notification replies arriving before React hydrates
// WorkspaceShellView and attaches `onNotificationReply`, preventing cold-launch drops.
let notificationReplyListener: ((reply: DesktopNotificationReply) => void) | null = null;
const bufferedNotificationReplies: DesktopNotificationReply[] = [];
ipcRenderer.on("desktop:notification-reply", (_event, payload: DesktopNotificationReply) => {
  if (notificationReplyListener) {
    notificationReplyListener(payload);
    return;
  }
  if (bufferedNotificationReplies.length < 32) {
    bufferedNotificationReplies.push(payload);
  }
});

const APP_VERSION_ARG_PREFIX = "--xmatrix-app-version=";
const appVersion = process.argv
  .find((arg) => arg.startsWith(APP_VERSION_ARG_PREFIX))
  ?.slice(APP_VERSION_ARG_PREFIX.length);

contextBridge.exposeInMainWorld("xmatrixDesktop", {
  client: "desktop",
  /* This shell takes `xmatrix://connect/oauth`: a connect started here comes back here from the browser. */
  connectReturn: true,
  platform: process.platform,
  ...(appVersion ? { version: appVersion } : {}),
  getContext: () => ipcRenderer.invoke("desktop:get-context"),
  getLaunchTiming: () => ipcRenderer.invoke("desktop:launch-timing"),
  setBadge: (state: DesktopBadgeState) => ipcRenderer.invoke("desktop:set-badge", state),
  setTitle: (title: string) => ipcRenderer.invoke("desktop:set-title", title),
  openWindow: (path?: string) => ipcRenderer.invoke("desktop:open-window", path),
  getNotificationSettings: () => ipcRenderer.invoke("desktop:get-notification-settings"),
  requestNotifications: () => ipcRenderer.invoke("desktop:request-notifications"),
  pushDevice: () => ipcRenderer.invoke("desktop:push-device"),
  notify: (payload: DesktopNotification) => ipcRenderer.invoke("desktop:notify", payload),
  openExternal: (url: string) => ipcRenderer.invoke("desktop:open-external", url),
  writeClipboardImage: (image: DesktopClipboardImage) =>
    ipcRenderer.invoke("desktop:write-clipboard-image", image),
  checkCliInstalled: () => ipcRenderer.invoke("desktop:check-cli-installed"),
  saveCliSession: (payload: DesktopCliSessionPayload) =>
    ipcRenderer.invoke("desktop:save-cli-session", payload),
  refreshCliSession: (payload: DesktopCliSessionPayload) =>
    ipcRenderer.invoke("desktop:refresh-cli-session", payload),
  openCliInstall: () => ipcRenderer.invoke("desktop:open-cli-install"),
  installCli: () => ipcRenderer.invoke("desktop:install-cli"),
  getDaemonStatus: () => ipcRenderer.invoke("desktop:get-daemon-status"),
  startDaemon: () => ipcRenderer.invoke("desktop:start-daemon"),
  stopDaemon: () => ipcRenderer.invoke("desktop:stop-daemon"),
  restartDaemon: () => ipcRenderer.invoke("desktop:restart-daemon"),
  getLocalPrivacySettings: (): Promise<{ telemetry: boolean; quotaProbes: boolean } | null> =>
    ipcRenderer.invoke("desktop:get-local-privacy-settings"),
  setLocalPrivacySetting: (
    key: "telemetry" | "quotaProbes",
    enabled: boolean,
  ): Promise<{ telemetry: boolean; quotaProbes: boolean } | null> =>
    ipcRenderer.invoke("desktop:set-local-privacy-setting", key, enabled),
  getSetupStatus: () => ipcRenderer.invoke("desktop:get-setup-status"),
  saveSetupStatus: (status: DesktopSetupStatus) =>
    ipcRenderer.invoke("desktop:save-setup-status", status),
  chooseWorkspaceDirectory: () => ipcRenderer.invoke("desktop:choose-workspace-directory"),
  validateWorkspacePath: (workspacePath: string) =>
    ipcRenderer.invoke("desktop:validate-workspace-path", workspacePath),
  installAgentPreset: (presetId: string): Promise<{ ok: boolean; message: string }> =>
    ipcRenderer.invoke("desktop:install-agent-preset", presetId),
  discoverAgentPresets: (presets: DesktopAgentPresetInput[]): Promise<DesktopAgentPresetDiscovery[]> =>
    ipcRenderer.invoke("desktop:discover-agent-presets", presets),
  revealPath: (workspacePath: string) => ipcRenderer.invoke("desktop:reveal-path", workspacePath),
  checkRuntime: (runtime: string) => ipcRenderer.invoke("desktop:check-runtime", runtime),
  serviceSignIn: (service: string, options?: { fresh?: boolean }) =>
    ipcRenderer.invoke("desktop:service-sign-in", service, options),
  authorizeInBrowser: (request: { url: string; redirectParam: string }) =>
    ipcRenderer.invoke("desktop:authorize-in-browser", request),
  cancelBrowserAuth: () => ipcRenderer.invoke("desktop:cancel-browser-auth"),
  clearSession: () => ipcRenderer.invoke("desktop:sign-out"),
  onAuthChanged: (listener: (event: { signedOut: boolean }) => void) =>
    subscribe("desktop:auth-changed", listener),
  checkForUpdates: () => ipcRenderer.invoke("desktop:check-for-updates"),
  checkForUpdatesQuietly: () => ipcRenderer.invoke("desktop:check-for-updates-quietly"),
  getUpdateStatus: () => ipcRenderer.invoke("desktop:get-update-status"),
  installUpdate: () => ipcRenderer.invoke("desktop:install-update"),
  showUpdateNotification: (payload?: DesktopNotification) =>
    ipcRenderer.invoke("desktop:show-update-notification", payload),
  onUpdateStatus: (listener: (status: DesktopUpdateStatus) => void) =>
    subscribe("desktop:update-status", listener),
  getFullScreen: (): Promise<boolean> => ipcRenderer.invoke("desktop:get-full-screen"),
  onFullScreenChange: (listener: (fullScreen: boolean) => void) =>
    subscribe("desktop:full-screen-changed", listener),
  onDaemonStatus: (listener: (status: DesktopDaemonStatus) => void) =>
    subscribe("desktop:daemon-status", listener),
  onOpenAppLink: (listener: (href: string) => boolean) => {
    openAppLink = listener;
    return () => {
      if (openAppLink === listener) openAppLink = null;
    };
  },
  onNotificationReply: (listener: (reply: DesktopNotificationReply) => void) => {
    notificationReplyListener = listener;
    if (bufferedNotificationReplies.length > 0) {
      const queued = bufferedNotificationReplies.splice(0, bufferedNotificationReplies.length);
      for (const item of queued) {
        try {
          listener(item);
        } catch {
          // Listener failure on one queued reply must not drop siblings.
        }
      }
    }
    return () => {
      if (notificationReplyListener === listener) notificationReplyListener = null;
    };
  },
});
