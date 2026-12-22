import { HUB_ROUTES } from "@xmatrix/protocol";
import type { Hono } from "hono";
import { pushConfig, pushDevices } from "./push/notify";
import { hubRouter, PRIVATE_NO_STORE, readBoundedJsonObject } from "./route-helpers";
import type { Env } from "./types";

export function registerIndexRoutesPush(app: Hono<{ Bindings: Env }>): void {
  const r = hubRouter(app, { headers: PRIVATE_NO_STORE });

  r.get(HUB_ROUTES.push_config, { auth: "human" }, ({ c }) => {
    const { vapid } = pushConfig(c.env.PUSH_CONFIG);
    return vapid ? { vapidPublicKey: vapid.publicKey } : {};
  });

  r.post(HUB_ROUTES.push_devices, { auth: "human" }, async ({ c, user }) => {
    const parsed = await readBoundedJsonObject(c.req.raw, 8192);
    const input = parsed.ok ? parsed.body : {};
    return pushDevices(c.env).register({
      requestId: crypto.randomUUID(), userId: user.id,
      platform: input.platform, token: input.token, keys: input.keys, app: input.app,
    });
  });

  r.delete(HUB_ROUTES.push_device(":deviceId").replace("%3AdeviceId", ":deviceId"), { auth: "human" }, async ({ c, user }) => {
    await pushDevices(c.env).unregister({
      requestId: crypto.randomUUID(), userId: user.id, deviceId: c.req.param("deviceId") ?? "",
    });
    return { ok: true };
  });
}
