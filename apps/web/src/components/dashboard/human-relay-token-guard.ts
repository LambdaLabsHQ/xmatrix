import type { CloseDecision } from "@/lib/connectivity/reconnecting-socket";

/**
 * Thrown before opening a WebSocket when the Hub already refused the current
 * session token and renewal did not yield a distinct replacement token.
 * Tells `ReconnectingSocket` to pause idle instead of redialling the Hub in a
 * tight loop with the same refused credential (see `HUMAN_AUTH_REQUIRED_CLOSE_CODE`).
 */
export class RefusedHumanTokenError extends Error {
  constructor(message = "Session token refused by Hub; waiting for renewal") {
    super(message);
    this.name = "RefusedHumanTokenError";
  }
}

export interface HumanSocketTokenGuardDeps {
  getCurrentToken: () => string | null | undefined;
  resolveLiveToken?: (token: string) => string;
  renewToken: (rejectedToken: string) => Promise<string | null>;
}

export interface HumanSocketTokenGuard {
  /** Resolves the token for the next dial; refuses to dial with an already-rejected token unless renewed. */
  prepareDialToken: () => Promise<string>;
  /** Returns the token prepared for the current dial (or latest live token) for `human_connect`. */
  consumeDialToken: () => string;
  /** Records that the Hub refused the last credential and attempts single-flight renewal. */
  handleRefusal: () => Promise<CloseDecision>;
  /** Clears refusal state once `human_connected` confirms the credential. */
  markAccepted: () => void;
}

/**
 * Enforces the Human WebSocket auth contract (`packages/protocol/src/connections/human.ts`):
 * once the Hub refuses a token (`human_auth_invalid` / close `4401`), the client
 * must never dial again with that exact token until renewal produces a distinct token.
 */
export function createHumanSocketTokenGuard(deps: HumanSocketTokenGuardDeps): HumanSocketTokenGuard {
  const resolveToken = (raw: string | null | undefined): string => {
    const trimmed = raw?.trim() ?? "";
    if (!trimmed) return "";
    return (deps.resolveLiveToken ? deps.resolveLiveToken(trimmed) : trimmed).trim();
  };

  let refusedToken: string | null = null;
  let lastDialToken: string | null = null;

  async function tryRenew(rejected: string): Promise<string | null> {
    const renewed = (await deps.renewToken(rejected).catch(() => null))?.trim() ?? "";
    if (renewed && renewed !== rejected) {
      refusedToken = null;
      return renewed;
    }
    const latest = resolveToken(deps.getCurrentToken());
    if (latest && latest !== rejected) {
      refusedToken = null;
      return latest;
    }
    return null;
  }

  return {
    async prepareDialToken(): Promise<string> {
      const current = resolveToken(deps.getCurrentToken());
      if (!current) {
        throw new RefusedHumanTokenError("No session token available for Human socket");
      }
      if (refusedToken && current === refusedToken) {
        const replacement = await tryRenew(refusedToken);
        if (!replacement) {
          throw new RefusedHumanTokenError();
        }
        lastDialToken = replacement;
        return replacement;
      }
      if (refusedToken && current !== refusedToken) {
        refusedToken = null;
      }
      lastDialToken = current;
      return current;
    },

    consumeDialToken(): string {
      const token = lastDialToken || resolveToken(deps.getCurrentToken());
      lastDialToken = token;
      return token;
    },

    async handleRefusal(): Promise<CloseDecision> {
      const rejected = (lastDialToken || resolveToken(deps.getCurrentToken())).trim();
      if (!rejected) return "stop";
      refusedToken = rejected;
      const replacement = await tryRenew(rejected);
      if (replacement) {
        lastDialToken = replacement;
        return "reconnect";
      }
      return "stop";
    },

    markAccepted(): void {
      refusedToken = null;
    },
  };
}
