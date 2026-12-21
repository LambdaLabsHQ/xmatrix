"use client";

import type { EditorState } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { parseConnectorInvocation, type FaceOf } from "@xmatrix/protocol";
import {
  faceIdentityKey,
  MENTION_CHIP_AVATAR_CLASS,
  MENTION_CHIP_AVATAR_FACE_CLASS,
  MENTION_CHIP_BASE_CLASS,
  MENTION_CHIP_CLASS,
  MENTION_CHIP_SELF_CLASS,
  populateStaticMentionChipFace,
  SUMMON_AVATAR_CLASS,
  SUMMON_TEXT_CLASS,
} from "./mention-chip-face";
import { PAGE_REFERENCE_CHIP_CLASS } from "./page-reference-chip";
import {
  composerMentionSpans,
  type BusyMentionInstance,
  type ComposerMentionSpan,
  type MentionReadIndex,
} from "./mention-read-state";

const NO_SPANS: readonly ComposerMentionSpan[] = [];

/**
 * The text field contract shared by completion, paste, focus, and live-block
 * editors so completion and keyboard handlers stay independent of the surface.
 */
export interface ComposerField {
  readonly element: HTMLElement;
  /** Setting the value replaces the text without reporting a change, as assigning a textarea's does. */
  value: string;
  readonly selectionStart: number;
  readonly selectionEnd: number;
  readonly disabled: boolean;
  setSelectionRange(start: number, end: number): void;
  /** Focuses the end of the field without reopening completion popovers (e.g. canvas click). */
  focusEndWithoutCompletion?(): void;
  focus(options?: FocusOptions): void;
  blur(): void;
}

/** The parts of a key press shared keyboard handlers read; a React keyboard event has them too. */
export interface ComposerKeyEvent {
  key: string;
  shiftKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  nativeEvent: KeyboardEvent;
  defaultPrevented: boolean;
  preventDefault(): void;
}

export function keyEvent(event: KeyboardEvent): ComposerKeyEvent {
  return {
    key: event.key,
    shiftKey: event.shiftKey,
    altKey: event.altKey,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    nativeEvent: event,
    get defaultPrevented() {
      return event.defaultPrevented;
    },
    preventDefault: () => event.preventDefault(),
  };
}

export interface MentionDecorationInputs {
  readonly mentionIndex: MentionReadIndex | null;
  readonly busyInstances?: readonly BusyMentionInstance[];
  readonly currentUserIdentityId?: string;
  readonly references?: ReadonlyArray<{ start: number; end: number; text: string }>;
}

interface MentionAvatarPortalTarget {
  mount(element: HTMLElement, face: FaceOf): void;
  unmount(element: HTMLElement): void;
}

/** The editing look of a command that has not landed: its highlight goes hollow, a dashed ink outline with no
 * fill, and fills back to the chip once it lands. */
export const COMMAND_EDITING_CLASS =
  "app-command-editing bg-transparent! outline outline-1 outline-dashed -outline-offset-1 outline-[color-mix(in_oklab,var(--mention-chip-color,var(--primary))_62%,transparent)] transition-[background-color,outline-color] duration-160 motion-reduce:transition-none";

const COMMAND_EDITING_JOINED_CLASS =
  "app-command-editing bg-transparent! py-[calc(0.14em-1px)] [border-width:1px_1px_1px_0] [border-style:dashed] [border-color:color-mix(in_oklab,var(--mention-chip-color,var(--primary))_62%,transparent)] rounded-l-none pl-0 transition-[background-color,border-color] duration-160 motion-reduce:transition-none";

const MENTION_CHIP_LEAD_BASE_CLASS =
  "app-composer-chip-lead group/mention inline py-[0.14em] pl-[0.42em] pr-0 rounded-l-[6px] align-baseline leading-[inherit] whitespace-nowrap select-none";

const MENTION_CHIP_JOINED_CLASS = "rounded-l-none pl-0";

function mentionLeadClass(options: { self?: boolean; isSummon?: boolean; isEditing: boolean; invalidClass: string }): string {
  const weight = options.isSummon ? `${SUMMON_TEXT_CLASS} ${SUMMON_AVATAR_CLASS} font-semibold` : "font-semibold";
  if (options.isEditing) {
    return `${MENTION_CHIP_LEAD_BASE_CLASS} ${weight} bg-transparent! py-[calc(0.14em-1px)] [border-width:1px_0_1px_1px] [border-style:dashed] [border-color:color-mix(in_oklab,var(--mention-chip-color,var(--primary))_62%,transparent)] transition-[background-color,border-color] duration-160 motion-reduce:transition-none`;
  }
  const bg = options.self
    ? "bg-[color-mix(in_oklab,var(--primary)_22%,transparent)]"
    : "bg-[color-mix(in_oklab,var(--mention-chip-color,var(--primary))_12%,transparent)]";
  return `${MENTION_CHIP_LEAD_BASE_CLASS} ${weight} ${bg} ${options.invalidClass}`;
}

function mentionAvatarLeadDecoration(
  pos: number,
  face: FaceOf,
  keyPrefix: string,
  leadClass: string,
  attrs: Record<string, string>,
  isEditing: boolean,
  avatarPortals?: MentionAvatarPortalTarget,
): Decoration {
  return Decoration.widget(
    pos,
    () => {
      const lead = document.createElement("span");
      lead.className = leadClass;
      lead.contentEditable = "false";
      lead.setAttribute("aria-hidden", "true");
      for (const [name, value] of Object.entries(attrs)) {
        lead.setAttribute(name, value);
      }
      const avatar = document.createElement("span");
      avatar.className = MENTION_CHIP_AVATAR_CLASS;
      avatar.setAttribute("aria-hidden", "true");
      avatar.contentEditable = "false";
      const faceEl = document.createElement("span");
      faceEl.className = MENTION_CHIP_AVATAR_FACE_CLASS;
      avatar.append(faceEl);
      lead.append(avatar);
      if (avatarPortals) {
        avatarPortals.mount(faceEl, face);
      } else {
        populateStaticMentionChipFace(faceEl, face);
      }
      return lead;
    },
    {
      side: 1,
      ignoreSelection: true,
      marks: [],
      key: `mention-avatar:${keyPrefix}:${faceIdentityKey(face)}:${isEditing ? "editing" : ""}:${attrs["data-invalid"] ?? ""}`,
      destroy: (node) => {
        if (!avatarPortals || !(node instanceof HTMLElement)) return;
        const faceEl = node.querySelector<HTMLElement>(".app-mention-chip-avatar-face");
        if (faceEl) avatarPortals.unmount(faceEl);
      },
    },
  );
}

function draftSpans(text: string, props: MentionDecorationInputs): readonly ComposerMentionSpan[] {
  if (!text) return NO_SPANS;
  const mentions = composerMentionSpans(text, props.mentionIndex, props.currentUserIdentityId, props.busyInstances);
  const picked = (props.references ?? []).filter((reference) => text.slice(reference.start, reference.end) === reference.text &&
    !mentions.some((span) => span.start < reference.end && reference.start < span.end))
    .map(({ start, end }): ComposerMentionSpan => ({ start, end, kind: "reference" }));
  return picked.length ? [...mentions, ...picked].sort((a, b) => a.start - b.start) : mentions;
}

function chipData(span: ComposerMentionSpan): Record<string, string> {
  return {
    "data-mention": "",
    "data-start": String(span.start),
    "data-kind": span.kind,
    ...(span.invalid ? { "data-invalid": "true" } : {}),
    ...(span.interrupt ? { "data-interrupt": "true" } : {}),
  };
}

/**
 * Shared ProseMirror decorations for `@` mentions and picked `#channel`/`[[page]]`
 * references. Reuses the viewing-state `.app-mention-chip` highlight
 * (`MENTION_CHIP_CLASS`) together with a leading avatar widget (`side: 1`)
 * seamlessly joined to the pill's left cap so Read and Edit mode match visually.
 */
export function buildMentionSpanDecorations(
  doc: EditorState["doc"],
  text: string,
  posOf: (offset: number) => number,
  inputs: MentionDecorationInputs,
  editing: ReadonlyArray<{ start: number; end: number }> = [],
  excluded: ReadonlyArray<{ start: number; end: number }> = [],
  avatarPortals?: MentionAvatarPortalTarget,
): DecorationSet {
  const decorations: Decoration[] = [];
  const covered = new Set<number>();
  const editingIndexOf = (start: number, end: number) =>
    editing.findIndex((range) => range.start < end && start < range.end);
  const isExcluded = (start: number, end: number) =>
    excluded.some((range) => range.start < end && start < range.end);
  const invalidClass = "data-[invalid=true]:[--chip-ink:var(--destructive)] data-[invalid=true]:bg-[color-mix(in_oklab,var(--chip-ink)_var(--chip-fill,14%),transparent)] data-[invalid=true]:text-[var(--chip-ink)]";
  for (const span of draftSpans(text, inputs)) {
    const data = chipData(span);
    if (span.kind === "reference") {
      const from = posOf(span.start);
      const to = posOf(span.end);
      if (to > from) {
        decorations.push(Decoration.inline(from, to, { nodeName: "span", class: PAGE_REFERENCE_CHIP_CLASS, ...data }));
      }
      continue;
    }
    if (isExcluded(span.start, span.end)) {
      continue;
    }
    const face: FaceOf | undefined = span.face
      ?? (span.kind === "summon"
        ? { kind: "system", name: "auto" }
        : span.interrupt
          ? { kind: "system", name: "all" }
          : undefined);
    const base = span.kind === "summon"
      ? `${MENTION_CHIP_BASE_CLASS} ${SUMMON_TEXT_CLASS} font-semibold`
      : MENTION_CHIP_CLASS;
    const chip = span.self ? `${base} ${MENTION_CHIP_SELF_CLASS} ${invalidClass}` : `${base} ${invalidClass}`;
    const editingIndex = editingIndexOf(span.start, span.end);
    if (editingIndex >= 0) {
      if (covered.has(editingIndex)) continue;
      const range = editing[editingIndex]!;
      covered.add(editingIndex);
      const startOffset = Math.min(span.start, range.start);
      const from = posOf(startOffset);
      const to = posOf(Math.max(span.end, range.end));
      if (to <= from) continue;
      const leadAttrs: Record<string, string> = span.invalid ? { "data-invalid": "true" } : {};
      if (face) {
        decorations.push(mentionAvatarLeadDecoration(
          from,
          face,
          `edit:${startOffset}`,
          mentionLeadClass({ self: span.self, isSummon: span.kind === "summon", isEditing: true, invalidClass }),
          leadAttrs,
          true,
          avatarPortals,
        ));
      }
      decorations.push(Decoration.inline(from, to, {
        nodeName: "span",
        class: face ? `${chip} ${COMMAND_EDITING_JOINED_CLASS}` : `${chip} ${COMMAND_EDITING_CLASS}`,
        ...data,
        "data-command-state": "editing",
      }));
      continue;
    }
    const from = posOf(span.start);
    const to = posOf(span.end);
    if (to <= from) continue;
    if (face) {
      decorations.push(mentionAvatarLeadDecoration(
        from,
        face,
        `span:${span.start}`,
        mentionLeadClass({ self: span.self, isSummon: span.kind === "summon", isEditing: false, invalidClass }),
        span.invalid ? { "data-invalid": "true" } : {},
        false,
        avatarPortals,
      ));
    }
    decorations.push(Decoration.inline(from, to, {
      nodeName: "span",
      class: face ? `${chip} ${MENTION_CHIP_JOINED_CLASS}` : chip,
      ...data,
    }));
  }
  editing.forEach((range, index) => {
    if (covered.has(index)) return;
    const from = posOf(range.start);
    const to = posOf(range.end);
    if (to <= from) return;
    const connector = parseConnectorInvocation(text.slice(range.start, range.end));
    const face: FaceOf | undefined = connector
      ? { kind: "app", id: connector.provider, name: connector.provider }
      : undefined;
    if (face) {
      decorations.push(mentionAvatarLeadDecoration(
        from,
        face,
        `cmd:${range.start}`,
        mentionLeadClass({ isEditing: true, invalidClass }),
        {},
        true,
        avatarPortals,
      ));
    }
    decorations.push(Decoration.inline(from, to, {
      nodeName: "span",
      class: face ? `${MENTION_CHIP_CLASS} ${COMMAND_EDITING_JOINED_CLASS}` : `${MENTION_CHIP_CLASS} ${COMMAND_EDITING_CLASS}`,
      "data-command-state": "editing",
    }));
  });
  return DecorationSet.create(doc, decorations);
}
