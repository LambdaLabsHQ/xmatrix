"use client";

import type { FaceOf } from "@xmatrix/protocol";
import { LoadingImage } from "@/components/dashboard/content-skeleton";
import { useFace } from "./face";
import { avatarImageSrc } from "./identity-avatar";

export const MENTION_CHIP_CLASS =
  "app-mention-chip group/mention inline py-[0.02em] px-[0.28em] rounded-[5px] align-baseline bg-[color-mix(in_oklab,var(--primary)_8%,transparent)] text-[color-mix(in_oklab,var(--primary)_86%,var(--foreground))] font-medium leading-[inherit] whitespace-normal box-decoration-clone";
export const MENTION_CHIP_SELF_CLASS =
  "app-mention-chip-self bg-[color-mix(in_oklab,var(--primary)_14%,transparent)]";
export const MENTION_CHIP_AVATAR_CLASS =
  "app-mention-chip-avatar relative inline-block size-[0.95em] mr-[0.2em] align-[-0.11em]";
export const MENTION_CHIP_AVATAR_FACE_CLASS =
  "app-mention-chip-avatar-face absolute inset-0 inline-flex size-full items-center justify-center rounded-full overflow-hidden bg-[color-mix(in_oklab,var(--primary)_24%,var(--card))] shadow-[0_0_0_1.5px_transparent] [&_img]:size-full [&_img]:rounded-full has-[.app-mention-chip-mark]:bg-white has-[.app-mention-chip-mark]:shadow-none has-[.app-mention-chip-mark]:outline-none [&_img.app-mention-chip-mark]:rounded-none group-data-[read-state=unread]/mention:shadow-[0_0_0_1.25px_color-mix(in_oklab,oklch(0.64_0.12_235)_70%,transparent)] group-data-[read-state=unknown]/mention:outline group-data-[read-state=unknown]/mention:outline-dashed group-data-[read-state=unknown]/mention:outline-[color-mix(in_oklab,var(--muted-foreground)_46%,transparent)] group-data-[read-state=unknown]/mention:outline-offset-[1px]";
export const MENTION_CHIP_INITIAL_CLASS =
  "app-mention-chip-initial text-[0.62em] font-black leading-none text-primary-foreground";
export const MENTION_CHIP_LABEL_CLASS =
  "app-mention-chip-label min-w-0 [overflow-wrap:anywhere]";
export const MENTION_INVOCATION_CLASS =
  `${MENTION_CHIP_CLASS} app-mention-invocation [--invocation-color:var(--primary)] data-[tone=waiting]:[--invocation-color:oklch(0.62_0.12_75)] data-[tone=error]:[--invocation-color:var(--destructive)] data-[tone=success]:[--invocation-color:oklch(0.55_0.11_155)] data-[tone=neutral]:[--invocation-color:var(--muted-foreground)] inline-flex items-baseline align-baseline rounded-[5px] px-[0.32em] py-0 mx-[0.06em] max-w-full border-0 [font:inherit] leading-[1.2] font-medium text-start cursor-pointer text-foreground/95 bg-[color-mix(in_oklab,var(--foreground)_4.5%,transparent)] ring-1 ring-inset ring-[color-mix(in_oklab,var(--foreground)_10%,transparent)] data-[tone=error]:bg-[color-mix(in_oklab,var(--destructive)_8%,transparent)] data-[tone=error]:ring-[color-mix(in_oklab,var(--destructive)_22%,transparent)] transition-colors duration-160 motion-reduce:transition-none hover:bg-[color-mix(in_oklab,var(--foreground)_8%,transparent)] data-[popup-open]:bg-[color-mix(in_oklab,var(--foreground)_8%,transparent)] data-[tone=error]:hover:bg-[color-mix(in_oklab,var(--destructive)_13%,transparent)] focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-[3px] has-[.app-summon-condition]:inline [&_.app-mention-chip-avatar]:flex-none [&_.app-mention-chip-avatar]:self-center [&_.app-mention-chip-avatar]:leading-none`;
export const MENTION_INVOCATION_STATUS_CLASS =
  "app-mention-invocation-status inline-flex gap-[0.22em] items-center self-center align-middle whitespace-nowrap ms-[0.32em] text-[0.78em] font-normal text-muted-foreground select-none [&_svg]:size-[0.84em] [&_svg]:text-[var(--invocation-color)]";
export const MENTION_INVOCATION_STEP_CLASS =
  "app-mention-invocation-step data-[state=current]:text-muted-foreground data-[state=current]:font-medium data-[state=failed]:text-destructive data-[state=failed]:font-medium";
export const SUMMON_CONDITION_CLASS =
  "app-summon-condition px-[.28em] py-0 rounded-[.4em] bg-[color-mix(in_oklab,currentColor_9%,transparent)] font-semibold break-words data-[jev=true]:bg-[color-mix(in_oklab,oklch(0.62_0.16_285)_18%,transparent)] data-[routing=true]:bg-[color-mix(in_oklab,oklch(0.62_0.16_285)_18%,transparent)] data-[jev-arriving=true]:animate-[jev-fill-arrive_680ms_cubic-bezier(.2,.8,.2,1)_both] motion-reduce:data-[jev-arriving=true]:animate-none";

/**
 * A face inside an `@` chip (protocol faces.ts): its picture, else the first of its letters, all the chip's disc has
 * room for. While its picture is still being read the disc stays bare rather than show a letter it may not need.
 * An App's mark is artwork rather than a portrait: it sits whole on a white disc, as on the App's own avatar.
 */
export function MentionChipFace({ of }: { of: FaceOf }) {
  const face = useFace(of);
  if (face.pending) return null;
  const src = avatarImageSrc(face.imageUrl);
  const letter = <span className={MENTION_CHIP_INITIAL_CLASS}>{Array.from(face.initials)[0] ?? "@"}</span>;
  return src ? (
    <LoadingImage src={src} alt="" announce={false} retain referrerPolicy="no-referrer" draggable={false}
      className={of.kind === "app" ? "app-mention-chip-mark size-full rounded-none object-contain p-[15%]" : "size-full rounded-full object-cover"} fallback={letter} />
  ) : letter;
}
