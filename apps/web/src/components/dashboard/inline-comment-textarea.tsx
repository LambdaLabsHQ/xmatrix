"use client";

import {
  useContext, useImperativeHandle, useLayoutEffect, useRef, useState,
  type ComponentProps, type Ref, type RefObject,
} from "react";
import { DocumentCompletionPortal } from "@/components/document/document-completion-portal";
import {
  handleComposerTextareaKeyDown, useComposerCompletion, type ComposerCompletionApi,
} from "./composer-completion";
import { DocumentComposeContext } from "./document-block-controls";
import {
  computeCaretPopoverPosition, subscribeViewportReposition, type CaretPopoverPosition,
} from "./live-block-completion-position";
import { useChannelForComposer } from "./realtime-channels";

type CommentDraft = {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onText: (text: string) => void;
};

// Only the focused input subscribes to live instances and the Space's catalogs.
// The native textarea keeps ownership of IME, paste, selection and the typing cursor.
function CommentCompletion({ inputRef, value, onText, ref }: CommentDraft & {
  ref: Ref<ComposerCompletionApi>;
}) {
  const context = useContext(DocumentComposeContext)?.completion;
  const channel = useChannelForComposer(context?.channel ?? null);
  const completion = useComposerCompletion({
    fieldRef: inputRef,
    draft: value,
    onDraftChange: onText,
    channel,
    space: context?.space ?? null,
    token: context?.token ?? null,
    workspaces: context?.workspaces ?? [],
    localContext: context?.localContext,
    instanceTargetScope: context?.instanceTargetScope,
    enabled: Boolean(context?.enabled && channel),
    panelPlacement: "popover",
    allowSlashCommands: false,
    allowReferences: false,
    onConfigureAppConnector: () => {
      if (context?.space) context.onOpenAppsForSpace?.(context.space.id);
    },
    onEditHarnessProfile: context?.onEditHarnessProfile,
  });
  useImperativeHandle(ref, () => completion);
  const { syncCursor, isCompletionOpen } = completion;
  useLayoutEffect(() => {
    const field = inputRef.current;
    if (!field) return;
    // Touch handles can move the caret without a keystroke or a React select event.
    const sync = () => syncCursor(field);
    sync();
    field.addEventListener("selectionchange", sync);
    return () => field.removeEventListener("selectionchange", sync);
  }, [inputRef, syncCursor]);

  const [position, setPosition] = useState<CaretPopoverPosition | null>(null);
  useLayoutEffect(() => {
    const field = inputRef.current;
    if (!field || !isCompletionOpen) return;
    const reposition = () => setPosition(computeCaretPopoverPosition(
      field.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight },
    ));
    reposition();
    const observer = new ResizeObserver(reposition);
    observer.observe(field);
    const unsubscribe = subscribeViewportReposition(reposition);
    return () => {
      observer.disconnect();
      unsubscribe();
    };
  }, [inputRef, isCompletionOpen]);

  if (!isCompletionOpen) return null;
  return (
    <DocumentCompletionPortal
      position={position}
      fallbackClassName="absolute left-0 top-full z-40 mt-1.5 w-full"
      testId="comment-mention-menu"
      liveBlockMarker
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => event.stopPropagation()}
    >
      {completion.renderOverlays()}
    </DocumentCompletionPortal>
  );
}

export function InlineCommentTextarea({
  inputRef, value, onText, onSubmit, onCancel, onFocus, onBlur, ...props
}: CommentDraft & Pick<ComponentProps<"textarea">, "placeholder" | "rows" | "disabled" | "onPaste" | "onFocus" | "onBlur"> & {
  onSubmit: () => void;
  onCancel?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const completion = useRef<ComposerCompletionApi | null>(null);
  useLayoutEffect(() => {
    const field = inputRef.current;
    if (!field) return;
    field.style.height = "auto";
    if (value) field.style.height = `${Math.min(field.scrollHeight, field.rows === 1 ? 140 : 180)}px`;
  }, [inputRef, value]);

  return (
    <>
      <textarea
        {...props}
        ref={inputRef}
        value={value}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        onSelect={(event) => completion.current?.syncCursor(event.currentTarget)}
        onChange={(event) => {
          completion.current?.syncCursor(event.currentTarget);
          onText(event.currentTarget.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.shiftKey) return;
          if (handleComposerTextareaKeyDown(event, {
            handleCompletionKeyDown: (key) => completion.current?.handleCompletionKeyDown(key) ?? false,
            onSend: onSubmit,
            onEscape: onCancel,
          })) event.stopPropagation();
        }}
        className="min-w-0 flex-1 resize-none bg-transparent text-[16px] leading-[1.55] text-foreground caret-current placeholder:text-muted-foreground/70 focus:outline-none md:text-[13.5px]"
      />
      {focused && !props.disabled && (
        <CommentCompletion ref={completion} inputRef={inputRef} value={value} onText={onText} />
      )}
    </>
  );
}
