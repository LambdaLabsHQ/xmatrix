import Link from "@/web/link";
import type { ReactNode } from "react";
import Markdown, { defaultUrlTransform, type Components, type ExtraProps } from "react-markdown";
import {
  gitHubFileUrl, pageMediaFile, pageTitleLine, parseGitHubFileReference, parsePageMedia,
  sanitizePageTitle, unifiedSharePath, WEB_PROXY_ROUTES, type PublicPage, type PublicShareKind,
} from "@xmatrix/protocol";
import { BrandMark } from "@/components/shared/brand-mark";
import { tableScrollWrapperTabIndex } from "@xmatrix/core-mbt";
import { isShortCell, SHORT_CELL_CLASS } from "@/components/pages/page-table-cells";
import { MESSAGE_TABLE_CLASS_NAME, MESSAGE_TABLE_SCROLL_CLASS_NAME } from "@/components/dashboard/live-block-node-views";
import { MermaidMarkdownPre } from "@/components/document/mermaid-diagram";
import { MathMarkdownCode } from "@/components/document/math-formula";
import { markdownRemarkPlugins } from "@/lib/markdown-plugins";
import {
  publicPageCanonicalUrl,
  publicPageLanguage,
  publicPageMediaUrl,
  publicPageSummary,
  type PublicPagePresent,
} from "@/lib/pages/public-page";
import { localizedPath } from "@/lib/site-locales";
import { appHref, publicSiteUrl, shareSiteUrl } from "@/lib/site-url";
import { PublicInteractiveArticleBody, PublicMarkdownPre } from "./public-interactive-blocks";
import {
  PublicPageFooterCta,
  PublicPageHeaderShare,
  PublicPageInteractiveChrome,
} from "./public-page-engagement";
import { PublicPageHistoryTrigger } from "./public-page-history";
import { PublicPageFaces } from "./public-page-live";
import { OpenInAppLink, PublicPageOutline, ShareChildLink } from "./public-page-outline";

export { publicPageSummary };

/**
 * A file the page embeds links to GitHub here: a public reader is never shown a repository's contents.
 * An image or video pasted into the page is read from the Hub as the public page's own.
 */
function publicPageUrl(
  page: Pick<PublicPage, "spaceId" | "pageId" | "publicId">,
  audience: "public" | "signed-in",
) {
  return (url: string): string => {
    const media = parsePageMedia(url);
    if (media) {
      // A page shared with its signed-in reader is read through the Web, which their session authorizes.
      return audience === "public"
        ? publicPageMediaUrl(page, media.file)
        : `${WEB_PROXY_ROUTES.space_page(page.spaceId, page.pageId)}/reader/media/${encodeURIComponent(media.file)}`;
    }
    const reference = parseGitHubFileReference(url);
    return reference ? gitHubFileUrl(reference) : defaultUrlTransform(url);
  };
}

type HastNode = { type: string; value?: string; children?: HastNode[] };
function hastText(node: HastNode | undefined): string {
  if (!node) return "";
  return node.type === "text" ? node.value ?? "" : (node.children ?? []).map(hastText).join("");
}
/** react-markdown hands each component its syntax node, which is not an attribute of the element. */
function withoutNode<T extends ExtraProps>({ node, ...props }: T): Omit<T, "node"> {
  void node;
  return props;
}
type CellProps = React.ComponentProps<"td"> & ExtraProps;
/** As the live editor draws a cell: a date or a time keeps to one line (page-table-cells.ts). */
const cell = (Tag: "td" | "th") => function Cell({ node, className, ...props }: CellProps) {
  const short = isShortCell(hastText(node as HastNode | undefined));
  return <Tag {...props} className={[className, short ? SHORT_CELL_CLASS : ""].filter(Boolean).join(" ") || undefined} />;
};

const BYLINE = {
  en: { editing: (names: string) => `${names} ${names.includes(",") ? "are" : "is"} editing now`,
    kept: (names: string) => `Kept current by ${names}`, updated: (ago: string) => `updated ${ago}`, rtf: "en" },
  zh: { editing: (names: string) => `${names} 正在编辑`, kept: (names: string) => `${names} 维护`,
    updated: (ago: string) => `${ago}更新`, rtf: "zh-CN" },
} as const;

function ago(iso: string, locale: string): string {
  const seconds = (new Date(iso).getTime() - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  for (const [unit, size] of [["year", 31_536_000], ["month", 2_592_000], ["day", 86_400], ["hour", 3600],
    ["minute", 60]] as const) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return rtf.format(0, "minute");
}

/**
 * The page drawn with the live editor's styles (page-document.css): a pasted video plays where the page shows it,
 * and a table scrolls itself when it is too wide.
 */
const publicPageComponents: Components = {
  img: ({ src, alt, title }) => typeof src === "string" && pageMediaFile(src.slice(src.lastIndexOf("/") + 1))?.video
    ? <video src={src} title={alt} controls preload="metadata" playsInline className="max-w-full rounded-md" />
    : <img src={src} alt={alt ?? ""} title={title} />,
  a: ({ href, children, ...props }) => <a href={href} {...withoutNode(props)}>{children}</a>,
  code: ({ children, ...props }) => <MathMarkdownCode {...withoutNode(props)}>{children}</MathMarkdownCode>,
  pre: ({ children, ...props }) => <MermaidMarkdownPre {...withoutNode(props)}>{children}</MermaidMarkdownPre>,
  table: (props) => (
    <div
      className={`page-table-scroll ${MESSAGE_TABLE_SCROLL_CLASS_NAME}`}
      tabIndex={tableScrollWrapperTabIndex(false)}
    >
      <table {...withoutNode(props)} className={MESSAGE_TABLE_CLASS_NAME} />
    </div>
  ),
  td: cell("td"),
  th: cell("th"),
};

/** The line that names the page, wherever its document has it (pages-live-document.md §4.1): what stands above it, and the rest. */
function splitTitle(body: string, fallback: string): { above: string; title: string; rest: string } {
  const line = pageTitleLine(body);
  const title = sanitizePageTitle(line?.title);
  return line && title ? { above: body.slice(0, line.start), title, rest: body.slice(line.end + 1) }
    : { above: "", title: sanitizePageTitle(fallback) ?? fallback, rest: body };
}

const PAGE_UPDATED = new Intl.DateTimeFormat("en", {
  year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC",
});

export const PUBLIC_PAGE_SHELL_CLASS = "site-page public-page bg-[var(--app-panel-paper)]! text-foreground!";
export const PUBLIC_PAGE_BAR_CLASS =
  "public-page-bar sticky top-0 z-10 flex h-[52px] items-center justify-between gap-4 bg-[linear-gradient(var(--app-panel-paper)_70%,transparent)] pr-[14px] pl-4";
export const PUBLIC_PAGE_BRAND_CLASS = "public-page-brand shrink-0 gap-[6px]";
export const PUBLIC_PAGE_SHEET_CLASS =
  "public-page-sheet mx-auto w-full max-w-[var(--app-public-page-column-max-width)] px-12 pt-[72px] pb-[120px] max-md:px-6 max-md:pt-7 max-md:pb-20";
export const PUBLIC_PAGE_TITLE_CLASS =
  "public-page-title text-[40px] leading-[1.2] font-extrabold tracking-[-0.01em] text-balance max-md:text-[30px]";

/**
 * A page at its reader address, as everyone who may read it sees it: drawn on the server for a public page,
 * and in the browser for a page shared with its signed-in reader. `live` keeps it current.
 */
export function PublicPageDocument({ page, present, live, signedIn = false, kind = "page", jsonLd, openInAppHref }: {
  page: PublicPage; present: PublicPagePresent[]; live: ReactNode;
  /** Read by someone signed in, whose session reads what the page shows; otherwise as anyone. */
  signedIn?: boolean;
  /** Whether this reader document is a Memory Page or a Flow Channel. */
  kind?: PublicShareKind;
  /** Pre-escaped `schema.org/Article` JSON-LD for public pages. */
  jsonLd?: string;
  /** App workspace URL for Space members viewing a public page on a split site origin. */
  openInAppHref?: string;
}) {
  const { spaceId } = page;
  const language = publicPageLanguage(page);
  const locale = language === "zh-CN" ? "zh" : "en";
  const words = BYLINE[locale];
  const { above, title, rest } = splitTitle(page.body, page.title);
  const text = (markdown: string, extra?: Components) => <Markdown remarkPlugins={markdownRemarkPlugins}
    urlTransform={publicPageUrl(page, signedIn ? "signed-in" : "public")}
    components={extra ? { ...publicPageComponents, ...extra } : publicPageComponents}>{markdown}</Markdown>;
  const canonicalUrl = publicPageCanonicalUrl(page, kind);
  const working = present.filter((person) => person.activity === "editing");
  const writers = [...present.filter((person) => person.kind === "agent" || person.activity === "editing"),
    ...page.authors.filter((author) => !present.some((person) => person.name === author.label))
      .map((author) => ({ name: author.label, color: "var(--muted-foreground)", kind: author.kind, activity: null }))]
    .map((writer) => ({ ...writer, working: writer.activity === "editing" }));
  const names = (list: { name: string }[]) => list.map((writer) => writer.name).join(", ");
  const updated = new Date(page.updatedAt);
  const documentClass = "page-document public-page-document pb-0! text-[16px]! whitespace-normal!";
  return (
    <div className={PUBLIC_PAGE_SHELL_CLASS} data-testid="public-page">
      {!signedIn && jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLd }}
        />
      )}
      {live}
      <header className={PUBLIC_PAGE_BAR_CLASS}>
        <nav className="public-page-crumbs flex min-w-0 items-center gap-2 text-[14px] text-muted-foreground" aria-label="Breadcrumb">
          <span className="public-page-crumb truncate max-md:hidden">{page.spaceName}</span>
          <span aria-hidden className="public-page-crumb-gap opacity-50 max-md:hidden">/</span>
          <span className="public-page-crumb truncate font-[550] text-foreground" aria-current="page">{page.title}</span>
        </nav>
        <div className="flex shrink-0 items-center gap-3">
          {page.publicHistoryEnabled === true && (
            <PublicPageHistoryTrigger
              kind={kind}
              spaceId={page.spaceId}
              targetId={page.pageId}
              publicId={page.publicId}
              headRevision={page.headRevision}
            />
          )}
          {!signedIn && (
            <PublicPageHeaderShare canonicalUrl={canonicalUrl} title={title} locale={locale} />
          )}
          {!signedIn && openInAppHref && (
            <OpenInAppLink
              href={openInAppHref}
              className="rounded-full px-2.5 py-1 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
            />
          )}
          <BrandMark href={new URL(localizedPath(locale, "/"), publicSiteUrl).href} className={PUBLIC_PAGE_BRAND_CLASS} iconClassName="size-6"
            iconSrc="/brand/xmatrix-icon-transparent-128.png" wordmarkClassName="text-[15px]" />
        </div>
      </header>
      <main className={PUBLIC_PAGE_SHEET_CLASS} lang={language}>
        {above.trim() && <div className={documentClass}>{text(above)}</div>}
        <h1 className={PUBLIC_PAGE_TITLE_CLASS}>{title}</h1>
        {writers.length > 0 && (
          <p className="public-page-byline mt-[14px] mb-8 flex flex-wrap items-center gap-x-2 gap-y-[6px] text-[14px] text-muted-foreground max-md:mb-6 max-md:text-[13px]" data-testid="public-page-byline">
            <PublicPageFaces writers={writers} />
            <span>{working.length > 0 ? words.editing(names(working)) : words.kept(names(writers))}</span>
            <span aria-hidden>·</span>
            <time dateTime={page.updatedAt} title={`${PAGE_UPDATED.format(updated)} UTC`}>
              {words.updated(ago(page.updatedAt, words.rtf))}
            </time>
          </p>
        )}
        <PublicInteractiveArticleBody
          kind={kind}
          publicId={page.publicId}
          pageId={page.pageId}
          spaceId={spaceId}
          openToJoin={page.openToJoin}
          title={title}
          body={page.body}
          canonicalUrl={canonicalUrl}
          locale={locale}
          signedIn={signedIn}
          renderArticle={(polls, onVote) => (
            <article className={documentClass}>
              {text(rest, {
                pre: ({ children, ...props }) => (
                  <PublicMarkdownPre {...withoutNode(props)} locale={locale} polls={polls} onVote={onVote}>
                    {children}
                  </PublicMarkdownPre>
                ),
              })}
            </article>
          )}
        />
        {page.children.length > 0 && (
          <nav className="public-page-children mt-10 flex flex-col gap-[6px] text-[15px] [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-[2px]" aria-label="Pages below">
            {page.children.map((child) => {
              if (child.publicId) {
                const localPath = unifiedSharePath("page", {
                  publicId: child.publicId,
                  publicSlug: child.publicSlug,
                  title: child.title,
                  published: !signedIn,
                });
                return (
                  <ShareChildLink
                    key={child.pageId}
                    canonicalHref={`${shareSiteUrl.origin}${localPath}`}
                    localPath={localPath}
                  >
                    {child.title}
                  </ShareChildLink>
                );
              }
              return (
                <Link key={child.pageId} href={`/p/${encodeURIComponent(spaceId)}/${encodeURIComponent(child.pageId)}`}>
                  {child.title}
                </Link>
              );
            })}
          </nav>
        )}
        {!signedIn ? (
          <PublicPageFooterCta
            canonicalUrl={canonicalUrl}
            title={title}
            kind={kind}
            publicId={page.publicId}
            pageId={page.pageId}
            spaceId={spaceId}
            openToJoin={page.openToJoin}
            locale={locale}
          />
        ) : page.openToJoin ? (
          <Link className="public-page-join mt-8 inline-block font-semibold text-foreground underline underline-offset-[2px]" href={appHref(`/spaces/join/${encodeURIComponent(spaceId)}`)}>
            Take part in this project
          </Link>
        ) : null}
      </main>
      {Boolean(page.publicId) && (
        <PublicPageInteractiveChrome canonicalUrl={canonicalUrl} title={title} locale={locale} />
      )}
      <PublicPageOutline body={page.body} />
    </div>
  );
}
