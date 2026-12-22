import type { Hono } from "hono";
import {
  HUB_ROUTES,
  HUMAN_AVATAR_MAX_BYTES,
  humanAvatarBytesMatchMimeType,
  humanAvatarMimeType,
  humanAvatarMimeTypeForObjectKey,
  humanAvatarObjectKey,
  isHumanAvatarObjectPath,
  sha256Hex,
} from "@xmatrix/protocol";
import { accountIdentityRevoked } from "./account-identity-status";
import { humanProfileFromStored, readStoredProfile, updateStoredAvatar } from "./human-profile-store";
import { syncHumanProfile } from "./human-profile-sync";
import { hubOrigin, readBoundedRequestBody, requestErrorStatus } from "./index-shared";
import { hubRouter, waitUntilSafe, type HubContext } from "./route-helpers";
import type { Env } from "./types";

const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";

function avatarError(c: HubContext, code: string, message: string, status: 400 | 404 | 409 | 413 | 415 | 503): Response {
  return c.json({ code, message }, status);
}

async function commitAvatarPointer(c: HubContext, userId: string, avatarUrl: string | null): Promise<Response> {
  const current = await readStoredProfile(c.env, userId);
  if (!current) return avatarError(c, "profile_not_found", "Profile not found", 404);
  const now = new Date().toISOString();
  const nextVersion = current.profileVersion + 1;
  if (!(await updateStoredAvatar(c.env, userId, avatarUrl, current.profileVersion, nextVersion, now))) {
    return avatarError(c, "profile_version_conflict", "Profile changed; retry", 409);
  }
  const profile = humanProfileFromStored(userId, current, { avatarUrl, profileVersion: nextVersion });
  const synced = await syncHumanProfile(c.env, profile, now);
  return c.json({ profile, ...(!synced ? { syncPending: true } : {}) });
}

export function registerIndexRoutesHumanAvatar(app: Hono<{ Bindings: Env }>): void {
  app.get("/api/avatars/:userId/:file", async (c) => {
    const objectPath = `${c.req.param("userId")}/${c.req.param("file")}`;
    if (!isHumanAvatarObjectPath(objectPath) || (await accountIdentityRevoked(c.env, c.req.param("userId")))) {
      return avatarError(c, "avatar_not_found", "Avatar not found", 404);
    }
    const bucket = c.env.ATTACHMENT_BUCKET;
    if (!bucket) return avatarError(c, "avatar_storage_unavailable", "Avatar storage is unavailable", 503);
    const key = `avatars/${objectPath}`;
    const mimeType = humanAvatarMimeTypeForObjectKey(key);
    const object = mimeType ? await bucket.get(key) : null;
    if (!mimeType || !object) return avatarError(c, "avatar_not_found", "Avatar not found", 404);
    return new Response(object.body, {
      headers: {
        "content-type": mimeType,
        "cache-control": IMMUTABLE_CACHE_CONTROL,
        "content-disposition": "inline",
        "x-content-type-options": "nosniff",
        etag: object.httpEtag,
      },
    });
  });

  const routes = hubRouter(app, {
    errors: (c, error) => c.json({ code: "avatar_update_failed", message: (error as Error).message }, requestErrorStatus(error)),
  });

  routes.post(HUB_ROUTES.me_avatar, { auth: "human" }, async ({ c, user: authUser }) => {
    const bucket = c.env.ATTACHMENT_BUCKET;
    if (!bucket) return avatarError(c, "avatar_storage_unavailable", "Avatar storage is unavailable", 503);
    const mimeType = humanAvatarMimeType(c.req.header("content-type"));
    if (!mimeType) return avatarError(c, "avatar_type_unsupported", "Upload a PNG, JPEG, or WebP image", 415);
    const declared = Number(c.req.header("content-length") ?? "");
    if (Number.isFinite(declared) && declared > HUMAN_AVATAR_MAX_BYTES) {
      return avatarError(c, "avatar_too_large", "Image is too large", 413);
    }
    const boundedBytes = await readBoundedRequestBody(c.req.raw, HUMAN_AVATAR_MAX_BYTES);
    if (!boundedBytes) return avatarError(c, "avatar_too_large", "Image is too large", 413);
    const bytes = new Uint8Array(boundedBytes);
    if (bytes.byteLength === 0) return avatarError(c, "avatar_empty", "Image is empty", 400);
    if (!humanAvatarBytesMatchMimeType(bytes, mimeType)) {
      return avatarError(c, "avatar_bytes_mismatch", "Image does not match its declared type", 400);
    }

    const contentHash = await sha256Hex(bytes);
    const key = humanAvatarObjectKey(authUser.id, contentHash, mimeType);
    if (await accountIdentityRevoked(c.env, authUser.id)) return avatarError(c, "profile_not_found", "Profile not found", 404);
    const upload = (async () => {
      try {
        await bucket.put(key, bytes as unknown as ArrayBuffer, {
          httpMetadata: { contentType: mimeType, cacheControl: IMMUTABLE_CACHE_CONTROL },
        });
        if (await accountIdentityRevoked(c.env, authUser.id)) return avatarError(c, "profile_not_found", "Profile not found", 404);
        const objectPath = `${authUser.id}/${contentHash}.${key.split(".").pop()}`;
        return await commitAvatarPointer(c, authUser.id, `${hubOrigin(c.req.raw, c.env)}${HUB_ROUTES.human_avatar(objectPath)}`);
      } finally {
        if (await accountIdentityRevoked(c.env, authUser.id)) await bucket.delete(key);
      }
    })();
    waitUntilSafe(c, upload);
    return await upload;
  });

  routes.delete(HUB_ROUTES.me_avatar, { auth: "human" }, ({ c, user: authUser }) =>
    commitAvatarPointer(c, authUser.id, null));
}
