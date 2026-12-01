import { escapeHtml, sendEmail } from "./email-delivery";
import type { Env } from "./types";

/** What a page shared with an address says to that address (pages-and-conversations.md §5.5). */
export interface PageShareEmail {
  /** Who shared it, as their Space knows them. */
  sharedBy: string;
  spaceName: string;
  title: string;
  /** The page's reader address, on the Web the sharer was using. */
  url: string;
  /** The address it was shared with: the one to sign in with. */
  email: string;
}

/** The email telling an address a page was shared with it, and that it signs in with this very address. */
export function buildPageShareEmail(input: PageShareEmail) {
  const subject = `${input.sharedBy} shared “${input.title}” with you`;
  const text = [
    `${input.sharedBy} shared “${input.title}” (${input.spaceName}) with you on xMatrix.`,
    "The page stays current as its authors and their agents update it.",
    "",
    `Open it: ${input.url}`,
    "",
    `Sign in with ${input.email} to read it: the page is shared with this address only.`,
    "If you did not expect this email, you can ignore it.",
  ].join("\n");
  const safe = {
    sharedBy: escapeHtml(input.sharedBy), spaceName: escapeHtml(input.spaceName), title: escapeHtml(input.title),
    url: escapeHtml(input.url), email: escapeHtml(input.email),
  };
  const html = `<!doctype html>
<html>
  <body style="margin:0;background:#f5efe5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#1f1a14;">
    <div style="display:none;max-height:0;overflow:hidden;">${safe.sharedBy} shared “${safe.title}” with you.</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5efe5;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fffdf9;border-radius:14px;overflow:hidden;">
            <tr>
              <td style="padding:32px;">
                <div style="font-size:13px;font-weight:600;color:#7a6f62;margin:0 0 16px;">${safe.spaceName}</div>
                <h1 style="margin:0 0 12px;font-size:24px;line-height:1.3;color:#1f1a14;">${safe.title}</h1>
                <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#4a4137;">${safe.sharedBy} shared this page with you. It stays current as its authors and their agents update it.</p>
                <a href="${safe.url}" style="display:inline-block;background:#1f1a14;color:#ffffff;text-decoration:none;border-radius:999px;padding:12px 22px;font-size:15px;font-weight:600;">Open the page</a>
                <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#7a6f62;">Sign in with <strong>${safe.email}</strong> to read it: the page is shared with this address only.</p>
                <p style="margin:12px 0 0;font-size:13px;line-height:1.6;color:#7a6f62;">If the button does not open, copy this link into your browser:<br><a href="${safe.url}" style="color:#7a4f1d;word-break:break-all;">${safe.url}</a></p>
              </td>
            </tr>
          </table>
          <div style="max-width:560px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#7a6f62;text-align:left;">You received this because someone in ${safe.spaceName} on xMatrix shared a page with ${safe.email}. If you did not expect it, you can ignore it.</div>
        </td>
      </tr>
    </table>
  </body>
</html>`;
  return { subject, text, html };
}

/** Tells each address its page; one that fails is named, and the share stands either way. */
export async function sendPageShareEmails(env: Env, emails: readonly string[],
  page: Omit<PageShareEmail, "email">): Promise<{ sent: string[]; failed: Array<{ email: string; error: string }> }> {
  const sent: string[] = [];
  const failed: Array<{ email: string; error: string }> = [];
  for (const email of emails) {
    try {
      await sendEmail(env, email, buildPageShareEmail({ ...page, email }));
      sent.push(email);
    } catch (error) {
      failed.push({ email, error: error instanceof Error ? error.message : "Failed to send email" });
    }
  }
  return { sent, failed };
}
