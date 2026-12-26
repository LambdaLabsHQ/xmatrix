"use client";

import { useEffect, useRef, useState } from "react";
import { reportScreenRenderError, type ScreenErrorBoundaryKind } from "@/lib/browser-error-reporting";
import { isStaleBuild } from "@/lib/error-noise";
import { canAutoReloadStaleBuild, tryReloadStaleBuild } from "@/lib/stale-build-reload";

/**
 * What a person sees when a screen fails to render: what happened in plain
 * words and a way back. A stale build reloads itself once without showing a
 * blocking card; only a repeated failure falls back to the manual reload card.
 * Non-stale render crashes are reported to Sentry when diagnostics are allowed,
 * and the returned report id (or Next's server digest) is shown as the
 * reference a person can quote.
 */
export function AppFailureScreen({
  error,
  info,
  reset,
  boundary = "route",
}: {
  error: Error & { digest?: string };
  info?: { componentStack?: string };
  reset: () => void;
  boundary?: ScreenErrorBoundaryKind;
}) {
  const stale = isStaleBuild(error);
  const [autoReloading, setAutoReloading] = useState(() => stale && canAutoReloadStaleBuild());
  const [reported, setReported] = useState<{ error: Error; reference: string } | null>(null);
  const reloadAttemptedRef = useRef(false);
  const componentStack = info?.componentStack;

  useEffect(() => {
    console.error("[xmatrix] screen failed to render", error);
    if (stale) return;
    let active = true;
    void reportScreenRenderError(error, { boundary, componentStack }).then((reference) => {
      if (active && reference) setReported({ error, reference });
    });
    return () => {
      active = false;
    };
  }, [error, stale, boundary, componentStack]);

  useEffect(() => {
    if (!autoReloading || reloadAttemptedRef.current) return;
    reloadAttemptedRef.current = true;
    if (!tryReloadStaleBuild()) setAutoReloading(false);
  }, [autoReloading]);

  if (autoReloading) {
    return <main className="site-page site-login min-h-dvh" aria-busy="true" />;
  }

  const reference = error.digest ?? (reported?.error === error ? reported.reference : null);

  return (
    <main className="site-page site-login flex min-h-dvh items-center justify-center px-6 py-12 text-[#241f19]">
      <section role="alert" className="site-login-panel w-full max-w-lg rounded-2xl border border-black/10 bg-white p-8 shadow-sm sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9a5b3d]">{stale ? "Update ready" : "Something went wrong"}</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">
          {stale ? "xMatrix was updated" : "This screen couldn't be shown"}
        </h1>
        <p className="mt-4 text-sm leading-6 text-[#675c50]">
          {stale
            ? "Reload to continue with the new version. Nothing you sent is lost."
            : reference
              ? "Try again. If it keeps happening, reload the page or report the problem with the reference below."
              : "Try again. If it keeps happening, reload the page or report the problem."}
        </p>
        {reference && !stale ? <p className="mt-3 text-xs text-[#7a6b5b]">Reference: {reference}</p> : null}
        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <button type="button" onClick={() => stale ? window.location.reload() : reset()}
            className="inline-flex h-11 items-center justify-center rounded-lg bg-[#241f19] px-5 text-sm font-semibold text-white">
            {stale ? "Reload" : "Try again"}
          </button>
          {stale ? null : <button type="button" onClick={() => window.location.reload()}
            className="inline-flex h-11 items-center justify-center rounded-lg border border-black/15 bg-white px-5 text-sm font-semibold">
            Reload page
          </button>}
        </div>
      </section>
    </main>
  );
}
