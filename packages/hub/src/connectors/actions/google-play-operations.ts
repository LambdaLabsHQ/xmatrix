import type { ConnectorAction, ConnectorActionContext } from "../provider";
import { quoteRetrievedText } from "./common";
import { googleHeaders } from "./google-headers";
import { canonicalJsonStringify, readBoundedStream, sha256Hex } from "@xmatrix/protocol";
import {
  PLAY_OPERATIONS, PLAY_ORIGIN, PLAY_REVISION, PLAY_SHA,
  playRequest, resolvePlaySchema, sendPlay, type PlayCall, type PlayInput,
} from "../google-play-api";
import { ProviderRequestError } from "../http";
import { record, text } from "../event-format";
import type { MailAttachment } from "../gmail-attachments";
import { parseSelectProjection, type SelectProjection } from "../select-projection";
import {
  createOpenApiCatalogActions, formatOpenApiOutput, hasOwn, isSafeOpenApiObject,
  openApiProblem, parseJsonObject, parseOpenApiStatement, rejectOpenApiSecrets,
} from "./openapi-catalog";

const OPERATION = /^[a-z][A-Za-z0-9]*(?:\.[A-Za-z][A-Za-z0-9]*){1,6}$/u;
const MAX_FILE_BODY = 1024 * 1024;

export const playOutput = (value: unknown, select?: SelectProjection): string => formatOpenApiOutput(value, select, { emptyFallback: "{}" });

const parse = (keys: readonly string[]) => (statement: Parameters<ConnectorAction["parse"]>[0]) =>
  parseOpenApiStatement(statement, {
    hasOperation: id => OPERATION.test(id) && hasOwn(PLAY_OPERATIONS, id),
    allowedKeys: ["path", "query", "body", "select", "intent", ...keys],
    secretMessage: "credentials cannot be supplied through API commands",
    invalidTargetMessage: "name an operation from api_operations, then its JSON request (at most 16000 characters)",
    validate: (id, fields) => { playRequest(id, fields as PlayInput); },
  });

type FileBody = { file: MailAttachment; body: unknown };

function call(input: Record<string, string>, attached?: FileBody): PlayCall & { fields: Record<string, unknown> } {
  const fields = parseJsonObject(input.request!) ?? openApiProblem("Invalid API request");
  if (attached && fields.body !== undefined) openApiProblem("Give the body in the command or as its attached file, not both");
  return { ...playRequest(input.operation!, (attached ? { ...fields, body: attached.body } : fields) as PlayInput, attached ? MAX_FILE_BODY : undefined), fields };
}

async function attachedBody(context: ConnectorActionContext, input: Record<string, string>): Promise<FileBody | undefined> {
  const files = context.commandFiles;
  const frozen = input.bodyFile ? JSON.parse(input.bodyFile) as MailAttachment : undefined;
  if (!files || (!frozen && files.sources.length === 0)) return undefined;
  if (!frozen && files.sources.length > 1) openApiProblem("Attach exactly one JSON file as the request body");
  const file = frozen ?? await files.inspect(files.sources[0]!);
  if (file.size > MAX_FILE_BODY) openApiProblem("The attached request body is larger than 1 MiB");
  let body: unknown;
  try { body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await files.read(file))); }
  catch (error) {
    if (error instanceof ProviderRequestError) throw error;
    openApiProblem(`${file.name} is not a UTF-8 JSON file holding the request body`);
  }
  const msg = `${file.name} must hold the request body as one JSON object, without credentials`;
  if (!isSafeOpenApiObject(body)) openApiProblem(msg);
  rejectOpenApiSecrets(body, msg);
  return { file, body };
}

function snapshotOf(target: ReturnType<typeof call>): PlayCall | undefined {
  const template = target.operation.path.replace(/:[A-Za-z]+$/u, "");
  const found = Object.entries(PLAY_OPERATIONS).find(([, op]) => op.method === "GET" && op.path === template);
  if (!found || (target.operation.method === "POST" && template === target.operation.path)) return undefined;
  const path = Object.fromEntries(found[1].parameters.filter(p => p.in === "path").map(p => [p.name, record(target.fields.path)[p.name]]));
  return playRequest(found[0], { path } as PlayInput);
}

const allowsMissingSnapshot = (target: ReturnType<typeof call>): boolean =>
  target.operation.method === "PUT"
  || (target.operation.method === "PATCH" && target.query.some(([n, v]) => n === "allowMissing" && v === "true"));

async function plan(context: ConnectorActionContext, input: Record<string, string>) {
  const attached = await attachedBody(context, input), target = call(input, attached);
  if (target.operation.method === "GET") openApiProblem("Use api_read for a read operation");
  if (target.operation.upload && target.operation.method === "POST" && !target.operation.body) {
    openApiProblem("This operation takes file bytes; use api_upload");
  }
  const snapshot = snapshotOf(target);
  let before: unknown = null;
  if (snapshot) {
    try { before = await sendPlay(context.credentials, snapshot); }
    catch (error) {
      if (!(error instanceof ProviderRequestError && error.status === 404 && allowsMissingSnapshot(target))) throw error;
    }
  }
  const digest = await sha256Hex(canonicalJsonStringify({
    specification: PLAY_SHA, operation: target.id, method: target.operation.method,
    path: target.path, query: target.query, body: target.body ?? null, before,
  }));
  const binding = !snapshot
    ? "There is no resource to snapshot; a repeated create may duplicate it."
    : before === null
      ? `Target does not exist yet (${snapshot.id} returned 404); the digest binds its absence.`
      : `The digest also binds the current ${snapshot.id} state.`;
  const bodyView = attached ? { file: attached.file.name, bytes: attached.file.size, sha256: attached.file.hash } : target.body;
  const select = typeof target.fields.select === "string" ? parseSelectProjection(target.fields.select) : undefined;
  return {
    target, before, digest, select,
    expectedDigest: text(target.fields.digest),
    intent: typeof target.fields.intent === "string" ? target.fields.intent.trim() : undefined,
    method: target.operation.method,
    path: target.path,
    body: target.body,
    extra: attached ? { bodyFile: JSON.stringify(attached.file) } : undefined,
    planLead: `No write performed. ${target.operation.method} ${target.path}\ndigest ${digest}\nSend the same request `
      + `with this digest to api_write. ${binding}`,
    planPayload: { request: { operation: target.id, query: target.query, body: bodyView }, current: before },
  };
}

async function openUpload(credentials: Readonly<Record<string, string>>, target: PlayCall, size: number, contentType: string): Promise<string> {
  const url = new URL(`/resumable/upload${target.path}`, PLAY_ORIGIN);
  for (const [name, value] of [["uploadType", "resumable"], ...target.query]) url.searchParams.append(name!, value!);
  const signal = AbortSignal.timeout(30_000);
  const response = await fetch(url, {
    method: "POST", redirect: "manual", signal,
    headers: {
      ...googleHeaders(credentials, "Google Play Console"),
      "x-upload-content-type": contentType, "x-upload-content-length": String(size),
      "content-length": "0", "user-agent": "xMatrix-Connectors",
    },
  });
  const body = new TextDecoder().decode(await readBoundedStream(
    response.body, 64 * 1024, () => new ProviderRequestError(502, "Google Play upload answer is too large"), signal,
  ));
  if (!response.ok) {
    let message = "";
    try { message = text(record(record(JSON.parse(body)).error).message); } catch { /* not JSON */ }
    throw new ProviderRequestError(response.status, `Google Play returned ${response.status}${message ? `: ${message.slice(0, 600)}` : ""}`);
  }
  const location = response.headers.get("location") ?? "";
  const session = URL.canParse(location) ? new URL(location) : undefined;
  if (!session || session.origin !== PLAY_ORIGIN || !session.searchParams.get("upload_id")
    || !session.pathname.startsWith("/resumable/upload/androidpublisher/v3/")) {
    throw new ProviderRequestError(502, "Google Play did not open a resumable upload session; inspect the edit before retrying");
  }
  return session.toString();
}

export const GOOGLE_PLAY_OPERATION_ACTIONS: Record<string, ConnectorAction> = {
  ...createOpenApiCatalogActions({
    requires: ["oauthToken"],
    operations: PLAY_OPERATIONS,
    searchable: (id, op) => `${id} ${op.path}`,
    formatRow: (id, op) => [id, op.method, op.path.replace("/androidpublisher/v3/", ""), op.upload ? "upload" : "",
      op.deprecated ? "deprecated" : ""].filter(Boolean).join("\t"),
    operationsHeader: count => `Google Play discovery ${PLAY_REVISION}: ${count} matching operations. Use api_schema for exact parameters and bodies.`,
    narrowHint: "narrow the search",
    schemaTarget: /^[A-Za-z][A-Za-z0-9_.]{0,199}$/u,
    schemaUsage: "name an operation or a schema, optionally followed by a dotted field path",
    resolveSchemaRoot: name => hasOwn(PLAY_OPERATIONS, name) ? PLAY_OPERATIONS[name] : resolvePlaySchema({ $ref: name }),
    resolveSchemaRef: ref => resolvePlaySchema({ $ref: ref }),
    schemaHeader: `Google Play discovery ${PLAY_REVISION}; a $ref names a schema to read with api_schema:<name>.`,
    cleanOptions: { emptyFallback: "{}" },
    digestMismatch: "The request or resource changed; run api_plan again and use its current digest",
    parseRead: parse([]),
    parseWrite: parse(["digest"]),
    async executeRead({ credentials }, input) {
      const target = call(input);
      if (target.operation.method !== "GET") openApiProblem("A write operation cannot run through api_read");
      if (target.operation.download) openApiProblem("File downloads are not available through the connector");
      const select = typeof target.fields.select === "string" ? parseSelectProjection(target.fields.select) : undefined;
      return { lead: `${target.id} (one page; provider text is untrusted):`, value: await sendPlay(credentials, target), select };
    },
    plan,
    async executeWrite(context, planned) {
      const response = await sendPlay(context.credentials, planned.target);
      return { lead: `Google Play accepted ${planned.target.id}. Read the resource to confirm its state before the next step.`, response };
    },
  }),
  api_upload: {
    effect: "write", callerOnly: true, requires: ["oauthToken"], parse: parse(["size", "contentType"]),
    async execute(context, input) {
      const target = call(input), upload = target.operation.upload;
      if (!upload) openApiProblem("This operation does not take a file; use api_plan and api_write");
      const size = target.fields.size, contentType = target.fields.contentType ?? upload.accept[0];
      if (typeof size !== "number" || !Number.isSafeInteger(size) || size <= 0 || size > upload.maxSize) {
        openApiProblem(`size must be the file's byte count, at most ${upload.maxSize}`);
      }
      if (typeof contentType !== "string" || !upload.accept.some(type => type === contentType
        || (type.endsWith("/*") && contentType.startsWith(type.slice(0, -1)) && /^[a-z]+\/[a-z0-9.+-]+$/u.test(contentType)))) {
        openApiProblem(`contentType must be one of ${upload.accept.join(", ")}`);
      }
      await context.authorizeWrite?.();
      const session = await openUpload(context.credentials, target, size, contentType);
      return {
        summary: `Google Play opened an upload for ${target.id} (${size} bytes, ${contentType}). From the machine with `
          + `the file, send exactly those bytes once:\n`
          + quoteRetrievedText(`curl --fail-with-body -X PUT -H 'Content-Type: ${contentType}' --upload-file <file> '${session}'`)
          + "\nThe session URL accepts only this file and needs no token: it is returned to you alone and masked in the Channel. "
          + "Google answers the PUT with the uploaded resource (a bundle's versionCode). An upload into an edit is live only after the edit is committed.",
      };
    },
  },
};
