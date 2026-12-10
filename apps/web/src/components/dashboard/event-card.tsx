"use client";

import { ArrowUpRight, CircleAlert, CircleCheck, CircleDot } from "lucide-react";
import type { EventCard as EventCardData } from "@xmatrix/protocol";
import { useOnboardingLocale } from "@/lib/onboarding-locale";
import { Face } from "./face";

const ICON = { good: CircleCheck, bad: CircleAlert, plain: CircleDot };

/* An App event (an App Store review move, a payment, a deploy, an alert) as a
   unified slip of the paper: status mark, what happened and its figure on the
   first line, why or state transition under it, optional bounded excerpt, then
   the small facts with the App's mark and the way to its page at the App. It
   reads in the reader's own language; the message body under it stays what
   Agents and search read. */
export function EventCard({ card, providerId, spaceId, token, userId }: {
  card: EventCardData; providerId?: string; spaceId: string | null; token: string | null; userId: string;
}) {
  const locale = useOnboardingLocale(spaceId, token, userId);
  const Icon = ICON[card.tone];
  const appId = card.provider ?? providerId;
  const metaText = card.meta.map((item) => item[locale]).join(" · ");
  const hasFooter = Boolean(appId || metaText || card.link);
  return (
    <section className="app-paper-card app-event-card [--app-event-ink:var(--m-ink-settled,var(--muted-foreground))] rounded-[10px] px-[14px] pt-[10px] pb-[11px] bg-[color-mix(in_oklab,var(--foreground)_4.5%,transparent)] data-[event-card=good]:[--app-event-ink:oklch(0.55_0.14_152)] data-[event-card=good]:bg-[color-mix(in_oklab,var(--app-event-ink)_11%,transparent)] data-[event-card=bad]:[--app-event-ink:var(--m-ink-alert,var(--destructive))] data-[event-card=bad]:bg-[color-mix(in_oklab,var(--app-event-ink)_9%,transparent)] mt-1.5 w-full max-w-[34rem]" data-testid="event-card" data-event-card={card.tone}
      {...(appId ? { "data-event-provider": appId } : {})}
      role="group" aria-label={card.title[locale]}>
      <h3 className="flex items-start gap-2 text-[15px] font-bold leading-[1.35] tracking-tight">
        <Icon className="app-event-card-icon text-[var(--app-event-ink)] mt-[2px] size-[16px] shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{card.title[locale]}</span>
        {card.value ? <span className="shrink-0 font-extrabold tabular-nums">{card.value}</span> : null}
      </h3>
      {card.note ? <p className="mt-1 pl-[24px] text-[13.5px] leading-[1.5] text-foreground/85 [overflow-wrap:anywhere]">{card.note[locale]}</p> : null}
      {card.excerpt ? (
        <pre className="mt-1.5 ml-[24px] max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-[6px] bg-[color-mix(in_oklab,var(--foreground)_4%,transparent)] px-2.5 py-1.5 font-mono text-[12px] leading-[1.5] text-foreground/85">
          {card.excerpt}
        </pre>
      ) : null}
      {hasFooter ? (
        <p className="mt-1.5 flex items-center gap-3 pl-[24px] text-[12px] leading-[1.45] text-muted-foreground">
          <span className="flex min-w-0 flex-1 items-center gap-1.5">
            {appId ? (
              <span className="inline-flex shrink-0 [&_.identity-avatar-face]:!size-3.5 [&_.identity-avatar-face]:!rounded-[3px] [&_.identity-avatar-face>svg]:!size-2.5" aria-hidden="true">
                <Face of={{ kind: "app", id: appId, name: appId }} size="xs" shape="rounded" glass={false} className="size-3.5 rounded-[3px]" />
              </span>
            ) : null}
            {metaText ? <span className="min-w-0 truncate">{metaText}</span> : null}
          </span>
          {card.link ? <a href={card.link.url} target="_blank" rel="noreferrer noopener"
            className="app-event-card-link text-inherit no-underline inline-flex shrink-0 items-center gap-0.5 font-semibold hover:text-foreground">
            {card.link.label[locale]}<ArrowUpRight className="size-3.5" aria-hidden="true" />
          </a> : null}
        </p>
      ) : null}
    </section>
  );
}
