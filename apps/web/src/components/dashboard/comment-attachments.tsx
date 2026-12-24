"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Download, Loader2, Paperclip, X } from "lucide-react";
import type { ChannelAttachment } from "@xmatrix/protocol";
import { useMountScope, useScopedEffect } from "@/lib/lifecycle/use-scope";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { cn } from "@/lib/utils";
import {
  ImageGalleryLightbox,
  isLightboxCopyImageShortcut,
  LIGHTBOX_BUTTON_CLASS,
  type GalleryImage,
} from "./attachment-lightbox";
import {
  isCommentImageAttachment,
  type CommentGalleryItem,
} from "./comment-attachment-helpers";
import { LoadingImage, MediaSkeleton } from "./content-skeleton";
import { attachmentCopyLabel } from "./timeline-view-model";
import {
  attachmentDownloadHref,
  attachmentDownloadName,
  attachmentSource,
  copyImageAttachmentToClipboard,
  useStableCallback,
} from "./workspace-shell-helpers";

export type CommentAttachmentResolver = (
  messageId: string,
  attachment: ChannelAttachment,
  commentId?: string,
) => Promise<ChannelAttachment | null>;

/** Full-screen zoom/pan gallery lightbox for images inside inline comments and pending comment strips. */
export function CommentImageLightbox({
  items,
  resolvedByKey,
  activeKey,
  onActiveChange,
  onClose,
  resolveAttachment,
  onResolved,
  originFor,
}: {
  readonly items: readonly CommentGalleryItem[];
  readonly resolvedByKey?: ReadonlyMap<string, ChannelAttachment>;
  readonly activeKey: string;
  readonly onActiveChange: (key: string) => void;
  readonly onClose: () => void;
  readonly resolveAttachment?: CommentAttachmentResolver;
  readonly onResolved?: (key: string, attachment: ChannelAttachment) => void;
  readonly originFor?: (key: string) => HTMLElement | null;
}) {
  const scopeRef = useMountScope("visit", "comment-image-lightbox-feedback");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [failedCopyKey, setFailedCopyKey] = useState<string | null>(null);

  const activeItem = items.find((item) => item.key === activeKey) ?? items[0];
  const activeAttachment = activeItem
    ? (resolvedByKey?.get(activeItem.key) ?? activeItem.attachment)
    : null;
  const activeSource = activeAttachment ? attachmentSource(activeAttachment) : "";

  useEffect(() => {
    if (!activeItem || !activeAttachment || activeSource || !activeItem.messageId || !resolveAttachment) return;
    let cancelled = false;
    void resolveAttachment(activeItem.messageId, activeAttachment).then((loaded) => {
      if (!cancelled && loaded) onResolved?.(activeItem.key, loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [activeAttachment, activeItem, activeSource, onResolved, resolveAttachment]);

  const copyActiveImage = useStableCallback(async () => {
    if (!activeItem || !activeAttachment) return;
    const itemKey = activeItem.key;
    try {
      await copyImageAttachmentToClipboard(
        activeAttachment,
        activeItem.messageId && resolveAttachment
          ? async () => {
              const loaded = await resolveAttachment(activeItem.messageId!, activeAttachment);
              if (loaded) {
                onResolved?.(itemKey, loaded);
                return loaded;
              }
              return activeAttachment;
            }
          : undefined,
      );
      setCopiedKey(itemKey);
      setFailedCopyKey(null);
      scopeRef.current?.timeout(() => setCopiedKey((current) => (current === itemKey ? null : current)), 1200);
    } catch {
      setCopiedKey(null);
      setFailedCopyKey(itemKey);
      scopeRef.current?.timeout(() => setFailedCopyKey((current) => (current === itemKey ? null : current)), 1800);
    }
  });

  useScopedEffect("visit", "comment-lightbox-copy-shortcut", (scope) => {
    scope.listen(document, "keydown", (event: KeyboardEvent) => {
      if (!isLightboxCopyImageShortcut(event)) return;
      event.preventDefault();
      void copyActiveImage();
    });
  }, [copyActiveImage]);

  const galleryImages: GalleryImage[] = useMemo(
    () =>
      items.map((item) => {
        const display = resolvedByKey?.get(item.key) ?? item.attachment;
        return {
          id: item.key,
          name: display.name,
          src: attachmentSource(display),
        };
      }),
    [items, resolvedByKey],
  );

  if (!activeItem || !activeAttachment || galleryImages.length === 0) return null;

  const copyTitle = attachmentCopyLabel(
    activeAttachment.name,
    failedCopyKey === activeItem.key,
    copiedKey === activeItem.key,
  );
  const downloadHref = attachmentDownloadHref(activeAttachment);

  return (
    <ImageGalleryLightbox
      images={galleryImages}
      activeId={activeItem.key}
      onActiveChange={onActiveChange}
      onClose={onClose}
      originFor={originFor}
      actions={
        <>
          {downloadHref && (
            <a
              href={downloadHref}
              download={attachmentDownloadName(activeAttachment)}
              title={`Download ${activeAttachment.name}`}
              aria-label={`Download ${activeAttachment.name}`}
              className={cn("app-attachment-lightbox-download absolute left-1 top-1 size-10", LIGHTBOX_BUTTON_CLASS)}
            >
              <Download className="size-5" />
            </a>
          )}
          <button
            type="button"
            title={copyTitle}
            aria-label={copyTitle}
            onClick={() => void copyActiveImage()}
            className={cn(
              "app-attachment-lightbox-copy absolute top-1 size-10",
              downloadHref ? "left-12" : "left-1",
              LIGHTBOX_BUTTON_CLASS,
              failedCopyKey === activeItem.key && "bg-destructive/85 hover:bg-destructive",
            )}
          >
            {copiedKey === activeItem.key ? <Check className="size-5" /> : <Copy className="size-5" />}
          </button>
        </>
      }
    />
  );
}

/** Pending uploaded attachment strip inside inline comment composer / reply bar; image thumbnails open in lightbox. */
export function PendingCommentAttachmentsStrip({
  attachments,
  uploadingCount,
  onRemove,
}: {
  readonly attachments: readonly ChannelAttachment[];
  readonly uploadingCount: number;
  readonly onRemove: (id: string) => void;
}) {
  const stripRef = useRef<HTMLDivElement | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const imageItems = useMemo<readonly CommentGalleryItem[]>(
    () =>
      attachments
        .filter((attachment) => isCommentImageAttachment(attachment) && Boolean(attachmentSource(attachment)))
        .map((attachment) => ({ key: attachment.id, attachment })),
    [attachments],
  );

  const activeOpenId = openId && imageItems.some((item) => item.key === openId) ? openId : null;
  const originFor = useCallback(
    (key: string) => {
      const origin = stripRef.current?.querySelector<HTMLElement>(`[data-lightbox-origin="${CSS.escape(key)}"]`);
      return origin?.querySelector("img") ?? origin ?? null;
    },
    [],
  );

  const zh = useReaderLocale() === "zh";
  if (attachments.length === 0 && uploadingCount === 0) return null;

  return (
    <>
      <div ref={stripRef} className="mt-2 flex flex-wrap items-center gap-2">
        {attachments.map((attachment) => {
          const source = attachmentSource(attachment);
          const isImage = isCommentImageAttachment(attachment) && Boolean(source);
          return (
            <div
              key={attachment.id}
              className="relative inline-flex items-center gap-1.5 rounded-lg border border-border/60 bg-muted/40 p-1 pr-6 text-[11.5px] text-foreground"
            >
              {isImage ? (
                <button
                  type="button"
                  aria-label={zh ? `查看 ${attachment.name}` : `Open ${attachment.name}`}
                  data-lightbox-origin={attachment.id}
                  data-comment-image-button="pending"
                  onClick={(event) => {
                    event.stopPropagation();
                    setOpenId(attachment.id);
                  }}
                  className="block cursor-zoom-in rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                >
                  <img src={source} alt={attachment.name} className="size-10 rounded object-cover" />
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-muted-foreground">
                  <Paperclip aria-hidden="true" className="size-3" />
                  <span className="max-w-[10rem] truncate">{attachment.name}</span>
                </span>
              )}
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  if (openId === attachment.id) setOpenId(null);
                  onRemove(attachment.id);
                }}
                aria-label={zh ? `移除 ${attachment.name}` : `Remove ${attachment.name}`}
                className="absolute top-1 right-1 inline-flex size-4 cursor-pointer items-center justify-center rounded-full bg-background/90 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
              >
                <X aria-hidden="true" className="size-2.5" />
              </button>
            </div>
          );
        })}
        {uploadingCount > 0 && (
          <span className="inline-flex items-center gap-1 text-[11.5px] text-muted-foreground">
            <Loader2 aria-hidden="true" className="size-3 animate-spin" />
            <span>{zh ? "上传中…" : "Uploading…"}</span>
          </span>
        )}
      </div>
      {activeOpenId && (
        <CommentImageLightbox
          items={imageItems}
          activeKey={activeOpenId}
          onActiveChange={setOpenId}
          onClose={() => setOpenId(null)}
          originFor={originFor}
        />
      )}
    </>
  );
}

/** Renders a committed comment attachment; image attachments open the full-screen lightbox on click. */
export function CommentAttachmentItem({
  originKey,
  messageId,
  attachment,
  resolvedAttachment,
  resolveAttachment,
  onResolved,
  onOpenImage,
}: {
  readonly originKey: string;
  readonly messageId?: string;
  readonly attachment: ChannelAttachment;
  readonly resolvedAttachment?: ChannelAttachment;
  readonly resolveAttachment?: CommentAttachmentResolver;
  readonly onResolved?: (key: string, attachment: ChannelAttachment) => void;
  readonly onOpenImage?: (key: string) => void;
}) {
  const [localResolved, setLocalResolved] = useState<{
    readonly key: string;
    readonly attachment: ChannelAttachment;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const display = resolvedAttachment
    ?? (localResolved?.key === originKey ? localResolved.attachment : null)
    ?? attachment;
  const source = attachmentSource(display);
  const isImage = isCommentImageAttachment(display);

  useEffect(() => {
    if (!isImage || source || !messageId || !resolveAttachment) return;
    let active = true;
    setLoading(true);
    void resolveAttachment(messageId, attachment)
      .then((loaded) => {
        if (!active) return;
        if (loaded) {
          setLocalResolved({ key: originKey, attachment: loaded });
          onResolved?.(originKey, loaded);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attachment, isImage, messageId, onResolved, originKey, resolveAttachment, source]);

  if (isImage && source) {
    return (
      <button
        type="button"
        aria-label={`Open ${display.name}`}
        data-lightbox-origin={originKey}
        data-comment-image-button="true"
        onClick={(event) => {
          event.stopPropagation();
          onOpenImage?.(originKey);
        }}
        className="group/comment-img block w-fit max-w-full cursor-zoom-in overflow-hidden rounded-lg border border-border/50 bg-transparent p-0 text-left transition hover:border-foreground/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
      >
        <LoadingImage
          src={source}
          alt={display.name}
          skeletonClassName="h-32 w-44 rounded-lg"
          className="block max-h-56 max-w-full object-contain"
        />
      </button>
    );
  }

  if (isImage && loading) {
    return (
      <MediaSkeleton
        label="Loading image"
        className="h-32 w-44 rounded-lg"
      />
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-[11.5px] text-muted-foreground">
      <Paperclip aria-hidden="true" className="size-3" />
      <span className="max-w-[14rem] truncate">{display.name}</span>
    </span>
  );
}
