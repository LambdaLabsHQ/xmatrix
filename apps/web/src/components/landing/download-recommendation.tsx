"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ArrowRight, Download } from "lucide-react";
import Image from "@/web/image";
import Link from "@/web/link";
import { WoodPanel } from "@/components/ui/material-surfaces";
import { APP_STORE_URL, GOOGLE_PLAY_URL } from "@/lib/app-stores";
import { useOptionalAuthUserId } from "@/lib/auth-context";
import { detectIntelMac } from "@/lib/desktop/updater-recovery";
import { withCurrentSignupSource } from "@/lib/signup-source";
import { type SiteLocale } from "@/lib/site-locales";
import { sitePagesCopy, type DownloadPageCopy } from "@/lib/site-pages-copy";
import { appHref } from "@/lib/site-url";

export type Channel = "stable" | "dev";
export type Platform = "macOS" | "Windows" | "Android" | "iOS" | "Linux" | "unknown";

/** Whether a download link serves a desktop installer that will connect this computer after install. */
export function isDesktopInstallerHref(href?: string | null): boolean {
  return Boolean(href?.startsWith("/api/desktop/releases/"));
}

/**
 * Quiet next-step link shown once a desktop installer download has started,
 * letting a signed-out visitor sign in while downloading so the Desktop app
 * can reuse the browser session immediately on first launch.
 */
export function PostDownloadSignInLink({
  prompt,
  buttonLabel,
  surface = "paper",
  align = "start",
}: {
  prompt: string;
  buttonLabel: string;
  surface?: "paper" | "wood";
  align?: "start" | "center";
}) {
  const href = withCurrentSignupSource(appHref("/login"));
  const promptTone = surface === "wood" ? "text-[#f7efe4]/90" : "text-[#4e4c47]";
  const buttonTone = surface === "wood"
    ? "bg-white/14 text-[#f7efe4] shadow-[inset_0_0_0_1px_oklch(0.95_0.02_75/0.32)] hover:bg-white/22"
    : "bg-white/90 text-[#171714] shadow-[inset_0_0_0_1px_oklch(0.255_0.025_58/0.18)] hover:bg-white hover:shadow-[inset_0_0_0_1px_oklch(0.255_0.025_58/0.3)]";
  const layout = align === "center"
    ? "flex flex-col items-center gap-2 text-center sm:flex-row sm:justify-center sm:gap-3"
    : "flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:gap-3";
  return (
    <div data-testid="post-download-sign-in" className={layout}>
      <p className={`text-sm leading-6 ${promptTone}`}>{prompt}</p>
      <Link
        href={href}
        rel="nofollow"
        data-testid="post-download-sign-in-button"
        className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-[600] whitespace-nowrap transition-[background-color,box-shadow] duration-120 ease-in-out ${buttonTone}`}
      >
        <span>{buttonLabel}</span>
        <ArrowRight className="size-3.5 shrink-0" aria-hidden />
      </Link>
    </div>
  );
}

export function detectPlatform(): Platform {
  const { userAgent, platform, maxTouchPoints } = navigator;
  // iPadOS can report a desktop Mac user agent.
  if (/iPhone|iPad|iPod/i.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1)) return "iOS";
  if (/Android/i.test(userAgent)) return "Android";
  if (/Windows/i.test(userAgent)) return "Windows";
  if (/Macintosh|Mac OS X/i.test(userAgent)) return "macOS";
  if (/Linux/i.test(userAgent)) return "Linux";
  return "unknown";
}

export { detectIntelMac };

type DownloadLinksCopy = Pick<
  DownloadPageCopy,
  "appleSiliconDetail" | "intelDetail" | "windowsDetail" | "linuxDetail" | "androidDetail"
> & {
  downloadFor: (platform: "macOS" | "Windows" | "Linux" | "Android") => string;
};

export const macDownloads = (copy: DownloadLinksCopy, channel: Channel = "stable") => ({
  arm64: { name: "Apple Silicon", href: `/api/desktop/releases/${channel}/latest-arm64.dmg`, label: copy.downloadFor("macOS"), detail: copy.appleSiliconDetail },
  x64: { name: "Intel", href: `/api/desktop/releases/${channel}/latest-x64.dmg`, label: copy.downloadFor("macOS"), detail: copy.intelDetail },
});

export const downloads = (copy: DownloadLinksCopy, channel: Channel = "stable") => ({
  Windows: { href: `/api/desktop/releases/${channel}/latest-x64.exe`, label: copy.downloadFor("Windows"), detail: copy.windowsDetail },
  Linux: { href: `/api/desktop/releases/${channel}/latest-x64.AppImage`, label: copy.downloadFor("Linux"), detail: copy.linuxDetail },
  Android: { href: `/api/android/releases/${channel}/latest.apk`, label: copy.downloadFor("Android"), detail: copy.androidDetail },
});

/** Phones install from their store; only Preview, which the stores do not carry, falls back to the Android APK. */
export const phoneDownloads = (copy: DownloadPageCopy, channel: Channel = "stable") => ({
  iOS: { href: APP_STORE_URL, label: copy.downloadFor("iPhone"), detail: copy.iosDetail },
  Android: channel === "stable"
    ? { href: GOOGLE_PLAY_URL, label: copy.downloadFor("Android"), detail: copy.androidDetail }
    : { href: `/api/android/releases/${channel}/latest.apk`, label: copy.downloadFor("Android"), detail: copy.androidApkDetail },
});

/** Where the web app of a channel lives: Preview is the beta Web. */
export const webApp = (channel: Channel) => channel === "stable" ? appHref("/app") : "https://beta.xmatrix.page/app";

/**
 * The App build for this device, once it is known: `platform` stays "unknown"
 * until the browser has been asked, and `download` is null where there is no
 * native App (unknown).
 */
export function useDeviceDownload(copy: DownloadPageCopy, channel: Channel = "stable") {
  const [platform, setPlatform] = useState<Platform>("unknown");
  const [intelMac, setIntelMac] = useState(false);
  useEffect(() => {
    const detected = detectPlatform();
    setPlatform(detected);
    if (detected === "macOS") detectIntelMac().then(setIntelMac).catch(() => {});
  }, []);
  const download = platform === "macOS" ? macDownloads(copy, channel)[intelMac ? "x64" : "arm64"]
    : platform === "Windows" ? downloads(copy, channel).Windows
    : platform === "Linux" ? downloads(copy, channel).Linux
    : platform === "iOS" || platform === "Android" ? phoneDownloads(copy, channel)[platform] : null;
  const otherMac = platform === "macOS" ? macDownloads(copy, channel)[intelMac ? "arm64" : "x64"] : null;
  return { platform, download, otherMac };
}

export const DOWNLOAD_QUIET_LINK_CLASS =
  "download-quiet-link font-[550] text-[var(--site-ink-muted)] underline decoration-[oklch(0.49_0.03_62/0.32)] underline-offset-4 transition-[color,text-decoration-color] duration-120 ease-in-out hover:text-[var(--site-ink)] hover:decoration-current";

/** The page's one action. `channelSwitch` sits beside the button it decides. */
export function DownloadRecommendation({
  channel = "stable",
  channelSwitch,
  locale = "en",
  downloadStarted: controlledDownloadStarted,
  onDesktopDownloadStart,
}: {
  channel?: Channel;
  channelSwitch?: ReactNode;
  locale?: SiteLocale;
  downloadStarted?: boolean;
  onDesktopDownloadStart?: () => void;
}) {
  const copy = sitePagesCopy[locale].download;
  const { platform, download, otherMac } = useDeviceDownload(copy, channel);
  const [localDownloadStarted, setLocalDownloadStarted] = useState(false);
  const signedInUserId = useOptionalAuthUserId();
  const downloadStarted = controlledDownloadStarted ?? localDownloadStarted;
  const markDesktopDownload = (href?: string | null) => {
    if (!isDesktopInstallerHref(href)) return;
    setLocalDownloadStarted(true);
    onDesktopDownloadStart?.();
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center text-center" data-testid="download-recommendation">
      <Image src="/brand/xmatrix-icon-128.png" alt="" width={72} height={72} priority className="download-app-icon rounded-[22.5%] shadow-[0_1px_2px_oklch(0.18_0.04_55/0.16),0_18px_30px_-16px_oklch(0.18_0.04_55/0.5)]" />
      <h1 className="site-display mt-8 text-5xl font-semibold leading-[1.02] text-foreground sm:text-6xl">
        {platform === "unknown" || download ? copy.getXMatrix : copy.useOnWeb}
      </h1>
      <div className="relative mt-9 flex w-full flex-col items-center gap-y-1 sm:w-auto">
        <WoodPanel
          as="a"
          href={download?.href ?? webApp(channel)}
          rel={download ? undefined : "nofollow"}
          onClick={() => markDesktopDownload(download?.href)}
          className="site-wood-pill inline-flex h-12 w-full items-center justify-center gap-2 px-7 text-sm sm:w-auto"
        >
          {download && <Download className="size-4" />}
          {download ? download.label : copy.openWebApp}
        </WoodPanel>
        {/* Beside the button on desktop, without moving it off the page's centre line. */}
        {channelSwitch && <div className="sm:absolute sm:left-full sm:top-1/2 sm:ml-4 sm:-translate-y-1/2 sm:whitespace-nowrap">{channelSwitch}</div>}
      </div>
      {downloadStarted && !signedInUserId && (
        <div className="mt-4 w-full sm:w-auto">
          <PostDownloadSignInLink
            prompt={copy.signInToConnectComputer}
            buttonLabel={copy.signInToXMatrix}
            surface="paper"
            align="center"
          />
        </div>
      )}
      {/* One line under the action: what this build is for, and the other Mac build when there is one. */}
      <p className="mt-5 max-w-md text-sm leading-6 text-muted-foreground">
        {otherMac && download ? download.detail.replace(/[.。]$/, "") : download ? download.detail : platform === "unknown" ? copy.chooseBelow : copy.noNative(platform)}
        {otherMac && <> · <a href={otherMac.href} onClick={() => markDesktopDownload(otherMac.href)} className={DOWNLOAD_QUIET_LINK_CLASS}>{copy.otherMac(otherMac.name)}</a></>}
      </p>
    </div>
  );
}
