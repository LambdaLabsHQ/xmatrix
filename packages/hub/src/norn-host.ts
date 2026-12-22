import {
  collectAstModuleRefsJson, collectSpaceLibrariesJson, compactNornSeenEventsJson, delegationRefusalStr,
  extractBodyBulletLinesJson, finalizeNornFactBlocksJson, finalizeNornLibBlocksJson, finalizeNornRunBlocksJson,
  formatNornReplyTextJson, formatNornReplyValueStr, isAgentHolder, isInstanceHolder, isNornStreamJson, isPersonHolder,
  matchesAppStreamJson, matchesEventsStreamJson, matchesGithubStreamJson, nornActionAnswerJson, nornAppRefusalStr,
  nornAskingOtherwiseJson, nornBlockSource as mbtNornBlockSource, nornDeliveryJson, nornEndBodyStr,
  nornEndDeliveryJson, nornHarnessQuestionBuildJson, nornHarnessQuestionPromptJson, nornHostInterface,
  nornOutcomeTextStr, nornPageEndJson, nornPersonBodyJson, nornProgramsInJson, nornQuestionBuildJson,
  nornRequestCardJson, nornRequestResolutionJson, nornRequestWordsJson, nornStepAbandonedReason,
  nornStepExtractV2CarryoverJson, nornStepPlanBranchesJson, pageFactsKeyJson, plainResultStr,
  reservedNornLibraryNames, resolveProgramLibrariesJson, summonConditionsJson,
} from "#mbt/norn_core";
import {
  nornBlockTagStr, nornClassifyReadAnswer, nornFormatDiagnosticsStr, nornGuardRunningBlocksPlanJson,
  nornNormalizeOptionObjJson, nornPassesUndeliverableReason, nornStepFinalizeWriteJson, nornStepPlanDrainingJson,
} from "#mbt/runtime_and_do_core";
import { nornBrokeHandoffGate, nornQuestionAskGate } from "@xmatrix/core-mbt";
import {
  APP_CONNECTOR_PROVIDER_MANIFESTS, inferSelectedValuesFromAnswer, isSupportedNornEdition, MAX_MESSAGE_NORN_PROGRAMS, NORN_HARNESS_PREFIX,
  nornFactsBlock, nornLibBlock, nornRunBlock, parseHarnessCapabilityMentions, parseMarkdown, parseNornCardPresentation,
  parseNornFormAnswers, parseNornRequestOptionShorthand, requestReferenceToken, serializeNornCardPresentation, utf8ByteLength,
  type NornRequestCardMetadata, type NornRequestCardPresentation, type NornRequestFormQuestion, type NornRequestHarnessBridge,
  type NornRequestOption, type NornRequestResolution,
} from "@xmatrix/protocol";
import { NORN_HANDED_ON_REASON, NORN_REMOVED_FROM_PAGE, type NornProgramState, type NornProgramWrite, type NornStep } from "@xmatrix/db";
import {
  checkSource, diffProgramUpgrade, elaborate, hostSources, manifestEventForm, pinProgramDefinitions, readInterface, readLibrary,
  type Library, type ProgramPin, type UpgradeDiff,
} from "./vendor/norn/frontend/check/index";
import { NORN_STD, NORN_STD_LEGACY_V1, NORN_STD_LEGACY_V2 } from "./vendor/norn/std";
import { parse } from "./vendor/norn/frontend/parser";
import { compile, type Code } from "./vendor/norn/runtime/code";
import { checkFacts } from "./vendor/norn/runtime/facts";
import { start } from "./vendor/norn/runtime/machine";
import {
  delegate, deliverEvent, emptyLedger, evaluate, hold, holdKind, holdKindKey, migrateLedger, occur, preparedAction, previewEdit, reclaim, settle, settleDue, stop, take, verifyMigration,
  type CloudEventInput, type Delegation, type EditPreview, type Ledger, type LedgerRequest, type MigrationReport, type MigrationResult,
  type MigrationStep, type Pass, type PassOptions, type Reply,
} from "./vendor/norn/runtime/ledger";
import { eventKey, show, text, type Value } from "./vendor/norn/runtime/value";
import { BUILTIN_NORN_LIBRARY_SOURCES, loadBuiltinNornLibraries, nornConnectorActionSpecs, NORN_CONNECTOR_EVENT_MANIFESTS } from "./norn-libraries";
import { nornBranchConversationId, type NornBranchChannel } from "./norn-branches";
import { shieldJson, unshieldValue } from "./mbt-json";

const APP_DISPLAY_NAMES: Record<string, string> = Object.fromEntries(APP_CONNECTOR_PROVIDER_MANIFESTS.map(m => [m.id, m.name]));
const appName = (app: string): string => APP_DISPLAY_NAMES[app] ?? app;

export interface NornBlock { name: string; source: string; edition?: string; problem?: string }
export interface NornLibBlock { name: string; source: string; edition?: string; problem?: string }
export interface NornFactBlock { typeName: string; source: string; edition?: string; problem?: string }
export interface SpaceLibraryCatalog { libraries: Record<string, string>; problems: Record<string, string> }
export interface NornEditGuardViolation { name: string; reason: "removed" | "broken"; detail: string }
export interface NornMessageBlock extends NornBlock { index: number }
export type NornAppRequest = LedgerRequest & { action: NonNullable<LedgerRequest["action"]> };
export type NornRequestCard = NornRequestCardMetadata;
export interface NornAsking { asker: string | null; otherwise: string | null; presentation?: NornRequestCardPresentation }
export type NornCardHolder = string | { kind: "person"; userId: string } | { kind: "agent"; instanceId?: string | null };
export interface NornQuestion {
  verb: "ask" | "confirm" | "choose"; who: string; question: string; options?: (string | NornRequestOption)[];
  richOptions?: NornRequestOption[]; header?: string; multiple?: boolean; allowOther?: boolean;
  suggestions?: string[]; by?: string; otherwise?: string;
}
export interface NornPassResult {
  status: "running" | "completed" | "failed"; refusal?: string; returnedTo?: string;
  branches?: NornBranchChannel[]; wakeChannels?: string[]; holding?: string[]; settledReply?: Reply;
}
export interface NornHoldUpdate { source: string; typeName: string; id: string; value: Value | null; notify?: boolean }
export type NornAct =
  | { requestId: string; epoch: number; reply: Reply | { typed: string }; formAnswers?: Record<string, string[]> }
  | { requestId: string; epoch: number; delegateTo: string; reason?: string }
  | { requestId: string; reclaim: true };
export type NornStream = Extract<Value, { type: "source" }>;

function parseTopLevelCodeBlocks<T extends Record<string, unknown>>(body: string, parser: (info: string) => T | null): Array<T & { source: string }> {
  const root = parseMarkdown(body) as { children?: { type?: string; lang?: string | null; meta?: string | null; value?: string }[] };
  return (root.children ?? []).flatMap(node => {
    const block = node.type === "code" ? parser([node.lang, node.meta].filter(Boolean).join(" ")) : null;
    return block ? [{ ...block, source: node.value ?? "" }] : [];
  });
}

function callJson<T>(input: unknown, fn: (json: string) => string): T {
  const { json, shielded } = shieldJson(input);
  return unshieldValue(JSON.parse(fn(json)) as T, shielded);
}

function callStr(input: unknown, fn: (json: string) => string): string {
  const { json, shielded } = shieldJson(input);
  return unshieldValue(fn(json), shielded);
}

export const nornLibBlocks = (body: string): NornLibBlock[] => callJson(parseTopLevelCodeBlocks(body, nornLibBlock), finalizeNornLibBlocksJson);
export const nornFactBlocks = (body: string): NornFactBlock[] => callJson(parseTopLevelCodeBlocks(body, nornFactsBlock), finalizeNornFactBlocksJson);
export const nornBlocks = (body: string): NornBlock[] => callJson(parseTopLevelCodeBlocks(body, nornRunBlock), finalizeNornRunBlocksJson);
export const pageFactsKey = (body: string): string => pageFactsKeyJson(shieldJson(nornFactBlocks(body)).json);
export const RESERVED_NORN_LIBRARY_NAMES: ReadonlySet<string> = new Set(reservedNornLibraryNames());
export const NORN_HOST_INTERFACE: string = nornHostInterface();
export const NORN_SEEN_EVENTS_TTL_MS = 24 * 60 * 60 * 1_000;
export const NORN_SEEN_EVENTS_MAX_KEYS = 2_048;

const HOST = readInterface(NORN_HOST_INTERFACE, "xmatrix.norn");
const SOURCES = hostSources(HOST);
const STD = readLibrary(NORN_STD, "std.norn", HOST);
const STD_LEGACY_V2 = readLibrary(NORN_STD_LEGACY_V2, "std.norn", HOST, { legacyKey: true });
const STD_LEGACY_V1 = readLibrary(NORN_STD_LEGACY_V1, "std.norn", HOST, { legacyKey: true });
const BUILTIN_LIBRARIES = loadBuiltinNornLibraries(HOST);
const MAX_DELIVERY_BYTES = 60 * 1024;
const NORN_RECHECK_MS = 5 * 60_000;

export function checkPageFactBlock(block: NornFactBlock, spaceCatalog?: SpaceLibraryCatalog): { ok: true; value: Value } | { ok: false; problem: string } {
  if (block.problem) return { ok: false, problem: block.problem };
  const seedNames = referencedLibraryNames(`let _fact: ${block.typeName} = (\n${block.source}\n)\n`);
  const dot = block.typeName.indexOf(".");
  if (dot > 0) seedNames.add(block.typeName.slice(0, dot));
  const loaded = loadProgramLibraries(spaceCatalog?.libraries, undefined, { seedNames, libraryProblems: spaceCatalog?.problems });
  if (loaded.refusal) return { ok: false, problem: loaded.refusal };
  const checked = checkFacts(block.source, block.typeName, { host: HOST, std: STD, libraries: loaded.libraries });
  return checked.ok ? { ok: true, value: checked.value } : { ok: false, problem: checked.diagnostics.map(d => d.message).join("\n") };
}

export function pageSpaceLibraries(body: string): Record<string, string> {
  const libs: Record<string, string> = {};
  for (const b of nornLibBlocks(body)) if (!b.problem && b.name) libs[b.name] = b.source;
  return libs;
}

export function collectSpaceLibraries(pages: ReadonlyArray<{ pageId: string; title?: string; body: string }>, override?: { pageId: string; body: string }): SpaceLibraryCatalog {
  const p = shieldJson(pages.map(pg => ({ pageId: pg.pageId, blocks: nornLibBlocks(pg.body) }))), o = shieldJson(override ? nornLibBlocks(override.body) : []);
  return unshieldValue(JSON.parse(collectSpaceLibrariesJson(p.json, override !== undefined, override?.pageId ?? "", o.json)) as SpaceLibraryCatalog, p.shielded || o.shielded);
}

export function referencedLibraryNames(source: string): Set<string> {
  const parsed = parse(source);
  return parsed.ok ? new Set(JSON.parse(collectAstModuleRefsJson(shieldJson(parsed.program).json)) as string[]) : new Set();
}

export function resolveProgramLibraries(source: string, catalog: Readonly<Record<string, string>>, problems?: Readonly<Record<string, string>>, seedNames?: Iterable<string>): { libraries: Record<string, string>; order: string[] } | { refusal: string } {
  const roots = seedNames ? [...seedNames] : [...referencedLibraryNames(source)];
  const catalogRefs = Object.fromEntries(Object.entries(catalog).map(([n, s]) => [n, [...referencedLibraryNames(s)]]));
  const c = shieldJson(catalog);
  return unshieldValue(JSON.parse(resolveProgramLibrariesJson(JSON.stringify(roots), c.json, JSON.stringify(catalogRefs), JSON.stringify(problems ?? {}))) as { libraries: Record<string, string>; order: string[] } | { refusal: string }, c.shielded);
}

export function selectReferencedLibraries(source: string, catalog: Readonly<Record<string, string>>): Record<string, string> {
  const resolved = resolveProgramLibraries(source, catalog);
  return "refusal" in resolved ? {} : resolved.libraries;
}

export function nornBlockProblem(block: NornBlock, libraries?: Readonly<Record<string, string>>, libraryProblems?: Readonly<Record<string, string>>): string | undefined {
  if (block.problem) return block.problem;
  const checked = checkNornProgram(block.source, libraries || libraryProblems ? { libraries, libraryProblems } : undefined);
  return "refusal" in checked ? checked.refusal : undefined;
}

const librariesKey = (libs: Readonly<Record<string, string>>): string => JSON.stringify(Object.entries(libs).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

export function guardRunningNornBlocks(
  current: string, target: string, runningPrograms: ReadonlyArray<{ name: string }>,
  options?: { removePrograms?: ReadonlySet<string>; extraLibraries?: Readonly<Record<string, string>> },
): NornEditGuardViolation[] {
  if (!runningPrograms.length) return [];
  const currentLibs = { ...options?.extraLibraries, ...pageSpaceLibraries(current) }, targetLibs = { ...options?.extraLibraries, ...pageSpaceLibraries(target) };
  const currentLibOpts = Object.keys(currentLibs).length ? { libraries: currentLibs } : undefined;
  const targetLibOpts = Object.keys(targetLibs).length ? { libraries: targetLibs } : undefined;
  const targetBlocks = nornBlocks(target).map(b => ({ ...b, unsupportedEdition: b.edition !== undefined && !isSupportedNornEdition(b.edition) }));
  const steps = JSON.parse(nornGuardRunningBlocksPlanJson(
    shieldJson(nornBlocks(current)).json, shieldJson(targetBlocks).json,
    JSON.stringify(runningPrograms.map(p => p.name)), JSON.stringify([...(options?.removePrograms ?? [])]), librariesKey(currentLibs) !== librariesKey(targetLibs),
  )) as Array<{ kind: "violation"; name: string; reason: "removed" | "broken"; detail: string } | { kind: "check"; name: string; beforeSource: string; afterSource: string; beforeProblem?: string }>;
  const violations: NornEditGuardViolation[] = [];
  for (const step of steps) {
    if (step.kind === "violation") { violations.push({ name: step.name, reason: step.reason, detail: step.detail }); continue; }
    const afterChecked = checkNornProgram(step.afterSource, targetLibOpts);
    if (!("refusal" in afterChecked)) continue;
    const beforeChecked = step.beforeProblem ? { refusal: step.beforeProblem } : checkNornProgram(step.beforeSource, currentLibOpts);
    if (!("refusal" in beforeChecked)) violations.push({ name: step.name, reason: "broken", detail: afterChecked.refusal });
  }
  return violations;
}

export function nornProgramsIn(body: string): NornMessageBlock[] | { refusal: string } | undefined {
  return callJson<NornMessageBlock[] | { refusal: string } | null>(parseTopLevelCodeBlocks(body, nornRunBlock), (j) => nornProgramsInJson(j, MAX_MESSAGE_NORN_PROGRAMS)) ?? undefined;
}

function loadProgramLibraries(
  extra?: Readonly<Record<string, string>>, pinnedBuiltins?: Readonly<Record<string, string>>,
  options?: { source?: string; libraryProblems?: Readonly<Record<string, string>>; seedNames?: Iterable<string>; legacyKey?: boolean },
): { libraries: Record<string, Library>; refusal?: string } {
  const libraries: Record<string, Library> = { ...BUILTIN_LIBRARIES };
  for (const [name, source] of Object.entries(pinnedBuiltins ?? {})) {
    const lib = readLibrary(source, `${name}.norn`, HOST, { name, ...(options?.legacyKey ? { legacyKey: true } : {}) });
    if (lib.ok) libraries[name] = lib;
  }
  let orderedEntries: Array<[string, string]>;
  if ((extra || options?.libraryProblems) && (options?.source !== undefined || options?.seedNames !== undefined)) {
    const resolved = resolveProgramLibraries(options.source ?? "", extra ?? {}, options.libraryProblems, options.seedNames);
    if ("refusal" in resolved) return { libraries, refusal: resolved.refusal };
    orderedEntries = resolved.order.map(name => [name, resolved.libraries[name]!]);
  } else orderedEntries = Object.entries(extra ?? {});
  for (const [name, source] of orderedEntries) {
    const lib = readLibrary(source, `${name}.norn`, HOST, { name, libraries, ...(options?.legacyKey ? { legacyKey: true } : {}) });
    const refusal = !lib.ok || lib.diagnostics.some(d => d.severity === "error") ? nornFormatDiagnosticsStr(`Library ${name}: `, shieldJson(lib.diagnostics).json) : "";
    if (!lib.ok || refusal) return { libraries, refusal: refusal || `Library ${name}: ` };
    libraries[name] = lib;
  }
  return { libraries };
}

type Checked = { code: Code; targets: string[]; libraries: Readonly<Record<string, Library>> } | { refusal: string };
export function checkNornProgram(
  source: string,
  options?: { libraries?: Readonly<Record<string, string>>; libraryProblems?: Readonly<Record<string, string>>; pinnedBuiltins?: Readonly<Record<string, string>>; stdSource?: string; legacyStd?: boolean | "v1" | "v2"; legacyKey?: boolean },
): Checked {
  const legacyKey = Boolean(options?.legacyKey || options?.legacyStd);
  const loaded = loadProgramLibraries(options?.libraries, options?.pinnedBuiltins, { source, libraryProblems: options?.libraryProblems, legacyKey });
  if (loaded.refusal) return { refusal: loaded.refusal };
  const checkWithStd = (stdLib: Library): Checked => {
    const checked = checkSource(source, { host: HOST, std: stdLib, libraries: loaded.libraries, manifests: NORN_CONNECTOR_EVENT_MANIFESTS, ...(legacyKey ? { legacyKey: true } : {}) });
    if (!checked.ok || !checked.program || checked.diagnostics.some(d => d.severity === "error")) return { refusal: nornFormatDiagnosticsStr("", shieldJson(checked.diagnostics).json) };
    const libraryPrograms = Object.fromEntries(Object.entries(loaded.libraries).map(([n, lib]) => [n, lib.program]));
    return {
      code: compile(elaborate(checked.program, checked.reports), { std: stdLib.program, libraries: libraryPrograms, sources: SOURCES }),
      targets: [...new Set((checked.effects ?? []).flatMap(e => e.targets))].sort(), libraries: loaded.libraries,
    };
  };
  if (options?.stdSource) {
    return checkWithStd(options.stdSource === NORN_STD ? STD : options.stdSource === NORN_STD_LEGACY_V2 ? STD_LEGACY_V2 : options.stdSource === NORN_STD_LEGACY_V1 ? STD_LEGACY_V1 : readLibrary(options.stdSource, "std.norn", HOST, { legacyKey }));
  }
  if (options?.legacyStd) { const res = checkWithStd(options.legacyStd === "v2" ? STD_LEGACY_V2 : STD_LEGACY_V1); if (!("refusal" in res)) return res; }
  return checkWithStd(STD);
}

export function pinNornProgram(source: string, spaceLibraries?: Readonly<Record<string, string>>, libraryProblems?: Readonly<Record<string, string>>): ProgramPin | { refusal: string } {
  const parsed = parse(source);
  if (!parsed.ok) return { refusal: nornFormatDiagnosticsStr("", shieldJson(parsed.diagnostics).json) };
  const loaded = loadProgramLibraries(spaceLibraries, undefined, { source, libraryProblems });
  return loaded.refusal ? { refusal: loaded.refusal } : pinProgramDefinitions(parsed.program, loaded.libraries);
}

export function diffNornProgramUpgrade(
  before: { source: string; libraries?: Readonly<Record<string, string>>; libraryProblems?: Readonly<Record<string, string>> },
  after: { source: string; libraries?: Readonly<Record<string, string>>; libraryProblems?: Readonly<Record<string, string>> },
  ledger: Ledger = emptyLedger(0), now = 0,
): UpgradeDiff | { refusal: string } {
  const bp = parse(before.source), ap = parse(after.source);
  if (!bp.ok) return { refusal: nornFormatDiagnosticsStr("", shieldJson(bp.diagnostics).json) };
  if (!ap.ok) return { refusal: nornFormatDiagnosticsStr("", shieldJson(ap.diagnostics).json) };
  const lb = loadProgramLibraries(before.libraries, undefined, { source: before.source, libraryProblems: before.libraryProblems });
  if (lb.refusal) return { refusal: lb.refusal };
  const la = loadProgramLibraries(after.libraries, undefined, { source: after.source, libraryProblems: after.libraryProblems });
  return la.refusal ? { refusal: la.refusal } : diffProgramUpgrade({ beforeProgram: bp.program, afterProgram: ap.program, host: HOST, std: STD, beforeLibraries: lb.libraries, afterLibraries: la.libraries, ledger, now, sources: SOURCES });
}

export function previewNornEdit(
  beforeSource: string, afterSource: string, ledger: Ledger, now: number,
  options?: { beforeLibraries?: Readonly<Record<string, string>>; afterLibraries?: Readonly<Record<string, string>>; beforeLibraryProblems?: Readonly<Record<string, string>>; afterLibraryProblems?: Readonly<Record<string, string>> },
): EditPreview | { refusal: string } {
  const scheme = ledger.identityScheme ?? 1, legacyOpts = scheme <= 2 ? { legacyKey: true, legacyStd: scheme === 1 ? "v1" as const : "v2" as const } : {};
  const before = checkNornProgram(beforeSource, { ...(options?.beforeLibraries || options?.beforeLibraryProblems ? { libraries: options?.beforeLibraries, libraryProblems: options?.beforeLibraryProblems } : {}), ...legacyOpts });
  if ("refusal" in before) return before;
  const after = checkNornProgram(afterSource, { ...(options?.afterLibraries || options?.afterLibraryProblems ? { libraries: options?.afterLibraries, libraryProblems: options?.afterLibraryProblems } : {}), ...legacyOpts });
  return "refusal" in after ? after : previewEdit(before.code, after.code, ledger, now);
}

export function verifyNornLedgerMigration(source: string, legacyLedger: Ledger, now: number, steps: readonly MigrationStep[] = [], options?: { libraries?: Readonly<Record<string, string>>; legacyStd?: boolean }): { migration: MigrationResult; report?: MigrationReport } | { refusal: string } {
  const checked = checkNornProgram(source, { ...options, legacyKey: true, legacyStd: options?.legacyStd ?? ((legacyLedger.identityScheme ?? 1) === 1) });
  if ("refusal" in checked) return checked;
  const migration = migrateLedger(checked.code, legacyLedger, now);
  return migration.ok ? { migration, report: verifyMigration(checked.code, legacyLedger, now, steps) } : { migration };
}

export const agentHolder = (holder: string): boolean => isAgentHolder(holder, parseHarnessCapabilityMentions(holder).length);
export const personHolder = (holder: string): boolean => isPersonHolder(holder, parseHarnessCapabilityMentions(holder).length);
export const instanceHolder = (holder: string): boolean => isInstanceHolder(holder);
const deliverable = (r: Pick<LedgerRequest, "holder" | "delegatedBy" | "action">): boolean =>
  Boolean(r.action) || agentHolder(r.holder) || personHolder(r.holder) || (Boolean(r.delegatedBy) && instanceHolder(r.holder));
export const appRequest = (r: Pick<LedgerRequest, "action">): r is NornAppRequest => Boolean(r.action);

export const nornRequestWords = (r: Pick<LedgerRequest, "holder" | "text" | "verb" | "action" | "context">): { holder: string; text: string } =>
  callJson(r, (j) => nornRequestWordsJson(j, r.action ? appName(r.action.app) : ""));
export const nornPreparedReply = (r: LedgerRequest): Reply => ({ tag: "Answered", value: preparedAction(r) });
export function nornActionAnswer(result: { summary: string; url?: string; data?: Readonly<Record<string, unknown>> }): Reply {
  const sSum = shieldJson(result.summary), sData = result.data ? shieldJson(result.data) : { json: "null", shielded: false };
  return unshieldValue(JSON.parse(nornActionAnswerJson(JSON.parse(sSum.json) as string, Boolean(result.url), result.url ?? "", result.data !== undefined, sData.json)) as Reply, sSum.shielded || sData.shielded);
}

const appRefusal = (r: NornAppRequest): string | undefined => nornAppRefusalStr(shieldJson(r).json, JSON.stringify(nornConnectorActionSpecs(r.action.app))) || undefined;

export function readNornAnswer(request: Pick<LedgerRequest, "verb" | "form">, typed: string): { value: Value } | { refusal: string } {
  const f = request.form?.form, defKind = f?.kind === "named" ? (request.form!.definitions[f.name]?.kind ?? "") : "";
  const parsed = parse(typed), pass = parsed.ok ? evaluate(compile(parsed.program), emptyLedger(), 0, { steps: 100_000 }) : undefined;
  const value = pass?.status === "completed" && !pass.log.length ? pass.result : null;
  const cls = nornClassifyReadAnswer(request.verb, request.form !== null, f?.kind ?? "", f && "name" in f ? f.name : "", defKind, value !== null, value?.type ?? "");
  if (cls === "host_record") return { value: { type: "record", fields: { text: text(typed) } } };
  if (cls === "use_eval" && value) return { value };
  return cls === "wrap_text" ? { value: text(typed) } : { refusal: "The answer is not a Norn value, such as Sound or Flawed(\"why\")." };
}

export function nornDelivery(request: LedgerRequest, requestRef: string, to: { there?: string; kept?: boolean; atWork?: boolean; handedOn?: boolean; withPerson?: boolean; delegation?: Delegation | null } = {}): { body: string; answerFrom: number } {
  const r = shieldJson(request), o = shieldJson(to);
  return unshieldValue(JSON.parse(nornDeliveryJson(r.json, requestRef, requestReferenceToken(requestRef), o.json)) as { body: string; answerFrom: number }, r.shielded || o.shielded);
}

export function nornRequestCard(request: Pick<LedgerRequest, "verb" | "holder" | "text" | "about" | "context" | "options" | "by" | "delegatedBy">, requestRef: string, holder: NornCardHolder, asking: NornAsking = { asker: null, otherwise: null }): NornRequestCard {
  const r = shieldJson(request), a = shieldJson(asking);
  return unshieldValue(JSON.parse(nornRequestCardJson(r.json, requestRef, JSON.stringify(holder), a.json)) as NornRequestCard, r.shielded || a.shielded);
}

export function nornAsking(program: { authorMention: string | null; source: string; askedWithCommand: boolean }): NornAsking {
  const otherwise = JSON.parse(nornAskingOtherwiseJson(program.source, program.askedWithCommand)) as string | null;
  const presentation = parseNornCardPresentation(program.source);
  return { asker: program.authorMention?.replace(/^@/u, "") ?? null, otherwise, ...(presentation ? { presentation } : {}) };
}

export function nornPersonBody(request: LedgerRequest, asking: NornAsking = { asker: null, otherwise: null }, delegation: Delegation | null = null): string {
  const r = shieldJson(request), a = shieldJson(asking), d = shieldJson(delegation);
  return unshieldValue(nornPersonBodyJson(r.json, a.json, d.json), r.shielded || a.shielded || d.shielded);
}

export const formatNornReplyValue = (value: Value): string => callStr(value, formatNornReplyValueStr);
export const formatNornReplyText = (reply: Reply, options: { otherwise?: string | null; omitPrivateRead?: boolean } = {}): string | null =>
  callJson(reply, (j) => formatNornReplyTextJson(j, options.otherwise !== undefined && options.otherwise !== null, options.otherwise ?? "", Boolean(options.omitPrivateRead)));
export const nornOutcomeText = (holder: string, reply: Reply, otherwise: string | null = null): string =>
  callStr(reply, (j) => nornOutcomeTextStr(holder, j, otherwise !== null, otherwise ?? ""));

export function nornRequestResolution(input: { holder: string; actorKind: "person" | "agent"; actorId?: string | null; reply: Reply; otherwise?: string | null; delegatedBy?: string | null; answerMessageId?: string | null; source?: string | null; formAnswers?: Record<string, string[]> }): NornRequestResolution {
  const presentation = input.source ? parseNornCardPresentation(input.source) : undefined;
  let selectedValues: string[] = [], resolvedFormAnswers = input.formAnswers;
  if (input.reply.tag === "Answered") {
    const candidateOptions: NornRequestOption[] = presentation?.richOptions?.length ? presentation.richOptions : [{ value: "Yes", label: "Yes" }, { value: "No", label: "No" }];
    const answerTextValue = formatNornReplyValue(input.reply.value);
    selectedValues = inferSelectedValuesFromAnswer(answerTextValue, candidateOptions, presentation?.selectionMode ?? "single");
    if (presentation?.questions?.length) resolvedFormAnswers = parseNornFormAnswers(answerTextValue, presentation.questions, input.formAnswers);
  }
  return callJson({ ...input, selectedValues, resolvedFormAnswers }, nornRequestResolutionJson);
}

function normalizeQuestionOptions(input: NornQuestion): { prompt: string; options: NornRequestOption[] } {
  if (input.verb === "confirm") return { prompt: input.question, options: input.richOptions?.length === 2 ? input.richOptions : [{ value: "Yes", label: "Yes" }, { value: "No", label: "No" }] };
  if (input.verb !== "choose") return { prompt: input.question, options: [] };
  const parseList = (items: ReadonlyArray<string | NornRequestOption>): NornRequestOption[] | null => {
    const out: NornRequestOption[] = [];
    for (const item of items) {
      const opt = typeof item === "string" ? parseNornRequestOptionShorthand(item) : JSON.parse(nornNormalizeOptionObjJson(shieldJson(item).json)) as NornRequestOption | null;
      if (!opt) return null;
      out.push(opt);
    }
    return out;
  };
  const raw = input.richOptions?.length ? input.richOptions : (input.options ?? []);
  if (raw.length > 0) return { prompt: input.question, options: parseList(raw) ?? [] };
  const extracted = JSON.parse(extractBodyBulletLinesJson(input.question)) as { prompt: string; bullets: string[] };
  return extracted.bullets.length >= 2 ? { prompt: extracted.prompt, options: parseList(extracted.bullets) ?? [] } : { prompt: input.question, options: [] };
}

function finalizeBuiltQuestionSource(built: { refusal: string } | { body: string; presentation: NornRequestCardPresentation | null }): { source: string } | { refusal: string } {
  if ("refusal" in built) return built;
  const headerComment = serializeNornCardPresentation(built.presentation ?? undefined);
  const source = [...(headerComment ? [headerComment] : []), built.body].join("\n");
  const checked = checkNornProgram(source);
  return "refusal" in checked ? { refusal: checked.refusal } : { source };
}

export function nornQuestionSource(input: NornQuestion): { source: string } | { refusal: string } {
  const { prompt, options: richOptions } = normalizeQuestionOptions(input);
  const askGateOk = nornQuestionAskGate(input.verb, new Set(richOptions.map(o => o.value)).size);
  return finalizeBuiltQuestionSource(JSON.parse(nornQuestionBuildJson(shieldJson({
    verb: input.verb, who: input.who, prompt, by: input.by, otherwise: input.otherwise, header: input.header,
    multiple: Boolean(input.multiple), ...(input.allowOther !== undefined ? { allowOther: input.allowOther } : {}),
    confirmHasCustomRich: input.verb === "confirm" && input.richOptions?.length === 2,
    suggestions: input.suggestions ?? [], richOptions, askGateOk,
  }).json)) as { refusal: string } | { body: string; presentation: NornRequestCardPresentation | null });
}

export const nornHarnessQuestionPrompt = (questions: readonly NornRequestFormQuestion[]): string => nornHarnessQuestionPromptJson(shieldJson(questions).json);
export const nornHarnessQuestionSource = (input: { who: string; questions: readonly NornRequestFormQuestion[]; harnessBridge: NornRequestHarnessBridge }): { source: string } | { refusal: string } =>
  finalizeBuiltQuestionSource(JSON.parse(nornHarnessQuestionBuildJson(input.who, shieldJson(input.questions).json, shieldJson(input.harnessBridge).json)) as { refusal: string } | { body: string; presentation: NornRequestCardPresentation });
export const nornEndBody = (ended: Ledger["ended"], onPage = false): string => callStr(ended, (j) => nornEndBodyStr(j, onPage));
export const nornEndDelivery = (report: { authorInstanceId?: string | null }, page?: { waitsOn: string[] }): { quiet?: true; onlyInstanceId?: string; waitsOn?: string[] } =>
  JSON.parse(nornEndDeliveryJson(Boolean(report.authorInstanceId), report.authorInstanceId ?? "", page !== undefined, page ? JSON.stringify(page.waitsOn) : "[]")) as { quiet?: true; onlyInstanceId?: string; waitsOn?: string[] };
/** @testonly */
export const plainAnswer = (value: Value): string => formatNornReplyValue(value);
export const plainResult = (value: Value): string => callStr(value, plainResultStr);
export const nornPageEnd = (program: { ended: Ledger["ended"]; requests: Record<string, LedgerRequest> | null; people: { userId: string; name: string }[]; authority: { userId: string; name: string | null } }): { body: string; waitsOn: string[] } =>
  callJson({ ...program, requests: Object.values(program.requests ?? {}).map(r => ({ ...r, isPersonHolder: personHolder(r.holder) })) }, (j) => nornPageEndJson(j, JSON.stringify(APP_DISPLAY_NAMES)));

const delegationRefusal = (r: LedgerRequest, to: string): string | undefined =>
  delegationRefusalStr(Object.keys(r.conditions ?? {}).length, to, agentHolder(to), personHolder(to), instanceHolder(to)) || undefined;
const reference = (): string => `r${[...crypto.getRandomValues(new Uint8Array(10))].map(b => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("")}`;

export function nornPasses(code: Code, ledger: Ledger, now: number, each: (pass: Pass) => void = () => {}, options: PassOptions = {}): Pass {
  for (;;) {
    const pass = evaluate(code, ledger, now, options);
    for (const left of pass.unreached) settle(ledger, left.id, left.holder, { tag: "Cancelled" }, now, left.epoch);
    each(pass);
    let undelivered = false;
    for (const request of Object.values(ledger.requests)) {
      if (request.reply !== null || request.verb === "spawn") continue;
      const taker = request.candidates?.find(holder => deliverable({ holder, delegatedBy: null }));
      if (taker) take(ledger, request.id, taker, now);
      const isPerson = personHolder(request.holder);
      const condRefusal = isPerson ? undefined : (JSON.parse(summonConditionsJson(JSON.stringify(request.conditions ?? {}))) as { refusal?: string }).refusal;
      const aRefusal = appRequest(request) ? appRefusal(request) : undefined;
      const reason = nornPassesUndeliverableReason(
        deliverable(request), request.holder, appRequest(request), aRefusal !== undefined, aRefusal ?? "",
        isPerson, Object.keys(request.conditions ?? {}).length, condRefusal !== undefined, condRefusal ?? "",
        utf8ByteLength(nornDelivery(request, reference()).body), MAX_DELIVERY_BYTES,
      );
      if (!reason) continue;
      settle(ledger, request.id, request.holder, { tag: "Broke", reason }, now, request.epoch);
      undelivered = true;
    }
    if (!undelivered) return pass;
  }
}

export function compactNornSeenEvents(ledger: Ledger, nowMs: number, options: { ttlMs?: number; maxKeys?: number } = {}): number {
  if (!ledger.seenEvents) return 0;
  const res = JSON.parse(compactNornSeenEventsJson(JSON.stringify(ledger.seenEvents), nowMs, options.ttlMs ?? NORN_SEEN_EVENTS_TTL_MS, Math.trunc(options.maxKeys ?? NORN_SEEN_EVENTS_MAX_KEYS))) as { dropped: number; deleteField: boolean; seenEvents: Record<string, number> | null };
  if (res.deleteField) delete ledger.seenEvents; else if (res.seenEvents !== null) ledger.seenEvents = res.seenEvents;
  return res.dropped;
}

export function nornStep(
  act?: NornAct, occurred?: { id: string; streams: readonly NornStream[]; what: string; cloudEvent?: CloudEventInput },
  options?: { libraries?: Readonly<Record<string, string>>; replacePinnedLibraries?: boolean; pinDependencies?: boolean; holds?: readonly NornHoldUpdate[]; editorConversationId?: string },
): NornStep<NornPassResult> {
  return (state: NornProgramState) => {
    const ledger = state.ledger as Omit<Ledger, "occurrences"> & {
      occurrences: (Ledger["occurrences"][number] & { outsideEventId?: string })[]; harnessAnswers?: Record<string, string[]>;
      pinnedLibraries?: Record<string, string>; pinnedStd?: string; pinnedBuiltinLibraries?: Record<string, string>;
      branchMeta?: Record<string, NornBranchChannel & { active: boolean }>; requestBranches?: Record<string, string>;
    };
    const now = Math.max(state.nowMs, ledger.startedAt);
    let scheme = ledger.identityScheme ?? 1;
    if (options?.replacePinnedLibraries) {
      const ref = options.libraries ? selectReferencedLibraries(state.source, options.libraries) : {};
      if (Object.keys(ref).length > 0) ledger.pinnedLibraries = ref; else delete ledger.pinnedLibraries;
    } else if (options?.libraries && Object.keys(options.libraries).length > 0) {
      const ref = selectReferencedLibraries(state.source, options.libraries);
      if (Object.keys(ref).length > 0) ledger.pinnedLibraries = ref;
    }
    const activeLibraries = options?.replacePinnedLibraries ? ledger.pinnedLibraries : (options?.libraries ?? ledger.pinnedLibraries);
    if (options?.replacePinnedLibraries && scheme === 2 && state.stopReason === null && Object.values(ledger.requests).every(r => r.reply !== null || r.verb === "spawn")) {
      const v3Check = checkNornProgram(state.source, { ...(activeLibraries && Object.keys(activeLibraries).length ? { libraries: activeLibraries } : {}), ...(ledger.pinnedBuiltinLibraries ? { pinnedBuiltins: ledger.pinnedBuiltinLibraries } : {}) });
      if (!("refusal" in v3Check)) {
        const carryover = JSON.parse(nornStepExtractV2CarryoverJson(JSON.stringify(ledger.entries))) as NonNullable<NonNullable<Ledger["continuation"]>["carryoverLoops"]>;
        for (const req of Object.values(ledger.requests)) if (req.reply === null && req.verb === "spawn") { req.reply = { tag: "Cancelled" }; req.settledAt = now; }
        ledger.identityScheme = 3; delete ledger.uniqueAddresses; ledger.pinnedStd = NORN_STD;
        ledger.pinnedBuiltinLibraries ??= { ...BUILTIN_NORN_LIBRARY_SOURCES };
        ledger.continuation = {
          codeId: v3Check.code.id, pinnedAst: v3Check.code.ast, nextSeq: Object.keys(ledger.requests).length, nextLoopOrdinal: 0, rootFiberId: "f0",
          fibers: { f0: { id: "f0", owner: { kind: "root" }, machine: start(v3Check.code, now), scope: "root", spawnOwner: null, deadlines: [], wait: null, loops: [] } },
          heldKinds: [], ...(carryover.length ? { carryoverLoops: carryover } : {}),
        };
        scheme = 3;
      }
    }
    if (scheme >= 2 && (options?.pinDependencies || !ledger.pinnedStd)) { ledger.pinnedStd ??= scheme === 3 ? NORN_STD : NORN_STD_LEGACY_V2; ledger.pinnedBuiltinLibraries ??= { ...BUILTIN_NORN_LIBRARY_SOURCES }; }
    if (options?.holds?.length && state.stopReason === null) {
      const branchChannels = Object.values(ledger.branchMeta ?? {}).map(b => b.channelId);
      const isSelfChannel = Boolean(options.editorConversationId && (options.editorConversationId === state.channelId || branchChannels.includes(options.editorConversationId)));
      const beforeOcc = ledger.occurrences.length, beforeHolds = JSON.stringify(ledger.holds ?? null);
      for (const u of options.holds) hold(ledger, holdKind(u.source, u.typeName), u.id, u.value, now, { notify: u.notify ?? !isSelfChannel });
      if (!act && !occurred && !options.libraries && !options.replacePinnedLibraries && ledger.occurrences.length === beforeOcc && JSON.stringify(ledger.holds ?? null) === beforeHolds) return { write: null, result: { status: "running" } };
    }
    if (occurred && state.stopReason === null) {
      const legacyStreams = occurred.streams.filter(s => s.name !== "Events.events"), eventsStreams = occurred.streams.filter(s => s.name === "Events.events");
      let deliveredAny = false, recordedError = false;
      if (legacyStreams.length > 0 && !ledger.occurrences.some(e => e.outsideEventId === occurred.id)) {
        for (const stream of legacyStreams) { occur(ledger, stream, text(occurred.what), now); ledger.occurrences.at(-1)!.outsideEventId = occurred.id; }
        deliveredAny = true;
      }
      if (eventsStreams.length > 0 && occurred.cloudEvent) {
        const spec = NORN_CONNECTOR_EVENT_MANIFESTS.find(m => m.app === occurred.cloudEvent!.app)?.events.find(e => e.kind === occurred.cloudEvent!.kind);
        const res = deliverEvent(ledger, occurred.cloudEvent, now, { ...(spec ? { form: manifestEventForm(spec) } : {}), matchSources: eventsStreams });
        if (res.delivered) deliveredAny = true; else if (res.errors?.length) recordedError = true;
      }
      if (!deliveredAny && !recordedError) return { write: null, result: { status: "running" } };
    }
    const draining = state.stopReason === NORN_REMOVED_FROM_PAGE;
    let refusal: string | undefined, returnedTo: string | undefined, nextDue: number | null = null, taken = false, settledReply: Reply | undefined, drainingRemaining = false;
    const said: { to: string; text: string }[] = [];
    let waits: unknown[] = [], latestPassBranches: Pass["branches"] = [], latestHolding: string[] = [];
    if (state.stopReason !== null && !draining) { stop(ledger, now, state.stopReason); } else {
      let checkedCode: Code | undefined;
      if (!draining) {
        const checked = checkNornProgram(state.source, {
          ...(activeLibraries && Object.keys(activeLibraries).length ? { libraries: activeLibraries } : {}),
          ...(ledger.pinnedBuiltinLibraries ? { pinnedBuiltins: ledger.pinnedBuiltinLibraries } : {}),
          ...(scheme <= 2 ? { legacyKey: true } : {}),
          ...(ledger.pinnedStd ? { stdSource: ledger.pinnedStd } : { legacyStd: scheme === 1 ? "v1" : scheme === 2 ? "v2" : false }),
        });
        if ("refusal" in checked) return { write: { retryAtMs: now + NORN_RECHECK_MS, ...(occurred ? { ledger } : {}) }, result: { status: "running", refusal: `The program does not check on this build of the Hub yet:\n${checked.refusal}` } };
        checkedCode = checked.code;
      } else settleDue(ledger, now);
      const asked = act ? ledger.requests[act.requestId] : undefined;
      if (act && asked && "reply" in act) {
        const read = "typed" in act.reply ? readNornAnswer(asked, act.reply.typed) : undefined;
        if (read && "refusal" in read) refusal = read.refusal;
        else {
          const reply: Reply = read ? { tag: "Answered", value: read.value } : act.reply as Reply, told = ledger.delegations?.length ?? 0;
          taken = settle(ledger, asked.id, asked.holder, reply, now, act.epoch);
          returnedTo = (ledger.delegations ?? []).slice(told).find(e => e.kind === "returned")?.to;
          if (returnedTo) taken = true; else if (!taken) refusal = ledger.evidence.at(-1)?.reason ?? "The answer was not taken"; else settledReply = reply;
        }
      } else if (act && asked && "delegateTo" in act) {
        refusal = delegationRefusal(asked, act.delegateTo) ?? delegate(ledger, asked.id, asked.holder, act.delegateTo, now, { epoch: act.epoch, ...(act.reason ? { reason: act.reason } : {}) }) ?? undefined;
        taken = refusal === undefined;
      } else if (act && asked) {
        refusal = asked.delegatedBy ? reclaim(ledger, asked.id, asked.delegatedBy, now) ?? undefined : "The request is not delegated";
        taken = refusal === undefined;
      }
      for (const row of state.requests) {
        const request = ledger.requests[row.requestId];
        if (!row.abandoned || request?.reply !== null || request.epoch !== row.epoch) continue;
        const isApp = appRequest(request), person = !isApp && personHolder(request.holder);
        const handedOn = !isApp && ledger.evidence.some(e => e.request === request.id && e.reason === NORN_HANDED_ON_REASON);
        if (!isApp && !draining && !person && row.brokeOff && nornBrokeHandoffGate(handedOn ? 1 : 0, false) === "hand_on_once") {
          ledger.evidence.push({ request: request.id, holder: request.holder, at: now, reason: NORN_HANDED_ON_REASON, reply: { tag: "Broke", reason: "The Agent's work on this request broke off without an answer" } });
          request.epoch++;
          continue;
        }
        settle(ledger, request.id, request.holder, { tag: "Broke", reason: nornStepAbandonedReason(isApp, request.verb, person, request.holder, handedOn) }, now, row.epoch);
      }
      if (draining) {
        const drainPlan = JSON.parse(nornStepPlanDrainingJson(
          JSON.stringify(Object.values(ledger.requests).map(r => ({ id: r.id, verb: r.verb, hasReply: r.reply !== null, isApp: appRequest(r), hasDelegatedBy: Boolean(r.delegatedBy), ...(r.by !== null ? { by: r.by } : {}) }))),
          JSON.stringify(state.requests.filter(r => r.delivered).map(r => r.requestId)), JSON.stringify((ledger.delegations ?? []).map(e => e.request)),
        )) as { cancelIds: string[]; inFlightCount: number; hasNextDue: boolean; nextDue?: number };
        for (const id of drainPlan.cancelIds) { ledger.requests[id]!.reply = { tag: "Cancelled" }; ledger.requests[id]!.settledAt = now; }
        if (drainPlan.inFlightCount === 0) stop(ledger, now, state.stopReason!); else { if (drainPlan.hasNextDue) nextDue = drainPlan.nextDue!; drainingRemaining = true; }
      } else {
        nornPasses(checkedCode!, ledger, now, pass => {
          nextDue = pass.nextDue; latestPassBranches = pass.branches;
          if (act && asked && "reply" in act) { const ve = pass.validationErrors?.find(e => e.id === asked.id); if (ve) { refusal = ve.reason; taken = false; settledReply = undefined; } }
          const streams = [...(pass.waiting?.targets ?? []).flatMap(t => t.kind === "stream" ? [t.source] : []), ...pass.listening];
          const uniqueStreams = streams.filter((s, idx) => streams.findIndex(o => eventKey(o) === eventKey(s)) === idx);
          const heldKinds = new Set<string>(pass.holding);
          for (const s of uniqueStreams) {
            if (s.name === "Holds.members" && s.args[0]) { try { heldKinds.add(holdKindKey(s.args[0])); } catch { /* ignore */ } }
            else if (s.name === "Holds.changes" && s.args[0]?.type === "variant" && s.args[0].name === "Held" && s.args[0].args[0]) { try { heldKinds.add(holdKindKey(s.args[0].args[0])); } catch { /* ignore */ } }
          }
          latestHolding = [...heldKinds];
          waits = [...uniqueStreams, ...latestHolding.map(kind => ({ type: "hold", kind }))];
          said.push(...pass.said);
          for (const entry of pass.log) if (entry.kind === "handlerFailed") said.push({ to: "", text: `A round of this program did not succeed: ${show(entry.reply)}` });
        });
      }
    }
    if (act && !taken && refusal === undefined) refusal = "The request has already ended";
    const activeBranches: NornBranchChannel[] = [];
    if (state.pageId && state.pageName) {
      if (drainingRemaining && ledger.branchMeta) {
        const activeKeys = new Set(Object.values(ledger.requests).filter(r => r.reply === null && r.verb !== "spawn").map(r => ledger.requestBranches?.[r.id]).filter((k): k is string => Boolean(k)));
        for (const e of Object.values(ledger.branchMeta)) { e.active = activeKeys.has(e.key); if (e.active) activeBranches.push({ key: e.key, label: e.label, scope: e.scope, channelId: e.channelId }); }
      } else if (!drainingRemaining) {
        const planned = JSON.parse(nornStepPlanBranchesJson(shieldJson({ latestPassBranches, requests: Object.values(ledger.requests), existingRequestBranches: ledger.requestBranches ?? {} }).json)) as { descriptors: { key: string; label: string; scope: string; active: boolean }[]; requestBranchAssignments: Record<string, string> };
        if (planned.descriptors.length > 0 || ledger.branchMeta) {
          const meta = (ledger.branchMeta ??= {}), reqBranches = (ledger.requestBranches ??= {});
          for (const e of Object.values(meta)) e.active = false;
          for (const d of planned.descriptors) meta[d.key] = { key: d.key, label: d.label, scope: d.scope, channelId: nornBranchConversationId(state.pageId, state.pageName, d.key), active: d.active };
          Object.assign(reqBranches, planned.requestBranchAssignments);
          for (const e of Object.values(meta)) if (e.active) activeBranches.push({ key: e.key, label: e.label, scope: e.scope, channelId: e.channelId });
        }
      }
    }
    const status = ledger.ended ? ledger.ended.status : "running";
    const fin = JSON.parse(nornStepFinalizeWriteJson(
      status, state.channelId, JSON.stringify(Object.values(ledger.requests).map(r => ({ id: r.id, verb: r.verb, epoch: r.epoch, holder: r.holder, settled: r.reply !== null, delegated: Boolean(r.delegatedBy) }))),
      JSON.stringify(state.requests), JSON.stringify(ledger.requestBranches ?? {}), JSON.stringify(ledger.branchMeta ?? {}),
      JSON.stringify(activeBranches.map(b => b.channelId)), said.length,
    )) as { indexedRequests: Array<{ requestId: string; requestRef?: string; epoch: number; holder: string; settled: boolean; delegated: boolean; channelId?: string }>; wakeChannels: string[]; extraBranches: NornBranchChannel[] };
    activeBranches.push(...fin.extraBranches);
    if (act && "reply" in act && act.formAnswers && settledReply?.tag === "Answered" && refusal === undefined && !returnedTo && state.programId.startsWith(NORN_HARNESS_PREFIX)) ledger.harnessAnswers = act.formAnswers;
    compactNornSeenEvents(ledger, now);
    const write: NornProgramWrite = {
      ledger, state: status, nextDueMs: ledger.ended ? null : nextDue, ...(drainingRemaining ? { stopReason: state.stopReason } : {}),
      requests: fin.indexedRequests.map(r => ({ ...r, requestRef: r.requestRef ?? reference() })), waits,
      notices: said.map(({ to, text: body }) => ({ noticeId: reference(), recipient: to, body })),
    };
    return {
      write,
      result: {
        status, ...(refusal === undefined ? {} : { refusal }), ...(returnedTo ? { returnedTo } : {}),
        ...(activeBranches.length ? { branches: activeBranches } : {}), ...(fin.wakeChannels.length ? { wakeChannels: fin.wakeChannels } : {}),
        ...(latestHolding.length ? { holding: latestHolding } : {}), ...(settledReply && refusal === undefined && !returnedTo ? { settledReply } : {}),
      },
    };
  };
}

export function nornProgramProblems(body: string, spaceCatalog?: SpaceLibraryCatalog): { source: string; problem: string }[] {
  const catalog = spaceCatalog ?? collectSpaceLibraries([{ pageId: "self", body }]);
  const libProblems = nornLibBlocks(body).flatMap(b => {
    const tag = nornBlockTagStr("lib", b.name, b.edition !== undefined, b.edition ?? "");
    if (b.problem) return [{ source: tag, problem: b.problem }];
    if (catalog.problems[b.name]) return [{ source: tag, problem: catalog.problems[b.name]! }];
    const loaded = loadProgramLibraries({ ...catalog.libraries, [b.name]: b.source }, undefined, { seedNames: [b.name], libraryProblems: catalog.problems });
    return loaded.refusal ? [{ source: tag, problem: loaded.refusal }] : [];
  });
  const libraries = Object.keys(catalog.libraries).length ? catalog.libraries : undefined;
  const libraryProblems = Object.keys(catalog.problems).length ? catalog.problems : undefined;
  const runProblems = nornBlocks(body).flatMap(b => { const p = nornBlockProblem(b, libraries, libraryProblems); return p === undefined ? [] : [{ source: nornBlockSource(b.name, b.edition), problem: p }]; });
  const factProblems = nornFactBlocks(body).flatMap(b => { const c = checkPageFactBlock(b, catalog); return c.ok ? [] : [{ source: nornBlockTagStr("facts", b.typeName, b.edition !== undefined, b.edition ?? ""), problem: c.problem }]; });
  return [...libProblems, ...factProblems, ...runProblems];
}

export const nornBlockSource = (name: string, edition?: string): string => mbtNornBlockSource(name, edition !== undefined, edition ?? "");
export const nornStartLedger = (nowMs: number): Ledger => emptyLedger(nowMs);
export const isNornStream = (value: unknown): value is NornStream => Boolean(value && typeof value === "object" && isNornStreamJson(shieldJson(value).json));
export const eventsStream = (app: string, kind: string, source?: string, subject?: string) => (stream: NornStream): boolean =>
  matchesEventsStreamJson(shieldJson(stream).json, app, kind, source !== undefined, source ?? "", subject !== undefined, subject ?? "");
export const githubStream = (kind: "ci-failed" | "merged", repository: string) => (stream: NornStream): boolean => matchesGithubStreamJson(shieldJson(stream).json, kind, repository);
export const appStream = (provider: string, feature: string) => (stream: NornStream): boolean => matchesAppStreamJson(shieldJson(stream).json, provider, feature);
