"use client";

import type { ChannelSnapshot } from "@xmatrix/protocol";
import { Check } from "lucide-react";
import { actionClass } from "@/components/ui/action-tone";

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
        className={actionClass({ variant: "secondary", size: "sm" })}
      >
        <Check className="size-3.5 shrink-0" aria-hidden="true" />
        <span>Done</span>
      </button>
    </div>
  );
}
