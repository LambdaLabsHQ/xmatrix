"use client";

import type { RefObject } from "react";
import type { FaceOf } from "@xmatrix/protocol";
import {
  useLocalHumanCursorController,
  type LocalHumanCursorMeasuredCaret,
} from "./local-human-editor-cursor";

export interface LocalHumanInputCursorProps {
  /** Native `<textarea>` or `<input>` whose caret is mirrored into the unified cursor system. */
  readonly inputRef: RefObject<HTMLTextAreaElement | HTMLInputElement | null>;
  /** Positioned (`position: relative`) host wrapping the input control. */
  readonly containerRef: RefObject<HTMLElement | null>;
  /** Human display name shown in the solid `24px` pill. */
  readonly label: string;
  /** Solid collaborator ink color (matches `resolveWorkingCursorColor` / `pageAuthorColor`). */
  readonly color: string;
  /** Collaborator face rendered inside the leftmost `20px` concentric avatar circle. */
  readonly face: FaceOf;
  /** True when placeholder text is currently visible inside the empty control. */
  readonly hasPlaceholder?: boolean;
  /** False when the control is disabled or read-only. */
  readonly editable?: boolean;
  /** Concise status shown on the pill while focused (defaults to `"正在写"`). */
  readonly statusText?: string;
}

const MIRROR_STYLE_PROPS = [
  "direction",
  "boxSizing",
  "fontFamily",
  "fontSize",
  "fontWeight",
  "fontStyle",
  "fontVariant",
  "letterSpacing",
  "lineHeight",
  "textTransform",
  "textIndent",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "borderTopWidth",
  "borderRightWidth",
  "borderBottomWidth",
  "borderLeftWidth",
  "tabSize",
] as const;

function measureInputCaretBox(
  input: HTMLTextAreaElement | HTMLInputElement,
  mirror: HTMLDivElement,
  marker: HTMLSpanElement,
): LocalHumanCursorMeasuredCaret | null {
  const style = getComputedStyle(input);
  const inputRect = input.getBoundingClientRect();
  if (inputRect.width <= 0 && inputRect.height <= 0) return null;

  for (const prop of MIRROR_STYLE_PROPS) {
    mirror.style[prop] = style[prop];
  }
  const isTextarea = input.tagName === "TEXTAREA";
  mirror.style.width = `${inputRect.width}px`;
  mirror.style.whiteSpace = isTextarea ? "pre-wrap" : "pre";
  mirror.style.overflowWrap = isTextarea ? "break-word" : "normal";
  mirror.style.wordBreak = isTextarea ? "break-word" : "normal";

  const value = input.value;
  const caretIndex = Math.max(0, Math.min(value.length, input.selectionEnd ?? value.length));
  const before = value.slice(0, caretIndex);
  const after = value.slice(caretIndex);
  const nextNewline = after.indexOf("\n");
  const hasContentAfterOnLine = (nextNewline === -1 ? after.length : nextNewline) > 0;

  mirror.textContent = before;
  marker.textContent = "\u200b";
  mirror.appendChild(marker);

  const mirrorRect = mirror.getBoundingClientRect();
  const markerRect = marker.getBoundingClientRect();
  const parsedLineHeight = Number.parseFloat(style.lineHeight);
  const parsedFontSize = Number.parseFloat(style.fontSize) || 13.5;
  const lineHeight = Number.isFinite(parsedLineHeight) && parsedLineHeight > 0
    ? parsedLineHeight
    : Math.max(16, parsedFontSize * 1.45);
  const markerHeight = markerRect.height > 4 ? markerRect.height : lineHeight;

  const relLeft = markerRect.left - mirrorRect.left - input.scrollLeft;
  const relTop = markerRect.top - mirrorRect.top - input.scrollTop;
  const clampedLeft = Math.max(0, Math.min(inputRect.width, relLeft));
  const clampedTop = Math.max(0, Math.min(Math.max(0, inputRect.height - markerHeight), relTop));

  return {
    left: inputRect.left + clampedLeft,
    top: inputRect.top + clampedTop,
    bottom: inputRect.top + clampedTop + markerHeight,
    hasContentAfterOnLine,
    hasPlaceholder: value.length === 0,
  };
}

/**
 * Brings native `<textarea>` / `<input>` controls inside inline comment cards
 * into the exact same unified solid-color cursor system (`2.5px` solid bar +
 * `24px` concentric avatar pill + live status) used by `LiveBlockEditor` and
 * `PageEditor`, while keeping IME composition and touch handles 100% native.
 */
export function LocalHumanInputCursor({
  inputRef,
  containerRef,
  label,
  color,
  face,
  hasPlaceholder = false,
  editable = true,
  statusText = "正在写",
}: LocalHumanInputCursorProps) {
  return useLocalHumanCursorController({
    containerRef,
    label,
    color,
    face,
    hasPlaceholder,
    editable,
    hideFlag: false,
    initialPlacement: "above",
    typingStatusText: statusText,
    idleStatusText: statusText,
    adapterDeps: [inputRef],
    adapterFactory: () => {
      const input = inputRef.current;
      if (!input) return null;
      const ownerDoc = input.ownerDocument;
      let mirror: HTMLDivElement | null = null;
      let marker: HTMLSpanElement | null = null;
      return {
        element: input,
        isFocused: () => ownerDoc.activeElement === input,
        isEditable: () => !input.disabled && !input.readOnly,
        setup: ({ onSync }) => {
          mirror = ownerDoc.createElement("div");
          mirror.setAttribute("aria-hidden", "true");
          mirror.style.position = "fixed";
          mirror.style.top = "-9999px";
          mirror.style.left = "-9999px";
          mirror.style.visibility = "hidden";
          mirror.style.pointerEvents = "none";
          mirror.style.overflow = "hidden";
          marker = ownerDoc.createElement("span");
          ownerDoc.body.appendChild(mirror);
          input.addEventListener("keyup", onSync);
          input.addEventListener("click", onSync);
          return () => {
            input.removeEventListener("keyup", onSync);
            input.removeEventListener("click", onSync);
            mirror?.remove();
            mirror = null;
            marker = null;
          };
        },
        measureCaret: () => (mirror && marker ? measureInputCaretBox(input, mirror, marker) : null),
      };
    },
  });
}
