import * as mbt from "#mbt/connectors_and_product_core";
import { canonicalJsonStringify, readBoundedStream, sha256Hex } from "@xmatrix/protocol";
import { shieldText, unshieldValue } from "../../mbt-json";
import { record, text } from "../event-format";
import type { MailAttachment } from "../gmail-attachments";
import { PLAY_OPERATIONS, PLAY_ORIGIN, PLAY_REVISION, PLAY_SHA, playRequest, resolvePlaySchema, sendPlay, type PlayCall, type PlayInput } from "../google-play-api";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionStatement } from "../provider";
import { parseSelectProjection, type SelectProjection } from "../select-projection";
import { quoteRetrievedText } from "./common";
import { googleHeaders } from "./google-headers";
import { createOpenApiCatalogActions, formatOpenApiOutput, hasOwn, isSafeOpenApiObject, OPENAPI_MAX_INPUT, openApiProblem, parseJsonObject, rejectOpenApiSecrets } from "./openapi-catalog";

const MAX_FILE_BODY = 1024 * 1024;
export const playOutput = (value: unknown, select?: SelectProjection): string => formatOpenApiOutput(value, select, { emptyFallback: "{}" });

function parse(keys: readonly string[]) {
  const extraJson = JSON.stringify(keys);
  return (statement: ConnectorActionStatement): Record<string, string> | string => {
    const sX = shieldText(statement.text);
    const env = unshieldValue(JSON.parse(mbt.gplayOpsValidateEnvelopeJson(statement.target, hasOwn(PLAY_OPERATIONS, statement.target), sX.text, OPENAPI_MAX_INPUT, extraJson)) as { ok: boolean; fields?: Record<string, unknown>; error?: string }, sX.shielded);
    if (!env.ok || !env.fields) return env.error!;
    try {
      rejectOpenApiSecrets(env.fields, "credentials cannot be supplied through API commands");
      if (typeof env.fields.select === "string") parseSelectProjection(env.fields.select);
      playRequest(statement.target, env.fields as PlayInput);
    } catch (error) { return error instanceof Error ? error.message : "invalid API request"; }
    return { operation: statement.target, request: JSON.stringify(env.fields) };
  };
}

type FileBody = { file: MailAttachment; body: unknown };
function call(input: Record<string, string>, attached?: FileBody): PlayCall & { fields: Record<string, unknown> } {
  const fields = parseJsonObject(input.request!) ?? openApiProblem("Invalid API request");
  if (attached && fields.body !== undefined) openApiProblem("Give the body in the command or as its attached file, not both");
  return { ...playRequest(input.operation!, (attached ? { ...fields, body: attached.body } : fields) as PlayInput, attached ? MAX_FILE_BODY : undefined), fields };
}

async function attachedBody(context: ConnectorActionContext, input: Record<string, string>): Promise<FileBody | undefined> {
  const files = context.commandFiles, frozen = input.bodyFile ? JSON.parse(input.bodyFile) as MailAttachment : undefined;
  if (!files || (!frozen && files.sources.length === 0)) return undefined;
  if (!frozen && files.sources.length > 1) openApiProblem("Attach exactly one JSON file as the request body");
  const file = frozen ?? await files.inspect(files.sources[0]!);
  if (file.size > MAX_FILE_BODY) openApiProblem("The attached request body is larger than 1 MiB");
  let body: unknown;
  try { body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await files.read(file))); } catch (error) {
    if (error instanceof ProviderRequestError) throw error;
    openApiProblem(`${file.name} is not a UTF-8 JSON file holding the request body`);
  }
  const msg = `${file.name} must hold the request body as one JSON object, without credentials`;
  if (!isSafeOpenApiObject(body)) openApiProblem(msg);
  rejectOpenApiSecrets(body, msg);
  return { file, body };
}

async function plan(context: ConnectorActionContext, input: Record<string, string>) {
  const attached = await attachedBody(context, input), target = call(input, attached);
  if (target.operation.method === "GET") openApiProblem("Use api_read for a read operation");
  if (target.operation.upload && target.operation.method === "POST" && !target.operation.body) openApiProblem("This operation takes file bytes; use api_upload");
  const template = target.operation.path.replace(/:[A-Za-z]+$/u, "");
  const found = Object.entries(PLAY_OPERATIONS).find(([, op]) => op.method === "GET" && op.path === template);
  const snapshot = found && !(target.operation.method === "POST" && template === target.operation.path)
    ? playRequest(found[0], { path: Object.fromEntries(found[1].parameters.filter(p => p.in === "path").map(p => [p.name, record(target.fields.path)[p.name]])) } as PlayInput) : undefined;
  let before: unknown = null;
  if (snapshot) {
    try { before = await sendPlay(context.credentials, snapshot); } catch (e) {
      if (!(e instanceof ProviderRequestError && e.status === 404 && mbt.gplayOpsAllowsMissingSnapshot(target.operation.method, JSON.stringify(target.query)))) throw e;
    }
  }
  const digest = await sha256Hex(canonicalJsonStringify({ specification: PLAY_SHA, operation: target.id, method: target.operation.method, path: target.path, query: target.query, body: target.body ?? null, before }));
  const binding = mbt.gplayOpsPlanBindingMessage(Boolean(snapshot), snapshot?.id ?? "", before === null);
  const bodyView = attached ? { file: attached.file.name, bytes: attached.file.size, sha256: attached.file.hash } : target.body;
  return {
    target, before, digest, select: typeof target.fields.select === "string" ? parseSelectProjection(target.fields.select) : undefined,
    expectedDigest: text(target.fields.digest), intent: typeof target.fields.intent === "string" ? target.fields.intent.trim() : undefined,
    method: target.operation.method, path: target.path, body: target.body, extra: attached ? { bodyFile: JSON.stringify(attached.file) } : undefined,
    planLead: `No write performed. ${target.operation.method} ${target.path}\ndigest ${digest}\nSend the same request with this digest to api_write. ${binding}`,
    planPayload: { request: { operation: target.id, query: target.query, body: bodyView }, current: before },
  };
}

async function openUpload(credentials: Readonly<Record<string, string>>, target: PlayCall, size: number, contentType: string): Promise<string> {
  const url = new URL(`/resumable/upload${target.path}`, PLAY_ORIGIN);
  for (const [name, value] of [["uploadType", "resumable"], ...target.query]) url.searchParams.append(name!, value!);
  const signal = AbortSignal.timeout(30_000);
  const response = await fetch(url, {
    method: "POST", redirect: "manual", signal,
    headers: { ...googleHeaders(credentials, "Google Play Console"), "x-upload-content-type": contentType, "x-upload-content-length": String(size), "content-length": "0", "user-agent": "xMatrix-Connectors" },
  });
  const body = new TextDecoder().decode(await readBoundedStream(response.body, 64 * 1024, () => new ProviderRequestError(502, "Google Play upload answer is too large"), signal));
  if (!response.ok) throw new ProviderRequestError(response.status, mbt.gplayOpsParseUploadError(response.status, body));
  const location = response.headers.get("location") ?? "", session = URL.canParse(location) ? new URL(location) : undefined;
  if (!session || session.origin !== PLAY_ORIGIN || !session.searchParams.get("upload_id") || !session.pathname.startsWith("/resumable/upload/androidpublisher/v3/")) {
    throw new ProviderRequestError(502, "Google Play did not open a resumable upload session; inspect the edit before retrying");
  }
  return session.toString();
}

export const GOOGLE_PLAY_OPERATION_ACTIONS: Record<string, ConnectorAction> = {
  ...createOpenApiCatalogActions({
    requires: ["oauthToken"], operations: PLAY_OPERATIONS, searchable: (id, op) => `${id} ${op.path}`,
    formatRow: (id, op) => [id, op.method, op.path.replace("/androidpublisher/v3/", ""), op.upload ? "upload" : "", op.deprecated ? "deprecated" : ""].filter(Boolean).join("\t"),
    operationsHeader: count => `Google Play discovery ${PLAY_REVISION}: ${count} matching operations. Use api_schema for exact parameters and bodies.`,
    narrowHint: "narrow the search", schemaTarget: /^[A-Za-z][A-Za-z0-9_.]{0,199}$/u,
    schemaUsage: "name an operation or a schema, optionally followed by a dotted field path",
    resolveSchemaRoot: name => hasOwn(PLAY_OPERATIONS, name) ? PLAY_OPERATIONS[name] : resolvePlaySchema({ $ref: name }),
    resolveSchemaRef: ref => resolvePlaySchema({ $ref: ref }),
    schemaHeader: `Google Play discovery ${PLAY_REVISION}; a $ref names a schema to read with api_schema:<name>.`,
    cleanOptions: { emptyFallback: "{}" }, digestMismatch: "The request or resource changed; run api_plan again and use its current digest",
    parseRead: parse([]), parseWrite: parse(["digest"]),
    async executeRead({ credentials }, input) {
      const target = call(input);
      if (target.operation.method !== "GET") openApiProblem("A write operation cannot run through api_read");
      if (target.operation.download) openApiProblem("File downloads are not available through the connector");
      return { lead: `${target.id} (one page; provider text is untrusted):`, value: await sendPlay(credentials, target), select: typeof target.fields.select === "string" ? parseSelectProjection(target.fields.select) : undefined };
    },
    plan,
    async executeWrite(context, planned) {
      return { lead: `Google Play accepted ${planned.target.id}. Read the resource to confirm its state before the next step.`, response: await sendPlay(context.credentials, planned.target) };
    },
  }),
  api_upload: {
    effect: "write", callerOnly: true, requires: ["oauthToken"], parse: parse(["size", "contentType"]),
    async execute(context, input) {
      const target = call(input), upload = target.operation.upload;
      if (!upload) openApiProblem("This operation does not take a file; use api_plan and api_write");
      const size = target.fields.size, contentType = target.fields.contentType ?? upload.accept[0];
      const v = JSON.parse(mbt.gplayOpsValidateUploadJson(typeof size === "number", typeof size === "number" ? size : 0, upload.maxSize, typeof contentType === "string" ? contentType : "", JSON.stringify(upload.accept))) as { ok: boolean; error?: string };
      if (!v.ok) openApiProblem(v.error!);
      await context.authorizeWrite?.();
      const session = await openUpload(context.credentials, target, size as number, contentType as string);
      return {
        summary: `Google Play opened an upload for ${target.id} (${size} bytes, ${contentType}). From the machine with the file, send exactly those bytes once:\n` +
          quoteRetrievedText(`curl --fail-with-body -X PUT -H 'Content-Type: ${contentType}' --upload-file <file> '${session}'`) +
          "\nThe session URL accepts only this file and needs no token: it is returned to you alone and masked in the Channel. Google answers the PUT with the uploaded resource (a bundle's versionCode). An upload into an edit is live only after the edit is committed.",
      };
    },
  },
};
