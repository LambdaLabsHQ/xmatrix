import { isCodexVoiceName, type CodexVoicePreference } from "@xmatrix/protocol";
import { writeWithCommitCheck } from "@xmatrix/db";
import { authAuthority, authPostgresDatabase, authPostgresTransaction } from "./auth-authority";
import type { Env } from "./types";

/**
 * An account's preselected Codex live voice (migration 0294). Null means no
 * explicit preference, so Codex's default voice is used.
 */

function requirePostgres(env: Env): void {
  if (authAuthority(env) !== "postgres") {
    throw new Error("Codex voice preference needs the PostgreSQL authority");
  }
}

export async function readCodexVoicePreference(
  env: Env,
  userId: string,
): Promise<CodexVoicePreference | null> {
  requirePostgres(env);
  return authPostgresTransaction(env, "auth.codex_voice.read", async (transaction) => {
    const rows = await transaction.query<{ voice: string | null }>({
      name: "auth_codex_voice_read_v1",
      text: `SELECT codex_voice_preference AS voice
        FROM control.auth_users WHERE id = $1 LIMIT 1`,
      values: [userId],
      maxRows: 1,
    });
    const row = rows[0];
    if (!row) return null;
    return { voice: isCodexVoiceName(row.voice) ? row.voice : null };
  }, { statement: "single_read" });
}

export async function writeCodexVoicePreference(
  env: Env,
  userId: string,
  voice: string | null,
): Promise<boolean> {
  requirePostgres(env);
  return writeWithCommitCheck(
    authPostgresDatabase(env),
    { requestId: `auth:${crypto.randomUUID()}`, operation: "auth.codex_voice.write" },
    async (transaction, confirmWith) => {
      const [row] = await transaction.query<{ version: string }>({
        name: "auth_codex_voice_write_v2",
        text: `UPDATE control.auth_users SET codex_voice_preference = $2
          WHERE id = $1 RETURNING xmin::text AS version`,
        values: [userId, voice],
        maxRows: 1,
      });
      if (!row) return false;
      confirmWith({
        name: "auth_codex_voice_confirm_v1",
        text: "SELECT TRUE AS confirmed FROM control.auth_users WHERE id = $1 AND xmin::text = $2",
        values: [userId, row.version],
        maxRows: 1,
      });
      return true;
    },
  );
}
