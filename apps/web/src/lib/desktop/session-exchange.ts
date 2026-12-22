import { WEB_PROXY_ROUTES, type AuthResponse } from "@xmatrix/protocol";
import type { DesktopBridge, DesktopCliSessionPayload } from "./bridge";
import { errorFromResponse, xmatrixRawResponse, unexpectedResponse } from "../query/api-client";

export type DesktopSessionSyncSnapshot = {
  active: boolean;
  error: string | null;
  ownerUnconfirmed?: boolean;
};

// Existing Electron releases wrap the CLI refusal in an IPC error. Only this
// pre-write refusal is safe to retry, never an ambiguous import failure.
export function desktopOwnerUnconfirmed(error: unknown): boolean {
  return error instanceof Error && error.message.includes(
    "Could not confirm which account is running the background service. Your sign-in was left unchanged.",
  );
}

const DESKTOP_SESSION_SYNC_EVENT = "xmatrix:desktop-session-sync";

function emitDesktopSessionSync(detail: DesktopSessionSyncSnapshot): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<DesktopSessionSyncSnapshot>(DESKTOP_SESSION_SYNC_EVENT, { detail }));
}

export function subscribeDesktopSessionSync(listener: (snapshot: DesktopSessionSyncSnapshot) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<DesktopSessionSyncSnapshot>).detail;
    if (detail && typeof detail.active === "boolean") listener(detail);
  };
  window.addEventListener(DESKTOP_SESSION_SYNC_EVENT, handler);
  return () => window.removeEventListener(DESKTOP_SESSION_SYNC_EVENT, handler);
}

/** Emits scoped web→desktop CLI session sync status at the owning boundary without module-level state. */
export async function trackDesktopSessionSync<T>(run: () => Promise<T>, formatError?: (error: unknown) => string): Promise<T> {
  emitDesktopSessionSync({ active: true, error: null });
  try {
    const result = await run();
    emitDesktopSessionSync({ active: false, error: null });
    return result;
  } catch (error) {
    const message = formatError
      ? formatError(error)
      : error instanceof Error && error.message
        ? error.message
        : "Couldn't save your sign-in on this computer.";
    emitDesktopSessionSync({ active: false, error: message, ownerUnconfirmed: desktopOwnerUnconfirmed(error) });
    throw error;
  }
}

export async function requestCliSessionExchange(token: string) {
  const exchangeResponse = await xmatrixRawResponse(WEB_PROXY_ROUTES.cli_exchange_session, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
  });
  if (!exchangeResponse.ok) throw await errorFromResponse(exchangeResponse);
  return (await exchangeResponse.json().catch(() => ({}))) as Partial<AuthResponse>;
}

export async function exchangeDesktopCliSession(token: string): Promise<DesktopCliSessionPayload> {
  const cliSession = await requestCliSessionExchange(token);
  if (
    !cliSession.token ||
    !cliSession.refreshToken ||
    !cliSession.user ||
    !cliSession.hubUrl ||
    !cliSession.relayUrl
  ) {
    throw unexpectedResponse("The local daemon session");
  }

  return {
    token: cliSession.token,
    refreshToken: cliSession.refreshToken,
    user: cliSession.user,
    hubUrl: cliSession.hubUrl,
    relayUrl: cliSession.relayUrl,
  };
}

/**
 * Signing the desktop app in also signs this computer's CLI and daemon in with
 * a session of their own. That part may fail (an old daemon, no CLI yet)
 * without failing the app's own sign-in.
 */
export async function handDesktopSessionToCli(
  bridge: DesktopBridge | null,
  token: string,
  options?: { isCurrent?: () => boolean },
): Promise<void> {
  if (!bridge?.saveCliSession) return;
  const stillCurrent = () => options?.isCurrent?.() ?? true;
  if (!stillCurrent()) return;
  try {
    const exchanged = await exchangeDesktopCliSession(token);
    if (!stillCurrent()) return;
    const saved = await trackDesktopSessionSync(async () => bridge.saveCliSession!(exchanged));
    if (!stillCurrent()) return;
    if (saved.daemon !== "owner-busy" && saved.daemon !== "restarting") {
      await bridge.startDaemon?.();
    }
  } catch (cliError) {
    if (!stillCurrent()) return;
    console.warn("Signed in, but this computer's CLI session could not be updated", cliError);
  }
}
