"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { baseKeymap, splitBlock } from "prosemirror-commands";
import { keymap } from "prosemirror-keymap";
import { EditorState, Selection, TextSelection, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, EditorView } from "prosemirror-view";
import { parseConnectorInvocation, type FaceOf } from "@xmatrix/protocol";
import { recommitFocusedSelection } from "@/lib/recommit-focused-selection";
import { composerHintParts, useComposerHint } from "./composer-hints";
import {
  composerDocFromText,
  composerOffsetOf,
  composerPosOf,
  composerSchema,
  composerTextOf,
  composerTextOfFragment,
} from "./composer-editor-text";
import {
  faceIdentityKey,
  MENTION_CHIP_AVATAR_CLASS,
  MENTION_CHIP_AVATAR_FACE_CLASS,
  MENTION_CHIP_CLASS,
  MENTION_CHIP_SELF_CLASS,
  MentionChipFace,
  populateStaticMentionChipFace,
} from "./mention-chip-face";
import { PAGE_REFERENCE_CHIP_CLASS } from "./page-reference-chip";
import { composerBlocks } from "./composer-blocks";
import { composerMentionSpans, type BusyMentionInstance, type ComposerMentionSpan, type MentionReadIndex } from "./mention-read-state";

/**
 * The composer's text field, as the rest of the composer reads it: the draft
 * text and a selection in draft offsets. It stands where the textarea stood,
 * so completion, paste and focus code keep working in text terms.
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

/** The parts of a key press the composer's handlers read; a React keyboard event has them too. */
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

export interface ComposerEditorProps {
  value: string;
  /** Identifies which channel/draft this editor is editing; switching clears the undo stack. */
  draftKey?: string;
  fieldRef: RefObject<ComposerField | null>;
  ariaLabel: string;
  className: string;
  disabled?: boolean;
  /** Faint words shown where the text would start while the draft is empty. */
  hint?: string;
  /** Rotating trigger hint rendered by a leaf component so the 4s timer never re-renders the editor. */
  rotatingHint?: { active: boolean; commands: boolean; channels: boolean };
  /** The Channel's member index; the same one the timeline resolves chips with. */
  mentionIndex: MentionReadIndex | null;
  /** Live busy Instances in this Channel, so addressing one warns that it interrupts the turn. */
  busyInstances?: readonly BusyMentionInstance[];
  currentUserIdentityId?: string;
  /** Picked channel and page references, drawn like the chips they send as. */
  references?: ReadonlyArray<{ start: number; end: number; text: string }>;
  autoFocus?: boolean;
  onChange: (value: string, field: ComposerField) => void;
  /** The caret moved without the text changing. */
  onSelect?: (field: ComposerField) => void;
  onKeyDown?: (event: ComposerKeyEvent, field: ComposerField) => void;
  onBeforeInput?: (event: InputEvent, field: ComposerField) => void;
  onCompositionStart?: (field: ComposerField) => void;
  onCompositionEnd?: (field: ComposerField) => void;
  onFocus?: (field: ComposerField) => void;
  onBlur?: (field: ComposerField) => void;
  onTouchStart?: (field: ComposerField) => void;
  onPointerDown?: (event: PointerEvent, field: ComposerField) => void;
  onPointerUp?: (event: PointerEvent, field: ComposerField) => void;
  onClick?: (field: ComposerField) => void;
  onPaste?: (event: ClipboardEvent, field: ComposerField) => void;
  /** A picture of the draft as the composer draws its attachment: preview, upload, quality and removal. */
  renderPicture?: (ref: string) => ReactNode;
}

const NO_SPANS: readonly ComposerMentionSpan[] = [];
const UNDO_GROUP_MS = 600;
/** After compositionend, ProseMirror reads the composed text in on a short timer of its own. */
const COMPOSITION_SETTLE_MS = 50;

/**
 * The composer's editor. The draft text is the source: each line is a
 * paragraph, and the mentions in it are drawn with the sent message's own chip
 * (face, then `@name`, in one pill) as decorations over text that stays
 * editable. Nothing but text is ever stored, so a draft sends, saves and
 * completes exactly as it did in the textarea.
 */
export function ComposerEditor(props: ComposerEditorProps) {
  const propsRef = useRef(props);
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const historyRef = useRef<TextHistory | null>(null);
  const [portals] = useState(() => new PortalRegistry());
  const portalEntries = useSyncExternalStore(portals.subscribe, portals.snapshot, portals.snapshot);

  // First of the effects, so the view and the ones below read this render's props.
  useLayoutEffect(() => {
    propsRef.current = props;
  });
  // The props the chips are drawn from. While an IME composes, redrawing a chip or its badge beside the words being
  // composed broke the composition off, so they stay as drawn until it ends (the text itself is always current).
  const drawnRef = useRef(props);
  // External `props.value` updates that arrive mid-composition are deferred until
  // ProseMirror finishes settling so we never wipe an active IME/dictation session.
  const pendingExternalValueRef = useRef<string | null>(null);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const history = new TextHistory();
    historyRef.current = history;
    let reporting = true;
    let placeCaret = () => {};
    const fieldRef = propsRef.current.fieldRef;
    const decorationsFor = spanDecorations(drawnRef, {
      mount: (element, face) => portals.add({
        key: `face\u0000${faceIdentityKey(face)}\u0000${Math.random()}`,
        element,
        target: { kind: "face", face },
      }),
      unmount: (element) => portals.remove(element),
    });
    // The view leaves composing only after compositionend, once it has read the composed text in.
    let redrawAfterComposition = 0;
    const redrawWhenComposed = () => {
      window.clearTimeout(redrawAfterComposition);
      redrawAfterComposition = window.setTimeout(() => {
        if (view.composing) return;
        const pendingExternal = pendingExternalValueRef.current;
        pendingExternalValueRef.current = null;
        if (
          pendingExternal !== null
          && pendingExternal === propsRef.current.value
          && composerTextOf(view.state.doc) !== pendingExternal
        ) {
          setText(view, pendingExternal, pendingExternal.length, pendingExternal.length, true);
        }
        if (drawnRef.current !== propsRef.current) {
          drawnRef.current = propsRef.current;
          view.setProps({});
        }
      }, COMPOSITION_SETTLE_MS);
    };
    // A draft already there when the editor mounts has the caret at its end, as one written from outside does:
    // the start of a draft may be a quote's own lines, where nothing is put.
    const openingDoc = composerDocFromText(propsRef.current.value);
    const view: EditorView = new EditorView(host, {
      state: EditorState.create({
        schema: composerSchema,
        doc: openingDoc,
        selection: Selection.atEnd(openingDoc),
        plugins: [
          keymap({
            "Mod-z": () => restore(history.undo(snapshot())),
            "Mod-Shift-z": () => restore(history.redo(snapshot())),
            "Mod-y": () => restore(history.redo(snapshot())),
            "Shift-Enter": splitBlock,
          }),
          // Before the base keymap, so Backspace and Delete beside a picture row take the adjacent picture.
          composerBlocks({
            add: (element, picture) => portals.add({
              key: `picture\u0000${picture}\u0000${Math.random()}`,
              element,
              target: { kind: "picture", picture },
            }),
            remove: (element) => portals.remove(element),
          }),
          keymap(baseKeymap),
        ],
      }),
      attributes: () => attributesOf(propsRef.current),
      editable: () => !propsRef.current.disabled,
      decorations: (state) => decorationsFor(state),
      clipboardTextSerializer: (slice) => composerTextOfFragment(slice.content),
      handleKeyDown: (_view, event) => {
        const key = keyEvent(event);
        propsRef.current.onKeyDown?.(key, field);
        return key.defaultPrevented;
      },
      handlePaste: (_view, event) => {
        propsRef.current.onPaste?.(event, field);
        if (event.defaultPrevented) return true;
        const text = event.clipboardData?.getData("text/plain");
        if (!text) return false;
        replaceSelectionWithText(view, text);
        return true;
      },
      // Typed beside a chip, a space comes out of the browser as a no-break
      // space (it keeps the space from collapsing). A draft is text as typed.
      handleTextInput: (_view, from, to, text) => {
        if (!text.includes("\u00A0")) return false;
        view.dispatch(view.state.tr.insertText(text.replaceAll("\u00A0", " "), from, to));
        return true;
      },
      // Dropped files are attachments, taken by the window's drop sink as the
      // event bubbles on; the editor must not also insert whatever text they carry.
      handleDrop: (_view, event) => Boolean((event as DragEvent).dataTransfer?.types.includes("Files")),
      handleDOMEvents: {
        beforeinput: (_view, event) => {
          const input = event as InputEvent;
          if (input.inputType === "historyUndo" || input.inputType === "historyRedo") {
            event.preventDefault();
            restore(input.inputType === "historyUndo" ? history.undo(snapshot()) : history.redo(snapshot()));
            return true;
          }
          propsRef.current.onBeforeInput?.(input, field);
          return false;
        },
        compositionstart: () => {
          propsRef.current.onCompositionStart?.(field);
          return false;
        },
        compositionend: () => {
          propsRef.current.onCompositionEnd?.(field);
          redrawWhenComposed();
          return false;
        },
        focus: () => {
          recommitFocusedSelection(view.dom);
          propsRef.current.onFocus?.(field);
          return false;
        },
        blur: () => {
          propsRef.current.onBlur?.(field);
          return false;
        },
        touchstart: () => {
          propsRef.current.onTouchStart?.(field);
          return false;
        },
        pointerdown: (_view, event) => {
          propsRef.current.onPointerDown?.(event as PointerEvent, field);
          return false;
        },
        pointerup: (_view, event) => {
          propsRef.current.onPointerUp?.(event as PointerEvent, field);
          return false;
        },
        click: () => {
          propsRef.current.onClick?.(field);
          return false;
        },
        keyup: () => {
          propsRef.current.onSelect?.(field);
          return false;
        },
      },
      dispatchTransaction(transaction: Transaction) {
        const before = view.state;
        view.updateState(before.apply(transaction));
        placeCaret();
        if (transaction.docChanged) {
          if (reporting && !transaction.getMeta(EXTERNAL)) {
            history.record(snapshotOf(before));
            propsRef.current.onChange(composerTextOf(view.state.doc), field);
          }
        } else if (transaction.selectionSet && reporting) {
          propsRef.current.onSelect?.(field);
        }
      },
    });
    viewRef.current = view;

    const snapshot = () => snapshotOf(view.state);
    function restore(entry: TextSnapshot | undefined): boolean {
      if (!entry) return true;
      setText(view, entry.text, entry.start, entry.end, true);
      propsRef.current.onChange(entry.text, field);
      return true;
    }

    const field = createComposerField(
      view,
      () => Boolean(propsRef.current.disabled),
      (next) => { reporting = next; },
    );
    fieldRef.current = field;
    // The field on its element too, where tests and devtools read the draft as text.
    (view.dom as FieldElement).composerField = field;
    const caret = softCaret(view, host);
    placeCaret = caret.schedule;
    let autoFocusFrame = 0;
    if (propsRef.current.autoFocus) {
      const activeAtMount = document.activeElement;
      autoFocusFrame = window.requestAnimationFrame(() => {
        autoFocusFrame = 0;
        if (fieldRef.current !== field) return;
        const currentActive = document.activeElement;
        if (currentActive !== activeAtMount && currentActive !== view.dom && currentActive !== document.body) return;
        field.focus();
      });
    }
    return () => {
      if (autoFocusFrame) window.cancelAnimationFrame(autoFocusFrame);
      window.clearTimeout(redrawAfterComposition);
      caret.stop();
      if (historyRef.current === history) historyRef.current = null;
      if (fieldRef.current === field) fieldRef.current = null;
      viewRef.current = null;
      view.destroy();
    };
    // The view lives as long as the component; props reach it through propsRef.
  }, [portals]);

  // Undo history belongs to one channel/draft, never across a channel switch.
  useLayoutEffect(() => {
    historyRef.current?.clear();
  }, [props.draftKey]);

  // A draft written from outside (a channel's restored draft, a send that
  // cleared it, a completion pick) replaces the text and puts the caret at its
  // end, as setting a textarea's value does; a completion then places it.
  // Never overwrite mid-IME composition; defer and reconcile on compositionend.
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    if (composerTextOf(view.state.doc) === props.value) {
      pendingExternalValueRef.current = null;
      return;
    }
    if (view.composing) {
      pendingExternalValueRef.current = props.value;
      return;
    }
    pendingExternalValueRef.current = null;
    setText(view, props.value, props.value.length, props.value.length, true);
  }, [props.value]);

  // The hint is drawn over the field where the text would start, outside the
  // editable content: inside it, a select-all and type took its words along.
  const showHint = Boolean(props.hint || props.rotatingHint) && !props.value.replaceAll("\u200B", "");
  const hintRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const view = viewRef.current;
    const hint = hintRef.current;
    if (!showHint || !view || !hint) return;
    const input = view.dom;
    const place = () => {
      const style = getComputedStyle(input);
      for (const key of ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing"] as const) hint.style[key] = style[key];
      hint.style.left = `${input.offsetLeft + input.clientLeft + (parseFloat(style.paddingLeft) || 0)}px`;
      hint.style.top = `${input.offsetTop + input.clientTop + (parseFloat(style.paddingTop) || 0)}px`;
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(input);
    document.fonts?.addEventListener("loadingdone", place);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener("loadingdone", place);
    };
  }, [showHint]);

  // Anything the chips are drawn from: redraw them, unless an IME is composing (drawnRef).
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view || view.composing) return;
    drawnRef.current = propsRef.current;
    view.setProps({});
  }, [props.disabled, props.ariaLabel, props.className, props.mentionIndex, props.busyInstances, props.currentUserIdentityId,
    props.references]);

  return <div ref={hostRef} className="composer-field-host relative min-w-0 flex-1">
    {portalEntries.map((entry) => createPortal(
      entry.target.kind === "picture"
        ? (props.renderPicture?.(entry.target.picture) ?? null)
        : <MentionChipFace of={entry.target.face} />,
      entry.element,
      entry.key,
    ))}
    {showHint && (
      <span ref={hintRef} className="app-composer-hint-overlay absolute pointer-events-none select-none whitespace-pre" aria-hidden="true">
        {props.hint
          ? <ComposerHint hint={props.hint} />
          : <RotatingComposerHint
              active={Boolean(props.rotatingHint?.active)}
              commands={Boolean(props.rotatingHint?.commands)}
              channels={Boolean(props.rotatingHint?.channels)}
            />}
      </span>
    )}
  </div>;
}

const EXTERNAL = "composer-external";

type FieldElement = HTMLElement & { composerField?: ComposerField };

function attributesOf(props: ComposerEditorProps): Record<string, string> {
  return {
    class: props.className,
    role: "textbox",
    "aria-multiline": "true",
    "aria-label": props.ariaLabel,
    "data-slot": "textarea",
    ...(props.disabled ? { "aria-disabled": "true" } : {}),
    spellcheck: "true",
    autocapitalize: "sentences",
  };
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

function setText(view: EditorView, text: string, start: number, end: number, external: boolean) {
  const doc = composerDocFromText(text);
  const transaction = view.state.tr.replaceWith(0, view.state.doc.content.size, doc.content);
  const next = transaction.doc;
  transaction.setSelection(TextSelection.create(next, composerPosOf(next, start), composerPosOf(next, end)));
  if (external) transaction.setMeta(EXTERNAL, true).setMeta("addToHistory", false);
  view.dispatch(transaction);
}

/** Paste and drop carry text only: the lines become paragraphs. */
function replaceSelectionWithText(view: EditorView, text: string) {
  const lines = text.replace(/\r\n?/gu, "\n").split("\n");
  const { state } = view;
  let transaction = state.tr.insertText(lines[0] ?? "", state.selection.from, state.selection.to);
  for (const line of lines.slice(1)) {
    transaction = transaction.split(transaction.selection.from);
    if (line) transaction = transaction.insertText(line);
  }
  view.dispatch(transaction.scrollIntoView());
}

type TextSnapshot = { text: string; start: number; end: number; at: number };

function snapshotOf(state: EditorState): TextSnapshot {
  return {
    text: composerTextOf(state.doc),
    start: composerOffsetOf(state.doc, state.selection.from),
    end: composerOffsetOf(state.doc, state.selection.to),
    at: Date.now(),
  };
}

/** Undo by text, as the textarea's was: typing within a short pause is one step. */
class TextHistory {
  private done: TextSnapshot[] = [];
  private undone: TextSnapshot[] = [];

  record(before: TextSnapshot) {
    const last = this.done.at(-1);
    this.undone = [];
    if (last && before.at - last.at < UNDO_GROUP_MS) {
      last.at = before.at;
      return;
    }
    this.done.push(before);
    if (this.done.length > 200) this.done.shift();
  }

  undo(current: TextSnapshot): TextSnapshot | undefined {
    const entry = this.done.pop();
    if (entry) this.undone.push(current);
    return entry;
  }

  redo(current: TextSnapshot): TextSnapshot | undefined {
    const entry = this.undone.pop();
    if (entry) this.done.push({ ...current, at: 0 });
    return entry;
  }

  clear() {
    this.done = [];
    this.undone = [];
  }
}

/** An element a decoration drew that React fills: an inline draft picture or a mention chip avatar. */
type PortalEntry = {
  key: string;
  element: HTMLElement;
  target: { kind: "picture"; picture: string } | { kind: "face"; face: FaceOf };
};

/** The elements decorations drew that React fills: inline draft pictures. */
class PortalRegistry {
  private entries = new Map<HTMLElement, PortalEntry>();
  private listeners = new Set<() => void>();
  private current: PortalEntry[] = [];

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  snapshot = () => this.current;

  add(entry: PortalEntry) {
    this.entries.set(entry.element, entry);
    this.changed();
  }

  remove(element: HTMLElement) {
    if (this.entries.delete(element)) this.changed();
  }

  private changed() {
    this.current = [...this.entries.values()];
    // Decorations are drawn inside a view update; let React render after it.
    queueMicrotask(() => {
      for (const listener of this.listeners) listener();
    });
  }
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
  "app-command-editing bg-transparent! [border-width:1px_1px_1px_0] [border-style:dashed] [border-color:color-mix(in_oklab,var(--mention-chip-color,var(--primary))_62%,transparent)] rounded-l-none pl-0 transition-[background-color,border-color] duration-160 motion-reduce:transition-none";

const MENTION_CHIP_LEAD_BASE_CLASS =
  "app-composer-chip-lead group/mention inline py-0 pl-[0.3em] pr-0 rounded-l-[5px] align-baseline font-semibold leading-[inherit] whitespace-nowrap select-none";

const MENTION_CHIP_JOINED_CLASS = "rounded-l-none pl-0";

function mentionLeadClass(options: { self?: boolean; isEditing: boolean; invalidClass: string }): string {
  if (options.isEditing) {
    return `${MENTION_CHIP_LEAD_BASE_CLASS} bg-transparent! [border-width:1px_0_1px_1px] [border-style:dashed] [border-color:color-mix(in_oklab,var(--mention-chip-color,var(--primary))_62%,transparent)] transition-[background-color,border-color] duration-160 motion-reduce:transition-none`;
  }
  const bg = options.self
    ? "bg-[color-mix(in_oklab,var(--primary)_22%,transparent)]"
    : "bg-[color-mix(in_oklab,var(--mention-chip-color,var(--primary))_10%,transparent)]";
  return `${MENTION_CHIP_LEAD_BASE_CLASS} ${bg} ${options.invalidClass}`;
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

/**
 * Shared ProseMirror decorations for `@` mentions and picked `#channel`/`[[page]]`
 * references. Reuses the viewing-state `.app-mention-chip` highlight
 * (`MENTION_CHIP_CLASS`) together with a leading avatar widget (`side: 1`)
 * seamlessly joined to the pill's left cap so Read and Edit mode match visually.
 * Used by both `ComposerEditor` and `LiveBlockEditor`.
 *
 * `editing` lists the inline commands (`@agent k:v`, `@provider:action`) the
 * live document holds but has not landed yet: their highlight switches to the
 * editing look (`.app-command-editing`) in place, and a command with no chip
 * of its own gets the same highlight drawn over it.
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
    const chip = span.self ? `${MENTION_CHIP_CLASS} ${MENTION_CHIP_SELF_CLASS} ${invalidClass}` : `${MENTION_CHIP_CLASS} ${invalidClass}`;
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
          mentionLeadClass({ self: span.self, isEditing: true, invalidClass }),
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
        mentionLeadClass({ self: span.self, isEditing: false, invalidClass }),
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

/**
 * The chips over the draft: each mention reuses the message's `.app-mention-chip`
 * highlight with its leading avatar directly on the decorated text.
 */
function spanDecorations(drawnRef: RefObject<ComposerEditorProps>, avatarPortals?: MentionAvatarPortalTarget) {
  let cache: { text: string; inputs: unknown[]; set: DecorationSet } | null = null;
  return (state: EditorState): DecorationSet => {
    const props = drawnRef.current!;
    const text = composerTextOf(state.doc);
    const inputs = [props.mentionIndex, props.busyInstances, props.currentUserIdentityId, props.references];
    if (cache && cache.text === text && inputs.every((input, index) => input === cache!.inputs[index])) return cache.set;
    const set = buildMentionSpanDecorations(
      state.doc,
      text,
      (offset) => composerPosOf(state.doc, offset),
      props,
      [],
      [],
      avatarPortals,
    );
    cache = { text, inputs, set };
    return set;
  };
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

/** Rotating trigger hint isolated in a leaf so its 4s interval never re-renders ComposerEditor or ChannelComposer. */
function RotatingComposerHint({ active, commands, channels }: { active: boolean; commands: boolean; channels: boolean }) {
  const hint = useComposerHint(active, { commands, channels });
  return <ComposerHint hint={hint} />;
}

/** Faint words after the trigger they teach; keyed by text so each change rises in. */
function ComposerHint({ hint }: { hint: string }) {
  const parts = composerHintParts(hint);
  if (!parts) return <span data-testid="composer-hint" className="app-composer-hint ml-[0.18em] text-[color-mix(in_oklab,var(--muted-foreground)_55%,transparent)]">{hint}</span>;
  const summon = parts.trigger === "@";
  const words = (glint: boolean) => <>
    <span className={`app-composer-hint-trigger relative isolate mr-[0.1em] px-[0.28em] font-semibold text-[color-mix(in_oklab,var(--hint-ink)_75%,var(--muted-foreground))] before:content-[''] before:absolute before:-z-[1] before:inset-0 before:rounded-[0.3em] ${summon ? "[--hint-ink:oklch(0.62_0.16_285)] before:bg-[color-mix(in_oklab,var(--hint-ink)_11%,transparent)]" : "[--hint-ink:var(--primary)] before:bg-[color-mix(in_oklab,var(--hint-ink)_9%,transparent)]"}`}>
      {glint && summon && <span className="app-composer-hint-sweep absolute -z-[1] inset-0 overflow-hidden rounded-[0.3em] motion-reduce:hidden before:content-[''] before:absolute before:inset-y-0 before:left-[-168%] before:w-[240%] before:[background:linear-gradient(100deg,transparent_20%,color-mix(in_oklab,var(--hint-ink)_26%,transparent)_50%,transparent_80%)] before:animate-[composer-hint-summon_2.4s_cubic-bezier(.45,0,.25,1)_300ms_1]" aria-hidden="true" />}
      {parts.trigger}
    </span>{parts.rest}
  </>;
  return <span key={hint} className="app-composer-hint ml-[0.18em] text-[color-mix(in_oklab,var(--muted-foreground)_55%,transparent)] relative inline-block animate-[composer-hint-in_420ms_cubic-bezier(.2,.7,.2,1)_both] motion-reduce:animate-none" data-rotating="true"
    data-summon={summon ? "true" : undefined}>
    <span data-testid="composer-hint" className="app-composer-hint-sharp inline-block animate-[composer-hint-sharpen_420ms_cubic-bezier(.2,.7,.2,1)_both] motion-reduce:animate-none">{words(true)}</span>
    <span className="app-composer-hint-blur absolute inset-0 pointer-events-none opacity-0 blur-[3px] animate-[composer-hint-soften_420ms_cubic-bezier(.2,.7,.2,1)_both] motion-reduce:hidden" aria-hidden="true">{words(false)}</span>
  </span>;
}

function createComposerField(
  view: EditorView,
  isDisabled: () => boolean,
  setReporting: (reporting: boolean) => void,
): ComposerField {
  return {
    element: view.dom,
    get value() {
      return composerTextOf(view.state.doc);
    },
    set value(text: string) {
      setReporting(false);
      try {
        setText(view, text, text.length, text.length, true);
      } finally {
        setReporting(true);
      }
    },
    get selectionStart() {
      return composerOffsetOf(view.state.doc, view.state.selection.from);
    },
    get selectionEnd() {
      return composerOffsetOf(view.state.doc, view.state.selection.to);
    },
    get disabled() {
      return isDisabled();
    },
    setSelectionRange(start: number, end: number) {
      const doc = view.state.doc;
      const selection = TextSelection.create(doc, composerPosOf(doc, start), composerPosOf(doc, end));
      if (!selection.eq(view.state.selection)) {
        view.dispatch(view.state.tr.setSelection(selection).setMeta(EXTERNAL, true));
      } else if (document.activeElement === view.dom) {
        view.focus();
      }
    },
    // The view's own focus also puts the browser's caret where the state has
    // it; a bare element focus left it where the browser last had it.
    // It never scrolls, as callers here ask.
    focus() {
      view.focus();
    },
    blur() {
      view.dom.blur();
    },
  };
}

/**
 * Draw the caret as a soft bar (globals.css, .app-composer-caret) and hide the
 * native one. It stands where the native caret would and restarts its fade on
 * every move. IME composition and touch screens keep the native caret: the
 * composition's own underline and the system's handles follow it.
 */
function softCaret(view: EditorView, host: HTMLElement): { place: () => void; schedule: () => void; stop: () => void } {
  if (!window.matchMedia("(pointer: fine)").matches) return { place: () => {}, schedule: () => {}, stop: () => {} };
  const input = view.dom;
  const caret = document.createElement("span");
  caret.className = "app-composer-caret absolute left-0 top-0 w-[2px] rounded-full bg-[color-mix(in_oklab,var(--primary)_78%,transparent)] animate-[composer-caret-blink_1.1s_ease-in-out_500ms_infinite] motion-reduce:animate-none [&[hidden]]:hidden";
  caret.hidden = true;
  caret.setAttribute("aria-hidden", "true");
  host.appendChild(caret);
  let composing = false;
  let at = "";
  const place = () => {
    const { selection } = view.state;
    const show = document.activeElement === input && !composing && view.editable && selection.empty;
    const wantSoftCaret = composing ? "false" : "true";
    if (input.dataset.softCaret !== wantSoftCaret) input.dataset.softCaret = wantSoftCaret;
    let box: { left: number; top: number; bottom: number } | undefined;
    if (show) {
      try {
        box = view.coordsAtPos(selection.head);
      } catch {
        box = undefined;
      }
    }
    const wantHidden = !box;
    if (caret.hidden !== wantHidden) caret.hidden = wantHidden;
    if (!box) return;
    const hostBox = host.getBoundingClientRect();
    const scale = host.offsetWidth ? hostBox.width / host.offsetWidth || 1 : 1;
    const dpr = window.devicePixelRatio || 1;
    const height = (box.bottom - box.top) / scale;
    const left = Math.round(((box.left - hostBox.left) / scale - 1) * dpr) / dpr;
    const top = Math.round(((box.top - hostBox.top) / scale) * dpr) / dpr;
    const next = `${left}:${top}:${height}`;
    if (next === at) return;
    // A caret that just moved is solid; it starts fading only once it rests.
    if (at) for (const animation of caret.getAnimations()) if (animation instanceof CSSAnimation) animation.currentTime = 0;
    at = next;
    caret.style.height = `${height}px`;
    caret.style.transform = `translate(${left}px, ${top}px)`;
  };
  const compose = (event: CompositionEvent) => {
    composing = event.type === "compositionstart";
    place();
  };
  // Coalesce rapid transaction/key/input/selectionchange bursts into one
  // pre-paint frame so typing does not force synchronous layout twice per key.
  let frame = 0;
  const soon = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      place();
    });
  };
  place();
  document.addEventListener("selectionchange", soon);
  input.addEventListener("keydown", soon);
  input.addEventListener("mousedown", soon);
  input.addEventListener("input", soon);
  input.addEventListener("focus", place);
  input.addEventListener("blur", place);
  input.addEventListener("scroll", place);
  input.addEventListener("compositionstart", compose);
  input.addEventListener("compositionend", compose);
  const observer = new ResizeObserver(place);
  observer.observe(input);
  // Each view update schedules it for the same frame before paint.
  return { place, schedule: soon, stop: () => {
    cancelAnimationFrame(frame);
    document.removeEventListener("selectionchange", soon);
    input.removeEventListener("keydown", soon);
    input.removeEventListener("mousedown", soon);
    input.removeEventListener("input", soon);
    input.removeEventListener("focus", place);
    input.removeEventListener("blur", place);
    input.removeEventListener("scroll", place);
    input.removeEventListener("compositionstart", compose);
    input.removeEventListener("compositionend", compose);
    observer.disconnect();
    caret.remove();
    delete input.dataset.softCaret;
  } };
}
