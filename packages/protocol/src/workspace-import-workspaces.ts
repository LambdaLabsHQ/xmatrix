import { csvToMarkdownTable, parseCsvRows } from "./notion-migration.js";
import {
  asObj,
  basenamePosix,
  claimSourceKey,
  dirnamePosix,
  extractTextContent,
  firstStr,
  formatAttachmentMarkdown,
  formatMetaBullets,
  formatUtcTimestamp,
  ImportTreeBuilder,
  normalizeChatMessages,
  normalizePosixPath,
  parseJsonOrJsonl,
  parseTimestampMs,
  renderThreadedTimelineMarkdown,
  safeJsonParse,
  type AssetLookup,
  type NormalizedChatMessage,
} from "./workspace-import-core.js";
import type { ParsedWorkspaceImport, WorkspaceImportRawFile } from "./workspace-import-types.js";

const JSON_EXT_RE = /\.(?:json|jsonl|ndjson)$/iu;
const CSV_EXT_RE = /\.csv$/iu;

const sortedTextFiles = (files: readonly WorkspaceImportRawFile[], extRe: RegExp) =>
  files.filter((f) => extRe.test(f.path) && typeof f.text === "string").sort((a, b) => a.path.localeCompare(b.path));

const parsedJsonFiles = (files: readonly WorkspaceImportRawFile[]) =>
  sortedTextFiles(files, JSON_EXT_RE).map((file) => {
    const clean = normalizePosixPath(file.path);
    return { clean, dir: dirnamePosix(clean), parsedItems: parseJsonOrJsonl(file.text ?? "") };
  });

const dirPrefix = (dir: string) => (dir ? `${dir}/` : "");

// ============================================================================
// 1. Slack Workspace Export Parser
// ============================================================================

function formatSlackMrkdwn(
  text: string,
  userNameById: ReadonlyMap<string, string>,
  channelLinkById: ReadonlyMap<string, { name: string; relPath: string }>,
): string {
  return text
    .replace(/<!(here|channel|everyone)(?:\|[^>]+)?>/gu, (_, tag: string) => `@${tag}`)
    .replace(/<@([A-Z0-9]+)(?:\|([^>]+))?>/gu, (_, id: string, label?: string) => `@${userNameById.get(id) || label || id}`)
    .replace(/<#([A-Z0-9]+)(?:\|([^>]+))?>/gu, (_, id: string, label?: string) => {
      const target = channelLinkById.get(id);
      return target ? `[#${label || target.name}](${target.relPath})` : `#${label || id}`;
    })
    .replace(/<(https?:\/\/[^|>]+)\|([^>]+)>/gu, (_, url: string, label: string) => `[${label}](${url})`)
    .replace(/<(https?:\/\/[^>]+)>/gu, (_, url: string) => url)
    .replace(/&(amp|lt|gt);/gu, (_, e: string) => (e === "amp" ? "&" : e === "lt" ? "<" : ">"));
}

export function parseSlackExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Slack Workspace",
): ParsedWorkspaceImport {
  const tree = new ImportTreeBuilder("slack", files);
  const normalized = files.map((f) => ({ ...f, path: normalizePosixPath(f.path) })).filter((f) => Boolean(f.path));
  const topDirs = new Set(normalized.map((f) => f.path.split("/")[0]!));
  const stripRoot = topDirs.size === 1 && normalized.every((f) => f.path.includes("/"));
  const rootName = stripRoot ? [...topDirs][0]! : "";
  const workspaceName = rootName && !/^slack/iu.test(rootName) ? rootName : defaultWorkspaceName;

  const userNameById = new Map<string, string>();
  const channelMetaByName = new Map<string, { id: string; name: string; topic: string; purpose: string }>();
  const dailyFilesByChannel = new Map<string, { dir: string; files: WorkspaceImportRawFile[] }>();

  for (const file of normalized) {
    if (!/\.json$/iu.test(file.path) || typeof file.text !== "string") continue;
    const rel = stripRoot ? file.path.slice(rootName.length + 1) : file.path;
    const lowerRel = rel.toLowerCase();
    const parsed = safeJsonParse(file.text);
    if (!Array.isArray(parsed)) continue;
    if (lowerRel === "users.json") {
      for (const entry of parsed) {
        const rec = asObj(entry);
        const id = firstStr(rec, ["id"]);
        if (!id || !rec) continue;
        userNameById.set(id, firstStr(asObj(rec.profile), ["display_name", "real_name"]) || firstStr(rec, ["real_name", "name"]) || id);
      }
    } else if (["channels.json", "groups.json", "dms.json", "mpims.json"].includes(lowerRel)) {
      for (const entry of parsed) {
        const rec = asObj(entry);
        const id = firstStr(rec, ["id"]);
        const name = firstStr(rec, ["name"]) || id;
        if (!name || !rec) continue;
        channelMetaByName.set(name.toLowerCase(), {
          id: id || name,
          name,
          topic: firstStr(asObj(rec.topic), ["value"]),
          purpose: firstStr(asObj(rec.purpose), ["value"]),
        });
      }
    } else {
      const slashIdx = rel.lastIndexOf("/");
      const channelDir = slashIdx > 0 ? rel.slice(0, slashIdx) : rel.replace(/\.json$/iu, "");
      const key = channelDir.toLowerCase();
      const bucket = dailyFilesByChannel.get(key) ?? { dir: channelDir, files: [] };
      bucket.files.push(file);
      dailyFilesByChannel.set(key, bucket);
    }
  }

  const channelLinkById = new Map<string, { name: string; relPath: string }>();
  for (const [, bucket] of dailyFilesByChannel) {
    const meta = channelMetaByName.get(basenamePosix(bucket.dir).toLowerCase());
    if (meta?.id) channelLinkById.set(meta.id, { name: meta.name, relPath: `${bucket.dir}.md` });
  }

  for (const [, bucket] of [...dailyFilesByChannel.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const channelName = basenamePosix(bucket.dir);
    const meta = channelMetaByName.get(channelName.toLowerCase());
    const pageExportPath = `${bucket.dir}.md`;
    const pageDir = dirnamePosix(pageExportPath);
    const byTs = new Map<string, NormalizedChatMessage>();
    let orderCounter = 0;

    for (const dayFile of [...bucket.files].sort((a, b) => a.path.localeCompare(b.path))) {
      const rows = safeJsonParse(dayFile.text ?? "");
      if (!Array.isArray(rows)) continue;
      for (const rawMsg of rows) {
        const msg = asObj(rawMsg);
        const ts = firstStr(msg, ["ts", "client_msg_id"]);
        if (!msg || !ts || byTs.has(ts)) continue;
        const userId = firstStr(msg, ["user", "bot_id"]);
        const author =
          (userId ? userNameById.get(userId) : undefined)
          || firstStr(asObj(msg.user_profile), ["display_name", "real_name", "name"])
          || firstStr(msg, ["username"])
          || userId || "Unknown";
        const rawText = firstStr(msg, ["text"]);
        const formattedText = rawText ? formatSlackMrkdwn(rawText, userNameById, channelLinkById) : "";
        const threadTs = firstStr(msg, ["thread_ts"]);
        const attachments = formatAttachmentMarkdown(msg.files, pageDir, tree.lookup);
        if (!formattedText && attachments.length === 0) continue;
        byTs.set(ts, {
          id: ts,
          author,
          text: formattedText,
          timestampMs: parseTimestampMs(ts),
          timestampLabel: formatUtcTimestamp(ts),
          parentId: threadTs && threadTs !== ts ? threadTs : null,
          attachments,
          orderIndex: orderCounter++,
        });
      }
    }

    const headerLines = [
      ...(meta?.purpose ? [`> ${meta.purpose}`] : []),
      ...(meta?.topic && meta.topic !== meta.purpose ? [`Topic: ${meta.topic}`] : []),
    ];
    tree.addPage({
      sourceKey: `slack:channel:${meta?.id || bucket.dir.toLowerCase()}`,
      parentSourceKey: null,
      exportPath: pageExportPath,
      title: `#${meta?.name || channelName}`,
      rawBody: [...headerLines, renderThreadedTimelineMarkdown([...byTs.values()])].filter(Boolean).join("\n\n"),
      sourceKind: "page",
      aliasPaths: [pageExportPath, `${channelName}.md`],
    });
  }

  return tree.finalize("slack", workspaceName);
}

// ============================================================================
// 2. Raft Workspace Export Parser
// ============================================================================

export function parseRaftExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Raft Workspace",
): ParsedWorkspaceImport {
  const tree = new ImportTreeBuilder("raft", files);
  let workspaceName = defaultWorkspaceName;
  const histories = new Map<string, {
    dir: string;
    containerId: string;
    containerTitle: string;
    rawMessages: Record<string, unknown>[];
    paginated: boolean;
  }>();

  for (const { clean, dir, parsedItems } of parsedJsonFiles(files)) {
    const fileTitle = basenamePosix(clean).replace(JSON_EXT_RE, "");
    for (const item of parsedItems) {
      let rec = asObj(item);
      if (!rec) continue;
      if (rec.ok === false) {
        const errMsg = firstStr(asObj(rec.error), ["message"]) || firstStr(rec, ["error"]);
        if (errMsg) tree.warnings.push(`Skipped failed Raft output in "${clean}": ${errMsg}`);
        continue;
      }
      const nextKind = firstStr(asObj(rec.next), ["kind"]);
      const dataRec = asObj(rec.data);
      if (dataRec && (Array.isArray(dataRec.messages) || dataRec.target !== undefined || Array.isArray(dataRec.channels)
        || Array.isArray(dataRec.notes) || Array.isArray(dataRec.memories) || Array.isArray(dataRec.memory))) {
        rec = dataRec;
      }
      const ws = firstStr(asObj(rec.workspace), ["name"]) || firstStr(rec, ["workspaceName", "spaceName"]);
      if (ws) workspaceName = ws;
      const targetRec = asObj(rec.target);
      const targetName = firstStr(targetRec, ["name", "title", "slug"]) || (typeof rec.target === "string" ? rec.target : "");
      const targetId = firstStr(targetRec, ["id", "slug"]) || targetName;

      let handled = false;
      const pushDocs = (kind: "note" | "memory", list: unknown) => {
        if (!Array.isArray(list)) return;
        handled = true;
        for (const docRaw of list) {
          const doc = asObj(docRaw);
          if (!doc) continue;
          const docId = firstStr(doc, ["id", "slug"]) || `${kind}-${tree.drafts.length + 1}`;
          tree.addPage({
            sourceKey: `raft:${kind}:${docId}`,
            parentSourceKey: tree.ensureFolder(dir),
            exportPath: `${dirPrefix(dir)}${docId}.md`,
            title: firstStr(doc, ["title", "name", "key"]) || (kind === "memory" ? "Memory" : "Untitled Note"),
            rawBody: extractTextContent(doc.content ?? doc.body ?? doc.markdown ?? doc.text ?? doc.summary),
            sourceKind: "page",
            aliasPaths: [],
          });
        }
      };

      if (Array.isArray(rec.channels)) {
        handled = true;
        for (const chRaw of rec.channels) {
          const ch = asObj(chRaw);
          if (!ch) continue;
          const chId = firstStr(ch, ["id", "slug", "name"]) || `channel-${tree.drafts.length + 1}`;
          const chName = firstStr(ch, ["name", "title"]) || chId;
          const exportPath = `${dirPrefix(dir)}${chName}.md`;
          tree.addPage({
            sourceKey: `raft:channel:${chId}`,
            parentSourceKey: tree.ensureFolder(dir),
            exportPath,
            title: chName,
            rawBody: renderThreadedTimelineMarkdown(normalizeChatMessages(Array.isArray(ch.messages) ? ch.messages : [], dir, tree.lookup)),
            sourceKind: "page",
            aliasPaths: [exportPath],
          });
        }
      }
      pushDocs("note", rec.notes);
      pushDocs("memory", rec.memories ?? rec.memory);

      const messages = Array.isArray(rec.messages) ? rec.messages : null;
      if (!messages && (handled || !(rec.sender || rec.text || rec.content || rec.body))) continue;
      const containerId = messages && targetId ? targetId : clean.toLowerCase();
      const key = JSON.stringify([dir, firstStr(asObj(rec.workspace), ["id"]) || ws, containerId]);
      let history = histories.get(key);
      if (!history) {
        history = { dir, containerId, containerTitle: targetName || fileTitle, rawMessages: [], paginated: false };
        histories.set(key, history);
      }
      if (messages) {
        history.paginated ||= rec.hasOlder === true || rec.hasNewer === true
          || rec.has_older === true || rec.has_newer === true
          || nextKind === "read_older" || nextKind === "read_newer";
        for (const m of messages) {
          const row = asObj(m);
          if (row) history.rawMessages.push(row);
        }
      } else {
        history.rawMessages.push(rec);
      }
    }
  }

  const targetKeys = new Set<string>();
  for (const { dir, containerId, containerTitle, rawMessages, paginated } of histories.values()) {
    if (paginated) {
      tree.warnings.push(`Raft returned a page of history for "${containerTitle}". Only messages in the selected files will be imported.`);
    }
    if (!rawMessages.length) continue;
    const parentSourceKey = tree.ensureFolder(dir);
    const byThread = new Map<string, { title: string; msgs: Record<string, unknown>[] }>();
    const channelRootMsgs: Record<string, unknown>[] = [];
    for (const msg of rawMessages) {
      const threadRec = asObj(msg.thread);
      const threadId = firstStr(threadRec, ["id"]) || firstStr(msg, ["threadId", "thread_id"]);
      const threadTitle = firstStr(threadRec, ["title", "name"]);
      if (threadId) {
        const bucket = byThread.get(threadId) ?? { title: threadTitle || `Thread ${threadId}`, msgs: [] };
        if (threadTitle && bucket.title.startsWith("Thread ")) bucket.title = threadTitle;
        bucket.msgs.push(msg);
        byThread.set(threadId, bucket);
      } else {
        channelRootMsgs.push(msg);
      }
    }
    const exportPath = `${dirPrefix(dir)}${containerTitle}.md`;
    const normalizedRoot = normalizeChatMessages(channelRootMsgs, dir, tree.lookup);
    if (byThread.size === 1 && normalizedRoot.length === 0) {
      const [onlyId, onlyThread] = [...byThread.entries()][0]!;
      tree.addPage({
        sourceKey: `raft:thread:${containerId}:${onlyId}`,
        parentSourceKey,
        exportPath,
        title: containerTitle !== "messages" ? containerTitle : onlyThread.title,
        rawBody: renderThreadedTimelineMarkdown(normalizeChatMessages(onlyThread.msgs, dir, tree.lookup)),
        sourceKind: "page",
        aliasPaths: [exportPath],
      });
    } else {
      const channelKey = claimSourceKey(targetKeys, `raft:target:${containerId}`);
      tree.addPage({
        sourceKey: channelKey,
        parentSourceKey,
        exportPath,
        title: containerTitle,
        rawBody: renderThreadedTimelineMarkdown(normalizedRoot),
        sourceKind: byThread.size > 0 && normalizedRoot.length === 0 ? "folder" : "page",
        aliasPaths: [exportPath],
      });
      for (const [threadId, bucket] of byThread) {
        const threadExportPath = `${dirPrefix(dir)}${containerTitle}/${threadId}.md`;
        tree.addPage({
          sourceKey: `raft:thread:${containerId}:${threadId}`,
          parentSourceKey: channelKey,
          exportPath: threadExportPath,
          title: bucket.title,
          rawBody: renderThreadedTimelineMarkdown(normalizeChatMessages(bucket.msgs, dirnamePosix(threadExportPath), tree.lookup)),
          sourceKind: "page",
          aliasPaths: [threadExportPath],
        });
      }
    }
  }

  tree.addMarkdownFiles(files);
  return tree.finalize("raft", workspaceName);
}

// ============================================================================
// 3. Multica Export Parser (Issue List CSV, CLI JSON, Markdown)
// ============================================================================

export function parseMulticaExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Multica Workspace",
): ParsedWorkspaceImport {
  const tree = new ImportTreeBuilder("multica", files);
  let workspaceName = defaultWorkspaceName;

  for (const file of sortedTextFiles(files, CSV_EXT_RE)) {
    const clean = normalizePosixPath(file.path);
    const dir = dirnamePosix(clean);
    const rows = parseCsvRows(file.text ?? "");
    if (!rows.length) continue;
    const headers = rows[0]!.map((h) => h.trim().toLowerCase());
    const col = (names: readonly string[]) => headers.findIndex((h) => names.includes(h));
    const cell = (row: readonly string[], idx: number) => (idx >= 0 ? (row[idx] ?? "").trim() : "");
    const [idCol, titleCol, descCol, statusCol, priorityCol, projectCol, assigneeCol, labelsCol, createdCol] = [
      col(["id", "identifier", "key", "issue_id", "number"]),
      col(["title", "name", "subject", "summary"]),
      col(["description", "body", "content", "details"]),
      col(["status", "state"]),
      col(["priority"]),
      col(["project", "project_name", "team", "workspace"]),
      col(["assignee", "assignee_name", "owner"]),
      col(["labels", "tags"]),
      col(["created_at", "created", "createdat"]),
    ];
    const tableKey = `multica:csv-index:${clean.toLowerCase()}`;
    tree.addPage({
      sourceKey: tableKey,
      parentSourceKey: tree.ensureFolder(dir),
      exportPath: clean.replace(/\.csv$/iu, ".md"),
      title: basenamePosix(clean).replace(/\.csv$/iu, ""),
      rawBody: csvToMarkdownTable(file.text ?? "").markdown,
      sourceKind: "page",
      aliasPaths: [clean],
    });
    if (titleCol < 0) continue;
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r]!;
      const rawTitle = cell(row, titleCol);
      const issueId = cell(row, idCol) || `row-${r}`;
      if (!rawTitle && !issueId) continue;
      const project = cell(row, projectCol);
      const created = cell(row, createdCol);
      const meta = formatMetaBullets([
        ["ID", cell(row, idCol)],
        ["Status", cell(row, statusCol)],
        ["Priority", cell(row, priorityCol)],
        ["Assignee", cell(row, assigneeCol)],
        ["Labels", cell(row, labelsCol)],
        ["Created", created ? formatUtcTimestamp(created) : ""],
      ]);
      tree.addPage({
        sourceKey: `multica:issue:${clean.toLowerCase()}:${issueId}:${r}`,
        parentSourceKey: project ? tree.ensureGroup(project, tableKey) : tableKey,
        exportPath: `${dirPrefix(dir)}${issueId}.md`,
        title: rawTitle || issueId,
        rawBody: [meta, cell(row, descCol)].filter(Boolean).join("\n\n"),
        sourceKind: "page",
        aliasPaths: [],
      });
    }
  }

  const projectsById = new Map<string, string>();
  const parsedJson = parsedJsonFiles(files);
  for (const { parsedItems } of parsedJson) {
    for (const item of parsedItems) {
      const rec = asObj(item);
      if (!rec || !Array.isArray(rec.projects)) continue;
      for (const projRaw of rec.projects) {
        const proj = asObj(projRaw);
        const pid = firstStr(proj, ["id", "project_id", "projectId", "slug"]);
        const pname = firstStr(proj, ["name", "title"]);
        if (pid && pname && !projectsById.has(pid)) projectsById.set(pid, pname);
      }
    }
  }

  for (const { clean, dir, parsedItems } of parsedJson) {
    const items: Record<string, unknown>[] = [];
    for (const item of parsedItems) {
      const rec = asObj(item);
      if (!rec) continue;
      const ws = firstStr(asObj(rec.workspace), ["name"]) || firstStr(rec, ["workspaceName"]);
      if (ws) workspaceName = ws;
      let handled = Array.isArray(rec.projects);
      for (const key of ["issues", "items"] as const) {
        if (Array.isArray(rec[key])) {
          handled = true;
          for (const row of rec[key] as unknown[]) {
            const r = asObj(row);
            if (r) items.push(r);
          }
        }
      }
      if (Array.isArray(rec.agents)) {
        handled = true;
        const lines = rec.agents.map(asObj).filter((a): a is Record<string, unknown> => Boolean(a))
          .map((a) => `- **${firstStr(a, ["name", "id"]) || "Agent"}** (${firstStr(a, ["role", "model", "status"]) || "agent"})`);
        if (lines.length) {
          tree.addPage({
            sourceKey: `multica:agents:${clean.toLowerCase()}`,
            parentSourceKey: tree.ensureFolder(dir),
            exportPath: clean.replace(/\.json$/iu, ".md"),
            title: "Agents",
            rawBody: lines.join("\n"),
            sourceKind: "page",
            aliasPaths: [],
          });
        }
      }
      if (!handled) items.push(rec);
    }

    for (let i = 0; i < items.length; i++) {
      const rec = items[i]!;
      const id = firstStr(rec, ["id", "identifier", "key"]) || `${clean}-${i + 1}`;
      const projectRec = asObj(rec.project);
      const projectId = firstStr(projectRec, ["id", "project_id", "projectId"]) || firstStr(rec, ["project_id", "projectId"]);
      const rawProject = typeof rec.project === "string" ? rec.project.trim() : "";
      const project = firstStr(projectRec, ["name", "title"])
        || firstStr(rec, ["projectName", "project_name"])
        || (projectId ? projectsById.get(projectId) ?? "" : "")
        || (rawProject ? projectsById.get(rawProject) ?? rawProject : "")
        || projectId;
      const meta = formatMetaBullets([
        ["Status", firstStr(rec, ["status", "state"])],
        ["Priority", firstStr(rec, ["priority"])],
        ["Assignee", firstStr(asObj(rec.assignee), ["name"]) || firstStr(rec, ["assignee"])],
      ]);
      const desc = extractTextContent(rec.description ?? rec.body ?? rec.content ?? rec.markdown);
      const attachments = formatAttachmentMarkdown(rec.attachments ?? rec.files, dir, tree.lookup);
      const commentsRaw = Array.isArray(rec.comments) ? rec.comments : Array.isArray(rec.messages) ? rec.messages : [];
      const commentsMd = commentsRaw.length
        ? `## Comments\n\n${renderThreadedTimelineMarkdown(normalizeChatMessages(commentsRaw, dir, tree.lookup))}`
        : "";
      tree.addPage({
        sourceKey: `multica:json:${id}:${i}`,
        parentSourceKey: tree.ensureGroup(project, tree.ensureFolder(dir)),
        exportPath: `${dirPrefix(dir)}${id}.md`,
        title: firstStr(rec, ["title", "name", "subject"]) || id,
        rawBody: [meta, desc, attachments.join("\n"), commentsMd].filter(Boolean).join("\n\n"),
        sourceKind: "page",
        aliasPaths: [],
      });
    }
  }

  tree.addMarkdownFiles(files);
  return tree.finalize("multica", workspaceName);
}

// ============================================================================
// Pure-TS Read-Only SQLite 3 B-Tree Reader (for T3 Code `userdata/*.sqlite`)
// ============================================================================

const SQLITE_INT_WIDTHS = [0, 1, 2, 3, 4, 6, 8];

function readSqliteVarint(bytes: Uint8Array, offset: number): { value: number; length: number } {
  let value = 0n;
  for (let i = 0; i < 8; i++) {
    const b = bytes[offset + i] ?? 0;
    value = (value << 7n) | BigInt(b & 0x7f);
    if ((b & 0x80) === 0) return { value: Number(value), length: i + 1 };
  }
  return { value: Number((value << 8n) | BigInt(bytes[offset + 8] ?? 0)), length: 9 };
}

function readSignedIntBE(bytes: Uint8Array, offset: number, width: number): number {
  let acc = 0n;
  for (let i = 0; i < width; i++) acc = (acc << 8n) | BigInt(bytes[offset + i] ?? 0);
  const signBit = 1n << BigInt(width * 8 - 1);
  return Number((acc & signBit) !== 0n ? acc - (1n << BigInt(width * 8)) : acc);
}

function readCellPayload(bytes: Uint8Array, pageSize: number, usableSize: number, start: number, size: number): Uint8Array {
  const maxLocal = usableSize - 35;
  if (size <= maxLocal) return bytes.subarray(start, start + size);
  const minLocal = Math.floor(((usableSize - 12) * 32) / 255) - 23;
  const k = minLocal + ((size - minLocal) % (usableSize - 4));
  const localSize = k <= maxLocal ? k : minLocal;
  const out = new Uint8Array(size);
  out.set(bytes.subarray(start, start + localSize), 0);
  let written = localSize;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let overflowPage = view.getUint32(start + localSize, false);
  const visited = new Set<number>();
  while (overflowPage > 0 && written < size && !visited.has(overflowPage)) {
    visited.add(overflowPage);
    const pageStart = (overflowPage - 1) * pageSize;
    if (pageStart + 4 > bytes.byteLength) break;
    const chunkLen = Math.min(size - written, usableSize - 4);
    out.set(bytes.subarray(pageStart + 4, pageStart + 4 + chunkLen), written);
    written += chunkLen;
    overflowPage = view.getUint32(pageStart, false);
  }
  return out;
}

function decodeSqliteRecord(payload: Uint8Array, encoding: number): unknown[] {
  const headerLen = readSqliteVarint(payload, 0);
  const serialTypes: number[] = [];
  for (let pos = headerLen.length; pos < headerLen.value && pos < payload.byteLength;) {
    const st = readSqliteVarint(payload, pos);
    serialTypes.push(st.value);
    pos += st.length;
  }
  let bodyPos = headerLen.value;
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  const enc = encoding === 2 ? "utf-16le" : encoding === 3 ? "utf-16be" : "utf-8";
  const decoder = new TextDecoder(enc, { fatal: false });
  return serialTypes.map((st) => {
    if (st === 0) return null;
    if (st >= 1 && st <= 6) {
      const w = SQLITE_INT_WIDTHS[st]!;
      const v = readSignedIntBE(payload, bodyPos, w);
      bodyPos += w;
      return v;
    }
    if (st === 7) {
      const v = view.getFloat64(bodyPos, false);
      bodyPos += 8;
      return v;
    }
    if (st === 8) return 0;
    if (st === 9) return 1;
    if (st >= 12) {
      const len = (st - (st % 2 === 0 ? 12 : 13)) / 2;
      const slice = payload.subarray(bodyPos, bodyPos + len);
      bodyPos += len;
      return st % 2 === 0 ? slice.slice() : decoder.decode(slice);
    }
    return null;
  });
}

function parseCreateTableColumns(sql: string): string[] {
  const openIdx = sql.indexOf("("), closeIdx = sql.lastIndexOf(")");
  if (openIdx < 0 || closeIdx <= openIdx) return [];
  const inner = sql.slice(openIdx + 1, closeIdx);
  const defs: string[] = [];
  let depth = 0, quote = "", start = 0;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i]!;
    if (quote) {
      if (ch === quote) quote = "";
    } else if (ch === "'" || ch === '"' || ch === "`") quote = ch;
    else if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (ch === "," && depth === 0) {
      defs.push(inner.slice(start, i));
      start = i + 1;
    }
  }
  defs.push(inner.slice(start));
  const cols: string[] = [];
  for (const rawDef of defs) {
    const trimmed = rawDef.replace(/--[^\n]*/gu, "").trim();
    if (!trimmed || /^(?:PRIMARY|FOREIGN|UNIQUE|CHECK|CONSTRAINT)\b/iu.test(trimmed)) continue;
    const match = /^(?:"([^"]+)"|`([^`]+)`|\[([^\]]+)\]|([A-Za-z_][A-Za-z0-9_]*))/u.exec(trimmed);
    const col = match?.[1] ?? match?.[2] ?? match?.[3] ?? match?.[4];
    if (col) cols.push(col.toLowerCase());
  }
  return cols;
}

function readSqliteDatabaseTables(bytes: Uint8Array): Map<string, Record<string, unknown>[]> | null {
  if (bytes.byteLength < 100 || new TextDecoder("ascii").decode(bytes.subarray(0, 16)) !== "SQLite format 3\0") return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const rawPageSize = view.getUint16(16, false);
  const pageSize = rawPageSize === 1 ? 65536 : rawPageSize;
  const usableSize = pageSize - (bytes[20] ?? 0);
  const encoding = view.getUint32(56, false) || 1;
  if (pageSize < 512 || usableSize < 480) return null;

  const walk = (pageNum: number, visited = new Set<number>()): Array<{ rowid: number; values: unknown[] }> => {
    if (pageNum < 1 || visited.has(pageNum)) return [];
    visited.add(pageNum);
    const pageStart = (pageNum - 1) * pageSize;
    if (pageStart + 12 > bytes.byteLength) return [];
    const headerOffset = pageNum === 1 ? pageStart + 100 : pageStart;
    const pageType = bytes[headerOffset]!;
    const cellCount = view.getUint16(headerOffset + 3, false);
    const rows: Array<{ rowid: number; values: unknown[] }> = [];
    if (pageType === 0x05) {
      for (let i = 0; i < cellCount; i++) {
        const cellOffset = pageStart + view.getUint16(headerOffset + 12 + i * 2, false);
        rows.push(...walk(view.getUint32(cellOffset, false), visited));
      }
      rows.push(...walk(view.getUint32(headerOffset + 8, false), visited));
    } else if (pageType === 0x0d) {
      for (let i = 0; i < cellCount; i++) {
        const cellOffset = pageStart + view.getUint16(headerOffset + 8 + i * 2, false);
        const payloadLen = readSqliteVarint(bytes, cellOffset);
        const rowid = readSqliteVarint(bytes, cellOffset + payloadLen.length);
        const payload = readCellPayload(bytes, pageSize, usableSize, cellOffset + payloadLen.length + rowid.length, payloadLen.value);
        rows.push({ rowid: rowid.value, values: decodeSqliteRecord(payload, encoding) });
      }
    }
    return rows;
  };

  const tables = new Map<string, Record<string, unknown>[]>();
  for (const row of walk(1)) {
    const [type, name, , rootPage, sql] = row.values;
    if (type !== "table" || typeof name !== "string" || typeof rootPage !== "number" || typeof sql !== "string") continue;
    const cols = parseCreateTableColumns(sql);
    tables.set(name.toLowerCase(), walk(rootPage).map((r) => {
      const rec: Record<string, unknown> = { _rowid: r.rowid };
      cols.forEach((c, i) => { rec[c] = r.values[i] ?? null; });
      return rec;
    }));
  }
  return tables;
}

// ============================================================================
// 4. T3 Export Parser (SQLite V2 + V1, JSON/JSONL/CSV, T3 Chat)
// ============================================================================

interface T3ThreadBucket {
  readonly id: string;
  title: string;
  projectId: string | null;
  projectName: string | null;
  readonly messages: NormalizedChatMessage[];
  readonly seenMessageIds: Set<string>;
}

function getOrCreateT3Thread(
  threadsById: Map<string, T3ThreadBucket>,
  id: string,
  title: string,
  projectId: string | null,
  projectName: string | null,
): T3ThreadBucket {
  let bucket = threadsById.get(id);
  if (!bucket) {
    bucket = { id, title, projectId, projectName, messages: [], seenMessageIds: new Set() };
    threadsById.set(id, bucket);
  }
  return bucket;
}

function pushT3Message(
  bucket: T3ThreadBucket,
  msgId: string,
  roleRaw: string,
  text: string,
  tsRaw: unknown,
  parentId: string | null,
  attachments: readonly string[],
  orderIndex: number,
): void {
  if ((!text && attachments.length === 0) || bucket.seenMessageIds.has(msgId)) return;
  bucket.seenMessageIds.add(msgId);
  bucket.messages.push({
    id: msgId,
    author: roleRaw.charAt(0).toUpperCase() + roleRaw.slice(1),
    text,
    timestampMs: parseTimestampMs(tsRaw),
    timestampLabel: formatUtcTimestamp(tsRaw),
    parentId,
    attachments,
    orderIndex,
  });
}

function extractT3TablesIntoStore(
  tables: ReadonlyMap<string, Record<string, unknown>[]>,
  projectsById: Map<string, string>,
  threadsById: Map<string, T3ThreadBucket>,
  lookup: AssetLookup,
): void {
  const getTable = (names: readonly string[]) => names.map((n) => tables.get(n)).find((t) => t?.length) ?? [];
  const v2Names = [...tables.keys()].filter((n) => n.startsWith("orchestration_v2_projection_"));
  const v2ProjectRows = v2Names.filter((n) => n.endsWith("_projects")).flatMap((n) => tables.get(n) ?? []);
  const v2ThreadRows = v2Names.filter((n) => n.endsWith("_threads") || n === "orchestration_v2_projection_threads").flatMap((n) => tables.get(n) ?? []);
  const v2MessageRows = v2Names.filter((n) => n.includes("message") || n.includes("turn_item")).flatMap((n) => tables.get(n) ?? []);
  const v1ProjectRows = getTable(["projection_projects", "projects"]);
  const v1ThreadRows = getTable(["projection_threads", "threads"]);
  const v1MessageRows = getTable(["projection_thread_messages", "thread_messages", "messages"]);

  const ingestProjects = (rows: readonly Record<string, unknown>[]) => {
    for (const row of rows) {
      const payload = asObj(typeof row.payload_json === "string" ? safeJsonParse(row.payload_json) : null);
      const id = firstStr(row, ["project_id", "id"]) || firstStr(payload, ["projectId", "project_id", "id"]);
      const name = firstStr(row, ["title", "name", "workspace_name"])
        || firstStr(payload, ["title", "name", "workspaceName"])
        || basenamePosix(firstStr(row, ["workspace_root", "cwd", "path"]) || firstStr(payload, ["workspaceRoot", "cwd", "path"]));
      if (id && name && !projectsById.has(id)) projectsById.set(id, name);
    }
  };

  const ingestThreads = (rows: readonly Record<string, unknown>[]): Set<string> => {
    const added = new Set<string>();
    for (const row of rows) {
      const payload = asObj(typeof row.payload_json === "string" ? safeJsonParse(row.payload_json) : null);
      const id = firstStr(row, ["thread_id", "id"]) || firstStr(payload, ["threadId", "thread_id", "id"]);
      if (!id || threadsById.has(id)) continue;
      const projectId = firstStr(row, ["project_id"]) || firstStr(payload, ["projectId", "project_id"]) || null;
      const projectName = (projectId ? projectsById.get(projectId) : null)
        || firstStr(row, ["project_title", "project_name"])
        || firstStr(payload, ["projectTitle", "projectName"]) || null;
      getOrCreateT3Thread(threadsById, id, firstStr(row, ["title", "name"]) || firstStr(payload, ["title", "name"]) || "Untitled Thread", projectId, projectName);
      added.add(id);
    }
    return added;
  };

  const ingestMessages = (rows: readonly Record<string, unknown>[], allowedThreadIds: Set<string> | null) => {
    let idx = 0;
    for (const row of rows) {
      const rawJson = typeof row.payload_json === "string" ? row.payload_json : typeof row.data_json === "string" ? row.data_json : null;
      const payload = asObj(rawJson ? safeJsonParse(rawJson) : null);
      const threadId = firstStr(row, ["thread_id"]) || firstStr(payload, ["threadId", "thread_id"]) || "default";
      if (allowedThreadIds && !allowedThreadIds.has(threadId)) continue;
      const bucket = getOrCreateT3Thread(threadsById, threadId, firstStr(payload, ["threadTitle"]) || `Thread ${threadId}`, null, null);
      const kind = (firstStr(row, ["kind", "type", "item_type"]) || firstStr(payload, ["kind", "type"])).toLowerCase();
      if (kind && !/(?:message|user|assistant|prompt|response)/u.test(kind) && !row.role && !payload?.role) continue;
      const roleRaw = firstStr(row, ["role", "sender", "author"]) || firstStr(payload, ["role", "sender", "author"])
        || (/(?:user|prompt)/u.test(kind) ? "user" : /(?:assistant|response)/u.test(kind) ? "assistant" : "message");
      const text = extractTextContent(row.text ?? row.content ?? row.body)
        || extractTextContent(payload?.text ?? payload?.content ?? payload?.message ?? payload?.body ?? payload?.parts);
      const attachments = formatAttachmentMarkdown(
        payload?.attachments ?? (typeof row.attachments_json === "string" ? safeJsonParse(row.attachments_json) : undefined),
        "",
        lookup,
      );
      const msgId = firstStr(row, ["message_id", "item_id", "id"]) || firstStr(payload, ["messageId", "itemId", "id"]) || `row-${String(row._rowid ?? idx)}`;
      const tsRaw = row.created_at ?? row.occurred_at ?? row.timestamp ?? payload?.createdAt ?? payload?.created_at ?? payload?.occurredAt ?? payload?.timestamp;
      const parentId = firstStr(row, ["parent_id", "reply_to"]) || firstStr(payload, ["parentId", "replyTo"]) || null;
      pushT3Message(bucket, msgId, roleRaw, text, tsRaw, parentId, attachments, Number(row.sequence ?? row.turn_index ?? row._rowid ?? idx++));
    }
  };

  const prevSize = threadsById.size;
  ingestProjects(v2ProjectRows);
  ingestProjects(v1ProjectRows);
  if (v2ThreadRows.length > 0 || v2MessageRows.length > 0) {
    const addedV2 = ingestThreads(v2ThreadRows);
    ingestMessages(v2MessageRows, prevSize > 0 ? addedV2 : null);
    const extraV1 = ingestThreads(v1ThreadRows);
    if (extraV1.size > 0) ingestMessages(v1MessageRows, extraV1);
    else if (v2MessageRows.length === 0 && v1MessageRows.length > 0 && addedV2.size > 0) ingestMessages(v1MessageRows, addedV2);
  } else {
    const addedV1 = ingestThreads(v1ThreadRows);
    if (prevSize === 0) ingestMessages(v1MessageRows, null);
    else if (addedV1.size > 0) ingestMessages(v1MessageRows, addedV1);
  }
}

export function parseT3Export(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "T3 Workspace",
): ParsedWorkspaceImport {
  const tree = new ImportTreeBuilder("t3", files);
  const projectsById = new Map<string, string>();
  const threadsById = new Map<string, T3ThreadBucket>();

  const sqliteFiles = files
    .filter((f) => f.bytes && /\.(?:sqlite|sqlite3|db)$/iu.test(f.path))
    .sort((a, b) => (/statev2\./iu.test(a.path) ? 0 : 1) - (/statev2\./iu.test(b.path) ? 0 : 1) || a.path.localeCompare(b.path));
  for (const dbFile of sqliteFiles) {
    const tables = readSqliteDatabaseTables(dbFile.bytes!);
    if (!tables) tree.warnings.push(`Skipped invalid SQLite file "${dbFile.path}"`);
    else extractT3TablesIntoStore(tables, projectsById, threadsById, tree.lookup);
  }

  const appendJsonMsg = (bucket: T3ThreadBucket, m: Record<string, unknown>, fallbackId: string) =>
    pushT3Message(
      bucket,
      firstStr(m, ["id", "message_id", "messageId"]) || fallbackId,
      firstStr(m, ["role", "author", "sender"]) || "message",
      extractTextContent(m.text ?? m.content ?? m.body ?? m.parts),
      m.created_at ?? m.createdAt ?? m.timestamp,
      firstStr(m, ["parent_id", "parentId", "reply_to", "replyTo"]) || null,
      formatAttachmentMarkdown(m.attachments ?? m.files, "", tree.lookup),
      bucket.messages.length,
    );

  for (const file of sortedTextFiles(files, JSON_EXT_RE)) {
    const flatMessages: Record<string, unknown>[] = [];
    for (const item of parseJsonOrJsonl(file.text ?? "")) {
      const rec = asObj(item);
      if (!rec) continue;
      let handled = false;
      if (Array.isArray(rec.projects)) {
        handled = true;
        for (const pRaw of rec.projects) {
          const p = asObj(pRaw);
          const pid = firstStr(p, ["id", "project_id", "projectId"]);
          const pname = firstStr(p, ["name", "title"]);
          if (pid && pname && !projectsById.has(pid)) projectsById.set(pid, pname);
        }
      }
      if (Array.isArray(rec.threads)) {
        handled = true;
        rec.threads.forEach((thrRaw, t) => {
          const thr = asObj(thrRaw);
          if (!thr) return;
          const id = firstStr(thr, ["id", "thread_id", "threadId"]) || `${file.path}#${t + 1}`;
          const projectId = firstStr(thr, ["project_id", "projectId"]) || null;
          const bucket = getOrCreateT3Thread(
            threadsById,
            id,
            firstStr(thr, ["title", "name"]) || `Thread ${t + 1}`,
            projectId,
            (projectId ? projectsById.get(projectId) : null) || firstStr(thr, ["project", "projectName"]) || null,
          );
          if (Array.isArray(thr.messages)) {
            thr.messages.forEach((mRaw, mIdx) => {
              const m = asObj(mRaw);
              if (m) appendJsonMsg(bucket, m, `${id}-m-${mIdx}`);
            });
          }
        });
      }
      if (Array.isArray(rec.messages)) {
        handled = true;
        for (const mRaw of rec.messages) {
          const m = asObj(mRaw);
          if (m) flatMessages.push(m);
        }
      } else if (!handled && (rec.role || rec.text || rec.content)) {
        flatMessages.push(rec);
      }
    }
    const defaultTid = basenamePosix(file.path).replace(JSON_EXT_RE, "");
    flatMessages.forEach((m, idx) => {
      const tid = firstStr(m, ["thread_id", "threadId", "conversation_id", "conversationId"]) || defaultTid;
      const bucket = getOrCreateT3Thread(
        threadsById,
        tid,
        firstStr(m, ["thread_title", "title"]) || tid,
        firstStr(m, ["project_id", "projectId"]) || null,
        firstStr(m, ["project", "project_name"]) || null,
      );
      appendJsonMsg(bucket, m, `${tid}-${idx}`);
    });
  }

  for (const file of sortedTextFiles(files, CSV_EXT_RE)) {
    const rows = parseCsvRows(file.text ?? "");
    if (rows.length < 2) continue;
    const headers = rows[0]!.map((h) => h.trim().toLowerCase());
    const col = (names: readonly string[]) => headers.findIndex((h) => names.includes(h));
    const [roleCol, textCol, createdCol, threadCol, titleCol, projectCol] = [
      col(["role", "sender", "author"]),
      col(["text", "content", "body", "message"]),
      col(["created_at", "createdat", "timestamp"]),
      col(["thread_id", "threadid"]),
      col(["title", "thread_title"]),
      col(["project", "project_name"]),
    ];
    if (textCol < 0) continue;
    const defaultTid = basenamePosix(file.path).replace(/\.csv$/iu, "");
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r]!;
      const text = (row[textCol] ?? "").trim();
      if (!text) continue;
      const tid = (threadCol >= 0 ? row[threadCol]?.trim() : "") || defaultTid;
      const bucket = getOrCreateT3Thread(
        threadsById,
        tid,
        (titleCol >= 0 ? row[titleCol]?.trim() : "") || tid,
        null,
        (projectCol >= 0 ? row[projectCol]?.trim() : "") || null,
      );
      pushT3Message(bucket, `${tid}-csv-${r}`, (roleCol >= 0 ? row[roleCol]?.trim() : "") || "message", text, createdCol >= 0 ? row[createdCol]?.trim() : "", null, [], r);
    }
  }

  for (const bucket of threadsById.values()) {
    const projectName = bucket.projectName || (bucket.projectId ? projectsById.get(bucket.projectId) ?? null : null);
    const exportPath = `${bucket.id}.md`;
    tree.addPage({
      sourceKey: `t3:thread:${bucket.id}`,
      parentSourceKey: tree.ensureGroup(projectName, null),
      exportPath,
      title: bucket.title,
      rawBody: renderThreadedTimelineMarkdown(bucket.messages),
      sourceKind: "page",
      aliasPaths: [exportPath, ...(projectName ? [`${projectName}/${bucket.id}.md`] : [])],
    });
  }

  tree.addMarkdownFiles(files);
  return tree.finalize("t3", defaultWorkspaceName);
}

// ============================================================================
// 5. Orca Export Parser
// ============================================================================

export function parseOrcaExport(
  files: readonly WorkspaceImportRawFile[],
  defaultWorkspaceName = "Orca Workspace",
): ParsedWorkspaceImport {
  const tree = new ImportTreeBuilder("orca", files);

  for (const { clean, dir, parsedItems } of parsedJsonFiles(files)) {
    const renderOrderedEntries = (entries: readonly unknown[], limited: boolean): string => {
      const blocks: string[] = [];
      for (const entryRaw of entries) {
        const entry = asObj(entryRaw);
        if (!entry) continue;
        const role = firstStr(entry, ["role", "author", "sender", "kind", "type"]) || "entry";
        const text = extractTextContent(entry.text ?? entry.content ?? entry.body ?? entry.output ?? entry.message);
        const attachments = formatAttachmentMarkdown(entry.attachments ?? entry.files, dir, tree.lookup);
        if (!text && !attachments.length) continue;
        const tsLabel = formatUtcTimestamp(entry.timestamp ?? entry.createdAt ?? entry.created_at);
        blocks.push([tsLabel ? `**${role}** (${tsLabel})` : `**${role}**`, text, ...attachments].filter(Boolean).join("\n"));
      }
      if (limited) blocks.push("> Note: Source Orca export was truncated (`limited: true`); only partial entries are included.");
      return blocks.join("\n\n");
    };

    const ingestAgentReadResult = (readRec: Record<string, unknown>, fallbackIdx: number, fallbackProject: string) => {
      const entries = Array.isArray(readRec.entries) ? readRec.entries : [];
      const sessionId = firstStr(readRec, ["orcaSessionId", "sessionId", "session_id", "conversationId", "id"]) || `${clean}-entries-${fallbackIdx}`;
      const title = firstStr(readRec, ["title", "name", "sessionName", "summary", "agentName", "agent"]) || basenamePosix(clean).replace(JSON_EXT_RE, "") || sessionId;
      const group = firstStr(asObj(readRec.project), ["name"])
        || firstStr(asObj(readRec.worktree), ["repoName", "repo", "project", "name", "branch"])
        || firstStr(readRec, ["project", "repoName", "repo", "repository", "worktree"])
        || fallbackProject;
      const limited = readRec.limited === true;
      if (limited) tree.warnings.push(`Orca session "${title}" (${sessionId}) was truncated in the source export (limited: true); only partial entries are included.`);
      tree.addPage({
        sourceKey: `orca:session:${sessionId}`,
        parentSourceKey: tree.ensureGroup(group, tree.ensureFolder(dir)),
        exportPath: `${dirPrefix(dir)}${sessionId}.md`,
        title,
        rawBody: renderOrderedEntries(entries, limited),
        sourceKind: "page",
        aliasPaths: [],
      });
    };

    const ingestConversations = (list: readonly unknown[], containerProject: string, keySuffix: string) => {
      list.forEach((raw, i) => {
        const conv = asObj(raw);
        if (!conv) return;
        if (Array.isArray(conv.entries)) {
          ingestAgentReadResult(conv, i, containerProject);
          return;
        }
        const convId = firstStr(conv, ["orcaSessionId", "id", "sessionId", "session_id", "conversationId"]) || `${clean}-${keySuffix}-${i + 1}`;
        const group = firstStr(asObj(conv.project), ["name"])
          || firstStr(conv, ["project", "repoName", "repo", "worktree", "branch"])
          || containerProject;
        const msgs = Array.isArray(conv.messages) ? conv.messages : Array.isArray(conv.turns) ? conv.turns : [];
        tree.addPage({
          sourceKey: `orca:conv:${convId}`,
          parentSourceKey: tree.ensureGroup(group, tree.ensureFolder(dir)),
          exportPath: `${dirPrefix(dir)}${convId}.md`,
          title: firstStr(conv, ["title", "name", "summary"]) || `Conversation ${i + 1}`,
          rawBody: renderThreadedTimelineMarkdown(normalizeChatMessages(msgs, dir, tree.lookup)),
          sourceKind: "page",
          aliasPaths: [],
        });
      });
    };

    const ingestWorktree = (wt: Record<string, unknown>, wtIdx: number, fallbackProject: string) => {
      const wtId = firstStr(wt, ["worktreeId", "id", "name", "displayName", "branch"]) || `${basenamePosix(clean).replace(/\.json$/iu, "")}-${wtIdx}`;
      const wtTitle = firstStr(wt, ["title", "displayName", "name", "branch"]) || wtId;
      const project = firstStr(asObj(wt.project), ["name"]) || firstStr(wt, ["repoName", "repo", "project", "repository"]) || fallbackProject;
      const branch = firstStr(wt, ["branch"]);
      const baseBranch = firstStr(wt, ["baseBranch", "base_branch"]);
      const wtPath = firstStr(wt, ["path", "worktreePath", "rootPath"]);
      const meta = formatMetaBullets([
        ["Branch", branch ? `\`${branch}\`` : ""],
        ["Base branch", baseBranch ? `\`${baseBranch}\`` : ""],
        ["Path", wtPath ? `\`${wtPath}\`` : ""],
        ["Status", firstStr(wt, ["status", "state"])],
        ["PR", firstStr(wt, ["prUrl", "pr_url"]) || firstStr(asObj(wt.pr), ["url"])],
      ]);
      const sections: string[] = meta ? [meta] : [];
      const reviewComments = Array.isArray(wt.diffComments) ? wt.diffComments : Array.isArray(wt.reviewComments) ? wt.reviewComments : Array.isArray(wt.comments) ? wt.comments : [];
      if (reviewComments.length) {
        const blocks = ["## Review notes"];
        for (const cRaw of reviewComments) {
          const c = asObj(cRaw);
          if (!c) continue;
          const fileRef = firstStr(c, ["file", "path", "filePath"]);
          const lineRef = firstStr(c, ["line", "lineRange", "startLine"]);
          const author = firstStr(asObj(c.author), ["name"]) || firstStr(c, ["author", "sender"]) || "Reviewer";
          blocks.push(`- **${author}**${fileRef ? ` \`${fileRef}${lineRef ? `:${lineRef}` : ""}\`` : ""}: ${extractTextContent(c.body ?? c.comment ?? c.text ?? c.content)}`);
          if (Array.isArray(c.replies)) {
            for (const rRaw of c.replies) {
              const r = asObj(rRaw);
              if (!r) continue;
              const rAuthor = firstStr(asObj(r.author), ["name"]) || firstStr(r, ["author", "sender"]) || "Reply";
              blocks.push(`  - **${rAuthor}**: ${extractTextContent(r.body ?? r.text ?? r.content)}`);
            }
          }
        }
        sections.push(blocks.join("\n"));
      }
      if (Array.isArray(wt.messages) && wt.messages.length) {
        sections.push(`## Conversation\n\n${renderThreadedTimelineMarkdown(normalizeChatMessages(wt.messages, dir, tree.lookup))}`);
      }
      if (Array.isArray(wt.entries) && wt.entries.length) {
        sections.push(`## Entries\n\n${renderOrderedEntries(wt.entries, wt.limited === true)}`);
      }
      const nestedConvs = Array.isArray(wt.conversations) ? wt.conversations : Array.isArray(wt.sessions) ? wt.sessions : Array.isArray(wt.threads) ? wt.threads : null;
      if (sections.length || !nestedConvs) {
        tree.addPage({
          sourceKey: `orca:worktree:${wtId}:${wtIdx}`,
          parentSourceKey: tree.ensureGroup(project, tree.ensureFolder(dir)),
          exportPath: `${dirPrefix(dir)}${wtId}.md`,
          title: wtTitle,
          rawBody: sections.join("\n\n"),
          sourceKind: "page",
          aliasPaths: [],
        });
      }
      if (nestedConvs) ingestConversations(nestedConvs, project || wtTitle, `wt-${wtIdx}`);
    };

    const unwrapped: Record<string, unknown>[] = [];
    for (const rawItem of parsedItems) {
      const itemRec = asObj(rawItem);
      if (!itemRec) continue;
      if (itemRec.ok === false) {
        const errMsg = firstStr(asObj(itemRec.error), ["message"]) || firstStr(itemRec, ["error"]);
        if (errMsg) tree.warnings.push(`Skipped failed Orca command output in "${clean}": ${errMsg}`);
        continue;
      }
      if (itemRec.ok === true && "result" in itemRec) {
        const list = Array.isArray(itemRec.result) ? itemRec.result : [itemRec.result];
        for (const sub of list) {
          const subRec = asObj(sub);
          if (subRec) unwrapped.push(subRec);
        }
      } else {
        unwrapped.push(itemRec);
      }
    }

    unwrapped.forEach((rec, idx) => {
      let handled = false;
      const containerProject = firstStr(asObj(rec.project), ["name"]) || firstStr(rec, ["project", "repoName", "repo", "repository", "worktree"]);
      if (Array.isArray(rec.entries)) {
        handled = true;
        ingestAgentReadResult(rec, idx, containerProject);
      }
      if (Array.isArray(rec.worktrees)) {
        handled = true;
        rec.worktrees.forEach((wRaw, w) => {
          const wt = asObj(wRaw);
          if (wt) ingestWorktree(wt, idx * 100 + w, containerProject);
        });
      }
      const explicitWt = asObj(rec.worktree);
      const isTopWt = !explicitWt && !Array.isArray(rec.worktrees) && !Array.isArray(rec.entries)
        && Boolean(rec.branch || rec.diffComments || rec.reviewComments || rec.worktreePath || rec.rootPath);
      if (explicitWt) {
        handled = true;
        ingestWorktree(explicitWt, idx, containerProject);
      } else if (isTopWt) {
        handled = true;
        ingestWorktree(rec, idx, containerProject);
      }
      if (!isTopWt) {
        const list = Array.isArray(rec.conversations) ? rec.conversations : Array.isArray(rec.sessions) ? rec.sessions : Array.isArray(rec.threads) ? rec.threads : null;
        if (list) {
          handled = true;
          ingestConversations(list, containerProject, `c-${idx}`);
        }
      }
      if (!handled && (Array.isArray(rec.messages) || Array.isArray(rec.turns))) {
        ingestConversations([rec], containerProject, `single-${idx}`);
      }
    });
  }

  tree.addMarkdownFiles(files);
  return tree.finalize("orca", defaultWorkspaceName);
}
