import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import {
  parseMulticaExport,
  parseOrcaExport,
  parseRaftExport,
  parseSlackExport,
  parseT3Export,
} from "../dist/index.js";

function buildSqliteBytes(setupSql) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-t3-sqlite-"));
  const dbPath = path.join(tmpDir, "state.sqlite");
  try {
    const db = new DatabaseSync(dbPath);
    setupSql(db);
    db.close();
    return new Uint8Array(fs.readFileSync(dbPath));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

test("parseSlackExport merges multi-day channel files in order, attaches cross-day thread replies, and resolves mrkdwn + attachments", () => {
  const pngBytes = new Uint8Array([137, 80, 78, 71]);
  const res = parseSlackExport([
    {
      path: "Acme/users.json",
      text: JSON.stringify([
        { id: "U1", profile: { display_name: "Alice" } },
        { id: "U2", real_name: "Bob Chen" },
      ]),
    },
    {
      path: "Acme/channels.json",
      text: JSON.stringify([
        { id: "C1", name: "engineering", purpose: { value: "Eng discussions" } },
        { id: "C2", name: "design" },
      ]),
    },
    {
      path: "Acme/engineering/2026-12-01.json",
      text: JSON.stringify([
        {
          ts: "1796112000.000100",
          user: "U1",
          text: "Kickoff with <@U2> in <#C2|design> — see <https://example.com/spec|Spec>",
          files: [{ id: "F1", name: "arch.png" }],
        },
        {
          ts: "1796115600.000200",
          user: "U2",
          text: "Second top-level update",
        },
      ]),
    },
    {
      path: "Acme/engineering/2026-12-03.json",
      text: JSON.stringify([
        {
          ts: "1796284800.000300",
          thread_ts: "1796112000.000100",
          user: "U2",
          text: "Cross-day reply two days later!",
        },
      ]),
    },
    {
      path: "Acme/design/2026-12-01.json",
      text: JSON.stringify([{ ts: "1796112100.000100", user: "U1", text: "Mocks ready" }]),
    },
    {
      path: "Acme/files/arch.png",
      bytes: pngBytes,
    },
  ]);

  assert.equal(res.workspaceName, "Acme");
  const eng = res.pages.find((p) => p.title === "#engineering");
  assert.ok(eng, "engineering channel page created");
  const idxRoot = eng.rawBody.indexOf("Kickoff with @Bob Chen");
  const idxReply = eng.rawBody.indexOf("> Cross-day reply two days later!");
  const idxSecond = eng.rawBody.indexOf("Second top-level update");
  assert.ok(idxRoot >= 0, "mentions resolved");
  assert.ok(idxReply > idxRoot && idxReply < idxSecond, "cross-day thread reply attached under its Dec 1 parent before Dec 1 second message");
  assert.match(eng.rawBody, /\[#design\]\(design\.md\)/);
  assert.match(eng.rawBody, /\[Spec\]\(https:\/\/example\.com\/spec\)/);
  assert.match(eng.rawBody, /!\[arch\.png\]\(Acme\/files\/arch\.png\)/);
});

test("parseRaftExport supports target/messages with sender.name, thread.id, replyTo, and chronology", () => {
  const res = parseRaftExport([
    {
      path: "target/messages/backend.json",
      text: JSON.stringify({
        target: { id: "ch-backend", name: "Backend" },
        messages: [
          {
            id: "m2",
            sender: { name: "Grace" },
            thread: { id: "t-deploy", title: "Deploy plan" },
            replyTo: "m1",
            text: "Looks good, shipping now.",
            createdAt: "2026-12-10T10:05:00Z",
          },
          {
            id: "m1",
            sender: { name: "Ada" },
            thread: { id: "t-deploy", title: "Deploy plan" },
            text: "Ready to deploy v2?",
            createdAt: "2026-12-10T10:00:00Z",
          },
        ],
      }),
    },
  ]);

  const backend = res.pages.find((p) => p.title === "Backend");
  assert.ok(backend);
  const idx1 = backend.rawBody.indexOf("**Ada**");
  const idx2 = backend.rawBody.indexOf("> **Grace**");
  assert.ok(idx1 >= 0 && idx2 > idx1, "reply ordered under parent with sender.name");
});

test("parseMulticaExport imports issue CSV with quoted commas, multiline cells, project hierarchy, and duplicate titles", () => {
  const csv = [
    "id,title,project,status,priority,description",
    'MUL-1,"Fix login",Auth,in_progress,high,"Handle ""SSO, OAuth""\nsecond line"',
    'MUL-2,"Fix login",Billing,todo,medium,"Separate duplicate-title issue"',
  ].join("\n");

  const res = parseMulticaExport([
    { path: "issues.csv", text: csv },
  ]);

  const authFolder = res.pages.find((p) => p.title === "Auth" && p.sourceKind === "folder");
  const billingFolder = res.pages.find((p) => p.title === "Billing" && p.sourceKind === "folder");
  assert.ok(authFolder && billingFolder, "project folders created");
  const dupIssues = res.pages.filter((p) => p.title === "Fix login");
  assert.equal(dupIssues.length, 2, "both duplicate-title issues preserved");
  assert.notEqual(dupIssues[0].sourceKey, dupIssues[1].sourceKey);
  assert.match(dupIssues[0].rawBody, /SSO, OAuth/);
  assert.match(dupIssues[0].rawBody, /second line/);
});

test("parseT3Export reads T3 userdata SQLite V2 payload_json, overflow pages, duplicate titles, and deduplicates V1+V2 and dual DBs", () => {
  const longText = `Long V2 reply: ${"x".repeat(6000)} END_MARKER`;

  // Database 1: statev2.sqlite containing BOTH V2 orchestration_v2_projection_* tables AND legacy V1 tables
  const stateV2Bytes = buildSqliteBytes((db) => {
    db.exec(`
      CREATE TABLE orchestration_v2_projection_projects (
        project_id TEXT PRIMARY KEY,
        title TEXT,
        workspace_root TEXT
      );
      CREATE TABLE orchestration_v2_projection_threads (
        thread_id TEXT PRIMARY KEY,
        project_id TEXT,
        title TEXT,
        updated_at TEXT
      );
      CREATE TABLE orchestration_v2_projection_turn_items (
        item_id TEXT PRIMARY KEY,
        thread_id TEXT,
        kind TEXT,
        sequence INTEGER,
        created_at TEXT,
        payload_json TEXT
      );
      CREATE TABLE projection_threads (
        thread_id TEXT PRIMARY KEY,
        project_id TEXT,
        title TEXT
      );
      CREATE TABLE projection_thread_messages (
        message_id TEXT PRIMARY KEY,
        thread_id TEXT,
        role TEXT,
        text TEXT,
        created_at TEXT
      );
    `);

    db.prepare("INSERT INTO orchestration_v2_projection_projects VALUES (?, ?, ?)").run("p1", "Core App", "/repo/core");
    db.prepare("INSERT INTO orchestration_v2_projection_threads VALUES (?, ?, ?, ?)").run("t-dup-1", "p1", "Fix auth", "2026-12-10T10:10:00Z");
    db.prepare("INSERT INTO orchestration_v2_projection_threads VALUES (?, ?, ?, ?)").run("t-dup-2", "p1", "Fix auth", "2026-12-10T11:10:00Z");

    // Insert out of chronological order to verify sorting + overflow page handling
    db.prepare("INSERT INTO orchestration_v2_projection_turn_items VALUES (?, ?, ?, ?, ?, ?)").run(
      "i2", "t-dup-1", "assistant_message", 2, "2026-12-10T10:02:00Z",
      JSON.stringify({ role: "assistant", text: longText }),
    );
    db.prepare("INSERT INTO orchestration_v2_projection_turn_items VALUES (?, ?, ?, ?, ?, ?)").run(
      "i1", "t-dup-1", "user_message", 1, "2026-12-10T10:00:00Z",
      JSON.stringify({ role: "user", text: "First prompt in thread 1" }),
    );
    db.prepare("INSERT INTO orchestration_v2_projection_turn_items VALUES (?, ?, ?, ?, ?, ?)").run(
      "i3", "t-dup-2", "user_message", 1, "2026-12-10T11:00:00Z",
      JSON.stringify({ role: "user", text: "Prompt in second Fix auth thread" }),
    );

    // Duplicate legacy V1 copy of t-dup-1 that MUST NOT be imported twice!
    db.prepare("INSERT INTO projection_threads VALUES (?, ?, ?)").run("t-dup-1", "p1", "Fix auth");
    db.prepare("INSERT INTO projection_thread_messages VALUES (?, ?, ?, ?, ?)").run(
      "legacy-m1", "t-dup-1", "user", "LEGACY DUPLICATE SHOULD BE SKIPPED", "2026-12-10T10:00:00Z",
    );
  });

  // Database 2: legacy state.sqlite containing t-dup-1 (duplicate) + t-v1-only (unique legacy thread)
  const stateV1Bytes = buildSqliteBytes((db) => {
    db.exec(`
      CREATE TABLE projection_projects (project_id TEXT PRIMARY KEY, title TEXT);
      CREATE TABLE projection_threads (thread_id TEXT PRIMARY KEY, project_id TEXT, title TEXT);
      CREATE TABLE projection_thread_messages (message_id TEXT PRIMARY KEY, thread_id TEXT, role TEXT, text TEXT, created_at TEXT);
    `);
    db.prepare("INSERT INTO projection_projects VALUES (?, ?)").run("p1", "Core App");
    db.prepare("INSERT INTO projection_threads VALUES (?, ?, ?)").run("t-dup-1", "p1", "Fix auth");
    db.prepare("INSERT INTO projection_thread_messages VALUES (?, ?, ?, ?, ?)").run(
      "old-m1", "t-dup-1", "user", "OLD STATE.SQLITE DUPLICATE", "2026-12-10T10:00:00Z",
    );
    db.prepare("INSERT INTO projection_threads VALUES (?, ?, ?)").run("t-v1-only", "p1", "Legacy Thread");
    db.prepare("INSERT INTO projection_thread_messages VALUES (?, ?, ?, ?, ?)").run(
      "v1-only-m1", "t-v1-only", "user", "Recovered from state.sqlite", "2026-12-01T08:00:00Z",
    );
  });

  const res = parseT3Export([
    { path: "userdata/state.sqlite", bytes: stateV1Bytes },
    { path: "userdata/statev2.sqlite", bytes: stateV2Bytes },
  ]);

  const projectFolder = res.pages.find((p) => p.title === "Core App" && p.sourceKind === "folder");
  assert.ok(projectFolder, "project folder created");

  const dupThreads = res.pages.filter((p) => p.title === "Fix auth");
  assert.equal(dupThreads.length, 2, "both duplicate-title threads preserved without V1 duplication");

  const thread1 = dupThreads.find((p) => p.sourceKey === "t3:thread:t-dup-1");
  assert.ok(thread1);
  assert.equal(thread1.parentSourceKey, projectFolder.sourceKey);
  assert.ok(thread1.rawBody.indexOf("First prompt in thread 1") < thread1.rawBody.indexOf("Long V2 reply:"));
  assert.match(thread1.rawBody, /END_MARKER/, "SQLite overflow page content preserved intact");
  assert.doesNotMatch(thread1.rawBody, /LEGACY DUPLICATE|OLD STATE\.SQLITE DUPLICATE/);

  const legacyOnly = res.pages.find((p) => p.title === "Legacy Thread");
  assert.ok(legacyOnly, "thread present only in state.sqlite still recovered");
  assert.match(legacyOnly.rawBody, /Recovered from state\.sqlite/);
});

test("parseOrcaExport imports CLI conversations and worktree diff review comments with project hierarchy", () => {
  const res = parseOrcaExport([
    {
      path: "conversations.json",
      text: JSON.stringify({
        project: "xmatrix",
        conversations: [
          {
            id: "c1",
            title: "Refactor router",
            messages: [
              { id: "m2", role: "assistant", replyTo: "m1", content: "Done!", created_at: "2026-12-12T09:05:00Z" },
              { id: "m1", role: "user", content: "Clean up routes", created_at: "2026-12-12T09:00:00Z" },
            ],
          },
          {
            id: "c2",
            title: "Refactor router",
            messages: [{ id: "m3", role: "user", content: "Second pass", created_at: "2026-12-13T09:00:00Z" }],
          },
        ],
      }),
    },
    {
      path: "worktree.json",
      text: JSON.stringify({
        repo: "xmatrix",
        branch: "feat/import",
        path: "/worktrees/import",
        diffComments: [
          { file: "src/app.ts", line: 42, author: "Daniel", body: "Split this helper", replies: [{ author: "Agent", body: "Split done" }] },
        ],
      }),
    },
  ]);

  const group = res.pages.find((p) => p.title === "xmatrix" && p.sourceKind === "folder");
  assert.ok(group);
  const dups = res.pages.filter((p) => p.title === "Refactor router");
  assert.equal(dups.length, 2, "duplicate Orca conversation titles preserved");
  assert.ok(dups[0].rawBody.indexOf("Clean up routes") < dups[0].rawBody.indexOf("> **assistant**"));
  const wt = res.pages.find((p) => p.title === "feat/import");
  assert.ok(wt);
  assert.match(wt.rawBody, /`src\/app\.ts:42`: Split this helper/);
  assert.match(wt.rawBody, /Split done/);
});

test("sibling containers and project mapping regressions (T3 Chat, Raft, Orca worktrees[], T3 V2 projects, Multica projects[])", () => {
  // 1. T3 Chat sibling threads[] + messages[] with threadId association & message id dedup
  const t3Chat = parseT3Export([
    {
      path: "threads-export.json",
      text: JSON.stringify({
        threads: [
          { id: "th-1", title: "Alpha Chat" },
          { id: "th-2", title: "Beta Chat" },
        ],
        messages: [
          { id: "m1", threadId: "th-1", role: "user", content: "Hello Alpha", createdAt: "2026-12-15T01:00:00Z" },
          { id: "m1", threadId: "th-1", role: "user", content: "Hello Alpha", createdAt: "2026-12-15T01:00:00Z" },
          { id: "m2", threadId: "th-1", role: "assistant", content: "Hi back", createdAt: "2026-12-15T01:01:00Z" },
          { id: "m3", threadId: "th-2", role: "user", content: "Hello Beta", createdAt: "2026-12-15T02:00:00Z" },
        ],
      }),
    },
  ]);
  const alphaChat = t3Chat.pages.find((p) => p.title === "Alpha Chat");
  const betaChat = t3Chat.pages.find((p) => p.title === "Beta Chat");
  assert.ok(alphaChat && betaChat);
  assert.equal((alphaChat.rawBody.match(/Hello Alpha/g) ?? []).length, 1, "duplicate message id deduplicated");
  assert.match(alphaChat.rawBody, /Hi back/);
  assert.match(betaChat.rawBody, /Hello Beta/);

  // 2. Raft single JSON containing channels[], notes[], and memories[]
  const raft = parseRaftExport([
    {
      path: "workspace.json",
      text: JSON.stringify({
        channels: [{ id: "ch1", name: "general", messages: [{ id: "rm1", sender: { name: "Ada" }, text: "Channel msg" }] }],
        notes: [{ id: "n1", title: "Release Note", content: "Note body" }],
        memories: [{ id: "mem1", title: "Team Memory", content: "Always verify live" }],
      }),
    },
  ]);
  assert.ok(raft.pages.find((p) => p.title === "general" && p.rawBody.includes("Channel msg")));
  assert.ok(raft.pages.find((p) => p.title === "Release Note" && p.rawBody.includes("Note body")));
  assert.ok(raft.pages.find((p) => p.title === "Team Memory" && p.rawBody.includes("Always verify live")));

  // 3. Orca worktrees[] containing BOTH reviewComments and conversations
  const orca = parseOrcaExport([
    {
      path: "orca-export.json",
      text: JSON.stringify({
        worktrees: [
          {
            id: "wt-1",
            name: "feat-payments",
            branch: "feat/payments",
            repo: "acme/billing",
            reviewComments: [{ file: "pay.ts", line: 10, author: "Bob", body: "Check idempotency" }],
            conversations: [
              { id: "oc-1", title: "Stripe debug", messages: [{ id: "om1", role: "user", text: "Why 409?" }] },
            ],
          },
        ],
      }),
    },
  ]);
  assert.ok(orca.pages.find((p) => p.title === "feat-payments" && p.rawBody.includes("Check idempotency")));
  assert.ok(orca.pages.find((p) => p.title === "Stripe debug" && p.rawBody.includes("Why 409?")));

  // 4. T3 Code V2-only SQLite: orchestration_v2_projection_projects name ("QA Data") NOT overwritten by thread title ("Same")
  const v2Only = buildSqliteBytes((db) => {
    db.exec(`
      CREATE TABLE orchestration_v2_projection_projects (id TEXT PRIMARY KEY, name TEXT);
      CREATE TABLE orchestration_v2_projection_threads (id TEXT PRIMARY KEY, project_id TEXT, title TEXT);
      CREATE TABLE orchestration_v2_projection_turn_items (id TEXT PRIMARY KEY, thread_id TEXT, kind TEXT, payload_json TEXT);
    `);
    db.prepare("INSERT INTO orchestration_v2_projection_projects VALUES (?, ?)").run("p-qa", "QA Data");
    db.prepare("INSERT INTO orchestration_v2_projection_threads VALUES (?, ?, ?)").run("t-same", "p-qa", "Same");
    db.prepare("INSERT INTO orchestration_v2_projection_turn_items VALUES (?, ?, ?, ?)").run(
      "item-1",
      "t-same",
      "user_message",
      JSON.stringify({ role: "user", text: "Check project name" }),
    );
  });
  const t3V2 = parseT3Export([{ path: "userdata/statev2.sqlite", bytes: v2Only }]);
  const qaFolder = t3V2.pages.find((p) => p.sourceKind === "folder" && p.title === "QA Data");
  const sameThread = t3V2.pages.find((p) => p.sourceKind === "page" && p.title === "Same");
  assert.ok(qaFolder, "QA Data project folder preserved");
  assert.ok(sameThread, "Same thread preserved");
  assert.equal(sameThread.parentSourceKey, qaFolder.sourceKey);

  // 5. Multica sibling projects[].id mapped to issues[].project_id
  const multica = parseMulticaExport([
    {
      path: "multica.json",
      text: JSON.stringify({
        projects: [{ id: "proj-42", name: "Platform" }],
        issues: [{ id: "MUL-9", project_id: "proj-42", title: "Fix worker", description: "Queue stall" }],
      }),
    },
  ]);
  const platformFolder = multica.pages.find((p) => p.sourceKind === "folder" && p.title === "Platform");
  const issue = multica.pages.find((p) => p.title === "Fix worker");
  assert.ok(platformFolder, "Multica project folder created from projects[].id");
  assert.ok(issue);
  assert.equal(issue.parentSourceKey, platformFolder.sourceKey);
});

test("native CLI/SDK envelopes: Orca CommandResultOutput/AgentReadResult and Raft SDK read() response", () => {
  // 1. Official Orca CLI outputs: chat AgentReadResult (limited: true), terminal AgentReadResult, and worktree show
  const orca = parseOrcaExport([
    {
      path: "chat-read.json",
      text: JSON.stringify({
        ok: true,
        result: {
          orcaSessionId: "orca-sess-chat-1",
          title: "Debug Session",
          limited: true,
          entries: [
            { role: "user", text: "Step one without timestamp" },
            { role: "assistant", text: "Step two with timestamp", timestamp: "2026-12-15T01:00:00Z" },
            { role: "user", text: "Step three still third" },
          ],
        },
      }),
    },
    {
      path: "terminal-read.json",
      text: JSON.stringify({
        ok: true,
        result: {
          orcaSessionId: "orca-sess-term-2",
          title: "Debug Session",
          entries: [
            { role: "terminal", text: "$ pnpm test\nok 1 - passed" },
          ],
        },
      }),
    },
    {
      path: "worktree-show.json",
      text: JSON.stringify({
        ok: true,
        result: {
          worktree: {
            worktreeId: "wt-9",
            displayName: "Fix OAuth",
            branch: "fix/oauth",
            rootPath: "/repo/wt-9",
            repoName: "acme/web",
            diffComments: [{ file: "auth.ts", line: 12, author: "Alice", body: "Check state param" }],
          },
        },
      }),
    },
  ]);

  const chatPage = orca.pages.find((p) => p.sourceKey === "orca:session:orca-sess-chat-1");
  const termPage = orca.pages.find((p) => p.sourceKey === "orca:session:orca-sess-term-2");
  const wtPage = orca.pages.find((p) => p.title === "Fix OAuth");
  assert.ok(chatPage && termPage && wtPage, "all 3 native Orca CLI outputs parsed");
  assert.equal(wtPage.sourceKey, "orca:worktree:wt-9:0");
  assert.ok(
    chatPage.rawBody.indexOf("Step one without timestamp") < chatPage.rawBody.indexOf("Step two with timestamp")
      && chatPage.rawBody.indexOf("Step two with timestamp") < chatPage.rawBody.indexOf("Step three still third"),
    "AgentReadResult entries preserve strict array order",
  );
  assert.match(chatPage.rawBody, /limited: true/);
  assert.ok(orca.warnings?.some((w) => w.includes("limited: true")), "limited: true surfaces warning");
  assert.match(termPage.rawBody, /\$ pnpm test/);
  assert.match(wtPage.rawBody, /Check state param/);

  // 2. Raft SDK 0.42.0 read() envelope: { ok: true, state: "page", data: { target, messages }, next: null, text }
  const raftSdk = parseRaftExport([
    {
      path: "raft-read.json",
      text: JSON.stringify({
        ok: true,
        state: "page",
        data: {
          target: { id: "ch-release", name: "release-ops" },
          messages: [
            { id: "rm-1", sender: { name: "Daniel" }, text: "Ship beta 70", createdAt: "2026-12-15T09:00:00Z" },
            { id: "rm-2", sender: { name: "Codex" }, text: "Verified green", replyTo: "rm-1", createdAt: "2026-12-15T09:05:00Z" },
          ],
        },
        next: null,
        text: "OUTER_SUMMARY_MUST_NOT_REPLACE_MESSAGES",
      }),
    },
  ]);
  const releasePage = raftSdk.pages.find((p) => p.title === "release-ops");
  assert.ok(releasePage, "Raft SDK read() target page parsed");
  assert.match(releasePage.rawBody, /Ship beta 70/);
  assert.match(releasePage.rawBody, /> \*\*Codex\*\*/);
  assert.doesNotMatch(releasePage.rawBody, /OUTER_SUMMARY_MUST_NOT_REPLACE_MESSAGES/);
});

test("Orca uses the agent for an untitled session without conflating sessions from that agent", () => {
  const sessions = ["a", "b", "c"].map((id) => ({
    ok: true,
    result: {
      orcaSessionId: id,
      agent: "Coder",
      ...(id === "c" ? { title: "Named session" } : {}),
      entries: [{ role: "user", text: `Question ${id}` }],
    },
  }));
  const { pages } = parseOrcaExport([{ path: "read.json", text: JSON.stringify(sessions) }]);
  assert.deepEqual(pages.map((p) => [p.sourceKey, p.title]), [
    ["orca:session:a", "Coder"],
    ["orca:session:b", "Coder"],
    ["orca:session:c", "Named session"],
  ]);
  assert.match(pages[1].rawBody, /Question b/);
});

test("Raft preserves flat message authors while preferring an explicit sender name", () => {
  const { pages } = parseRaftExport([{
    path: "api.json",
    text: JSON.stringify({
      target: "#general",
      messages: [
        { id: "m1", sender_name: "Robin", content: "First" },
        { id: "m2", sender: { name: "Lee" }, sender_name: "old", text: "Second" },
      ],
    }),
  }]);
  assert.equal(pages[0].rawBody, "**Robin**\nFirst\n\n**Lee**\nSecond");
});

test("Raft flags a partial history in preview without treating every SDK next step as pagination", () => {
  const history = (path, next, flags = {}) => ({
    path,
    text: JSON.stringify({
      ok: true,
      state: "page",
      data: { target: "#general", messages: [{ id: path, text: `From ${path}` }], ...flags },
      next,
    }),
  });
  const result = parseRaftExport([
    history("first.json", { kind: "read_newer", command: "not for display" }, { hasNewer: true }),
    history("second.json", { kind: "read_older" }),
  ]);
  assert.equal(result.warnings?.length, 1);
  assert.match(result.warnings[0], /#general/);
  assert.doesNotMatch(result.warnings.join(" "), /not for display/);
  assert.equal(result.pages.length, 1);
  assert.match(result.pages[0].rawBody, /From first\.json/);
  assert.match(result.pages[0].rawBody, /From second\.json/);
  assert.equal(parseRaftExport([history("next.json", { kind: "read_newer" })]).warnings?.length, 1);
  assert.equal(parseRaftExport([history("older.json", null, { hasOlder: true })]).warnings?.length, 1);
  assert.equal(parseRaftExport([history("all.json", null)]).warnings, undefined);
  assert.equal(parseRaftExport([history("other.json", { kind: "run_inbox_check" })]).warnings, undefined);
});

test("Raft joins overlapping history pages by target and directory before resolving replies", () => {
  const root = { message_id: "root", sender_name: "A", text: "First", timestamp: 1 };
  const reply = { id: "answer", senderName: "B", text: "Second", replyTo: "root", timestamp: 2 };
  const thread = { id: "note", thread: { id: "task" }, text: "Thread note" };
  const page = (path, target, messages) => ({ path, text: JSON.stringify({ target, messages }) });
  const { pages } = parseRaftExport([
    page("a/new.json", "#general", [reply, { text: "No id" }, thread]),
    page("a/old.json", "#general", [root, reply, { text: "No id" }]),
    page("a/other.json", "#other", [{ id: "answer", text: "Other chat" }]),
    page("b/new.json", "#general", [{ id: "answer", text: "Other workspace" }, thread]),
  ]);
  const byPath = new Map(pages.filter((p) => p.sourceKind === "page").map((p) => [p.exportPath, p.rawBody]));
  assert.equal(byPath.size, 5);
  for (const dir of ["a", "b"]) {
    const parent = pages.find((p) => p.exportPath === `${dir}/#general.md`);
    const child = pages.find((p) => p.exportPath === `${dir}/#general/task.md`);
    assert.equal(child.parentSourceKey, parent.sourceKey);
  }
  const general = byPath.get("a/#general.md");
  assert.match(general, /First\n\n> \*\*B\*\*/);
  assert.equal(general.match(/Second/g)?.length, 1);
  assert.equal(general.match(/No id/g)?.length, 2);
  assert.match(byPath.get("a/#other.md"), /Other chat/);
  assert.match(byPath.get("b/#general.md"), /Other workspace/);
});

test("attachment disambiguation: T3 V2 project thread attachments and Slack duplicate photo.png by file ID", async () => {
  const { rewriteNotionMarkdownLinks } = await import("../dist/index.js");

  // 1. T3 V2 thread under project "QA Data" referencing userdata/attachments/fixture-001.png
  const v2Db = buildSqliteBytes((db) => {
    db.exec(`
      CREATE TABLE orchestration_v2_projection_projects (id TEXT PRIMARY KEY, name TEXT);
      CREATE TABLE orchestration_v2_projection_threads (id TEXT PRIMARY KEY, project_id TEXT, title TEXT);
      CREATE TABLE orchestration_v2_projection_turn_items (id TEXT PRIMARY KEY, thread_id TEXT, kind TEXT, payload_json TEXT);
    `);
    db.prepare("INSERT INTO orchestration_v2_projection_projects VALUES (?, ?)").run("p-qa", "QA Data");
    db.prepare("INSERT INTO orchestration_v2_projection_threads VALUES (?, ?, ?)").run("t1", "p-qa", "T1");
    db.prepare("INSERT INTO orchestration_v2_projection_turn_items VALUES (?, ?, ?, ?)").run(
      "i1",
      "t1",
      "user_message",
      JSON.stringify({
        role: "user",
        text: "See screenshot",
        attachments: [{ name: "fixture-001.png", path: "userdata/attachments/fixture-001.png" }],
      }),
    );
  });
  const t3Res = parseT3Export([
    { path: "userdata/statev2.sqlite", bytes: v2Db },
    { path: "userdata/attachments/fixture-001.png", bytes: new Uint8Array([137, 80, 78, 71]) },
  ]);
  const qaFolder = t3Res.pages.find((p) => p.sourceKind === "folder" && p.title === "QA Data");
  const t1Page = t3Res.pages.find((p) => p.sourceKey === "t3:thread:t1");
  assert.ok(qaFolder && t1Page);
  assert.equal(t1Page.parentSourceKey, qaFolder.sourceKey);
  const rewrittenT3 = rewriteNotionMarkdownLinks(t1Page.rawBody, {
    currentPath: t1Page.exportPath,
    pageIdByExportPath: new Map(),
    pageIdByNotionId: new Map(),
  });
  assert.deepEqual(rewrittenT3.referencedAssets, ["userdata/attachments/fixture-001.png"]);

  // 2. Slack messages with files/F000/photo.png and files/F001/photo.png + ambiguous fallback preserves URL
  const slackRes = parseSlackExport([
    { path: "channels.json", text: JSON.stringify([{ id: "C1", name: "design" }]) },
    { path: "files/F000/photo.png", bytes: new Uint8Array([1, 2, 3]) },
    { path: "files/F001/photo.png", bytes: new Uint8Array([4, 5, 6]) },
    {
      path: "design/2026-12-15.json",
      text: JSON.stringify([
        { ts: "1700000001.000100", user: "U1", text: "First", files: [{ id: "F000", name: "photo.png" }] },
        { ts: "1700000002.000100", user: "U1", text: "Second", files: [{ id: "F001", name: "photo.png" }] },
        { ts: "1700000003.000100", user: "U1", text: "Third", files: [{ name: "photo.png", permalink: "https://slack.example/photo" }] },
      ]),
    },
  ]);
  const designPage = slackRes.pages.find((p) => p.title === "#design");
  assert.ok(designPage);
  const rewrittenSlack = rewriteNotionMarkdownLinks(designPage.rawBody, {
    currentPath: designPage.exportPath,
    pageIdByExportPath: new Map(),
    pageIdByNotionId: new Map(),
  });
  assert.deepEqual(rewrittenSlack.referencedAssets.sort(), ["files/F000/photo.png", "files/F001/photo.png"]);
  assert.match(designPage.rawBody, /https:\/\/slack\.example\/photo/);
});

test("workspace-import-workspaces decodes Slack entities in a single pass and parses Markdown headings/frontmatter in O(n)", () => {
  const slack = parseSlackExport([
    {
      path: "general/2026-12-15.json",
      text: JSON.stringify([
        { ts: "1700000001.000100", user: "U1", text: "&amp;lt;script&amp;gt; and &lt;ok&gt;" },
      ]),
    },
  ]);
  assert.match(slack.pages[0].rawBody, /&lt;script&gt; and <ok>/u);

  const start = performance.now();
  const spaces = "\t".repeat(15_000);
  const raft = parseRaftExport([
    { path: "a.md", text: `---\ntitle:${spaces}\n---\nbody` },
    { path: "b.md", text: `#\t${spaces}\nbody` },
  ]);
  assert.equal(raft.pages.length, 2);
  assert.ok(performance.now() - start < 500, "workspace-import-workspaces must remain linear-time");
});
