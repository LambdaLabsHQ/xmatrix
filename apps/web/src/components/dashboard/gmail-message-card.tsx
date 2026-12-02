"use client";

import { useState, type MouseEvent } from "react";
import { ArrowUpRight, Paperclip, ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import { gmailWebUrl, type GmailMessage } from "@/lib/gmail-message";
import { statusInkClass } from "@/components/ui/status-tone";

const BODY_FOLD = 600;
const LINK_FOLD = 4;

function receivedAt(date: string): { label: string; title: string } {
  const time = Date.parse(date);
  if (!Number.isFinite(time)) return { label: date, title: date };
  const when = new Date(time);
  const sameYear = when.getFullYear() === new Date().getFullYear();
  return {
    label: when.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
      ...(sameYear ? {} : { year: "numeric" }) }),
    title: when.toLocaleString(undefined, { dateStyle: "full", timeStyle: "long" }),
  };
}

function SenderBadge({ message }: { message: GmailMessage }) {
  if (message.sender === "unknown") return null;
  const [Icon, tone, label] = message.sender === "verified" ? [ShieldCheck, "secondary", "Verified sender"] as const
    : message.sender === "failed" ? [ShieldAlert, "alert", `Failed ${message.failedChecks.join(" · ")} — may be forged`] as const
      : [ShieldQuestion, "attention", "Sender not verified"] as const;
  return <span className={statusInkClass(tone, "app-gmail-card-sender inline-flex items-center gap-[5px] self-start text-[12px] font-[550]")} title={`Gmail checks: ${message.senderChecks}`}>
    <Icon aria-hidden="true" className="size-[13px] flex-none" />{label}
  </span>;
}

/**
 * One Gmail message drawn as an email: who sent it and when, the subject, whether Gmail believed the sender,
 * the text and its links. Clicking the card itself opens the message in Gmail; its own links and toggles, and
 * a click that ends a text selection, keep their meaning. Plain text only — mail is untrusted, so nothing in it loads media or renders Markdown,
 * and a link opens only when the reader clicks it, without a referrer.
 */
export function GmailMessageCard({ message }: { message: GmailMessage }) {
  const [bodyOpen, setBodyOpen] = useState(false);
  const [linksOpen, setLinksOpen] = useState(false);
  const sender = message.fromName || message.fromAddress;
  const initial = (sender.match(/[\p{L}\p{N}]/u)?.[0] ?? "@").toUpperCase();
  const when = receivedAt(message.date);
  const longBody = message.body.length > BODY_FOLD;
  const links = linksOpen ? message.links : message.links.slice(0, LINK_FOLD);
  const gmailUrl = gmailWebUrl(message);
  const openInGmail = (event: MouseEvent<HTMLElement>) => {
    if ((event.target as Element).closest("a, button") || !document.getSelection()?.isCollapsed) return;
    window.open(gmailUrl, "_blank", "noopener,noreferrer");
  };
  return <article
    className="app-gmail-card app-gmail-card-opens mt-1.5 flex cursor-pointer flex-col gap-2 rounded-[12px] border border-[color-mix(in_oklab,var(--foreground)_9%,transparent)] bg-background px-4 pt-3.5 pb-3 shadow-[0_1px_2px_color-mix(in_oklab,var(--foreground)_6%,transparent),0_6px_18px_-10px_color-mix(in_oklab,var(--foreground)_18%,transparent)] transition-[background-color,border-color] duration-120 ease-in-out hover:border-[color-mix(in_oklab,var(--foreground)_16%,transparent)] hover:bg-[color-mix(in_oklab,var(--foreground)_3%,var(--background))]"
    data-testid="gmail-message-card" title="Open in Gmail"
    onClick={openInGmail}>
    <header className="app-gmail-card-head flex min-w-0 items-center gap-[11px]">
      <span className="app-gmail-card-avatar grid size-9 flex-none place-items-center rounded-full bg-foreground text-[15px] font-[650] text-background shadow-[0_0_0_2px_var(--background),0_0_0_3px_color-mix(in_oklab,var(--foreground)_14%,transparent)]" aria-hidden="true">{initial}</span>
      <div className="app-gmail-card-who min-w-0 flex-1">
        <p className="app-gmail-card-from flex items-baseline gap-2.5 text-[14px] leading-[1.35]">
          <span className="app-gmail-card-name min-w-0 truncate font-[650]">{sender}</span>
          {when.label && <time className="app-gmail-card-date ml-auto flex-none text-[12px] text-muted-foreground tabular-nums" title={when.title}>{when.label}</time>}
        </p>
        <p className="app-gmail-card-meta flex flex-wrap gap-x-2 text-[12px] leading-[1.4] text-muted-foreground [overflow-wrap:anywhere] [&>span+span]:before:mr-2 [&>span+span]:before:content-['·']">
          {message.fromName && <span>{message.fromAddress}</span>}
          {(message.mailbox || message.to) && <span>to {message.mailbox || message.to}</span>}
        </p>
      </div>
    </header>
    <h4 className="app-gmail-card-subject mt-1 text-[16px] font-[650] leading-[1.3] tracking-[-0.01em] [overflow-wrap:anywhere]">
      <a href={gmailUrl} target="_blank" rel="noopener noreferrer" className="sr-only">Open in Gmail: </a>
      {message.subject || "(no subject)"}
    </h4>
    <SenderBadge message={message} />
    {message.body ? <div className={`app-gmail-card-body mt-0.5 text-[14px] leading-[1.55] whitespace-pre-wrap [overflow-wrap:anywhere]${longBody && !bodyOpen ? " app-gmail-card-body-folded max-h-[9.5rem] overflow-hidden [mask-image:linear-gradient(to_bottom,#000_60%,transparent)]" : ""}`}>
      {message.body}{message.bodyTruncated && bodyOpen && <span className="app-gmail-card-note flex items-center gap-[5px] text-[12px] text-muted-foreground"> … truncated</span>}
    </div> : <p className="app-gmail-card-note flex items-center gap-[5px] text-[12px] text-muted-foreground">No text in this message</p>}
    {longBody && <button type="button" className="app-gmail-card-toggle self-start text-[12.5px] font-semibold text-muted-foreground hover:text-foreground" onClick={() => setBodyOpen(open => !open)}>
      {bodyOpen ? "Show less" : "Show full message"}
    </button>}
    {message.incomplete && <p className="app-gmail-card-note flex items-center gap-[5px] text-[12px] text-muted-foreground"><Paperclip aria-hidden="true" className="size-3" />Some parts of this message are not shown</p>}
    {message.links.length > 0 && <footer className="app-gmail-card-links mt-1 flex flex-wrap items-center gap-1.5 border-t border-[color-mix(in_oklab,var(--foreground)_7%,transparent)] pt-2.5">
      {links.map(link => <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer nofollow"
        referrerPolicy="no-referrer" className="app-gmail-card-link inline-flex max-w-full items-center gap-1.5 rounded-full bg-[color-mix(in_oklab,var(--foreground)_5%,transparent)] py-[3px] pr-2 pl-2.5 text-[12.5px] leading-[1.4] transition-colors duration-150 hover:bg-[color-mix(in_oklab,var(--foreground)_9%,transparent)]" title={link.url}>
        <span className="app-gmail-card-link-label min-w-0 max-w-64 truncate font-[550]">{link.label || new URL(link.url).pathname.replace(/^\/$/u, "") || link.host}</span>
        <span className="app-gmail-card-link-host flex-none text-muted-foreground">{link.host}</span>
        <ArrowUpRight aria-hidden="true" className="size-3 flex-none text-muted-foreground" />
      </a>)}
      {message.links.length > LINK_FOLD && <button type="button" className="app-gmail-card-toggle self-start text-[12.5px] font-semibold text-muted-foreground hover:text-foreground"
        onClick={() => setLinksOpen(open => !open)}>
        {linksOpen ? "Fewer links" : `${message.links.length - LINK_FOLD} more links`}
      </button>}
    </footer>}
  </article>;
}
