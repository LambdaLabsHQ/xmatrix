import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import {
  parseMulticaExport,
  parseOrcaExport,
  parseRaftExport,
  parseSlackExport,
  parseT3Export,
} from "../dist/workspace-import-workspaces.js";

function textFile(path, text) {
  return { path, text };
}

function byteFile(path, bytes) {
  return { path, bytes };
}

function must(parsed, sourceKey) {
  const found = parsed.pages.find((item) => item.sourceKey === sourceKey);
  assert.ok(found, sourceKey);
  return found;
}

function childOf(parsed, sourceKey, parentSourceKey) {
  const page = must(parsed, sourceKey);
  assert.equal(page.parentSourceKey, parentSourceKey);
  assert.equal(page.notionId, null);
  if (parentSourceKey) {
    const parentAt = parsed.pages.findIndex((item) => item.sourceKey === parentSourceKey);
    const childAt = parsed.pages.findIndex((item) => item.sourceKey === sourceKey);
    assert.ok(parentAt !== -1 && parentAt < childAt, `${parentSourceKey} before ${sourceKey}`);
  }
  return page;
}

function before(text, left, right) {
  const start = text.indexOf(left);
  const end = text.indexOf(right);
  assert.ok(start !== -1, `missing ${left}`);
  assert.ok(end !== -1, `missing ${right}`);
  assert.ok(start < end, `${left} should precede ${right}`);
}

test("Slack export keeps cross-day threads, duplicate titles, and local files", () => {
  const spec = Uint8Array.of(9, 9, 9);
  const parsed = parseSlackExport([
    textFile("Export/users.json", JSON.stringify([
      { id: "U1", name: "ada", real_name: "Ada Real", profile: { display_name: "Ada" } },
      { id: "U2", name: "bea", real_name: "Bea Real", profile: { display_name: "Bea" } },
    ])),
    textFile("Export/channels.json", JSON.stringify([
      { id: "C1", name: "general", purpose: { value: "Company wide" } },
      { id: "C2", name: "general" },
      { id: "C9", name: "random" },
    ])),
    textFile("Export/groups.json", JSON.stringify([{ id: "G1", name: "secret" }])),
    textFile("Export/dms.json", JSON.stringify([
      { id: "D1", members: ["U2", "U1"] },
      { id: "D2", members: ["U1", "U2"] },
    ])),
    textFile("Export/workspace.json", JSON.stringify({ team: { name: "Acme" } })),
    textFile("Export/general/2024-03-10.json", JSON.stringify([
      { type: "message", user: "U2", ts: "1710086400.000200", thread_ts: "1710000000.000100", text: "Child reply" },
      { type: "message", user: "U1", ts: "1710086500.000300", text: "Later root" },
    ])),
    textFile("Export/general/2024-03-09.json", JSON.stringify([
      {
        type: "message",
        user: "U1",
        ts: "1710000000.000100",
        text: "Hello <@U1> in <#C9|random> see <https://example.com|docs>",
        files: [{ id: "F9", name: "spec.pdf", url_private: "https://files.slack.com/spec.pdf" }],
      },
    ])),
    textFile("Export/C2/2024-03-09.json", JSON.stringify([
      { type: "message", user: "U2", ts: "1710001000.000100", text: "second room" },
    ])),
    textFile("Export/secret/2024-03-09.json", JSON.stringify([
      { type: "message", user: "U1", ts: "1710002000.000100", text: "private note" },
    ])),
    textFile("Export/D1/2024-03-09.json", JSON.stringify([
      { type: "message", user: "U1", ts: "1710003000.000100", text: "dm one" },
    ])),
    textFile("Export/D2/2024-03-09.json", JSON.stringify([
      { type: "message", user: "U2", ts: "1710004000.000100", text: "dm two" },
    ])),
    textFile("Export/mystery/2024-03-11.json", JSON.stringify([
      { type: "message", user: "U1", ts: "1710200000.000100", text: "unlisted room" },
    ])),
    textFile("Export/__MACOSX/general/2024-03-09.json", "[]"),
    textFile("Export/.DS_Store", ""),
    byteFile("Export/__uploads/F9/spec.pdf", spec),
  ]);

  assert.equal(parsed.sourceId, "slack");
  assert.equal(parsed.workspaceName, "Acme");
  const general = childOf(parsed, "slack:channel:C1", "slack:folder:channels");
  const duplicate = childOf(parsed, "slack:channel:C2", "slack:folder:channels");
  assert.equal(general.title, "general");
  assert.equal(duplicate.title, "general");
  assert.notEqual(general.exportPath, duplicate.exportPath);
  assert.match(general.rawBody, /Company wide/);
  assert.match(general.rawBody, /@Ada/);
  assert.match(general.rawBody, /#random/);
  assert.match(general.rawBody, /\[docs\]\(https:\/\/example\.com\)/);
  assert.match(general.rawBody, /\[spec\.pdf\]\(__uploads\/F9\/spec\.pdf\)/);
  assert.match(general.rawBody, /\[original\]\(https:\/\/files\.slack\.com\/spec\.pdf\)/);
  assert.doesNotMatch(general.rawBody, /Ada Real/);
  before(general.rawBody, "## 2024-03-09", "Hello @Ada");
  before(general.rawBody, "Hello @Ada", "Child reply");
  before(general.rawBody, "Child reply", "## 2024-03-10");
  before(general.rawBody, "## 2024-03-10", "Later root");
  assert.match(duplicate.rawBody, /second room/);
  assert.match(childOf(parsed, "slack:private:G1", "slack:folder:private").rawBody, /private note/);
  const firstDm = childOf(parsed, "slack:dm:D1", "slack:folder:dms");
  const secondDm = childOf(parsed, "slack:dm:D2", "slack:folder:dms");
  assert.equal(firstDm.title, "Ada, Bea");
  assert.equal(secondDm.title, "Ada, Bea");
  assert.match(firstDm.rawBody, /dm one/);
  assert.match(secondDm.rawBody, /dm two/);
  assert.match(childOf(parsed, "slack:channel:mystery", null).rawBody, /unlisted room/);
  assert.ok(parsed.warnings?.includes("Slack folder mystery is not listed in the export index."));
  assert.equal(parsed.pages.some((item) => item.title === "Group direct messages"), false);
  assert.deepEqual(parsed.extractedBinaries?.get("__uploads/F9/spec.pdf"), spec);
  assert.ok(parsed.assetPaths.includes("__uploads/F9/spec.pdf"));
  assert.ok(general.aliasPaths.includes("slack/general"));
});

test("Raft export keeps project hierarchy, thread ids, and path messages", () => {
  const parsed = parseRaftExport([
    textFile("harbor/target/messages.json", JSON.stringify({
      server: { name: "Harbor" },
      target: {
        id: "ops",
        name: "#ops",
        messages: [
          { id: "m1", content: "Parent", createdAt: "2024-03-09T12:00:00Z", sender: { name: "Ada" } },
          { id: "m3", content: "Later root", createdAt: "2024-03-10T13:00:00Z", sender: { name: "Ada" } },
          { id: "m2", content: "Child reply", createdAt: "2024-03-10T12:00:00Z", sender: { name: "Bea" }, thread: { id: "m1" } },
        ],
      },
    })),
    byteFile("harbor/target/messages/extra.json", Buffer.from(JSON.stringify({
      messages: [{ id: "p1", content: "path only", createdAt: "2024-04-01T00:00:00Z", sender: { name: "Cal" } }],
    }))),
    textFile("harbor/workspace.json", JSON.stringify({
      projects: [{ id: "p1", name: "Launch" }],
      channels: [{
        id: "c-plan",
        name: "plan",
        projectId: "p1",
        messages: [{ id: "a1", content: "kickoff", createdAt: "2024-01-01T00:00:00Z", sender: { name: "Ada" } }],
      }],
      notes: [{ id: "n1", title: "Retro note", content: "shipped", channelId: "c-plan" }],
      memory: [{ id: "mem1", title: "Ada memory", content: "prefers tests" }],
    })),
    textFile("Launch/retro.md", "# Retro\n\nKeep the notes.\n"),
  ]);

  assert.equal(parsed.workspaceName, "Harbor");
  const ops = must(parsed, "raft:channel:ops");
  assert.equal(ops.title, "ops");
  assert.match(ops.rawBody, /\*\*Ada\*\*/);
  assert.match(ops.rawBody, /\*\*Bea\*\*/);
  before(ops.rawBody, "Parent", "Child reply");
  before(ops.rawBody, "Child reply", "Later root");
  before(ops.rawBody, "Child reply", "## 2024-03-10");
  assert.match(must(parsed, "raft:channel:extra").rawBody, /path only/);
  const plan = childOf(parsed, "raft:channel:c-plan", "raft:project:p1");
  assert.equal(plan.title, "plan");
  assert.match(plan.rawBody, /kickoff/);
  assert.match(childOf(parsed, "raft:notes:n1", "raft:channel:c-plan").rawBody, /shipped/);
  assert.match(childOf(parsed, "raft:memory:mem1", "raft:folder:memory").rawBody, /prefers tests/);
  const retro = childOf(parsed, "raft:md:Launch/retro.md", "raft:project:p1");
  assert.equal(retro.title, "Retro");
  assert.match(retro.rawBody, /Keep the notes/);
  assert.doesNotMatch(retro.rawBody, /^# Retro/);
});

test("Multica export groups CSV issues, keeps duplicate titles, and nests comments", () => {
  const csv = [
    "identifier,title,status,priority,project,description,created_at",
    "IMP-1,Ship import,Todo,High,Import,\"line1",
    "line2\",2024-05-01T00:00:00Z",
    "IMP-2,Ship import,In Progress,Low,Import,second copy,2024-05-02T00:00:00Z",
    "IMP-3,Ship import,Todo,Low,Other,other project,2024-05-03T00:00:00Z",
    "IMP-4,Fill me,Todo,Low,Import,,2024-05-03T01:00:00Z",
  ].join("\n");
  const parsed = parseMulticaExport([
    textFile("issues.csv", csv),
    textFile("issues.json", JSON.stringify({
      workspaceName: "Multica Lab",
      issues: [
        {
          id: "iss-parent",
          identifier: "IMP-P",
          title: "Parent issue",
          status: "Todo",
          project: "Import",
          description: "parent body",
          comments: [
            { id: "c1", content: "top comment", author: "Ada", created_at: "2024-05-04T00:00:00Z" },
            { id: "c2", content: "reply comment", author: "Bea", parent_id: "c1", created_at: "2024-05-04T01:00:00Z" },
          ],
        },
        {
          id: "iss-child",
          identifier: "IMP-C",
          title: "Child issue",
          status: "Todo",
          project_id: "Import",
          parent_issue_id: "iss-parent",
          description: "child body",
        },
        { id: "IMP-4", title: "Fill me", description: "filled later", status: "Done", project: "Import" },
      ],
      comments: [
        { id: "c3", issue_id: "iss-parent", content: "envelope comment", author: "Cara", created_at: "2024-05-05T00:00:00Z" },
      ],
      agents: [{ id: "ag1", name: "Importer", description: "reads csv" }],
    })),
    textFile("Import/notes.md", "# Notes\n\nKeep this doc.\n"),
  ]);

  assert.equal(parsed.workspaceName, "Multica Lab");
  const copies = parsed.pages.filter((item) => item.title === "Ship import");
  assert.deepEqual(copies.map((item) => item.sourceKey).sort(), ["multica:issue:IMP-1", "multica:issue:IMP-2", "multica:issue:IMP-3"]);
  const first = childOf(parsed, "multica:issue:IMP-1", "multica:status:Import:Todo");
  assert.match(first.rawBody, /line1\nline2/);
  assert.match(first.rawBody, /\*\*IMP-1\*\*/);
  childOf(parsed, "multica:issue:IMP-2", "multica:status:Import:In Progress");
  childOf(parsed, "multica:issue:IMP-3", "multica:status:Other:Todo");
  const summary = childOf(parsed, "multica:summary:Import", "multica:project:Import");
  assert.equal(summary.title, "Import issues");
  assert.equal(summary.sourceKind, "page");
  for (const identifier of ["IMP-1", "IMP-2", "IMP-4", "IMP-P", "IMP-C"]) assert.match(summary.rawBody, new RegExp(identifier));
  const filled = must(parsed, "multica:issue:IMP-4");
  assert.match(filled.rawBody, /filled later/);
  assert.match(filled.rawBody, /Status: Todo/);
  childOf(parsed, "multica:issue:iss-parent", "multica:status:Import:Todo");
  childOf(parsed, "multica:issue:iss-child", "multica:issue:iss-parent");
  childOf(parsed, "multica:comment:c1", "multica:issue:iss-parent");
  assert.match(childOf(parsed, "multica:comment:c2", "multica:comment:c1").rawBody, /reply comment/);
  assert.match(childOf(parsed, "multica:comment:c3", "multica:issue:iss-parent").rawBody, /envelope comment/);
  assert.match(childOf(parsed, "multica:agent:ag1", "multica:folder:agents").rawBody, /reads csv/);
  const notes = childOf(parsed, "multica:md:Import/notes.md", "multica:project:Import");
  assert.equal(notes.title, "Notes");
  assert.match(notes.rawBody, /Keep this doc/);
});

test("T3 export restores userdata threads in time order and keeps duplicate titles", () => {
  const shot = Uint8Array.of(7, 7, 7);
  const huge = "OVERFLOW".repeat(3000);
  const databases = writeT3Databases(huge);
  const parsed = parseT3Export([
    textFile("threads-export-demo.json", JSON.stringify({
      threads: [
        {
          id: "t1",
          title: "Standup",
          messages: [
            { id: "m2", role: "assistant", text: "later standup", created_at: "2024-06-02T00:00:00Z" },
            { id: "m1", role: "user", text: "earlier standup", created_at: "2024-06-01T00:00:00Z" },
          ],
        },
        {
          id: "t2",
          title: "Standup",
          messages: [{ id: "m3", role: "user", text: "other standup", created_at: "2024-06-03T00:00:00Z" }],
        },
      ],
    })),
    textFile("daily.csv", [
      "thread_id,title,role,text,created_at",
      "csv-1,Daily,assistant,csv reply,2024-06-04T01:00:00Z",
      "csv-1,Daily,user,csv hello,2024-06-04T00:00:00Z",
    ].join("\n")),
    byteFile("userdata/state.sqlite", databases.v1),
    byteFile("userdata/statev2.sqlite", databases.v2),
    byteFile("files/shot.png", shot),
  ]);

  const standups = parsed.pages.filter((item) => item.title === "Standup");
  assert.deepEqual(standups.map((item) => item.sourceKey).sort(), ["t3:thread:t1", "t3:thread:t2"]);
  before(must(parsed, "t3:thread:t1").rawBody, "earlier standup", "later standup");
  assert.match(must(parsed, "t3:thread:t2").rawBody, /other standup/);
  before(must(parsed, "t3:thread:csv-1").rawBody, "csv hello", "csv reply");
  const shared = childOf(parsed, "t3:thread:shared", "t3:project:proj-1");
  assert.equal(shared.title, "New title");
  assert.equal(must(parsed, "t3:project:proj-1").title, "Launchpad");
  assert.match(shared.rawBody, /from payload/);
  assert.match(shared.rawBody, /from table/);
  assert.ok(shared.rawBody.includes(huge));
  before(shared.rawBody, huge, "from table");
  before(shared.rawBody, "from table", "from payload");
  assert.match(shared.rawBody, /\[shot\.png\]\(files\/shot\.png\)/);
  assert.deepEqual(parsed.extractedBinaries?.get("files/shot.png"), shot);
});

test("Orca export keeps worktrees, duplicate sessions, reviews, and attachments", () => {
  const shot = Uint8Array.of(3, 3, 3);
  const parsed = parseOrcaExport([
    textFile("session.json", JSON.stringify({
      repo: { id: "repo1", name: "app" },
      worktrees: [
        {
          id: "wt-root",
          displayName: "main",
          branch: "main",
          path: "/work/app",
          repo: { id: "repo1", name: "app" },
          childWorktreeIds: ["wt-child"],
          diffComments: [
            { id: "r1", author: "Ada", text: "nit", path: "src/a.ts", line: 10, createdAt: "2024-07-01T00:00:00Z" },
            { id: "r2", author: "Bea", text: "fixed", replyTo: "r1", path: "src/a.ts", line: 10, createdAt: "2024-07-01T01:00:00Z" },
          ],
        },
        { id: "wt-child", displayName: "feature", branch: "feat", path: "/work/app-feat" },
      ],
      sessions: [
        {
          id: "s1",
          title: "Login",
          worktreeId: "wt-child",
          messages: [
            { id: "a", role: "user", text: "second", createdAt: "2024-07-02T01:00:00Z" },
            {
              id: "b",
              role: "user",
              text: "first",
              createdAt: "2024-07-02T00:00:00Z",
              attachments: [{ name: "shot.png", path: "shots/shot.png" }],
            },
          ],
        },
        {
          id: "s2",
          title: "Login",
          worktreeId: "wt-child",
          messages: [{ id: "c", role: "assistant", text: "other login", createdAt: "2024-07-03T00:00:00Z" }],
        },
      ],
    })),
    textFile("show.json", JSON.stringify({
      worktree: {
        id: "wt-show",
        displayName: "Show me",
        branch: "show",
        path: "/tmp/show",
        parentWorktreeId: "wt-missing",
      },
    })),
    textFile("app/plan.md", "# Plan\n\nShip the importer.\n"),
    byteFile("shots/shot.png", shot),
  ]);

  assert.equal(parsed.workspaceName, "app");
  const root = childOf(parsed, "orca:worktree:wt-root", "orca:repo:repo1");
  assert.equal(root.sourceKind, "folder");
  assert.match(root.rawBody, /Branch: main/);
  childOf(parsed, "orca:worktree:wt-child", "orca:worktree:wt-root");
  const review = childOf(parsed, "orca:review:wt-root", "orca:worktree:wt-root");
  assert.match(review.rawBody, /src\/a\.ts:10/);
  before(review.rawBody, "nit", "fixed");
  assert.match(review.rawBody, /> fixed/);
  const login = childOf(parsed, "orca:session:s1", "orca:worktree:wt-child");
  const other = childOf(parsed, "orca:session:s2", "orca:worktree:wt-child");
  assert.equal(login.title, "Login");
  assert.equal(other.title, "Login");
  before(login.rawBody, "first", "second");
  assert.match(login.rawBody, /\[shot\.png\]\(shots\/shot\.png\)/);
  assert.match(other.rawBody, /other login/);
  const shown = must(parsed, "orca:worktree:wt-show");
  assert.equal(shown.title, "Show me");
  assert.equal(shown.parentSourceKey, null);
  assert.match(shown.rawBody, /Branch: show/);
  assert.ok(parsed.warnings?.includes("Missing parent worktree wt-missing."));
  const plan = childOf(parsed, "orca:md:app/plan.md", "orca:repo:repo1");
  assert.equal(plan.title, "Plan");
  assert.match(plan.rawBody, /Ship the importer/);
  assert.deepEqual(parsed.extractedBinaries?.get("shots/shot.png"), shot);
});

test("empty exports keep the fallback workspace name", () => {
  const cases = [
    [parseSlackExport, "Slack"],
    [parseRaftExport, "Raft"],
    [parseMulticaExport, "Multica"],
    [parseT3Export, "T3"],
    [parseOrcaExport, "Orca"],
  ];
  for (const [parse, name] of cases) {
    const parsed = parse([]);
    assert.equal(parsed.workspaceName, name);
    assert.deepEqual(parsed.pages, []);
    assert.equal(parsed.warnings, undefined);
    assert.deepEqual(parsed.assetPaths, []);
  }
});

test("unreadable exports warn and do not throw", () => {
  const raft = parseRaftExport([textFile("bad.json", "{")]);
  assert.deepEqual(raft.warnings, [
    "Skipped unreadable JSON: bad.json",
    "No conversations found in this export.",
  ]);
  assert.deepEqual(raft.pages, []);
  const t3 = parseT3Export([byteFile("broken.sqlite", Uint8Array.of(1, 2, 3))]);
  assert.ok(t3.warnings?.some((warning) => warning.includes("Skipped unreadable SQLite database: broken.sqlite")));
  assert.ok(t3.warnings?.includes("No conversations found in this export."));
});

function writeT3Databases(huge) {
  const dir = mkdtempSync(join(tmpdir(), "t3-export-"));
  try {
    const v1 = new DatabaseSync(join(dir, "state.sqlite"));
    v1.exec(`
      PRAGMA journal_mode=DELETE;
      CREATE TABLE projection_projects (project_id TEXT PRIMARY KEY, title TEXT);
      CREATE TABLE projection_threads (
        thread_id TEXT PRIMARY KEY,
        project_id TEXT,
        title TEXT,
        created_at TEXT,
        updated_at TEXT
      );
      CREATE TABLE projection_thread_messages (
        message_id TEXT PRIMARY KEY,
        thread_id TEXT,
        turn_id TEXT,
        role TEXT,
        text TEXT,
        is_streaming INTEGER,
        attachments_json TEXT,
        created_at TEXT
      );
    `);
    v1.prepare("INSERT INTO projection_projects (project_id, title) VALUES (?, ?)").run("proj-1", "Launchpad");
    v1.prepare("INSERT INTO projection_threads (thread_id, project_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").run(
      "shared",
      "proj-1",
      "Old title",
      "2024-08-01T00:00:00Z",
      "2024-08-02T00:00:00Z",
    );
    v1.prepare(`INSERT INTO projection_thread_messages (
      message_id, thread_id, turn_id, role, text, is_streaming, attachments_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      "m-v1",
      "shared",
      "turn-1",
      "user",
      huge,
      0,
      JSON.stringify(["files/shot.png"]),
      "2024-08-01T01:00:00Z",
    );
    v1.close();

    const v2 = new DatabaseSync(join(dir, "statev2.sqlite"));
    v2.exec(`
      PRAGMA journal_mode=DELETE;
      CREATE TABLE orchestration_v2_projection_threads (
        thread_id TEXT PRIMARY KEY,
        project_id TEXT,
        title TEXT,
        default_provider TEXT,
        runtime_mode TEXT,
        interaction_mode TEXT,
        created_at TEXT,
        updated_at TEXT,
        payload_json TEXT
      );
      CREATE TABLE orchestration_v2_messages (
        message_id TEXT PRIMARY KEY,
        thread_id TEXT,
        role TEXT,
        content TEXT,
        created_at TEXT
      );
    `);
    v2.prepare(`INSERT INTO orchestration_v2_projection_threads (
      thread_id, project_id, title, default_provider, runtime_mode, interaction_mode, created_at, updated_at, payload_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      "shared",
      "proj-1",
      "New title",
      "openai",
      "local",
      "chat",
      "2024-08-01T00:00:00Z",
      "2024-08-03T00:00:00Z",
      JSON.stringify({ messages: [{ id: "m-payload", role: "assistant", content: "from payload", created_at: "2024-08-01T03:00:00Z" }] }),
    );
    v2.prepare("INSERT INTO orchestration_v2_messages (message_id, thread_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)").run(
      "m-v2",
      "shared",
      "assistant",
      "from table",
      "2024-08-01T02:00:00Z",
    );
    v2.close();
    return {
      v1: readFileSync(join(dir, "state.sqlite")),
      v2: readFileSync(join(dir, "statev2.sqlite")),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
