"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { channelEditMediaSurfaceState } from "@xmatrix/core-mbt";
import { Download, Maximize2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { directMediaLink } from "./attachment-media-type";
import { releaseMediaElement } from "./live-block-node-views";
import {
  noteMessageAttachmentVideoDimensions,
  type MessageAttachmentMediaProgress,
  type MessageAttachmentMediaStore,
} from "./message-attachment-media-store";
import {
  formatMediaDownloadProgress,
  MEDIA_DOWNLOAD_PROGRESS_BAR_CLASS,
  MEDIA_DOWNLOAD_PROGRESS_CLASS,
  MEDIA_DOWNLOAD_PROGRESS_DETAIL_CLASS,
  MEDIA_DOWNLOAD_PROGRESS_HEADING_CLASS,
  MEDIA_DOWNLOAD_PROGRESS_TRACK_CLASS,
  MEDIA_VIDEO_DOWNLOAD_LABEL,
  MESSAGE_VIDEO_ATTACHMENT_CLASS,
  messageVideoAspectStyle,
} from "./message-media-frame";

/** Uses the host browser's decoder, including Chromium in the Electron shell. */
export function MediaPlayer({ kind, src, name, poster, className, autoPlay = false, onVideoDimensions, onRecoverSource }: {
  kind: "video" | "audio";
  src: string;
  name: string;
  poster?: string;
  className?: string;
  autoPlay?: boolean;
  onVideoDimensions?: (dimensions: { width: number; height: number }) => void;
  /** Return the replacement URL, or null when the source cannot be renewed. */
  onRecoverSource?: () => Promise<string | null>;
}) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const recovery = useRef<{ time: number; playing: boolean } | null>(null);
  // React attaches the replacement before passive effects clean up. Bind the
  // decoder teardown to the precise element this ref received (React 19).
  const attachMedia = useCallback((node: HTMLMediaElement | null) => {
    if (!node) return;
    if (recovery.current) node.preload = "auto";
    if (!node.hasAttribute("src")) node.src = src;
    return () => releaseMediaElement(node);
  }, [src]);
  if (failedSource === src) {
    return <span role="status" className="flex h-full min-h-16 items-center justify-center bg-muted p-3 text-sm text-muted-foreground">
      This media could not be played. Download it or open the original link.
    </span>;
  }
  const handleError = (event: React.SyntheticEvent<HTMLMediaElement>) => {
    // An unsupported codec won't benefit from a new ticket on every error.
    if (!onRecoverSource || recovery.current) {
      setFailedSource(src);
      return;
    }
    const media = event.currentTarget;
    recovery.current = { time: media.currentTime, playing: !media.paused };
    void onRecoverSource().then((replacement) => {
      if (!replacement) setFailedSource(src);
      // Two requests within the same second can yield the same signed URL.
      else if (replacement === src && media.isConnected) media.load();
    }, () => setFailedSource(src));
  };
  const restoreResumeTime = (media: HTMLMediaElement) => {
    const resume = recovery.current;
    if (!resume) return;
    if (resume.time > 0 && (!Number.isFinite(media.duration) || resume.time < media.duration)) {
      try {
        media.currentTime = resume.time;
      } catch {
        // Some streams do not yet expose seekable ranges.
      }
    }
    if (resume.playing) void media.play().catch(() => { /* Native controls remain available. */ });
  };
  const coarseMobile = typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches ?? false);
  const props = {
    src,
    controls: true,
    // Defer mobile preloading only when a poster already paints the frame; without a poster
    // (raw videos or explicit Preview media clicks), load metadata so dimensions and errors resolve.
    preload: autoPlay ? "auto" : kind === "video" && coarseMobile && Boolean(poster) ? "none" : "metadata",
    autoPlay,
    "aria-label": name,
    onError: handleError,
    onPlaying: () => { recovery.current = null; },
  };
  return kind === "video"
    ? <video
        key={src}
        ref={attachMedia}
        {...props}
        poster={poster}
        playsInline
        className={className}
        onLoadedMetadata={(event) => {
          restoreResumeTime(event.currentTarget);
          if (onVideoDimensions) {
            const { videoWidth, videoHeight } = event.currentTarget;
            if (videoWidth > 0 && videoHeight > 0) {
              onVideoDimensions({ width: videoWidth, height: videoHeight });
            }
          }
        }}
      />
    : <audio
        key={src}
        ref={attachMedia}
        {...props}
        className="w-full"
        onLoadedMetadata={(event) => restoreResumeTime(event.currentTarget)}
      />;
}

function positiveDimension(value: number | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}

/**
 * Inline message video player that respects the video's original aspect ratio
 * using stored attachment metadata first and decoded video metadata once loaded.
 */
export function MessageVideoAttachment({
  name,
  source,
  poster,
  width,
  height,
  mediaLoadFailed,
  mediaProgress,
  mediaStore,
  onOpen,
  onDownload,
  onRecoverSource,
  unavailable,
  uploadOverlay,
}: {
  name: string;
  source: string;
  poster?: string;
  width?: number;
  height?: number;
  mediaLoadFailed: boolean;
  mediaProgress?: MessageAttachmentMediaProgress;
  mediaStore: MessageAttachmentMediaStore;
  onOpen: () => void;
  onDownload: () => void;
  onRecoverSource?: () => Promise<string | null>;
  unavailable: ReactNode;
  uploadOverlay?: ReactNode;
}) {
  const [measured, setMeasured] = useState<{ src: string; width: number; height: number } | null>(null);
  const storedDimensions = source ? mediaStore.videoDimensions.get(source) : undefined;
  const activeMeasured = measured && measured.src === source ? measured : storedDimensions;
  const resolvedWidth = positiveDimension(activeMeasured?.width) ?? positiveDimension(width);
  const resolvedHeight = positiveDimension(activeMeasured?.height) ?? positiveDimension(height);
  const style = messageVideoAspectStyle(resolvedWidth, resolvedHeight);
  const surfaceState = channelEditMediaSurfaceState(false, true, true, Boolean(source), mediaLoadFailed);

  return (
    <div
      data-inline-edit-bypass="true"
      className={MESSAGE_VIDEO_ATTACHMENT_CLASS}
      style={style}
    >
      {surfaceState === "media" ? (
        <MediaPlayer
          kind="video"
          name={name}
          src={source}
          poster={poster}
          className="absolute inset-0 h-full w-full bg-black object-contain"
          onRecoverSource={onRecoverSource}
          onVideoDimensions={(dimensions) => {
            noteMessageAttachmentVideoDimensions(mediaStore, source, dimensions);
            if (
              positiveDimension(width) === dimensions.width &&
              positiveDimension(height) === dimensions.height &&
              (!measured || measured.src !== source)
            ) {
              return;
            }
            setMeasured((current) =>
              current?.src === source &&
              current.width === dimensions.width &&
              current.height === dimensions.height
                ? current
                : { src: source, ...dimensions }
            );
          }}
        />
      ) : surfaceState === "unavailable" ? (
        unavailable
      ) : (
        <MediaDownloadProgress
          label={mediaProgress ? MEDIA_VIDEO_DOWNLOAD_LABEL : "Loading video"}
          progress={mediaProgress}
          className="absolute inset-0 text-white/90"
        />
      )}
      {uploadOverlay}
      <button
        type="button"
        aria-label={`Open ${name}`}
        onClick={(event) => {
          event.currentTarget.parentElement?.querySelector("video")?.pause();
          onOpen();
        }}
        className="absolute left-2 top-2 z-10 flex size-9 items-center justify-center rounded-full bg-black/65 text-white shadow-lg transition hover:bg-black/80"
      >
        <Maximize2 className="size-4.5" />
      </button>
      {source && (
        <button
          type="button"
          title={`Download ${name}`}
          aria-label={`Download ${name}`}
          onClick={onDownload}
          className="absolute right-2 top-2 z-10 flex size-9 items-center justify-center rounded-full bg-black/65 text-white shadow-lg transition hover:bg-black/80"
        >
          <Download className="size-4.5" />
        </button>
      )}
    </div>
  );
}

/** External media is contacted only when the reader explicitly opens its preview. */
export function MediaLink({ href, children }: { href: string; children: ReactNode }) {
  const [openedHref, setOpenedHref] = useState<string | null>(null);
  const opened = openedHref === href;
  const kind = directMediaLink(href);
  return <span className="inline-block max-w-full align-top">
    <a href={href} target="_blank" rel="noreferrer" className="font-medium text-primary underline underline-offset-2">{children}</a>
    {kind && <>
      <button type="button" className="ml-2 text-xs text-primary underline" aria-expanded={opened} onClick={() => setOpenedHref(opened ? null : href)}>
        {opened ? "Close media" : "Preview media"}
      </button>
      {opened && <span className="mt-2 block max-w-full">
        <MediaPlayer kind={kind} src={href} name="Linked media" className="max-h-[28rem] max-w-full bg-black object-contain" />
      </span>}
    </>}
  </span>;
}

/**
 * Media whose body is still downloading. Shows how far along it is so a large
 * video reads as on its way rather than as a frozen black box.
 */
export function MediaDownloadProgress({ label, progress, className }: {
  label: string;
  progress?: MessageAttachmentMediaProgress;
  className?: string;
}) {
  const { heading, percent, detail } = formatMediaDownloadProgress(label, progress);
  return <span
    role="progressbar"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={percent ?? undefined}
    aria-valuetext={detail}
    className={cn(MEDIA_DOWNLOAD_PROGRESS_CLASS, className)}
  >
    <span className={MEDIA_DOWNLOAD_PROGRESS_HEADING_CLASS}>{heading}</span>
    <span className={MEDIA_DOWNLOAD_PROGRESS_TRACK_CLASS}>
      <span
        className={MEDIA_DOWNLOAD_PROGRESS_BAR_CLASS}
        data-indeterminate={percent === null || undefined}
        style={percent === null ? undefined : { width: `${percent}%` }}
      />
    </span>
    {detail && <span className={MEDIA_DOWNLOAD_PROGRESS_DETAIL_CLASS}>{detail}</span>}
  </span>;
}
