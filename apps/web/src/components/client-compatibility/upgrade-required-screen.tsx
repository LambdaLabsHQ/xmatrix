"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { checkAppCompatibility } from "@/lib/app-client-compatibility";
import { getDesktopBridge, type DesktopUpdateStatus } from "@/lib/desktop/bridge";
import {
  DESKTOP_BROKEN_UPDATER_DESCRIPTION,
  classifyDesktopUpdaterVersion,
  desktopUpdaterNeedsManualReinstall,
  desktopUpdaterNeedsQuietProbe,
  usesDesktopUpdater,
  openDesktopDirectInstaller,
  safeCheckDesktopUpdates,
} from "@/lib/desktop/updater-recovery";
import { siteHref } from "@/lib/site-url";
import { ErrorSlip } from "@/components/ui/error-notice";
import { userErrorMessage } from "@/lib/user-facing-error";

export function UpgradeRequiredScreen() {
  const [updateStatus, setUpdateStatus] = useState<DesktopUpdateStatus>();
  const [ambiguousProbeSettled, setAmbiguousProbeSettled] = useState(false);

  const compatibility = useQuery({
    queryKey: ["client-compatibility"],
    queryFn: checkAppCompatibility,
    retry: false,
  });

  const bridge = getDesktopBridge();
  const desktopVersion = bridge?.version || updateStatus?.currentVersion || compatibility.data?.identity.version;
  const needsManualReinstall = Boolean(
    usesDesktopUpdater(bridge?.platform) && desktopUpdaterNeedsManualReinstall({ version: desktopVersion, status: updateStatus }),
  );
  const waitingForAmbiguousProbe = Boolean(
    usesDesktopUpdater(bridge?.platform) &&
      classifyDesktopUpdaterVersion(desktopVersion) === "ambiguous" &&
      !needsManualReinstall &&
      !ambiguousProbeSettled,
  );

  useEffect(() => {
    if (compatibility.data?.decision.compatible && !needsManualReinstall && !waitingForAmbiguousProbe) {
      window.location.replace("/app");
    }
  }, [compatibility.data?.decision.compatible, needsManualReinstall, waitingForAmbiguousProbe]);

  useEffect(() => {
    const desktopBridge = getDesktopBridge();
    if (!desktopBridge || !usesDesktopUpdater(desktopBridge.platform)) return;
    let cancelled = false;
    void desktopBridge.getUpdateStatus?.().then((status) => {
      if (cancelled) return;
      setUpdateStatus(status);
      if (
        desktopUpdaterNeedsQuietProbe({ version: desktopBridge.version, status }) &&
        desktopBridge.checkForUpdatesQuietly
      ) {
        void desktopBridge.checkForUpdatesQuietly().then((probed) => {
          if (cancelled) return;
          if (probed) setUpdateStatus(probed);
          setAmbiguousProbeSettled(true);
        }).catch(() => {
          if (!cancelled) setAmbiguousProbeSettled(true);
        });
      } else {
        setAmbiguousProbeSettled(true);
      }
    }).catch(() => {
      if (!cancelled) setAmbiguousProbeSettled(true);
    });
    const unsubscribe = desktopBridge.onUpdateStatus?.(setUpdateStatus);
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);

  const update = useMutation({
    mutationFn: async () => {
      const desktopBridge = getDesktopBridge();
      if (!desktopBridge || !usesDesktopUpdater(desktopBridge.platform)) {
        window.location.assign("/download");
        return;
      }
      const version = desktopBridge.version || updateStatus?.currentVersion;
      try {
        const result = await safeCheckDesktopUpdates({
          bridge: desktopBridge,
          version,
          platform: desktopBridge.platform,
          currentStatus: updateStatus,
          onStatus: setUpdateStatus,
        });
        if (result.handledByDirectInstaller) return;
        let status = result.status;
        if ((status?.state === "available" || status?.state === "downloaded") && desktopBridge.installUpdate) {
          status = await desktopBridge.installUpdate();
        }
        if (status) setUpdateStatus(status);
        if (!status || status.state === "disabled" || status.state === "error") {
          await openDesktopDirectInstaller({
            bridge: desktopBridge,
            version: version || status?.currentVersion,
            platform: desktopBridge.platform,
          });
        }
      } catch {
        try {
          await openDesktopDirectInstaller({ bridge: desktopBridge, version, platform: desktopBridge.platform });
        } catch {
          window.location.assign(siteHref("/download"));
        }
      }
    },
  });

  const checking = compatibility.isPending || compatibility.isRefetching;
  const required = !checking && compatibility.data && !compatibility.data.decision.compatible
    ? compatibility.data
    : undefined;
  const unavailable = !checking && compatibility.isError
    ? userErrorMessage(compatibility.error, "Couldn't check whether this app is up to date") ?? ""
    : null;
  const summary = needsManualReinstall
    ? DESKTOP_BROKEN_UPDATER_DESCRIPTION
    : required?.decision.error || (unavailable ? "We couldn't verify whether this app is up to date." : "Checking this app before opening your workspace.");
  const installedVersion = required?.identity.version || desktopVersion;
  const minimumVersion = required?.decision.minimumVersion || (needsManualReinstall ? desktopVersion : undefined);

  return (
    <main className="site-page site-login flex min-h-dvh items-center justify-center px-6 py-12 text-[#241f19]">
      <section className="site-login-panel w-full max-w-lg rounded-2xl border border-black/10 bg-white p-8 shadow-sm sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9a5b3d]">Update required</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">This version can no longer connect</h1>
        <p className="mt-4 text-sm leading-6 text-[#675c50]">
          {summary}
        </p>
        {unavailable ? (
          <ErrorSlip
            className="mt-4"
            density="compact"
            message={unavailable}
            onRetry={() => void compatibility.refetch()}
          />
        ) : null}
        {required || needsManualReinstall ? (
          <dl className="mt-6 grid grid-cols-2 gap-3 rounded-xl bg-[#f7f3ed] p-4 text-sm">
            <div>
              <dt className="text-[#7a6b5b]">Installed</dt>
              <dd className="mt-1 font-mono font-semibold">{installedVersion || "Unknown"}</dd>
            </div>
            <div>
              <dt className="text-[#7a6b5b]">Minimum</dt>
              <dd className="mt-1 font-mono font-semibold">{minimumVersion || "Latest"}</dd>
            </div>
          </dl>
        ) : null}
        {updateStatus?.message && !needsManualReinstall ? (
          <p className="mt-4 rounded-lg border border-black/10 px-3 py-2 text-sm text-[#675c50]">
            {updateStatus.message}
          </p>
        ) : null}
        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => update.mutate()}
            disabled={update.isPending || checking}
            className="inline-flex h-11 items-center justify-center rounded-lg bg-[#241f19] px-5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {update.isPending
              ? (needsManualReinstall ? "Opening installer…" : "Checking for update…")
              : (needsManualReinstall ? "Download latest installer" : "Update xMatrix")}
          </button>
          <button
            type="button"
            onClick={() => void compatibility.refetch()}
            className="inline-flex h-11 items-center justify-center rounded-lg border border-black/15 bg-white px-5 text-sm font-semibold"
          >
            Check again
          </button>
        </div>
        <a href="/download" className="mt-5 inline-block text-sm font-medium underline underline-offset-4">
          Download the latest version manually
        </a>
      </section>
    </main>
  );
}
