import * as mbt from "#mbt/connectors_and_product_core";
import { shieldJson, shieldText, unshieldValue } from "../../mbt-json";
import { createGraphqlGatewayActions } from "../graphql-gateway";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionStatement } from "../provider";
import { LINEAR_ID, LINEAR_ISSUE, LINEAR_TEAM, linear, linearPage, linearRecord, linearResult, linearTeamId, linearWrite } from "./linear-api";
import { taskContextExcerpt } from "./task-context";

const ISSUE_FIELDS = `id identifier url title priority estimate dueDate labelIds updatedAt archivedAt
  state { id name type } team { id key } assignee { id name } project { id name } cycle { id number }
  parent { id identifier } projectMilestone { id name }`;

function parseLinearAction(action: string, s: ConnectorActionStatement): Record<string, string> | string {
  const sT = shieldText(s.target), sX = shieldText(s.text);
  const res = unshieldValue(
    JSON.parse(mbt.linearParseActionJson(action, sT.text, sX.text)) as { ok: boolean; value?: Record<string, string>; error?: string },
    sT.shielded || sX.shielded,
  );
  return res.ok ? res.value! : res.error!;
}

async function issueIdentity(credentials: Readonly<Record<string, string>>, target: string): Promise<string> {
  if (LINEAR_ID.test(target)) return target;
  if (!LINEAR_ISSUE.test(target)) throw new ProviderRequestError(400, "Linear issue target must be a Linear ID or issue key");
  const data = await linear(credentials, "query($id: String!) { issue(id: $id) { id identifier } }", { id: target });
  const issue = linearRecord(data.issue);
  if (typeof issue.id !== "string" || issue.identifier !== target) {
    throw new ProviderRequestError(404, "Linear did not resolve this issue in the connected workspace");
  }
  return issue.id;
}

const resolveTeamTarget = (credentials: Readonly<Record<string, string>>, target: string) =>
  LINEAR_TEAM.test(target) || LINEAR_ID.test(target)
    ? linearTeamId(credentials, target)
    : Promise.reject(new ProviderRequestError(400, "Linear team target must be a team key or Linear ID"));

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
    effect: "read", requires: ["apiKey|oauthToken"], parse: s => parseLinearAction("workspace", s),
    async execute({ credentials }) {
      const data = await linear(credentials, "query { organization { id name urlKey } viewer { id name } }");
      if (!linearRecord(data.organization).id || !linearRecord(data.viewer).id) {
        throw new ProviderRequestError(502, "Linear did not identify the connected workspace");
      }
      return linearResult("workspace and current user", { organization: data.organization, viewer: data.viewer });
    },
  },
  search_issues: {
    effect: "read", requires: ["apiKey|oauthToken"], parse: s => parseLinearAction("search_issues", s),
    async execute({ credentials }, input) {
      const sOpts = shieldText(input.data!);
      const built = unshieldValue(JSON.parse(mbt.linearBuildSearchQueryJson(input.target!, sOpts.text)) as {
        field: string; query: string; variables: Record<string, unknown>; limit: number;
      }, sOpts.shielded);
      const result = await linear(credentials, built.query, built.variables);
      return linearResult("issues", linearPage(result[built.field], built.limit));
    },
  },
  read_issue: {
    effect: "read", requires: ["apiKey|oauthToken"], parse: s => parseLinearAction("read_issue", s),
    async execute({ credentials }, input) {
      const data = await linear(credentials, `query($id: String!) {
        issue(id: $id) { ${ISSUE_FIELDS} description
          comments(first: 20, orderBy: createdAt) { nodes { body } pageInfo { hasNextPage } } }
      }`, { id: input.issue });
      const sData = shieldJson(data);
      const formatted = unshieldValue(JSON.parse(mbt.linearFormatReadIssueJson(input.issue!, sData.json)) as {
        ok: boolean; text?: string; hasNextPage?: boolean; rawUrl?: string; identifier?: string; status?: number; error?: string;
      }, sData.shielded);
      if (!formatted.ok) throw new ProviderRequestError(formatted.status ?? 502, formatted.error ?? "Linear did not confirm the requested issue and comment excerpt");
      let url: URL;
      try { url = new URL(formatted.rawUrl!); } catch { throw new ProviderRequestError(502, "Linear returned an invalid issue address"); }
      if (url.origin !== "https://linear.app" || url.username || url.password || !url.pathname.split("/").includes(formatted.identifier!)) {
        throw new ProviderRequestError(502, "Linear returned an unexpected issue address");
      }
      url.search = "";
      url.hash = "";
      return { summary: taskContextExcerpt("Linear", formatted.text!, formatted.hasNextPage!), url: url.href };
    },
  },
  create_issue: {
    effect: "write", requires: ["apiKey|oauthToken"], parse: s => parseLinearAction("create_issue", s),
    async prepare({ credentials }, input) {
      const data = await resolveParent(credentials, JSON.parse(input.data!));
      return { ...input, data: JSON.stringify(data), resolvedTeam: await resolveTeamTarget(credentials, input.target!) };
    },
    async execute(context, input) {
      const data = await resolveParent(context.credentials, JSON.parse(input.data!));
      data.teamId = input.resolvedTeam ?? await resolveTeamTarget(context.credentials, input.target!);
      const item = await linearWrite(context,
        `mutation($input: IssueCreateInput!) { issueCreate(input: $input) { success issue { ${ISSUE_FIELDS} } } }`,
        { input: data }, "issueCreate", "issue");
      return linearResult("issueCreate", item, item.url);
    },
  },
  update_issue: {
    effect: "write", requires: ["apiKey|oauthToken"], parse: s => parseLinearAction("update_issue", s),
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
    effect: "write", requires: ["apiKey|oauthToken"], parse: s => parseLinearAction("comment", s),
    async prepare({ credentials }, input) {
      return { ...input, resolvedTarget: await issueIdentity(credentials, input.target!) };
    },
    async execute(context, input) {
      const data = JSON.parse(input.data!) as Record<string, unknown>;
      data.issueId = input.resolvedTarget ?? await issueIdentity(context.credentials, input.target!);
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
