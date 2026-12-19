import {
  DIAGNOSTICS_CHOICES,
  diagnosticsRegimeForCountry,
  type DiagnosticsChoice,
  type DiagnosticsConsentState,
  type DiagnosticsRegime,
} from "@xmatrix/protocol";
import { writeWithCommitCheck, type DatabaseQuery } from "@xmatrix/db";
import { authPostgresDatabase, authPostgresTransaction } from "./auth-authority";
import type { Env } from "./types";

/**
 * An account's diagnostics consent facts (migration 0271): the regime of the
 * country it signed up from, recorded once, and its explicit choice. Clients
 * decide with `diagnosticsDecision` (packages/protocol) from these and the
 * regime of the request they make, which only the edge knows.
 */

/**
 * Whether the edge saw the person's own connection. A request a Worker made on
 * their behalf (the Web's proxy routes; Cloudflare marks every Worker
 * subrequest with `cf-worker`) carries the Worker's location, not theirs.
 */
export function requestFromPersonsConnection(request: Request): boolean {
  return !request.headers.has("cf-worker");
}

/**
 * The regime of the country Cloudflare's edge placed this request in. Only the
 * edge's own `cf.country` counts: a header could be set by any caller. A
 * request relayed by a Worker has no country of the person's: consent-required.
 */
export function requestDiagnosticsRegime(request: Request): DiagnosticsRegime {
  if (!requestFromPersonsConnection(request)) return diagnosticsRegimeForCountry(null);
  const cf = (request as Request & { cf?: { country?: unknown } }).cf;
  return diagnosticsRegimeForCountry(typeof cf?.country === "string" ? cf.country : null);
}

export function parseDiagnosticsChoice(value: unknown): DiagnosticsChoice | null {
  return DIAGNOSTICS_CHOICES.includes(value as DiagnosticsChoice) ? value as DiagnosticsChoice : null;
}

/** The account a diagnostics read is about. A Run token's subject is the Run, not the person. */
export function diagnosticsAccountId(user: { id: string; agentRun?: { ownerUserId: string } }): string {
  return user.agentRun?.ownerUserId || user.id;
}

// Both consent writes touch one account. A later edit (even to the same
// choice) cannot prove our COMMIT, so check the exact returned row version.
function writeConsent(env: Env, userId: string, operation: string, query: DatabaseQuery) {
  return writeWithCommitCheck(authPostgresDatabase(env), { requestId: `auth:${crypto.randomUUID()}`, operation },
    async (tx, confirmWith) => {
      const [row] = await tx.query<{ version: string }>(query);
      if (!row) return false;
      confirmWith({
        name: "auth_diagnostics_confirm_v1",
        text: "SELECT TRUE AS confirmed FROM control.auth_users WHERE id = $1 AND xmin::text = $2",
        values: [userId, row.version], maxRows: 1,
      });
      return true;
    });
}

function recordMissingRegime(env: Env, userId: string, regime: DiagnosticsRegime) {
  return writeConsent(env, userId, "auth.diagnostics.record_signup_regime", {
    name: "auth_diagnostics_record_regime_v2",
    text: `UPDATE control.auth_users SET diagnostics_regime = $2
      WHERE id = $1 AND diagnostics_regime IS NULL RETURNING xmin::text AS version`,
    values: [userId, regime], maxRows: 1,
  });
}

/**
 * Records the signup regime of a new account. Never overwrites one already
 * recorded. Swallows failures: this runs inside account creation, where a throw
 * fails the sign-up, and an account without a regime reads as consent-required
 * until its first beta read records one.
 */
export async function recordSignupDiagnosticsRegime(env: Env, userId: string, regime: DiagnosticsRegime) {
  try {
    await recordMissingRegime(env, userId, regime);
  } catch {
    // Intentionally silent; see above.
  }
}

/**
 * This account's consent facts and the regime of the request reading them. A
 * beta read records the request regime as the account's regime when the account
 * has none yet (one created before the column); a stable read records nothing
 * and answers consent-required for a missing one.
 */
export async function readDiagnosticsConsent(env: Env, userId: string, requestRegime: DiagnosticsRegime,
  options: { recordMissingRegime: boolean }): Promise<DiagnosticsConsentState | null> {
  const read = () => authPostgresTransaction(env, "auth.diagnostics.read", async transaction => {
    const [row] = await transaction.query<{ regime: string | null; choice: string | null }>({
      name: "auth_diagnostics_read_v1",
      text: `SELECT diagnostics_regime AS regime, diagnostics_choice AS choice
        FROM control.auth_users WHERE id = $1 LIMIT 1`,
      values: [userId], maxRows: 1,
    });
    return row;
  }, { statement: "single_read" });

  let row = await read();
  if (options.recordMissingRegime && row?.regime === null) {
    await recordMissingRegime(env, userId, requestRegime);
    // A concurrent request can win the conditional UPDATE or change the
    // choice. Return both facts from one authoritative snapshot (HUB-HY).
    row = await read();
  }
  if (!row) return null;
  return {
    accountRegime: row.regime === "default-ok" ? "default-ok" : "consent-required",
    requestRegime,
    choice: parseDiagnosticsChoice(row.choice),
  };
}

/** Records an explicit choice and when it was made. False when the account is gone. */
export async function recordDiagnosticsChoice(env: Env, userId: string, choice: DiagnosticsChoice): Promise<boolean> {
  return writeConsent(env, userId, "auth.diagnostics.choose", {
    name: "auth_diagnostics_choose_v2",
    text: `UPDATE control.auth_users SET diagnostics_choice = $2, diagnostics_choice_at = now()
      WHERE id = $1 RETURNING xmin::text AS version`,
    values: [userId, choice], maxRows: 1,
  });
}
