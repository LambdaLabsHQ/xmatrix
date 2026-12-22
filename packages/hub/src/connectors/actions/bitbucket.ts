import { createDeclarativeGatewayActions, gatewayRoutes } from "../gateway";
import { providerJson, ProviderRequestError, providerUrl } from "../http";
import type { ConnectorAction, ConnectorActionStatement } from "../provider";
import { requireText } from "./common";
import { taskContextExcerpt } from "./task-context";

const REFERENCE = /^([a-z0-9][a-z0-9_.-]{0,99})\/([a-z0-9][a-z0-9_.-]{0,99})!([1-9]\d{0,8})$/u;
const OBJECT_ID = /^\{[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\}$/iu;
const BB_REPO = { workspace: /^[a-z0-9][a-z0-9_.-]{0,99}$/u, repo: /^[a-z0-9][a-z0-9_.-]{0,99}$/u };

const target = (statement: ConnectorActionStatement): Record<string, string> | undefined => {
  const m = REFERENCE.exec(statement.target);
  return m ? { repository: `${m[1]}/${m[2]}`, id: m[3]! } : undefined;
};
const api = (input: Record<string, string>,
  suffix = "") => new URL(`https://api.bitbucket.org/2.0/repositories/${input.repository}/pullrequests/${input.id}${suffix}`);
const headers = (credentials: Readonly<Record<string, string>>) => ({ authorization: `Bearer ${credentials.oauthToken}` });
const withoutMentions = (value: string) => value.replace(/\[~[^\]\r\n]+\]/gu, "@user");

export async function verifyBitbucket(credentials: Readonly<Record<string, string>>): Promise<void> {
  if (!credentials.oauthToken) return;
  const user = await providerJson("https://api.bitbucket.org/2.0/user?fields=uuid", { headers: headers(credentials) });
  if (typeof user.uuid !== "string" || !OBJECT_ID.test(user.uuid)) throw new ProviderRequestError(401, "Bitbucket did not authenticate the OAuth grant");
}

function scrubMentionsDeep(value: unknown): unknown {
  if (typeof value === "string") return withoutMentions(value);
  if (Array.isArray(value)) return value.map(scrubMentionsDeep);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrubMentionsDeep(v)]));
  return value;
}

const BITBUCKET_GATEWAY = createDeclarativeGatewayActions({
  providerId: "bitbucket",
  providerName: "Bitbucket",
  requires: ["oauthToken"],
  resolveUrl: (_credentials, path) => providerUrl("https://api.bitbucket.org", path),
  headers,
  omitOutputKey: key => /^(?:account_id|email|avatar)$/iu.test(key),
  transformOutput: scrubMentionsDeep,
  routes: gatewayRoutes([
    ["/2.0/repositories/{workspace}/{repo}", "Read repository metadata"],
    ["/2.0/repositories/{workspace}/{repo}/pullrequests", "List pull requests"],
    ["/2.0/repositories/{workspace}/{repo}/pullrequests/{id}", "Read one pull request"],
    ["POST", "/2.0/repositories/{workspace}/{repo}/pullrequests", "write", "Open a pull request", { snapshotPath: null }],
    ["PUT", "/2.0/repositories/{workspace}/{repo}/pullrequests/{id}", "write", "Update a pull request"],
    ["/2.0/repositories/{workspace}/{repo}/pullrequests/{id}/comments", "List pull request comments"],
    ["POST", "/2.0/repositories/{workspace}/{repo}/pullrequests/{id}/comments", "write", "Comment on a pull request", { snapshotPath: null }],
    ["/2.0/repositories/{workspace}/{repo}/commits", "List repository commits"],
    ["/2.0/repositories/{workspace}/{repo}/refs/branches", "List repository branches"],
    ["/2.0/repositories/{workspace}/{repo}/pipelines/", "List Bitbucket Pipelines runs"],
  ], { params: BB_REPO }),
});

export const BITBUCKET_ACTIONS: Record<string, ConnectorAction> = {
  ...BITBUCKET_GATEWAY,
  read_pull_request: {
    effect: "read", requires: ["oauthToken"],
    parse: s => (!s.text.trim() && target(s)) || "name one pull request: @bitbucket:read_pull_request:workspace/repo!5",
    async execute({ credentials }, input) {
      const requestUrl = api(input);
      requestUrl.searchParams.set("fields", "id,title,description,state,destination.repository.full_name");
      const pull = await providerJson(requestUrl, { headers: headers(credentials) });
      const destination = pull.destination as { repository?: { full_name?: unknown } } | undefined;
      if (pull.id !== Number(input.id) || typeof pull.title !== "string" || typeof pull.description !== "string"
        || typeof pull.state !== "string" || destination?.repository?.full_name !== input.repository) {
        throw new ProviderRequestError(502, "Bitbucket did not confirm the requested pull request");
      }
      const commentsUrl = api(input, "/comments");
      commentsUrl.search = new URLSearchParams({
        page: "1", pagelen: "21", fields: "values.id,values.content.raw,values.deleted,values.pullrequest.id,next,size,page,pagelen",
      }).toString();
      const comments = await providerJson(commentsUrl, { headers: headers(credentials) }), values = comments.values;
      if (!Array.isArray(values) || values.length > 21 || (comments.page !== undefined && comments.page !== 1)
        || (comments.size !== undefined && (!Number.isSafeInteger(comments.size) || Number(comments.size) < values.length))
        || (comments.next != null && typeof comments.next !== "string")
        || values.some(c => !c || typeof c !== "object" || !Number.isSafeInteger(c.id) || c.id <= 0
          || typeof c.deleted !== "boolean" || c.pullrequest?.id !== pull.id || (!c.deleted && typeof c.content?.raw !== "string"))) {
        throw new ProviderRequestError(502, "Bitbucket returned an invalid pull request comment excerpt");
      }
      const partial = values.length > 20 || !!comments.next || Number(comments.size ?? values.length) > 20;
      const text = `Pull request: ${input.repository}!${input.id}\nTitle: ${pull.title}\nState: ${pull.state}\n`
        + `Description:\n${pull.description}\nComments (up to 20 oldest, deleted comments omitted):\n`
        + values.slice(0, 20).filter(c => !c.deleted).map((c, i) => `${i + 1}. ${c.content.raw}`).join("\n");
      return { summary: taskContextExcerpt("Bitbucket", withoutMentions(text), partial),
        url: `https://bitbucket.org/${input.repository}/pull-requests/${input.id}` };
    },
  },
  comment: {
    effect: "write", requires: ["oauthToken"],
    parse: s => {
      const selected = target(s), text = requireText(s);
      return selected && text ? { ...selected, text } : "name one pull request and write a comment: @bitbucket:comment:workspace/repo!5 <text>";
    },
    async execute({ credentials }, input) {
      const result = await providerJson(api(input, "/comments"), { method: "POST", headers: headers(credentials), json: { content: { raw: input.text } } });
      const pull = result.pullrequest as { id?: unknown } | undefined;
      if (!Number.isSafeInteger(result.id) || Number(result.id) <= 0 || pull?.id !== Number(input.id)) {
        throw new ProviderRequestError(502, "Bitbucket did not confirm the new comment; inspect the pull request before retrying");
      }
      return { summary: `Commented on ${input.repository}!${input.id}`, url: `https://bitbucket.org/${input.repository}/pull-requests/${input.id}` };
    },
  },
};
