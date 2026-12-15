"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { QueryClient, useQuery } from "@tanstack/react-query";
import {
  admitAppCompatibility,
  admitRememberedAppCompatibility,
  detectAppCompatibilityIdentity,
  detectSyncAppCompatibilityIdentity,
} from "@/lib/app-client-compatibility";
import { registerAppShellServiceWorker } from "@/lib/app-shell-sw";
import { xmatrixHubOrigin } from "@/lib/query/api-client";
import { StartupShell } from "@/components/dashboard/workspace-channel-sidebar";
import { resolveMobileDockVisibility } from "@/components/dashboard/mobile-dock-policy";
import { appRouteInfo, currentBrowserLocation, type AppView } from "@/components/dashboard/workspace-shell-navigation";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { markStartup } from "@/lib/startup-timing";

const RETRY_DELAY_MS = 2000;

function serverRememberedReady(): boolean {
  return false;
}

function clientRememberedReady(): boolean {
  const syncIdentity = detectSyncAppCompatibilityIdentity();
  return Boolean(syncIdentity && admitRememberedAppCompatibility(syncIdentity));
}

export function AppPreparationGate(props: { children: React.ReactNode }) {
  // Admission contains no user data. Keep its observers stable when AuthProvider
  // replaces the account-scoped QueryClient, so admitted children do not unmount
  // and cancel/restart all their first authenticated reads.
  const [admissionClient] = useState(() => new QueryClient());
  useEffect(() => () => admissionClient.clear(), [admissionClient]);
  const hubOrigin = xmatrixHubOrigin();
  const syncRemembered = useSyncExternalStore(noSubscription, clientRememberedReady, serverRememberedReady);
  const identity = useQuery({
    queryKey: ["app-client-identity", hubOrigin],
    queryFn: async () => {
      const detected = await detectAppCompatibilityIdentity();
      return { identity: detected, remembered: admitRememberedAppCompatibility(detected) };
    },
    staleTime: Infinity,
    retry: true,
    retryDelay: RETRY_DELAY_MS,
  }, admissionClient);
  const compatibility = useQuery({
    queryKey: ["app-client-compatibility", hubOrigin, identity.data?.identity],
    enabled: Boolean(identity.data),
    queryFn: async () => {
      const { decision } = await admitAppCompatibility(identity.data!.identity);
      if (!decision.compatible) {
        window.location.replace("/upgrade-required");
        return false;
      }
      return true;
    },
    retry: true,
    retryDelay: RETRY_DELAY_MS,
    staleTime: Infinity,
  }, admissionClient);
  const ready =
    compatibility.data === true ||
    (compatibility.data === undefined && (syncRemembered || identity.data?.remembered === true));

  // The server cannot see a native shell or the browser URL; both land right after hydration.
  const frame = useSyncExternalStore(noSubscription, nativeFrame, browserFrame);
  const view = useSyncExternalStore(noSubscription, clientStartupView, serverStartupView);

  useEffect(() => {
    if (ready) {
      markStartup("shell");
      registerAppShellServiceWorker();
    }
  }, [ready]);

  if (ready) return props.children;
  // The app's own first frame, waiting on the same screen it will open on.
  return <StartupShell {...frame} view={view} />;
}

function serverStartupView(): AppView {
  return "messages";
}

function clientStartupView(): AppView {
  return appRouteInfo(currentBrowserLocation()).view;
}

// Chromium keeps the last document on screen until the response arrives.
// Start a real reload in the key event and cover that document with the
// opening frame. A canceled navigation leaves the editor mounted underneath.
export function WorkspaceReload() {
  const [pending, setPending] = useState<Promise<unknown> | null>(null);
  useEffect(() => {
    type Reload = { committed: Promise<unknown>; finished: Promise<unknown> };
    const navigation = (window as Window & { navigation?: { reload(): Reload } }).navigation;
    if (!navigation?.reload) return;
    const apple = /Mac|iPhone|iPad/iu.test(navigator.platform || navigator.userAgent);
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.isTrusted || !event.cancelable || event.defaultPrevented || event.isComposing) return;
      const primaryOnly = apple ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
      if (!primaryOnly || event.shiftKey || event.altKey || event.key.toLowerCase() !== "r") return;
      event.preventDefault();
      if (event.repeat) return;
      // Cancellation rejects both promises, including a superseded reload.
      const { committed, finished } = navigation.reload();
      const reload = Promise.all([committed, finished]);
      setPending(reload);
      const restore = () => setPending(current => current === reload ? null : current);
      void reload.then(restore, restore);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!pending) return;
    // Keep focus for cancellation, but don't type into a covered editor.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || /^F\d+$/u.test(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "Escape") window.stop();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [pending]);

  if (!pending) return null;
  // Moving focus to a modal would commit a draft on blur, potentially
  // changing the URL and interrupting the navigation we just started.
  return (
    <div popover="manual" ref={node => node?.showPopover?.()} role="status" aria-label="Reloading workspace"
      className="fixed inset-0 z-[9999] m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 p-0">
      <StartupShell {...nativeFrame()} view={clientStartupView()} />
    </div>
  );
}

type StartupFrame = { desktopFrameClass?: string; showMobileTabDock: boolean };
const BROWSER_FRAME: StartupFrame = { showMobileTabDock: true };
const FRAMES = new Map<string, StartupFrame>([
  ["darwin", { desktopFrameClass: "xmatrix-desktop-macos", showMobileTabDock: true }],
  ["win32", { desktopFrameClass: "xmatrix-desktop-windows", showMobileTabDock: true }],
  ["ios", { showMobileTabDock: false }],
]);

function noSubscription() {
  return () => {};
}

function browserFrame(): StartupFrame {
  return BROWSER_FRAME;
}

function nativeFrame(): StartupFrame {
  const bridge = getDesktopBridge();
  const dock = resolveMobileDockVisibility({
    bridge,
    phase: "hydrated_loading",
    companion: false,
    signedIn: false,
  });
  if (!dock.webDockMounted) return FRAMES.get("ios")!;
  return FRAMES.get(bridge?.platform ?? "") ?? BROWSER_FRAME;
}
