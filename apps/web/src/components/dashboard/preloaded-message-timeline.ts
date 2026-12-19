import type { ComponentType } from "react";
import { createModulePreloader } from "@/web/dynamic";
import type { MessageTimeline as MessageTimelineComponent } from "./workspace-message-timeline";

type TimelineComponentType = typeof MessageTimelineComponent extends ComponentType<infer P>
  ? ComponentType<P>
  : never;

const timelinePreloader = createModulePreloader<TimelineComponentType>(() =>
  import("./workspace-message-timeline").then((mod) => mod.MessageTimeline as unknown as TimelineComponentType),
);

export function getPreloadedMessageTimeline(): TimelineComponentType | null {
  return timelinePreloader.current();
}

export function preloadMessageTimeline(): Promise<TimelineComponentType> {
  return timelinePreloader.preload();
}
