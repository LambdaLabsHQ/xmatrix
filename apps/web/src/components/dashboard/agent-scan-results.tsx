import { noticeClass } from "@/components/ui/status-tone";
import type { OnboardingCopy } from "@/lib/onboarding-copy";
import type { LocalScanNotice } from "./space-agent-setup";

/** The Machine's inventory owns compatibility once connected. Local checks
 * can still explain a second launcher, never override an inventory result. */
export function ScanResults({ notices, copy, mac, inventory = false }: {
  notices: LocalScanNotice[]; copy: OnboardingCopy; mac: boolean; inventory?: boolean;
}) {
  if (!notices.length) return null;
  return <div className="mt-3 space-y-2" role="status">
    {notices.map(({ presetId, displayName, runtime, runtimeAvailable, attempts, tooOld, multiple, retried, timedOut }) => {
      const failed = !inventory && !runtimeAvailable;
      const upgrade = !inventory && tooOld;
      const slowStart = mac ? copy.probeMac : copy.probeSystem;
      const reason = timedOut ? copy.probeTimedOut(displayName, Math.round(timedOut.durationMs / 10) / 100)
        : copy.probeFailed(displayName);
      return <div key={presetId} className={failed || upgrade ? noticeClass("attention") : "text-sm text-muted-foreground"}>
        {failed && (timedOut ? <p>{reason}{copy.gap}{retried && copy.retryFailed + copy.gap}{slowStart}{copy.gap}{copy.probeRetry}</p> :
          <p>{reason}{copy.gap}{copy.probeTerminal}<code className="mt-1 block break-all">{runtime} --version</code></p>)}
        {upgrade && <p>{copy.tooOld(upgrade)}{copy.gap}{copy.probeUpgrade}</p>}
        {multiple && <p>{copy.probeMultiple(displayName)}</p>}
        <details className="mt-1 text-xs">
          <summary className="cursor-pointer">{copy.scanDetails(displayName)}</summary>
          {runtimeAvailable && attempts.some(p => p.status === "timeout" || p.status === "error") &&
            <p className="mt-2">{reason}{copy.gap}{retried ? copy.probeRetried : copy.probeRecovered}</p>}
          <ol className="mt-2 space-y-1">
            {attempts.map(({ path, status, durationMs, exitCode, version }, i) =>
              <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3">
                <code className="break-all">{path}</code>
                <span>{retried && i === attempts.length - 1 && `${copy.probeRetryLabel} · `}{copy.probeResults[status]}{version && ` · ${version}`}
                  {status !== "not_probed" && ` · ${durationMs} ms`}
                  {status === "error" && exitCode != null && ` · ${copy.probeExit(exitCode)}`}</span>
              </li>)}
          </ol>
        </details>
      </div>;
    })}
  </div>;
}
