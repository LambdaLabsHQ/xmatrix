"use client";

import type { ComponentProps, ComponentType, ReactNode } from "react";
import { useMemo, useSyncExternalStore } from "react";
import type { ChannelSnapshot } from "@xmatrix/protocol";
import { useConversationPages } from "@/components/pages/conversation-page-cards";
import { DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME, RICH_MESSAGE_CLASS_NAME } from "./row-frames";
import type { MessageTimeline, TimelineItem } from "./workspace-message-timeline";

type MessageTimelineProps = ComponentProps<typeof MessageTimeline>;

export interface FastChannelSwitchSnapshot {
  readonly channel: ChannelSnapshot;
  readonly timeline: TimelineItem[];
  readonly hasOlderMessages: boolean;
  readonly openingFrameVersion: NonNullable<MessageTimelineProps["openingFrameVersion"]>;
  readonly openingJumpTarget?: MessageTimelineProps["openingJumpTarget"];
}

export interface FastChannelSwitchStore {
  readonly subscribe: (listener: () => void) => () => void;
  readonly getSnapshot: () => FastChannelSwitchSnapshot | null;
  readonly stage: (next: FastChannelSwitchSnapshot, commitShell: () => void) => void;
  readonly flush: () => void;
  readonly cancel: () => void;
}

export function createFastChannelSwitchStore(): FastChannelSwitchStore {
  let current: FastChannelSwitchSnapshot | null = null;
  let pendingCommit: (() => void) | null = null;
  let rafId = 0;
  let timerId = 0;
  let postPaintChannel: MessageChannel | null = null;
  const listeners = new Set<() => void>();

  const clearScheduled = () => {
    if (postPaintChannel) {
      postPaintChannel.port1.onmessage = null;
      postPaintChannel.port1.close();
      postPaintChannel.port2.close();
      postPaintChannel = null;
    }
    if (typeof window === "undefined") return;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (timerId) {
      window.clearTimeout(timerId);
      timerId = 0;
    }
  };

  const notify = () => {
    for (const listener of listeners) listener();
  };

  const flush = () => {
    clearScheduled();
    if (!current && !pendingCommit) return;
    const commit = pendingCommit;
    current = null;
    pendingCommit = null;
    commit?.();
    notify();
  };

  const cancel = () => {
    clearScheduled();
    if (!current && !pendingCommit) return;
    current = null;
    pendingCommit = null;
    notify();
  };

  const stage = (next: FastChannelSwitchSnapshot, commitShell: () => void) => {
    clearScheduled();
    current = next;
    pendingCommit = commitShell;
    if (typeof document !== "undefined") {
      const targetId = next.channel.id;
      for (const activeEl of document.querySelectorAll<HTMLElement>("[data-channel-row-id].app-channel-row-active")) {
        if (activeEl.dataset.channelRowId !== targetId) {
          activeEl.classList.remove("app-channel-row-active");
        }
      }
    }
    notify();
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      const win = window;
      rafId = win.requestAnimationFrame(() => {
        rafId = 0;
        if (!current && !pendingCommit) return;
        if (typeof MessageChannel === "function") {
          const painted = new MessageChannel();
          postPaintChannel = painted;
          painted.port1.onmessage = () => {
            if (postPaintChannel !== painted) return;
            painted.port1.close();
            painted.port2.close();
            postPaintChannel = null;
            timerId = win.setTimeout(() => {
              timerId = 0;
              flush();
            }, 0);
          };
          painted.port2.postMessage(null);
        } else {
          timerId = win.setTimeout(() => {
            timerId = 0;
            flush();
          }, 0);
        }
      });
    } else {
      flush();
    }
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => current,
    stage,
    flush,
    cancel,
  };
}

// Staging excludes saved drafts. Reserve exactly the empty editor's prose
// line and row padding until the shell can mount the target's real editor.
// Never bind the previous Channel's composer during this first paint.
function renderEmptyTailLine() {
  return (
    <div aria-hidden="true" className={DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME}>
      <div className={RICH_MESSAGE_CLASS_NAME}><br /></div>
    </div>
  );
}

export function FastConversationSwitchBoundary({
  TimelineComponent,
  store,
  renderPreviewHeaderSlot,
  timelineProps,
}: {
  readonly TimelineComponent: ComponentType<MessageTimelineProps>;
  readonly store: FastChannelSwitchStore;
  readonly renderPreviewHeaderSlot?: (channelId: string) => ReactNode;
  readonly timelineProps: MessageTimelineProps;
}) {
  const staged = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const activePreview = staged && staged.channel.id !== timelineProps.channel?.id ? staged : null;

  const { ready: previewLinkedPages, pending: previewPendingPages } = useConversationPages({
    spaceId: activePreview ? activePreview.channel.spaceId : "",
    conversationId: activePreview ? activePreview.channel.id : "",
    token: activePreview ? timelineProps.token : null,
  });

  const previewDocumentHeaderSlot = useMemo(() => {
    if (!activePreview || timelineProps.compactLayout || !renderPreviewHeaderSlot) {
      return undefined;
    }
    return renderPreviewHeaderSlot(activePreview.channel.id);
  }, [activePreview, renderPreviewHeaderSlot, timelineProps.compactLayout]);

  if (!activePreview) {
    return <TimelineComponent {...timelineProps} />;
  }

  return (
    <TimelineComponent
      {...timelineProps}
      channel={activePreview.channel}
      isJoined
      provisional={false}
      loading={false}
      openingFrameVersion={activePreview.openingFrameVersion}
      openingJumpTarget={activePreview.openingJumpTarget}
      highlightMessageId={undefined}
      timeline={activePreview.timeline}
      hasOlderMessages={activePreview.hasOlderMessages}
      // Until the shell commits, pagination callbacks still target the
      // departing Flow. Resume the opening fill once they belong to this one.
      olderLoading={activePreview.hasOlderMessages}
      olderLoadFailed={false}
      error={null}
      threadRootMessage={undefined}
      threadRootChannel={undefined}
      documentHeaderSlot={previewDocumentHeaderSlot}
      pendingMemoryPages={previewPendingPages}
      linkedMemoryPages={previewLinkedPages}
      draftChannelMode={false}
      channelCreating={false}
      renderTailSlot={timelineProps.desktopDocumentFlow ? renderEmptyTailLine : undefined}
    />
  );
}
