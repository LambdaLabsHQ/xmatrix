"use client";

import dynamic from "@/web/dynamic";
import { Phone } from "@/components/landing/app-window";
import { StageCaption } from "@/components/landing/section-intro";
import { StoreBadges } from "@/components/landing/store-badges";
import { useMedia, useNear } from "@/components/landing/use-media";
import { landingCopy, type Locale } from "@/lib/landing-copy";

// The page editor reads browser-only state, so the live page renders on the client.
const LivePagePreview = dynamic(
  () => import("@/components/landing/live-page-preview").then((module) => module.LivePagePreview),
  { ssr: false },
);

/**
 * What xMatrix is, over the thing it is built on: one project's live document,
 * kept current by its owners, people and Agents, while it is in view. On a
 * desktop the iPhone stands in front of it with the conversation the same
 * people and Agents are having about that project.
 */
export function LivePage({ locale = "en" }: { locale?: Locale }) {
  const copy = landingCopy[locale].livePage;
  const tablet = useMedia("(min-width: 768px)");
  const wide = useMedia("(min-width: 1024px)");
  const [sheet, near] = useNear<HTMLDivElement>();
  return (
    <section id="live-page" className="x-section pt-[clamp(0.5rem,1.5vw,1.25rem)]!" aria-labelledby="live-page-title">
      <div className="x-container">
        <StageCaption id="live-page-title" title={copy.title} body={copy.body}>
          <StoreBadges locale={locale} label={copy.stores} />
        </StageCaption>
        {/* A desktop leaves room at the right and below for the phone, which covers the document's corner. */}
        <div className="lg:relative lg:pb-14 lg:pr-[calc(300px_*_0.86_-_5.5rem)]">
          {/* The sheet holds its place at once; the editor in it mounts as it nears the screen. It is as tall as
              the page gets at each width while it is written, so neither mounting nor a new line moves what
              follows. */}
          <div ref={sheet} role="img" aria-label={copy.art}
            className="site-live-page-window min-h-[60rem] min-[360px]:min-h-[50rem] min-[430px]:min-h-[47rem] min-[600px]:min-h-[39rem] md:min-h-[37rem] lg:min-h-[39rem] xl:min-h-[37.5rem]">
            {/* Beside the phone the prose column leaves clean breathing room for the overlapping iPhone. */}
            {near && (
              <LivePagePreview
                width={wide ? "min(44rem, calc(100% - 7rem))" : undefined}
                padding={wide ? undefined : tablet ? "1.75rem 2.5rem 2.5rem" : "1rem 2.375rem 1.75rem 1.5rem"}
              />
            )}
          </div>
          {wide && <Phone scene="launch" size={0.86} corner />}
        </div>
      </div>
    </section>
  );
}
