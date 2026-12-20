import type { Context, Hono } from "hono";
import type { Env } from "./types";
import { requireAuth, requestErrorResponse } from "./index-shared";
import { postgresMessageErrorResponse, postgresMessageReceipt } from "./postgres-message-authority";
import { messageReceiptSelection } from "./message-receipt-selection";

export function registerMessageReceiptRoutes(app: Hono<{ Bindings: Env }>): void {
  const receipt = async (
    c: Context<{ Bindings: Env }, "/api/channels/:channelId/messages/receipt" | "/api/channels/:channelId/document/append/receipt">,
    document: boolean,
  ) => {
    let user: Awaited<ReturnType<typeof requireAuth>>;
    try { user = await requireAuth(c.req.raw, c.env); }
    catch (error) { return requestErrorResponse(c, error); }
    const body = await c.req.json().catch(() => null);
    if (document && (!body || typeof body !== "object" || !Object.hasOwn(body, "opId") || Object.hasOwn(body, "messageId"))) {
      return c.json({ error: "Expected a document append opId" }, 400);
    }
    if (document) {
      body.messageId = body.opId;
      delete body.opId;
    }
    const selection = messageReceiptSelection(c.req.param("channelId"), body, user);
    if (!selection.ok) return c.json({ error: selection.error }, selection.status);
    try {
      const report = await postgresMessageReceipt(c.env, selection.input);
      return c.json(document ? { ...report, opId: selection.input.messageId } : report, 200, { "cache-control": "private, no-store" });
    } catch (error) { return postgresMessageErrorResponse(error); }
  };
  app.post("/api/channels/:channelId/messages/receipt", c => receipt(c, false));
  app.post("/api/channels/:channelId/document/append/receipt", c => receipt(c, true));
}
