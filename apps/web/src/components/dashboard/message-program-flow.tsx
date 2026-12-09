"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import type { ConnectorInvocation, PageProgramStatus } from "@xmatrix/protocol";

import { useAnimationActivity } from "@/components/ui/decoration-animation";
import { parseConnectorReplCell } from "@/lib/evaluated-value";
import { pageApi } from "@/lib/pages/page-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { ConnectorEvaluationCell } from "./connector-evaluation-cell";
import { ProgramEvaluationPanel } from "./program-evaluation-panel";
import type { TimelineItem } from "./workspace-shell-message-model";
import { refetchUnlessHumanPush } from "./workspace-resource-push";

interface MessageProgramContextValue {
  programs: PageProgramStatus[];
  hasRunBlocks: boolean;
  render: (text: string) => ReactNode;
}

/**
 * The live evaluation state of each Norn program a message carries, fused directly
 * below its code block as an Interpreter Cell (`In → Effects → Next / ⇒ Out`).
 * A block that is only shown, in a message that is no program (or alongside
 * `norn run` blocks), has none.
 */
const MessageProgramContext = createContext<MessageProgramContextValue | null>(null);

export function useMessageProgramFlow(language: string, runBlockIndex: number | null): ReactNode {
  const ctx = useContext(MessageProgramContext);
  if (language !== "norn" || !ctx || !ctx.programs.length) return null;
  const found = ctx.hasRunBlocks
    ? (runBlockIndex === null ? undefined : ctx.programs.find((program) => (program.blockIndex ?? 0) === runBlockIndex))
    : ctx.programs[0];
  return found ? <ProgramEvaluationPanel program={found} render={ctx.render} /> : null;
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

function MessageProgramFlowProvider({ spaceId, programId, token, userId, hasRunBlocks, render, children }: {
  spaceId: string;
  /** The message: its programs are known by the message that carries them. */
  programId: string;
  token: string;
  userId: string;
  /** True when the message contains top-level `norn run` blocks; false for Page run display messages (`norn`). */
  hasRunBlocks: boolean;
  /** Draws what a request asks as the conversation draws a message's words: a Page or Channel it names is a link. */
  render: (text: string) => ReactNode;
  children: ReactNode;
}) {
  const programs = useChannelMessagePrograms({ spaceId, programId, token, userId });
  const value = useMemo<MessageProgramContextValue>(
    () => ({ programs, hasRunBlocks, render }),
    [programs, hasRunBlocks, render],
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
  allowReplCell,
  channelId,
  programSpaceId,
  messageId,
  token,
  userId,
  hasRunBlocks,
  renderProgramText,
  onOpenInternalAppLink,
  children,
}: {
  displayBody: string;
  connectorInvocation?: ConnectorInvocation;
  connectorResults?: readonly TimelineItem[];
  allowReplCell: boolean;
  channelId?: string;
  programSpaceId?: string;
  messageId?: string;
  token: string | null;
  userId: string;
  hasRunBlocks: boolean;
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
  if (programSpaceId && token && messageId) {
    return (
      <MessageProgramFlowProvider
        spaceId={programSpaceId}
        programId={messageId}
        token={token}
        userId={userId}
        hasRunBlocks={hasRunBlocks}
        render={renderProgramText}
      >
        {children}
      </MessageProgramFlowProvider>
    );
  }
  return <>{children}</>;
}
