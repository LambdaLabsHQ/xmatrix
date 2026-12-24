"use client";

import {
  isValidElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type FormEvent,
  type ReactNode,
} from "react";
import { ArrowUpDown, Check, Copy, MessageSquare, RotateCcw, Search, Sparkles, ThumbsUp, X } from "lucide-react";
import type { PublicShareKind } from "@xmatrix/protocol";
import { MermaidMarkdownPre } from "@/components/document/mermaid-diagram";
import { actionClass } from "@/components/ui/action-tone";
import { noticeClass, statusInkClass } from "@/components/ui/status-tone";
import { buildPublicSignupPath } from "@/lib/pages/public-share-x";
import { appHref } from "@/lib/site-url";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import {
  PUBLIC_COMMENT_DRAFT_EVENT,
  type PublicCommentDraftDetail,
} from "./public-page-engagement";
import {
  evaluateCalcFormula,
  parseCalcBlock,
  parseChecklistBlock,
  parseCompareBlock,
  parseFaqBlock,
  parsePollBlock,
  type CalcBlockData,
  type ChecklistBlockData,
  type CompareBlockData,
  type FaqBlockData,
  type PollBlockData,
} from "@/lib/pages/interactive-blocks";

export interface PublicPollCounts {
  readonly counts: readonly number[];
  readonly total: number;
  readonly viewerOption?: number | null;
}

export interface PublicCommentItem {
  readonly id: string;
  readonly authorName: string;
  readonly body: string;
  readonly quote?: string | null;
  readonly sectionHash?: string | null;
  readonly createdAt: string;
}

export interface PublicEngagementSnapshot {
  readonly reactions: { readonly helpful: number; readonly insightful: number };
  readonly viewerReactions: readonly string[];
  readonly polls: Readonly<Record<string, PublicPollCounts>>;
  readonly comments: readonly PublicCommentItem[];
}

function extractCodeBlock(children: ReactNode): { language: string; source: string } | null {
  const child = Array.isArray(children) ? children[0] : children;
  if (!isValidElement<{ className?: string; children?: ReactNode }>(child)) return null;
  const className = typeof child.props?.className === "string" ? child.props.className : "";
  const match = /\blanguage-([a-z0-9-]+)\b/iu.exec(className);
  if (!match) return null;
  const raw = child.props.children;
  const source = typeof raw === "string" ? raw : Array.isArray(raw) ? raw.map(String).join("") : "";
  return { language: match[1]!.toLowerCase(), source };
}

function formatCalcNumber(value: number): string {
  if (Math.abs(value) >= 1000) {
    return new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value);
  }
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/u, "");
}

function compareCells(a: string, b: string): number {
  const na = Number(a.replace(/[^0-9.-]/gu, ""));
  const nb = Number(b.replace(/[^0-9.-]/gu, ""));
  if (a.trim() && b.trim() && Number.isFinite(na) && Number.isFinite(nb) && /\d/u.test(a) && /\d/u.test(b)) {
    return na - nb;
  }
  return a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });
}

const CARD_SHELL = "my-6 overflow-hidden rounded-2xl border border-foreground/12 bg-foreground/[0.02] p-5";

function PublicCompareBlock({ data, locale }: { readonly data: CompareBlockData; readonly locale: "en" | "zh" }) {
  const [query, setQuery] = useState("");
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? data.rows.filter((row) => row.some((cell) => cell.toLowerCase().includes(q)))
      : [...data.rows];
    if (sortCol !== null) {
      filtered.sort((a, b) => {
        const cmp = compareCells(a[sortCol] ?? "", b[sortCol] ?? "");
        return sortDir === "asc" ? cmp : -cmp;
      });
    }
    return filtered;
  }, [data.rows, query, sortCol, sortDir]);

  const toggleSort = (col: number) => {
    if (sortCol === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(col);
      setSortDir("asc");
    }
  };

  return (
    <section className={CARD_SHELL} data-testid="public-interactive-compare">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {data.title && <h3 className="m-0! text-[16px]! font-bold text-foreground">{data.title}</h3>}
        <label className="relative flex min-w-[180px] flex-1 max-w-[260px] items-center">
          <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={locale === "zh" ? "筛选对比项…" : "Filter rows…"}
            className="h-8 w-full rounded-full border border-foreground/12 bg-background/80 pr-3 pl-8 text-[13px] text-foreground outline-none focus:border-foreground/35"
          />
        </label>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[14px]">
          <thead>
            <tr className="border-b border-foreground/12">
              {data.headers.map((header, idx) => (
                <th key={idx} className="px-3 py-2 font-semibold text-foreground">
                  <button
                    type="button"
                    onClick={() => toggleSort(idx)}
                    className="inline-flex items-center gap-1 hover:opacity-75"
                  >
                    <span>{header}</span>
                    <ArrowUpDown className="size-3 opacity-50" aria-hidden="true" />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row, rIdx) => (
              <tr key={rIdx} className="border-b border-foreground/8 last:border-b-0 hover:bg-foreground/[0.025]">
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className={`px-3 py-2 ${cIdx === 0 ? "font-medium text-foreground" : "text-muted-foreground"}`}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
            {visibleRows.length === 0 && (
              <tr>
                <td colSpan={data.headers.length} className="px-3 py-4 text-center text-[13px] text-muted-foreground">
                  {locale === "zh" ? "无匹配项" : "No matching rows"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function PublicChecklistBlock({ data, locale }: { readonly data: ChecklistBlockData; readonly locale: "en" | "zh" }) {
  const [checked, setChecked] = useState<boolean[]>(() => data.items.map((item) => item.checked));
  const doneCount = checked.filter(Boolean).length;
  const pct = Math.round((doneCount / Math.max(1, checked.length)) * 100);

  return (
    <section className={CARD_SHELL} data-testid="public-interactive-checklist">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          {data.title && <h3 className="m-0! text-[16px]! font-bold text-foreground">{data.title}</h3>}
          <p className="m-0! mt-0.5 text-[12.5px] text-muted-foreground">
            {locale === "zh" ? `已完成 ${doneCount} / ${checked.length}（${pct}%）` : `${doneCount} of ${checked.length} completed (${pct}%)`}
          </p>
        </div>
        {doneCount > 0 && (
          <button
            type="button"
            onClick={() => setChecked(data.items.map((item) => item.checked))}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] text-muted-foreground hover:bg-foreground/6 hover:text-foreground"
          >
            <RotateCcw className="size-3" aria-hidden="true" />
            <span>{locale === "zh" ? "重置" : "Reset"}</span>
          </button>
        )}
      </div>
      <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-foreground/10">
        <div className="h-full rounded-full bg-foreground transition-all duration-200" style={{ width: `${pct}%` }} />
      </div>
      <ul className="m-0! list-none! space-y-2 p-0!">
        {data.items.map((item, idx) => (
          <li key={idx} className="m-0!">
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-foreground/[0.04]">
              <input
                type="checkbox"
                checked={checked[idx] ?? false}
                onChange={() => setChecked((prev) => prev.map((v, i) => (i === idx ? !v : v)))}
                className="mt-1 size-4 accent-foreground"
              />
              <span className={`text-[14.5px] leading-snug ${checked[idx] ? "text-muted-foreground line-through" : "text-foreground"}`}>
                {item.text}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PublicCalcBlock({ data }: { readonly data: CalcBlockData }) {
  const [values, setValues] = useState<Record<string, number>>(() =>
    Object.fromEntries(data.inputs.map((item) => [item.name, item.defaultValue])),
  );

  return (
    <section className={CARD_SHELL} data-testid="public-interactive-calc">
      {data.title && <h3 className="m-0! mb-4 text-[16px]! font-bold text-foreground">{data.title}</h3>}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3.5">
          {data.inputs.map((input) => {
            const current = values[input.name] ?? input.defaultValue;
            return (
              <label key={input.name} className="block">
                <span className="mb-1 flex items-center justify-between text-[13.5px]">
                  <span className="font-medium text-foreground">{input.label}</span>
                  <span className="font-mono text-[13px] font-semibold text-foreground">{formatCalcNumber(current)}</span>
                </span>
                <input
                  type="range"
                  min={input.min}
                  max={input.max}
                  step={input.step}
                  value={current}
                  onChange={(event) => {
                    const next = Number(event.target.value);
                    if (Number.isFinite(next)) {
                      setValues((prev) => ({ ...prev, [input.name]: next }));
                    }
                  }}
                  className="w-full accent-foreground"
                />
              </label>
            );
          })}
        </div>
        <div className="flex flex-col justify-center gap-3 rounded-xl border border-foreground/10 bg-background/70 p-4">
          {data.outputs.map((output) => {
            const computed = evaluateCalcFormula(output.expr, values);
            return (
              <div key={output.name}>
                <div className="text-[12.5px] font-medium text-muted-foreground">{output.label}</div>
                <div className="mt-0.5 text-[24px] font-extrabold tracking-tight text-foreground">
                  {computed !== null ? formatCalcNumber(computed) : "—"}
                  {output.unit && <span className="ml-1.5 text-[14px] font-medium text-muted-foreground">{output.unit}</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function PublicFaqBlock({ data }: { readonly data: FaqBlockData }) {
  return (
    <section className={CARD_SHELL} data-testid="public-interactive-faq">
      {data.title && <h3 className="m-0! mb-3 text-[16px]! font-bold text-foreground">{data.title}</h3>}
      <div className="divide-y divide-foreground/10">
        {data.items.map((item, idx) => (
          <details key={idx} className="group py-2.5 first:pt-0 last:pb-0">
            <summary className="cursor-pointer list-none font-semibold text-[15px] text-foreground marker:content-none flex items-center justify-between gap-2">
              <span>{item.question}</span>
              <span className="text-muted-foreground transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="m-0! mt-2 text-[14.5px] leading-relaxed text-muted-foreground">{item.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function PublicPollBlock({
  data,
  pollState,
  onVote,
  locale,
}: {
  readonly data: PollBlockData;
  readonly pollState?: PublicPollCounts;
  readonly onVote?: (pollId: string, optionIndex: number, optionCount: number) => Promise<void>;
  readonly locale: "en" | "zh";
}) {
  const [submitting, setSubmitting] = useState(false);
  const [localChoice, setLocalChoice] = useState<number | null>(null);
  const selected = pollState?.viewerOption ?? localChoice;
  const counts = pollState?.counts ?? data.options.map(() => 0);
  const total = pollState?.total ?? (localChoice !== null ? 1 : 0);

  const handleVote = async (idx: number) => {
    if (submitting) return;
    setLocalChoice(idx);
    if (!onVote) return;
    setSubmitting(true);
    try {
      await onVote(data.id, idx, data.options.length);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className={CARD_SHELL} data-testid="public-interactive-poll">
      <h3 className="m-0! mb-3 text-[16px]! font-bold text-foreground">{data.question}</h3>
      <div className="space-y-2">
        {data.options.map((opt, idx) => {
          const count = counts[idx] ?? (localChoice === idx && !pollState ? 1 : 0);
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          const isChosen = selected === idx;
          return (
            <button
              key={idx}
              type="button"
              disabled={submitting}
              onClick={() => void handleVote(idx)}
              className={`relative flex w-full items-center justify-between overflow-hidden rounded-xl border px-3.5 py-2.5 text-left text-[14px] transition-colors ${
                isChosen ? "border-foreground/45 bg-foreground/[0.06] font-semibold" : "border-foreground/12 hover:bg-foreground/[0.04]"
              }`}
            >
              {selected !== null && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 bg-foreground/[0.07] transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              )}
              <span className="relative z-10 flex items-center gap-2 text-foreground">
                {isChosen && <Check className="size-3.5 shrink-0" aria-hidden="true" />}
                <span>{opt}</span>
              </span>
              {selected !== null && (
                <span className="relative z-10 text-[12.5px] font-medium text-muted-foreground">
                  {pct}% ({count})
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="m-0! mt-2.5 text-[12px] text-muted-foreground">
        {total > 0
          ? (locale === "zh" ? `共 ${total} 票` : `${total} ${total === 1 ? "vote" : "votes"}`)
          : (locale === "zh" ? "点击选项参与投票" : "Click an option to vote")}
      </p>
    </section>
  );
}

/**
 * Drop-in `<pre>` renderer for public Markdown documents: turns `xmatrix-compare`, `xmatrix-checklist`,
 * `xmatrix-calc`, `xmatrix-faq`, and `xmatrix-poll` fenced blocks into SSR-friendly interactive blocks,
 * and delegates all other code fences (including Mermaid/KaTeX) to `MermaidMarkdownPre`.
 */
export function PublicMarkdownPre({
  children,
  locale,
  polls,
  onVote,
  ...props
}: ComponentPropsWithoutRef<"pre"> & {
  "data-math-formula"?: string;
  "data-math-raw"?: string;
  readonly locale: "en" | "zh";
  readonly polls?: Readonly<Record<string, PublicPollCounts>>;
  readonly onVote?: (pollId: string, optionIndex: number, optionCount: number) => Promise<void>;
}) {
  const code = extractCodeBlock(children);
  if (code) {
    if (code.language === "xmatrix-compare") {
      const parsed = parseCompareBlock(code.source);
      if (parsed) return <PublicCompareBlock data={parsed} locale={locale} />;
    }
    if (code.language === "xmatrix-checklist") {
      const parsed = parseChecklistBlock(code.source);
      if (parsed) return <PublicChecklistBlock data={parsed} locale={locale} />;
    }
    if (code.language === "xmatrix-calc") {
      const parsed = parseCalcBlock(code.source);
      if (parsed) return <PublicCalcBlock data={parsed} />;
    }
    if (code.language === "xmatrix-faq") {
      const parsed = parseFaqBlock(code.source);
      if (parsed) return <PublicFaqBlock data={parsed} />;
    }
    if (code.language === "xmatrix-poll") {
      const parsed = parsePollBlock(code.source);
      if (parsed) return <PublicPollBlock data={parsed} pollState={polls?.[parsed.id]} onVote={onVote} locale={locale} />;
    }
  }
  return <MermaidMarkdownPre {...props}>{children}</MermaidMarkdownPre>;
}

/**
 * Interactive community participation bar + public reader Q&A comments + Copy-Markdown-for-AI
 * rendered on published public Pages and Flows.
 */
export function PublicEngagementSection({
  kind,
  publicId,
  pageId,
  spaceId,
  openToJoin,
  signedIn,
  title,
  body,
  canonicalUrl,
  locale,
  engagement,
  onRefresh,
}: {
  readonly kind: PublicShareKind;
  readonly publicId: string | null | undefined;
  readonly pageId: string;
  readonly spaceId: string;
  readonly openToJoin: boolean;
  readonly signedIn: boolean;
  readonly title: string;
  readonly body: string;
  readonly canonicalUrl: string;
  readonly locale: "en" | "zh";
  readonly engagement: PublicEngagementSnapshot | null;
  readonly onRefresh: () => Promise<void>;
}) {
  const [authorName, setAuthorName] = useState("");
  const [commentBody, setCommentBody] = useState("");
  const [draftQuote, setDraftQuote] = useState<PublicCommentDraftDetail | null>(null);
  const [justPosted, setJustPosted] = useState(false);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);
  const [reacting, setReacting] = useState<string | null>(null);
  const commentBoxRef = useRef<HTMLTextAreaElement | null>(null);

  const kindCode = kind === "channel" ? "f" : "p";
  const canEngage = Boolean(publicId);
  const signupHref = appHref(buildPublicSignupPath(kind, publicId ?? pageId));
  const joinHref = appHref(`/spaces/join/${encodeURIComponent(spaceId)}`);

  useEffect(() => {
    if (!canEngage) return;
    const onDraft = (event: Event) => {
      const detail = (event as CustomEvent<PublicCommentDraftDetail>).detail;
      if (!detail?.quote) return;
      setDraftQuote(detail);
      setJustPosted(false);
      window.requestAnimationFrame(() => {
        commentBoxRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        commentBoxRef.current?.focus();
      });
    };
    window.addEventListener(PUBLIC_COMMENT_DRAFT_EVENT, onDraft);
    return () => window.removeEventListener(PUBLIC_COMMENT_DRAFT_EVENT, onDraft);
  }, [canEngage]);

  const handleReact = async (reaction: "helpful" | "insightful") => {
    if (!publicId || reacting) return;
    setReacting(reaction);
    try {
      await xmatrixApiRequest<{ active: boolean }>({
        url: "/api/public/engagement/react",
        method: "POST",
        body: { kind: kindCode, publicId, reaction },
      });
      await onRefresh();
    } finally {
      setReacting(null);
    }
  };

  const handleCommentSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = commentBody.trim();
    if (!publicId || !trimmed || posting) return;
    setPosting(true);
    setError(null);
    try {
      await xmatrixApiRequest<{ comment: PublicCommentItem }>({
        url: "/api/public/engagement/comments",
        method: "POST",
        body: {
          kind: kindCode,
          publicId,
          authorName: authorName.trim() || undefined,
          body: trimmed,
          quote: draftQuote?.quote ?? undefined,
          sectionHash: draftQuote?.sectionHash ?? undefined,
        },
      });
      setCommentBody("");
      setDraftQuote(null);
      setJustPosted(true);
      await onRefresh();
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message
          ? caught.message
          : (locale === "zh" ? "发送失败，请稍后重试" : "Could not post comment"),
      );
    } finally {
      setPosting(false);
    }
  };

  const handleCopyMarkdown = () => {
    const markdownForAi = `<!-- Source: ${canonicalUrl} -->\n# ${title}\n\n${body.trim()}\n`;
    void navigator.clipboard?.writeText(markdownForAi).then(() => {
      setCopiedMd(true);
      window.setTimeout(() => setCopiedMd(false), 1600);
    }).catch(() => {});
  };

  const helpful = engagement?.reactions.helpful ?? 0;
  const insightful = engagement?.reactions.insightful ?? 0;
  const comments = engagement?.comments ?? [];

  return (
    <section className="mt-12 border-t border-foreground/10 pt-8" data-testid="public-engagement-section">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {([
            {
              id: "helpful" as const,
              icon: ThumbsUp,
              label: locale === "zh" ? "有帮助" : "Helpful",
              count: helpful,
            },
            {
              id: "insightful" as const,
              icon: Sparkles,
              label: locale === "zh" ? "有启发" : "Insightful",
              count: insightful,
            },
          ]).map(({ id, icon: Icon, label, count }) => (
            <button
              key={id}
              type="button"
              disabled={!canEngage || reacting !== null}
              onClick={() => void handleReact(id)}
              data-testid={`public-react-${id}`}
              className={actionClass(
                { variant: engagement?.viewerReactions.includes(id) ? "primary" : "secondary", size: "md" },
                "rounded-full",
              )}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              <span>{label}</span>
              {count > 0 && <span className="font-semibold">{count}</span>}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={handleCopyMarkdown}
          data-testid="public-copy-markdown-ai"
          className={actionClass({ variant: "quiet", size: "md" }, "rounded-full")}
        >
          {copiedMd ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          <span>{copiedMd ? (locale === "zh" ? "已复制 Markdown" : "Copied Markdown") : (locale === "zh" ? "复制 Markdown 给 AI" : "Copy Markdown for AI")}</span>
        </button>
      </div>

      {canEngage && (
        <div className="mt-8">
          <h2 className="flex items-center gap-2 text-[17px] font-bold text-foreground">
            <MessageSquare className="size-4" aria-hidden="true" />
            <span>
              {locale === "zh" ? `读者提问与讨论（${comments.length}）` : `Questions & Discussion (${comments.length})`}
            </span>
          </h2>
          <form onSubmit={(e) => void handleCommentSubmit(e)} className="mt-3 space-y-2.5">
            {draftQuote && (
              <div
                data-testid="public-comment-draft-quote"
                className="flex items-start justify-between gap-2 rounded-xl border-l-2 border-foreground/40 bg-foreground/[0.04] px-3 py-2 text-[13px] text-muted-foreground"
              >
                <span className="line-clamp-2 italic">“{draftQuote.quote}”</span>
                <button
                  type="button"
                  onClick={() => setDraftQuote(null)}
                  aria-label={locale === "zh" ? "移除引用" : "Remove quote"}
                  className="shrink-0 rounded-full p-0.5 hover:bg-foreground/10 hover:text-foreground"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                maxLength={60}
                value={authorName}
                onChange={(event) => setAuthorName(event.target.value)}
                placeholder={locale === "zh" ? "你的昵称或 @X账号（选填）" : "Your name or @handle (optional)"}
                className="h-9 min-w-[200px] flex-1 max-w-[280px] rounded-xl border border-foreground/12 bg-background/70 px-3 text-[13.5px] text-foreground outline-none focus:border-foreground/35"
              />
            </div>
            <textarea
              ref={commentBoxRef}
              rows={2}
              maxLength={600}
              value={commentBody}
              onChange={(event) => setCommentBody(event.target.value)}
              placeholder={locale === "zh" ? "划选正文可直接引用评论，或在此提问与讨论（无需连机或登录）…" : "Highlight any passage to quote-comment, or ask a question here (no login or local setup needed)…"}
              className="w-full resize-y rounded-xl border border-foreground/12 bg-background/70 px-3.5 py-2.5 text-[14px] text-foreground outline-none focus:border-foreground/35"
            />
            {error && <p role="alert" className={statusInkClass("alert", "text-[12.5px]")}>{error}</p>}
            {justPosted && !signedIn && (
              <div
                role="status"
                data-testid="public-comment-viewer-nudge"
                className={noticeClass("settled", "flex flex-wrap items-center justify-between gap-2 text-[13px]")}
              >
                <span>
                  {locale === "zh"
                    ? "评论已发布！以免费 viewer 身份阅读评论无需连机；需要编辑或 @agent 时再加入。"
                    : "Comment posted! Read and comment free as a viewer — no local setup needed. Sign in when you want to edit or @agent."}
                </span>
                <a
                  href={openToJoin ? joinHref : signupHref}
                  className={actionClass({ variant: "primary", size: "sm" }, "rounded-full")}
                >
                  {openToJoin
                    ? (locale === "zh" ? "免费加入" : "Join as free viewer")
                    : (locale === "zh" ? "免费试用 xMatrix" : "Try xMatrix free")}
                </a>
              </div>
            )}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={posting || !commentBody.trim()}
                className={actionClass({ variant: "primary", size: "sm" }, "rounded-full px-4")}
              >
                {posting ? (locale === "zh" ? "发送中…" : "Posting…") : (locale === "zh" ? "发表评论" : "Post comment")}
              </button>
            </div>
          </form>

          {comments.length > 0 && (
            <ul className="mt-5 space-y-3">
              {comments.map((comment) => (
                <li key={comment.id} className="rounded-xl border border-foreground/10 bg-foreground/[0.02] px-4 py-3">
                  <div className="flex items-center justify-between gap-2 text-[12.5px] text-muted-foreground">
                    <span className="font-semibold text-foreground">{comment.authorName}</span>
                    <time dateTime={comment.createdAt}>{comment.createdAt.slice(0, 10)}</time>
                  </div>
                  {comment.quote && (
                    <blockquote className="mt-2 border-l-2 border-foreground/25 pl-2.5 text-[13px] italic text-muted-foreground">
                      {comment.sectionHash ? (
                        <a href={comment.sectionHash} className="hover:text-foreground hover:underline">
                          “{comment.quote}”
                        </a>
                      ) : (
                        <span>“{comment.quote}”</span>
                      )}
                    </blockquote>
                  )}
                  <p className="mt-1.5 text-[14px] leading-relaxed whitespace-pre-wrap text-foreground/90">{comment.body}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

/** Hook that fetches & mutates server-persisted polls, reactions, and comments for a public document. */
export function usePublicEngagement(kind: PublicShareKind, publicId: string | null | undefined, enabled: boolean) {
  const [snapshot, setSnapshot] = useState<PublicEngagementSnapshot | null>(null);
  const kindCode = kind === "channel" ? "f" : "p";

  const refresh = useCallback(async () => {
    if (!publicId || !enabled) return;
    try {
      const data = await xmatrixApiRequest<PublicEngagementSnapshot>({
        url: `/api/public/engagement?kind=${kindCode}&publicId=${encodeURIComponent(publicId)}`,
        method: "GET",
      });
      setSnapshot(data);
    } catch {
      // Non-fatal: page remains fully readable even if engagement fetch fails.
    }
  }, [kindCode, publicId, enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const vote = async (pollId: string, optionIndex: number, optionCount: number) => {
    if (!publicId) return;
    await xmatrixApiRequest<{ ok: boolean }>({
      url: "/api/public/engagement/vote",
      method: "POST",
      body: { kind: kindCode, publicId, pollId, optionIndex, optionCount },
    });
    await refresh();
  };

  return { snapshot, refresh, vote };
}

/**
 * Interactive article body + engagement section wrapper: provides live poll counts and
 * renders reactions, Copy-Markdown-for-AI, and reader Q&A comments below the article.
 */
export function PublicInteractiveArticleBody({
  kind,
  publicId,
  pageId,
  spaceId,
  openToJoin,
  title,
  body,
  canonicalUrl,
  locale,
  signedIn,
  renderArticle,
}: {
  readonly kind: PublicShareKind;
  readonly publicId: string | null | undefined;
  readonly pageId: string;
  readonly spaceId: string;
  readonly openToJoin: boolean;
  readonly title: string;
  readonly body: string;
  readonly canonicalUrl: string;
  readonly locale: "en" | "zh";
  readonly signedIn: boolean;
  readonly renderArticle: (
    polls: Readonly<Record<string, PublicPollCounts>> | undefined,
    onVote: (pollId: string, optionIndex: number, optionCount: number) => Promise<void>,
  ) => ReactNode;
}) {
  const showEngagement = Boolean(publicId);
  const { snapshot, refresh, vote } = usePublicEngagement(kind, publicId, showEngagement);
  return (
    <>
      {renderArticle(snapshot?.polls, vote)}
      {showEngagement && (
        <PublicEngagementSection
          kind={kind}
          publicId={publicId}
          pageId={pageId}
          spaceId={spaceId}
          openToJoin={openToJoin}
          signedIn={signedIn}
          title={title}
          body={body}
          canonicalUrl={canonicalUrl}
          locale={locale}
          engagement={snapshot}
          onRefresh={refresh}
        />
      )}
    </>
  );
}
