import {
  collectAstModuleRefsJson,
  collectSpaceLibrariesJson,
  compactNornSeenEventsJson,
  delegationRefusalStr,
  extractBodyBulletLinesJson,
  finalizeNornFactBlocksJson,
  finalizeNornLibBlocksJson,
  finalizeNornRunBlocksJson,
  formatNornReplyTextJson,
  formatNornReplyValueStr,
  isAgentHolder,
  isInstanceHolder,
  isNornStreamJson,
  isPersonHolder,
  matchesAppStreamJson,
  matchesEventsStreamJson,
  matchesGithubStreamJson,
  nornActionAnswerJson,
  nornAppRefusalStr,
  nornAskingOtherwiseJson,
  nornBlockSource as mbtNornBlockSource,
  nornDeliveryJson,
  nornEndBodyStr,
  nornEndDeliveryJson,
  nornHarnessQuestionBuildJson,
  nornHarnessQuestionPromptJson,
  nornHostInterface,
  nornOutcomeTextStr,
  nornPageEndJson,
  nornPersonBodyJson,
  nornProgramsInJson,
  nornQuestionBuildJson,
  nornRequestCardJson,
  nornRequestResolutionJson,
  nornRequestWordsJson,
  nornStepAbandonedReason,
  nornStepExtractV2CarryoverJson,
  nornStepPlanBranchesJson,
  pageFactsKeyJson,
  plainResultStr,
  reservedNornLibraryNames,
  resolveProgramLibrariesJson,
  summonConditionsJson,
} from "#mbt/norn_core";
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
import {
  BUILTIN_NORN_LIBRARY_SOURCES, loadBuiltinNornLibraries, nornConnectorActionSpecs, NORN_CONNECTOR_EVENT_MANIFESTS,
} from "./norn-libraries";
import { nornBranchConversationId, type NornBranchChannel } from "./norn-branches";
import { shieldJson, unshieldValue } from "./mbt-json";

const APP_DISPLAY_NAMES: Record<string, string> = Object.fromEntries(
  APP_CONNECTOR_PROVIDER_MANIFESTS.map(m => [m.id, m.name]),
);
const appName = (app: string): string => APP_DISPLAY_NAMES[app] ?? app;

/** A `norn run` (or `norn <edition> run`) block of a text, and why it does not run when it cannot. */
export interface NornBlock { name: string; source: string; edition?: string; problem?: string }
/** A `norn 1 lib <Name>` Space library block on a Page. */
export interface NornLibBlock { name: string; source: string; edition?: string; problem?: string }
/** A `norn 1 facts <Type>` fact block on a Page. */
export interface NornFactBlock { typeName: string; source: string; edition?: string; problem?: string }

function parseTopLevelCodeBlocks<T extends Record<string, unknown>>(
  body: string,
  parser: (info: string) => T | null,
): Array<T & { source: string }> {
  const root = parseMarkdown(body) as { children?: { type?: string; lang?: string | null; meta?: string | null; value?: string }[] };
  return (root.children ?? []).flatMap(node => {
    const block = node.type === "code" ? parser([node.lang, node.meta].filter(Boolean).join(" ")) : null;
    return block ? [{ ...block, source: node.value ?? "" }] : [];
  });
}

/** Extracts top-level `norn 1 lib <Name>` library blocks from Markdown text. */
export function nornLibBlocks(body: string): NornLibBlock[] {
  const { json, shielded } = shieldJson(parseTopLevelCodeBlocks(body, nornLibBlock));
  const parsed = JSON.parse(finalizeNornLibBlocksJson(json)) as NornLibBlock[];
  return shielded ? unshieldValue(parsed) : parsed;
}

/** Extracts top-level `norn 1 facts <Type>` fact blocks from Markdown text. */
export function nornFactBlocks(body: string): NornFactBlock[] {
  const { json, shielded } = shieldJson(parseTopLevelCodeBlocks(body, nornFactsBlock));
  const parsed = JSON.parse(finalizeNornFactBlocksJson(json)) as NornFactBlock[];
  return shielded ? unshieldValue(parsed) : parsed;
}

/** Stable fingerprint of a Page's `norn 1 facts` blocks: prose-only edits produce the exact same key. */
export const pageFactsKey = (body: string): string => pageFactsKeyJson(shieldJson(nornFactBlocks(body)).json);

/** Checks one `norn 1 facts <Type>` block against the Space's libraries and returns its Norn value or refusal. */
export function checkPageFactBlock(
  block: NornFactBlock,
  spaceCatalog?: SpaceLibraryCatalog,
): { ok: true; value: Value } | { ok: false; problem: string } {
  if (block.problem) return { ok: false, problem: block.problem };
  const seedNames = referencedLibraryNames(`let _fact: ${block.typeName} = (\n${block.source}\n)\n`);
  const dot = block.typeName.indexOf(".");
  if (dot > 0) seedNames.add(block.typeName.slice(0, dot));
  const loaded = loadProgramLibraries(spaceCatalog?.libraries, undefined, { seedNames, libraryProblems: spaceCatalog?.problems });
  if (loaded.refusal) return { ok: false, problem: loaded.refusal };
  const checked = checkFacts(block.source, block.typeName, { host: HOST, std: STD, libraries: loaded.libraries });
  if (!checked.ok) return { ok: false, problem: checked.diagnostics.map(d => d.message).join("\n") };
  return { ok: true, value: checked.value };
}

/** Map of valid Space library sources defined on a Page body. */
export function pageSpaceLibraries(body: string): Record<string, string> {
  const libs: Record<string, string> = {};
  for (const block of nornLibBlocks(body)) if (!block.problem && block.name) libs[block.name] = block.source;
  return libs;
}

/** Reserved module names provided by the language or host that Space libraries cannot shadow. */
export const RESERVED_NORN_LIBRARY_NAMES: ReadonlySet<string> = new Set(reservedNornLibraryNames());

/** Resolved Space-wide library catalog across all readable Pages in a Space. */
export interface SpaceLibraryCatalog {
  libraries: Record<string, string>;
  problems: Record<string, string>;
}

/** Collects top-level `norn 1 lib <Name>` blocks across a Space's readable Pages. */
export function collectSpaceLibraries(
  pages: ReadonlyArray<{ pageId: string; title?: string; body: string }>,
  override?: { pageId: string; body: string },
): SpaceLibraryCatalog {
  const pagesBlocks = pages.map(p => ({ pageId: p.pageId, blocks: nornLibBlocks(p.body) }));
  const overrideBlocks = override ? nornLibBlocks(override.body) : [];
  const pShield = shieldJson(pagesBlocks);
  const oShield = shieldJson(overrideBlocks);
  const parsed = JSON.parse(collectSpaceLibrariesJson(
    pShield.json, override !== undefined, override?.pageId ?? "", oShield.json,
  )) as SpaceLibraryCatalog;
  return (pShield.shielded || oShield.shielded) ? unshieldValue(parsed) : parsed;
}

/** Module names directly referenced by a Norn program or library source. */
export function referencedLibraryNames(source: string): Set<string> {
  const parsed = parse(source);
  if (!parsed.ok) return new Set();
  const refs = JSON.parse(collectAstModuleRefsJson(shieldJson(parsed.program).json)) as string[];
  return new Set(refs);
}

/** Resolves the transitive Space library dependencies of `source` in topological dependency order. */
export function resolveProgramLibraries(
  source: string,
  catalog: Readonly<Record<string, string>>,
  problems?: Readonly<Record<string, string>>,
  seedNames?: Iterable<string>,
): { libraries: Record<string, string>; order: string[] } | { refusal: string } {
  const roots = seedNames ? [...seedNames] : [...referencedLibraryNames(source)];
  const catalogRefs: Record<string, string[]> = {};
  for (const [name, src] of Object.entries(catalog)) catalogRefs[name] = [...referencedLibraryNames(src)];
  const cShield = shieldJson(catalog);
  const parsed = JSON.parse(resolveProgramLibrariesJson(
    JSON.stringify(roots), cShield.json, JSON.stringify(catalogRefs), JSON.stringify(problems ?? {}),
  )) as { libraries: Record<string, string>; order: string[] } | { refusal: string };
  return cShield.shielded ? unshieldValue(parsed) : parsed;
}

/** Returns only the transitive Space libraries from `catalog` referenced by `source`, in dependency order. */
export function selectReferencedLibraries(
  source: string,
  catalog: Readonly<Record<string, string>>,
): Record<string, string> {
  const resolved = resolveProgramLibraries(source, catalog);
  return "refusal" in resolved ? {} : resolved.libraries;
}

/** The programs a text carries: its top-level fenced blocks tagged `norn run` (`nornRunBlock`), each under its name. */
export function nornBlocks(body: string): NornBlock[] {
  const { json, shielded } = shieldJson(parseTopLevelCodeBlocks(body, nornRunBlock));
  const parsed = JSON.parse(finalizeNornRunBlocksJson(json)) as NornBlock[];
  return shielded ? unshieldValue(parsed) : parsed;
}

/** Why a block does not run as written, or undefined when it runs. */
export function nornBlockProblem(
  block: NornBlock,
  libraries?: Readonly<Record<string, string>>,
  libraryProblems?: Readonly<Record<string, string>>,
): string | undefined {
  if (block.problem) return block.problem;
  const checked = checkNornProgram(block.source, libraries || libraryProblems ? { libraries, libraryProblems } : undefined);
  return "refusal" in checked ? checked.refusal : undefined;
}

/** A running Norn program that a proposed Page edit would silently remove or break. */
export interface NornEditGuardViolation {
  name: string;
  reason: "removed" | "broken";
  detail: string;
}

const librariesKey = (libs: Readonly<Record<string, string>>): string =>
  JSON.stringify(Object.entries(libs).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

/** Guards an atomic Page edit against silently removing or breaking any currently running `norn run` block. */
export function guardRunningNornBlocks(
  current: string,
  target: string,
  runningPrograms: ReadonlyArray<{ name: string }>,
  options?: { removePrograms?: ReadonlySet<string>; extraLibraries?: Readonly<Record<string, string>> },
): NornEditGuardViolation[] {
  if (!runningPrograms.length) return [];
  const currentBlocks = nornBlocks(current);
  const targetBlocks = nornBlocks(target);
  const currentLibs = { ...options?.extraLibraries, ...pageSpaceLibraries(current) };
  const targetLibs = { ...options?.extraLibraries, ...pageSpaceLibraries(target) };
  const libsChanged = librariesKey(currentLibs) !== librariesKey(targetLibs);
  const currentLibOpts = Object.keys(currentLibs).length ? { libraries: currentLibs } : undefined;
  const targetLibOpts = Object.keys(targetLibs).length ? { libraries: targetLibs } : undefined;
  const violations: NornEditGuardViolation[] = [];
  const seen = new Set<string>();
  for (const { name } of runningPrograms) {
    if (seen.has(name)) continue;
    seen.add(name);
    const before = currentBlocks.find(block => block.name === name);
    if (!before) continue;
    const after = targetBlocks.find(block => block.name === name);
    if (!after) {
      if (options?.removePrograms?.has(name)) continue;
      violations.push({ name, reason: "removed", detail: `Running program \`${name}\` would be removed from the page.` });
      continue;
    }
    if (after.problem) {
      if (after.edition !== undefined && !isSupportedNornEdition(after.edition)) continue;
      if (!before.problem) violations.push({ name, reason: "broken", detail: after.problem });
      continue;
    }
    if (after.source === before.source && !libsChanged) continue;
    const afterChecked = checkNornProgram(after.source, targetLibOpts);
    if (!("refusal" in afterChecked)) continue;
    const beforeChecked = before.problem ? { refusal: before.problem } : checkNornProgram(before.source, currentLibOpts);
    if (!("refusal" in beforeChecked)) violations.push({ name, reason: "broken", detail: afterChecked.refusal });
  }
  return violations;
}

/** A top-level `norn run` block in a Channel message, with its 0-based position among the message's `norn run` blocks. */
export interface NornMessageBlock extends NornBlock { index: number }

/** The programs a message starts: each top-level `norn run` (or `norn 1 run`) block in document order. */
export function nornProgramsIn(body: string): NornMessageBlock[] | { refusal: string } | undefined {
  const { json, shielded } = shieldJson(parseTopLevelCodeBlocks(body, nornRunBlock));
  const parsed = JSON.parse(nornProgramsInJson(json, MAX_MESSAGE_NORN_PROGRAMS)) as NornMessageBlock[] | { refusal: string } | null;
  if (!parsed) return undefined;
  return shielded ? unshieldValue(parsed) : parsed;
}

/** What this host adds to the language: the outside events a program can wait for. */
export const NORN_HOST_INTERFACE: string = nornHostInterface();
const HOST = readInterface(NORN_HOST_INTERFACE, "xmatrix.norn");
const SOURCES = hostSources(HOST);
const STD = readLibrary(NORN_STD, "std.norn", HOST);
const STD_LEGACY_V2 = readLibrary(NORN_STD_LEGACY_V2, "std.norn", HOST, { legacyKey: true });
const STD_LEGACY_V1 = readLibrary(NORN_STD_LEGACY_V1, "std.norn", HOST, { legacyKey: true });
const BUILTIN_LIBRARIES = loadBuiltinNornLibraries(HOST);

function loadProgramLibraries(
  extra?: Readonly<Record<string, string>>,
  pinnedBuiltins?: Readonly<Record<string, string>>,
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
  } else {
    orderedEntries = Object.entries(extra ?? {});
  }
  for (const [name, source] of orderedEntries) {
    const lib = readLibrary(source, `${name}.norn`, HOST, { name, libraries, ...(options?.legacyKey ? { legacyKey: true } : {}) });
    const errors = lib.diagnostics.filter(d => d.severity === "error");
    if (!lib.ok || errors.length) {
      return {
        libraries,
        refusal: `Library ${name}: ${errors.slice(0, 20).map(({ message, span }) => `${span.start.line}:${span.start.column} ${message}`).join("\n")}`,
      };
    }
    libraries[name] = lib;
  }
  return { libraries };
}

type Checked = { code: Code; targets: string[]; libraries: Readonly<Record<string, Library>> } | { refusal: string };
/** Checks a program against this host, `Std`, built-in libraries, and any Space libraries. */
export function checkNornProgram(
  source: string,
  options?: {
    libraries?: Readonly<Record<string, string>>;
    libraryProblems?: Readonly<Record<string, string>>;
    pinnedBuiltins?: Readonly<Record<string, string>>;
    stdSource?: string;
    legacyStd?: boolean | "v1" | "v2";
    legacyKey?: boolean;
  },
): Checked {
  const legacyKey = Boolean(options?.legacyKey || options?.legacyStd);
  const loaded = loadProgramLibraries(options?.libraries, options?.pinnedBuiltins, {
    source, libraryProblems: options?.libraryProblems, legacyKey,
  });
  if (loaded.refusal) return { refusal: loaded.refusal };
  const checkWithStd = (stdLib: Library): Checked => {
    const checked = checkSource(source, {
      host: HOST, std: stdLib, libraries: loaded.libraries, manifests: NORN_CONNECTOR_EVENT_MANIFESTS,
      ...(legacyKey ? { legacyKey: true } : {}),
    });
    const errors = checked.diagnostics.filter(d => d.severity === "error");
    if (!checked.ok || !checked.program || errors.length) {
      return { refusal: errors.slice(0, 20).map(({ message, span }) => `${span.start.line}:${span.start.column} ${message}`).join("\n") };
    }
    const libraryPrograms = Object.fromEntries(Object.entries(loaded.libraries).map(([name, lib]) => [name, lib.program]));
    return {
      code: compile(elaborate(checked.program, checked.reports), { std: stdLib.program, libraries: libraryPrograms, sources: SOURCES }),
      targets: [...new Set((checked.effects ?? []).flatMap(effect => effect.targets))].sort(),
      libraries: loaded.libraries,
    };
  };
  if (options?.stdSource) {
    const pinnedStd = options.stdSource === NORN_STD ? STD
      : options.stdSource === NORN_STD_LEGACY_V2 ? STD_LEGACY_V2
      : options.stdSource === NORN_STD_LEGACY_V1 ? STD_LEGACY_V1
      : readLibrary(options.stdSource, "std.norn", HOST, { legacyKey });
    return checkWithStd(pinnedStd);
  }
  if (options?.legacyStd === "v2") {
    const res = checkWithStd(STD_LEGACY_V2);
    if (!("refusal" in res)) return res;
  } else if (options?.legacyStd) {
    const res = checkWithStd(STD_LEGACY_V1);
    if (!("refusal" in res)) return res;
  }
  return checkWithStd(STD);
}

/** Pins a program's source and every referenced library by SHA-256 content hash. */
export function pinNornProgram(
  source: string,
  spaceLibraries?: Readonly<Record<string, string>>,
  libraryProblems?: Readonly<Record<string, string>>,
): ProgramPin | { refusal: string } {
  const parsed = parse(source);
  if (!parsed.ok) return { refusal: parsed.diagnostics.map(d => `${d.span.start.line}:${d.span.start.column} ${d.message}`).join("\n") };
  const loaded = loadProgramLibraries(spaceLibraries, undefined, { source, libraryProblems });
  if (loaded.refusal) return { refusal: loaded.refusal };
  return pinProgramDefinitions(parsed.program, loaded.libraries);
}

/** Computes a 3-way upgrade diff before updating a program or library. */
export function diffNornProgramUpgrade(
  before: { source: string; libraries?: Readonly<Record<string, string>>; libraryProblems?: Readonly<Record<string, string>> },
  after: { source: string; libraries?: Readonly<Record<string, string>>; libraryProblems?: Readonly<Record<string, string>> },
  ledger: Ledger = emptyLedger(0),
  now = 0,
): UpgradeDiff | { refusal: string } {
  const beforeParsed = parse(before.source);
  if (!beforeParsed.ok) return { refusal: beforeParsed.diagnostics.map(d => `${d.span.start.line}:${d.span.start.column} ${d.message}`).join("\n") };
  const afterParsed = parse(after.source);
  if (!afterParsed.ok) return { refusal: afterParsed.diagnostics.map(d => `${d.span.start.line}:${d.span.start.column} ${d.message}`).join("\n") };
  const loadedBefore = loadProgramLibraries(before.libraries, undefined, { source: before.source, libraryProblems: before.libraryProblems });
  if (loadedBefore.refusal) return { refusal: loadedBefore.refusal };
  const loadedAfter = loadProgramLibraries(after.libraries, undefined, { source: after.source, libraryProblems: after.libraryProblems });
  if (loadedAfter.refusal) return { refusal: loadedAfter.refusal };
  return diffProgramUpgrade({
    beforeProgram: beforeParsed.program, afterProgram: afterParsed.program, host: HOST, std: STD,
    beforeLibraries: loadedBefore.libraries, afterLibraries: loadedAfter.libraries, ledger, now, sources: SOURCES,
  });
}

/** Two-text read-only edit preview against an existing ledger without mutating it. */
export function previewNornEdit(
  beforeSource: string,
  afterSource: string,
  ledger: Ledger,
  now: number,
  options?: {
    beforeLibraries?: Readonly<Record<string, string>>;
    afterLibraries?: Readonly<Record<string, string>>;
    beforeLibraryProblems?: Readonly<Record<string, string>>;
    afterLibraryProblems?: Readonly<Record<string, string>>;
  },
): EditPreview | { refusal: string } {
  const isLegacy = (ledger.identityScheme ?? 1) <= 2;
  const legacyOpts = isLegacy ? { legacyKey: true, legacyStd: (ledger.identityScheme ?? 1) === 1 ? "v1" as const : "v2" as const } : {};
  const before = checkNornProgram(beforeSource, {
    ...(options?.beforeLibraries || options?.beforeLibraryProblems ? { libraries: options?.beforeLibraries, libraryProblems: options?.beforeLibraryProblems } : {}),
    ...legacyOpts,
  });
  if ("refusal" in before) return before;
  const after = checkNornProgram(afterSource, {
    ...(options?.afterLibraries || options?.afterLibraryProblems ? { libraries: options?.afterLibraries, libraryProblems: options?.afterLibraryProblems } : {}),
    ...legacyOpts,
  });
  if ("refusal" in after) return after;
  return previewEdit(before.code, after.code, ledger, now);
}

/** Read-only migration verification for legacy v1 ledgers. */
export function verifyNornLedgerMigration(
  source: string,
  legacyLedger: Ledger,
  now: number,
  steps: readonly MigrationStep[] = [],
  options?: { libraries?: Readonly<Record<string, string>>; legacyStd?: boolean },
): { migration: MigrationResult; report?: MigrationReport } | { refusal: string } {
  const checked = checkNornProgram(source, { ...options, legacyKey: true, legacyStd: options?.legacyStd ?? ((legacyLedger.identityScheme ?? 1) === 1) });
  if ("refusal" in checked) return checked;
  const migration = migrateLedger(checked.code, legacyLedger, now);
  if (!migration.ok) return { migration };
  return { migration, report: verifyMigration(checked.code, legacyLedger, now, steps) };
}

/** A holder that names an Agent this host starts: a harness by its name, or `@auto`. */
export const agentHolder = (holder: string): boolean => isAgentHolder(holder, parseHarnessCapabilityMentions(holder).length);
/** A holder that can only be a person. */
export const personHolder = (holder: string): boolean => isPersonHolder(holder, parseHarnessCapabilityMentions(holder).length);
/** An Agent Instance by its address in the conversation: `@claude:2`. */
export const instanceHolder = (holder: string): boolean => isInstanceHolder(holder);
const deliverable = (request: Pick<LedgerRequest, "holder" | "delegatedBy" | "action">): boolean =>
  Boolean(request.action) || agentHolder(request.holder) || personHolder(request.holder) || (Boolean(request.delegatedBy) && instanceHolder(request.holder));

export type NornAppRequest = LedgerRequest & { action: NonNullable<LedgerRequest["action"]> };
export const appRequest = (request: Pick<LedgerRequest, "action">): request is NornAppRequest => Boolean(request.action);

/** Who a request is asked of and what is asked, as a reader of the program's flow takes it in. */
export function nornRequestWords(request: Pick<LedgerRequest, "holder" | "text" | "verb" | "action" | "context">): { holder: string; text: string } {
  const { json, shielded } = shieldJson(request);
  const parsed = JSON.parse(nornRequestWordsJson(json, request.action ? appName(request.action.app) : "")) as { holder: string; text: string };
  return shielded ? unshieldValue(parsed) : parsed;
}

/** What the host answers a `prepare` it admitted with. */
export const nornPreparedReply = (request: LedgerRequest): Reply => ({ tag: "Answered", value: preparedAction(request) });

/** What a completed action answers: the receipt's words, its link, and any structured JSON fields. */
export const nornActionAnswer = (result: { summary: string; url?: string; data?: Readonly<Record<string, unknown>> }): Reply => {
  const sSum = shieldJson(result.summary);
  const sData = result.data ? shieldJson(result.data) : { json: "null", shielded: false };
  const parsed = JSON.parse(nornActionAnswerJson(
    JSON.parse(sSum.json) as string, Boolean(result.url), result.url ?? "", result.data !== undefined, sData.json,
  )) as Reply;
  return (sSum.shielded || sData.shielded) ? unshieldValue(parsed) : parsed;
};

function appRefusal(request: NornAppRequest): string | undefined {
  const refusal = nornAppRefusalStr(shieldJson(request).json, JSON.stringify(nornConnectorActionSpecs(request.action.app)));
  return refusal.length > 0 ? refusal : undefined;
}

/** Reads what a holder typed as the request's answer. */
export function readNornAnswer(request: Pick<LedgerRequest, "verb" | "form">, typed: string): { value: Value } | { refusal: string } {
  const isHostRep = request.form === null || (request.form.form.kind === "named" && request.form.definitions[request.form.form.name]?.kind === "host");
  if (request.verb === "run" && isHostRep) return { value: { type: "record", fields: { text: text(typed) } } };
  const wantsText = request.verb === "ask" || (request.verb === "run" && (request.form!.form.kind === "any" ||
    (request.form!.form.kind === "base" && request.form!.form.name === "string")));
  const parsed = parse(typed);
  const pass = parsed.ok ? evaluate(compile(parsed.program), emptyLedger(), 0, { steps: 100_000 }) : undefined;
  const value = pass?.status === "completed" && !pass.log.length ? pass.result : null;
  if (wantsText) return { value: value?.type === "string" ? value : text(typed) };
  return value ? { value } : { refusal: "The answer is not a Norn value, such as Sound or Flawed(\"why\")." };
}

/** The message that delivers a request to its holder. */
export function nornDelivery(request: LedgerRequest, requestRef: string, to: {
  there?: string; kept?: boolean; atWork?: boolean; handedOn?: boolean; withPerson?: boolean; delegation?: Delegation | null;
} = {}): { body: string; answerFrom: number } {
  const rShield = shieldJson(request);
  const oShield = shieldJson(to);
  const parsed = JSON.parse(nornDeliveryJson(rShield.json, requestRef, requestReferenceToken(requestRef), oShield.json)) as { body: string; answerFrom: number };
  return (rShield.shielded || oShield.shielded) ? unshieldValue(parsed) : parsed;
}

export type NornRequestCard = NornRequestCardMetadata;
export interface NornAsking { asker: string | null; otherwise: string | null; presentation?: NornRequestCardPresentation }
export type NornCardHolder = string | { kind: "person"; userId: string } | { kind: "agent"; instanceId?: string | null };

export function nornRequestCard(
  request: Pick<LedgerRequest, "verb" | "holder" | "text" | "about" | "context" | "options" | "by" | "delegatedBy">,
  requestRef: string,
  holder: NornCardHolder,
  asking: NornAsking = { asker: null, otherwise: null },
): NornRequestCard {
  const rShield = shieldJson(request);
  const aShield = shieldJson(asking);
  const parsed = JSON.parse(nornRequestCardJson(rShield.json, requestRef, JSON.stringify(holder), aShield.json)) as NornRequestCard;
  return (rShield.shielded || aShield.shielded) ? unshieldValue(parsed) : parsed;
}

export function nornAsking(program: { authorMention: string | null; source: string; askedWithCommand: boolean }): NornAsking {
  const otherwise = JSON.parse(nornAskingOtherwiseJson(program.source, program.askedWithCommand)) as string | null;
  const presentation = parseNornCardPresentation(program.source);
  return {
    asker: program.authorMention?.replace(/^@/u, "") ?? null,
    otherwise,
    ...(presentation ? { presentation } : {}),
  };
}

export function nornPersonBody(
  request: LedgerRequest,
  asking: NornAsking = { asker: null, otherwise: null },
  delegation: Delegation | null = null,
): string {
  const rShield = shieldJson(request);
  const aShield = shieldJson(asking);
  const dShield = shieldJson(delegation);
  const body = nornPersonBodyJson(rShield.json, aShield.json, dShield.json);
  return (rShield.shielded || aShield.shielded || dShield.shielded) ? unshieldValue(body) : body;
}

export function formatNornReplyValue(value: Value): string {
  const { json, shielded } = shieldJson(value);
  const res = formatNornReplyValueStr(json);
  return shielded ? unshieldValue(res) : res;
}

export function formatNornReplyText(
  reply: Reply,
  options: { otherwise?: string | null; omitPrivateRead?: boolean } = {},
): string | null {
  const { json, shielded } = shieldJson(reply);
  const hasOtherwise = options.otherwise !== undefined && options.otherwise !== null;
  const parsed = JSON.parse(formatNornReplyTextJson(json, hasOtherwise, options.otherwise ?? "", Boolean(options.omitPrivateRead))) as string | null;
  return parsed !== null && shielded ? unshieldValue(parsed) : parsed;
}

export function nornOutcomeText(holder: string, reply: Reply, otherwise: string | null = null): string {
  const { json, shielded } = shieldJson(reply);
  const res = nornOutcomeTextStr(holder, json, otherwise !== null, otherwise ?? "");
  return shielded ? unshieldValue(res) : res;
}

export function nornRequestResolution(input: {
  holder: string; actorKind: "person" | "agent"; actorId?: string | null; reply: Reply;
  otherwise?: string | null; delegatedBy?: string | null; answerMessageId?: string | null;
  source?: string | null; formAnswers?: Record<string, string[]>;
}): NornRequestResolution {
  const presentation = input.source ? parseNornCardPresentation(input.source) : undefined;
  let selectedValues: string[] = [];
  let resolvedFormAnswers = input.formAnswers;
  if (input.reply.tag === "Answered") {
    const candidateOptions: NornRequestOption[] = presentation?.richOptions?.length
      ? presentation.richOptions : [{ value: "Yes", label: "Yes" }, { value: "No", label: "No" }];
    const answerTextValue = formatNornReplyValue(input.reply.value);
    selectedValues = inferSelectedValuesFromAnswer(answerTextValue, candidateOptions, presentation?.selectionMode ?? "single");
    if (presentation?.questions?.length) {
      resolvedFormAnswers = parseNornFormAnswers(answerTextValue, presentation.questions, input.formAnswers);
    }
  }
  const { json, shielded } = shieldJson({
    holder: input.holder, actorKind: input.actorKind, actorId: input.actorId, reply: input.reply,
    otherwise: input.otherwise, delegatedBy: input.delegatedBy, answerMessageId: input.answerMessageId,
    selectedValues, resolvedFormAnswers,
  });
  const parsed = JSON.parse(nornRequestResolutionJson(json)) as NornRequestResolution;
  return shielded ? unshieldValue(parsed) : parsed;
}

export interface NornQuestion {
  verb: "ask" | "confirm" | "choose";
  who: string;
  question: string;
  options?: (string | NornRequestOption)[];
  richOptions?: NornRequestOption[];
  header?: string;
  multiple?: boolean;
  allowOther?: boolean;
  suggestions?: string[];
  by?: string;
  otherwise?: string;
}

function normalizeQuestionOptions(input: NornQuestion): { prompt: string; options: NornRequestOption[] } {
  if (input.verb === "confirm") {
    return {
      prompt: input.question,
      options: input.richOptions?.length === 2 ? input.richOptions : [{ value: "Yes", label: "Yes" }, { value: "No", label: "No" }],
    };
  }
  if (input.verb !== "choose") return { prompt: input.question, options: [] };
  const raw = input.richOptions?.length ? input.richOptions : (input.options ?? []);
  if (raw.length > 0) {
    const parsed: NornRequestOption[] = [];
    for (const item of raw) {
      const opt = typeof item === "string"
        ? parseNornRequestOptionShorthand(item)
        : (item.label?.trim() || item.value?.trim()
            ? {
                value: (item.value || item.label).trim(),
                label: (item.label || item.value).trim(),
                ...(item.description?.trim() ? { description: item.description.trim() } : {}),
                ...(item.preview?.trim() ? { preview: item.preview.trim() } : {}),
                ...(item.recommended ? { recommended: true } : {}),
                ...(item.takesWords || (item.value || "").includes("(") ? { takesWords: true } : {}),
              }
            : null);
      if (!opt) return { prompt: input.question, options: [] };
      parsed.push(opt);
    }
    return { prompt: input.question, options: parsed };
  }
  const extracted = JSON.parse(extractBodyBulletLinesJson(input.question)) as { prompt: string; bullets: string[] };
  if (extracted.bullets.length < 2) return { prompt: input.question, options: [] };
  const parsed: NornRequestOption[] = [];
  for (const b of extracted.bullets) {
    const opt = parseNornRequestOptionShorthand(b);
    if (!opt) return { prompt: input.question, options: [] };
    parsed.push(opt);
  }
  return { prompt: extracted.prompt, options: parsed };
}

function finalizeBuiltQuestionSource(
  built: { refusal: string } | { body: string; presentation: NornRequestCardPresentation | null },
): { source: string } | { refusal: string } {
  if ("refusal" in built) return built;
  const headerComment = serializeNornCardPresentation(built.presentation ?? undefined);
  const source = [...(headerComment ? [headerComment] : []), built.body].join("\n");
  const checked = checkNornProgram(source);
  return "refusal" in checked ? { refusal: checked.refusal } : { source };
}

export function nornQuestionSource(input: NornQuestion): { source: string } | { refusal: string } {
  const { prompt, options: richOptions } = normalizeQuestionOptions(input);
  const askGateOk = nornQuestionAskGate(input.verb, new Set(richOptions.map(o => o.value)).size);
  const built = JSON.parse(nornQuestionBuildJson(shieldJson({
    verb: input.verb, who: input.who, prompt, by: input.by, otherwise: input.otherwise,
    header: input.header, multiple: Boolean(input.multiple),
    ...(input.allowOther !== undefined ? { allowOther: input.allowOther } : {}),
    confirmHasCustomRich: input.verb === "confirm" && input.richOptions?.length === 2,
    suggestions: input.suggestions ?? [], richOptions, askGateOk,
  }).json)) as { refusal: string } | { body: string; presentation: NornRequestCardPresentation | null };
  return finalizeBuiltQuestionSource(built);
}

export function nornHarnessQuestionPrompt(questions: readonly NornRequestFormQuestion[]): string {
  return nornHarnessQuestionPromptJson(shieldJson(questions).json);
}

export function nornHarnessQuestionSource(input: {
  who: string; questions: readonly NornRequestFormQuestion[]; harnessBridge: NornRequestHarnessBridge;
}): { source: string } | { refusal: string } {
  const built = JSON.parse(nornHarnessQuestionBuildJson(
    input.who, shieldJson(input.questions).json, shieldJson(input.harnessBridge).json,
  )) as { refusal: string } | { body: string; presentation: NornRequestCardPresentation };
  return finalizeBuiltQuestionSource(built);
}

const MAX_DELIVERY_BYTES = 60 * 1024;

export function nornEndBody(ended: Ledger["ended"], onPage = false): string {
  const { json, shielded } = shieldJson(ended);
  const res = nornEndBodyStr(json, onPage);
  return shielded ? unshieldValue(res) : res;
}

export function nornEndDelivery(
  report: { authorInstanceId?: string | null },
  page?: { waitsOn: string[] },
): { quiet?: true; onlyInstanceId?: string; waitsOn?: string[] } {
  return JSON.parse(nornEndDeliveryJson(
    Boolean(report.authorInstanceId), report.authorInstanceId ?? "",
    page !== undefined, page ? JSON.stringify(page.waitsOn) : "[]",
  )) as { quiet?: true; onlyInstanceId?: string; waitsOn?: string[] };
}

/** @testonly */
export const plainAnswer = (value: Value): string => formatNornReplyValue(value);
export const plainResult = (value: Value): string => {
  const { json, shielded } = shieldJson(value);
  const res = plainResultStr(json);
  return shielded ? unshieldValue(res) : res;
};

export function nornPageEnd(program: {
  ended: Ledger["ended"]; requests: Record<string, LedgerRequest> | null;
  people: { userId: string; name: string }[]; authority: { userId: string; name: string | null };
}): { body: string; waitsOn: string[] } {
  const enrichedReqs = Object.values(program.requests ?? {}).map(r => ({ ...r, isPersonHolder: personHolder(r.holder) }));
  const { json, shielded } = shieldJson({
    ended: program.ended, requests: enrichedReqs, people: program.people, authority: program.authority,
  });
  const parsed = JSON.parse(nornPageEndJson(json, JSON.stringify(APP_DISPLAY_NAMES))) as { body: string; waitsOn: string[] };
  return shielded ? unshieldValue(parsed) : parsed;
}

const NORN_RECHECK_MS = 5 * 60_000;
export interface NornPassResult {
  status: "running" | "completed" | "failed";
  refusal?: string;
  returnedTo?: string;
  branches?: NornBranchChannel[];
  wakeChannels?: string[];
  holding?: string[];
  settledReply?: Reply;
}
export interface NornHoldUpdate { source: string; typeName: string; id: string; value: Value | null; notify?: boolean }
export type NornAct =
  | { requestId: string; epoch: number; reply: Reply | { typed: string }; formAnswers?: Record<string, string[]> }
  | { requestId: string; epoch: number; delegateTo: string; reason?: string }
  | { requestId: string; reclaim: true };

function delegationRefusal(request: LedgerRequest, to: string): string | undefined {
  const res = delegationRefusalStr(
    Object.keys(request.conditions ?? {}).length, to, agentHolder(to), personHolder(to), instanceHolder(to),
  );
  return res.length > 0 ? res : undefined;
}
const reference = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return `r${[...bytes].map(byte => "abcdefghijkmnpqrstuvwxyz23456789"[byte % 32]).join("")}`;
};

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
      const condRefusal = personHolder(request.holder)
        ? undefined
        : (JSON.parse(summonConditionsJson(JSON.stringify(request.conditions ?? {}))) as { refusal?: string }).refusal;
      const reason = !deliverable(request) ? `This host cannot deliver a request to ${request.holder} yet`
        : appRequest(request) ? appRefusal(request) ?? null
        : personHolder(request.holder) && Object.keys(request.conditions ?? {}).length ? `${request.holder} is a person: conditions such as ~repo apply to an Agent`
        : condRefusal ?? (utf8ByteLength(nornDelivery(request, reference()).body) > MAX_DELIVERY_BYTES ? "The request is too large to deliver in one message" : null);
      if (reason === null) continue;
      settle(ledger, request.id, request.holder, { tag: "Broke", reason }, now, request.epoch);
      undelivered = true;
    }
    if (!undelivered) return pass;
  }
}

export const NORN_SEEN_EVENTS_TTL_MS = 24 * 60 * 60 * 1_000;
export const NORN_SEEN_EVENTS_MAX_KEYS = 2_048;

export function compactNornSeenEvents(
  ledger: Ledger,
  nowMs: number,
  options: { ttlMs?: number; maxKeys?: number } = {},
): number {
  const seen = ledger.seenEvents;
  if (!seen) return 0;
  const res = JSON.parse(compactNornSeenEventsJson(
    JSON.stringify(seen), nowMs, options.ttlMs ?? NORN_SEEN_EVENTS_TTL_MS, Math.trunc(options.maxKeys ?? NORN_SEEN_EVENTS_MAX_KEYS),
  )) as { dropped: number; deleteField: boolean; seenEvents: Record<string, number> | null };
  if (res.deleteField) delete ledger.seenEvents;
  else if (res.seenEvents !== null) ledger.seenEvents = res.seenEvents;
  return res.dropped;
}

export function nornStep(
  act?: NornAct,
  occurred?: { id: string; streams: readonly NornStream[]; what: string; cloudEvent?: CloudEventInput },
  options?: {
    libraries?: Readonly<Record<string, string>>;
    replacePinnedLibraries?: boolean;
    pinDependencies?: boolean;
    holds?: readonly NornHoldUpdate[];
    editorConversationId?: string;
  },
): NornStep<NornPassResult> {
  return (state: NornProgramState) => {
    const ledger = state.ledger as Omit<Ledger, "occurrences"> & {
      occurrences: (Ledger["occurrences"][number] & { outsideEventId?: string })[];
      harnessAnswers?: Record<string, string[]>;
      pinnedLibraries?: Record<string, string>;
      pinnedStd?: string;
      pinnedBuiltinLibraries?: Record<string, string>;
      branchMeta?: Record<string, NornBranchChannel & { active: boolean }>;
      requestBranches?: Record<string, string>;
    };
    const now = Math.max(state.nowMs, ledger.startedAt);
    let scheme = ledger.identityScheme ?? 1;
    if (options?.replacePinnedLibraries) {
      const referenced = options.libraries ? selectReferencedLibraries(state.source, options.libraries) : {};
      if (Object.keys(referenced).length > 0) ledger.pinnedLibraries = referenced;
      else delete ledger.pinnedLibraries;
    } else if (options?.libraries && Object.keys(options.libraries).length > 0) {
      const referenced = selectReferencedLibraries(state.source, options.libraries);
      if (Object.keys(referenced).length > 0) ledger.pinnedLibraries = referenced;
    }
    const activeLibraries = options?.replacePinnedLibraries ? ledger.pinnedLibraries : (options?.libraries ?? ledger.pinnedLibraries);
    if (options?.replacePinnedLibraries && scheme === 2 && state.stopReason === null
      && Object.values(ledger.requests).every(r => r.reply !== null || r.verb === "spawn")) {
      const v3Check = checkNornProgram(state.source, {
        ...(activeLibraries && Object.keys(activeLibraries).length ? { libraries: activeLibraries } : {}),
        ...(ledger.pinnedBuiltinLibraries ? { pinnedBuiltins: ledger.pinnedBuiltinLibraries } : {}),
      });
      if (!("refusal" in v3Check)) {
        const carryover = JSON.parse(nornStepExtractV2CarryoverJson(JSON.stringify(ledger.entries))) as NonNullable<NonNullable<Ledger["continuation"]>["carryoverLoops"]>;
        for (const req of Object.values(ledger.requests)) {
          if (req.reply === null && req.verb === "spawn") { req.reply = { tag: "Cancelled" }; req.settledAt = now; }
        }
        ledger.identityScheme = 3;
        delete ledger.uniqueAddresses;
        ledger.pinnedStd = NORN_STD;
        ledger.pinnedBuiltinLibraries ??= { ...BUILTIN_NORN_LIBRARY_SOURCES };
        ledger.continuation = {
          codeId: v3Check.code.id, pinnedAst: v3Check.code.ast, nextSeq: Object.keys(ledger.requests).length,
          nextLoopOrdinal: 0, rootFiberId: "f0",
          fibers: { f0: { id: "f0", owner: { kind: "root" }, machine: start(v3Check.code, now), scope: "root", spawnOwner: null, deadlines: [], wait: null, loops: [] } },
          heldKinds: [],
          ...(carryover.length ? { carryoverLoops: carryover } : {}),
        };
        scheme = 3;
      }
    }
    const isLegacy = scheme <= 2;
    if (scheme >= 2 && (options?.pinDependencies || !ledger.pinnedStd)) {
      ledger.pinnedStd ??= scheme === 3 ? NORN_STD : NORN_STD_LEGACY_V2;
      ledger.pinnedBuiltinLibraries ??= { ...BUILTIN_NORN_LIBRARY_SOURCES };
    }
    if (options?.holds?.length && state.stopReason === null) {
      const branchChannels = Object.values(ledger.branchMeta ?? {}).map(b => b.channelId);
      const isSelfChannel = Boolean(options.editorConversationId && (options.editorConversationId === state.channelId || branchChannels.includes(options.editorConversationId)));
      const beforeOcc = ledger.occurrences.length;
      const beforeHolds = JSON.stringify(ledger.holds ?? null);
      for (const update of options.holds) {
        hold(ledger, holdKind(update.source, update.typeName), update.id, update.value, now, { notify: update.notify ?? !isSelfChannel });
      }
      if (!act && !occurred && !options.libraries && !options.replacePinnedLibraries
        && ledger.occurrences.length === beforeOcc && JSON.stringify(ledger.holds ?? null) === beforeHolds) {
        return { write: null, result: { status: "running" } };
      }
    }
    if (occurred && state.stopReason === null) {
      const legacyStreams = occurred.streams.filter(s => s.name !== "Events.events");
      const eventsStreams = occurred.streams.filter(s => s.name === "Events.events");
      let deliveredAny = false;
      let recordedError = false;
      if (legacyStreams.length > 0 && !ledger.occurrences.some(e => e.outsideEventId === occurred.id)) {
        for (const stream of legacyStreams) {
          occur(ledger, stream, text(occurred.what), now);
          ledger.occurrences.at(-1)!.outsideEventId = occurred.id;
        }
        deliveredAny = true;
      }
      if (eventsStreams.length > 0 && occurred.cloudEvent) {
        const spec = NORN_CONNECTOR_EVENT_MANIFESTS.find(m => m.app === occurred.cloudEvent!.app)?.events.find(e => e.kind === occurred.cloudEvent!.kind);
        const form = spec ? manifestEventForm(spec) : undefined;
        const res = deliverEvent(ledger, occurred.cloudEvent, now, { ...(form ? { form } : {}), matchSources: eventsStreams });
        if (res.delivered) deliveredAny = true;
        else if (res.errors?.length) recordedError = true;
      }
      if (!deliveredAny && !recordedError) return { write: null, result: { status: "running" } };
    }
    const prevRequests = new Map(state.requests.map(row => [row.requestId, row]));
    const draining = state.stopReason === NORN_REMOVED_FROM_PAGE;
    let refusal: string | undefined, returnedTo: string | undefined, nextDue: number | null = null, taken = false;
    let settledReply: Reply | undefined;
    let drainingRemaining = false;
    const said: { to: string; text: string }[] = [];
    let waits: unknown[] = [];
    let latestPassBranches: Pass["branches"] = [];
    let latestHolding: string[] = [];
    if (state.stopReason !== null && !draining) {
      stop(ledger, now, state.stopReason);
    } else {
      let checkedCode: Code | undefined;
      if (!draining) {
        const checked = checkNornProgram(state.source, {
          ...(activeLibraries && Object.keys(activeLibraries).length ? { libraries: activeLibraries } : {}),
          ...(ledger.pinnedBuiltinLibraries ? { pinnedBuiltins: ledger.pinnedBuiltinLibraries } : {}),
          ...(isLegacy ? { legacyKey: true } : {}),
          ...(ledger.pinnedStd ? { stdSource: ledger.pinnedStd } : { legacyStd: scheme === 1 ? "v1" : scheme === 2 ? "v2" : false }),
        });
        if ("refusal" in checked) {
          return {
            write: { retryAtMs: now + NORN_RECHECK_MS, ...(occurred ? { ledger } : {}) },
            result: { status: "running", refusal: `The program does not check on this build of the Hub yet:\n${checked.refusal}` },
          };
        }
        checkedCode = checked.code;
      } else {
        settleDue(ledger, now);
      }
      const asked = act ? ledger.requests[act.requestId] : undefined;
      if (act && asked && "reply" in act) {
        const read = "typed" in act.reply ? readNornAnswer(asked, act.reply.typed) : undefined;
        if (read && "refusal" in read) refusal = read.refusal;
        else {
          const reply: Reply = read ? { tag: "Answered", value: read.value } : act.reply as Reply;
          const told = ledger.delegations?.length ?? 0;
          taken = settle(ledger, asked.id, asked.holder, reply, now, act.epoch);
          returnedTo = (ledger.delegations ?? []).slice(told).find(e => e.kind === "returned")?.to;
          if (returnedTo) taken = true;
          else if (!taken) refusal = ledger.evidence.at(-1)?.reason ?? "The answer was not taken";
          else settledReply = reply;
        }
      } else if (act && asked && "delegateTo" in act) {
        refusal = delegationRefusal(asked, act.delegateTo) ?? delegate(ledger, asked.id, asked.holder, act.delegateTo, now,
          { epoch: act.epoch, ...(act.reason ? { reason: act.reason } : {}) }) ?? undefined;
        taken = refusal === undefined;
      } else if (act && asked) {
        refusal = asked.delegatedBy ? reclaim(ledger, asked.id, asked.delegatedBy, now) ?? undefined : "The request is not delegated";
        taken = refusal === undefined;
      }
      for (const row of state.requests) {
        const request = ledger.requests[row.requestId];
        if (!row.abandoned || request?.reply !== null || request.epoch !== row.epoch) continue;
        const isApp = appRequest(request);
        const person = !isApp && personHolder(request.holder);
        const handedOn = !isApp && ledger.evidence.some(e => e.request === request.id && e.reason === NORN_HANDED_ON_REASON);
        if (!isApp && !draining && !person && row.brokeOff && nornBrokeHandoffGate(handedOn ? 1 : 0, false) === "hand_on_once") {
          ledger.evidence.push({
            request: request.id, holder: request.holder, at: now, reason: NORN_HANDED_ON_REASON,
            reply: { tag: "Broke", reason: "The Agent's work on this request broke off without an answer" },
          });
          request.epoch++;
          continue;
        }
        settle(ledger, request.id, request.holder, {
          tag: "Broke", reason: nornStepAbandonedReason(isApp, request.verb, person, request.holder, handedOn),
        }, now, row.epoch);
      }
      if (draining) {
        const delegatedIds = new Set((ledger.delegations ?? []).map(e => e.request));
        const inFlight: LedgerRequest[] = [];
        for (const request of Object.values(ledger.requests)) {
          if (request.reply !== null || request.verb === "spawn") continue;
          const row = prevRequests.get(request.id);
          const wasDelegated = Boolean(request.delegatedBy) || delegatedIds.has(request.id);
          if ((appRequest(request) && request.verb === "prepare") || (!row?.delivered && !wasDelegated)) {
            request.reply = { tag: "Cancelled" };
            request.settledAt = now;
            continue;
          }
          inFlight.push(request);
        }
        if (inFlight.length === 0) stop(ledger, now, state.stopReason!);
        else {
          for (const request of inFlight) if (request.by !== null && (nextDue === null || request.by < nextDue)) nextDue = request.by;
          drainingRemaining = true;
        }
      } else {
        nornPasses(checkedCode!, ledger, now, pass => {
          nextDue = pass.nextDue;
          latestPassBranches = pass.branches;
          if (act && asked && "reply" in act) {
            const validationError = pass.validationErrors?.find(err => err.id === asked.id);
            if (validationError) { refusal = validationError.reason; taken = false; settledReply = undefined; }
          }
          const streams = [...(pass.waiting?.targets ?? []).flatMap(t => t.kind === "stream" ? [t.source] : []), ...pass.listening];
          const uniqueStreams = streams.filter((s, idx) => streams.findIndex(o => eventKey(o) === eventKey(s)) === idx);
          const heldKinds = new Set<string>(pass.holding);
          for (const stream of uniqueStreams) {
            if (stream.name === "Holds.members" && stream.args[0]) {
              try { heldKinds.add(holdKindKey(stream.args[0])); } catch { /* ignore */ }
            } else if (stream.name === "Holds.changes" && stream.args[0]?.type === "variant" && stream.args[0].name === "Held" && stream.args[0].args[0]) {
              try { heldKinds.add(holdKindKey(stream.args[0].args[0])); } catch { /* ignore */ }
            }
          }
          latestHolding = [...heldKinds];
          waits = [...uniqueStreams, ...latestHolding.map(kind => ({ type: "hold", kind }))];
          said.push(...pass.said);
          for (const entry of pass.log) {
            if (entry.kind === "handlerFailed") said.push({ to: "", text: `A round of this program did not succeed: ${show(entry.reply)}` });
          }
        });
      }
    }
    if (act && !taken && refusal === undefined) refusal = "The request has already ended";
    const activeBranches: NornBranchChannel[] = [];
    if (state.pageId && state.pageName) {
      if (drainingRemaining) {
        if (ledger.branchMeta) {
          const activeBranchKeys = new Set(
            Object.values(ledger.requests).filter(r => r.reply === null && r.verb !== "spawn")
              .map(r => ledger.requestBranches?.[r.id]).filter((k): k is string => Boolean(k)),
          );
          for (const entry of Object.values(ledger.branchMeta)) {
            entry.active = activeBranchKeys.has(entry.key);
            if (entry.active) activeBranches.push({ key: entry.key, label: entry.label, scope: entry.scope, channelId: entry.channelId });
          }
        }
      } else {
        const planned = JSON.parse(nornStepPlanBranchesJson(shieldJson({
          latestPassBranches,
          requests: Object.values(ledger.requests),
          existingRequestBranches: ledger.requestBranches ?? {},
        }).json)) as {
          descriptors: { key: string; label: string; scope: string; active: boolean }[];
          requestBranchAssignments: Record<string, string>;
        };
        if (planned.descriptors.length > 0 || ledger.branchMeta) {
          const meta = (ledger.branchMeta ??= {});
          const reqBranches = (ledger.requestBranches ??= {});
          for (const existing of Object.values(meta)) existing.active = false;
          for (const desc of planned.descriptors) {
            meta[desc.key] = {
              key: desc.key, label: desc.label, scope: desc.scope,
              channelId: nornBranchConversationId(state.pageId, state.pageName, desc.key), active: desc.active,
            };
          }
          for (const [reqId, branchKey] of Object.entries(planned.requestBranchAssignments)) {
            reqBranches[reqId] = branchKey;
          }
          for (const entry of Object.values(meta)) {
            if (entry.active) activeBranches.push({ key: entry.key, label: entry.label, scope: entry.scope, channelId: entry.channelId });
          }
        }
      }
    }
    const status = ledger.ended ? ledger.ended.status : "running";
    const indexedRequests = Object.values(ledger.requests)
      .filter(r => r.verb !== "spawn" && (prevRequests.has(r.id) || r.reply === null))
      .map(r => {
        const branchKey = ledger.requestBranches?.[r.id];
        const branchChannelId = branchKey ? ledger.branchMeta?.[branchKey]?.channelId : undefined;
        return {
          requestId: r.id, requestRef: prevRequests.get(r.id)?.requestRef ?? reference(),
          epoch: r.epoch, holder: r.holder, settled: r.reply !== null, delegated: Boolean(r.delegatedBy),
          ...(branchChannelId ? { channelId: branchChannelId } : {}),
        };
      });
    const wakeSet = new Set<string>();
    if (status !== "running" || said.length > 0) wakeSet.add(state.channelId);
    for (const req of indexedRequests) {
      const targetChannel = req.channelId ?? state.channelId;
      const prev = prevRequests.get(req.requestId);
      if (!prev || prev.epoch !== req.epoch || prev.settled !== req.settled || (!req.settled && !prev.delivered)) wakeSet.add(targetChannel);
    }
    if (ledger.branchMeta) {
      const activeBranchIds = new Set(activeBranches.map(b => b.channelId));
      for (const entry of Object.values(ledger.branchMeta)) {
        if (wakeSet.has(entry.channelId) && !activeBranchIds.has(entry.channelId)) {
          activeBranches.push({ key: entry.key, label: entry.label, scope: entry.scope, channelId: entry.channelId });
          activeBranchIds.add(entry.channelId);
        }
      }
    }
    if (act && "reply" in act && act.formAnswers && settledReply?.tag === "Answered" &&
        refusal === undefined && !returnedTo && state.programId.startsWith(NORN_HARNESS_PREFIX)) {
      ledger.harnessAnswers = act.formAnswers;
    }
    compactNornSeenEvents(ledger, now);
    const write: NornProgramWrite = {
      ledger, state: status, nextDueMs: ledger.ended ? null : nextDue,
      ...(drainingRemaining ? { stopReason: state.stopReason } : {}),
      requests: indexedRequests, waits,
      notices: said.map(({ to, text: body }) => ({ noticeId: reference(), recipient: to, body })),
    };
    return {
      write,
      result: {
        status,
        ...(refusal === undefined ? {} : { refusal }),
        ...(returnedTo ? { returnedTo } : {}),
        ...(activeBranches.length ? { branches: activeBranches } : {}),
        ...(wakeSet.size ? { wakeChannels: [...wakeSet] } : {}),
        ...(latestHolding.length ? { holding: latestHolding } : {}),
        ...(settledReply && refusal === undefined && !returnedTo ? { settledReply } : {}),
      },
    };
  };
}

export function nornProgramProblems(
  body: string,
  spaceCatalog?: SpaceLibraryCatalog,
): { source: string; problem: string }[] {
  const catalog = spaceCatalog ?? collectSpaceLibraries([{ pageId: "self", body }]);
  const libProblems = nornLibBlocks(body).flatMap(block => {
    const tag = block.edition === undefined ? `\`\`\`norn lib ${block.name}` : `\`\`\`norn ${block.edition} lib ${block.name}`;
    if (block.problem) return [{ source: tag, problem: block.problem }];
    if (catalog.problems[block.name]) return [{ source: tag, problem: catalog.problems[block.name]! }];
    const loaded = loadProgramLibraries({ ...catalog.libraries, [block.name]: block.source }, undefined, {
      seedNames: [block.name], libraryProblems: catalog.problems,
    });
    return loaded.refusal ? [{ source: tag, problem: loaded.refusal }] : [];
  });
  const libraries = Object.keys(catalog.libraries).length ? catalog.libraries : undefined;
  const libraryProblems = Object.keys(catalog.problems).length ? catalog.problems : undefined;
  const runProblems = nornBlocks(body).flatMap(block => {
    const problem = nornBlockProblem(block, libraries, libraryProblems);
    return problem === undefined ? [] : [{ source: nornBlockSource(block.name, block.edition), problem }];
  });
  const factProblems = nornFactBlocks(body).flatMap(block => {
    const tag = block.edition === undefined ? `\`\`\`norn facts ${block.typeName}` : `\`\`\`norn ${block.edition} facts ${block.typeName}`;
    const checked = checkPageFactBlock(block, catalog);
    return checked.ok ? [] : [{ source: tag, problem: checked.problem }];
  });
  return [...libProblems, ...factProblems, ...runProblems];
}

export const nornBlockSource = (name: string, edition?: string): string =>
  mbtNornBlockSource(name, edition !== undefined, edition ?? "");

export const nornStartLedger = (nowMs: number): Ledger => emptyLedger(nowMs);

export type NornStream = Extract<Value, { type: "source" }>;

export function isNornStream(value: unknown): value is NornStream {
  if (!value || typeof value !== "object") return false;
  return isNornStreamJson(shieldJson(value).json);
}

export const eventsStream = (app: string, kind: string, source?: string, subject?: string) => (stream: NornStream): boolean =>
  matchesEventsStreamJson(shieldJson(stream).json, app, kind, source !== undefined, source ?? "", subject !== undefined, subject ?? "");

export const githubStream = (kind: "ci-failed" | "merged", repository: string) => (stream: NornStream): boolean =>
  matchesGithubStreamJson(shieldJson(stream).json, kind, repository);

export const appStream = (provider: string, feature: string) => (stream: NornStream): boolean =>
  matchesAppStreamJson(shieldJson(stream).json, provider, feature);
