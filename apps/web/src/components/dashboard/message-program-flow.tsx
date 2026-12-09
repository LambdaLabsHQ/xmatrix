"use client";

import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import type { PageProgramStatus } from "@xmatrix/protocol";

import { drawProgramBranches, drawProgramFlow, type DrawnProgramFlow } from "@/components/pages/program-flow";
import { useAnimationActivity } from "@/components/ui/decoration-animation";
import { pageApi } from "@/lib/pages/page-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { useNow } from "./agent-work-intent";
import { refetchUnlessHumanPush } from "./workspace-resource-push";

interface MessageProgramContextValue {
  programs: PageProgramStatus[];
  hasRunBlocks: boolean;
  render: (text: string) => ReactNode;
}

/**
 * The flow of each program a message carries (program-flow.ts), drawn over its
 * own Norn block: what the program has asked, what it waits for now and what
 * it does next. A block that is only shown, in a message that is no program (or
 * alongside `norn run` blocks), has none.
 */
const MessageProgramContext = createContext<MessageProgramContextValue | null>(null);

export function useMessageProgramFlow(language: string, runBlockIndex: number | null): ReactNode {
  const ctx = useContext(MessageProgramContext);
  if (language !== "norn" || !ctx || !ctx.programs.length) return null;
  const found = ctx.hasRunBlocks
    ? (runBlockIndex === null ? undefined : ctx.programs.find((program) => (program.blockIndex ?? 0) === runBlockIndex))
    : ctx.programs[0];
  return found ? <ProgramFlowView program={found} render={ctx.render} /> : null;
}

/** Whether a message's text has a Norn block of its own: only such a message can be a program. */
export const carriesNornBlock = (body: string): boolean => /^(?:`{3,}|~{3,})[ \t]*norn(?:[ \t][^\n]*)?$/mu.test(body);

function ProgramFlowView({ program, render }: {
  program: PageProgramStatus;
  /** Draws what a request asks as the conversation draws a message's words: a Page or Channel it names is a link. */
  render: (text: string) => ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [texts, setTexts] = useState<DrawnProgramFlow["texts"]>([]);
  // The time a step has left is told to the minute, so only a running/draining program with an open deadline needs minute ticks.
  const hasOpenDeadline = (program.state === "running" || program.state === "draining")
    && program.requests.some((request) => request.outcome === null && Boolean(request.by));
  const minuteNow = useNow(60_000, hasOpenDeadline);
  useLayoutEffect(() => {
    if (!host.current) return;
    const drawn = drawProgramFlow(program, { richText: true });
    const nodes: Node[] = [drawn.root];
    if (program.branches?.length) {
      nodes.push(drawProgramBranches(program.branches, () => {}));
    }
    host.current.replaceChildren(...nodes);
    setTexts(drawn.texts);
  }, [program, minuteNow]);
  return (
    <div ref={host} className="message-program-flow mt-4 block rounded-t-[10px] border-b border-[color-mix(in_oklch,var(--foreground)_7%,transparent)] bg-[color-mix(in_oklch,var(--foreground)_4.5%,transparent)] px-[1em] pt-[0.55em] pb-[0.6em] text-[0.9em] empty:hidden" data-testid="message-program-flow">
      {texts.map((place, index) => createPortal(render(place.text), place.at, String(index)))}
    </div>
  );
}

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

export function MessageProgramFlowProvider({ spaceId, programId, token, userId, hasRunBlocks, render, children }: {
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
