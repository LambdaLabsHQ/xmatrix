"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import type { PageProgramStatus } from "@xmatrix/protocol";

import { drawProgramFlow, type DrawnProgramFlow } from "@/components/pages/program-flow";
import { pageApi } from "@/lib/pages/page-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";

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
  const [minute, setMinute] = useState(0);
  useEffect(() => {
    if (!hasOpenDeadline) return;
    const tick = window.setInterval(() => setMinute((count) => count + 1), 60_000);
    return () => window.clearInterval(tick);
  }, [hasOpenDeadline]);
  useLayoutEffect(() => {
    if (!host.current) return;
    const drawn = drawProgramFlow(program, { richText: true });
    host.current.replaceChildren(drawn.root);
    setTexts(drawn.texts);
  }, [program, minute]);
  return (
    <div ref={host} className="message-program-flow mt-4 block rounded-t-[10px] border-b border-[color-mix(in_oklch,var(--foreground)_7%,transparent)] bg-[color-mix(in_oklch,var(--foreground)_4.5%,transparent)] px-[1em] pt-[0.55em] pb-[0.6em] text-[0.9em] empty:hidden" data-testid="message-program-flow">
      {texts.map((place, index) => createPortal(render(place.text), place.at, String(index)))}
    </div>
  );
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
  const query = useQuery<PageProgramStatus[]>({
    queryKey: xmatrixQueryKeys.domain({ userId }, "norn-program", [spaceId, programId]), retry: false, staleTime: 15_000,
    // A program that runs or drains is read again, as an open request's chip is, so its flow moves on as it does; one that
    // has ended does not change.
    refetchInterval: (current) => (current.state.data?.some((program) => program.state === "running" || program.state === "draining") ? 30_000 : false),
    queryFn: ({ signal }) => pageApi.messagePrograms(spaceId, programId, token, signal),
  });
  const value = useMemo<MessageProgramContextValue>(
    () => ({ programs: query.data ?? [], hasRunBlocks, render }),
    [query.data, hasRunBlocks, render],
  );
  return <MessageProgramContext.Provider value={value}>{children}</MessageProgramContext.Provider>;
}
