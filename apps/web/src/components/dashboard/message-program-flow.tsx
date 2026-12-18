"use client";

import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ConnectorInvocation, PageProgramStatus } from "@xmatrix/protocol";

import { useAnimationActivity } from "@/components/ui/decoration-animation";
import { parseConnectorReplCell } from "@/lib/evaluated-value";
import { pageApi } from "@/lib/pages/page-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { ConnectorEvaluationCell } from "./connector-evaluation-cell";
import { ProgramEvaluationPanel } from "./program-evaluation-panel";
import type { TimelineItem } from "./workspace-shell-message-model";
import { refetchUnlessHumanPush } from "./workspace-resource-push";

export interface MessageProgramExecutionContext {
  readonly program: PageProgramStatus;
  readonly channelId?: string;
  readonly token: string;
  readonly userId: string;
  readonly ownedNornCards: readonly TimelineItem[];
  readonly render: (text: string) => ReactNode;
  readonly onProgramMutated: () => void;
}

interface MessageProgramContextValue {
  programs: PageProgramStatus[];
  hasRunBlocks: boolean;
  startRefusal?: string;
  channelId?: string;
  token: string;
  userId: string;
  ownedNornCards: readonly TimelineItem[];
  render: (text: string) => ReactNode;
  onProgramMutated: () => void;
}

function NornStartRefusalPanel({ text }: { text: string }) {
  const cleaned = text
    .replace(/^The program was not started:\s*/u, "")
    .replace(/^```text\r?\n([\s\S]*?)\r?\n```$/u, "$1")
    .trim();
  return (
    <div
      data-testid="norn-start-refusal-panel"
      className="mt-1.5 rounded-md border border-destructive/25 bg-destructive/[0.04] px-3 py-2 text-[12px] leading-[1.5]"
    >
      <div className="mb-1 flex items-center gap-1.5 font-mono text-[11px] font-medium text-destructive">
        <span aria-hidden="true">⇒</span>
        <span>Not started</span>
      </div>
      <pre className="whitespace-pre-wrap break-words font-mono text-[11.5px] text-foreground/90">{cleaned || text}</pre>
    </div>
  );
}

/**
 * The live evaluation state of each Norn program a message carries, fused directly
 * below its code block as an Interpreter Cell (`In → Effects → Next / ⇒ Out`).
 * A block that is only shown, in a message that is no program (or alongside
 * `norn run` blocks), has none.
 */
const MessageProgramContext = createContext<MessageProgramContextValue | null>(null);

function resolveMessageProgramStatus(
  ctx: MessageProgramContextValue | null,
  language: string,
  runBlockIndex: number | null,
): PageProgramStatus | null {
  if (language !== "norn" || !ctx || !ctx.programs.length) return null;
  const found = ctx.hasRunBlocks
    ? (runBlockIndex === null ? undefined : ctx.programs.find((program) => (program.blockIndex ?? 0) === runBlockIndex))
    : ctx.programs[0];
  return found ?? null;
}

export function useMessageProgramExecution(language: string, runBlockIndex: number | null): MessageProgramExecutionContext | null {
  const ctx = useContext(MessageProgramContext);
  const program = resolveMessageProgramStatus(ctx, language, runBlockIndex);
  if (!ctx || !program) return null;
  return {
    program,
    channelId: ctx.channelId,
    token: ctx.token,
    userId: ctx.userId,
    ownedNornCards: ctx.ownedNornCards,
    render: ctx.render,
    onProgramMutated: ctx.onProgramMutated,
  };
}

export function useMessageProgramFlow(language: string, runBlockIndex: number | null): ReactNode {
  const ctx = useContext(MessageProgramContext);
  const found = resolveMessageProgramStatus(ctx, language, runBlockIndex);
  if (language !== "norn" || !ctx) return null;
  if (found) {
    return (
      <ProgramEvaluationPanel
        program={found}
        render={ctx.render}
        channelId={ctx.channelId}
        token={ctx.token}
        userId={ctx.userId}
        ownedNornCards={ctx.ownedNornCards}
        onProgramMutated={ctx.onProgramMutated}
      />
    );
  }
  if (ctx.startRefusal && (ctx.hasRunBlocks ? runBlockIndex !== null : runBlockIndex === null)) {
    return <NornStartRefusalPanel text={ctx.startRefusal} />;
  }
  return null;
}

/** Whether a message's text has a Norn block of its own: only such a message can be a program. */
export const carriesNornBlock = (body: string): boolean => /^(?:`{3,}|~{3,})[ \t]*norn(?:[ \t][^\n]*)?$/mu.test(body);

/** Shared live query for a Flow message's `norn run` programs across both read mode and `LiveBlockEditor` edit mode. */
export function useChannelMessagePrograms({
  spaceId,
  programId,
  token,
  userId,
  enabled = true,
}: {
  spaceId: string | null | undefined;
  programId: string | null | undefined;
  token: string | null | undefined;
  userId: string;
  enabled?: boolean;
}): PageProgramStatus[] {
  const paneActive = useAnimationActivity();
  const canQuery = Boolean(enabled && spaceId && programId && token);
  const query = useQuery<PageProgramStatus[]>({
    queryKey: xmatrixQueryKeys.domain({ userId }, "norn-program", [spaceId ?? "", programId ?? ""]),
    enabled: canQuery,
    retry: false,
    staleTime: 15_000,
    // A program that runs or drains is read again, as an open request's chip is, so its flow moves on as it does; one that
    // has ended does not change.
    refetchInterval: paneActive && canQuery
      ? (current) => (current.state.data?.some((program) => program.state === "running" || program.state === "draining") ? refetchUnlessHumanPush(30_000) : false)
      : false,
    queryFn: ({ signal }) => pageApi.messagePrograms(spaceId!, programId!, token!, signal),
  });
  return query.data ?? [];
}

const EMPTY_OWNED_NORN_CARDS: readonly TimelineItem[] = [];

function MessageProgramFlowProvider({ spaceId, programId, channelId, token, userId, hasRunBlocks, startRefusal, ownedNornCards, render, children }: {
  spaceId: string;
  /** The message: its programs are known by the message that carries them. */
  programId: string;
  channelId?: string;
  token: string;
  userId: string;
  /** True when the message contains top-level `norn run` blocks; false for Page run display messages (`norn`). */
  hasRunBlocks: boolean;
  /** Owned compile/start refusal recorded on the source message when a block could not start. */
  startRefusal?: string;
  /** Same-channel `norn:<ref>:0` request cards absorbed onto this source message to render inline inside its code block. */
  ownedNornCards?: readonly TimelineItem[];
  /** Draws what a request asks as the conversation draws a message's words: a Page or Channel it names is a link. */
  render: (text: string) => ReactNode;
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const programs = useChannelMessagePrograms({ spaceId, programId, token, userId });
  const cards = ownedNornCards ?? EMPTY_OWNED_NORN_CARDS;
  const onProgramMutated = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: xmatrixQueryKeys.domain({ userId }, "norn-program", [spaceId, programId]),
    });
  }, [queryClient, userId, spaceId, programId]);
  const value = useMemo<MessageProgramContextValue>(
    () => ({
      programs,
      hasRunBlocks,
      ...(startRefusal ? { startRefusal } : {}),
      ...(channelId ? { channelId } : {}),
      token,
      userId,
      ownedNornCards: cards,
      render,
      onProgramMutated,
    }),
    [programs, hasRunBlocks, startRefusal, channelId, token, userId, cards, render, onProgramMutated],
  );
  return <MessageProgramContext.Provider value={value}>{children}</MessageProgramContext.Provider>;
}

/**
 * Unified executable block surface for Flow messages: renders standalone REPL gateway
 * invocations as `<ConnectorEvaluationCell />` and Norn program blocks wrapped in
 * `<MessageProgramFlowProvider />`, falling back to ordinary prose children otherwise.
 */
export function ExecutableBlockSurface({
  displayBody,
  connectorInvocation,
  connectorResults,
  ownedNornCards,
  allowReplCell,
  channelId,
  programSpaceId,
  messageId,
  token,
  userId,
  hasRunBlocks,
  nornStartRefusal,
  parameterControlNotes,
  renderProgramText,
  onOpenInternalAppLink,
  children,
}: {
  displayBody: string;
  connectorInvocation?: ConnectorInvocation;
  connectorResults?: readonly TimelineItem[];
  ownedNornCards?: readonly TimelineItem[];
  allowReplCell: boolean;
  channelId?: string;
  programSpaceId?: string;
  messageId?: string;
  token: string | null;
  userId: string;
  hasRunBlocks: boolean;
  nornStartRefusal?: string;
  parameterControlNotes?: readonly string[];
  renderProgramText: (text: string) => ReactNode;
  onOpenInternalAppLink?: (href: string) => boolean;
  children: ReactNode;
}) {
  const connectorReplCell = useMemo(
    () => (allowReplCell ? parseConnectorReplCell(displayBody, connectorInvocation) : null),
    [allowReplCell, displayBody, connectorInvocation],
  );
  if (connectorReplCell) {
    return (
      <ConnectorEvaluationCell
        cell={connectorReplCell}
        rawCommand={displayBody}
        results={connectorResults}
        {...(channelId ? { channelId } : {})}
        token={token}
        onOpenInternalAppLink={onOpenInternalAppLink}
      />
    );
  }
  const controlNotesView = parameterControlNotes?.length ? (
    <div className="mt-1.5 space-y-1 text-[12.5px] leading-snug text-muted-foreground" data-parameter-control-notes="true">
      {parameterControlNotes.map((note, index) => (
        <div key={`${index}:${note}`}>{renderProgramText(note)}</div>
      ))}
    </div>
  ) : null;
  if (programSpaceId && token && messageId) {
    return (
      <MessageProgramFlowProvider
        spaceId={programSpaceId}
        programId={messageId}
        channelId={channelId}
        token={token}
        userId={userId}
        hasRunBlocks={hasRunBlocks}
        startRefusal={nornStartRefusal}
        ownedNornCards={ownedNornCards}
        render={renderProgramText}
      >
        {children}
        {controlNotesView}
      </MessageProgramFlowProvider>
    );
  }
  return (
    <>
      {children}
      {controlNotesView}
    </>
  );
}
