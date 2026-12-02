"use client";

import { useEffect, useState } from "react";

type Heading = { element: HTMLElement; text: string; level: number };

/**
 * The page's sections at the right edge, as Notion's published pages draw
 * them: one short rule per heading, the one in view darker. Hovering opens
 * their names; choosing one goes to it.
 */
export function PublicPageOutline() {
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    const found = [...document.querySelectorAll<HTMLElement>(".public-page-document :is(h2, h3)")]
      .map((element) => ({ element, text: element.textContent ?? "", level: element.tagName === "H3" ? 3 : 2 }));
    setHeadings(found);
    const onScroll = () => {
      let index = 0;
      found.forEach((heading, at) => { if (heading.element.getBoundingClientRect().top < window.innerHeight * 0.35) index = at; });
      setCurrent(index);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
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
