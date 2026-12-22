import {
  appStoreConnect,
  appleResource,
  ascAction,
  ascCreate,
  ascData,
  ascPatch,
  relation,
  type AppleResource,
  type AppStoreConnectApi,
} from "../app-store-connect-api";
import { record, text } from "../event-format";
import { isPublicHttpsUrl, ProviderRequestError } from "../http";
import type { ConnectorAction } from "../provider";
import { appAction, appVersionBuild, bundleId, namedBuild } from "./app-store-connect";
import { asRecordList, quoteRetrievedText } from "./common";
import { cell } from "./google-report";

const FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9 ._()+-]{0,199}$/u;
const RESOURCE_ID = /^[A-Za-z0-9._-]{1,128}$/u;
const MAX_FILE_BYTES = 8 * 1024 ** 3;
const MAX_PLAN_CHARACTERS = 10_000;
const BUILD_UTI: Readonly<Record<string, string>> = { ".ipa": "com.apple.ipa", ".pkg": "com.apple.pkg" };
const UPLOADS: Readonly<Record<string, { root: string; what: string; next: string }>> = {
  build: { root: "/v1/buildUploads", what: "build upload",
    next: "Apple now processes the build: a subscribed channel hears when it finishes, and build_uploads shows what Apple found." },
  image: { root: "/v1/appAssetLibraryImages", what: "image",
    next: "Apple now processes the image; once read_upload shows PREPARE_FOR_SUBMISSION, place it with set_screenshots." },
};
const FILE_TYPES: ReadonlySet<string> = new Set(["buildUploadFiles", "appAssetLibraryImages"]);

export function fileRef(words: string[]): { fileName: string; fileSize: string } | undefined {
  const size = words.at(-1) ?? "", fileName = words.slice(0, -1).join(" ");
  return FILE_NAME.test(fileName) && /^[1-9]\d{0,12}$/u.test(size) && Number(size) <= MAX_FILE_BYTES ? { fileName, fileSize: size } : undefined;
}

export function uploadPlan(resource: AppleResource, from = 1): { lines: string[]; total: number; next?: number } {
  const operations = asRecordList(resource.attributes.uploadOperations), lines: string[] = [];
  let size = 0;
  for (let part = Math.max(from, 1); part <= operations.length; part += 1) {
    const op = operations[part - 1]!, headers = asRecordList(op.requestHeaders);
    const offset = Number(op.offset), length = Number(op.length), url = text(op.url);
    if (!URL.canParse(url) || !isPublicHttpsUrl(new URL(url)) || /\s/u.test(url) || !/^[A-Z]{3,6}$/u.test(text(op.method))
      || !Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(length) || length <= 0
      || headers.some(h => !/^[A-Za-z0-9-]{1,64}$/u.test(text(h.name)) || /[\r\n]/u.test(text(h.value)) || text(h.value).length > 1_000)) {
      throw new ProviderRequestError(502, "App Store Connect returned an upload part this connector cannot describe safely");
    }
    const line = JSON.stringify({ part, method: text(op.method), url, offset, length,
      headers: Object.fromEntries(headers.map(h => [text(h.name), text(h.value)])) });
    if (lines.length && size + line.length > MAX_PLAN_CHARACTERS) return { lines, total: operations.length, next: part };
    lines.push(line);
    size += line.length;
  }
  return { lines, total: operations.length };
}

export function planText(kind: string, id: string, file: AppleResource, from = 1): string {
  const plan = uploadPlan(file, from);
  if (!plan.total) return `Apple lists no parts left to upload for this ${UPLOADS[kind]!.what}.`;
  return `Send each part's bytes (offset and length are in bytes) with its method, URL and headers, and no Authorization header; `
    + `then run @appstoreconnect:commit_upload:${id} ${kind}. The URLs expire and are for this file only.\n` + quoteRetrievedText(plan.lines.join("\n"))
    + (plan.next ? `\nParts ${plan.next}-${plan.total} are not shown; run @appstoreconnect:read_upload:${id} ${kind} ${plan.next}.` : "");
}

function uploadRef(statement: { target: string; text: string }, extra: (words: string[]) => Record<string, string> | undefined): Record<string, string> | string {
  const [kind = "", ...rest] = statement.text.trim().split(/\s+/u).filter(Boolean), more = extra(rest);
  return RESOURCE_ID.test(statement.target) && Object.hasOwn(UPLOADS, kind) && more
    ? { id: statement.target, kind, ...more }
    : `name the upload's id and what it is (${Object.keys(UPLOADS).join(" or ")}): <id> <${Object.keys(UPLOADS).join("|")}>`;
}

async function uploadFile(api: AppStoreConnectApi, kind: string, id: string): Promise<{ upload: AppleResource; file: AppleResource }> {
  const root = `${UPLOADS[kind]!.root}/${encodeURIComponent(id)}`, upload = appleResource((await api.request(root)).data);
  const file = kind === "build" ? (await api.listComplete(`${root}/buildUploadFiles`,
    { limit: "10" })).rows.find(r => r.attributes.assetType === "ASSET") : upload;
  if (!upload || !file || !FILE_TYPES.has(file.type)) throw new ProviderRequestError(404, `App Store Connect has no ${UPLOADS[kind]!.what} ${id} with a file to upload`);
  return { upload, file };
}

function stateLines(state: unknown): string[] {
  const value = record(state);
  const details = (k: string) => asRecordList(value[k]).map(d => `  ${k.slice(0, -1)} ${cell(d.code)}: ${cell(d.description)}`);
  return [cell(value.state) || "UNKNOWN", ...details("errors"), ...details("warnings"), ...details("infos")];
}

function uploadState(resource: AppleResource | undefined): string[] {
  const attr = resource?.attributes ?? {};
  if (record(attr.assetDeliveryState).state) return stateLines(attr.assetDeliveryState);
  const size = record(attr.imageAsset);
  return [...stateLines({ state: attr.state, infos: attr.stateDetails }),
    ...(size.width && size.height ? [`  size ${cell(size.width)}x${cell(size.height)}`] : [])];
}

export const APP_STORE_CONNECT_UPLOAD_ACTIONS: Record<string, ConnectorAction> = {
  upload_build: appAction("write", statement => {
    const parsed = appVersionBuild(statement), file = parsed && fileRef(parsed.rest);
    const uti = file && BUILD_UTI[file.fileName.slice(file.fileName.lastIndexOf(".")).toLowerCase()];
    return parsed && file && uti
      ? { app: parsed.app, platform: parsed.platform, version: parsed.version, build: parsed.build, ...file, uti }
      : "name an app, the version and build number inside the file, the .ipa or .pkg file's name and its size in bytes: <com.example.app> <1.2.0> <412> <App.ipa> <48211034>";
  }, async ({ api, app, input }) => {
    const upload = ascData(await ascCreate(api, "buildUploads", {
      attributes: { cfBundleShortVersionString: input.version, cfBundleVersion: input.build, platform: input.platform },
      relationships: { app: relation("apps", app.id) },
    }), "App Store Connect did not return the build upload");
    const file = ascData(await ascCreate(api, "buildUploadFiles", {
      attributes: { assetType: "ASSET", fileName: input.fileName, fileSize: Number(input.fileSize), uti: input.uti },
      relationships: { buildUpload: relation("buildUploads", upload.id) },
    }), "App Store Connect did not return the build file reservation");
    return `Reserved build upload ${upload.id}: build ${input.build} (${input.version}) of ${input.app}, file `
      + `${input.fileName}. ${planText("build", upload.id, file)}`;
  }),
  read_upload: ascAction("read",
    statement => uploadRef(statement, w => w.length === 0 ? { from: "1" } : w.length === 1 && /^[1-9]\d{0,4}$/u.test(w[0]!) ? { from: w[0]! } : undefined),
    async ({ credentials }, input) => {
      const { upload, file } = await uploadFile(appStoreConnect(credentials), input.kind!, input.id!);
      const lines = upload === file ? uploadState(file) : [...stateLines(upload.attributes.state), `file ${uploadState(file).join("\n")}`];
      return { summary: `The ${UPLOADS[input.kind!]!.what} is ${quoteRetrievedText(lines.join("\n"))}\n${planText(input.kind!, input.id!, file, Number(input.from))}` };
    }),
  commit_upload: ascAction("write", statement => uploadRef(statement, w => w.length === 0 ? {} : undefined), async ({ credentials }, input) => {
    const api = appStoreConnect(credentials), { file } = await uploadFile(api, input.kind!, input.id!);
    const committed = appleResource((await ascPatch(api, file.type, file.id, { attributes: { uploaded: true } })).data);
    return { summary: `Committed the ${UPLOADS[input.kind!]!.what}; Apple reports ${uploadState(committed)[0]}. ${UPLOADS[input.kind!]!.next}` };
  }),
  delete_upload: ascAction("write", statement => uploadRef(statement, w => w.length === 0 ? {} : undefined), async ({ credentials }, input) => {
    await appStoreConnect(credentials).request(`${UPLOADS[input.kind!]!.root}/${encodeURIComponent(input.id!)}`, { method: "DELETE" });
    return { summary: `Deleted the ${UPLOADS[input.kind!]!.what} ${input.id}. Apple refuses this for an image that is `
      + `still placed, and for a build it has accepted.` };
  }),
  build_uploads: appAction("read", statement => {
    const app = bundleId(statement.target), build = statement.text.trim();
    return app && (!build || /^\d[\d.]{0,17}$/u.test(build)) ? { app, build } : "name an app, and optionally one build number: <com.example.app> [<412>]";
  }, async ({ api, app, input }) => {
    const { rows } = await api.listPreview(`/v1/apps/${encodeURIComponent(app.id)}/buildUploads`, {
      sort: "-uploadedDate", limit: "5", "fields[buildUploads]": "cfBundleShortVersionString,cfBundleVersion,createdDate,state,platform,uploadedDate",
      ...(input.build ? { "filter[cfBundleVersion]": input.build } : {}),
    }, 1);
    const lines = rows.flatMap(u => {
      const [state = "UNKNOWN", ...details] = stateLines(u.attributes.state);
      return [
        [
          u.id, cell(u.attributes.platform), cell(u.attributes.cfBundleShortVersionString),
          cell(u.attributes.cfBundleVersion), state, text(u.attributes.uploadedDate || u.attributes.createdDate).slice(0, 16),
        ].join("\t"),
        ...details,
      ];
    });
    return `Newest build uploads of ${input.app}${input.build ? `, build ${input.build}` : ""}; Apple's findings are untrusted text:\n`
      + quoteRetrievedText(lines.length ? ["upload id\tplatform\tversion\tbuild\tstate\twhen", ...lines].join("\n") : "(no build uploads)");
  }),
  declare_encryption: appAction("write", statement => {
    const parsed = appVersionBuild(statement);
    const answer = parsed?.rest.length === 1 ? { exempt: "false", non_exempt: "true" }[parsed.rest[0]!.toLowerCase()] : undefined;
    return parsed && answer
      ? { app: parsed.app, platform: parsed.platform, version: parsed.version, build: parsed.build, uses: answer }
      : "name an app, a version, a build number and the export compliance answer: <com.example.app> <1.2.0> <412> exempt|non_exempt";
  }, async ({ api, app, input }) => {
    const build = await namedBuild(api, app.id, input);
    await ascPatch(api, "builds", build.id, { attributes: { usesNonExemptEncryption: input.uses === "true" } });
    return input.uses === "true"
      ? `Declared that build ${input.build} of ${input.app} uses non-exempt encryption; Apple asks for the encryption documentation in App Store Connect.`
      : `Declared that build ${input.build} of ${input.app} uses no non-exempt encryption.`;
  }),
};
