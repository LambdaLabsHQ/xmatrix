import { createGraphqlGatewayActions } from "../graphql-gateway";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionStatement } from "../provider";
import { requireText, titleAndBody } from "./common";
import { LINEAR_ID, LINEAR_ISSUE, LINEAR_TEAM, linear, linearPage, linearRecord, linearResult, linearTeamId, linearWrite } from "./linear-api";
import { taskContextExcerpt } from "./task-context";

const ISSUE_FIELDS = `id identifier url title priority estimate dueDate labelIds updatedAt archivedAt
  state { id name type } team { id key } assignee { id name } project { id name } cycle { id number }
  parent { id identifier } projectMilestone { id name }`;

type Rule = (value: unknown) => boolean;
const isId: Rule = v => typeof v === "string" && LINEAR_ID.test(v);
const isIssueRef: Rule = v => typeof v === "string" && (LINEAR_ID.test(v) || LINEAR_ISSUE.test(v));
const isText = (max = 4000): Rule => v => typeof v === "string" && v.length <= max;
const isName: Rule = v => typeof v === "string" && !!v.trim() && v.length <= 250;
const isInt = (min: number, max: number): Rule => v => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const isNullable = (rule: Rule): Rule => v => v === null || rule(v);
const isIds: Rule = v => Array.isArray(v) && v.length <= 50 && v.every(isId) && new Set(v).size === v.length;
const isDate: Rule = v => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;

const ISSUE_EDIT_FIELDS: Readonly<Record<string, Rule>> = {
  title: isName, description: isText(12_000), priority: isInt(0, 4),
  stateId: isId, assigneeId: isNullable(isId), projectId: isNullable(isId),
  cycleId: isNullable(isId), parentId: isNullable(isIssueRef),
  projectMilestoneId: isNullable(isId), teamId: isId,
  labelIds: isIds, addedLabelIds: isIds, removedLabelIds: isIds,
  dueDate: isNullable(isDate), estimate: isNullable(isInt(0, 1000)),
};
const ISSUE_CREATE_FIELDS = Object.fromEntries(Object.entries(ISSUE_EDIT_FIELDS)
  .filter(([k]) => !["teamId", "addedLabelIds", "removedLabelIds"].includes(k)));
const SEARCH_FIELDS: Readonly<Record<string, Rule>> = {
  limit: isInt(1, 50), after: isText(512), includeArchived: v => typeof v === "boolean",
  query: isText(250), stateId: isId, assigneeId: isId, projectId: isId,
  cycleId: isId, labelId: isId, priority: isInt(0, 4),
};

function parseLinearFields(text: string, fields: Readonly<Record<string, Rule>>, required: readonly string[] = [], optional = false): Record<string, unknown> | string {
  if (!text.trim() && optional) return {};
  if (text.length > 16_000) return "Linear JSON is limited to 16,000 characters";
  let value: unknown;
  try { value = JSON.parse(text); } catch { return "provide a JSON object with the documented fields"; }
  if (!value || typeof value !== "object" || Array.isArray(value)) return "provide a JSON object";
  const record = value as Record<string, unknown>;
  if (!Object.keys(record).length && !optional) return "provide at least one field";
  for (const [k, v] of Object.entries(record)) {
    if (!Object.hasOwn(fields, k) || !fields[k]!(v)) return `invalid Linear field: ${k}; allowed fields: ${Object.keys(fields).join(", ")}`;
  }
  for (const k of required) if (!Object.hasOwn(record, k) || record[k] === null) return `Linear field ${k} is required`;
  return record;
}

function normTarget(target: string, kind: "issue" | "team" | "all" | "teamOrAll"): string | undefined {
  if ((kind === "all" || kind === "teamOrAll") && target === "*") return target;
  if (kind === "issue" && isIssueRef(target)) return LINEAR_ISSUE.test(target) ? target.toUpperCase() : target.toLowerCase();
  if ((kind === "team" || kind === "teamOrAll") && (LINEAR_ID.test(target) || LINEAR_TEAM.test(target))) {
    return LINEAR_ID.test(target) ? target.toLowerCase() : target.toUpperCase();
  }
  return undefined;
}

async function issueIdentity(credentials: Readonly<Record<string, string>>, target: string): Promise<string> {
  if (LINEAR_ID.test(target)) return target;
  const data = await linear(credentials, "query($id: String!) { issue(id: $id) { id identifier } }", { id: target });
  const issue = linearRecord(data.issue);
  if (typeof issue.id !== "string" || issue.identifier !== target) {
    throw new ProviderRequestError(404, "Linear did not resolve this issue in the connected workspace");
  }
  return issue.id;
}

async function resolveParent(credentials: Readonly<Record<string, string>>, data: Record<string, unknown>) {
  if (typeof data.parentId === "string" && !LINEAR_ID.test(data.parentId)) {
    data.parentId = await issueIdentity(credentials, data.parentId.toUpperCase());
  }
  return data;
}

const LINEAR_GRAPHQL_GATEWAY = createGraphqlGatewayActions({
  providerId: "linear",
  providerName: "Linear",
  requires: ["apiKey|oauthToken"],
  forbiddenFields: /^(?:permanentlyDelete|issuePermanentlyDelete|projectPermanentlyDelete|email|emails|avatarUrl|apiKeys|webhooks|webhookCreate|webhookUpdate|webhookDelete|organizationUpdate|organizationDelete)$/iu,
  omitOutputKey: key => /^(?:email|emails|avatarUrl)$/iu.test(key),
  schemaOverview: [
    "Root queries: viewer, organization, teams, team(id), users, workflowStates, issueLabels, cycles, cycle(id), projects, project(id), projectStatuses, issues, searchIssues(term), issue(id), comments, comment(id), documents, document(id)",
    "Root mutations: issueCreate, issueUpdate, issueArchive, issueUnarchive, issueDelete, commentCreate, commentUpdate, commentDelete, issueRelationCreate, issueRelationDelete, projectCreate, projectUpdate, projectDelete, projectUnarchive, cycleUpdate, cycleArchive, issueLabelCreate, issueLabelUpdate, issueLabelDelete, documentCreate, documentUpdate, documentDelete, projectMilestoneCreate, projectMilestoneUpdate, projectMilestoneDelete, projectUpdateCreate, projectUpdateUpdate, projectUpdateArchive, attachmentCreate, attachmentUpdate, attachmentDelete",
  ].join("\n"),
  recipes: [
    "ProjectFilter uses `accessibleTeams: { some: { key: { eq: \"ENG\" } } }` (there is no `team` field on ProjectFilter).",
    "Team-scoped issue labels exclude workspace-wide labels unless you query `{ or: [{ team: { key: { eq: \"ENG\" } } }, { team: { null: true } }] }`.",
    "Member email/avatar fields, webhook/API-key management, and permanent deletion are blocked at the gateway.",
  ],
  executeGraphql: (credentials, query, variables) => linear(credentials, query, variables),
});

export const LINEAR_ACTIONS: Record<string, ConnectorAction> = {
  ...LINEAR_GRAPHQL_GATEWAY,
  workspace: {
    effect: "read", requires: ["apiKey|oauthToken"],
    parse: s => s.target === "*" && !s.text.trim() ? {} : "use @linear:workspace:*",
    async execute({ credentials }) {
      const data = await linear(credentials, "query { organization { id name urlKey } viewer { id name } }");
      if (!linearRecord(data.organization).id || !linearRecord(data.viewer).id) {
        throw new ProviderRequestError(502, "Linear did not identify the connected workspace");
      }
      return linearResult("workspace and current user", { organization: data.organization, viewer: data.viewer });
    },
  },
  search_issues: {
    effect: "read", requires: ["apiKey|oauthToken"],
    parse(s) {
      const target = normTarget(s.target, "teamOrAll");
      if (!target) return "name a Linear team key or * as documented";
      const data = parseLinearFields(s.text, SEARCH_FIELDS, [], true);
      return typeof data === "string" ? data : { target, data: JSON.stringify(data) };
    },
    async execute({ credentials }, input) {
      const options = JSON.parse(input.data!) as Record<string, unknown>;
      const filter: Record<string, unknown> = {};
      if (input.target !== "*") filter.team = { [LINEAR_ID.test(input.target!) ? "id" : "key"]: { eq: input.target } };
      for (const key of ["state", "assignee", "project", "cycle"]) {
        if (options[`${key}Id`]) filter[key] = { id: { eq: options[`${key}Id`] } };
      }
      if (options.labelId) filter.labels = { some: { id: { eq: options.labelId } } };
      if (options.priority !== undefined) filter.priority = { eq: options.priority };
      const term = typeof options.query === "string" ? options.query.trim() : "";
      const field = term ? "searchIssues" : "issues";
      const result = await linear(credentials, `query($first: Int!, $after: String, $archived: Boolean, $filter: IssueFilter${term ? ", $term: String!" : ""}) {
        ${field}(first: $first, after: $after, includeArchived: $archived, filter: $filter${term ? ", term: $term" : ""}) {
          nodes { ${ISSUE_FIELDS} } pageInfo { hasNextPage endCursor } } }`,
      { first: options.limit ?? 25, after: options.after ?? null, archived: options.includeArchived ?? false,
        ...(term ? { term } : {}), filter });
      return linearResult("issues", linearPage(result[field], Number(options.limit ?? 25)));
    },
  },
  read_issue: {
    effect: "read", requires: ["apiKey|oauthToken"],
    parse(statement) {
      return (LINEAR_ISSUE.test(statement.target) || LINEAR_ID.test(statement.target)) && !statement.text.trim()
        ? { issue: LINEAR_ID.test(statement.target) ? statement.target.toLowerCase() : statement.target.toUpperCase() }
        : "name one issue identifier or UUID: @linear:read_issue:ENG-42";
    },
    async execute({ credentials }, input) {
      const data = await linear(credentials, `query($id: String!) {
        issue(id: $id) { ${ISSUE_FIELDS} description
          comments(first: 20, orderBy: createdAt) { nodes { body } pageInfo { hasNextPage } } }
      }`, { id: input.issue });
      const issue = linearRecord(data.issue);
      const comments = issue?.comments as { nodes?: unknown; pageInfo?: { hasNextPage?: unknown } } | undefined;
      const state = issue?.state as { name?: unknown } | undefined;
      if (!issue || typeof issue.id !== "string" || !issue.id || !(LINEAR_ID.test(input.issue!) ? issue.id.toLowerCase() === input.issue!.toLowerCase() : issue.identifier === input.issue) ||
          typeof issue.title !== "string" || !(issue.description === null || typeof issue.description === "string") ||
          typeof state?.name !== "string" || !Array.isArray(comments?.nodes) || comments.nodes.length > 20 ||
          typeof comments.pageInfo?.hasNextPage !== "boolean" || comments.nodes.some(node =>
            !node || typeof node !== "object" || typeof (node as { body?: unknown }).body !== "string")) {
        throw new ProviderRequestError(502, "Linear did not confirm the requested issue and comment excerpt");
      }
      let url: URL;
      try { url = new URL(String(issue.url)); } catch { throw new ProviderRequestError(502, "Linear returned an invalid issue address"); }
      if (url.origin !== "https://linear.app" || url.username || url.password || !url.pathname.split("/").includes(String(issue.identifier))) {
        throw new ProviderRequestError(502, "Linear returned an unexpected issue address");
      }
      url.search = "";
      url.hash = "";
      const metadata: Record<string, unknown> = Object.fromEntries(
        ["priority", "estimate", "dueDate", "labelIds", "archivedAt"].map(key => [key, issue[key]]));
      for (const field of ["team", "assignee", "project", "cycle", "parent", "projectMilestone"]) {
        const value = linearRecord(issue[field]);
        metadata[field] = issue[field] === null ? null : Object.fromEntries(
          ["id", "name", "key", "number", "identifier"].filter(key => value[key] !== undefined).map(key => [key, value[key]]));
      }
      const text = `Issue: ${issue.identifier}\nTitle: ${issue.title}\nState: ${state.name}\n` +
        `Metadata: ${JSON.stringify(metadata)}\nDescription:\n${issue.description ?? ""}\nComments (first provider page, up to 20):\n` +
        comments.nodes.map((node, index) => `${index + 1}. ${(node as { body: string }).body}`).join("\n");
      return { summary: taskContextExcerpt("Linear", text, comments.pageInfo.hasNextPage), url: url.href };
    },
  },
  create_issue: {
    effect: "write", requires: ["apiKey|oauthToken"],
    parse(s: ConnectorActionStatement) {
      const target = normTarget(s.target, "team");
      if (!target) return "name a Linear team key or UUID";
      let jsonText = s.text;
      if (!s.text.trimStart().startsWith("{")) {
        const text = requireText(s);
        if (!text) return "write a title and description, or a JSON issue object";
        const { title, body } = titleAndBody(text);
        jsonText = JSON.stringify({ title, description: body });
      }
      const data = parseLinearFields(jsonText, ISSUE_CREATE_FIELDS, ["title"]);
      return typeof data === "string" ? data : { target, data: JSON.stringify(data) };
    },
    async prepare({ credentials }, input) {
      const data = await resolveParent(credentials, JSON.parse(input.data!));
      return { ...input, data: JSON.stringify(data), resolvedTeam: await linearTeamId(credentials, input.target!) };
    },
    async execute(context, input) {
      const data = await resolveParent(context.credentials, JSON.parse(input.data!));
      data.teamId = input.resolvedTeam ?? await linearTeamId(context.credentials, input.target!);
      const item = await linearWrite(context,
        `mutation($input: IssueCreateInput!) { issueCreate(input: $input) { success issue { ${ISSUE_FIELDS} } } }`,
        { input: data }, "issueCreate", "issue");
      return linearResult("issueCreate", item, item.url);
    },
  },
  update_issue: {
    effect: "write", requires: ["apiKey|oauthToken"],
    parse(s) {
      const target = normTarget(s.target, "issue");
      if (!target) return "name a Linear issue identifier or UUID";
      const data = parseLinearFields(s.text, ISSUE_EDIT_FIELDS);
      if (typeof data === "string") return data;
      if (data.labelIds && (data.addedLabelIds || data.removedLabelIds)) {
        return "use labelIds to replace labels, or addedLabelIds/removedLabelIds to edit them, not both";
      }
      return { target, data: JSON.stringify(data) };
    },
    async prepare({ credentials }, input) {
      const data = await resolveParent(credentials, JSON.parse(input.data!));
      return { ...input, data: JSON.stringify(data), resolvedTarget: await issueIdentity(credentials, input.target!) };
    },
    async execute(context, input) {
      const data = await resolveParent(context.credentials, JSON.parse(input.data!));
      const target = input.resolvedTarget ?? await issueIdentity(context.credentials, input.target!);
      const item = await linearWrite(context,
        `mutation($input: IssueUpdateInput!, $id: String!) { issueUpdate(id: $id, input: $input) { success issue { ${ISSUE_FIELDS} } } }`,
        { id: target, input: data }, "issueUpdate", "issue");
      if (item.id !== target) throw new ProviderRequestError(502, "Linear returned a different mutation destination");
      return linearResult("issueUpdate", item, item.url);
    },
  },
  comment: {
    effect: "write", requires: ["apiKey|oauthToken"],
    parse: s => {
      const target = normTarget(s.target, "issue"), body = requireText(s);
      return !target ? "name a Linear issue identifier or UUID" : !body || body.length > 4000 ? "write the comment after the issue" : { target, data: JSON.stringify({ body }) };
    },
    async prepare({ credentials }, input) {
      return { ...input, resolvedTarget: await issueIdentity(credentials, input.target!) };
    },
    async execute(context, input) {
      const data = JSON.parse(input.data!) as Record<string, unknown>;
      const target = input.resolvedTarget ?? await issueIdentity(context.credentials, input.target!);
      data.issueId = target;
      const item = await linearWrite(context,
        "mutation($input: CommentCreateInput!) { commentCreate(input: $input) { success comment { id url body } } }",
        { input: data }, "commentCreate", "comment");
      return linearResult("commentCreate", item, item.url);
    },
  },
};

/** Select only an opaque viewer id; account profile data is never persisted by Check. */
export async function verifyLinear(credentials: Readonly<Record<string, string>>): Promise<void> {
  if (!credentials.oauthToken && !credentials.apiKey) return;
  const data = await linear(credentials, "query { viewer { id } }", {});
  if (typeof linearRecord(data.viewer).id !== "string" || !linearRecord(data.viewer).id) {
    throw new ProviderRequestError(401, "Linear did not authenticate the API credential");
  }
}
