"use client";

import { AnimatedIcon } from "@/components/ui/animated-icon";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bug, Loader2, Send, X } from "lucide-react";
import { detailsErrorCodeText, toDetailsErrorCode, type ClientDefectAction, type SupportHandoffPart } from "@xmatrix/protocol";

import { HandleInSidePanelButton } from "./ask-card";
import { Textarea } from "@/components/ui/textarea";
import {
  openSupportHandoff, readCountLabel, readSupportHandoff, readSupportHandoffPart, replyToSupportHandoff,
  revokeSupportHandoff, type SupportHandoffPartRead, supportHandoffCardOf, supportHandoffQueryKey,
} from "@/lib/support-handoff";
import { userErrorMessage } from "@/lib/user-facing-error";

type SupportHandoffCardData = NonNullable<ReturnType<typeof supportHandoffCardOf>>;

/** Borderless solid-tinted paper actions with rounded corners (no outline, shadow, or glass). */
const PAPER_ACTION_BASE =
  "inline-flex h-7 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border-0 px-2.5 text-xs font-bold whitespace-nowrap [box-shadow:none] transition-colors disabled:pointer-events-none disabled:opacity-50";
const PAPER_SECONDARY_ACTION = `${PAPER_ACTION_BASE} bg-foreground/[0.07] text-foreground hover:bg-foreground/[0.12]`;
const PAPER_PRIMARY_ACTION = `${PAPER_ACTION_BASE} bg-foreground text-background hover:bg-foreground/85`;

const PART_LABEL: Record<SupportHandoffPart, string> = {
  messages: "Read the document", diagnostics: "Diagnostics", logs: "Daemon logs",
};

const STATUS_LABEL = { approved: "Shared with xMatrix", revoked: "Withdrawn", expired: "Expired" } as const;

/**
 * The cards a support handoff posts (docs/cross-space-read-grants.md#support-handoffs):
 * in the person's conversation, a receipt they (or their Space's admins) can
 * withdraw; in the support conversation, the parts support may read and the
 * box that answers the person. The Hub decides who sees what; a card a viewer
 * may not act on shows only its text.
 */
export function SupportHandoffCard({ card, body, token, userId, onHandleInSidePanel }: {
  card: SupportHandoffCardData;
  body: React.ReactNode;
  token: string | null | undefined;
  userId: string;
  onHandleInSidePanel?: () => void;
}) {
  const queryClient = useQueryClient();
  // Each access note refreshes this query (useSupportAccessNoteRefresh), so the count follows the note.
  const queryKey = supportHandoffQueryKey(userId, card.spaceId, card.grantId);
  const handoffQuery = useQuery({
    queryKey, enabled: Boolean(token), retry: false,
    queryFn: async ({ signal }) => {
      try { return (await readSupportHandoff(token!, card.spaceId, card.grantId, signal)).handoff; }
      catch { return null; }
    },
  });
  const handoff = handoffQuery.data;
  const [read, setRead] = useState<{ part: SupportHandoffPart; result: SupportHandoffPartRead } | null>(null);
  const [reply, setReply] = useState("");
  const [replied, setReplied] = useState(false);

  // The card runs one action at a time: whether it is on its way and how it failed are read from it, the
  // failure named for the action that was asked.
  const action = useMutation({ mutationFn: (asked: { work: () => Promise<void>; failure: ClientDefectAction }) => asked.work() });
  const busy = action.isPending;
  const error = action.error && action.variables ? userErrorMessage(action.error, action.variables.failure) : null;
  const act = (work: () => Promise<void>, failure: ClientDefectAction) => action.mutate({ work, failure });

  const { beforePosition, beforeBlockId } = read?.result.document ?? {};
  const live = handoff?.status === "approved";
  const support = handoff?.viewerRole === "support";
  const canWithdraw = live && (handoff.viewerRole === "owner" || handoff.viewerRole === "admin");
  return (
    <section
      className="app-paper-card app-ask-card mt-1.5 w-full max-w-2xl space-y-2"
      data-ask-card="settled"
      data-testid="support-handoff-card"
    >
      {body}
      {handoff && (
        <p className="flex items-start gap-1.5 text-xs font-semibold text-muted-foreground">
          <Bug className="mt-[1px] size-3.5 shrink-0" />
          <span>
            {STATUS_LABEL[handoff.status]}
            {live && <> · until {new Date(handoff.expiresAt).toLocaleDateString()} · {readCountLabel(handoff.readCount)}</>}
          </span>
        </p>
      )}
      {onHandleInSidePanel ? (
        (canWithdraw || (support && live)) ? (
          <div className="mt-2">
            <HandleInSidePanelButton onClick={onHandleInSidePanel} />
          </div>
        ) : null
      ) : (
        <>
          {canWithdraw && (
            <button type="button" data-paper-action="" disabled={busy} className={PAPER_SECONDARY_ACTION}
              onClick={() => void act(async () => {
                const next = (await revokeSupportHandoff(token!, card.spaceId, card.grantId)).handoff;
                queryClient.setQueryData(queryKey, { ...handoff, ...next });
              }, "Couldn't withdraw support access")}>
              {busy ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <X className="size-3.5" />}
              Withdraw now
            </button>
          )}
          {support && live && card.parts.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {card.parts.map((part) => (
                <button key={part} type="button" data-paper-action="" disabled={busy} className={PAPER_SECONDARY_ACTION}
                  onClick={() => void act(async () => {
                    setRead({ part, result: await readSupportHandoffPart(token!, card.spaceId, card.grantId, part) });
                  }, "Couldn't read this support handoff")}>
                  {PART_LABEL[part]}
                </button>
              ))}
            </div>
          )}
          {support && live && read && <SupportHandoffPartView read={read} />}
          {support && live && read?.part === "messages" && beforePosition && beforeBlockId && (
            <button type="button" data-paper-action="" disabled={busy} className={PAPER_SECONDARY_ACTION}
              onClick={() => void act(async () => {
                const result = await readSupportHandoffPart(token!, card.spaceId, card.grantId, "messages",
                  { beforePosition, beforeBlockId });
                setRead({ part: "messages", result });
              }, "Couldn't read this support handoff")}>
              Read earlier blocks
            </button>
          )}
          {support && live && (
            <form className="space-y-2" onSubmit={(event) => {
              event.preventDefault();
              if (!reply.trim()) return;
              void act(async () => {
                await replyToSupportHandoff(token!, card.spaceId, card.grantId, reply.trim());
                setReply("");
                setReplied(true);
              }, "Couldn't send the answer to the person");
            }}>
              <Textarea value={reply} maxLength={4000} disabled={busy} placeholder="Answer them as xMatrix support"
                className="rounded-[10px] border-0 bg-[var(--app-panel-paper,oklch(0.976_0.005_85))] [box-shadow:none]"
                onChange={(event) => { setReply(event.target.value); setReplied(false); }} />
              <button type="submit" data-paper-action="" disabled={busy || !reply.trim()} className={PAPER_PRIMARY_ACTION}>
                <Send className="size-3.5" />
                {replied ? "Added to their document" : "Add to their document"}
              </button>
            </form>
          )}
        </>
      )}
      {error && <p role="alert" className="text-xs font-semibold text-destructive">{error}</p>}
    </section>
  );
}

function SupportHandoffPartView({ read }: { read: { part: SupportHandoffPart; result: SupportHandoffPartRead } }) {
  const { part, result } = read;
  if (part === "logs") {
    return <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded bg-muted/60 p-2 font-mono text-xs">
      {result.logExcerpt || "No log lines."}</pre>;
  }
  if (part === "diagnostics") {
    const events = result.diagnostics ?? [];
    return (
      <ul className="max-h-64 space-y-1 overflow-auto font-mono text-xs">
        {events.length === 0 && <li>No executions recorded.</li>}
        {events.map((event, index) => (
          <li key={index}>
            {new Date(event.createdAt).toISOString().slice(0, 16).replace("T", " ")}{" "}
            {event.kind === "launch"
              ? `start ${event.state}${event.errorCode ? ` · ${detailsErrorCodeText(toDetailsErrorCode(event.errorCode))}` : ""}${event.errorStage ? ` at ${event.errorStage}` : ""} · attempt ${event.attempt}`
              : `run ${event.status}`}
          </li>
        ))}
      </ul>
    );
  }
  const doc = result.document;
  if (!doc) return <p role="alert">Document unavailable.</p>;
  return (
    <ol key={doc.beforeBlockId ?? "start"} className="max-h-80 space-y-2 overflow-auto rounded bg-muted/40 p-2 text-xs">
      {doc.blocks.length === 0 && <li>No visible blocks in this section.</li>}
      {doc.blocks.map((block) => (
        <li key={block.blockId}>
          <span className="font-semibold">{block.author}</span>
          {block.sentAt && <span className="text-muted-foreground"> · {new Date(block.sentAt).toLocaleString()}</span>}
          <p className="whitespace-pre-wrap break-words">{block.body}</p>
        </li>
      ))}
    </ol>
  );
}

/** On xMatrix's own failure notices: report this conversation for diagnosis from where it went wrong. */
export function SupportHandoffOffer({ channelId, channelName, subtle = false, onHandleInSidePanel }: {
  channelId: string;
  channelName?: string;
  /** Quiet footer link for upstream failures (rate limits, quota, network) instead of a main card button. */
  subtle?: boolean;
  onHandleInSidePanel?: () => void;
}) {
  if (onHandleInSidePanel) {
    return <HandleInSidePanelButton onClick={onHandleInSidePanel} />;
  }
  return (
    <button
      type="button"
      data-paper-action=""
      className={
        subtle
          ? "cursor-pointer border-0 bg-transparent p-0 text-xs font-medium text-muted-foreground underline-offset-2 [box-shadow:none] transition-colors hover:text-foreground hover:underline"
          : PAPER_SECONDARY_ACTION
      }
      onClick={() => openSupportHandoff({ channelId, ...(channelName ? { channelName } : {}) })}
    >
      Report to xMatrix
    </button>
  );
}
