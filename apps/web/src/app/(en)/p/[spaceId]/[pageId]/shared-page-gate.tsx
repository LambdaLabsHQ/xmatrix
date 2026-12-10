"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { BrandMark } from "@/components/shared/brand-mark";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { pageApi } from "@/lib/pages/page-client";
import { XMatrixApiError } from "@/lib/query/api-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { publicSiteUrl } from "@/lib/site-url";
import { userErrorMessage } from "@/lib/user-facing-error";
import {
  PUBLIC_PAGE_BAR_CLASS,
  PUBLIC_PAGE_BRAND_CLASS,
  PUBLIC_PAGE_SHEET_CLASS,
  PUBLIC_PAGE_SHELL_CLASS,
  PUBLIC_PAGE_TITLE_CLASS,
  PublicPageDocument,
} from "./public-page-view";

/** How often a page shared with its reader is read again while it stays open, as a public page is. */
const REFRESH_MS = 15_000;

/**
 * A page at its reader address that is not public: drawn for its signed-in reader when the page is shared
 * with their address or they read it as a member (pages-and-conversations.md §5.5). Anyone else is asked to
 * sign in with the address it was shared with, or told, by the address they are signed in with, that it is
 * not shared with them. Which of these a page is never shows before then.
 */
export function SharedPageGate({ spaceId, pageId, kind = "page" }: {
  spaceId: string;
  pageId: string;
  kind?: "page" | "channel";
}) {
  const { loading, session, user, logout } = useAuth();
  const token = session?.access_token ?? null;
  const noun = kind === "channel" ? "flow" : "page";
  const prefix = kind === "channel" ? "/f" : "/p";
  const here = `${prefix}/${encodeURIComponent(spaceId)}/${encodeURIComponent(pageId)}`;
  const signIn = `/login?next=${encodeURIComponent(here)}`;
  const read = useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, `${kind}-reader`, [spaceId, pageId]),
    enabled: Boolean(token),
    refetchInterval: REFRESH_MS,
    retry: (count, error) => !(error instanceof XMatrixApiError && error.status === 404) && count < 2,
    queryFn: ({ signal }) => kind === "channel"
      ? pageApi.channelReader(spaceId, pageId, token!, signal)
      : pageApi.reader(spaceId, pageId, token!, signal),
  });
  if (read.data) {
    return <PublicPageDocument page={read.data.page} present={read.data.present} live={null} signedIn />;
  }
  const notShared = read.error instanceof XMatrixApiError && read.error.status === 404;
  const waiting = loading || (Boolean(token) && read.isPending);
  return (
    <div className={PUBLIC_PAGE_SHELL_CLASS} data-testid="shared-page-gate">
      <header className={PUBLIC_PAGE_BAR_CLASS}>
        <span />
        <BrandMark href={publicSiteUrl.origin} className={PUBLIC_PAGE_BRAND_CLASS} iconClassName="size-6"
          iconSrc="/brand/xmatrix-icon-transparent-128.png" wordmarkClassName="text-[15px]" />
      </header>
      <main className={PUBLIC_PAGE_SHEET_CLASS} aria-busy={waiting || undefined}>
        {waiting ? null : !token ? (
          <section className="max-w-md py-16">
            <h1 className={PUBLIC_PAGE_TITLE_CLASS}>This {noun} is shared with specific people</h1>
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
              Sign in with the email address it was shared with to read it.
            </p>
            <Button nativeButton={false} className="mt-6 rounded-full px-5" render={<Link href={signIn} />}>
              Sign in to read
            </Button>
          </section>
        ) : notShared ? (
          <section className="max-w-md py-16">
            <h1 className={PUBLIC_PAGE_TITLE_CLASS}>This {noun} isn&apos;t shared with you</h1>
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
              You are signed in as <strong className="text-foreground">{user?.email}</strong>. Ask whoever sent the
              link to share it with this address, or sign in with the one they shared it with.
            </p>
            <Button className="mt-6 rounded-full px-5" variant="outline"
              onClick={() => void logout({ redirectTo: `/login?next=${encodeURIComponent(here)}` })}>
              Use another address
            </Button>
          </section>
        ) : (
          <section className="max-w-md py-16">
            <h1 className={PUBLIC_PAGE_TITLE_CLASS}>This {noun} didn&apos;t open</h1>
            <p role="alert" className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
              {userErrorMessage(read.error, "That didn't work")}
            </p>
            <Button className="mt-6 rounded-full px-5" variant="outline" onClick={() => void read.refetch()}>
              Try again
            </Button>
          </section>
        )}
      </main>
    </div>
  );
}
