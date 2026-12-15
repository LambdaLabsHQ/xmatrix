import { parseCsvRows } from "./notion-migration.js";
import type { NotionMigrationSourceKind } from "./notion-migration.js";
import type {
  ParsedWorkspaceImport,
  WorkspaceImportRawFile,
  WorkspaceImportSourceId,
} from "./workspace-import-types.js";

/**
 * Pure parsers for chat and agent exports (Slack, Raft, Multica, T3, Orca).
 * Each one returns the shared `ParsedWorkspaceImport` tree. Replies stay on the
 * message they answer, including when a Slack `thread_ts` lands in a later day's file.
 * Duplicate conversation titles stay separate pages. No Node or network APIs.
 */

interface PreparedFile {
  readonly path: string;
  readonly name: string;
  readonly text?: string;
  readonly bytes?: Uint8Array;
}

interface ChatAttachment {
  readonly name: string;
  readonly href: string;
  readonly remote?: string;
}

interface ChatLine {
  id: string;
  parentId: string | null;
  groupId: string | null;
  threadId: string;
  at: number | null;
  tie: string;
  seq: number;
  author: string;
  text: string;
  attachments: ChatAttachment[];
}

interface PageDraft {
  sourceKey: string;
  parentSourceKey: string | null;
  title: string;
  exportPath: string;
  body: string;
  kind: NotionMigrationSourceKind;
  sort: string;
  aliases: string[];
}

interface AssetBank {
  readonly files: ReadonlyMap<string, PreparedFile>;
  readonly assets: Map<string, Uint8Array | undefined>;
}

interface Collected {
  readonly workspaceName?: string;
  readonly drafts: PageDraft[];
}

export function parseSlackExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Slack",
): ParsedWorkspaceImport {
  return assemble("slack", defaultWorkspaceName, files, collectSlack);
}

export function parseRaftExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Raft",
): ParsedWorkspaceImport {
  return assemble("raft", defaultWorkspaceName, files, collectRaft);
}

export function parseMulticaExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Multica",
): ParsedWorkspaceImport {
  return assemble("multica", defaultWorkspaceName, files, collectMultica);
}

export function parseT3Export(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "T3",
): ParsedWorkspaceImport {
  return assemble("t3", defaultWorkspaceName, files, collectT3);
}

export function parseOrcaExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Orca",
): ParsedWorkspaceImport {
  return assemble("orca", defaultWorkspaceName, files, collectOrca);
}

function assemble(
  sourceId: WorkspaceImportSourceId,
  fallbackName: string,
  files: readonly WorkspaceImportRawFile[],
  collect: (files: readonly PreparedFile[], bank: AssetBank, warnings: string[]) => Collected,
): ParsedWorkspaceImport {
  const prepared = prepareFiles(files);
  const bank = makeBank(prepared);
  const warnings: string[] = [];
  const collected = collect(prepared, bank, warnings);
  const drafts = orderDrafts(collected.drafts);
  if (prepared.length > 0 && drafts.length === 0) {
    warn(warnings, "No conversations found in this export.");
  }
  const pages = drafts.map((page) => ({
    sourceKey: page.sourceKey,
    notionId: null,
    parentSourceKey: page.parentSourceKey,
    exportPath: page.exportPath,
    title: page.title,
    rawBody: page.body,
    sourceKind: page.kind,
    aliasPaths: [...new Set(page.aliases.map((alias) => alias.toLowerCase()))],
  }));
  const assetPaths = [...bank.assets.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const binaries = new Map<string, Uint8Array>();
  for (const path of assetPaths) {
    const bytes = bank.assets.get(path);
    if (bytes) binaries.set(path, bytes);
  }
  return {
    sourceId,
    workspaceName: collected.workspaceName?.trim() || fallbackName.trim() || "Import",
    pages,
    assetPaths,
    ...(binaries.size > 0 ? { extractedBinaries: binaries } : {}),
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

function collectSlack(files: readonly PreparedFile[], bank: AssetBank, warnings: string[]): Collected {
  const users = new Map<string, string>();
  const channels = new Map<string, string>();
  const rooms: SlackRoom[] = [];
  let workspaceName: string | undefined;
  for (const file of files) {
    const value = jsonFile(file, warnings);
    if (!value) continue;
    if (file.name === "users.json") readSlackUsers(value, users);
    else if (file.name === "channels.json") rooms.push(...slackRooms(value, "channel", channels));
    else if (file.name === "groups.json") rooms.push(...slackRooms(value, "private", channels));
    else if (file.name === "dms.json") rooms.push(...slackDms(value, users, "dm"));
    else if (file.name === "mpims.json") rooms.push(...slackDms(value, users, "mpim"));
    else if (isRecord(value)) {
      const team = recordField(value, ["workspace", "team"]);
      workspaceName ??= nameOf(team) ?? str(field(value, ["workspaceName", "workspace_name"]));
    }
  }
  const byFolder = new Map<string, ChatLine[]>();
  const dayFiles = files.filter((file) => /^\d{4}-\d{2}-\d{2}\.json$/u.test(file.name));
  dayFiles.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  let seq = 0;
  for (const file of dayFiles) {
    const folder = file.path.split("/").at(-2);
    if (!folder) continue;
    const value = jsonFile(file, warnings);
    const messages = Array.isArray(value) ? value : arrayField(isRecord(value) ? value : {}, ["messages"]) ?? [];
    const bucket = byFolder.get(folder) ?? [];
    for (const item of messages) {
      if (!isRecord(item)) continue;
      const line = slackLine(item, users, channels, bank, seq);
      seq += 1;
      if (line) bucket.push(line);
    }
    byFolder.set(folder, bucket);
  }
  const claimed = new Set<string>();
  const drafts: PageDraft[] = [];
  const kinds = [
    ["channel", "Channels", "folder:channels"],
    ["private", "Private channels", "folder:private"],
    ["dm", "Direct messages", "folder:dms"],
    ["mpim", "Group direct messages", "folder:mpims"],
  ] as const;
  for (const [kind, title, id] of kinds) {
    const group = rooms.filter((room) => room.kind === kind);
    if (group.length === 0) continue;
    const parent = pushFolder(drafts, "slack", id, title, `0:${title}`);
    for (const room of group) {
      const folder = takeFolder(room, byFolder, claimed);
      const messages = folder ? byFolder.get(folder) ?? [] : [];
      drafts.push(makeDraft({
        sourceId: "slack",
        id: `${room.kind}:${room.id}`,
        parent: parent.sourceKey,
        title: room.title,
        body: joinBody(room.preamble, renderChat(messages, true)),
        kind: "page",
        sort: `1:${room.title.toLowerCase()}:${room.id}`,
        aliases: folder ? [`slack/${folder}`] : [],
      }));
    }
  }
  for (const [folder, messages] of byFolder) {
    if (claimed.has(folder)) continue;
    warn(warnings, `Slack folder ${folder} is not listed in the export index.`);
    drafts.push(makeDraft({
      sourceId: "slack",
      id: `channel:${folder}`,
      parent: null,
      title: folder,
      body: renderChat(messages, true),
      kind: "page",
      sort: `2:${folder.toLowerCase()}`,
      aliases: [`slack/${folder}`],
    }));
  }
  // Drop empty category folders that lost the race above. Rebuild categories
  // from the pages we actually emitted so a single public channel still sits
  // under Channels when that folder was created.
  return { ...(workspaceName ? { workspaceName } : {}), drafts: dropEmptySlackFolders(drafts) };
}

interface SlackRoom {
  readonly id: string;
  readonly title: string;
  readonly kind: "channel" | "private" | "dm" | "mpim";
  readonly preamble: string;
  readonly names: readonly string[];
}

function readSlackUsers(value: unknown, users: Map<string, string>): void {
  const rows = Array.isArray(value) ? value : arrayField(isRecord(value) ? value : {}, ["users"]) ?? [];
  for (const row of rows) {
    if (!isRecord(row)) continue;
    const id = str(field(row, ["id"]));
    if (!id) continue;
    users.set(id, slackUserName(row));
  }
}

function slackUserName(user: Record<string, unknown>): string {
  const profile = recordField(user, ["profile"]);
  const display = profile
    ? str(field(profile, ["display_name", "display_name_normalized", "real_name"]))
    : undefined;
  return display || str(field(user, ["real_name", "name", "id"])) || "Unknown";
}

function slackRooms(
  value: unknown,
  kind: SlackRoom["kind"],
  channels: Map<string, string>,
): SlackRoom[] {
  const rooms: SlackRoom[] = [];
  eachRecord(value, (row) => {
    const id = str(field(row, ["id"])) ?? str(field(row, ["name"]));
    const name = str(field(row, ["name"])) ?? id;
    if (!id || !name) return;
    channels.set(id, name);
    const purpose = slackMeta(row, "purpose");
    const topic = slackMeta(row, "topic");
    const bits = [purpose, topic ? `Topic: ${topic}` : "", row.is_archived === true ? "Archived" : ""].filter(Boolean);
    rooms.push({ id, title: name, kind, preamble: bits.join("\n\n"), names: [name, id] });
  });
  return rooms;
}

function slackDms(value: unknown, users: Map<string, string>, kind: "dm" | "mpim"): SlackRoom[] {
  const rooms: SlackRoom[] = [];
  eachRecord(value, (row) => {
    const id = str(field(row, ["id", "name"])) ?? "";
    if (!id) return;
    const members = stringList(field(row, ["members"]));
    const names = members.map((member) => users.get(member) ?? member).sort((a, b) => a.localeCompare(b));
    const mpimName = str(field(row, ["name"]));
    const fallback = kind === "dm" ? "Direct message" : "Group direct message";
    const title = mpimName && kind === "mpim" ? mpimName : names.join(", ") || fallback;
    rooms.push({ id, title, kind, preamble: "", names: [id, ...(mpimName ? [mpimName] : [])] });
  });
  return rooms;
}

function slackMeta(row: Record<string, unknown>, key: string): string {
  const value = field(row, [key]);
  if (typeof value === "string") return value.trim();
  if (isRecord(value)) return str(field(value, ["value"])) ?? "";
  return "";
}

function takeFolder(room: SlackRoom, byFolder: ReadonlyMap<string, ChatLine[]>, claimed: Set<string>): string | undefined {
  for (const name of room.names) {
    for (const folder of byFolder.keys()) {
      if (claimed.has(folder)) continue;
      if (folder.toLowerCase() === name.toLowerCase()) {
        claimed.add(folder);
        claimed.add(`room:${room.id}`);
        return folder;
      }
    }
  }
  claimed.add(`room:${room.id}`);
  return undefined;
}

function slackLine(
  message: Record<string, unknown>,
  users: Map<string, string>,
  channels: Map<string, string>,
  bank: AssetBank,
  seq: number,
): ChatLine | null {
  const subtype = str(field(message, ["subtype"]));
  if (subtype === "message_changed" || subtype === "message_deleted" || subtype === "tombstone") return null;
  const type = str(field(message, ["type"]));
  if (type && type !== "message") return null;
  const ts = str(field(message, ["ts", "timestamp"])) ?? "";
  if (!ts) return null;
  const threadTs = str(field(message, ["thread_ts", "threadTs"]));
  const userId = str(field(message, ["user", "bot_id"]));
  const author = (userId && users.get(userId))
    || str(field(message, ["username"]))
    || nameOf(recordField(message, ["bot_profile"]))
    || userId
    || "Unknown";
  const text = decodeSlack(messageText(message), users, channels);
  const attachments = slackAttachments(message, bank);
  if (!text && attachments.length === 0) return null;
  const parentId = threadTs && threadTs !== ts ? threadTs : null;
  return {
    id: ts,
    parentId,
    groupId: threadTs && threadTs !== ts ? threadTs : null,
    threadId: "channel",
    at: timeFromUnknown(ts),
    tie: ts,
    seq,
    author,
    text,
    attachments,
  };
}

function decodeSlack(text: string, users: Map<string, string>, channels: Map<string, string>): string {
  const decoded = text.replaceAll("&amp;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">");
  return decoded.replace(/<([^<>]+)>/gu, (_full, inner: string) => {
    if (inner.startsWith("@")) {
      const [id, label] = splitPipe(inner.slice(1));
      return `@${label || users.get(id) || id}`;
    }
    if (inner.startsWith("#")) {
      const [id, label] = splitPipe(inner.slice(1));
      return `#${label || channels.get(id) || id}`;
    }
    if (inner.startsWith("!")) {
      const [id, label] = splitPipe(inner.slice(1));
      const name = id.startsWith("subteam^") ? label || "group" : label || id;
      return `@${name}`;
    }
    const [url, label] = splitPipe(inner);
    return label ? `[${label}](${url})` : url;
  });
}

function slackAttachments(message: Record<string, unknown>, bank: AssetBank): ChatAttachment[] {
  const found: ChatAttachment[] = [];
  for (const file of arrayField(message, ["files"]) ?? []) {
    const id = str(field(file, ["id"])) ?? "";
    const name = str(field(file, ["name", "title"])) ?? (id || "attachment");
    const remote = str(field(file, ["url_private_download", "url_private", "permalink", "url"])) ?? "";
    const local = findSlackFile(bank, id, name);
    if (local) remember(bank, local);
    if (local) found.push({ name, href: local, ...(remote ? { remote } : {}) });
    else if (remote) found.push({ name, href: remote });
  }
  for (const item of arrayField(message, ["attachments"]) ?? []) {
    const href = str(field(item, ["title_link", "from_url", "image_url", "url"]));
    const name = str(field(item, ["title", "fallback"])) ?? href;
    if (href && name) found.push({ name, href });
  }
  return found;
}

function findSlackFile(bank: AssetBank, fileId: string, fileName: string): string | null {
  if (fileId) {
    for (const path of bank.files.keys()) {
      if (path.includes(`/${fileId}/`) || path.includes(`/${fileId}-`) || path.endsWith(`/${fileId}`)) return path;
    }
  }
  if (!fileName) return null;
  for (const path of bank.files.keys()) {
    const lower = path.toLowerCase();
    if (!lower.endsWith(`/${fileName.toLowerCase()}`)) continue;
    if (lower.includes("upload") || lower.includes("attachment") || lower.includes("file")) return path;
  }
  return null;
}

function dropEmptySlackFolders(drafts: PageDraft[]): PageDraft[] {
  const referenced = new Set(drafts.map((draft) => draft.parentSourceKey).filter((key): key is string => Boolean(key)));
  return drafts.filter((draft) => draft.kind !== "folder" || referenced.has(draft.sourceKey) || draft.body.trim());
}

function collectRaft(files: readonly PreparedFile[], bank: AssetBank, warnings: string[]): Collected {
  const projects = new Map<string, { id: string; title: string }>();
  const channels = new Map<string, RaftChannel>();
  const notes: RaftNote[] = [];
  let workspaceName: string | undefined;
  let seq = 0;
  for (const file of files) {
    const value = readJsonFile(file, warnings);
    if (value === undefined) continue;
    workspaceName ??= raftWorkspaceName(value);
    seq = absorbRaft(value, file.path, projects, channels, notes, bank, seq);
  }
  const drafts: PageDraft[] = [];
  for (const project of projects.values()) {
    pushFolder(drafts, "raft", `project:${project.id}`, project.title, `1:${project.title.toLowerCase()}`);
  }
  for (const channel of channels.values()) {
    const parent = channel.projectId && projects.has(channel.projectId) ? `raft:project:${channel.projectId}` : null;
    drafts.push(makeDraft({
      sourceId: "raft",
      id: `channel:${channel.id}`,
      parent,
      title: channel.title,
      body: joinBody(channel.preamble, renderChat(channel.messages, true)),
      kind: "page",
      sort: `2:${channel.title.toLowerCase()}:${channel.id}`,
    }));
  }
  const notesFolder = notes.some((note) => note.bucket === "notes" && !note.parentId);
  const memoryFolder = notes.some((note) => note.bucket === "memory");
  if (notesFolder) pushFolder(drafts, "raft", "folder:notes", "Notes", "3:notes");
  if (memoryFolder) pushFolder(drafts, "raft", "folder:memory", "Agent memory", "4:memory");
  for (const note of notes) {
    const parent = note.parentId && channels.has(note.parentId)
      ? `raft:channel:${note.parentId}`
      : note.bucket === "memory"
        ? "raft:folder:memory"
        : "raft:folder:notes";
    drafts.push(makeDraft({
      sourceId: "raft",
      id: `${note.bucket}:${note.id}`,
      parent,
      title: note.title,
      body: note.body,
      kind: "page",
      sort: `5:${note.title.toLowerCase()}:${note.id}`,
    }));
  }
  attachMarkdown(files, drafts, "raft", bank);
  return { ...(workspaceName ? { workspaceName } : {}), drafts };
}

interface RaftChannel {
  id: string;
  title: string;
  projectId: string | null;
  preamble: string;
  messages: ChatLine[];
}

interface RaftNote {
  id: string;
  title: string;
  body: string;
  parentId: string | null;
  bucket: "notes" | "memory";
}

function raftWorkspaceName(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  return nameOf(recordField(value, ["server", "workspace", "team"]))
    ?? str(field(value, ["workspaceName", "workspace_name"]));
}

function isTargetMessagesPath(path: string): boolean {
  const parts = path.toLowerCase().split("/");
  const messagesAt = parts.lastIndexOf("messages");
  return messagesAt > 0 && parts[messagesAt - 1] === "target";
}

function absorbRaft(
  value: unknown,
  path: string,
  projects: Map<string, { id: string; title: string }>,
  channels: Map<string, RaftChannel>,
  notes: RaftNote[],
  bank: AssetBank,
  seq: number,
): number {
  if (Array.isArray(value)) {
    const channelId = path.split("/").at(-1)?.replace(/\.jsonl?$/iu, "") || "messages";
    return pushRaftMessages(channels, channelId, channelTitle(channelId), null, value, bank, seq);
  }
  if (!isRecord(value)) return seq;
  for (const project of arrayField(value, ["projects"]) ?? []) {
    const id = str(field(project, ["id", "projectId", "project_id"])) ?? nameOf(project);
    const title = nameOf(project) ?? id;
    if (id && title) projects.set(id, { id, title });
  }
  const target = recordField(value, ["target"]);
  if (target && (arrayField(target, ["messages"]) || isTargetMessagesPath(path))) {
    const id = str(field(target, ["id", "channelId", "channel_id"])) ?? channelTitle(str(field(target, ["name", "title"])) ?? "messages");
    const title = channelTitle(str(field(target, ["name", "title"])) ?? id);
    seq = pushRaftMessages(channels, id, title, str(field(target, ["projectId", "project_id"])) ?? null, arrayField(target, ["messages"]) ?? [], bank, seq, target);
  }
  for (const channel of arrayField(value, ["channels", "conversations"]) ?? []) {
    const id = str(field(channel, ["id", "channelId", "channel_id"])) ?? nameOf(channel) ?? `channel-${channels.size + 1}`;
    const title = channelTitle(nameOf(channel) ?? id);
    const projectId = str(field(channel, ["projectId", "project_id", "project"])) ?? null;
    seq = pushRaftMessages(channels, id, title, projectId, arrayField(channel, ["messages"]) ?? [], bank, seq, channel);
  }
  if (!target && arrayField(value, ["messages"]) && isTargetMessagesPath(path)) {
    const id = path.split("/").at(-1)?.replace(/\.jsonl?$/iu, "") || "messages";
    seq = pushRaftMessages(channels, id, channelTitle(id), null, arrayField(value, ["messages"]) ?? [], bank, seq);
  }
  for (const note of arrayField(value, ["notes"]) ?? []) {
    const body = messageText(note);
    const title = nameOf(note) ?? "Note";
    notes.push({
      id: str(field(note, ["id"])) ?? title,
      title,
      body,
      parentId: str(field(note, ["channelId", "channel_id", "parentId", "parent_id"])) ?? null,
      bucket: "notes",
    });
  }
  for (const memory of arrayField(value, ["memory", "memories", "agentMemory", "agent_memory"]) ?? []) {
    const title = nameOf(memory) ?? str(field(memory, ["agent", "agentName"])) ?? "Memory";
    notes.push({
      id: str(field(memory, ["id"])) ?? title,
      title,
      body: messageText(memory),
      parentId: null,
      bucket: "memory",
    });
  }
  return seq;
}

function channelTitle(name: string): string {
  return name.replace(/^#/u, "").trim() || "messages";
}

function pushRaftMessages(
  channels: Map<string, RaftChannel>,
  id: string,
  title: string,
  projectId: string | null,
  messages: readonly Record<string, unknown>[],
  bank: AssetBank,
  seq: number,
  meta?: Record<string, unknown>,
): number {
  const channel = channels.get(id) ?? { id, title, projectId, preamble: "", messages: [] };
  channel.title = channel.title || title;
  channel.projectId ??= projectId;
  if (meta && !channel.preamble) {
    const topic = str(field(meta, ["topic", "purpose", "description"]));
    if (topic) channel.preamble = topic;
  }
  for (const message of messages) {
    const line = chatLineFromRecord(message, id, bank, seq);
    seq += 1;
    if (line.text || line.attachments.length > 0) channel.messages.push(line);
  }
  channels.set(id, channel);
  return seq;
}

function collectMultica(files: readonly PreparedFile[], bank: AssetBank, warnings: string[]): Collected {
  const projects = new Map<string, { id: string; title: string }>();
  const issues = new Map<string, MulticaIssue>();
  const comments: MulticaComment[] = [];
  const agents: Array<{ id: string; title: string; body: string }> = [];
  let workspaceName: string | undefined;
  let seq = 0;
  for (const file of files) {
    if (/\.(md|markdown)$/iu.test(file.name)) continue;
    const text = fileText(file);
    if (text && (/\.csv$/iu.test(file.name) || looksLikeIssueCsv(text))) {
      seq = absorbIssueCsv(text, projects, issues, comments, seq);
      continue;
    }
    const value = readJsonFile(file, warnings);
    if (value === undefined) continue;
    workspaceName ??= raftWorkspaceName(value);
    seq = absorbMultica(value, projects, issues, comments, agents, seq);
  }
  const drafts: PageDraft[] = [];
  for (const project of projects.values()) {
    pushFolder(drafts, "multica", `project:${project.id}`, project.title, `1:${project.title.toLowerCase()}`);
  }
  const byProject = new Map<string, MulticaIssue[]>();
  for (const issue of issues.values()) {
    const bucket = byProject.get(issue.projectId) ?? [];
    bucket.push(issue);
    byProject.set(issue.projectId, bucket);
  }
  for (const [projectId, group] of byProject) {
    const projectKey = `multica:project:${projectId}`;
    const table = markdownTable(
      ["Identifier", "Title", "Status", "Priority", "Assignee"],
      group
        .slice()
        .sort((a, b) => compareTime(a.at, b.at) || a.id.localeCompare(b.id))
        .map((issue) => [issue.identifier || issue.id, issue.title, issue.status, issue.priority, issue.assignee]),
    );
    const projectTitle = projects.get(projectId)?.title ?? projectId;
    drafts.push(makeDraft({
      sourceId: "multica",
      id: `summary:${projectId}`,
      parent: projectKey,
      title: `${projectTitle} issues`,
      body: table,
      kind: "page",
      sort: "0:summary",
    }));
    const statuses = new Map<string, MulticaIssue[]>();
    for (const issue of group) {
      const list = statuses.get(issue.status) ?? [];
      list.push(issue);
      statuses.set(issue.status, list);
    }
    for (const [status, statusIssues] of statuses) {
      const statusId = `status:${projectId}:${status}`;
      pushFolder(drafts, "multica", statusId, status, `1:${statusRank(status)}:${status.toLowerCase()}`, projectKey);
      for (const issue of statusIssues) {
        const parentIssue = issue.parentIssueId && issues.has(issue.parentIssueId)
          ? `multica:issue:${issue.parentIssueId}`
          : `multica:status:${projectId}:${status}`;
        drafts.push(makeDraft({
          sourceId: "multica",
          id: `issue:${issue.id}`,
          parent: parentIssue,
          title: issue.title,
          body: issueBody(issue),
          kind: "page",
          sort: `2:${padTime(issue.at)}:${issue.id}`,
          aliases: issue.identifier ? [`multica/${issue.identifier}`] : [],
        }));
      }
    }
  }
  for (const comment of comments) {
    const issue = resolveIssue(issues, comment.issueId);
    const parent = comment.parentId && comments.some((item) => item.id === comment.parentId)
      ? `multica:comment:${comment.parentId}`
      : issue
        ? `multica:issue:${issue.id}`
        : null;
    if (!issue && !comment.parentId) warn(warnings, `Comment ${comment.id} does not match an issue.`);
    drafts.push(makeDraft({
      sourceId: "multica",
      id: `comment:${comment.id}`,
      parent,
      title: comment.title,
      body: comment.body,
      kind: "page",
      sort: `3:${padTime(comment.at)}:${comment.id}`,
    }));
  }
  if (agents.length > 0) {
    pushFolder(drafts, "multica", "folder:agents", "Agents", "8:agents");
    for (const agent of agents) {
      drafts.push(makeDraft({
        sourceId: "multica",
        id: `agent:${agent.id}`,
        parent: "multica:folder:agents",
        title: agent.title,
        body: agent.body,
        kind: "page",
        sort: `9:${agent.title.toLowerCase()}`,
      }));
    }
  }
  attachMarkdown(files, drafts, "multica", bank);
  return { ...(workspaceName ? { workspaceName } : {}), drafts: dropEmptySlackFolders(drafts) };
}

interface MulticaIssue {
  id: string;
  identifier: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  assignee: string;
  projectId: string;
  parentIssueId: string | null;
  at: number | null;
}

interface MulticaComment {
  id: string;
  issueId: string;
  parentId: string | null;
  title: string;
  body: string;
  at: number | null;
}

function looksLikeIssueCsv(text: string): boolean {
  if (text.trimStart().startsWith("{") || text.trimStart().startsWith("[")) return false;
  const rows = parseCsvRows(text);
  const headers = (rows[0] ?? []).map(headerKey);
  const hasTitle = headers.some((header) => header === "title" || header === "name" || header === "summary");
  const hasIssue = headers.some((header) => ["status", "state", "identifier", "issue", "priority"].includes(header));
  return rows.length > 1 && hasTitle && hasIssue;
}

function absorbIssueCsv(
  text: string,
  projects: Map<string, { id: string; title: string }>,
  issues: Map<string, MulticaIssue>,
  comments: MulticaComment[],
  seq: number,
): number {
  const rows = parseCsvRows(text);
  const headers = (rows[0] ?? []).map(headerKey);
  for (const row of rows.slice(1)) {
    addMulticaIssue(rowRecord(headers, row), projects, issues, comments);
    seq += 1;
  }
  return seq;
}

function absorbMultica(
  value: unknown,
  projects: Map<string, { id: string; title: string }>,
  issues: Map<string, MulticaIssue>,
  comments: MulticaComment[],
  agents: Array<{ id: string; title: string; body: string }>,
  seq: number,
): number {
  const records = Array.isArray(value) ? value.filter(isRecord) : isRecord(value) ? [value] : [];
  for (const record of records) {
    for (const project of arrayField(record, ["projects"]) ?? []) addMulticaProject(project, projects);
    for (const issue of arrayField(record, ["issues"]) ?? []) addMulticaIssue(issue, projects, issues, comments);
    for (const comment of arrayField(record, ["comments", "timeline"]) ?? []) addMulticaComment(comment, comments);
    for (const agent of arrayField(record, ["agents"]) ?? []) {
      const id = str(field(agent, ["id", "agent_id", "agentId"])) ?? nameOf(agent) ?? `agent-${agents.length + 1}`;
      const title = nameOf(agent) ?? id;
      const body = str(field(agent, ["description", "instructions", "status"])) ?? "";
      if (!agents.some((item) => item.id === id)) agents.push({ id, title, body });
    }
    if (arrayField(record, ["issues"]) === undefined && (str(field(record, ["title"])) || str(field(record, ["identifier"])))) {
      addMulticaIssue(record, projects, issues, comments);
    }
  }
  return seq + records.length;
}

function addMulticaProject(project: Record<string, unknown>, projects: Map<string, { id: string; title: string }>): void {
  const title = nameOf(project);
  const id = str(field(project, ["id", "project_id", "projectId"])) ?? title;
  if (!id || !title) return;
  if (!projects.has(id)) projects.set(id, { id, title });
}

function addMulticaIssue(
  issue: Record<string, unknown>,
  projects: Map<string, { id: string; title: string }>,
  issues: Map<string, MulticaIssue>,
  comments: MulticaComment[],
): void {
  const identifier = str(field(issue, ["identifier", "key", "number"])) ?? "";
  const id = str(field(issue, ["id", "issue_id", "issueId"])) ?? identifier;
  const title = str(field(issue, ["title", "name", "summary"]));
  if (!id || !title) return;
  const projectRef = field(issue, ["project", "project_id", "projectId", "project_title", "project_name"]);
  const projectId = ensureNamedProject(projects, projectRef, "No project");
  const status = str(field(issue, ["status_name", "status", "state"])) ?? "No status";
  const next: MulticaIssue = {
    id,
    identifier,
    title,
    description: str(field(issue, ["description", "body"])) ?? "",
    status,
    priority: str(field(issue, ["priority"])) ?? "",
    assignee: personName(field(issue, ["assignee", "assignee_name", "assignee_id"])),
    projectId,
    parentIssueId: str(field(issue, ["parent_issue_id", "parentIssueId", "parent"])) ?? null,
    at: timeFromUnknown(field(issue, ["created_at", "createdAt", "updated_at", "updatedAt"])),
  };
  const existing = issues.get(id) ?? (identifier ? [...issues.values()].find((item) => item.identifier === identifier) : undefined);
  if (!existing) issues.set(id, next);
  else {
    existing.description ||= next.description;
    existing.status = existing.status === "No status" ? next.status : existing.status;
    existing.priority ||= next.priority;
    existing.assignee ||= next.assignee;
    existing.at ??= next.at;
    existing.parentIssueId ??= next.parentIssueId;
  }
  for (const comment of arrayField(issue, ["comments", "timeline"]) ?? []) {
    addMulticaComment({ ...comment, issue_id: str(field(comment, ["issue_id", "issueId"])) ?? id }, comments);
  }
}

function addMulticaComment(comment: Record<string, unknown>, comments: MulticaComment[]): void {
  if (str(field(comment, ["type"])) && str(field(comment, ["type"])) !== "comment") return;
  const body = messageText(comment);
  if (!body) return;
  const id = str(field(comment, ["id", "comment_id", "commentId"])) ?? `comment-${comments.length + 1}`;
  if (comments.some((item) => item.id === id)) return;
  const author = personName(field(comment, ["author", "author_name", "user", "actor"])) || str(field(comment, ["author_id", "author_type", "actor_id"])) || "Comment";
  const at = timeFromUnknown(field(comment, ["created_at", "createdAt", "timestamp"]));
  comments.push({
    id,
    issueId: str(field(comment, ["issue_id", "issueId", "issue"])) ?? "",
    parentId: str(field(comment, ["parent_id", "parentId", "replyTo", "reply_to"])) ?? null,
    title: at == null ? author : `${author} · ${formatStamp(at)}`,
    body,
    at,
  });
}

function ensureNamedProject(
  projects: Map<string, { id: string; title: string }>,
  value: unknown,
  fallback: string,
): string {
  const ref = isRecord(value) ? (str(field(value, ["id", "project_id"])) ?? nameOf(value)) : str(value);
  if (!ref) {
    if (!projects.has(fallback)) projects.set(fallback, { id: fallback, title: fallback });
    return fallback;
  }
  const existing = [...projects.values()].find((project) => project.id === ref || project.title.toLowerCase() === ref.toLowerCase());
  if (existing) return existing.id;
  const title = isRecord(value) ? nameOf(value) ?? ref : ref;
  projects.set(ref, { id: ref, title });
  return ref;
}

function resolveIssue(issues: ReadonlyMap<string, MulticaIssue>, issueId: string): MulticaIssue | undefined {
  return issues.get(issueId) ?? [...issues.values()].find((issue) => issue.identifier === issueId || issue.id === issueId);
}

function issueBody(issue: MulticaIssue): string {
  const meta = [
    issue.identifier ? `**${issue.identifier}**` : "",
    issue.status ? `Status: ${issue.status}` : "",
    issue.priority ? `Priority: ${issue.priority}` : "",
    issue.assignee ? `Assignee: ${issue.assignee}` : "",
  ].filter(Boolean).join("\n");
  return joinBody(meta, issue.description);
}

function statusRank(status: string): string {
  const key = status.toLowerCase().replace(/[\s-]+/gu, "_");
  const ranks: Record<string, string> = {
    backlog: "10",
    todo: "20",
    to_do: "20",
    open: "20",
    in_progress: "30",
    inprogress: "30",
    doing: "30",
    in_review: "40",
    review: "40",
    done: "50",
    closed: "50",
    cancelled: "60",
    canceled: "60",
  };
  return ranks[key] ?? "35";
}

function collectT3(files: readonly PreparedFile[], bank: AssetBank, warnings: string[]): Collected {
  const acc = emptyT3();
  let workspaceName: string | undefined;
  for (const file of files) {
    if (isSqliteFile(file)) {
      const generation = /statev2|orchestration_v2/iu.test(file.path) ? 2 : 1;
      for (const table of readSqliteTables(file.bytes ?? new Uint8Array(), warnings, file.path)) {
        const tableGeneration = /v2/iu.test(table.name) ? 2 : generation;
        absorbSqliteTable(table, acc, Math.max(generation, tableGeneration), bank);
      }
      continue;
    }
    if (/\.(md|markdown)$/iu.test(file.name)) continue;
    const text = fileText(file);
    if (!text) continue;
    if (/\.csv$/iu.test(file.name) || looksLikeT3Csv(text)) {
      absorbT3Csv(text, file.path, acc, bank);
      continue;
    }
    const parsed = readJsonFile(file, warnings);
    if (parsed === undefined) continue;
    if (isRecord(parsed)) workspaceName ??= str(field(parsed, ["workspaceName", "workspace_name"]));
    absorbT3Value(parsed, acc, 1, `file:${file.path}`, bank);
  }
  const drafts = pagesFromThreads("t3", acc, false);
  attachMarkdown(files, drafts, "t3", bank);
  return { ...(workspaceName ? { workspaceName } : {}), drafts };
}

interface T3Project {
  id: string;
  title: string;
  generation: number;
}

interface T3Thread {
  id: string;
  title: string;
  projectId: string | null;
  at: number | null;
  generation: number;
}

interface T3Acc {
  projects: Map<string, T3Project>;
  threads: Map<string, T3Thread>;
  messages: ChatLine[];
  seenMessages: Set<string>;
  seq: number;
}

function emptyT3(): T3Acc {
  return { projects: new Map(), threads: new Map(), messages: [], seenMessages: new Set(), seq: 0 };
}

function looksLikeT3Csv(text: string): boolean {
  if (text.trimStart().startsWith("{") || text.trimStart().startsWith("[")) return false;
  const headers = (parseCsvRows(text)[0] ?? []).map(headerKey);
  const hasText = headers.some((header) => ["text", "content", "body", "message"].includes(header));
  const hasRole = headers.includes("role") || headers.includes("author");
  const hasTime = headers.some((header) => ["created_at", "createdat", "timestamp", "ts"].includes(header));
  return hasText && (hasRole || hasTime);
}

function absorbT3Csv(text: string, path: string, acc: T3Acc, bank: AssetBank): void {
  const rows = parseCsvRows(text);
  const headers = (rows[0] ?? []).map(headerKey);
  for (const row of rows.slice(1)) {
    const record = rowRecord(headers, row);
    const threadHint = str(field(record, ["title"]));
    addT3Message(record, acc, 1, str(field(record, ["thread_id", "threadid"])) ?? `file:${path}`, bank, threadHint);
  }
}

function absorbT3Value(value: unknown, acc: T3Acc, generation: number, fallbackThread: string, bank: AssetBank): void {
  if (Array.isArray(value)) {
    const records = value.filter(isRecord);
    if (records.length > 0 && records.every(isMessageLike)) {
      for (const record of records) addT3Message(record, acc, generation, fallbackThread, bank);
      return;
    }
    for (const item of value) absorbT3Value(item, acc, generation, fallbackThread, bank);
    return;
  }
  if (!isRecord(value)) return;
  for (const project of arrayField(value, ["projects"]) ?? []) addT3Project(project, acc, generation);
  const threads = arrayField(value, ["threads", "conversations", "chats"]);
  const messages = arrayField(value, ["messages"]);
  if (threads) for (const thread of threads) addT3Thread(thread, acc, generation, bank);
  if (messages) for (const message of messages) addT3Message(message, acc, generation, fallbackThread, bank);
  if (!threads && !messages && arrayField(value, ["projects"]) === undefined) {
    if (isThreadLike(value)) addT3Thread(value, acc, generation, bank);
    else if (isMessageLike(value)) addT3Message(value, acc, generation, fallbackThread, bank);
  }
}

function addT3Project(project: Record<string, unknown>, acc: T3Acc, generation: number): void {
  const title = nameOf(project);
  const id = str(field(project, ["id", "project_id", "projectId"])) ?? title;
  if (!id || !title) return;
  const existing = [...acc.projects.values()].find((item) => item.id === id || item.title.toLowerCase() === title.toLowerCase());
  if (!existing) acc.projects.set(id, { id, title, generation });
  else if (generation >= existing.generation) {
    existing.title = title;
    existing.generation = generation;
  }
}

function addT3Thread(thread: Record<string, unknown>, acc: T3Acc, generation: number, bank: AssetBank): string {
  const id = str(field(thread, ["id", "thread_id", "threadId", "sessionId", "session_id"])) ?? `thread-${acc.threads.size + 1}`;
  const title = nameOf(thread) ?? id;
  const projectRef = field(thread, ["project", "project_id", "projectId", "project_title"]);
  const projectId = projectRef == null ? null : linkProject(acc, projectRef, generation);
  const at = timeFromUnknown(field(thread, ["created_at", "createdAt", "updated_at", "updatedAt"]));
  const existing = acc.threads.get(id);
  if (!existing) acc.threads.set(id, { id, title, projectId, at, generation });
  else if (generation >= existing.generation) {
    if (title && title !== id) existing.title = title;
    if (projectId) existing.projectId = projectId;
    if (at != null) existing.at = at;
    existing.generation = generation;
  }
  for (const message of arrayField(thread, ["messages"]) ?? []) addT3Message(message, acc, generation, id, bank);
  return id;
}

function addT3Message(
  message: Record<string, unknown>,
  acc: T3Acc,
  generation: number,
  fallbackThread: string,
  bank: AssetBank,
  titleHint?: string,
): void {
  const threadId = str(field(message, ["thread_id", "threadId", "conversation_id", "conversationId"])) ?? fallbackThread;
  if (!acc.threads.has(threadId)) {
    acc.threads.set(threadId, { id: threadId, title: titleHint && titleHint !== threadId ? titleHint : threadId, projectId: null, at: null, generation: 0 });
  }
  const thread = acc.threads.get(threadId)!;
  const projectRef = field(message, ["project", "project_id", "projectId"]);
  if (projectRef != null && thread.generation <= generation) thread.projectId ??= linkProject(acc, projectRef, generation);
  if (titleHint && (thread.title === thread.id || thread.generation < generation)) thread.title = titleHint;
  const text = messageText(message);
  const attachments = attachmentList(message, acc.seq, bank);
  if (!text && attachments.length === 0) return;
  const id = str(field(message, ["id", "message_id", "messageId"])) ?? `${threadId}:${acc.seq}`;
  const key = `${threadId}\0${id}`;
  acc.seq += 1;
  if (acc.seenMessages.has(key)) return;
  acc.seenMessages.add(key);
  const at = timeFromUnknown(field(message, ["created_at", "createdAt", "timestamp", "ts", "sent_at", "sentAt"]));
  acc.messages.push({
    id,
    parentId: relationOf(message, id).parentId,
    groupId: relationOf(message, id).groupId,
    threadId,
    at,
    tie: id,
    seq: acc.seq,
    author: messageAuthor(message),
    text,
    attachments,
  });
  if (thread.at == null || (at != null && at < thread.at)) thread.at = at;
}

function linkProject(acc: T3Acc, value: unknown, generation: number): string {
  const ref = isRecord(value) ? (str(field(value, ["id", "project_id"])) ?? nameOf(value) ?? "") : str(value) ?? "";
  if (!ref) return "";
  const existing = [...acc.projects.values()].find((project) => project.id === ref || project.title.toLowerCase() === ref.toLowerCase());
  if (existing) return existing.id;
  const title = isRecord(value) ? nameOf(value) ?? ref : ref;
  acc.projects.set(ref, { id: ref, title, generation });
  return ref;
}

function isMessageLike(record: Record<string, unknown>): boolean {
  return Boolean(str(field(record, ["role", "author"])) || messageText(record)) && !arrayField(record, ["messages"]);
}

function isThreadLike(record: Record<string, unknown>): boolean {
  return Boolean(arrayField(record, ["messages"]) || str(field(record, ["thread_id", "threadId"])) || nameOf(record));
}

function absorbSqliteTable(table: SqliteTable, acc: T3Acc, generation: number, bank: AssetBank): void {
  const name = table.name.toLowerCase();
  if (name.startsWith("sqlite_")) return;
  if (name.includes("message")) {
    for (const row of table.rows) addT3Message(row, acc, generation, str(field(row, ["thread_id", "threadId"])) ?? table.name, bank);
    return;
  }
  if (name.includes("project") && !name.includes("thread")) {
    for (const row of table.rows) addT3Project(row, acc, generation);
    return;
  }
  if (name.includes("thread")) {
    for (const row of table.rows) {
      const threadId = addT3Thread(row, acc, generation, bank);
      const payload = field(row, ["payload_json", "payload"]);
      if (typeof payload !== "string") continue;
      const parsed = parseJsonValue(payload);
      if (!isRecord(parsed)) continue;
      for (const message of arrayField(parsed, ["messages", "turns", "items"]) ?? []) {
        addT3Message(message, acc, generation, threadId, bank);
      }
    }
  }
}

function pagesFromThreads(sourceId: WorkspaceImportSourceId, acc: T3Acc, headings: boolean): PageDraft[] {
  const drafts: PageDraft[] = [];
  const projectKeys = new Map<string, string>();
  for (const project of acc.projects.values()) {
    const folder = pushFolder(drafts, sourceId, `project:${project.id}`, project.title, `1:${project.title.toLowerCase()}`);
    projectKeys.set(project.id, folder.sourceKey);
    projectKeys.set(project.title.toLowerCase(), folder.sourceKey);
  }
  for (const thread of acc.threads.values()) {
    const messages = acc.messages.filter((message) => message.threadId === thread.id);
    if (messages.length === 0 && thread.title === thread.id && thread.generation === 0) continue;
    const parent = thread.projectId ? projectKeys.get(thread.projectId) ?? projectKeys.get(thread.projectId.toLowerCase()) ?? null : null;
    drafts.push(makeDraft({
      sourceId,
      id: `thread:${thread.id}`,
      parent,
      title: thread.title,
      body: renderChat(messages, headings),
      kind: "page",
      sort: `2:${padTime(thread.at)}:${thread.id}`,
    }));
  }
  return drafts;
}

function collectOrca(files: readonly PreparedFile[], bank: AssetBank, warnings: string[]): Collected {
  const bag = emptyOrca();
  let seq = 0;
  let workspaceName: string | undefined;
  for (const file of files) {
    const value = readJsonFile(file, warnings);
    if (value === undefined) continue;
    seq = absorbOrca(value, file.path, bag, bank, seq);
    if (isRecord(value)) workspaceName ??= nameOf(recordField(value, ["repo", "project", "workspace"]));
  }
  for (const worktree of bag.worktrees.values()) {
    for (const childId of worktree.childIds) {
      const child = bag.worktrees.get(childId);
      if (child && !child.parentId) child.parentId = worktree.id;
    }
  }
  const drafts: PageDraft[] = [];
  for (const [id, title] of bag.repos) {
    pushFolder(drafts, "orca", `repo:${id}`, title, `1:${title.toLowerCase()}`);
  }
  for (const worktree of bag.worktrees.values()) {
    const missingParent = Boolean(worktree.parentId && !bag.worktrees.has(worktree.parentId));
    if (missingParent && worktree.parentId) warn(warnings, `Missing parent worktree ${worktree.parentId}.`);
    const parent = worktree.parentId && bag.worktrees.has(worktree.parentId)
      ? `orca:worktree:${worktree.parentId}`
      : worktree.repoId
        ? `orca:repo:${worktree.repoId}`
        : null;
    drafts.push(makeDraft({
      sourceId: "orca",
      id: `worktree:${worktree.id}`,
      parent,
      title: worktree.title,
      body: worktree.body,
      kind: "folder",
      sort: `2:${worktree.title.toLowerCase()}:${worktree.id}`,
    }));
    if (worktree.reviews.length > 0) {
      drafts.push(makeDraft({
        sourceId: "orca",
        id: `review:${worktree.id}`,
        parent: `orca:worktree:${worktree.id}`,
        title: "Review",
        body: renderChat(worktree.reviews, false),
        kind: "page",
        sort: "0:review",
      }));
    }
  }
  for (const session of bag.sessions.values()) {
    const parent = session.worktreeId && bag.worktrees.has(session.worktreeId)
      ? `orca:worktree:${session.worktreeId}`
      : session.projectId
        ? `orca:repo:${session.projectId}`
        : null;
    const lines = bag.messages.filter((message) => message.threadId === session.id);
    drafts.push(makeDraft({
      sourceId: "orca",
      id: `session:${session.id}`,
      parent,
      title: session.title,
      body: renderChat(lines, false),
      kind: "page",
      sort: `3:${padTime(session.at)}:${session.id}`,
    }));
  }
  attachMarkdown(files, drafts, "orca", bank);
  return { ...(workspaceName ? { workspaceName } : {}), drafts };
}

interface OrcaWorktree {
  id: string;
  title: string;
  parentId: string | null;
  repoId: string | null;
  childIds: string[];
  body: string;
  reviews: ChatLine[];
}

interface OrcaBag {
  repos: Map<string, string>;
  worktrees: Map<string, OrcaWorktree>;
  sessions: Map<string, T3Thread & { worktreeId: string | null }>;
  messages: ChatLine[];
  seen: Set<string>;
}

function emptyOrca(): OrcaBag {
  return { repos: new Map(), worktrees: new Map(), sessions: new Map(), messages: [], seen: new Set() };
}

function absorbOrca(value: unknown, path: string, bag: OrcaBag, bank: AssetBank, seq: number): number {
  if (Array.isArray(value)) {
    const records = value.filter(isRecord);
    if (records.length > 0 && records.every(isMessageLike)) {
      const id = `file:${path}`;
      const title = path.split("/").at(-1)?.replace(/\.jsonl?$/iu, "") || "Conversation";
      bag.sessions.set(id, { id, title, projectId: null, at: null, generation: 1, worktreeId: null });
      for (const record of records) seq = pushSessionMessage(record, id, bag, bank, seq);
      return seq;
    }
    for (const item of value) seq = absorbOrca(item, path, bag, bank, seq);
    return seq;
  }
  if (!isRecord(value)) return seq;
  for (const repo of arrayField(value, ["repos", "projects"]) ?? []) {
    const title = nameOf(repo);
    const id = str(field(repo, ["id", "repoId"])) ?? title;
    if (id && title) bag.repos.set(id, title);
  }
  const single = recordField(value, ["worktree"]);
  const listed = arrayField(value, ["worktrees"]) ?? [];
  for (const worktree of single ? [single, ...listed] : listed) addOrcaWorktree(worktree, bag, bank);
  for (const session of arrayField(value, ["sessions", "conversations", "chats"]) ?? []) {
    seq = addOrcaSession(session, bag, bank, seq);
  }
  if (arrayField(value, ["messages"]) && !arrayField(value, ["sessions", "conversations", "chats"])) {
    const id = str(field(value, ["id", "sessionId"])) ?? `file:${path}`;
    const title = nameOf(value) ?? id;
    const worktreeId = str(field(value, ["worktreeId", "worktree_id"])) ?? null;
    bag.sessions.set(id, { id, title, projectId: null, at: null, generation: 1, worktreeId });
    for (const message of arrayField(value, ["messages"]) ?? []) seq = pushSessionMessage(message, id, bag, bank, seq);
  }
  return seq;
}

function addOrcaWorktree(worktree: Record<string, unknown>, bag: OrcaBag, bank: AssetBank): void {
  const id = str(field(worktree, ["id", "worktreeId", "worktree_id"]));
  if (!id) return;
  const repoRef = field(worktree, ["repo", "repoName", "repo_name", "project"]);
  const repoName = isRecord(repoRef) ? nameOf(repoRef) : str(repoRef);
  const repoId = isRecord(repoRef) ? (str(field(repoRef, ["id"])) ?? repoName) : repoName;
  if (repoId && repoName) bag.repos.set(repoId, repoName);
  const title = str(field(worktree, ["displayName", "display_name", "name", "title", "branch"])) ?? id;
  const branch = str(field(worktree, ["branch"]));
  const treePath = str(field(worktree, ["path"]));
  const comment = str(field(worktree, ["comment", "checkpoint"])) ?? "";
  const body = [branch ? `Branch: ${branch}` : "", treePath ? `Path: ${treePath}` : "", comment].filter(Boolean).join("\n");
  const reviews: ChatLine[] = [];
  let seq = 0;
  for (const review of arrayField(worktree, ["diffComments", "reviewComments", "diff_comments"]) ?? []) {
    const line = chatLineFromRecord(review, id, bank, seq);
    const file = str(field(review, ["path", "file", "filename"]));
    const lineNo = str(field(review, ["line", "lineNumber"]));
    if (file) line.text = joinBody(`${file}${lineNo ? `:${lineNo}` : ""}`, line.text);
    if (line.text || line.attachments.length) reviews.push(line);
    seq += 1;
  }
  const childIds = stringList(field(worktree, ["childWorktreeIds", "child_worktree_ids"]));
  const existing = bag.worktrees.get(id);
  bag.worktrees.set(id, {
    id,
    title,
    parentId: str(field(worktree, ["parentWorktreeId", "parent_worktree_id", "parentId"])) ?? existing?.parentId ?? null,
    repoId: repoId ?? existing?.repoId ?? null,
    childIds: childIds.length > 0 ? childIds : existing?.childIds ?? [],
    body: body || existing?.body || "",
    reviews: reviews.length > 0 ? reviews : existing?.reviews ?? [],
  });
}

function addOrcaSession(session: Record<string, unknown>, bag: OrcaBag, bank: AssetBank, seq: number): number {
  const id = str(field(session, ["id", "sessionId", "session_id"])) ?? `session-${bag.sessions.size + 1}`;
  const title = nameOf(session) ?? id;
  const worktreeId = str(field(session, ["worktreeId", "worktree_id", "worktree"])) ?? null;
  const at = timeFromUnknown(field(session, ["created_at", "createdAt"]));
  bag.sessions.set(id, { id, title, projectId: null, at, generation: 1, worktreeId });
  for (const message of arrayField(session, ["messages"]) ?? []) seq = pushSessionMessage(message, id, bag, bank, seq);
  return seq;
}

function pushSessionMessage(message: Record<string, unknown>, threadId: string, bag: OrcaBag, bank: AssetBank, seq: number): number {
  const line = chatLineFromRecord(message, threadId, bank, seq);
  if (!line.text && line.attachments.length === 0) return seq + 1;
  const key = `${threadId}\0${line.id}`;
  if (bag.seen.has(key)) return seq + 1;
  bag.seen.add(key);
  bag.messages.push(line);
  const session = bag.sessions.get(threadId);
  if (session && line.at != null && (session.at == null || line.at < session.at)) session.at = line.at;
  return seq + 1;
}

function chatLineFromRecord(record: Record<string, unknown>, threadId: string, bank: AssetBank, seq: number): ChatLine {
  const id = str(field(record, ["id", "message_id", "messageId", "ts", "uuid"])) ?? `${threadId}:${seq}`;
  const relation = relationOf(record, id);
  return {
    id,
    parentId: relation.parentId,
    groupId: relation.groupId,
    threadId,
    at: timeFromUnknown(field(record, ["created_at", "createdAt", "timestamp", "ts", "sent_at", "sentAt", "time", "date"])),
    tie: id,
    seq,
    author: messageAuthor(record),
    text: messageText(record),
    attachments: attachmentList(record, seq, bank),
  };
}

function relationOf(record: Record<string, unknown>, ownId: string): { parentId: string | null; groupId: string | null } {
  const explicit = str(field(record, ["parentId", "parent_id", "replyTo", "reply_to", "inReplyTo", "in_reply_to"]));
  const nested = recordField(record, ["thread"]);
  const nestedId = nested ? str(field(nested, ["id", "threadId", "thread_id"])) : undefined;
  const groupId = nestedId ?? str(field(record, ["threadId", "thread_id"])) ?? null;
  const parentId = explicit && explicit !== ownId ? explicit : groupId && groupId !== ownId ? groupId : null;
  return { parentId, groupId };
}

function messageAuthor(record: Record<string, unknown>): string {
  const sender = field(record, ["sender", "from", "author", "user"]);
  if (isRecord(sender)) return str(field(sender, ["name", "displayName", "display_name", "real_name", "username", "id"])) ?? "";
  return str(field(record, ["role", "author", "username", "sender_name", "senderName"])) ?? (typeof sender === "string" ? sender : "");
}

function messageText(record: Record<string, unknown>): string {
  const value = field(record, ["text", "content", "body", "message", "plain_text", "description"]);
  if (typeof value === "string") return value.trim();
  if (!Array.isArray(value)) return "";
  const parts: string[] = [];
  for (const part of value) {
    if (typeof part === "string") parts.push(part);
    else if (isRecord(part)) {
      const text = field(part, ["text", "content", "value"]);
      if (typeof text === "string") parts.push(text);
      else if (isRecord(text)) {
        const nested = str(field(text, ["value", "text"]));
        if (nested) parts.push(nested);
      }
    }
  }
  return parts.join("\n").trim();
}

function attachmentList(record: Record<string, unknown>, seq: number, bank: AssetBank): ChatAttachment[] {
  const raw = field(record, ["attachments", "files", "assets", "attachments_json"]);
  const items: unknown[] = [];
  if (typeof raw === "string") {
    const parsed = parseJsonValue(raw);
    if (Array.isArray(parsed)) items.push(...parsed);
    else if (raw.trim()) items.push(raw);
  } else if (Array.isArray(raw)) items.push(...raw);
  const attachments: ChatAttachment[] = [];
  for (const item of items) {
    if (typeof item === "string") {
      const local = lookupFile(bank, item);
      if (local) remember(bank, local);
      attachments.push({ name: item.split("/").at(-1) || item, href: local ?? item });
      continue;
    }
    if (!isRecord(item)) continue;
    const name = str(field(item, ["name", "filename", "title"])) ?? `attachment-${seq}`;
    const href = str(field(item, ["path", "localPath", "href", "url", "url_private", "permalink"])) ?? "";
    if (!href) continue;
    const remote = str(field(item, ["url", "url_private", "permalink"])) ?? "";
    const local = lookupFile(bank, href);
    if (local) remember(bank, local);
    attachments.push({ name, href: local ?? href, ...(remote && remote !== (local ?? href) ? { remote } : {}) });
  }
  return attachments;
}

function attachMarkdown(files: readonly PreparedFile[], drafts: PageDraft[], sourceId: WorkspaceImportSourceId, bank: AssetBank): void {
  for (const file of files) {
    if (!/\.(md|markdown)$/iu.test(file.name)) continue;
    const text = fileText(file) ?? "";
    const fallback = file.name.replace(/\.(md|markdown)$/iu, "");
    const headed = leadingTitle(text, fallback);
    const directory = file.path.includes("/") ? file.path.slice(0, file.path.lastIndexOf("/")) : "";
    const parent = matchedFolder(file.path, drafts) ?? ensurePathFolders(file.path, sourceId, drafts);
    drafts.push(makeDraft({
      sourceId,
      id: `md:${file.path}`,
      parent,
      title: headed.title,
      body: bindMarkdownFiles(headed.body, directory, bank),
      kind: "page",
      sort: `5:${headed.title.toLowerCase()}:${file.path}`,
      aliases: [file.path],
    }));
  }
}

function matchedFolder(path: string, drafts: readonly PageDraft[]): string | null {
  const segments = path.split("/").slice(0, -1);
  let found: string | null = null;
  for (const segment of segments) {
    const lower = segment.toLowerCase();
    const matches = drafts.filter((draft) => draft.kind === "folder" && draft.title.toLowerCase() === lower);
    const nested = matches.find((draft) => found && draft.parentSourceKey === found);
    const match = nested ?? matches[0];
    if (match) found = match.sourceKey;
  }
  return found;
}

function ensurePathFolders(path: string, sourceId: WorkspaceImportSourceId, drafts: PageDraft[]): string | null {
  const segments = path.split("/").slice(0, -1);
  let parent: string | null = null;
  let acc = "";
  for (const segment of segments) {
    acc = acc ? `${acc}/${segment}` : segment;
    const id = `dir:${acc}`;
    const key = `${sourceId}:${id}`;
    if (!drafts.some((draft) => draft.sourceKey === key)) {
      pushFolder(drafts, sourceId, id, segment, `0:${segment.toLowerCase()}`, parent);
    }
    parent = key;
  }
  return parent;
}

function leadingTitle(text: string, fallback: string): { title: string; body: string } {
  const trimmed = text.replace(/^\uFEFF/u, "").trimStart();
  const match = /^#\s+([^\n]+)\n?/u.exec(trimmed);
  if (!match) return { title: fallback, body: trimmed.trim() };
  return { title: match[1]!.trim() || fallback, body: trimmed.slice(match[0].length).trim() };
}

function bindMarkdownFiles(body: string, directory: string, bank: AssetBank): string {
  return body.replace(/(!?\[[^\]]*\]\()([^)\s]+)(\))/gu, (full, open: string, href: string, close: string) => {
    if (/^[a-z][a-z0-9+.-]*:/iu.test(href)) return full;
    const resolved = lookupFile(bank, normalizeRel(`${directory}/${href}`)) ?? lookupFile(bank, href);
    if (!resolved) return full;
    remember(bank, resolved);
    return `${open}${resolved}${close}`;
  });
}

function renderChat(input: readonly ChatLine[], headings: boolean): string {
  const lines = input.map((line) => ({ ...line, attachments: [...line.attachments] }));
  linkThreads(lines);
  breakCycles(lines);
  const ids = new Set(lines.map((line) => line.id));
  const children = new Map<string, ChatLine[]>();
  const roots: ChatLine[] = [];
  for (const line of lines) {
    if (line.parentId && line.parentId !== line.id && ids.has(line.parentId)) {
      const list = children.get(line.parentId) ?? [];
      list.push(line);
      children.set(line.parentId, list);
    } else roots.push(line);
  }
  for (const list of children.values()) list.sort(compareLines);
  roots.sort(compareLines);
  const blocks: string[] = [];
  let lastDay = "";
  for (const root of roots) {
    if (headings && root.at != null) {
      const day = new Date(root.at).toISOString().slice(0, 10);
      if (day !== lastDay) {
        blocks.push(`## ${day}`);
        lastDay = day;
      }
    }
    blocks.push(renderLine(root, 0, children));
  }
  return blocks.filter(Boolean).join("\n\n");
}

function linkThreads(lines: ChatLine[]): void {
  const byId = new Map<string, ChatLine>();
  for (const line of lines) if (!byId.has(line.id)) byId.set(line.id, line);
  const grouped = new Map<string, ChatLine[]>();
  for (const line of lines) {
    if (line.parentId && byId.has(line.parentId)) continue;
    if (!line.groupId || line.groupId === line.id) continue;
    const list = grouped.get(line.groupId) ?? [];
    list.push(line);
    grouped.set(line.groupId, list);
  }
  for (const [groupId, group] of grouped) {
    const existing = byId.get(groupId);
    const root = existing ?? group.slice().sort(compareLines)[0];
    if (!root) continue;
    if (!existing) root.parentId = null;
    for (const line of group) {
      if (line.id === root.id) continue;
      if (!line.parentId || !byId.has(line.parentId)) line.parentId = root.id;
    }
  }
}

function breakCycles(lines: ChatLine[]): void {
  const byId = new Map(lines.map((line) => [line.id, line]));
  for (const line of lines) {
    const seen = new Set<string>();
    let current: ChatLine | undefined = line;
    while (current?.parentId) {
      if (seen.has(current.id)) {
        line.parentId = null;
        break;
      }
      seen.add(current.id);
      current = byId.get(current.parentId);
    }
  }
}

function renderLine(line: ChatLine, depth: number, children: ReadonlyMap<string, readonly ChatLine[]>): string {
  const bits: string[] = [];
  const head = [line.author ? `**${line.author}**` : "", line.at == null ? "" : formatStamp(line.at)].filter(Boolean).join(" · ");
  if (head) bits.push(head);
  if (line.text) bits.push(line.text);
  for (const attachment of line.attachments) {
    const remote = attachment.remote && attachment.remote !== attachment.href ? ` ([original](${attachment.remote}))` : "";
    bits.push(`[${attachment.name}](${attachment.href})${remote}`);
  }
  const nested = (children.get(line.id) ?? []).map((child) => renderLine(child, depth + 1, children));
  return [quote(bits.join("\n\n"), depth), ...nested].filter(Boolean).join("\n\n");
}

function quote(text: string, depth: number): string {
  if (depth <= 0 || !text) return text;
  const prefix = "> ".repeat(depth);
  return text.split("\n").map((part) => `${prefix}${part}`.trimEnd()).join("\n");
}

function compareLines(a: ChatLine, b: ChatLine): number {
  const byTime = compareTime(a.at, b.at);
  if (byTime) return byTime;
  if (a.tie !== b.tie) return a.tie < b.tie ? -1 : 1;
  return a.seq - b.seq;
}

function compareTime(a: number | null, b: number | null): number {
  const aMissing = a == null;
  const bMissing = b == null;
  if (aMissing !== bMissing) return aMissing ? 1 : -1;
  if (a == null || b == null || a === b) return 0;
  return a - b;
}

function pushFolder(
  drafts: PageDraft[],
  sourceId: WorkspaceImportSourceId,
  id: string,
  title: string,
  sort: string,
  parent: string | null = null,
): PageDraft {
  const draft = makeDraft({ sourceId, id, parent, title, body: "", kind: "folder", sort });
  drafts.push(draft);
  return draft;
}

function makeDraft(input: {
  sourceId: WorkspaceImportSourceId;
  id: string;
  parent: string | null;
  title: string;
  body: string;
  kind: NotionMigrationSourceKind;
  sort: string;
  aliases?: readonly string[];
}): PageDraft {
  const title = input.title.trim() || "Untitled";
  const exportPath = `${input.sourceId}/${safeSegment(title)}--${safeSegment(input.id)}.md`;
  return {
    sourceKey: `${input.sourceId}:${input.id}`,
    parentSourceKey: input.parent,
    title,
    exportPath,
    body: input.body.trim(),
    kind: input.kind,
    sort: input.sort,
    aliases: [exportPath, ...(input.aliases ?? [])],
  };
}

function orderDrafts(drafts: readonly PageDraft[]): PageDraft[] {
  const unique: PageDraft[] = [];
  const seen = new Set<string>();
  for (const draft of drafts) {
    if (seen.has(draft.sourceKey)) continue;
    seen.add(draft.sourceKey);
    unique.push({ ...draft, aliases: [...draft.aliases] });
  }
  const byKey = new Map(unique.map((draft) => [draft.sourceKey, draft]));
  for (const draft of unique) {
    const seenParents = new Set<string>();
    let current: PageDraft | undefined = draft;
    while (current?.parentSourceKey) {
      if (seenParents.has(current.sourceKey) || !byKey.has(current.parentSourceKey)) {
        draft.parentSourceKey = null;
        break;
      }
      seenParents.add(current.sourceKey);
      current = byKey.get(current.parentSourceKey);
    }
  }
  const children = new Map<string | null, PageDraft[]>();
  for (const draft of unique) {
    const parent = draft.parentSourceKey && byKey.has(draft.parentSourceKey) ? draft.parentSourceKey : null;
    draft.parentSourceKey = parent;
    const list = children.get(parent) ?? [];
    list.push(draft);
    children.set(parent, list);
  }
  const ordered: PageDraft[] = [];
  const visit = (key: string | null): void => {
    const list = children.get(key) ?? [];
    list.sort((a, b) => (a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : a.sourceKey < b.sourceKey ? -1 : 1));
    for (const draft of list) {
      ordered.push(draft);
      visit(draft.sourceKey);
    }
  };
  visit(null);
  return ordered;
}

function prepareFiles(files: readonly WorkspaceImportRawFile[]): PreparedFile[] {
  const cleaned: PreparedFile[] = [];
  for (const file of files) {
    const path = normalizeRel(file.path);
    if (!path) continue;
    if (path.split("/").some((segment) => segment === "__MACOSX" || segment === ".DS_Store")) continue;
    cleaned.push({ path, name: path.split("/").at(-1) ?? path, ...(file.text !== undefined ? { text: file.text } : {}), ...(file.bytes ? { bytes: file.bytes } : {}) });
  }
  if (cleaned.length === 0 || cleaned.some((file) => !file.path.includes("/"))) return cleaned;
  const tops = new Set(cleaned.map((file) => file.path.split("/")[0]!));
  if (tops.size !== 1) return cleaned;
  const root = [...tops][0]!;
  return cleaned.map((file) => {
    const path = file.path.slice(root.length + 1);
    return { ...file, path, name: path.split("/").at(-1) ?? path };
  });
}

function makeBank(files: readonly PreparedFile[]): AssetBank {
  return { files: new Map(files.map((file) => [file.path, file])), assets: new Map() };
}

function lookupFile(bank: AssetBank, href: string): string | null {
  const normalized = normalizeRel(href.split("?")[0] ?? href);
  if (!normalized) return null;
  if (bank.files.has(normalized)) return normalized;
  const lower = normalized.toLowerCase();
  for (const path of bank.files.keys()) {
    if (path.toLowerCase() === lower || path.toLowerCase().endsWith(`/${lower}`)) return path;
  }
  return null;
}

function remember(bank: AssetBank, path: string): void {
  if (bank.assets.has(path)) return;
  bank.assets.set(path, bank.files.get(path)?.bytes);
}

function readJsonFile(file: PreparedFile, warnings: string[]): unknown | undefined {
  if (/\.(md|markdown)$/iu.test(file.name) || !/\.jsonl?$/iu.test(file.name)) return undefined;
  const text = fileText(file);
  if (!text) return undefined;
  const value = file.name.endsWith(".jsonl") ? parseJsonLines(text) : parseJsonValue(text);
  if (value === undefined) warn(warnings, `Skipped unreadable JSON: ${file.path}`);
  return value;
}

function jsonFile(file: PreparedFile, warnings: string[]): unknown {
  if (!file.name.endsWith(".json")) return undefined;
  const text = fileText(file);
  if (!text || !text.trim()) return undefined;
  const value = parseJsonValue(text);
  if (value === undefined) warn(warnings, `Skipped unreadable JSON: ${file.path}`);
  return value;
}

function fileText(file: PreparedFile): string | undefined {
  if (typeof file.text === "string") return file.text;
  if (!file.bytes) return undefined;
  if (!/\.(json|jsonl|csv|md|markdown|txt|html|htm)$/iu.test(file.name)) return undefined;
  return new TextDecoder("utf-8", { fatal: false }).decode(file.bytes);
}

function parseJsonValue(text: string): unknown {
  try {
    return JSON.parse(text.replace(/^\uFEFF/u, ""));
  } catch {
    return undefined;
  }
}

function parseJsonLines(text: string): unknown[] | undefined {
  const lines = text.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0) return undefined;
  const values: unknown[] = [];
  for (const line of lines) {
    const value = parseJsonValue(line);
    if (value === undefined) return undefined;
    values.push(value);
  }
  return values;
}

function isSqliteFile(file: PreparedFile): boolean {
  const bytes = file.bytes;
  if (bytes && bytes.length >= 16 && ascii(bytes, 0, 15) === "SQLite format 3") return true;
  return /\.(sqlite3?|db)$/iu.test(file.name) && Boolean(bytes);
}

interface SqliteTable {
  readonly name: string;
  readonly rows: Record<string, unknown>[];
}

function readSqliteTables(bytes: Uint8Array, warnings: string[], path: string): SqliteTable[] {
  if (bytes.length < 100 || ascii(bytes, 0, 15) !== "SQLite format 3") {
    warn(warnings, `Skipped unreadable SQLite database: ${path}`);
    return [];
  }
  if (bytes[18] === 2) warn(warnings, `SQLite database ${path} is in WAL mode; rows still only in the WAL file are not included.`);
  let pageSize = be(bytes, 16, 2);
  if (pageSize === 1) pageSize = 65536;
  const reserved = bytes[20] ?? 0;
  const encoding = be(bytes, 56, 4);
  if (encoding !== 1) {
    warn(warnings, `Skipped non-UTF-8 SQLite database: ${path}`);
    return [];
  }
  const usable = pageSize - reserved;
  const schema = readSqliteTable(bytes, pageSize, usable, 1, [
    { name: "type", rowid: false },
    { name: "name", rowid: false },
    { name: "tbl_name", rowid: false },
    { name: "rootpage", rowid: false },
    { name: "sql", rowid: false },
  ]);
  const tables: SqliteTable[] = [];
  for (const row of schema) {
    if (row.type !== "table") continue;
    const name = typeof row.name === "string" ? row.name : "";
    const sql = typeof row.sql === "string" ? row.sql : "";
    const root = typeof row.rootpage === "number" ? row.rootpage : Number(row.rootpage);
    if (!name || !Number.isFinite(root) || root < 1 || name.startsWith("sqlite_")) continue;
    const columns = sqliteColumns(sql);
    tables.push({ name, rows: readSqliteTable(bytes, pageSize, usable, root, columns) });
  }
  return tables;
}

interface SqliteColumn {
  readonly name: string;
  readonly rowid: boolean;
}

function sqliteColumns(sql: string): SqliteColumn[] {
  const open = sql.indexOf("(");
  const close = sql.lastIndexOf(")");
  if (open < 0 || close < open) return [];
  const columns: SqliteColumn[] = [];
  for (const part of splitSqlColumns(sql.slice(open + 1, close))) {
    const trimmed = part.trim();
    if (!trimmed || /^(primary|unique|constraint|foreign|check)\b/iu.test(trimmed)) continue;
    const name = trimmed.split(/\s+/u)[0]?.replace(/^[`"[]|[`"\]]$/gu, "");
    if (!name) continue;
    columns.push({ name, rowid: /\binteger\s+primary\s+key\b/iu.test(trimmed) });
  }
  return columns;
}

function splitSqlColumns(body: string): string[] {
  const parts: string[] = [];
  let current = "";
  let depth = 0;
  for (const char of body) {
    if (char === "(") depth += 1;
    if (char === ")" && depth > 0) depth -= 1;
    if (char === "," && depth === 0) {
      parts.push(current);
      current = "";
    } else current += char;
  }
  if (current.trim()) parts.push(current);
  return parts;
}

function readSqliteTable(
  bytes: Uint8Array,
  pageSize: number,
  usable: number,
  rootPage: number,
  columns: readonly SqliteColumn[],
): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = [];
  const pageCount = Math.floor(bytes.length / pageSize);
  const visit = (pageNo: number, depth: number): void => {
    if (pageNo < 1 || pageNo > pageCount || depth > 64) return;
    const start = (pageNo - 1) * pageSize;
    const headerAt = pageNo === 1 ? start + 100 : start;
    const kind = bytes[headerAt];
    if (kind !== 0x05 && kind !== 0x0d) return;
    const cellCount = be(bytes, headerAt + 3, 2);
    const interior = kind === 0x05;
    const headerSize = interior ? 12 : 8;
    if (interior) {
      for (let index = 0; index < cellCount; index += 1) {
        const pointer = be(bytes, headerAt + headerSize + index * 2, 2);
        visit(be(bytes, start + pointer, 4), depth + 1);
      }
      visit(be(bytes, headerAt + 8, 4), depth + 1);
      return;
    }
    for (let index = 0; index < cellCount; index += 1) {
      const pointer = be(bytes, headerAt + headerSize + index * 2, 2);
      const payload = readLeafPayload(bytes, start + pointer, pageSize, usable);
      if (!payload) continue;
      const values = decodeSqliteRecord(payload.bytes, payload.rowid, columns);
      const row: Record<string, unknown> = {};
      for (let columnIndex = 0; columnIndex < columns.length; columnIndex += 1) {
        const column = columns[columnIndex];
        if (column) row[column.name] = values[columnIndex] ?? null;
      }
      if (columns.length === 0) {
        for (let columnIndex = 0; columnIndex < values.length; columnIndex += 1) {
          row[`c${columnIndex}`] = values[columnIndex];
        }
      }
      rows.push(row);
    }
  };
  visit(rootPage, 0);
  return rows;
}

function readLeafPayload(
  bytes: Uint8Array,
  cell: number,
  pageSize: number,
  usable: number,
): { rowid: number; bytes: Uint8Array } | null {
  const size = readVarint(bytes, cell);
  const rowid = readVarint(bytes, cell + size.length);
  const payloadSize = size.value;
  if (payloadSize < 0) return null;
  const offset = cell + size.length + rowid.length;
  const local = localPayload(payloadSize, usable);
  const localBytes = bytes.subarray(offset, Math.min(bytes.length, offset + local));
  if (local >= payloadSize) return { rowid: rowid.value, bytes: localBytes };
  const chunks: Uint8Array[] = [localBytes];
  let page = be(bytes, offset + local, 4);
  let remaining = payloadSize - localBytes.length;
  const perPage = usable - 4;
  for (let guard = 0; page > 0 && remaining > 0 && guard < 10000; guard += 1) {
    const start = (page - 1) * pageSize;
    if (start < 0 || start + 4 > bytes.length) break;
    const next = be(bytes, start, 4);
    const take = Math.min(remaining, perPage, Math.max(0, bytes.length - (start + 4)));
    chunks.push(bytes.subarray(start + 4, start + 4 + take));
    remaining -= take;
    page = next;
  }
  const out = new Uint8Array(payloadSize);
  let written = 0;
  for (const chunk of chunks) {
    const slice = chunk.subarray(0, Math.max(0, out.length - written));
    out.set(slice, written);
    written += slice.length;
  }
  return { rowid: rowid.value, bytes: out };
}

function localPayload(payload: number, usable: number): number {
  const maxLocal = usable - 35;
  if (payload <= maxLocal) return payload;
  const minLocal = Math.floor(((usable - 12) * 32) / 255) - 23;
  const remainder = (payload - minLocal) % (usable - 4);
  const split = minLocal + remainder;
  return split <= maxLocal ? split : minLocal;
}

function decodeSqliteRecord(payload: Uint8Array, rowid: number, columns: readonly SqliteColumn[]): unknown[] {
  const header = readVarint(payload, 0);
  let offset = header.length;
  const types: number[] = [];
  while (offset < header.value && offset < payload.length) {
    const serial = readVarint(payload, offset);
    types.push(serial.value);
    offset += serial.length;
  }
  const values: unknown[] = [];
  for (const serial of types) {
    const size = serialSize(serial);
    values.push(readSerial(payload, offset, serial));
    offset += size;
  }
  if (!columns.some((column) => column.rowid)) return values;
  const aligned: unknown[] = [];
  let valueIndex = 0;
  for (const column of columns) {
    if (column.rowid) aligned.push(rowid);
    else aligned.push(values[valueIndex++] ?? null);
  }
  return aligned;
}

function readSerial(bytes: Uint8Array, offset: number, serial: number): unknown {
  const size = serialSize(serial);
  if (offset + size > bytes.length) return null;
  if (serial === 0) return null;
  if (serial >= 1 && serial <= 6) return readSigned(bytes, offset, size);
  if (serial === 7) return new DataView(bytes.buffer, bytes.byteOffset + offset, 8).getFloat64(0, false);
  if (serial === 8) return 0;
  if (serial === 9) return 1;
  if (serial >= 12 && serial % 2 === 1) return new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(offset, offset + size));
  return null;
}

function serialSize(serial: number): number {
  if (serial >= 12) return Math.floor((serial - 12) / 2);
  return [0, 1, 2, 3, 4, 6, 8, 8, 0, 0][serial] ?? 0;
}

function readSigned(bytes: Uint8Array, offset: number, size: number): number {
  let value = 0n;
  for (let index = 0; index < size; index += 1) value = (value << 8n) + BigInt(bytes[offset + index] ?? 0);
  const sign = 1n << BigInt(size * 8 - 1);
  if (value & sign) value -= 1n << BigInt(size * 8);
  return Number(value);
}

function readVarint(bytes: Uint8Array, offset: number): { value: number; length: number } {
  let value = 0;
  for (let index = 0; index < 8; index += 1) {
    const byte = bytes[offset + index] ?? 0;
    value = value * 128 + (byte & 0x7f);
    if ((byte & 0x80) === 0) return { value, length: index + 1 };
  }
  return { value: value * 256 + (bytes[offset + 8] ?? 0), length: 9 };
}

function be(bytes: Uint8Array, offset: number, size: number): number {
  let value = 0;
  for (let index = 0; index < size; index += 1) value = value * 256 + (bytes[offset + index] ?? 0);
  return value;
}

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  return new TextDecoder("utf-8").decode(bytes.subarray(offset, offset + length));
}

function timeFromUnknown(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return normalizeEpoch(value);
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^-?\d+(?:\.\d+)?$/u.test(trimmed)) return normalizeEpoch(Number(trimmed));
  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? null : parsed;
}

function normalizeEpoch(value: number): number {
  const abs = Math.abs(value);
  if (abs >= 1e14) return value / 1000;
  if (abs >= 1e11) return value;
  return value * 1000;
}

function formatStamp(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

function padTime(at: number | null): string {
  if (at == null || !Number.isFinite(at)) return "9999999999999";
  return String(Math.trunc(at)).padStart(13, "0");
}

function markdownTable(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  const escape = (value: string) => value.replace(/\|/gu, "\\|").replace(/\r?\n/gu, " ").trim();
  const head = `| ${headers.map(escape).join(" | ")} |`;
  const rule = `| ${headers.map(() => "---").join(" | ")} |`;
  const body = rows.map((row) => `| ${headers.map((_, index) => escape(row[index] ?? "")).join(" | ")} |`);
  return [head, rule, ...body].join("\n");
}

function joinBody(head: string, tail: string): string {
  return [head.trim(), tail.trim()].filter(Boolean).join("\n\n");
}

function personName(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (!isRecord(value)) return "";
  return str(field(value, ["name", "displayName", "display_name", "real_name", "username", "id"])) ?? "";
}

function nameOf(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  return str(field(value, ["title", "name", "displayName", "display_name"]));
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => str(item) ?? "").filter(Boolean);
}

function headerKey(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/gu, "_");
}

function rowRecord(headers: readonly string[], row: readonly string[]): Record<string, unknown> {
  const record: Record<string, unknown> = {};
  for (let index = 0; index < headers.length; index += 1) {
    const header = headers[index];
    if (header) record[header] = row[index] ?? "";
  }
  return record;
}

function splitPipe(value: string): [string, string | undefined] {
  const index = value.indexOf("|");
  if (index < 0) return [value, undefined];
  return [value.slice(0, index), value.slice(index + 1)];
}

function normalizeRel(path: string): string {
  const parts: string[] = [];
  for (const segment of path.replaceAll("\\", "/").split("/")) {
    if (!segment || segment === ".") continue;
    if (segment === "..") parts.pop();
    else parts.push(segment);
  }
  return parts.join("/");
}

function safeSegment(value: string): string {
  const cleaned = value.replaceAll("\0", " ").replace(/[\\/]/gu, " ").replace(/\s+/gu, " ").trim();
  return cleaned.slice(0, 120) || "untitled";
}

function warn(warnings: string[], message: string): void {
  if (!warnings.includes(message)) warnings.push(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function eachRecord(value: unknown, visit: (row: Record<string, unknown>) => void): void {
  if (!Array.isArray(value)) return;
  for (const row of value) if (isRecord(row)) visit(row);
}

function recordField(record: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> | undefined {
  const value = field(record, keys);
  return isRecord(value) ? value : undefined;
}

function arrayField(record: Record<string, unknown>, keys: readonly string[]): Record<string, unknown>[] | undefined {
  const value = field(record, keys);
  if (!Array.isArray(value)) return undefined;
  return value.filter(isRecord);
}

function field(record: Record<string, unknown>, keys: readonly string[]): unknown {
  const lowered = new Map(Object.keys(record).map((key) => [key.toLowerCase(), key]));
  for (const key of keys) {
    const found = key in record ? key : lowered.get(key.toLowerCase());
    if (!found) continue;
    const value = record[found];
    if (value != null && value !== "") return value;
  }
  return undefined;
}

function str(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}
