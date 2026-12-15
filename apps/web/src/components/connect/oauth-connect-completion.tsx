"use client";

import { useEffect, useRef, useState } from "react";
import { WEB_PROXY_ROUTES } from "@xmatrix/protocol";
import { useAuth } from "@/lib/auth-context";
import {
  completeNotionImportOAuth,
  savePendingNotionImportSession,
} from "@/lib/notion-migration-client";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { InstallationOutcome, SignInElsewhere } from "./installation-consent";
import { buttonVariants } from "@/components/ui/button";
import { getDesktopBridge } from "@/lib/desktop/bridge";

const CALLBACK_KEYS = ["state", "code", "configurationId", "teamId", "next", "flow", "error"] as const;
type CallbackParams = Partial<Record<(typeof CALLBACK_KEYS)[number], string>>;

/**
 * Finishes a one-click connect (or standalone Notion import) as the signed-in human.
 * The Hub exchanges the grant only when that person started the flow, so a link sent
 * by someone else cannot bind this person's account to another user or Space.
 */
export function OAuthConnectCompletion() {
  const { session, user, loading } = useAuth();
  const params = useRef<CallbackParams | null>(null);
  const started = useRef(false);
  const [flow, setFlow] = useState<string>("");
  const [error, setError] = useState("");
  /* Set when the desktop app started this connect and this page is the browser: the grant goes back to the app. */
  const [appLink, setAppLink] = useState("");

  useEffect(() => {
    if (params.current) return;
    const query = new URLSearchParams(window.location.search);
    // Keep the one-use code in memory only; never forward it through login or app navigation.
    window.history.replaceState(null, "", window.location.pathname);
    const read: CallbackParams = {};
    for (const key of CALLBACK_KEYS) {
      const values = query.getAll(key);
      if (values.length > 1) { setError("This authorization request is invalid. Please start again."); return; }
      if (values.length === 1) read[key] = values[0];
    }
    if (read.flow) setFlow(read.flow);
    if (!read.state) { setError("This authorization request is missing or invalid. Please start again."); return; }
    if (query.get("via") === "desktop" && !getDesktopBridge()) {
      const link = `xmatrix://connect/oauth?${new URLSearchParams(read as Record<string, string>).toString()}`;
      setAppLink(link);
      window.location.assign(link);
      return;
    }
    params.current = read;
  }, []);

  useEffect(() => {
    if (!session || started.current || !params.current) return;
    const current = params.current;
    if (current.flow === "notion-import" && !user?.id) return;
    started.current = true;
    const navigateTo = (redirect: string) => {
      const target = new URL(redirect, window.location.origin);
      if (target.protocol !== "https:" && target.origin !== window.location.origin) {
        throw new Error("unexpected redirect");
      }
      window.location.assign(target.toString());
    };

    if (current.flow === "notion-import") {
      const ownerId = user?.id;
      completeNotionImportOAuth({
        token: session.access_token,
        state: current.state ?? "",
        code: current.code,
        error: current.error,
        signal: AbortSignal.timeout(60_000),
      }).then((result) => {
        if (!result.cancelled) {
          savePendingNotionImportSession(ownerId, {
            importSession: result.importSession,
            workspaceId: result.workspaceId,
            workspaceName: result.workspaceName,
          });
        }
        navigateTo(result.redirect);
      }).catch(() => {
        setError("Notion authorization could not be completed. Return to xMatrix and click Import from Notion to try again.");
      });
      return;
    }

    xmatrixApiRequest<{ redirect: string }>({ url: WEB_PROXY_ROUTES.connector_oauth_complete, token: session.access_token,
      method: "POST", body: current, signal: AbortSignal.timeout(60_000) }).then(({ redirect }) => {
      navigateTo(redirect);
    }).catch(() => {
      // Do not replay a possibly consumed code, or display provider/private error payloads.
      setError("This app could not be connected. Return to Apps and start a fresh connect from the Space you want.");
    });
  }, [session, user]);

  const isNotionImport = flow === "notion-import";

  return <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-5 px-6 py-12">
    <h1 className="text-2xl font-semibold">{isNotionImport ? "Import from Notion" : "Connect an app"}</h1>
    {appLink ? <>
      <p className="text-sm text-muted-foreground">Signed in. The xMatrix app finishes the authorization; you can close this tab.</p>
      <a className={buttonVariants({ variant: "default" })} href={appLink}>Open xMatrix</a>
    </> : error ? null : loading || session ? (
      <p className="text-sm text-muted-foreground">
        {isNotionImport ? "Preparing your Notion import preview…" : "Finishing the connection…"}
      </p>
    ) : (
      <SignInElsewhere>
        {isNotionImport
          ? "Sign in in a separate tab with the account that started this import, then return here."
          : "Sign in in a separate tab as the Space admin who started this connect, then return here."}
      </SignInElsewhere>
    )}
    {appLink ? null : <InstallationOutcome error={error} href="/app" />}
  </main>;
}
