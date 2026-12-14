"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  pageBlocks,
  pageHeadingSlug,
  pageTitleLine,
  parseChannelDocumentHash,
  resolveChannelSectionAddress,
  resolvePageBlockIdForHash,
} from "@xmatrix/protocol";

type Heading = { element: HTMLElement; text: string; level: number };

/** Percent-encodes HTML/attribute metacharacters so validated hrefs carry no raw `<`, `>`, `"`, or `'`. */
function encodeHrefMetacharacters(href: string): string {
  return href.replace(/[<>"']/gu, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** Ensures `Open in App` only ever navigates to same-origin relative paths or http(s) URLs. */
export function safeOpenInAppHref(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    try {
      const parsed = new URL(trimmed, "https://xmatrix.local");
      if (parsed.origin === "https://xmatrix.local") {
        return encodeHrefMetacharacters(`${parsed.pathname}${parsed.search}${parsed.hash}`);
      }
    } catch {
      return "/app";
    }
    return "/app";
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return encodeHrefMetacharacters(parsed.href);
    }
  } catch {
    return "/app";
  }
  return "/app";
}

/** Appends a browser `#hash` fragment to a base URL without duplicating an existing fragment. */
export function appendHashToHref(baseHref: string, hash: string): string {
  const safeBase = safeOpenInAppHref(baseHref);
  if (!hash || hash === "#") return safeBase;
  const normalized = hash.startsWith("#") ? hash : `#${hash}`;
  const hashIndex = safeBase.indexOf("#");
  return hashIndex >= 0 ? `${safeBase.slice(0, hashIndex)}${normalized}` : `${safeBase}${normalized}`;
}

/**
 * Child page link rendered on public/guest pages: exposes the canonical share-site URL in `href`
 * (so right-click Copy link always yields `https://xmatrix.page/p/<seg>`), while intercepting
 * normal left-clicks to navigate on the current origin (keeping Beta/localhost in the same env).
 */
export function ShareChildLink({
  canonicalHref,
  localPath,
  children,
}: {
  readonly canonicalHref: string;
  readonly localPath: string;
  readonly children: ReactNode;
}) {
  return (
    <a
      href={canonicalHref}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        window.location.assign(localPath);
      }}
    >
      {children}
    </a>
  );
}

/**
 * Resolves a share URL `#hash` (`#section:<slug>[~N]` or plain `#<blockId>`) against
 * rendered headings on a read-only public or guest page, matching the workspace editor's
 * exact `pageBlocks()` outline sequence (including the leading `# H1`, duplicate headings
 * across levels, punctuation, and headings containing Markdown links).
 */
export function resolvePublicDocumentHashTarget<T extends { readonly text: string; readonly level: number }>(
  headings: readonly T[],
  rawHash: string,
  body?: string | null,
): T | null {
  if (!rawHash || rawHash === "#" || headings.length === 0) return null;
  const parsed = parseChannelDocumentHash(rawHash);
  if (parsed && parsed.kind !== "section") return null;

  let decodedFragment = rawHash.slice(1);
  try {
    decodedFragment = decodeURIComponent(decodedFragment);
  } catch {
    // Keep raw fragment if percent-encoding is malformed.
  }

  if (typeof body === "string" && body.length > 0) {
    const blocks = pageBlocks(body).filter((block) => block.depth >= 1);
    if (blocks.length === headings.length) {
      const targetBlockId = resolvePageBlockIdForHash(body, decodedFragment);
      if (targetBlockId) {
        const index = blocks.findIndex((block) => block.id === targetBlockId);
        if (index >= 0) return headings[index] ?? null;
      }
    }
  }

  if (parsed?.kind === "section") {
    const outlineHeadings = headings.filter((heading) => heading.level <= 3);
    return (
      resolveChannelSectionAddress(outlineHeadings, parsed)
      ?? resolveChannelSectionAddress(headings, parsed)
    );
  }

  const targetId = decodedFragment.trim().toLowerCase();
  if (!targetId) return null;

  // Match `pageBlocks()` 0-based duplicate heading-slug assignment (`slug`, `slug-1`, `slug-2`, …).
  const seen = new Map<string, number>();
  for (const heading of headings) {
    const base = pageHeadingSlug(heading.text) || "section";
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    const blockId = count ? `${base}-${count}` : base;
    if (blockId === targetId) return heading;
  }

  return resolveChannelSectionAddress(headings, { slug: targetId, occurrence: 0 });
}

/** Client-hydrated `Open in App` link that preserves the current browser `#hash` fragment. */
export function OpenInAppLink({ href, className }: { readonly href: string; readonly className: string }) {
  const safeBaseHref = safeOpenInAppHref(href);
  const [resolvedHref, setResolvedHref] = useState(safeBaseHref);
  useEffect(() => {
    const sync = () => setResolvedHref(appendHashToHref(safeBaseHref, window.location.hash));
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [safeBaseHref]);
  return (
    <a href={safeOpenInAppHref(resolvedHref)} className={className}>
      Open in App
    </a>
  );
}

/**
 * The page's sections at the right edge, as Notion's published pages draw
 * them: one short rule per heading, the one in view darker. Hovering opens
 * their names; choosing one goes to it. Also lands initial `#section:` and
 * `#<blockId>` anchors on read-only public and guest pages.
 */
export function PublicPageOutline({ body }: { readonly body?: string } = {}) {
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    const hasTitleInBody = typeof body === "string" ? pageTitleLine(body) !== null : true;
    const allSheetHeadings: Heading[] = [
      ...document.querySelectorAll<HTMLElement>(".public-page-sheet :is(h1, h2, h3, h4, h5, h6)"),
    ]
      .filter((element) => hasTitleInBody || !element.classList.contains("public-page-title"))
      .map((element) => ({
        element,
        text: element.textContent ?? "",
        level: Number(element.tagName.slice(1)) || 2,
      }));
    const found = [...document.querySelectorAll<HTMLElement>(".public-page-document :is(h2, h3)")].map((element) => ({
      element,
      text: element.textContent ?? "",
      level: element.tagName === "H3" ? 3 : 2,
    }));
    setHeadings(found);

    const scrollToHash = () => {
      const target = resolvePublicDocumentHashTarget(allSheetHeadings, window.location.hash, body);
      if (target) {
        target.element.scrollIntoView({ behavior: "auto", block: "start" });
      }
    };
    scrollToHash();

    const onScroll = () => {
      let index = 0;
      found.forEach((heading, at) => { if (heading.element.getBoundingClientRect().top < window.innerHeight * 0.35) index = at; });
      setCurrent(index);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("hashchange", scrollToHash);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("hashchange", scrollToHash);
    };
  }, [body]);
  if (headings.length < 2) return null;
  return (
    <nav className="public-page-outline group fixed top-1/2 right-[14px] z-10 hidden max-h-[70vh] -translate-y-1/2 flex-col gap-0.5 overflow-y-auto rounded-xl p-2 hover:bg-[var(--app-panel-paper)] hover:shadow-[0_10px_30px_-12px_oklch(0.3_0.04_60/0.35)] min-[1101px]:flex" aria-label="Sections">
      {headings.map((heading, index) => (
        <button key={index} type="button" data-level={heading.level} data-current={index === current || undefined}
          className="flex min-h-[14px] flex-row-reverse items-center gap-[10px] text-right text-[13px] text-muted-foreground hover:text-foreground data-[current]:text-foreground"
          onClick={() => heading.element.scrollIntoView({ behavior: "smooth", block: "start" })}>
          <span aria-hidden className={`public-page-outline-rule h-0.5 shrink-0 rounded-[2px] bg-current ${heading.level === 3 ? "w-[10px]" : "w-4"} ${index === current ? "opacity-100" : "opacity-35"}`} />
          <span className="public-page-outline-name hidden max-w-[16rem] truncate group-hover:block">{heading.text}</span>
        </button>
      ))}
    </nav>
  );
}
