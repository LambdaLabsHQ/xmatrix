"use client";

import { Fragment } from "react";
import { cn } from "@/lib/utils";
import {
  DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME,
  DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME,
  DOCUMENT_COLUMN_CLASS_NAME,
  MESSAGE_COLUMN_CLASS_NAME,
  MESSAGE_ROW_CLASS_NAME,
  RICH_MESSAGE_CLASS_NAME,
  RICH_MESSAGE_PARAGRAPH_CLASS_NAME,
  TAIL_ATTACHMENT_ROW_CLASS_NAME,
  TIMELINE_TOP_PADDING_CLASS_NAME,
} from "./row-frames";

const SHORT_HISTORY_MESSAGE_COUNT = 4;
const MESSAGE_SKELETON_ROWS: ReadonlyArray<ReadonlyArray<string>> = [
  ["62%"], ["94%", "88%", "41%"], ["36%"], ["90%", "57%"], ["48%"], ["96%", "91%", "84%", "33%"],
  ["71%"], ["92%", "64%"], ["28%"], ["95%", "89%", "52%"], ["58%"], ["93%", "46%"], ["39%"], ["86%"],
];
const OLDER_MESSAGE_SKELETON_ROWS: ReadonlyArray<ReadonlyArray<string>> = [
  ["78%", "52%"], ["92%", "84%", "44%"], ["64%"],
];

function renderMessageSkeletonRows(
  rows: ReadonlyArray<ReadonlyArray<string>>,
  compactLayout: boolean,
  inPageMargin = false,
) {
  const frameClassName = compactLayout
    ? "app-message-row group relative block px-5"
    : inPageMargin
      ? MESSAGE_ROW_CLASS_NAME
      : cn(DOCUMENT_COLUMN_CLASS_NAME, MESSAGE_ROW_CLASS_NAME);
  return rows.map((lines, index) => (
    <div key={index} className={cn(frameClassName, DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME, "app-message-skeleton-row")} aria-hidden="true">
      <div className={MESSAGE_COLUMN_CLASS_NAME}>
        <div className={RICH_MESSAGE_CLASS_NAME}>
          <p className={RICH_MESSAGE_PARAGRAPH_CLASS_NAME}>
            {lines.map((width, line) => (
              <Fragment key={line}>{line > 0 && <br />}<span className="app-skeleton-bar app-message-skeleton-line" style={{ width }} /></Fragment>
            ))}
          </p>
        </div>
      </div>
    </div>
  ));
}

export function OlderMessagesSkeleton({
  compactLayout = false,
  inPageMargin = false,
}: {
  compactLayout?: boolean;
  inPageMargin?: boolean;
}) {
  return (
    <div
      data-testid="older-history-loader"
      className="pointer-events-none"
      role="status"
      aria-label="Loading older messages"
    >
      {renderMessageSkeletonRows(OLDER_MESSAGE_SKELETON_ROWS, compactLayout, inPageMargin)}
    </div>
  );
}

export function MessageTimelineSkeleton({
  messageCount,
  compactLayout = false,
  reserveDesktopTail = false,
}: {
  messageCount?: number;
  compactLayout?: boolean;
  /** Reserve the same click-to-write tail spacer as desktop MessageTimeline so full-screen histories land without a 96px jump. */
  reserveDesktopTail?: boolean;
}) {
  const known = Number.isSafeInteger(messageCount) && (messageCount || 0) > 0 ? messageCount : undefined;
  const short = known !== undefined && known <= SHORT_HISTORY_MESSAGE_COUNT;
  const rows = short ? MESSAGE_SKELETON_ROWS.slice(-(known ?? 0)) : MESSAGE_SKELETON_ROWS;
  return (
    <div
      className={cn(
        "app-message-timeline-skeleton pointer-events-none flex h-full flex-col justify-end overflow-hidden [&>.app-message-skeleton-row]:flex-none",
        short ? cn("app-message-timeline-skeleton-short justify-start", !compactLayout && TIMELINE_TOP_PADDING_CLASS_NAME) : "pt-0!",
      )}
      role="status"
      aria-label={known ? `Loading history for ${known.toLocaleString()} messages` : "Loading messages"}
    >
      {renderMessageSkeletonRows(rows, compactLayout)}
      {reserveDesktopTail && !short && (
        <>
          {/* Phones keep the empty document editor above the end spacer. */}
          <div aria-hidden="true" className={cn("shrink-0 md:hidden", DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME)}>
            <div className={RICH_MESSAGE_CLASS_NAME}><br /></div>
            <div className={TAIL_ATTACHMENT_ROW_CLASS_NAME} />
          </div>
          <div aria-hidden="true" className={cn("shrink-0", DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME)} />
        </>
      )}
    </div>
  );
}
