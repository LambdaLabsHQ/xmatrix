"use client";

import { useEffect, useState } from "react";
import { Check, Link2, MessageSquare, Sparkles } from "lucide-react";
import { pageHeadingSlug, type PublicShareKind } from "@xmatrix/protocol";
import { actionClass } from "@/components/ui/action-tone";
import { statusInkClass } from "@/components/ui/status-tone";
import {
  buildAttributedShareUrl,
  buildPublicSignupPath,
  buildXIntentUrl,
} from "@/lib/pages/public-share-x";
import { appHref } from "@/lib/site-url";

/** Minimal X brand mark (inline SVG, zero external asset dependency). */
export function XBrandIcon({ className = "size-3.5" }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export const PUBLIC_COMMENT_DRAFT_EVENT = "xmatrix:public-comment-draft";

export interface PublicCommentDraftDetail {
  readonly quote: string;
  readonly sectionHash: string | null;
}

const COPY = {
  en: {
    shareOnX: "Share on X",
    copyLink: "Copy link",
    copied: "Copied",
    commentSelection: "Comment",
    quoteOnX: "Quote on X",
    copyQuote: "Copy quote",
    copySectionLink: "Copy link to section",
    liveBadge: "Live · maintained by agents on xMatrix",
    flowBadge: "Live flow · maintained by agents on xMatrix",
    ctaTitle: "Read and comment free — no local setup required",
    ctaBody: "Viewers read and comment on living documents in the browser for free. Join or upgrade only when you want to edit or summon @agent.",
    ctaAction: "Try xMatrix free",
    joinAction: "Join as free viewer",
  },
  zh: {
    shareOnX: "分享到 X",
    copyLink: "复制链接",
    copied: "已复制",
    commentSelection: "评论这段",
    quoteOnX: "引用发 X",
    copyQuote: "复制引文",
    copySectionLink: "复制该章节链接",
    liveBadge: "实时活文档 · 由人与 AI Agent 在 xMatrix 持续维护",
    flowBadge: "实时协作流 · 由人与 AI Agent 在 xMatrix 持续维护",
    ctaTitle: "免费 viewer 零门槛阅读与评论，无需连机或装 CLI",
    ctaBody: "在浏览器里就能免费阅读并评论由 Agent 持续更新的活文档；只有当你需要自己编辑或 @agent 时再加入或升级。",
    ctaAction: "免费试用 xMatrix",
    joinAction: "以免费 viewer 加入",
  },
} as const;

function copyText(text: string): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) return Promise.resolve(false);
  return navigator.clipboard.writeText(text).then(() => true).catch(() => false);
}

/** Compact top-bar X share button for anonymous public readers (1-tap share in mobile X in-app browser). */
export function PublicPageHeaderShare({
  canonicalUrl,
  title,
  locale,
}: {
  readonly canonicalUrl: string;
  readonly title: string;
  readonly locale: "en" | "zh";
}) {
  const words = COPY[locale];
  const xHref = buildXIntentUrl({ canonicalUrl, title, content: "public_header" });
  return (
    <a
      href={xHref}
      target="_blank"
      rel="noreferrer"
      data-testid="public-page-share-x"
      className="inline-flex items-center gap-1.5 rounded-full border border-foreground/12 bg-foreground/[0.03] px-2.5 py-1 text-[12.5px] font-medium text-foreground transition-colors hover:bg-foreground/[0.08]"
    >
      <XBrandIcon className="size-3" />
      <span className="max-sm:hidden">{words.shareOnX}</span>
    </a>
  );
}

interface SelectionState {
  readonly quote: string;
  readonly sectionHash: string | null;
  readonly top: number;
  readonly left: number;
}

function findNearestHeadingSlug(node: Node | null): string | null {
  if (!node || typeof document === "undefined") return null;
  const article = document.querySelector(".public-page-document");
  if (!article) return null;
  const headings = [...article.querySelectorAll<HTMLElement>("h1, h2, h3, h4")];
  if (headings.length === 0) return null;
  const seen = new Map<string, number>();
  let latest: string | null = null;
  for (const heading of headings) {
    const pos = heading.compareDocumentPosition(node);
    const isBefore = Boolean(pos & Node.DOCUMENT_POSITION_FOLLOWING) || heading.contains(node);
    const slug = pageHeadingSlug(heading.textContent ?? "") || "section";
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    const anchor = count === 0 ? `#section:${slug}` : `#section:${slug}~${count + 1}`;
    if (isBefore) latest = anchor;
  }
  return latest;
}

/**
 * Floating Highlight-to-X & Copy-Quote bar + heading section-anchor copy buttons on public pages.
 * Selecting 8–280 chars inside `.public-page-document` surfaces a 1-click Quote-on-X pill anchored
 * to the nearest heading's `#section:<slug>`.
 */
export function PublicPageInteractiveChrome({
  canonicalUrl,
  title,
  locale,
}: {
  readonly canonicalUrl: string;
  readonly title: string;
  readonly locale: "en" | "zh";
}) {
  const words = COPY[locale];
  const [selection, setSelection] = useState<SelectionState | null>(null);
  const [copiedQuote, setCopiedQuote] = useState(false);

  // Attach unobtrusive `#` copy-section-link buttons to H2/H3 headings in the public article.
  useEffect(() => {
    const article = document.querySelector(".public-page-document");
    if (!article) return;
    const headings = [...article.querySelectorAll<HTMLElement>("h2, h3")];
    const seen = new Map<string, number>();
    const cleanups: Array<() => void> = [];
    for (const heading of headings) {
      if (heading.querySelector("[data-public-heading-anchor]")) continue;
      const slug = pageHeadingSlug(heading.textContent ?? "") || "section";
      const count = seen.get(slug) ?? 0;
      seen.set(slug, count + 1);
      const hash = count === 0 ? `#section:${slug}` : `#section:${slug}~${count + 1}`;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("data-public-heading-anchor", hash);
      btn.setAttribute("aria-label", words.copySectionLink);
      btn.title = words.copySectionLink;
      btn.textContent = "#";
      btn.className = "ml-2 inline-flex size-6 items-center justify-center rounded-md align-middle text-[14px] font-medium text-muted-foreground/0 transition-colors hover:bg-foreground/6 hover:text-foreground focus:text-foreground group-hover/heading:text-muted-foreground/70";
      heading.classList.add("group/heading");
      const onClick = (event: MouseEvent) => {
        event.preventDefault();
        const url = `${canonicalUrl}${hash}`;
        void copyText(url).then((ok) => {
          if (!ok) return;
          btn.textContent = "✓";
          window.setTimeout(() => { btn.textContent = "#"; }, 1400);
        });
      };
      btn.addEventListener("click", onClick);
      heading.appendChild(btn);
      cleanups.push(() => {
        btn.removeEventListener("click", onClick);
        btn.remove();
        heading.classList.remove("group/heading");
      });
    }
    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  }, [canonicalUrl, words.copySectionLink]);

  // Listen for text selection inside `.public-page-document` to display the Quote-on-X floating bar.
  useEffect(() => {
    const readSelection = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        setSelection(null);
        return;
      }
      const article = document.querySelector(".public-page-document");
      if (!article) {
        setSelection(null);
        return;
      }
      const range = sel.getRangeAt(0);
      if (!article.contains(range.commonAncestorContainer)) {
        setSelection(null);
        return;
      }
      const quote = sel.toString().replace(/\s+/gu, " ").trim();
      if ([...quote].length < 8 || [...quote].length > 280) {
        setSelection(null);
        return;
      }
      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        setSelection(null);
        return;
      }
      const top = Math.max(60, rect.top - 48);
      const left = Math.max(120, Math.min(window.innerWidth - 120, rect.left + rect.width / 2));
      setCopiedQuote(false);
      setSelection({
        quote,
        sectionHash: findNearestHeadingSlug(range.startContainer),
        top,
        left,
      });
    };
    const onPointerUp = () => window.setTimeout(readSelection, 10);
    const onKeyUp = () => readSelection();
    const onScroll = () => setSelection(null);
    document.addEventListener("mouseup", onPointerUp);
    document.addEventListener("touchend", onPointerUp);
    document.addEventListener("keyup", onKeyUp);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      document.removeEventListener("mouseup", onPointerUp);
      document.removeEventListener("touchend", onPointerUp);
      document.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  if (!selection) return null;
  const quoteIntent = buildXIntentUrl({
    canonicalUrl,
    title,
    quote: selection.quote,
    sectionHash: selection.sectionHash,
    content: "highlight_quote",
  });
  const handleCopyQuote = () => {
    const targetUrl = selection.sectionHash ? `${canonicalUrl}${selection.sectionHash}` : canonicalUrl;
    const text = `“${selection.quote}” — ${title}\n${targetUrl}`;
    void copyText(text).then((ok) => {
      if (!ok) return;
      setCopiedQuote(true);
      window.setTimeout(() => setCopiedQuote(false), 1400);
    });
  };
  const handleCommentSelection = () => {
    const detail: PublicCommentDraftDetail = {
      quote: selection.quote,
      sectionHash: selection.sectionHash,
    };
    window.dispatchEvent(new CustomEvent<PublicCommentDraftDetail>(PUBLIC_COMMENT_DRAFT_EVENT, { detail }));
    setSelection(null);
  };
  return (
    <div
      role="toolbar"
      aria-label={words.quoteOnX}
      data-testid="public-selection-share-bar"
      style={{ top: selection.top, left: selection.left }}
      className="fixed z-30 flex -translate-x-1/2 items-center gap-1 rounded-full bg-foreground px-2 py-1 text-[12.5px] font-medium text-background shadow-lg"
    >
      <button
        type="button"
        onClick={handleCommentSelection}
        data-testid="public-selection-comment"
        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 transition-colors hover:bg-background/15"
      >
        <MessageSquare className="size-3" />
        <span>{words.commentSelection}</span>
      </button>
      <span aria-hidden className="h-3.5 w-px bg-background/20" />
      <a
        href={quoteIntent}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 transition-colors hover:bg-background/15"
      >
        <XBrandIcon className="size-3" />
        <span>{words.quoteOnX}</span>
      </a>
      <span aria-hidden className="h-3.5 w-px bg-background/20" />
      <button
        type="button"
        onClick={handleCopyQuote}
        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors hover:bg-background/15"
      >
        {copiedQuote ? <Check className="size-3.5" /> : <Link2 className="size-3.5" />}
        <span>{copiedQuote ? words.copied : words.copyQuote}</span>
      </button>
    </div>
  );
}

/** Restrained living-document conversion card at the bottom of anonymous public Pages and Flows. */
export function PublicPageFooterCta({
  canonicalUrl,
  title,
  kind,
  publicId,
  pageId,
  spaceId,
  openToJoin,
  locale,
}: {
  readonly canonicalUrl: string;
  readonly title: string;
  readonly kind: PublicShareKind;
  readonly publicId?: string | null;
  readonly pageId: string;
  readonly spaceId: string;
  readonly openToJoin: boolean;
  readonly locale: "en" | "zh";
}) {
  const words = COPY[locale];
  const [copied, setCopied] = useState(false);
  const xIntent = buildXIntentUrl({ canonicalUrl, title, content: "public_footer" });
  const copyShareHref = buildAttributedShareUrl(canonicalUrl, { content: "public_footer_copy" });
  const signupHref = appHref(buildPublicSignupPath(kind, publicId ?? pageId));
  const joinHref = appHref(`/spaces/join/${encodeURIComponent(spaceId)}`);

  return (
    <aside
      data-testid="public-page-footer-cta"
      className="mt-14 rounded-2xl border border-foreground/10 bg-foreground/[0.025] p-6 max-md:mt-10 max-md:p-5"
    >
      <div className={statusInkClass("attention", "flex items-center gap-2 text-[12px] font-semibold tracking-wide")}>
        <span className="inline-block size-2 rounded-full bg-current" aria-hidden="true" />
        <span>{kind === "channel" ? words.flowBadge : words.liveBadge}</span>
      </div>
      <h2 className="mt-2 text-[20px] leading-snug font-bold tracking-[-0.01em] text-foreground">
        {words.ctaTitle}
      </h2>
      <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted-foreground">
        {words.ctaBody}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        {openToJoin && (
          <a
            href={joinHref}
            className={actionClass({ variant: "primary", size: "md" }, "public-page-join rounded-full")}
          >
            <Sparkles className="size-3.5" aria-hidden="true" />
            <span>{words.joinAction}</span>
          </a>
        )}
        <a
          href={signupHref}
          data-testid="public-page-try-xmatrix"
          className={actionClass({ variant: openToJoin ? "secondary" : "primary", size: "md" }, "rounded-full")}
        >
          <span>{words.ctaAction}</span>
        </a>
        <a
          href={xIntent}
          target="_blank"
          rel="noreferrer"
          className={actionClass({ variant: "secondary", size: "md" }, "rounded-full")}
        >
          <XBrandIcon className="size-3.5" />
          <span>{words.shareOnX}</span>
        </a>
        <button
          type="button"
          onClick={() => {
            void copyText(copyShareHref).then((ok) => {
              if (!ok) return;
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            });
          }}
          className={actionClass({ variant: "quiet", size: "md" }, "rounded-full")}
        >
          {copied ? <Check className="size-3.5" /> : <Link2 className="size-3.5" />}
          <span>{copied ? words.copied : words.copyLink}</span>
        </button>
      </div>
    </aside>
  );
}
