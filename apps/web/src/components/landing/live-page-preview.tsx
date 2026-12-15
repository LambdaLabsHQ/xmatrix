"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import * as awarenessProtocol from "y-protocols/awareness";
import * as Y from "yjs";
import { PAGE_DOCUMENT_FRAGMENT } from "@xmatrix/protocol";
import { PageEditor, type PageEditorSession } from "@/components/pages/page-editor";
import { PagePens, type PagePen } from "@/components/pages/page-chrome";
import { editPageMarkdown } from "@/lib/pages/page-markdown-edit";
import { pageMentions, type PageReferenceTargets } from "@/components/pages/page-reference-chips";

/* The real page editor, bound to a page that lives only in this browser: a person and three Agents
   write it together, as on a live page, with each Agent's face at the right edge beside its line
   and what it writes highlighted in its colour. Nothing here reaches a Hub. */

interface Writer { id: number; name: string; color: string; harness?: string; kind: "agent" | "user"; block: string }

const PERSON: Writer = { id: 41_001, name: "Alex", color: "#4b6382", kind: "user", block: "decided" };
const AGENTS: Writer[] = [
  { id: 41_101, name: "claude:1", color: "#b85a3b", harness: "claude", kind: "agent", block: "where-it-stands" },
  { id: 41_202, name: "codex:1", color: "#2f6f5e", harness: "codex", kind: "agent", block: "workstreams" },
  { id: 41_303, name: "cursor:1", color: "#7a5389", harness: "cursor", kind: "agent", block: "workstreams" },
];
const [CLAUDE, CODEX, CURSOR] = AGENTS as [Writer, Writer, Writer];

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

/** An @ in the page reads as the app's mention chip: the Agent's face and name. */
const REFERENCES: PageReferenceTargets = {
  pageTitle: () => null, channelName: () => null, openPage: () => {}, openChannel: () => {},
  mentions: pageMentions([], AGENTS.map((agent) => agent.harness!)),
};

/** What an Agent at the edge says it is doing (pages-view.tsx). */
const DOING: Record<string, string> = { thinking: "thinking", writing: "writing" };

/** A live page with its writers, all in this browser: what the editor reads and what the writers write. */
function createStage() {
  const doc = new Y.Doc();
  const awareness = new awarenessProtocol.Awareness(doc);
  awareness.setLocalStateField("user", { name: "You", color: "#71717a", kind: "user" });
  // The writers' edits come from one document, each under its writer's client, and reach the page as updates.
  const writing = new Y.Doc();
  writing.on("update", (update: Uint8Array) => Y.applyUpdate(doc, update, "session"));
  const presence = new Map<number, awarenessProtocol.Awareness>();
  for (const writer of [PERSON, ...AGENTS]) {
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

  const caretAfter = (text: string): unknown => {
    const walk = (type: Y.XmlFragment | Y.XmlElement): Y.XmlText | null => {
      for (const child of type.toArray()) {
        if (child instanceof Y.XmlText && child.toString().includes(text)) return child;
        if (child instanceof Y.XmlElement) { const found = walk(child); if (found) return found; }
      }
      return null;
    };
    const node = walk(writing.getXmlFragment(PAGE_DOCUMENT_FRAGMENT));
    if (!node) return null;
    const at = Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(node, node.toString().lastIndexOf(text) + text.length));
    return { anchor: at, head: at };
  };
  const say = (writer: Writer, activity: string, caret: string) => {
    const own = presence.get(writer.id)!;
    own.setLocalState({ user: { name: writer.name, color: writer.color, kind: writer.kind }, activity, block: writer.block,
      cursor: caretAfter(caret) });
    awarenessProtocol.applyAwarenessUpdate(awareness, awarenessProtocol.encodeAwarenessUpdate(own, [writer.id]), "session");
  };
  const write = (writer: Writer, slot: keyof Slots, text: string) => {
    slots = { ...slots, [slot]: text };
    const own = writing.clientID;
    writing.clientID = writer.id;
    editPageMarkdown(writing, () => render(slots), writer.kind);
    writing.clientID = own;
    // The caret follows the words as the page holds them, without the markdown's markers.
    const line = text.trim().split("\n").at(-1)!.replace(/^(?:- (?:\[[ x]\] )?|> )/u, "").replace(/[`*]/gu, "");
    say(writer, writer.kind === "agent" ? "writing" : "editing", line.slice(-12));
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
  const settle = (writer: Writer, line: string) => stage.say(writer, writer.kind === "agent" ? "watching" : "viewing", line.slice(-12));
  stage.reset(START);
  stage.say(CLAUDE, "thinking", "checks 4/5");
  stage.say(CODEX, "thinking", "at 80%");
  stage.say(CURSOR, "thinking", "Memory tree");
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

/** A live page written by a person and three Agents, again and again while it is in view. `room` is the width
 *  beside the text for each Agent's name; with none an Agent is its face at the page's edge, as on a phone.
 *  `width` narrows the text column, and `padding` is the sheet's own where it is not the desktop's. */
export function LivePagePreview({ room = 230, width, padding }: { room?: number; width?: string; padding?: string }) {
  const stage = useMemo(createStage, []);
  const [tops, setTops] = useState<ReadonlyMap<string, number>>(new Map());
  const [states, setStates] = useState<Map<number, { activity?: string }>>(new Map());
  const [host, setHost] = useState<HTMLDivElement | null>(null);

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
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      if (visible) void run();
    }, { threshold: 0.25 });
    observer.observe(host);
    return () => { stopped = true; observer.disconnect(); stage.leave(); };
  }, [host, stage]);

  const pens: PagePen[] = AGENTS.flatMap((agent) => {
    const activity = states.get(agent.id)?.activity;
    const top = tops.get(`client:${agent.id}`);
    if (!activity || top === undefined) return [];
    const doing = DOING[activity];
    return [{ top: top + 2, away: null, person: { key: `client:${agent.id}`, name: agent.name, color: agent.color, agent: true,
      face: { kind: "agent", name: agent.name, harness: agent.harness }, detail: activity, blockId: agent.block,
      anchor: `client:${agent.id}`,
      editing: activity === "writing" || activity === "thinking", ...(doing ? { doing } : {}) } }];
  });

  return (
    <div ref={setHost} className="site-live-page xmatrix-app" inert
      style={padding ? { "--site-live-page-padding": padding } as CSSProperties : undefined}>
      <div className="site-live-page-column relative" style={width ? { maxWidth: width } : undefined}>
        <PagePens pens={pens} room={room} onJump={() => {}} onOpen={() => {}} />
        <PageEditor session={stage.session} canEdit={false} onAnchorOffsets={setTops} references={REFERENCES} />
      </div>
    </div>
  );
}
