import { createDeclarativeGatewayActions, gatewayRoutes } from "../gateway";
import { providerJson, providerUrl, ProviderRequestError } from "../http";
import type { ConnectorAction } from "../provider";
import { requireText } from "./common";
import { taskContextExcerpt } from "./task-context";

const REFERENCE = /^([A-Za-z0-9][A-Za-z0-9_.-]*(?:\/[A-Za-z0-9][A-Za-z0-9_.-]*){1,9})([!#])(\d{1,9})$/u;
const PIPELINE = /^([A-Za-z0-9][A-Za-z0-9_.-]*(?:\/[A-Za-z0-9][A-Za-z0-9_.-]*){1,9})\/(\d{1,12})$/u;
const GL_PROJECT = { project: /^(?:[1-9]\d{0,15}|[A-Za-z0-9][A-Za-z0-9_.-]*(?:\/[A-Za-z0-9][A-Za-z0-9_.-]*){1,9})$/u };

const api = (credentials: Readonly<Record<string, string>>, path: string): URL =>
  providerUrl(credentials.baseUrl || "https://gitlab.com", `api/v4/${path}`);

const headers = (credentials: Readonly<Record<string, string>>): Record<string, string> =>
  credentials.oauthToken ? { authorization: `Bearer ${credentials.oauthToken}` } : { "private-token": credentials.accessToken! };

function readTask(kind: "issues" | "merge_requests"): ConnectorAction {
  const delimiter = kind === "issues" ? "#" : "!", action = kind === "issues" ? "read_issue" : "read_merge_request";
  return {
    effect: "read", requires: ["accessToken|oauthToken"],
    parse(statement) {
      const m = statement.target.match(REFERENCE);
      return m && m[2] === delimiter && Number(m[3]) > 0 && !statement.text.trim()
        ? { project: m[1]!, iid: m[3]! }
        : `name one ${kind === "issues" ? "issue" : "merge request"}: @gitlab:${action}:group/project${delimiter}5`;
    },
    async execute({ credentials }, input) {
      const path = `projects/${encodeURIComponent(input.project!)}/${kind}/${input.iid}`;
      const task = await providerJson(api(credentials, path), { headers: headers(credentials) });
      if (!Number.isSafeInteger(task.id) || Number(task.id) <= 0 || task.iid !== Number(input.iid)
        || typeof task.title !== "string" || typeof task.state !== "string"
        || !(task.description === null || typeof task.description === "string")) {
        throw new ProviderRequestError(502, "GitLab did not confirm the requested task");
      }
      const notesUrl = api(credentials, `${path}/notes`);
      notesUrl.search = new URLSearchParams({ per_page: "21", page: "1", sort: "desc", order_by: "created_at" }).toString();
      const notes = (await providerJson(notesUrl, { headers: headers(credentials) })).items;
      if (!Array.isArray(notes) || notes.length > 21 || notes.some(n =>
        !n || typeof n !== "object" || typeof n.body !== "string"
        || (n.noteable_id !== undefined && n.noteable_id !== task.id)
        || (n.noteable_type !== undefined && n.noteable_type !== (kind === "issues" ? "Issue" : "MergeRequest")))) {
        throw new ProviderRequestError(502, "GitLab returned an invalid task note excerpt");
      }
      const text = `Task: ${input.project}${delimiter}${input.iid}\nTitle: ${task.title}\nState: ${task.state}\n`
        + `Description:\n${task.description ?? ""}\nNotes (up to 20 newest, including system notes):\n`
        + notes.slice(0, 20).map((n, i) => `${i + 1}. ${n.body}`).join("\n");
      return {
        summary: taskContextExcerpt("GitLab", text, notes.length > 20),
        url: providerUrl(credentials.baseUrl || "https://gitlab.com", `${input.project}/-/${kind}/${input.iid}`).href,
      };
    },
  };
}

const GITLAB_GATEWAY = createDeclarativeGatewayActions({
  providerId: "gitlab",
  providerName: "GitLab",
  requires: ["accessToken|oauthToken"],
  resolveUrl: (credentials, path) => providerUrl(credentials.baseUrl || "https://gitlab.com", path),
  headers,
  recipes: ["URL-encode `group/project` as `group%2Fproject` in `{project}` path segments (e.g. `/api/v4/projects/acme%2Fweb/pipelines?per_page=10`)."],
  routes: gatewayRoutes([
    ["/api/v4/projects/{project}", "Read project metadata"],
    ["/api/v4/projects/{project}/issues", "List/filter project issues"],
    ["/api/v4/projects/{project}/issues/{iid}", "Read one issue"],
    ["POST", "/api/v4/projects/{project}/issues", "write", "Create an issue", { snapshotPath: null }],
    ["PUT", "/api/v4/projects/{project}/issues/{iid}", "write", "Update an issue"],
    ["/api/v4/projects/{project}/issues/{iid}/notes", "List issue notes"],
    ["POST", "/api/v4/projects/{project}/issues/{iid}/notes", "write", "Comment on an issue", { snapshotPath: null }],
    ["/api/v4/projects/{project}/merge_requests", "List/filter merge requests"],
    ["/api/v4/projects/{project}/merge_requests/{iid}", "Read one merge request"],
    ["POST", "/api/v4/projects/{project}/merge_requests", "write", "Open a merge request", { snapshotPath: null }],
    ["PUT", "/api/v4/projects/{project}/merge_requests/{iid}", "write", "Update a merge request"],
    ["PUT", "/api/v4/projects/{project}/merge_requests/{iid}/merge", "write", "Merge a merge request",
      { snapshotPath: "/api/v4/projects/{project}/merge_requests/{iid}" }],
    ["/api/v4/projects/{project}/merge_requests/{iid}/notes", "List merge request notes"],
    ["POST", "/api/v4/projects/{project}/merge_requests/{iid}/notes", "write", "Comment on a merge request", { snapshotPath: null }],
    ["/api/v4/projects/{project}/pipelines", "List CI pipelines"],
    ["/api/v4/projects/{project}/pipelines/{id}", "Read one pipeline"],
    ["/api/v4/projects/{project}/pipelines/{id}/jobs", "List jobs in a pipeline"],
    ["POST", "/api/v4/projects/{project}/pipelines/{id}/retry", "write", "Retry failed pipeline jobs",
      { snapshotPath: "/api/v4/projects/{project}/pipelines/{id}" }],
    ["/api/v4/projects/{project}/releases", "List project releases"],
    ["/api/v4/projects/{project}/repository/branches", "List repository branches"],
    ["/api/v4/projects/{project}/repository/commits", "List repository commits"],
    ["/api/v4/projects/{project}/labels", "List project labels"],
    ["/api/v4/projects/{project}/milestones", "List project milestones"],
  ], { params: GL_PROJECT }),
});

export const GITLAB_ACTIONS: Record<string, ConnectorAction> = {
  ...GITLAB_GATEWAY,
  read_issue: readTask("issues"),
  read_merge_request: readTask("merge_requests"),
  comment: {
    effect: "write", requires: ["accessToken|oauthToken"],
    parse(statement) {
      const m = statement.target.match(REFERENCE);
      if (!m) return "name a merge request or issue: @gitlab:comment:group/project!5 <text>";
      const text = requireText(statement);
      return text ? { project: m[1]!, kind: m[2] === "!" ? "merge_requests" : "issues", iid: m[3]!, text } : "write the comment after the reference";
    },
    async execute({ credentials }, input) {
      await providerJson(api(credentials, `projects/${encodeURIComponent(input.project!)}/${input.kind}/${input.iid}/notes`), {
        method: "POST", headers: headers(credentials), json: { body: input.text },
      });
      return { summary: `Commented on ${input.project}${input.kind === "issues" ? "#" : "!"}${input.iid}` };
    },
  },
  merge: {
    effect: "write", requires: ["accessToken|oauthToken"],
    parse(s) {
      const m = s.target.match(REFERENCE);
      return m && m[2] === "!" ? { project: m[1]!, iid: m[3]! } : "name a merge request: @gitlab:merge:group/project!5";
    },
    async execute({ credentials }, input) {
      const merged = await providerJson(api(credentials, `projects/${encodeURIComponent(input.project!)}/merge_requests/${input.iid}/merge`),
        { method: "PUT", headers: headers(credentials) });
      return { summary: `Merged ${input.project}!${input.iid}`, ...(typeof merged.web_url === "string" ? { url: merged.web_url } : {}) };
    },
  },
  retry_pipeline: {
    effect: "write", requires: ["accessToken|oauthToken"],
    parse(s) {
      const m = s.target.match(PIPELINE);
      return m ? { project: m[1]!, pipeline: m[2]! } : "name a pipeline: @gitlab:retry_pipeline:group/project/123";
    },
    async execute({ credentials }, input) {
      const pipeline = await providerJson(api(credentials, `projects/${encodeURIComponent(input.project!)}/pipelines/${input.pipeline}/retry`),
        { method: "POST", headers: headers(credentials) });
      return { summary: `Retried pipeline ${input.pipeline} in ${input.project}`, ...(typeof pipeline.web_url === "string" ? { url: pipeline.web_url } : {}) };
    },
  },
};

export async function verifyGitLab(credentials: Readonly<Record<string, string>>): Promise<void> {
  if (!credentials.oauthToken && !credentials.accessToken) return;
  const user = await providerJson(api(credentials, "user"), { headers: headers(credentials) });
  if (!Number.isSafeInteger(user.id) || Number(user.id) <= 0) throw new ProviderRequestError(401, "GitLab did not authenticate the API credential");
}
