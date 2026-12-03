import assert from "node:assert/strict";
import { readCodexVoicePreference, writeCodexVoicePreference } from "../src/codex-voice-preference.ts";
import { integration, isolatedPostgres } from "../../db/test/postgres-database.fixture.mjs";

integration("codex voice preference persists on control.auth_users and clears back to null", async () => {
  const f = await isolatedPostgres("codex_voice_preference", { shard: true });
  const env = {
    AUTH_AUTHORITY: "postgres",
    RELAY_POSTGRES: { connectionString: f.url.toString() },
    RELAY_POSTGRES_SHARD_ID: "shard-0",
  };
  try {
    await f.run(
      `INSERT INTO control.auth_users(id,name,email,email_verified,created_at,updated_at,handle)
       VALUES ($1,$1,$1||'@example.test',true,now(),now(),$1)`,
      ["voice_user"],
    );
    assert.deepEqual(await readCodexVoicePreference(env, "voice_user"), { voice: null });
    assert.equal(await writeCodexVoicePreference(env, "voice_user", "juniper"), true);
    assert.deepEqual(await readCodexVoicePreference(env, "voice_user"), { voice: "juniper" });
    assert.equal(await writeCodexVoicePreference(env, "voice_user", null), true);
    assert.deepEqual(await readCodexVoicePreference(env, "voice_user"), { voice: null });
    assert.equal(await readCodexVoicePreference(env, "missing_user"), null);
    assert.equal(await writeCodexVoicePreference(env, "missing_user", "cove"), false);
    await assert.rejects(
      f.run("UPDATE control.auth_users SET codex_voice_preference = $2 WHERE id = $1", ["voice_user", "Invalid Voice"]),
    );
  } finally {
    await f.close();
  }
});
