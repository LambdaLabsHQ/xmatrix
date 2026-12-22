import { plainRecord } from "@xmatrix/protocol";
import { readBoundedRequestBody } from "../request-body";
import type { Env } from "../types";
import { connectorDiscordLifecycleRepository } from "./credentials";
import { discordCompanyApp, discordScopes, DISCORD_ID } from "./discord-oauth";

const dependencies = { app: discordCompanyApp, lifecycle: connectorDiscordLifecycleRepository };
const refuse = (status: number, error: string) => Response.json({ error }, { status });
const acknowledge = () => new Response(null, { status: 204, headers: { "content-type": "application/json" } });
const bytesFromHex = (hex: string) => Uint8Array.from(hex.match(/../gu)!, pair => parseInt(pair, 16));

export async function handleDiscordLifecycleDelivery(env: Env, request: Request, services = dependencies, now = Date.now()): Promise<Response> {
  const app = services.app(env), publicKey = (env as unknown as Record<string, unknown>).CONNECTOR_DISCORD_PUBLIC_KEY;
  if (!app || typeof publicKey !== "string" || !/^[a-fA-F0-9]{64}$/u.test(publicKey)) {
    return refuse(404, "Discord lifecycle endpoint is not configured");
  }
  const timestamp = request.headers.get("x-signature-timestamp") ?? "", signature = request.headers.get("x-signature-ed25519") ?? "";
  if (!/^[1-9][0-9]{9,10}$/u.test(timestamp) || Math.abs(now / 1000 - Number(timestamp)) > 300 || !/^[a-fA-F0-9]{128}$/u.test(signature)) {
    return refuse(401, "Invalid Discord signature");
  }
  const body = await readBoundedRequestBody(request, 256 * 1024);
  if (!body) return refuse(413, "Discord lifecycle delivery is too large");
  const prefix = new TextEncoder().encode(timestamp), signed = new Uint8Array(prefix.length + body.byteLength);
  signed.set(prefix);
  signed.set(new Uint8Array(body), prefix.length);
  const verified = await crypto.subtle.importKey("raw", bytesFromHex(publicKey), { name: "Ed25519" }, false, ["verify"])
    .then(key => crypto.subtle.verify({ name: "Ed25519" }, key, bytesFromHex(signature), signed))
    .catch(() => false);
  if (!verified) return refuse(401, "Invalid Discord signature");
  let payload: Record<string, unknown> | undefined;
  try { payload = plainRecord(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body))); }
  catch { return refuse(400, "Invalid Discord lifecycle payload"); }
  if (!payload || payload.version !== 1 || payload.application_id !== app.clientId || typeof payload.type !== "number" || ![0, 1].includes(payload.type)) {
    return refuse(400, "Invalid Discord application envelope");
  }
  if (payload.type === 0) return acknowledge();
  const event = plainRecord(payload.event);
  if (!event || typeof event.type !== "string") return refuse(400, "Missing Discord lifecycle event");
  if (!["APPLICATION_AUTHORIZED", "APPLICATION_DEAUTHORIZED"].includes(event.type)) return acknowledge();
  const data = plainRecord(event.data), user = plainRecord(data?.user);
  const ts = typeof event.timestamp === "string" ? event.timestamp : "";
  const calendar = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})?$/u.test(ts) ? new Date(`${ts.slice(0, 19)}Z`) : undefined;
  if (!calendar || !Number.isFinite(calendar.getTime()) || calendar.toISOString().slice(0, 19) !== ts.slice(0, 19)) {
    return refuse(400, "Invalid Discord event timestamp");
  }
  const eventAt = Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/u.test(ts) ? ts : `${ts}Z`);
  if (!Number.isFinite(eventAt) || eventAt > now + 30_000 || eventAt < now - 15 * 60_000 || typeof user?.id !== "string"
    || !DISCORD_ID.test(user.id) || user.bot === true) {
    return refuse(400, "Invalid Discord lifecycle identity or time");
  }
  let guildId: string | undefined;
  if (event.type === "APPLICATION_AUTHORIZED") {
    if (data?.integration_type === 1) return acknowledge();
    guildId = plainRecord(data?.guild)?.id as string | undefined;
    if ((data?.integration_type !== undefined && data.integration_type !== 0) || typeof guildId !== "string" || !DISCORD_ID.test(guildId) || !discordScopes(data?.scopes)) {
      return refuse(400, "Invalid Discord guild authorization");
    }
  }
  await services.lifecycle(env).receive({
    requestId: crypto.randomUUID(), appClientId: app.clientId, userId: user.id,
    type: event.type as "APPLICATION_AUTHORIZED" | "APPLICATION_DEAUTHORIZED",
    eventAt: new Date(eventAt).toISOString(), ...(guildId ? { guildId } : {}),
  });
  return acknowledge();
}
