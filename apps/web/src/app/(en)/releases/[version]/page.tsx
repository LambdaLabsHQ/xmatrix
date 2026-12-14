import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Markdown from "react-markdown";
import { releaseNotesPath } from "@xmatrix/protocol";

import { DOCS_ARTICLE_CLASS, DOCS_PAGE_CLASS } from "@/components/docs/guide-document";
import { Footer } from "@/components/landing/footer";
import { Navbar } from "@/components/shared/navbar";
import { fetchPublishedReleaseNotes, type PublishedReleaseNotesEntry } from "@/lib/github-release";
import { markdownRemarkPlugins } from "@/lib/markdown-plugins";
import { sitePageMetadata } from "@/lib/site-metadata";
import { REPOSITORY_URL } from "@/lib/star-prompt";

type Props = { params: Promise<{ version: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { version } = await params;
  const path = releaseNotesPath(version);
  if (!path) return {};
  return sitePageMetadata(path, `xMatrix ${version} release notes`,
    `Changes and fixes in xMatrix ${version} for the Web, Hub and published clients.`);
}

export default async function ReleaseNotesPage({ params }: Props) {
  const { version } = await params;
  if (!releaseNotesPath(version)) notFound();
  let entry: PublishedReleaseNotesEntry | undefined;
  let unavailable = false;
  try {
    entry = await fetchPublishedReleaseNotes(version);
  } catch {
    unavailable = true;
  }
  const releaseTag = entry?.tagName ?? `xmatrix-v${version}`;
  return (
    <div className={DOCS_PAGE_CLASS}>
      <Navbar />
      <main className="mx-auto max-w-3xl px-6 pb-20 pt-32">
        <article className={DOCS_ARTICLE_CLASS} data-editable="false">
          <p>Release notes</p>
          <h1>xMatrix {version}</h1>
          {entry?.notes ? <Markdown remarkPlugins={markdownRemarkPlugins} disallowedElements={["img"]}>{entry.notes}</Markdown> : (
            <p>{unavailable ? "Release notes could not be loaded. Please try again." : "Release notes are not available for this version yet."}</p>
          )}
          <p><a href={`${REPOSITORY_URL}/releases/tag/${encodeURIComponent(releaseTag)}`} rel="noreferrer">View release on GitHub</a></p>
        </article>
      </main>
      <Footer />
    </div>
  );
}
