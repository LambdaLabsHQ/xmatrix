"use client";

import type { CSSProperties } from "react";
import type { WorkingPresenceRecord } from "@xmatrix/protocol";
import { Face } from "@/components/dashboard/face";
import { formatWorkingCursorAction } from "@/components/dashboard/working-cursor-state";
import { cn } from "@/lib/utils";
import type { PresentPerson } from "./page-chrome";

/** Adapts a Page `PresentPerson` to the unified `WorkingPresenceRecord` shared with Channels. */
function presentPersonToWorkingPresence(person: PresentPerson, now = Date.now()): WorkingPresenceRecord {
  const verb = person.idle
    ? "idle"
    : person.thinking
      ? "thinking"
      : person.editing
        ? "editing"
        : "reading";
  return {
    actor: { kind: person.agent ? "agent" : "user", id: person.key, name: person.name },
    blockId: person.blockId,
    verb,
    ...(person.doing && person.doing !== "writing" ? { object: person.doing } : {}),
    since: now,
  };
}

/** An Agent's name as its face says it: "claude:2" is Claude. */
function penName(name: string): string {
  const base = name.split(":")[0] ?? name;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

/**
 * What a face without its name says under it, no wider than the face, so it never covers the text beside it:
 * how long it has thought ("19s"), or that it went quiet. Its title still says it in full.
 */
function penStatus(person: PresentPerson): string {
  return person.stalled ? "!" : person.brief ?? "…";
}

/**
 * What an Agent's face shows (§3.2). With room for its name, it is a pill in its colour: the face, its name and
 * what it is doing, and the channel its words come from when `from` is on. Without, the face alone, with a
 * short tag under it while it thinks or went quiet. While it writes, its dots run, as a chat shows typing.
 */
export const PAGE_WRITER_DOTS_CLASS =
  "page-writer-dots inline-flex gap-[2px] [&>i]:size-1 [&>i]:rounded-full [&>i]:bg-current [&>i]:animate-[page-writer-dot_1.2s_ease-in-out_infinite] [&>i:nth-child(2)]:[animation-delay:0.15s] [&>i:nth-child(3)]:[animation-delay:0.3s] motion-reduce:[&>i]:animate-none motion-reduce:[&>i]:opacity-70";

export const NAMED_PAGE_PEN_CLASS =
  "flex items-center gap-[6px] w-max max-w-full h-[32px] -mt-[5px] pl-[3px] pr-[12px] rounded-full bg-[var(--page-pen-color)] text-white text-[14px] font-semibold leading-none whitespace-nowrap shadow-[0_6px_16px_-8px_color-mix(in_oklab,var(--page-pen-color)_80%,black)]";

export function PenContent({ person, named, from = true }: { person: PresentPerson; named: boolean; from?: boolean }) {
  const unifiedAction = person.doing && person.doing !== "writing"
    ? person.doing
    : person.editing && !person.idle
      ? formatWorkingCursorAction(presentPersonToWorkingPresence(person))
      : undefined;
  return (
    <>
      <Face of={person.face} size="sm" shape="circle" className={cn(
        "page-pen-face pointer-events-none rounded-full",
        named
          ? "[&_.identity-avatar-face]:size-[26px] [&_.identity-avatar-face]:bg-white [&_.identity-avatar-face]:shadow-none"
          : "[&_.identity-avatar-face]:size-[28px] [&_.identity-avatar-face]:shadow-[0_4px_12px_-4px_oklch(0_0_0/0.35)]",
      )} />
      {named && (
        <span className="page-pen-label min-w-0 truncate" aria-hidden="true">
          {penName(person.name)}
          {unifiedAction && (
            <span className={cn("page-pen-doing font-medium opacity-85", person.thinking && "is-thinking text-white! animate-[page-pen-thinking_1.6s_ease-in-out_infinite] motion-reduce:animate-none",
              person.stalled && "is-stalled")}> {unifiedAction}</span>
          )}
          {from && person.from && <span className="page-pen-doing font-medium opacity-85"> · {person.from}</span>}
        </span>
      )}
      {!named && (person.thinking || person.stalled) && person.doing && (
        <span className={cn(
          "page-pen-status absolute top-[calc(100%+10px)] right-1/2 translate-x-1/2 rounded-full bg-[var(--page-pen-color)] px-[5px] py-[2px] text-[11px] leading-[1.25] font-semibold whitespace-nowrap text-white",
          person.stalled && "is-stalled bg-background text-[var(--page-pen-color)] shadow-[0_0_0_1px_var(--page-pen-color)]",
        )} aria-hidden="true">
          {penStatus(person)}
        </span>
      )}
      {person.editing && !person.idle && (
        <span className={cn(
          PAGE_WRITER_DOTS_CLASS,
          "page-pen-dots",
          named
            ? "static transform-none bg-none p-0 text-white"
            : "absolute -bottom-[7px] left-1/2 -translate-x-1/2 rounded-full bg-background px-[3px] py-[2px] text-[var(--page-pen-color)]",
        )} aria-hidden="true"><i /><i /><i /></span>
      )}
    </>
  );
}

/**
 * An Agent at work in the page's margin (§4.4): the same pill as at the right edge, standing in the column with
 * the cards, on their left edge, level with the line it writes. A press opens the channel it works for.
 */
/** The same pill, inside a discussion's card when the Agent works on the card's own passage: its card is its place. */
export function CardPen({ person }: { person: PresentPerson }) {
  return (
    <span className="page-pens is-named page-margin-pen page-card-pen">
      <span className={cn("page-pen static mt-0 [-webkit-tap-highlight-color:transparent]", NAMED_PAGE_PEN_CLASS, person.editing && "is-writing")}
        style={{ "--page-pen-color": person.color } as CSSProperties} title={`${person.name} · ${person.detail}`}>
        <PenContent person={person} named from={false} />
      </span>
    </span>
  );
}

export function MarginPen({ person, open, onPress }: { person: PresentPerson; open: boolean; onPress: () => void }) {
  return (
    <div className="page-pens is-named page-margin-pen">
      <button type="button" onClick={onPress} aria-expanded={open}
        className={cn("page-pen static mt-0 [-webkit-tap-highlight-color:transparent]", NAMED_PAGE_PEN_CLASS, person.editing && "is-writing")}
        style={{ "--page-pen-color": person.color } as CSSProperties}
        aria-label={`${person.name} is ${person.editing ? "writing" : "here"}`} title={`${person.name} · ${person.detail}`}>
        <PenContent person={person} named from={false} />
      </button>
    </div>
  );
}
