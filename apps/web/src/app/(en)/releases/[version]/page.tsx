import type { Metadata } from "@/web/metadata";
import Markdown from "react-markdown";
import { releaseNotesPath } from "@xmatrix/protocol";

import { DOCS_ARTICLE_CLASS, DOCS_PAGE_CLASS } from "@/components/docs/document-style";
import { Footer } from "@/components/landing/footer";
import { Navbar } from "@/components/shared/navbar";
import type { PublishedReleaseNotesEntry } from "@/lib/github-release";
import { markdownRemarkPlugins } from "@/lib/markdown-plugins";
import { sitePageMetadata } from "@/lib/site-metadata";
import { REPOSITORY_URL } from "@/lib/star-prompt";

export function releaseMetadata(version: string): Metadata {
  const path = releaseNotesPath(version);
  if (!path) return {};
  const meta = sitePageMetadata(path, `xMatrix ${version} release notes`,
    `Changes and fixes in xMatrix ${version} for the Web, Hub and published clients.`);
  if (version.includes("-")) {
    return { ...meta, robots: { index: false, follow: true } };
  }
  return meta;
}

export interface ReleaseProps {
  version: string;
  entry?: PublishedReleaseNotesEntry;
  unavailable?: boolean;
}

export default function ReleaseNotesPage({ version, entry, unavailable }: ReleaseProps) {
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
