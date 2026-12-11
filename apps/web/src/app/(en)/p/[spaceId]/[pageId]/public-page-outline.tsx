"use client";

import { useEffect, useState } from "react";
import {
  pageHeadingSlug,
  parseChannelDocumentHash,
  resolveChannelSectionAddress,
} from "@xmatrix/protocol";

type Heading = { element: HTMLElement; text: string; level: number };

/** Appends a browser `#hash` fragment to a base URL without duplicating an existing fragment. */
export function appendHashToHref(baseHref: string, hash: string): string {
  if (!hash || hash === "#") return baseHref;
  const normalized = hash.startsWith("#") ? hash : `#${hash}`;
  const hashIndex = baseHref.indexOf("#");
  return hashIndex >= 0 ? `${baseHref.slice(0, hashIndex)}${normalized}` : `${baseHref}${normalized}`;
}

/**
 * Resolves a share URL `#hash` (`#section:<slug>[~N]` or plain `#<blockId>`) against
 * rendered headings on a read-only public or guest page, supporting duplicate titles.
 */
export function resolvePublicDocumentHashTarget<T extends { readonly text: string; readonly level: number }>(
  headings: readonly T[],
  rawHash: string,
  titleHeading?: T | null,
): T | null {
  if (!rawHash || rawHash === "#") return null;
  const outlineHeadings = headings.filter((heading) => heading.level <= 3);
  const allHeadings = titleHeading ? [titleHeading, ...headings] : [...headings];
  const parsed = parseChannelDocumentHash(rawHash);
  if (parsed?.kind === "section") {
    return (
      resolveChannelSectionAddress(outlineHeadings, parsed)
      ?? resolveChannelSectionAddress(allHeadings, parsed)
    );
  }
  if (parsed) return null;

  let decoded = rawHash.slice(1);
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // Keep raw fragment if percent-encoding is malformed.
  }
  const targetId = decoded.trim().toLowerCase();
  if (!targetId) return null;

  // Match `pageBlocks()` 0-based duplicate heading-slug assignment (`slug`, `slug-1`, `slug-2`, …).
  const seen = new Map<string, number>();
  for (const heading of allHeadings) {
    const base = pageHeadingSlug(heading.text) || "section";
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    const blockId = count ? `${base}-${count}` : base;
    if (blockId === targetId) return heading;
  }

  return resolveChannelSectionAddress(allHeadings, { slug: targetId, occurrence: 0 });
}

/** Client-hydrated `Open in App` link that preserves the current browser `#hash` fragment. */
export function OpenInAppLink({ href, className }: { readonly href: string; readonly className: string }) {
  const [resolvedHref, setResolvedHref] = useState(href);
  useEffect(() => {
    const sync = () => setResolvedHref(appendHashToHref(href, window.location.hash));
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [href]);
  return (
    <a href={resolvedHref} className={className}>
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
export function PublicPageOutline() {
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    const titleEl = document.querySelector<HTMLElement>("h1.public-page-title");
    const titleHeading: Heading | null = titleEl
      ? { element: titleEl, text: titleEl.textContent ?? "", level: 1 }
      : null;
    const allDocHeadings: Heading[] = [
      ...document.querySelectorAll<HTMLElement>(".public-page-document :is(h1, h2, h3, h4, h5, h6)"),
    ].map((element) => ({
      element,
      text: element.textContent ?? "",
      level: Number(element.tagName.slice(1)) || 2,
    }));
    const found = allDocHeadings.filter((heading) => heading.level === 2 || heading.level === 3);
    setHeadings(found);

    const scrollToHash = () => {
      const target = resolvePublicDocumentHashTarget(allDocHeadings, window.location.hash, titleHeading);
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
  }, []);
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
