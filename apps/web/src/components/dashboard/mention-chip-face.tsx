"use client";

import { staticFace, type FaceOf } from "@xmatrix/protocol";
import { LoadingImage } from "@/components/dashboard/content-skeleton";
import { useFace } from "./face";
import { avatarImageSrc } from "./identity-avatar";

export const MENTION_CHIP_CLASS =
  "app-mention-chip group/mention inline py-0 px-[0.3em] rounded-[5px] align-baseline bg-[color-mix(in_oklab,var(--mention-chip-color,var(--primary))_10%,transparent)] text-primary font-semibold leading-[inherit] whitespace-normal box-decoration-clone";
export const MENTION_CHIP_SELF_CLASS =
  "app-mention-chip-self bg-[color-mix(in_oklab,var(--primary)_22%,transparent)]";
export const MENTION_CHIP_AVATAR_CLASS =
  "app-mention-chip-avatar relative inline-block size-[0.95em] mr-[0.2em] align-[-0.11em]";
export const MENTION_CHIP_AVATAR_FACE_CLASS =
  "app-mention-chip-avatar-face absolute inset-0 inline-flex size-full items-center justify-center rounded-full overflow-hidden bg-[color-mix(in_oklab,var(--primary)_24%,var(--card))] shadow-[0_0_0_1.5px_transparent] [&_img]:size-full [&_img]:rounded-full has-[.app-mention-chip-mark]:rounded-[4px] has-[.app-mention-chip-mark]:bg-white has-[.app-mention-chip-mark]:shadow-none has-[.app-mention-chip-mark]:outline-none [&_img.app-mention-chip-mark]:rounded-none group-data-[read-state=unread]/mention:shadow-[0_0_0_1.25px_color-mix(in_oklab,oklch(0.64_0.12_235)_70%,transparent)] group-data-[read-state=unknown]/mention:outline group-data-[read-state=unknown]/mention:outline-dashed group-data-[read-state=unknown]/mention:outline-[color-mix(in_oklab,var(--muted-foreground)_46%,transparent)] group-data-[read-state=unknown]/mention:outline-offset-[1px]";
/** Drawn via `::before` `attr(data-initial)` so fallback initials never leak into `textContent` or copy/paste. */
export const MENTION_CHIP_INITIAL_CLASS =
  "app-mention-chip-initial text-[0.62em] font-black leading-none text-primary-foreground before:content-[attr(data-initial)]";
export const MENTION_CHIP_LABEL_CLASS =
  "app-mention-chip-label min-w-0 [overflow-wrap:anywhere]";
export const MENTION_INVOCATION_CLASS =
  `${MENTION_CHIP_CLASS} app-mention-invocation [--invocation-color:var(--primary)] [--mention-chip-color:var(--invocation-color)] data-[tone=waiting]:[--invocation-color:oklch(0.66_0.13_78)] data-[tone=error]:[--invocation-color:var(--destructive)] data-[tone=success]:[--invocation-color:oklch(0.6_0.12_155)] data-[tone=neutral]:[--invocation-color:var(--muted-foreground)] max-w-full border-0 text-start cursor-pointer transition-colors duration-160 motion-reduce:transition-none hover:bg-[color-mix(in_oklab,var(--invocation-color)_18%,transparent)] data-[popup-open]:bg-[color-mix(in_oklab,var(--invocation-color)_18%,transparent)] focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-[3px]`;
export const MENTION_INVOCATION_STATUS_CLASS =
  "app-mention-invocation-status inline-flex gap-[.25em] items-center align-baseline whitespace-nowrap ms-[.3em] text-[.82em] font-medium select-none [&_svg]:size-[.9em] [&_svg]:self-center";
export const MENTION_INVOCATION_STEP_CLASS =
  "app-mention-invocation-step data-[state=current]:text-[var(--invocation-color)] data-[state=current]:font-[650] data-[state=failed]:text-destructive data-[state=failed]:font-[650]";
export const SUMMON_CONDITION_CLASS =
  "app-summon-condition px-[.26em] py-[.02em] rounded-[4px] bg-[color-mix(in_oklab,currentColor_7%,transparent)] text-[0.88em] font-medium text-[color-mix(in_oklch,currentColor_78%,transparent)] break-words data-[jev=true]:bg-[color-mix(in_oklab,oklch(0.62_0.16_285)_16%,transparent)] data-[routing=true]:bg-[color-mix(in_oklab,oklch(0.62_0.16_285)_16%,transparent)] data-[jev-arriving=true]:animate-[jev-fill-arrive_680ms_cubic-bezier(.2,.8,.2,1)_both] motion-reduce:data-[jev-arriving=true]:animate-none";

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
