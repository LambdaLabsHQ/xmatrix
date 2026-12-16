"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import * as awarenessProtocol from "y-protocols/awareness";
import * as Y from "yjs";
import { PAGE_DOCUMENT_FRAGMENT, type FaceOf, type PageSummary } from "@xmatrix/protocol";
import { DocumentSurface } from "@/components/document/document-surface";
import {
  MobileCursorRail,
  useIsMobileCursorViewport,
  useMobileCaretPositions,
  type MobileCursorRailItem,
} from "@/components/dashboard/mobile-cursor-rail";
import { formatPageAwarenessActivity } from "@/components/pages/page-cursor-dom";
import { PageEditor, type PageEditorSession } from "@/components/pages/page-editor";
import { PageHeader } from "@/components/pages/page-header";
import { editPageMarkdown } from "@/lib/pages/page-markdown-edit";
import { pageMentions, type PageReferenceTargets } from "@/components/pages/page-reference-chips";

/* The real Memory Page surface (DocumentSurface + PageHeader + PageEditor +
   MobileCursorRail), bound to a local Yjs document: a person and three Agents
   co-edit in real time with unified solid vendor-icon cursors on desktop and
   the fixed-X right-edge avatar rail on phones. Nothing here reaches a Hub. */

interface Writer {
  id: number;
  actorId: string;
  name: string;
  color: string;
  harness?: string;
  kind: "agent" | "user";
  block: string;
}

const PERSON: Writer = { id: 41_001, actorId: "preview-alex", name: "Alex", color: "#4b6382", kind: "user", block: "decided" };
const AGENTS: Writer[] = [
  { id: 41_101, actorId: "preview-claude-1", name: "claude:1", color: "#b85a3b", harness: "claude", kind: "agent", block: "where-it-stands" },
  { id: 41_202, actorId: "preview-codex-1", name: "codex:1", color: "#2f6f5e", harness: "codex", kind: "agent", block: "workstreams" },
  { id: 41_303, actorId: "preview-cursor-1", name: "cursor:1", color: "#7a5389", harness: "cursor", kind: "agent", block: "workstreams" },
];
const ALL_WRITERS: readonly Writer[] = [PERSON, ...AGENTS];
const [CLAUDE, CODEX, CURSOR] = AGENTS as [Writer, Writer, Writer];
const BLOCK_SECTION: Record<string, string> = {
  "where-it-stands": "Overview · 24h",
  decided: "Decided",
  workstreams: "Workstreams",
};

const PREVIEW_PAGE: PageSummary = {
  pageId: "preview-launch-5",
  parentPageId: null,
  title: "Launch: xMatrix 5.0",
  position: "a0",
  accessMode: "open",
  headRevision: 14,
  agentSuggestOnly: false,
  canEdit: true,
  updatedAt: "2026-12-16T12:00:00.000Z",
  publishedAt: null,
  governance: false,
};
const PREVIEW_PAGES: readonly PageSummary[] = [PREVIEW_PAGE];
const noop = () => {};

// One project split four ways in xMatrix 5.0 Memory: Overview briefing, Decisions, and Workstreams.
// Each workstream is a task: its name in bold, its owner by @, and where it stands, ticked when done.
const START = {
  stands: "> Kick-off complete. Three Flows active across Web, iOS, and Space Dream.",
  decided: "- Unify Flow and Memory on one live document engine.",
  web: "- [ ] **Flow editor** · @claude — borderless blocks, checks 4/5",
  mobile: "- [ ] **iOS 5.0 shell** · @codex — Flow cold-start at 80%",
  dream: "- [ ] **Space Dream** · @cursor — indexing Memory tree",
  docs: "- [ ] **Docs & site** · Alex — updating 5.0 guide",
};
type Slots = typeof START;
// Where a pass ends, which is all a reader who asks for less motion sees.
const DONE: Slots = {
  ...START,
  stands: "> Flow, iOS 5.0, and Space Dream are verified. Memory synced. Ready to ship.",
  decided: "- Unify Flow and Memory on one live document engine.\n- Space Dream runs nightly and isolates restricted pages.",
  web: "- [x] **Flow editor** · @claude — merged, live in `5.0`",
  mobile: "- [x] **iOS 5.0 shell** · @codex — verified, submitted `5.0`",
  dream: "- [x] **Space Dream** · @cursor — consolidated 3 Flows into Memory",
};

function render(slots: Slots): string {
  return [
    "# Launch: xMatrix 5.0", "",
    "## Overview · 24h", "", slots.stands, "",
    "## Decided", "", slots.decided, "",
    "## Workstreams", "", [slots.web, slots.mobile, slots.dream, slots.docs].join("\n"), "",
  ].join("\n");
}

function writerFace(writer: Writer): FaceOf {
  return writer.kind === "agent"
    ? { kind: "agent", id: writer.actorId, name: writer.name, harness: writer.harness ?? null }
    : { kind: "user", id: writer.actorId, name: writer.name };
}

/** An @ in the page reads as the app's mention chip: the Agent's face and name. */
const REFERENCES: PageReferenceTargets = {
  pageTitle: () => null, channelName: () => null, openPage: () => {}, openChannel: () => {},
  mentions: pageMentions([], AGENTS.map((agent) => agent.harness!)),
};

/** A live page with its writers, all in this browser: what the editor reads and what the writers write. */
function createStage() {
  const doc = new Y.Doc();
  const awareness = new awarenessProtocol.Awareness(doc);
  awareness.setLocalStateField("user", { name: "You", color: "#71717a", kind: "user" });
  // The writers' edits come from one document, each under its writer's client, and reach the page as updates.
  const writing = new Y.Doc();
  writing.on("update", (update: Uint8Array) => Y.applyUpdate(doc, update, "session"));
  const presence = new Map<number, awarenessProtocol.Awareness>();
  for (const writer of ALL_WRITERS) {
    const own = new Y.Doc();
    own.clientID = writer.id;
    presence.set(writer.id, new awarenessProtocol.Awareness(own));
  }
  // Read-only and already in: nothing here is for Ctrl+Z to take back.
  const session: PageEditorSession = {
    doc,
    awareness,
    fragment: doc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT),
    synced: true,
    on: () => () => undefined,
    bindComposingGate: () => {},
    flushComposingUpdates: () => {},
  };
  let slots = { ...START };

  const caretAfter = (text: string, sectionHeading?: string): unknown => {
    const walk = (type: Y.XmlFragment | Y.XmlElement): Y.XmlText | null => {
      for (const child of type.toArray()) {
        if (child instanceof Y.XmlText && child.toString().includes(text)) return child;
        if (child instanceof Y.XmlElement) { const found = walk(child); if (found) return found; }
      }
      return null;
    };
    const root = writing.getXmlFragment(PAGE_DOCUMENT_FRAGMENT);
    let node: Y.XmlText | null = null;
    if (sectionHeading) {
      let inSection = false;
      for (const child of root.toArray()) {
        if (child instanceof Y.XmlElement && child.nodeName === "heading") {
          const headingText = child.toString().replace(/<[^>]+>/gu, "");
          if (inSection) break;
          if (headingText.includes(sectionHeading)) inSection = true;
          continue;
        }
        if (inSection && child instanceof Y.XmlElement) {
          const found = walk(child);
          if (found) { node = found; break; }
        }
      }
    }
    node ??= walk(root);
    if (!node) return null;
    const at = Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(node, node.toString().lastIndexOf(text) + text.length));
    return { anchor: at, head: at };
  };
  const say = (writer: Writer, activity: string, caret: string, block = writer.block) => {
    const own = presence.get(writer.id)!;
    own.setLocalState({
      user: {
        id: writer.actorId,
        name: writer.name,
        color: writer.color,
        kind: writer.kind,
        ...(writer.harness ? { harness: writer.harness } : {}),
      },
      activity,
      block,
      cursor: caretAfter(caret, BLOCK_SECTION[block]),
    });
    awarenessProtocol.applyAwarenessUpdate(awareness, awarenessProtocol.encodeAwarenessUpdate(own, [writer.id]), "session");
  };
  const slotBlock = (slot: keyof Slots): string => (slot === "stands" ? "where-it-stands" : slot === "decided" ? "decided" : "workstreams");
  const write = (writer: Writer, slot: keyof Slots, text: string) => {
    slots = { ...slots, [slot]: text };
    const own = writing.clientID;
    writing.clientID = writer.id;
    editPageMarkdown(writing, () => render(slots), writer.kind);
    writing.clientID = own;
    // The caret follows the words as the page holds them, without the markdown's markers.
    const line = text.trim().split("\n").at(-1)!.replace(/^(?:- (?:\[[ x]\] )?|> )/u, "").replace(/[`*]/gu, "");
    say(writer, writer.kind === "agent" ? "writing" : "editing", line.slice(-12), slotBlock(slot));
  };
  const reset = (to: Slots) => {
    slots = { ...to };
    editPageMarkdown(writing, () => render(slots), "session");
  };
  const leave = () => {
    for (const [id, own] of presence) {
      own.setLocalState(null);
      awarenessProtocol.applyAwarenessUpdate(awareness, awarenessProtocol.encodeAwarenessUpdate(own, [id]), "session");
    }
  };
  // The page holds its opening lines from the start, so it is never seen empty before it comes into view.
  reset(START);
  return { session, say, write, reset, leave };
}

type Stage = ReturnType<typeof createStage>;

/** One pass of the project moving forward; resolves when it is done, or as soon as `stopped` says so. */
async function play(stage: Stage, stopped: () => boolean) {
  const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
  const stream = async (writer: Writer, slot: keyof Slots, lead: string, text: string, msPerChar: number) => {
    const pieces = writer.kind === "user" ? [...text] : text.match(/\S+\s*|\s+/gu) ?? [];
    let written = lead;
    for (const piece of pieces) {
      if (stopped()) return;
      written += piece;
      stage.write(writer, slot, written);
      await sleep(Math.max(18, piece.length * msPerChar * (0.75 + Math.random() * 0.5)));
    }
  };
  const settle = (writer: Writer, line: string, block = writer.block) => stage.say(writer, writer.kind === "agent" ? "watching" : "viewing", line.slice(-12), block);
  stage.reset(START);
  stage.say(CLAUDE, "thinking", "checks 4/5", "workstreams");
  stage.say(CODEX, "thinking", "at 80%", "workstreams");
  stage.say(CURSOR, "thinking", "Memory tree", "workstreams");
  await sleep(1400);
  // Each owner moves its own line forward, at the same time.
  const claude = stream(CLAUDE, "web", "- [x] **Flow editor** · @claude — ", "merged, live in `5.0`", 32);
  await sleep(500);
  const codex = stream(CODEX, "mobile", "- [ ] **iOS 5.0 shell** · @codex — ", "TestFlight verified, ready to submit", 34);
  await sleep(700);
  const cursor = stream(CURSOR, "dream", "- [ ] **Space Dream** · @cursor — ", "consolidating 3 active Flows", 34);
  await Promise.all([claude, codex, cursor]);
  settle(CODEX, "to submit");
  settle(CURSOR, "active Flows");
  await sleep(500);
  await stream(CLAUDE, "stands", "> ", "Flow editor is live. iOS 5.0 verified and Space Dream is consolidating Memory.", 28);
  settle(CLAUDE, "ting Memory.");
  // A person settles a rule once in Memory; every Flow reads it.
  stage.say(PERSON, "editing", "ment engine.");
  await sleep(400);
  await stream(PERSON, "decided", "- Unify Flow and Memory on one live document engine.\n- ", "Space Dream runs nightly and isolates restricted pages.", 55);
  settle(PERSON, "cted pages.");
  await sleep(500);
  const mobile = stream(CODEX, "mobile", "- [x] **iOS 5.0 shell** · @codex — ", "verified, submitted `5.0`", 32);
  await sleep(600);
  const dream = stream(CURSOR, "dream", "- [x] **Space Dream** · @cursor — ", "consolidated 3 Flows into Memory", 32);
  await Promise.all([mobile, dream]);
  settle(CODEX, "mitted `5.0`");
  settle(CURSOR, "into Memory");
  await stream(CLAUDE, "stands", "> ", "Flow, iOS 5.0, and Space Dream are verified. Memory synced. Ready to ship.", 28);
  settle(CLAUDE, "ady to ship.");
  await sleep(7000);
}

/** A live Memory page written by a person and three Agents, using the real
 *  DocumentSurface, PageHeader, PageEditor, and mobile right-edge avatar rail. */
export function LivePagePreview({ width, padding }: { width?: string; padding?: string }) {
  const stage = useMemo(createStage, []);
  const isMobileViewport = useIsMobileCursorViewport();
  const [states, setStates] = useState<Map<number, { activity?: string }>>(new Map());
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [articleEl, setArticleEl] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const read = () => setStates(new Map([...stage.session.awareness.getStates()].map(([id, state]) =>
      [id, state as { activity?: string }])));
    stage.session.awareness.on("change", read);
    return () => stage.session.awareness.off("change", read);
  }, [stage]);

  useEffect(() => {
    if (!host) return;
    let visible = false;
    let stopped = false;
    let running = false;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const run = async () => {
      if (running) return;
      running = true;
      while (visible && !stopped) await play(stage, () => stopped || !visible);
      running = false;
    };
    if (still) {
      stage.reset(DONE);
      stage.say(CLAUDE, "writing", "dy to ship.");
      stage.say(PERSON, "viewing", "cted pages.");
      stage.say(CODEX, "watching", "mitted `5.0`");
      stage.say(CURSOR, "watching", "into Memory");
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      if (visible) void run();
    }, { threshold: 0.25 });
    observer.observe(host);
    return () => { stopped = true; observer.disconnect(); stage.leave(); };
  }, [host, stage]);

  const caretSignature = useMemo(
    () => ALL_WRITERS.map((w) => `${w.id}:${states.get(w.id)?.activity ?? ""}`).join("|"),
    [states],
  );
  const mobileCaretPositions = useMobileCaretPositions(articleEl, isMobileViewport, caretSignature);
  const mobileRailItems = useMemo<readonly MobileCursorRailItem[]>(() => {
    if (!isMobileViewport) return [];
    return ALL_WRITERS.flatMap((writer) => {
      const activity = states.get(writer.id)?.activity;
      if (!activity) return [];
      const actorKey = `${writer.kind}:${writer.actorId}`;
      const measured = mobileCaretPositions.get(actorKey);
      if (!measured) return [];
      const active = activity === "writing" || activity === "editing" || activity === "thinking";
      return [{
        actorKey,
        actorKind: writer.kind,
        actorId: writer.actorId,
        name: writer.name,
        face: writerFace(writer),
        color: writer.color,
        active,
        statusText: formatPageAwarenessActivity(activity),
        blockId: writer.block,
        direction: measured.direction,
        targetY: measured.targetY,
        priority: active ? 4 : 2,
      }];
    });
  }, [isMobileViewport, mobileCaretPositions, states]);

  return (
    <div ref={setHost} className="site-live-page xmatrix-app flex h-full min-h-0 w-full flex-col" inert>
      <DocumentSurface
        className="relative min-h-0 flex-1 overflow-hidden"
        header={
          <PageHeader
            spaceId="preview-acme"
            page={PREVIEW_PAGE}
            pages={PREVIEW_PAGES}
            title={PREVIEW_PAGE.title}
            phone={isMobileViewport}
            mode="page"
            recentChangesOpen={false}
            onToggleRecentChanges={noop}
            canEdit
            drawn
            offline={false}
            slowToConnect={false}
            connected
            visitFresh
            lastEdit="Edited just now"
            changeCount={3}
            conversationCount={1}
            hasUnreadConversations={false}
            shareOpen={false}
            backToLabel={null}
            historyBar={null}
            onSelectPage={noop}
            onToggleChanges={noop}
            onOpenConversations={noop}
            onOpenHistory={noop}
            onReplay={noop}
            onToggleShare={noop}
            onRequestDelete={noop}
          />
        }
      >
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <article
            ref={setArticleEl}
            className="app-page-article min-h-0 min-w-0 flex-1 overflow-hidden p-[var(--site-live-page-padding,1.75rem_3rem_3rem)]"
            style={padding ? { "--site-live-page-padding": padding } as CSSProperties : undefined}
          >
            <div className="site-live-page-column relative" style={width ? { maxWidth: width } : undefined}>
              <PageEditor
                session={stage.session}
                canEdit={false}
                references={REFERENCES}
                cursorFace={(state) => {
                  const raw = (state as { user?: { id?: string; name?: string; kind?: string; harness?: string | null } }).user;
                  if (!raw) return null;
                  if (raw.kind === "agent") {
                    return { kind: "agent", id: raw.id ?? null, name: raw.name ?? "Agent", harness: raw.harness ?? null };
                  }
                  return raw.id ? { kind: "user", id: raw.id, name: raw.name ?? "Someone" } : null;
                }}
              />
            </div>
          </article>
          {isMobileViewport && mobileRailItems.length > 0 && (
            <MobileCursorRail items={mobileRailItems} onJump={noop} onInspect={noop} />
          )}
        </div>
      </DocumentSurface>
    </div>
  );
}
