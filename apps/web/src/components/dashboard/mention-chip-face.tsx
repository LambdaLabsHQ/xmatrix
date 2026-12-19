"use client";

import { Fragment, type ReactNode } from "react";
import { staticFace, type AutoLaunchCondition, type FaceOf } from "@xmatrix/protocol";
import { LoadingImage } from "@/components/dashboard/content-skeleton";
import { useFace } from "./face";
import { avatarImageSrc } from "./identity-avatar";

export const MENTION_CHIP_BASE_CLASS =
  "app-mention-chip group/mention inline py-[0.14em] px-[0.42em] rounded-[6px] align-baseline bg-[color-mix(in_oklab,var(--mention-chip-color,var(--primary))_12%,transparent)] text-primary leading-[inherit] whitespace-normal box-decoration-clone";
export const MENTION_CHIP_CLASS = `${MENTION_CHIP_BASE_CLASS} font-semibold`;
export const MENTION_CHIP_SELF_CLASS =
  "app-mention-chip-self bg-[color-mix(in_oklab,var(--primary)_22%,transparent)]";
export const MENTION_CHIP_AVATAR_CLASS =
  "app-mention-chip-avatar relative inline-block size-[1.05em] mr-[0.3em] align-[-0.16em]";
export const MENTION_CHIP_AVATAR_FACE_CLASS =
  "app-mention-chip-avatar-face absolute inset-0 inline-flex size-full items-center justify-center rounded-full overflow-hidden bg-[color-mix(in_oklab,var(--primary)_24%,var(--card))] shadow-[0_0_0_1.5px_transparent] [&_img]:size-full [&_img]:rounded-full has-[.app-mention-chip-mark]:rounded-[4px] has-[.app-mention-chip-mark]:bg-white has-[.app-mention-chip-mark]:shadow-none has-[.app-mention-chip-mark]:outline-none [&_img.app-mention-chip-mark]:rounded-none group-data-[read-state=unread]/mention:shadow-[0_0_0_1.25px_color-mix(in_oklab,oklch(0.64_0.12_235)_70%,transparent)] group-data-[read-state=unknown]/mention:outline group-data-[read-state=unknown]/mention:outline-dashed group-data-[read-state=unknown]/mention:outline-[color-mix(in_oklab,var(--muted-foreground)_46%,transparent)] group-data-[read-state=unknown]/mention:outline-offset-[1px]";
/** Drawn via `::before` `attr(data-initial)` so fallback initials never leak into `textContent` or copy/paste. */
export const MENTION_CHIP_INITIAL_CLASS =
  "app-mention-chip-initial text-[0.62em] font-black leading-none text-primary-foreground before:content-[attr(data-initial)]";
export const MENTION_CHIP_LABEL_CLASS =
  "app-mention-chip-label min-w-0 [overflow-wrap:anywhere]";
// The whole expression is one inline hit target. Only its individual parts
// paint paper, including when the details panel is open or the text wraps.
export const SUMMON_GROUP_CLASS =
  "app-mention-chip group/mention inline align-baseline leading-[inherit] whitespace-normal";
export const MENTION_INVOCATION_CLASS =
  `${SUMMON_GROUP_CLASS} app-mention-invocation [--invocation-ink:#345e7a] data-[tone=waiting]:[--invocation-ink:#865514] data-[tone=error]:[--invocation-ink:var(--destructive)] data-[tone=success]:[--invocation-ink:#246749] data-[tone=neutral]:[--invocation-ink:var(--muted-foreground)] max-w-full border-0 text-start cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-[3px]`;
export const MENTION_INVOCATION_STATUS_CLASS =
  "app-mention-invocation-status inline-flex gap-[0.26em] items-center align-baseline whitespace-nowrap ms-[0.5em] text-[0.82em] font-medium text-[var(--invocation-ink)] select-none [&_svg]:size-[0.9em] [&_svg]:shrink-0 [&_svg]:self-center";
export const MENTION_INVOCATION_STEP_CLASS =
  "app-mention-invocation-step data-[state=current]:font-[650] data-[state=failed]:text-destructive data-[state=failed]:font-[650]";
export const SUMMON_TEXT_CLASS = "font-mono text-[0.86em] tracking-[-0.01em]";
export const SUMMON_AVATAR_CLASS =
  "[&_.app-mention-chip-avatar]:size-[1.16em] [&_.app-mention-chip-avatar]:align-[-0.2em]";
const SUMMON_PAPER_CLASS =
  `${SUMMON_TEXT_CLASS} py-[0.16em] px-[0.42em] rounded-[5px]`;
const SUMMON_OPTION_LAYOUT = "inline-block max-w-full align-baseline leading-[1.18] [overflow-wrap:anywhere]";
export const SUMMON_ADDRESS_CLASS =
  `${SUMMON_PAPER_CLASS} ${SUMMON_AVATAR_CLASS} app-summon-address box-decoration-clone font-semibold bg-[#e1ebf2] text-[#1d425c] [&_.app-mention-chip-avatar-face]:bg-[#52728a] [&_.app-mention-chip-avatar-face]:shadow-none group-hover/mention:bg-[#d5e4ee] group-data-[popup-open]/mention:bg-[#c8deec] group-data-[inspector-open=true]/mention:text-[#163e5a]`;
export const SUMMON_CONDITION_CLASS =
  `${SUMMON_PAPER_CLASS} ${SUMMON_OPTION_LAYOUT} app-summon-condition font-semibold bg-[#edeae4] text-[#2d2b26] data-[jev=true]:bg-[#ece9f4] data-[routing=true]:bg-[#ece9f4] data-[jev-arriving=true]:animate-[jev-fill-arrive_680ms_cubic-bezier(.2,.8,.2,1)_both] motion-reduce:data-[jev-arriving=true]:animate-none`;
export const SUMMON_CONDITION_KEY_CLASS = "app-summon-condition-key font-medium text-[#6c665e]";

export type WrittenSummonText = { text: string; start?: number; conditions: readonly AutoLaunchCondition[] };

/** A condition touching @ is the address. Its parsed end includes quoted spaces. */
export function WrittenSummon({ mention, avatar }: { mention: WrittenSummonText; avatar?: ReactNode }) {
  const { text, start = 0, conditions } = mention;
  const leading = conditions[0]?.start === start + 1 ? conditions[0] : undefined;
  const head = leading ? text.slice(0, leading.end - start) : text.match(/^\S+/u)?.[0] ?? "";
  const parts: ReactNode[] = [
    !avatar ? head : leading ? (
      <span key="address" className={`${SUMMON_ADDRESS_CLASS} ${SUMMON_OPTION_LAYOUT}`}>
        <span className="whitespace-nowrap">{avatar}{head[0]}<span className="font-medium">{head.slice(1, leading.valueStart - start)}</span></span>
        {head.slice(leading.valueStart - start)}
      </span>
    ) : (
      <span key="address" className={SUMMON_ADDRESS_CLASS}>
        <span className="whitespace-nowrap">{avatar}{head}</span>
      </span>
    ),
  ];
  let cursor = start + head.length;
  for (const { start: from, valueStart, end } of leading ? conditions.slice(1) : conditions) {
    parts.push(<Fragment key={from}>
      {text.slice(cursor - start, from - start)}
      <span className={SUMMON_CONDITION_CLASS}>
        <span className={SUMMON_CONDITION_KEY_CLASS}>{text.slice(from - start, valueStart - start)}</span>
        {text.slice(valueStart - start, end - start)}
      </span>
    </Fragment>);
    cursor = end;
  }
  return <>{parts}{text.slice(cursor - start)}</>;
}

/** Stable key for a `FaceOf`, used to keep ProseMirror avatar widgets mounted across keystrokes. */
export function faceIdentityKey(of: FaceOf): string {
  switch (of.kind) {
    case "user": return `user:${of.id}:${of.name}`;
    case "agent": return `agent:${of.harness ?? ""}:${of.id ?? ""}:${of.name}`;
    case "external": return `external:${of.imageUrl ?? ""}:${of.name}`;
    case "app": return `app:${of.id}:${of.name}`;
    case "machine": return `machine:${of.name}`;
    case "system": return `system:${of.name}`;
  }
}

/**
 * A face inside an `@` chip (protocol faces.ts): its picture, else the first of its letters, all the chip's disc has
 * room for. While its picture is still being read the disc stays bare rather than show a letter it may not need.
 * An App's mark is artwork rather than a portrait: it sits whole on a white disc, as on the App's own avatar.
 */
export function MentionChipFace({ of }: { of: FaceOf }) {
  const face = useFace(of);
  if (face.pending) return null;
  const src = avatarImageSrc(face.imageUrl);
  const initial = Array.from(face.initials)[0] ?? "@";
  const letter = <span className={MENTION_CHIP_INITIAL_CLASS} data-initial={initial} />;
  return src ? (
    <LoadingImage src={src} alt="" announce={false} retain referrerPolicy="no-referrer" draggable={false}
      className={of.kind === "app" ? "app-mention-chip-mark size-full rounded-none object-contain p-[10%]" : "size-full rounded-full object-cover"} fallback={letter} />
  ) : letter;
}

/** Leading avatar disc placed at the start of an `@` chip highlight. */
export function MentionChipAvatar({ of }: { of: FaceOf }) {
  return (
    <span className={MENTION_CHIP_AVATAR_CLASS} aria-hidden="true" contentEditable={false}>
      <span className={MENTION_CHIP_AVATAR_FACE_CLASS}>
        <MentionChipFace of={of} />
      </span>
    </span>
  );
}

/** Populates a non-React avatar face element from static face data (e.g. Pages or headless tests). */
export function populateStaticMentionChipFace(faceEl: HTMLElement, of: FaceOf): void {
  const resolved = staticFace(of);
  const src = avatarImageSrc(resolved?.imageUrl);
  const initial = Array.from(resolved?.initials ?? of.name)[0]?.toUpperCase() ?? "@";
  const showInitial = () => {
    faceEl.replaceChildren();
    const letter = faceEl.ownerDocument.createElement("span");
    letter.className = MENTION_CHIP_INITIAL_CLASS;
    letter.dataset.initial = initial;
    faceEl.append(letter);
  };
  if (src) {
    const img = faceEl.ownerDocument.createElement("img");
    img.src = src;
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.draggable = false;
    img.className = of.kind === "app"
      ? "app-mention-chip-mark size-full rounded-none object-contain p-[10%]"
      : "size-full rounded-full object-cover";
    img.addEventListener("error", showInitial, { once: true });
    faceEl.replaceChildren(img);
  } else {
    showInitial();
  }
}
