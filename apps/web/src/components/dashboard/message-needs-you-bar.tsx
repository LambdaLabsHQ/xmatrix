"use client";

import type { ChannelSnapshot } from "@xmatrix/protocol";
import { Check } from "lucide-react";

const PAPER_DONE_BUTTON_CLASS =
  "inline-flex h-7 cursor-pointer items-center gap-1 rounded-[6px] border-0 bg-[color-mix(in_oklch,var(--foreground)_5.5%,transparent)] px-2.5 text-xs leading-none font-medium whitespace-nowrap text-[var(--app-panel-ink,var(--foreground))] [box-shadow:none] [backdrop-filter:none] transition-colors hover:bg-[color-mix(in_oklch,var(--foreground)_10%,transparent)] active:bg-[color-mix(in_oklch,var(--foreground)_14%,transparent)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring md:h-6 md:px-2";

/** The message id currently waiting on the reader in `channel`, if any. */
export function channelWaitingMessageId(channel: ChannelSnapshot | null | undefined): string | null {
  return channel && (channel.attention?.unreadAttentionCount ?? 0) > 0
    ? (channel.attention?.lastMessageId ?? null)
    : null;
}

/**
 * Inline Needs-you bar for non-card waiting messages (such as `norn-end:`
 * system notices and Agent `--wait` messages) so the reader can mark them Done
 * directly where their attention lands inside the conversation.
 *
 * Rendered directly on the warm paper document ground, so the Done control uses
 * xMatrix's flat borderless paper wash — never the raised liquid-glass pill.
 */
export function MessageNeedsYouBar({ onDone }: { onDone: () => void }) {
  return (
    <div
      data-testid="message-needs-you-bar"
      className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
    >
      <span className="inline-flex items-center gap-1.5 font-medium text-[var(--m-ink-attention,var(--accent))]">
        <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
        Needs you
      </span>
      <button
        type="button"
        onClick={onDone}
        aria-label="Mark done"
        className={PAPER_DONE_BUTTON_CLASS}
      >
        <Check className="size-3 shrink-0" strokeWidth={2.2} aria-hidden="true" />
        <span>Done</span>
      </button>
    </div>
  );
}
