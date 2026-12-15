"use client";

import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import Link from "@/web/link";
import { Button } from "@/components/ui/button";
import { ErrorNotice, ErrorSlip, errorSlipActionClass } from "@/components/ui/error-notice";
import { useAuth } from "@/lib/auth-context";
import { answerOAuthConsent, readOAuthClient, type OAuthClientSummary } from "@/lib/auth-client";
import { XMatrixApiError } from "@/lib/query/api-client";

/** What each scope lets an outside app do, in the person's terms. */
const SCOPE_TEXT: Record<string, string> = {
  "xmatrix:read": "Read the pages and channels you can read in your Spaces",
  "xmatrix:write": "Edit pages and send messages as you",
  email: "See your email address",
  profile: "See your name and picture",
  offline_access: "Stay connected until you remove it",
};

/**
 * An outside AI app (ChatGPT, Grok, Cursor…) asks to reach the person's
 * xMatrix. Nothing is granted until they choose; the app acts with exactly
 * their own access and can be removed later.
 */
export function OAuthConsent() {
  const { user, loading } = useAuth();
  // Read after mount: the server render has no query to agree with.
  const [query, setQuery] = useState<URLSearchParams | null>(null);
  useEffect(() => setQuery(new URLSearchParams(window.location.search)), []);
  const [client, setClient] = useState<OAuthClientSummary | null>(null);
  const [readError, setReadError] = useState<unknown>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const clientId = query?.get("client_id") ?? "";
  const returnHost = (() => { try { return new URL(query?.get("redirect_uri") ?? "").host; } catch { return ""; } })();
  const requested = new Set((query?.get("scope") ?? "").split(" "));
  const scopes = Object.keys(SCOPE_TEXT).filter((scope) => requested.has(scope));
  const loginHref = query?.toString()
    ? `/login?next=${encodeURIComponent(`/oauth/consent?${query.toString()}`)}`
    : "/login";

  useEffect(() => {
    let current = true;
    setClient(null);
    setReadError(null);
    if (!user || !clientId) return;
    readOAuthClient(clientId).then((loaded) => {
      if (current) setClient(loaded);
    }).catch((reason: unknown) => {
      if (current) setReadError(reason);
    });
    return () => { current = false; };
  }, [clientId, reloadNonce, user]);

  // The answer is one request: whether it is on its way and how it failed are read from it. Once answered the
  // page is leaving, so the buttons stay off. A failed read of the request is a note of its own.
  const answering = useMutation({
    mutationFn: async ({ accept, asked }: { accept: boolean; asked: URLSearchParams }) =>
      window.location.assign(await answerOAuthConsent(accept, asked)),
  });
  const pending = answering.isPending || answering.isSuccess;
  const activeError = answering.error ?? readError;
  const activeErrorAction = answering.error ? "Couldn't answer the app's request" as const : "Couldn't read the app's request" as const;
  const sessionExpired = activeError instanceof XMatrixApiError && activeError.status === 401;
  function answer(accept: boolean) {
    if (!query || pending || (accept && (!client || !returnHost))) return;
    answering.mutate({ accept, asked: query });
  }

  const appName = client?.name ?? "An app";
  return <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-5 px-6 py-12">
    <h1 className="text-2xl font-semibold">{appName} wants to use your xMatrix</h1>
    {!query ? <p className="text-sm text-muted-foreground">Reading the request…</p>
      : !clientId ? <ErrorSlip message="This request is missing or invalid. Start again from the app." />
      : loading || (user && !client && !activeError) ? <p className="text-sm text-muted-foreground">Reading the request…</p>
      : !user ? (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">Sign in to xMatrix to review and approve this app&apos;s access.</p>
          <Button nativeButton={false} className="rounded-full px-5" render={<Link href={loginHref} />}>
            Sign in to xMatrix
          </Button>
        </div>
      ) : <>
        <p className="text-sm">Signed in as {user.email}. {appName} will be able to:</p>
        <ul className="list-disc space-y-1 pl-5 text-sm">{scopes.map((scope) => <li key={scope}>{SCOPE_TEXT[scope]}</li>)}</ul>
        <p className="text-sm text-muted-foreground">It acts as you, with only the access you have. You can remove it at any time.</p>
        <p className="text-sm">This app supplied its own name. xMatrix has not verified its identity.
          Only allow access if you started this connection from an app you trust.</p>
        {returnHost ? <p className="text-sm">Access will be returned to <strong className="break-all"><bdi>{returnHost}</bdi></strong>.</p>
          : <ErrorSlip density="compact" message="The return address is missing or invalid. Start again from the app." />}
        <div className="flex gap-3">
          <Button disabled={pending || !client || !returnHost} onClick={() => answer(true)}>Allow</Button>
          <Button variant="outline" disabled={pending} onClick={() => answer(false)}>Deny</Button>
        </div>
      </>}
    {activeError ? (
      <ErrorNotice
        error={activeError}
        action={activeErrorAction}
        variant="banner"
        onRetry={!answering.error ? () => setReloadNonce((n) => n + 1) : undefined}
        actions={sessionExpired ? (
          <Link href={loginHref} className={errorSlipActionClass("primary")}>
            Sign in again
          </Link>
        ) : undefined}
      />
    ) : null}
  </main>;
}
