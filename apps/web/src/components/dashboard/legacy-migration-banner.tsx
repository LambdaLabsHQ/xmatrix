"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { CircleArrowUp, ExternalLink, RefreshCw, X } from "lucide-react";
import {
  APP_COMPATIBILITY_ADVISORY_EVENT,
  acceptedAppCompatibilityAdvisory,
} from "@/lib/app-client-compatibility";
import { getDesktopBridge, type DesktopContext, type DesktopUpdateStatus } from "@/lib/desktop/bridge";
import { openDesktopDirectInstaller } from "@/lib/desktop/updater-recovery";
import { extensionEmbedParent } from "@/lib/extension-embed";
import {
  captureLegacyHostVisit,
  dismissLegacyNotice,
  isLegacyNoticeDismissed,
  resolveWorkspaceMigrationNotice,
} from "@/lib/legacy-migration-notice";
import { siteHref } from "@/lib/site-url";
import { cn } from "@/lib/utils";
import { useLatestComponentRelease } from "./latest-component-releases";

function subscribeAdvisory(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(APP_COMPATIBILITY_ADVISORY_EVENT, onChange);
  return () => window.removeEventListener(APP_COMPATIBILITY_ADVISORY_EVENT, onChange);
}

/**
 * Calm, dismissible in-flow notice for legacy `.sh` visits and older clients.
 * Sits in normal flex flow inside `<main>` (matching DiagnosticsConsentPrompt)
 * so it never overlaps messages, the composer, or liquid-glass surfaces.
 */
export function LegacyMigrationBanner({
  desktopContext,
  desktopUpdateStatus,
  checkingDesktopUpdates,
  onCheckDesktopUpdates,
  onInstallDesktopUpdate,
  mobileDockVisible = false,
  mobileFabVisible = false,
}: {
  desktopContext: DesktopContext | null;
  desktopUpdateStatus: DesktopUpdateStatus | null;
  checkingDesktopUpdates: boolean;
  onCheckDesktopUpdates: () => void;
  onInstallDesktopUpdate: () => void;
  mobileDockVisible?: boolean;
  mobileFabVisible?: boolean;
}) {
  const [legacyHostVisit, setLegacyHostVisit] = useState<string | null>(null);
  const [dismissedId, setDismissedId] = useState<string | null>(null);
  const advisory = useSyncExternalStore(subscribeAdvisory, acceptedAppCompatibilityAdvisory, () => undefined);

  useEffect(() => {
    setLegacyHostVisit(captureLegacyHostVisit());
  }, []);

  const bridge = getDesktopBridge();
  const isExtension = Boolean(extensionEmbedParent());
  const clientKind = (desktopContext?.client || bridge?.client || desktopContext?.platform || bridge?.platform || "").toLowerCase();
  const isDesktopNative = Boolean(bridge) && clientKind !== "ios" && clientKind !== "android";
  const latestDesktop = useLatestComponentRelease("desktop", desktopContext?.version, isDesktopNative);

  const notice = resolveWorkspaceMigrationNotice({
    hasNativeBridge: Boolean(bridge),
    bridgeClient: bridge?.client,
    bridgePlatform: bridge?.platform,
    desktopContext,
    desktopUpdateStatus,
    latestDesktopVersion: latestDesktop?.version,
    advisory,
    isExtension,
    legacyHostVisit,
  });

  if (!notice || dismissedId === notice.id || isLegacyNoticeDismissed(notice.id)) return null;

  const dismiss = () => {
    dismissLegacyNotice(notice.id);
    setDismissedId(notice.id);
  };

  const openExternal = (url: string) => {
    if (bridge?.openExternal) {
      void bridge.openExternal(url);
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const barClass = cn(
    "relative z-10 flex w-full shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-border/60 bg-background/95 px-4 py-2 text-xs text-muted-foreground",
    mobileDockVisible
      ? "mb-[var(--app-mobile-dock-band,0px)] md:mb-0"
      : "pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] md:pb-2",
    mobileFabVisible && "pr-[calc(var(--mobile-horizontal-padding,1rem)+4.75rem)] md:pr-4",
  );

  const renderAction = () => {
    if (notice.kind === "desktop-update") {
      if (notice.requiresManualReinstall) {
        return (
          <button
            type="button"
            className="inline-flex items-center gap-1 font-semibold text-foreground underline underline-offset-2 transition-opacity hover:opacity-80"
            onClick={() => void openDesktopDirectInstaller({
              bridge,
              version: desktopContext?.version || desktopUpdateStatus?.currentVersion,
              platform: desktopContext?.platform || bridge?.platform,
            })}
          >
            Download installer
            <ExternalLink className="size-3" aria-hidden />
          </button>
        );
      }
      if (desktopUpdateStatus?.state === "downloaded") {
        return (
          <button
            type="button"
            className="inline-flex items-center gap-1 font-semibold text-foreground underline underline-offset-2 transition-opacity hover:opacity-80"
            onClick={onInstallDesktopUpdate}
          >
            <CircleArrowUp className="size-3.5" aria-hidden />
            Restart to update
          </button>
        );
      }
      if (desktopUpdateStatus?.state === "checking" || checkingDesktopUpdates) {
        return <span className="font-medium text-foreground">Checking for updates…</span>;
      }
      if (desktopUpdateStatus?.state === "available" || desktopUpdateStatus?.state === "downloading") {
        const pct = desktopUpdateStatus.percent === undefined ? "" : ` (${Math.round(desktopUpdateStatus.percent)}%)`;
        return <span className="font-medium text-foreground">Downloading update{pct}…</span>;
      }
      if (desktopUpdateStatus?.enabled) {
        return (
          <button
            type="button"
            className="inline-flex items-center gap-1 font-semibold text-foreground underline underline-offset-2 transition-opacity hover:opacity-80"
            onClick={onCheckDesktopUpdates}
          >
            <RefreshCw className="size-3" aria-hidden />
            Update now
          </button>
        );
      }
      return (
        <button
          type="button"
          className="inline-flex items-center gap-1 font-semibold text-foreground underline underline-offset-2 transition-opacity hover:opacity-80"
          onClick={() => openExternal(siteHref("/download"))}
        >
          Download latest
          <ExternalLink className="size-3" aria-hidden />
        </button>
      );
    }
    if (notice.kind === "ios-update" || notice.kind === "android-update" || notice.kind === "extension-update") {
      return (
        <button
          type="button"
          className="inline-flex items-center gap-1 font-semibold text-foreground underline underline-offset-2 transition-opacity hover:opacity-80"
          onClick={() => openExternal(notice.actionUrl)}
        >
          {notice.actionLabel}
          <ExternalLink className="size-3" aria-hidden />
        </button>
      );
    }
    return null;
  };

  return (
    <div className={barClass} role="status" data-testid="legacy-migration-banner" data-notice-kind={notice.kind}>
      <span className="min-w-0 leading-snug">{notice.message}</span>
      <span className="inline-flex shrink-0 items-center gap-3">
        {renderAction()}
        <button
          type="button"
          aria-label="Dismiss"
          className="inline-flex items-center gap-1 font-semibold text-foreground/80 transition-opacity hover:text-foreground"
          onClick={dismiss}
        >
          {notice.kind === "browser-bookmark" ? "Got it" : <X className="size-3.5" aria-hidden />}
        </button>
      </span>
    </div>
  );
}
