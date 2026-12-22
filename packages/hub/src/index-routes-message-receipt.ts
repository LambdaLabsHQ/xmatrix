import type { Hono } from "hono";
import type { Env } from "./types";
import { postgresMessageErrorResponse, postgresMessageReceipt } from "./postgres-message-authority";
import { messageReceiptSelection } from "./message-receipt-selection";
import { PRIVATE_NO_STORE, withHubRoute } from "./route-helpers";

export function registerMessageReceiptRoutes(app: Hono<{ Bindings: Env }>): void {
  const receipt = (document: boolean) => withHubRoute<
    "/api/channels/:channelId/messages/receipt" | "/api/channels/:channelId/document/append/receipt",
    "any"
  >({ auth: "any", headers: PRIVATE_NO_STORE }, async ({ c, user }) => {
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
      return document ? { ...report, opId: selection.input.messageId } : report;
    } catch (error) { return postgresMessageErrorResponse(error); }
  });
  app.post("/api/channels/:channelId/messages/receipt", receipt(false));
  app.post("/api/channels/:channelId/document/append/receipt", receipt(true));
}
