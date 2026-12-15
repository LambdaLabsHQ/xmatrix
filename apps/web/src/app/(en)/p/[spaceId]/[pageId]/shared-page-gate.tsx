"use client";

import { useEffect } from "react";
import Link from "@/web/link";
import { useQuery } from "@tanstack/react-query";
import { BrandMark } from "@/components/shared/brand-mark";
import { Button } from "@/components/ui/button";
import { ErrorSlip } from "@/components/ui/error-notice";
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

type SharedPageGateProps =
  | {
      spaceId: string;
      pageId: string;
      publicId?: undefined;
      rawSegment?: undefined;
      kind?: "page" | "channel";
    }
  | {
      publicId: string;
      rawSegment: string;
      spaceId?: undefined;
      pageId?: undefined;
      kind?: "page" | "channel";
    };

/**
 * A page or flow at its reader address that is not public:
 * - Signed-in Space members are routed straight into the workspace (preserving `#hash` anchors)
 *   unless `?preview=1` is requested.
 * - Invited external email guests read it in place as a live read-only document.
 * - Anyone else is asked to sign in (preserving `#hash` through `/login?next=...`) or told
 *   their signed-in address has no access, without revealing whether the target exists.
 */
export function SharedPageGate(props: SharedPageGateProps) {
  const kind = props.kind ?? "page";
  const { loading, session, user, logout } = useAuth();
  const token = session?.access_token ?? null;
  const noun = kind === "channel" ? "flow" : "page";
  const prefix = kind === "channel" ? "/f" : "/p";
  const isShort = "publicId" in props && typeof props.publicId === "string" && props.publicId.length > 0;
  const shortPublicId = isShort ? props.publicId : null;
  const shortRawSegment = isShort ? props.rawSegment : null;
  const legacySpaceId = !isShort ? props.spaceId : null;
  const legacyPageId = !isShort ? props.pageId : null;
  const here = shortRawSegment
    ? `${prefix}/${encodeURIComponent(shortRawSegment)}`
    : `${prefix}/${encodeURIComponent(legacySpaceId!)}/${encodeURIComponent(legacyPageId!)}`;
  const hash = typeof window !== "undefined" ? window.location.hash : "";
  const preview = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("preview") === "1";
  const nextWithHash = `${here}${hash}`;
  const signIn = `/login?next=${encodeURIComponent(nextWithHash)}`;
  const queryScope = shortPublicId ? ["short", shortPublicId] : [legacySpaceId!, legacyPageId!];
  const read = useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, `${kind}-reader`, queryScope),
    enabled: Boolean(token),
    refetchInterval: REFRESH_MS,
    retry: (count, error) => !(error instanceof XMatrixApiError && error.status === 404) && count < 2,
    queryFn: ({ signal }) => {
      if (shortPublicId) {
        return kind === "channel"
          ? pageApi.channelReaderByPublicId(shortPublicId, token!, signal)
          : pageApi.readerByPublicId(shortPublicId, token!, signal);
      }
      return kind === "channel"
        ? pageApi.channelReader(legacySpaceId!, legacyPageId!, token!, signal)
        : pageApi.reader(legacySpaceId!, legacyPageId!, token!, signal);
    },
  });

  const redirectToWorkspace = Boolean(shortPublicId && !preview && read.data?.audience === "member");
  const workspaceTarget = redirectToWorkspace && read.data
    ? (kind === "channel"
        ? `/app/${encodeURIComponent(read.data.page.spaceId)}/channels/${encodeURIComponent(read.data.page.pageId)}${hash}`
        : `/app/${encodeURIComponent(read.data.page.spaceId)}/pages?page=${encodeURIComponent(read.data.page.pageId)}${hash}`)
    : null;

  useEffect(() => {
    if (workspaceTarget && typeof window !== "undefined") {
      window.location.replace(workspaceTarget);
    }
  }, [workspaceTarget]);

  if (read.data && !redirectToWorkspace) {
    return <PublicPageDocument page={read.data.page} present={read.data.present} live={null} signedIn kind={kind} />;
  }
  const notShared = read.error instanceof XMatrixApiError && read.error.status === 404;
  const sessionExpired = read.error instanceof XMatrixApiError && read.error.status === 401;
  const waiting = loading || redirectToWorkspace || (Boolean(token) && read.isPending);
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
              onClick={() => void logout({ redirectTo: `/login?next=${encodeURIComponent(nextWithHash)}` })}>
              Use another address
            </Button>
          </section>
        ) : sessionExpired ? (
          <section className="max-w-md py-16">
            <h1 className={PUBLIC_PAGE_TITLE_CLASS}>Your session has ended</h1>
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
              Sign in again to read this {noun}.
            </p>
            <Button nativeButton={false} className="mt-6 rounded-full px-5" render={<Link href={signIn} />}>
              Sign in again
            </Button>
          </section>
        ) : (
          <section className="max-w-md py-16">
            <h1 className={PUBLIC_PAGE_TITLE_CLASS}>This {noun} didn&apos;t open</h1>
            <ErrorSlip
              className="mt-4"
              message={userErrorMessage(read.error, "That didn't work") ?? "Something went wrong. Try again."}
              onRetry={() => void read.refetch()}
            />
          </section>
        )}
      </main>
    </div>
  );
}
