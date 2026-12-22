"use client";
import type { DesktopUpdateStatus, DesktopDaemonStatus, DesktopCliInstallResult, DesktopSetupStatus, DesktopClipboardImage, DesktopCliSessionPayload, DesktopCliSessionSaveResult, DesktopSessionHandoff, DesktopNotification, DesktopBadgeState, DesktopNotificationReply, DesktopAgentPresetInput, DesktopWorkspaceCandidateFields, DesktopAgentPresetDiscoveryShape } from "@xmatrix/protocol";
export type { DesktopUpdateStatus, DesktopDaemonPhase, DesktopDaemonStatus, DesktopDaemonFailure, DesktopCliInstallResult, DesktopSetupStatus, DesktopClipboardImage, DesktopCliSessionPayload, DesktopCliSessionSaveResult, DesktopSessionHandoff } from "@xmatrix/protocol";

type NativeBridgeClient = "desktop" | "ios" | "android" | string;
type NativeBridgePlatform = NodeJS.Platform | "ios" | "android" | string;

export type DesktopContext = {
  client?: NativeBridgeClient;
  platform: NativeBridgePlatform;
  machineId?: string;
  hostId?: string;
  hostName?: string;
  hostname?: string;
  version: string;
  isPackaged: boolean;
  startUrl: string;
  sessionHandoff?: DesktopSessionHandoff;
};

type DesktopNotificationPermission =
  | "granted"
  | "denied"
  | "not-determined"
  | "provisional"
  | "ephemeral"
  | "unsupported";

type DesktopNotificationStatus = {
  supported: boolean;
  permission: DesktopNotificationPermission;
  alert?: boolean;
  badge?: boolean;
  sound?: boolean;
};

export type DesktopWorkspaceCandidate = DesktopWorkspaceCandidateFields & { hostId?: string; hostName?: string; hostname?: string };

export type DesktopAgentPresetDiscovery = DesktopAgentPresetDiscoveryShape<DesktopWorkspaceCandidate>;

type DesktopPathValidationResult = {
  ok: boolean;
  path?: string;
  canonicalCwd?: string;
  displayName?: string;
  error?: string;
};

export type DesktopRuntimeCheckResult = {
  ok: boolean;
  runtime: string;
  path?: string;
  version?: string;
  error?: string;
};

/** A Google Play subscription purchase the app holds; the Hub verifies it with Google. */
export type GooglePlayPurchase = {
  purchaseToken: string;
  productIds: string[];
  state: "purchased" | "pending";
  accountToken: string;
};

export type ApplePurchaseTransaction = {
  transactionId: string;
  originalTransactionId: string;
  productId: string;
  environment: "Production" | "Sandbox";
};

export type NativeAttachmentPickerSource = "photos" | "camera" | "files";

export type DesktopBridge = {
  googlePlayProducts?: (input: { subscriptionId: string }) => Promise<{ basePlanId: string; displayPrice: string }[]>;
  googlePlayPurchase?: (input: { subscriptionId: string; basePlanId: string; accountToken: string }) => Promise<{
    status: "purchased" | "pending" | "cancelled"; purchase?: GooglePlayPurchase;
  }>;
  googlePlayPurchases?: (input: { subscriptionId: string }) => Promise<GooglePlayPurchase[]>;
  googlePlayManage?: (input: { subscriptionId: string }) => Promise<void>;
  appleProducts?: (productIds: string[]) => Promise<{ id: string; displayName: string; displayPrice: string }[]>;
  applePurchase?: (input: { productId: string; appAccountToken: string; productIds: string[] }) => Promise<{
    status: "purchased" | "pending" | "cancelled"; transaction?: ApplePurchaseTransaction;
  }>;
  applePurchases?: (input: { productIds: string[]; restore: boolean }) => Promise<ApplePurchaseTransaction[]>;
  appleFinish?: (transactionId: string) => Promise<void>;
  appleManage?: () => Promise<void>;
  client?: NativeBridgeClient;
  platform: NativeBridgePlatform;
  /** Optional synchronous shell version injected by native preload/document-start scripts. */
  version?: string;
  getContext: () => Promise<DesktopContext>;
  getLaunchTiming?: () => Promise<{ processToNavigation: number; windowShown?: number } | null>;
  setBadge: (state: DesktopBadgeState) => Promise<void>;
  setTitle: (title: string) => Promise<void>;
  /**
   * Open an in-app route in a second shell window, so one user can work in two
   * Spaces at once. Resolves false when the shell refuses the path. Absent on
   * web and on shells older than multi-window support.
   */
  openWindow?: (path?: string) => Promise<boolean>;
  getNotificationSettings?: () => Promise<DesktopNotificationStatus>;
  requestNotifications?: () => Promise<DesktopNotificationStatus>;
  /**
   * What the Hub pushes to on this device, once the person allows
   * notifications; null when they do not or the shell cannot be pushed to.
   * The Mac app says so with `app`, since Apple addresses it separately.
   */
  pushDevice?: () => Promise<
    | { platform: "apns" | "fcm"; token: string; app?: "mac" }
    | { status: "unavailable" | "unsupported" | "denied" }
    | null
  >;
  /**
   * Ask the native mobile shell to show the OS store review prompt if its
   * local engagement threshold and cooldown are met. Silently no-ops otherwise.
   */
  requestStoreReview?: () => Promise<boolean | void>;
  notify: (payload: DesktopNotification) => Promise<boolean | void>;
  openExternal: (url: string) => Promise<void>;
  getClipboardImages?: () => Promise<DesktopClipboardImage[]>;
  /** Write an image onto the OS clipboard via Electron nativeImage. */
  writeClipboardImage?: (image: DesktopClipboardImage) => Promise<void>;
  /**
   * True when the iOS native shell implements `WKUIDelegate.runOpenPanelWith`
   * and reads the one-shot source armed by the composer's single-surface
   * attachment menu so `<input type="file">` receives disk-backed Files directly.
   * Absent on web and older shells.
   */
  nativeAttachmentOpenPanel?: boolean;
  checkCliInstalled: () => Promise<{ installed: boolean; version?: string }>;
  saveCliSession?: (payload: DesktopCliSessionPayload) => Promise<DesktopCliSessionSaveResult>;
  refreshCliSession?: (payload: DesktopCliSessionPayload) => Promise<DesktopCliSessionSaveResult>;
  openCliInstall: () => Promise<void>;
  /** Install the CLI from the App's bundled seed and register the daemon. */
  installCli?: () => Promise<DesktopCliInstallResult>;
  getDaemonStatus?: () => Promise<DesktopDaemonStatus>;
  startDaemon?: () => Promise<DesktopDaemonStatus>;
  stopDaemon?: () => Promise<DesktopDaemonStatus>;
  restartDaemon?: () => Promise<DesktopDaemonStatus>;
  getLocalPrivacySettings?: () => Promise<{ telemetry: boolean; quotaProbes: boolean } | null>;
  setLocalPrivacySetting?: (
    key: "telemetry" | "quotaProbes",
    enabled: boolean,
  ) => Promise<{ telemetry: boolean; quotaProbes: boolean } | null>;
  getSetupStatus?: () => Promise<DesktopSetupStatus>;
  saveSetupStatus?: (status: DesktopSetupStatus) => Promise<DesktopSetupStatus>;
  chooseWorkspaceDirectory?: () => Promise<DesktopWorkspaceCandidate | null>;
  validateWorkspacePath?: (workspacePath: string) => Promise<DesktopPathValidationResult>;
  discoverAgentPresets?: (presets: DesktopAgentPresetInput[]) => Promise<DesktopAgentPresetDiscovery[]>;
  installAgentPreset?: (presetId: string) => Promise<{ ok: boolean; message: string }>;
  revealPath?: (workspacePath: string) => Promise<boolean>;
  checkRuntime?: (runtime: string) => Promise<DesktopRuntimeCheckResult>;
  /**
   * Sign a connector in to its service in a window of the shell's own and
   * answer the session that window then holds (apps/desktop/src/sign-in-services.ts).
   * `fresh` forgets the account the window was signed in to first. Absent on
   * web and on shells older than it.
   */
  serviceSignIn?: (service: string, options?: { fresh?: boolean }) =>
    Promise<{ status: "signed-in"; session: string } | { status: "cancelled" }>;
  /**
   * Open a Hub sign-in page in the system's sign-in sheet (iOS), a browser tab
   * over the app (Android) or the default browser (desktop), and answer the
   * URL the page finally returns to. The shell adds its own return address as
   * `redirectParam`. Rejects with an AbortError when the person closes it.
   * `ephemeral` keeps no browser sign-in around (iOS), to use another account.
   * Absent on shells older than signing in in place.
   */
  authorizeInBrowser?: (request: { url: string; redirectParam: string; ephemeral?: boolean }) => Promise<string>;
  /** Abort an active browser sign-in flow and close any local loopback listener. */
  cancelBrowserAuth?: () => Promise<void>;
  /**
   * Durably clear native shell session state on sign-out (WebView/Electron cookies,
   * storage, staged temp attachments, OS badge, Desktop CLI/daemon session, and
   * sibling Electron windows).
   */
  clearSession?: () => Promise<void>;
  /** Notifies open desktop windows when another window signed out. */
  onAuthChanged?: (listener: (event: { signedOut: boolean }) => void) => () => void;
  /** The shell takes `xmatrix://connect/oauth`, so a connect started in it returns to it from the browser. */
  connectReturn?: boolean;
  /**
   * Open a connect's authorization page (the provider's https page) in the
   * provider's own app when one is installed and claims it, otherwise in the
   * system's sign-in sheet (iOS) or a browser tab over the app (Android). The
   * grant comes back through `xmatrix://connect/oauth`, so the shell, not a
   * browser, finishes it. Rejects with an AbortError when the person closes
   * the sheet. Absent on desktop and on mobile shells older than it.
   */
  openConnect?: (url: string) => Promise<void>;
  /** Sign in with Apple, natively (iOS): the identity token for `nonce`, and the name Apple shares the first time. */
  signInWithApple?: (request: { nonce: string }) => Promise<{
    identityToken: string; givenName?: string; familyName?: string;
  }>;
  checkForUpdates: () => Promise<DesktopUpdateStatus | void>;
  /** Fetches a newer release now, without dialogs (builds since 2.3). */
  checkForUpdatesQuietly?: () => Promise<DesktopUpdateStatus | void>;
  getUpdateStatus?: () => Promise<DesktopUpdateStatus>;
  installUpdate?: () => Promise<DesktopUpdateStatus>;
  showUpdateNotification?: (payload?: DesktopNotification) => Promise<boolean>;
  onUpdateStatus?: (listener: (status: DesktopUpdateStatus) => void) => () => void;
  /** Whether this window is in macOS native full screen, where the traffic lights are hidden. */
  getFullScreen?: () => Promise<boolean>;
  onFullScreenChange?: (listener: (fullScreen: boolean) => void) => () => void;
  onDaemonStatus?: (listener: (status: DesktopDaemonStatus) => void) => () => void;
  onNotificationReply?: (listener: (reply: DesktopNotificationReply) => void) => () => void;
  /**
   * The shell asks the page to go to an address inside the app (a tapped
   * notification, a link to a conversation). The page answers whether it did;
   * the shell loads the address afresh only when it did not.
   */
  onOpenAppLink?: (listener: (href: string) => boolean) => () => void;
  /** iOS native shell controls the bottom tab dock instead of the web-rendered one. */
  setMobileTabState?: (state: {
    visible: boolean; activeView: string; spaceId?: string | null; userId?: string | null;
    /** An Agent in the Space is working now: the Status pulse runs. */
    statusLive?: boolean;
  }) => Promise<void>;
  /** Notify native mobile shells whether a live voice call is active so lock-screen/background audio and mic stay alive. */
  setVoiceSessionState?: (state: { active: boolean; muted: boolean }) => Promise<void>;
  /** One-way replacement of the current bundled call tone on capable shells. */
  setVoiceCallCue?: (cue: "ringback" | "connected" | "ended" | "stop") => void;
  /** A tab the user picked; `spaceId` when that tab must follow the Space the user is in. */
  onMobileTabChange?: (listener: (event: { view: string; spaceId?: string }) => void) => () => void;
  /** Android asks the Web shell to consume system Back before WebView history or Activity exit. */
  onBackRequested?: (listener: () => boolean) => () => void;
};

declare global {
  interface Window {
    xmatrixDesktop?: DesktopBridge;
  }
}

export function getDesktopBridge(): DesktopBridge | null {
  if (typeof window === "undefined") {
    return null;
  }

  return window.xmatrixDesktop || null;
}
