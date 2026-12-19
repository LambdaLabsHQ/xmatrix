import { lowercaseHex, sha256Hex } from "@xmatrix/protocol";
import { BillingControlError } from "@xmatrix/db";
import { escapeHtml } from "./email-delivery";

/** Only the digest crosses the database boundary. Formatting is for copying from mail. */
export function newGrantCode(): string {
  const hex = lowercaseHex(crypto.getRandomValues(new Uint8Array(12)));
  return hex.toUpperCase().match(/.{4}/gu)!.join("-");
}

export async function grantCodeDigest(input: unknown): Promise<string> {
  const code = typeof input === "string" ? input.replace(/[\s-]/gu, "").toLowerCase() : "";
  if (!/^[a-f0-9]{24}$/u.test(code)) throw new BillingControlError(
    "billing_code_invalid", 400, "Enter the full Pro code you received.");
  return sha256Hex(code);
}

export function grantCodeEmail(code: string, origin: string) {
  const url = `${origin}/billing`;
  const zh = "你收到了一份 xMatrix Pro 赠礼。用收到邮件的账号登录网页版，选择你拥有的免费 Space，在设置的 Billing 中点 Redeem a Pro code 并输入上面的兑换码。兑换后立即享受 30 天 Pro，最多 10 席，到期不扣费。";
  const en = "You received a gift of xMatrix Pro. Sign in on the web with this account, choose a Free Space you own and open Settings → Billing → Redeem a Pro code. Your 30 days of Pro start when you redeem the code. Covers up to 10 seats, with no charge or renewal.";
  return {
    subject: "你的 xMatrix Pro 兑换码 / Your xMatrix Pro code",
    text: [code, zh, en, url].join("\n\n"),
    html: `<p><strong>${escapeHtml(code)}</strong></p><p>${zh}</p><p>${en}</p><p><a href="${escapeHtml(url)}">打开计费设置 / Open Billing</a></p>`,
  };
}
