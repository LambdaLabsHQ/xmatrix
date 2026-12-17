import { accountIdentityRevoked as revokedOnDirectory } from "@xmatrix/db";
import { authAuthority, authPostgresTransaction } from "./auth-authority";
import { ServiceUnavailable } from "./error-contract";
import { postgresRetryAfterSeconds } from "./postgres-error-classification";
import type { Env } from "./types";

/** A failed key or revocation lookup leaves the credential undecided. */
export class AuthVerificationUnavailable extends ServiceUnavailable {
  constructor(error?: unknown) {
    super("auth_verification_unavailable", "Sign-in could not be checked right now. Try again.",
      postgresRetryAfterSeconds(error) * 1_000);
  }
}

/** PostgreSQL owns deletion; no token/cache can resurrect a committed identity. */
export async function accountIdentityRevoked(env: Env, userId: string): Promise<boolean> {
  if (authAuthority(env) !== "postgres") return false; // This deployment cannot accept deletion requests.
  try {
    // Every authenticated request asks this, so it is one lock-free read, not BEGIN, read and COMMIT.
    return await authPostgresTransaction(env, "auth.account-revocation", (tx) => revokedOnDirectory(tx, userId),
      { statement: "single_read" });
  } catch (error) {
    throw new AuthVerificationUnavailable(error);
  }
}
