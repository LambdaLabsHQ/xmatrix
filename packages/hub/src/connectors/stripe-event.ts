import { connectorEvent, eventMessage, oneLine, record, sourceToken, text } from "./event-format";
import { stripeEventWords } from "@xmatrix/protocol";
import type { ConnectorEvent } from "./provider";

export function stripeEvent(payload: Record<string, unknown>): ConnectorEvent {
  const type = text(payload.type), obj = record(record(payload.data).object), id = text(obj.id);
  const account = /^acct_[A-Za-z0-9]{1,64}$/u.test(text(payload.account)) ? text(payload.account) : undefined;
  const reason = text(record(obj.last_payment_error).message) || text(record(obj.cancellation_details).reason)
    || (type.startsWith("charge.dispute.") ? text(obj.reason) : "");
  const amount = type === "invoice.paid" ? obj.amount_paid : type === "invoice.payment_failed" ? obj.amount_due ?? obj.amount : obj.amount;
  const words = stripeEventWords({ type, id, ...(account ? { account } : {}), amount, currency: obj.currency,
    status: text(obj.status), reason, livemode: payload.livemode });
  const message = (lang: "en" | "zh") => ({
    provider: words.label[lang],
    title: words.amount ?? "",
    details: [
      [words.url ? `[${id}](${words.url})` : oneLine(id), account, words.status && oneLine(words.status[lang])].filter(Boolean).join(" · "),
      words.reason ? `${lang === "zh" ? "原因：" : "Reason: "}${oneLine(words.reason[lang])}` : undefined,
    ],
  });
  return {
    ...connectorEvent({
      eventId: `stripe:${text(payload.id)}`,
      ...(id ? { factKey: `object:${id}` } : {}),
      sourceRef: `stripe:${sourceToken(type.split(".")[0]) || "*"}`,
      feature: "events",
      summary: `${words.label.en}${words.amount ? ` ${words.amount}` : ""} ${id}${account ? ` (${account})` : ""}`,
      ...message("en"),
    }),
    localizedBody: { zh: eventMessage(message("zh")) },
    card: words.card,
  };
}
