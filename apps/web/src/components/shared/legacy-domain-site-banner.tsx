"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, X } from "lucide-react";
import {
  canonicalUrlForLegacyLocation,
  captureLegacyHostVisit,
  dismissLegacyNotice,
  isLegacyNoticeDismissed,
} from "@/lib/legacy-migration-notice";

/**
 * Captures one-shot legacy `.sh` redirect hints on every web route (stripping
 * the internal query param cleanly) and renders a calm, dismissible top bar
 * when someone loads a public marketing/docs page directly on `xmatrix.sh`.
 * Renders nothing during SSR and nothing on `xmatrix.page`.
 */
export function LegacyDomainSiteBanner() {
  const [banner, setBanner] = useState<{
    id: string;
    legacyHost: string;
    canonicalHost: string;
    canonicalHref: string;
  } | null>(null);

  useEffect(() => {
    captureLegacyHostVisit();
    const pathname = window.location.pathname;
    if (pathname === "/app" || pathname.startsWith("/app/")) return;
    const mapped = canonicalUrlForLegacyLocation(window.location.href);
    if (!mapped) return;
    const id = `site-legacy-domain:${mapped.legacyHost}`;
    if (isLegacyNoticeDismissed(id)) return;
    setBanner({ id, ...mapped });
  }, []);

  if (!banner) return null;

  return (
    <div
      role="status"
      data-testid="legacy-domain-site-banner"
      className="flex w-full items-center justify-between gap-3 border-b border-black/10 bg-[#f6f1e8] px-4 py-2 text-xs text-[#4b4137]"
    >
      <span className="min-w-0 leading-snug">
        xMatrix has moved from <strong>{banner.legacyHost}</strong> to <strong>{banner.canonicalHost}</strong>. Update your bookmarks and clients to the new domain.
      </span>
      <span className="inline-flex shrink-0 items-center gap-3">
        <a
          href={banner.canonicalHref}
          className="inline-flex items-center gap-0.5 font-semibold text-[#241f19] underline underline-offset-2 hover:opacity-80"
        >
          Open on {banner.canonicalHost}
          <ArrowUpRight className="size-3.5" aria-hidden />
        </a>
        <button
          type="button"
          aria-label="Dismiss"
          className="opacity-60 transition-opacity hover:opacity-100"
          onClick={() => {
            dismissLegacyNotice(banner.id);
            setBanner(null);
          }}
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </span>
    </div>
  );
}
