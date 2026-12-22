import {
  HUB_ROUTES,
  canonicalHumanHandle,
  humanDisplayNameRefusal,
  humanHandleRefusal,
  humanTimeZoneRefusal,
  parseSignupSource,
  type HumanProfile,
  type HumanProfileEdit,
} from "@xmatrix/protocol";
import type { Hono } from "hono";
import {
  diagnosticsAccountId,
  parseDiagnosticsChoice,
  readDiagnosticsConsent,
  recordDiagnosticsChoice,
  requestDiagnosticsRegime,
  requestFromPersonsConnection,
} from "./diagnostics-consent";
import { readStoredProfile, updateStoredProfile } from "./human-profile-store";
import { syncHumanProfile } from "./human-profile-sync";
import { requestErrorStatus } from "./index-shared";
import { hubRouter, PRIVATE_NO_STORE, type HubContext } from "./route-helpers";
import { recordSignupSource } from "./signup-source";
import type { Env } from "./types";

const PROFILE_UPDATE_ERRORS: Record<string, { status: 409 | 429; message: string }> = {
  handle_retired_by_other: { status: 409, message: "Handle cannot be reassigned" },
  handle_change_rate_limited: { status: 429, message: "Handle change limit reached" },
  profile_version_conflict: { status: 409, message: "Profile changed; retry" },
  handle_taken: { status: 409, message: "Handle is already taken" },
};

const codeErrors = (code: string) => (c: HubContext, error: unknown) =>
  c.json({ code, message: (error as Error).message }, requestErrorStatus(error));

async function readStrictJson<T>(c: HubContext): Promise<{ ok: true; value: T } | { ok: false; response: Response }> {
  try {
    return { ok: true, value: await c.req.json<T>() };
  } catch {
    return { ok: false, response: c.json({ code: "invalid_json", message: "Request body must be valid JSON" }, 400) };
  }
}

export function registerIndexRoutesHumanProfile(app: Hono<{ Bindings: Env }>): void {
  const r = hubRouter(app);

  r.patch(HUB_ROUTES.me_profile, { auth: "human", errors: codeErrors("profile_update_failed") }, async ({ c, user: authUser }) => {
    const parsed = await readStrictJson<HumanProfileEdit>(c);
    if (!parsed.ok) return parsed.response;
    const edit = parsed.value;
    const edited = (value: unknown): string | undefined => (typeof value === "string" ? value.trim() : undefined);
    const displayNameEdit = edited(edit.displayName);
    const handleEdit = edited(edit.handle);
    const avatarUrlEdit = edited(edit.avatarUrl);
    const bioEdit = edited(edit.bio);
    const timeZoneEdit = edited(edit.timeZone);
    if (avatarUrlEdit !== undefined) {
      if (avatarUrlEdit.length > 2048) return c.json({ code: "avatar_url_too_long", message: "Avatar URL is too long" }, 400);
      if (avatarUrlEdit && !/^https?:\/\//u.test(avatarUrlEdit)) {
        return c.json({ code: "avatar_url_invalid", message: "Avatar URL must use HTTP or HTTPS" }, 400);
      }
    }
    if (bioEdit !== undefined && bioEdit.length > 160) return c.json({ code: "bio_too_long", message: "Bio is too long" }, 400);
    if (timeZoneEdit && humanTimeZoneRefusal(timeZoneEdit)) {
      return c.json({ code: "time_zone_invalid", message: "Time zone is not a known IANA zone" }, 400);
    }

    const current = await readStoredProfile(c.env, authUser.id);
    if (!current) return c.json({ code: "profile_not_found", message: "Profile not found" }, 404);
    const displayName = displayNameEdit ?? current.name;
    const handle = canonicalHumanHandle(handleEdit ?? current.handle ?? "");
    const avatarUrl = avatarUrlEdit ?? current.image ?? "";
    const bio = bioEdit ?? current.bio ?? "";
    const timeZone = timeZoneEdit ?? current.timeZone ?? "";
    const displayNameRefusal = humanDisplayNameRefusal(displayName);
    if (displayNameRefusal) return c.json({ code: displayNameRefusal, message: "Display name is invalid" }, 400);
    const handleRefusal = humanHandleRefusal(handle);
    if (handleRefusal) return c.json({ code: handleRefusal, message: "Handle is invalid" }, 400);

    const now = new Date().toISOString();
    const nextVersion = current.profileVersion + 1;
    const result = await updateStoredProfile(c.env, {
      userId: authUser.id, currentHandle: current.handle, expectedVersion: current.profileVersion,
      displayName, avatarUrl: avatarUrl || null, handle, bio: bio || null, timeZone: timeZone || null,
      nextVersion, now, retiredSince: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
    });
    const refusal = typeof result === "string" ? PROFILE_UPDATE_ERRORS[result] : undefined;
    if (refusal) return c.json({ code: result, message: refusal.message }, refusal.status);
    const profile: HumanProfile = {
      identityId: `user:${authUser.id}`, userId: authUser.id, displayName, handle,
      ...(avatarUrl ? { avatarUrl } : {}), ...(bio ? { bio } : {}),
      ...(timeZone ? { timeZone } : {}), profileVersion: nextVersion,
    };
    const synced = await syncHumanProfile(c.env, profile, now);
    return { profile, ...(!synced ? { syncPending: true } : {}) };
  });

  r.get(HUB_ROUTES.me_diagnostics, { auth: "any", headers: PRIVATE_NO_STORE, errors: codeErrors("diagnostics_read_failed") }, async ({ c, user }) => {
    const state = await readDiagnosticsConsent(c.env, diagnosticsAccountId(user), requestDiagnosticsRegime(c.req.raw), {
      recordMissingRegime: !user.agentRun && c.req.query("build") === "beta" && requestFromPersonsConnection(c.req.raw),
    });
    return state ?? c.json({ code: "account_not_found", message: "Account not found" }, 404);
  });

  r.put(HUB_ROUTES.me_diagnostics, { auth: "human", headers: PRIVATE_NO_STORE, errors: codeErrors("diagnostics_choice_failed") }, async ({ c, user }) => {
    const parsed = await readStrictJson<unknown>(c);
    if (!parsed.ok) return parsed.response;
    const choice = parseDiagnosticsChoice((parsed.value as { choice?: unknown } | null)?.choice);
    if (!choice) return c.json({ code: "invalid_choice", message: "choice must be opted-in or opted-out" }, 400);
    if (!await recordDiagnosticsChoice(c.env, user.id, choice)) {
      return c.json({ code: "account_not_found", message: "Account not found" }, 404);
    }
    return { choice };
  });

  r.post(HUB_ROUTES.me_signup_source, { auth: "human", headers: PRIVATE_NO_STORE, errors: codeErrors("signup_source_failed") }, async ({ c, user }) => {
    const parsed = await readStrictJson<unknown>(c);
    if (!parsed.ok) return parsed.response;
    const source = parseSignupSource(parsed.value);
    if (!source) return c.json({ code: "invalid_source", message: "host must be a domain or direct" }, 400);
    return { recorded: await recordSignupSource(c.env, user.id, source) };
  });
}
