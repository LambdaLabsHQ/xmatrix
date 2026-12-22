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
  type Form, type Library, type ProgramPin, type ReportForm, type UpgradeDiff,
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
import { eventKey, number, show, text, unit, type Value } from "./vendor/norn/runtime/value";
import {
  BUILTIN_NORN_LIBRARY_SOURCES, loadBuiltinNornLibraries, nornActionStatement, nornConnectorActionSpecs, NORN_CONNECTOR_EVENT_MANIFESTS,
} from "./norn-libraries";
import { nornBranchConversationId, type NornBranchChannel } from "./norn-branches";

/**
 * The xMatrix host of Norn (docs/architecture/norn-host.md): what a program
 * in a message is, how one pass over its ledger goes, and what a request
 * looks like to the Agent that holds it. Nothing here reads or writes: the
 * database layer runs `nornStep` while it holds the program's row.
 */

/** A `norn run` (or `norn <edition> run`) block of a text, and why it does not run when it cannot. */
export interface NornBlock { name: string; source: string; edition?: string; problem?: string }
/** A `norn 1 lib <Name>` Space library block on a Page. */
export interface NornLibBlock { name: string; source: string; edition?: string; problem?: string }
/** A `norn 1 facts <Type>` fact block on a Page. */
export interface NornFactBlock { typeName: string; source: string; edition?: string; problem?: string }

/** Extracts top-level `norn 1 lib <Name>` library blocks from Markdown text. */
export function nornLibBlocks(body: string): NornLibBlock[] {
  const root = parseMarkdown(body) as { children?: { type?: string; lang?: string | null; meta?: string | null; value?: string }[] };
  const blocks = (root.children ?? []).flatMap(node => {
    const block = node.type === "code" ? nornLibBlock([node.lang, node.meta].filter(Boolean).join(" ")) : null;
    return block ? [{ ...block, source: node.value ?? "" }] : [];
  });
  return blocks.map(block => block.problem || blocks.filter(other => other.name === block.name).length < 2 ? block
    : { ...block, problem: `Two library blocks are named ${block.name}; rename one.` });
}

/** Extracts top-level `norn 1 facts <Type>` fact blocks from Markdown text. */
export function nornFactBlocks(body: string): NornFactBlock[] {
  const root = parseMarkdown(body) as { children?: { type?: string; lang?: string | null; meta?: string | null; value?: string }[] };
  const blocks = (root.children ?? []).flatMap(node => {
    const block = node.type === "code" ? nornFactsBlock([node.lang, node.meta].filter(Boolean).join(" ")) : null;
    return block ? [{ ...block, source: node.value ?? "" }] : [];
  });
  return blocks.map(block => block.problem || blocks.filter(other => other.typeName === block.typeName).length < 2 ? block
    : { ...block, problem: `Two fact blocks declare ${block.typeName} on this page; keep only one.` });
}

/** Stable fingerprint of a Page's `norn 1 facts` blocks: prose-only edits produce the exact same key. */
export const pageFactsKey = (body: string): string => JSON.stringify(
  nornFactBlocks(body).map(b => [b.typeName, b.edition ?? "", b.source, b.problem ?? ""]),
);

/** Checks one `norn 1 facts <Type>` block against the Space's libraries and returns its Norn value or refusal. */
export function checkPageFactBlock(
  block: NornFactBlock,
  spaceCatalog?: SpaceLibraryCatalog,
): { ok: true; value: Value } | { ok: false; problem: string } {
  if (block.problem) return { ok: false, problem: block.problem };
  const seedNames = referencedLibraryNames(`let _fact: ${block.typeName} = (\n${block.source}\n)\n`);
  const dot = block.typeName.indexOf(".");
  if (dot > 0) seedNames.add(block.typeName.slice(0, dot));
  const loaded = loadProgramLibraries(spaceCatalog?.libraries, undefined, {
    seedNames,
    libraryProblems: spaceCatalog?.problems,
  });
  if (loaded.refusal) return { ok: false, problem: loaded.refusal };
  const checked = checkFacts(block.source, block.typeName, { host: HOST, std: STD, libraries: loaded.libraries });
  if (!checked.ok) {
    return { ok: false, problem: checked.diagnostics.map(d => d.message).join("\n") };
  }
  return { ok: true, value: checked.value };
}

/** Map of valid Space library sources defined on a Page body. */
export function pageSpaceLibraries(body: string): Record<string, string> {
  const libs: Record<string, string> = {};
  for (const block of nornLibBlocks(body)) {
    if (!block.problem && block.name) libs[block.name] = block.source;
  }
  return libs;
}

/** Reserved module names provided by the language or host that Space libraries cannot shadow. */
export const RESERVED_NORN_LIBRARY_NAMES: ReadonlySet<string> = new Set([
  "Std", "Events", "Actions", "Holds", "Admission", ...Object.keys(BUILTIN_NORN_LIBRARY_SOURCES),
]);

/** Resolved Space-wide library catalog across all readable Pages in a Space. */
export interface SpaceLibraryCatalog {
  libraries: Record<string, string>;
  problems: Record<string, string>;
}

/**
 * Collects top-level `norn 1 lib <Name>` blocks across a Space's readable Pages.
 * Optional `override` substitutes an unsaved or newly edited Page body in place
 * of its stored revision. Cross-page name collisions and built-in module
 * shadowing are recorded in `problems` and omitted from `libraries`.
 */
export function collectSpaceLibraries(
  pages: ReadonlyArray<{ pageId: string; title?: string; body: string }>,
  override?: { pageId: string; body: string },
): SpaceLibraryCatalog {
  const effective = override
    ? [
      ...pages.map(page => page.pageId === override.pageId ? { ...page, body: override.body } : page),
      ...(pages.some(page => page.pageId === override.pageId) ? [] : [{ pageId: override.pageId, body: override.body }]),
    ]
    : [...pages];
  const libraries: Record<string, string> = {};
  const problems: Record<string, string> = {};
  const owners = new Map<string, string[]>();
  for (const page of effective) {
    for (const block of nornLibBlocks(page.body)) {
      if (!block.name) continue;
      if (block.problem) {
        problems[block.name] ??= block.problem;
        continue;
      }
      if (RESERVED_NORN_LIBRARY_NAMES.has(block.name)) {
        problems[block.name] = `Library ${block.name} conflicts with built-in module ${block.name}; rename it.`;
        continue;
      }
      const list = owners.get(block.name) ?? [];
      list.push(page.pageId);
      owners.set(block.name, list);
      if (list.length === 1) {
        libraries[block.name] = block.source;
      } else {
        delete libraries[block.name];
        problems[block.name] = `Library ${block.name} is defined on multiple pages (${list.map(id => `page:${id}`).join(", ")}); rename or remove one.`;
      }
    }
  }
  return { libraries, problems };
}

/** Walks a parsed Norn AST node to collect every module name referenced by `open`, `needs`, qualified values, or qualified types/constructors. */
function collectAstModuleRefs(node: unknown, out: Set<string>): void {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectAstModuleRefs(item, out);
    return;
  }
  const rec = node as Record<string, unknown>;
  const kind = rec.kind;
  if ((kind === "Open" || kind === "Needs" || kind === "QualifiedIdentifier") && typeof rec.module === "string") {
    out.add(rec.module);
  }
  if ((kind === "TypeName" || kind === "Constructor" || kind === "ConstructorPattern")
    && typeof rec.name === "string" && rec.name.includes(".")) {
    out.add(rec.name.slice(0, rec.name.indexOf(".")));
  }
  for (const [key, value] of Object.entries(rec)) {
    if (key === "span") continue;
    collectAstModuleRefs(value, out);
  }
}

/** Module names directly referenced by a Norn program or library source. */
export function referencedLibraryNames(source: string): Set<string> {
  const out = new Set<string>();
  const parsed = parse(source);
  if (parsed.ok) collectAstModuleRefs(parsed.program, out);
  return out;
}

/**
 * Resolves the transitive Space library dependencies of `source` in topological
 * dependency order. Unreferenced libraries in `catalog` (including broken draft
 * libraries on unrelated pages) are skipped so they never break other programs.
 */
export function resolveProgramLibraries(
  source: string,
  catalog: Readonly<Record<string, string>>,
  problems?: Readonly<Record<string, string>>,
  seedNames?: Iterable<string>,
): { libraries: Record<string, string>; order: string[] } | { refusal: string } {
  const roots = seedNames ? [...seedNames] : [...referencedLibraryNames(source)];
  const visited = new Set<string>();
  const visiting: string[] = [];
  const order: string[] = [];

  const visit = (name: string): string | undefined => {
    if (problems?.[name]) return problems[name];
    if (!(name in catalog)) return undefined;
    if (visited.has(name)) return undefined;
    const cycleAt = visiting.indexOf(name);
    if (cycleAt !== -1) {
      return `Circular library dependency: ${[...visiting.slice(cycleAt), name].join(" -> ")}`;
    }
    visiting.push(name);
    for (const dep of referencedLibraryNames(catalog[name]!)) {
      if (dep === name) continue;
      const err = visit(dep);
      if (err) return err;
    }
    visiting.pop();
    visited.add(name);
    order.push(name);
    return undefined;
  };

  for (const root of roots) {
    const err = visit(root);
    if (err) return { refusal: err };
  }
  const libraries: Record<string, string> = {};
  for (const name of order) libraries[name] = catalog[name]!;
  return { libraries, order };
}

/** Returns only the transitive Space libraries from `catalog` referenced by `source`, in dependency order. */
export function selectReferencedLibraries(
  source: string,
  catalog: Readonly<Record<string, string>>,
): Record<string, string> {
  const resolved = resolveProgramLibraries(source, catalog);
  return "refusal" in resolved ? {} : resolved.libraries;
}

function parseNornRunBlocks(body: string): NornBlock[] {
  const root = parseMarkdown(body) as { children?: { type?: string; lang?: string | null; meta?: string | null; value?: string }[] };
  return (root.children ?? []).flatMap(node => {
    const block = node.type === "code" ? nornRunBlock([node.lang, node.meta].filter(Boolean).join(" ")) : null;
    return block ? [{ ...block, source: node.value ?? "" }] : [];
  });
}

/**
 * The programs a text carries: its top-level fenced blocks tagged `norn run`
 * (`nornRunBlock`), each under its name. A block tagged `norn` alone is only
 * shown, and so is one inside a quote. Every block tagged `norn run` is here,
 * so one that runs nothing says why instead of being passed over; whether its
 * program checks is `checkNornProgram`'s to say.
 */
export function nornBlocks(body: string): NornBlock[] {
  const blocks = parseNornRunBlocks(body);
  // A name used twice names nothing: neither block runs until one is renamed.
  return blocks.map(block => block.problem || blocks.filter(other => other.name === block.name).length < 2 ? block
    : { ...block, problem: `Two blocks are named ${block.name}; rename one.` });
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

/**
 * Guards an atomic Page edit (`current` -> `target`) against silently removing
 * or breaking any currently running `norn run` block (or a Space library it
 * depends on). Only programs present in `current` and currently running are
 * checked, so unrelated edits on a page with an already-broken block still go
 * through. Callers that intentionally stop and remove a running program list
 * its block name in `removePrograms`.
 */
export function guardRunningNornBlocks(
  current: string,
  target: string,
  runningPrograms: ReadonlyArray<{ name: string }>,
  options?: {
    removePrograms?: ReadonlySet<string>;
    extraLibraries?: Readonly<Record<string, string>>;
  },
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
      violations.push({
        name,
        reason: "removed",
        detail: `Running program \`${name}\` would be removed from the page.`,
      });
      continue;
    }
    if (after.problem) {
      // An unsupported future edition header keeps the running program alive while reporting a notice.
      if (after.edition !== undefined && !isSupportedNornEdition(after.edition)) continue;
      if (!before.problem) violations.push({ name, reason: "broken", detail: after.problem });
      continue;
    }
    if (after.source === before.source && !libsChanged) continue;
    const afterChecked = checkNornProgram(after.source, targetLibOpts);
    if (!("refusal" in afterChecked)) continue;
    const beforeChecked = before.problem
      ? { refusal: before.problem }
      : checkNornProgram(before.source, currentLibOpts);
    if (!("refusal" in beforeChecked)) {
      violations.push({ name, reason: "broken", detail: afterChecked.refusal });
    }
  }
  return violations;
}

/** A top-level `norn run` block in a Channel message, with its 0-based position among the message's `norn run` blocks. */
export interface NornMessageBlock extends NornBlock { index: number }

/**
 * The programs a message starts: each top-level `norn run` (or `norn 1 run`)
 * block in document order. Unlike a Page, blocks in a message are addressed by
 * position, so multiple unnamed or same-named blocks each start independently.
 */
export function nornProgramsIn(body: string): NornMessageBlock[] | { refusal: string } | undefined {
  const blocks = parseNornRunBlocks(body);
  if (!blocks.length) return undefined;
  if (blocks.length > MAX_MESSAGE_NORN_PROGRAMS) {
    return { refusal: `A message can start at most ${MAX_MESSAGE_NORN_PROGRAMS} programs: it has ${blocks.length} \`norn run\` blocks.` };
  }
  return blocks.map((block, index) => ({ ...block, index }));
}

/**
 * What this host adds to the language: the outside events a program can wait
 * for. Each is a stream of what happened, in words, with its link when it has
 * one. The Hub tells a program of an event only while the program's authority
 * may use its Space's connected apps.
 */
export const NORN_HOST_INTERFACE = `// A workflow failed on the default branch of the repository "owner/repo".
external ciFailed: (string) => stream<string>

// A pull request was merged into the default branch of the repository "owner/repo".
external prMerged: (string) => stream<string>

// A connected app delivered an event: appEvent("sentry", ~feature="issue.created").
external appEvent: (string, ~feature: string=?) => stream<string>
`;
const HOST = readInterface(NORN_HOST_INTERFACE, "xmatrix.norn");
const SOURCES = hostSources(HOST);
/** The standard library, for a program that writes `open Std`: `routine`, `decide`, `remind`, `followUp`, `schedule`, `all`, `race`, `quorum`. */
const STD = readLibrary(NORN_STD, "std.norn", HOST);
/** Legacy v2 standard library snapshot pinned for unmigrated v2 replay ledgers. */
const STD_LEGACY_V2 = readLibrary(NORN_STD_LEGACY_V2, "std.norn", HOST, { legacyKey: true });
/** Pre-edition-1 standard library snapshot pinned for legacy v1 ledgers so AST node IDs stay byte-for-byte identical. */
const STD_LEGACY_V1 = readLibrary(NORN_STD_LEGACY_V1, "std.norn", HOST, { legacyKey: true });
/** Built-in application libraries layered on `Events` and `Actions`: `GitHub`, `Gmail`, `X`. */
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
    const lib = readLibrary(source, `${name}.norn`, HOST, {
      name,
      libraries,
      ...(options?.legacyKey ? { legacyKey: true } : {}),
    });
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
/** Checks a program against this host, `Std` (or pinned/legacy `Std`), built-in `GitHub`/`Gmail` libraries, and any Space libraries. */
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
    source,
    libraryProblems: options?.libraryProblems,
    legacyKey,
  });
  if (loaded.refusal) return { refusal: loaded.refusal };
  const checkWithStd = (stdLib: Library): Checked => {
    const checked = checkSource(source, {
      host: HOST,
      std: stdLib,
      libraries: loaded.libraries,
      manifests: NORN_CONNECTOR_EVENT_MANIFESTS,
      ...(legacyKey ? { legacyKey: true } : {}),
    });
    const errors = checked.diagnostics.filter(diagnostic => diagnostic.severity === "error");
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
    const legacyResult = checkWithStd(STD_LEGACY_V2);
    if (!("refusal" in legacyResult)) return legacyResult;
  } else if (options?.legacyStd) {
    const legacyResult = checkWithStd(STD_LEGACY_V1);
    if (!("refusal" in legacyResult)) return legacyResult;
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

/** Computes a 3-way upgrade diff (interface diff + effect lock diff + ledger diff) before updating a program or library. */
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
    beforeProgram: beforeParsed.program,
    afterProgram: afterParsed.program,
    host: HOST,
    std: STD,
    beforeLibraries: loadedBefore.libraries,
    afterLibraries: loadedAfter.libraries,
    ledger,
    now,
    sources: SOURCES,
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
  const before = checkNornProgram(beforeSource, {
    ...(options?.beforeLibraries || options?.beforeLibraryProblems
      ? { libraries: options?.beforeLibraries, libraryProblems: options?.beforeLibraryProblems } : {}),
    ...(isLegacy ? { legacyKey: true, legacyStd: (ledger.identityScheme ?? 1) === 1 ? "v1" : "v2" } : {}),
  });
  if ("refusal" in before) return before;
  const after = checkNornProgram(afterSource, {
    ...(options?.afterLibraries || options?.afterLibraryProblems
      ? { libraries: options?.afterLibraries, libraryProblems: options?.afterLibraryProblems } : {}),
    ...(isLegacy ? { legacyKey: true, legacyStd: (ledger.identityScheme ?? 1) === 1 ? "v1" : "v2" } : {}),
  });
  if ("refusal" in after) return after;
  return previewEdit(before.code, after.code, ledger, now);
}

/**
 * Read-only migration verification for legacy v1 ledgers: never mutates the
 * input ledger and fails closed (`keepLegacy: true`) on any ambiguity.
 */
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
  const report = verifyMigration(checked.code, legacyLedger, now, steps);
  return { migration, report };
}

/** A holder that names an Agent this host starts: a harness by its name, or `@auto` (optionally with `?` reuse sugar). */
export const agentHolder = (holder: string): boolean =>
  /^@auto\??$/u.test(holder) || (!holder.includes(":") && parseHarnessCapabilityMentions(holder).length === 1);
/**
 * A holder that can only be a person: a name that is no harness and no
 * Instance address. Who that is, and whether anyone is, is known only where
 * the request is delivered: the conversation's people are read there.
 */
export const personHolder = (holder: string): boolean => holder.startsWith("@") && !holder.includes(":") && !agentHolder(holder);
/** An Agent Instance by its address in the conversation: `@claude:2`. */
export const instanceHolder = (holder: string): boolean => /^@[^\s@:()]{1,80}:[1-9]\d{0,8}$/u.test(holder);
/**
 * Whom this host can deliver a request to: a harness by its name or `@auto`,
 * each delivery starting a new Run of it, or a person by name. An Instance by
 * its address only holds a request its holder delegated to it there: a
 * program asks by name, and a new Run takes it.
 */
const deliverable = (request: Pick<LedgerRequest, "holder" | "delegatedBy" | "action">): boolean =>
  Boolean(request.action) || agentHolder(request.holder) || personHolder(request.holder) || (Boolean(request.delegatedBy) && instanceHolder(request.holder));

/**
 * A request of a connected app (Norn spec §6.3): `Actions.prepare`, which
 * fixes what will be done and has it admitted, or `Actions.perform`, which
 * does it once. The host holds it; no Agent and no person is delivered it.
 */
export type NornAppRequest = LedgerRequest & { action: NonNullable<LedgerRequest["action"]> };
export const appRequest = (request: Pick<LedgerRequest, "action">): request is NornAppRequest => Boolean(request.action);
/** A connected app by the name people know it by. */
const appName = (app: string): string => APP_CONNECTOR_PROVIDER_MANIFESTS.find(manifest => manifest.id === app)?.name ?? app;
/**
 * Who a request is asked of and what is asked, as a reader of the program's
 * flow takes it in. A request of a connected app reads as the app and what it
 * is to do, never as the host's own holder name.
 */
export function nornRequestWords(request: Pick<LedgerRequest, "holder" | "text" | "verb" | "action" | "context">): { holder: string; text: string } {
  if (!request.action) return { holder: request.holder, text: request.text };
  return { holder: `@${appName(request.action.app)}`, text: request.verb === "prepare"
    ? `Approve ${request.text}${request.context ? `: ${request.context}` : ""}`
    : request.verb === "read"
      ? `Read ${request.text}${request.context ? `: ${request.context}` : ""}`
      : `Do ${request.text}, as approved` };
}
/** What the host answers a `prepare` it admitted with: the one value the program's `perform` takes. */
export const nornPreparedReply = (request: LedgerRequest): Reply => ({ tag: "Answered", value: preparedAction(request) });
/** Converts bounded plain JSON from a connector action into a Norn `Value` for `json` fields. */
function plainJsonToValue(raw: unknown): Value {
  if (raw === null || raw === undefined) return unit;
  if (typeof raw === "boolean") return { type: "bool", value: raw };
  if (typeof raw === "number") return Number.isInteger(raw) ? { type: "int", value: String(raw) } : number(raw);
  if (typeof raw === "string") return text(raw);
  if (Array.isArray(raw)) return { type: "list", values: raw.map(plainJsonToValue) };
  if (typeof raw === "object") {
    const fields = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, plainJsonToValue(value)]));
    return { type: "record", fields };
  }
  return unit;
}
/** What a completed action answers: the receipt's words, its link when it gave one, and any structured JSON fields. */
export const nornActionAnswer = (result: { summary: string; url?: string; data?: Readonly<Record<string, unknown>> }): Reply => {
  const fields: Record<string, Value> = {
    summary: text(result.summary),
    url: result.url ? { type: "variant", name: "Some", args: [text(result.url)] } : { type: "variant", name: "None", args: [] },
    ...Object.fromEntries(Object.entries(result.data ?? {})
      .filter(([key]) => key !== "summary" && key !== "url")
      .map(([key, value]) => [key, plainJsonToValue(value)])),
  };
  return { tag: "Answered", value: { type: "record", fields } };
};
/** Why this host cannot do what a request asks of a connected app; undefined when it can try. */
function appRefusal(request: NornAppRequest): string | undefined {
  const { app, name, input } = request.action;
  const spec = nornConnectorActionSpecs(app).find(candidate => candidate.name === name);
  if (!spec) return `This host has no action ${name} of the app ${app}`;
  if (request.verb === "read" && spec.effect !== "read") return `${app} ${name} is not a read-only action`;
  if (request.verb !== "prepare" && request.verb !== "read") return undefined;
  const statement = nornActionStatement(app, name, input);
  return "refusal" in statement ? statement.refusal : undefined;
}

const typeText = (form: Form): string => form.kind === "base" || form.kind === "named" ? form.name
  : form.kind === "list" ? `list<${typeText(form.element)}>` : form.kind === "tuple" ? `(${form.elements.map(typeText).join(", ")})` : "_";
/** A report's form as its holder reads it: the type, then each type it names. */
function formText(report: ReportForm): string {
  const lines = Object.entries(report.definitions).flatMap(([name, definition]) => definition.kind === "host" ? []
    : [`${name} = ${definition.kind === "record" ? `{${definition.fields.map(field => `${field.name}: ${typeText(field.form)}`).join(", ")}}`
      : definition.constructors.map(ctor => ctor.name + (ctor.args.length ? `(${ctor.args.map(typeText).join(", ")})` : "")).join(" | ")}`]);
  return [report.text, ...lines.filter(line => line !== `${report.text} = ${report.text}`)].join("\n");
}
/** A run whose report the program reads only as this host's report: its text. */
const hostReport = (form: ReportForm | null): boolean =>
  form === null || (form.form.kind === "named" && form.definitions[form.form.name]?.kind === "host");
/** What an answer to this request must be, in words for its holder. */
function answerText(request: LedgerRequest): string {
  switch (request.verb) {
    case "ask": return "any text";
    case "confirm": return "Yes or No";
    case "choose": return `one of: ${(request.options ?? []).map(show).join(", ")}`;
    case "judge": return "true or false";
    default: return !request.form || hostReport(request.form) || request.form.form.kind === "any" || request.form.text === "string"
      ? "any text: your report" : `a Norn value of this type:\n${formText(request.form)}`;
  }
}

/** Reads what a holder typed as the request's answer. Plain text is taken as it stands where the request wants text. */
export function readNornAnswer(request: Pick<LedgerRequest, "verb" | "form">, typed: string): { value: Value } | { refusal: string } {
  if (request.verb === "run" && hostReport(request.form)) return { value: { type: "record", fields: { text: text(typed) } } };
  // Text, or a report the program only passes on: what was typed is the answer, quoted or not.
  const wantsText = request.verb === "ask" || (request.verb === "run" && (request.form!.form.kind === "any" ||
    (request.form!.form.kind === "base" && request.form!.form.name === "string")));
  const parsed = parse(typed);
  // A value is a program that computes nothing and asks nobody.
  const pass = parsed.ok ? evaluate(compile(parsed.program), emptyLedger(), 0, { steps: 100_000 }) : undefined;
  const value = pass?.status === "completed" && !pass.log.length ? pass.result : null;
  if (wantsText) return { value: value?.type === "string" ? value : text(typed) };
  return value ? { value } : { refusal: "The answer is not a Norn value, such as Sound or Flawed(\"why\")." };
}

const fence = (body: string): string => {
  const ticks = "`".repeat(Math.max(3, ...[...body.matchAll(/`+/gu)].map(run => run[0].length + 1)));
  return `${ticks}text\n${body}\n${ticks}`;
};
/** What a program may ask of the participant a request starts: where it runs and with what. */
const CONDITIONS = ["repo", "pwd", "machine", "harness", "model", "effort", "goal", "fast"];
const PARAM_CONDITION = /^param\.[a-zA-Z][a-zA-Z0-9_.-]{0,63}$/u;
/**
 * The conditions a program put on its participant (`@auto(repo:acme/app)` or
 * legacy `@auto(~repo="acme/app")`), as a summon writes them (`repo:acme/app`),
 * or why they cannot be written.
 */
function summonConditions(request: LedgerRequest): { words: string[]; refusal?: string } {
  const words: string[] = [];
  for (const [label, value] of Object.entries(request.conditions ?? {})) {
    if (!CONDITIONS.includes(label) && !PARAM_CONDITION.test(label)) {
      return { words, refusal: `This host does not know the condition ${label}; it knows ${CONDITIONS.join(", ")}, param.<id>` };
    }
    if (!value || /[\n]/u.test(value)) return { words, refusal: `The condition ${label} cannot be written in a summon` };
    words.push(`${label}:${/[\s"]/u.test(value) ? `"${value.replaceAll("\"", "\"\"")}"` : value}`);
  }
  return { words };
}

/** A participant's name as words: without the `@`, so that saying it summons and notifies nobody. */
const named = (participant: string): string => participant.replace(/^@/u, "");
/**
 * How a holding came about, for its holder, when a participant made it
 * (Norn spec §7): delegated to them to answer for someone, or given back to
 * them by the one they delegated it to. What the participant wrote is quoted,
 * so nothing in it summons or commands anyone.
 */
function delegationLines(request: Pick<LedgerRequest, "holder" | "delegatedBy">, delegation: Delegation | null,
  reader: "agent" | "person"): string[] {
  const words = delegation?.reason ? ["Their words:", fence(delegation.reason)] : [];
  if (request.delegatedBy && delegation?.kind === "delegated" && delegation.to === request.holder) {
    return ["", `${named(request.delegatedBy)} delegated this request to you: you answer it for them.`, ...words,
      reader === "agent" ? `Declining or reporting a failure gives it back to ${named(request.delegatedBy)} without ending the request.`
        : `Declining gives it back to ${named(request.delegatedBy)}.`];
  }
  if (!request.delegatedBy && delegation?.kind === "returned" && delegation.to === request.holder) {
    return ["", `${named(delegation.from)}, to whom you delegated this request, gave it back: it is yours to answer again.`, ...words];
  }
  return [];
}
/**
 * The message that delivers a request to its holder. What the program wrote
 * is quoted as literal text, so nothing in it summons or commands anyone;
 * the only summon is the holder's own, on the first line.
 *
 * A person reading the conversation is shown the message up to `answerFrom`:
 * the summon and the request's reference, which their client draws as the
 * request itself. What follows is the holder's: the task in full and how to
 * answer it.
 */
export function nornDelivery(request: LedgerRequest, requestRef: string, to: {
  /** The Instance already there that the request goes to, by its address; without one the holder's summon starts a Run. */
  there?: string;
  /** Its Instance stays for the program's next request, instead of ending with this one. */
  kept?: boolean;
  /** The Instance was at work here before the request was delegated to it: answering it does not end its Run. */
  atWork?: boolean;
  /** An earlier holding of the request broke off: this holder goes on from what that one did. */
  handedOn?: boolean;
  /** A person takes part in the program, so the holder says in the conversation what it does. */
  withPerson?: boolean;
  /** How this holding came about, when a participant made it: delegated to this holder, or given back to it. */
  delegation?: Delegation | null } = {}): { body: string; answerFrom: number } {
  const [answer, ...types] = answerText(request).split("\n");
  const asked = [to.there ?? [request.holder, ...summonConditions(request).words].join(" "), "",
    // The reference in its own code span is what a person's client draws as the request itself.
    `**Request** \`${requestReferenceToken(requestRef)}\``].join("\n");
  const answering = ["", "", fence(request.text),
    ...(request.about === null ? [] : ["", "About:", fence(request.about)]),
    ...(request.context === null ? [] : ["", "Given:", fence(request.context)]),
    ...(to.handedOn ? ["", "An earlier attempt at this request broke off before it answered. First read this conversation (`xmatrix channel history`) and the pages the request names for what that attempt already did, and go on from there: do not redo completed external side effects or edits, and note that results of prior `--private` connector calls appear as `[hidden — private call]` to a new Instance — re-run those read-only queries yourself as needed."] : []),
    ...delegationLines(request, to.delegation ?? null, "agent"),
    "", "The request is from a program. xMatrix records your answer on this request card under your name and gives it to the program.",
    // Agents that work for one another alone keep the conversation to their answers; where a person takes part, they follow the work here.
    to.withPerson ? "A person takes part in this program and reads this conversation: say here what you are doing, as you would on a task they gave you."
      : "Say nothing else in the conversation.",
    ...(to.kept ? [
      "When writing Memory pages: rewrite the current-status section in place. Do not append dated inspection chronologies, successive PR/Build lists, or intermediate release states (in review, TestFlight, pending).",
    ] : []),
    'If a person must decide or act, send them a card first. Use `⟦doc ask @name⟧Question⟦/doc⟧`, `⟦doc confirm @name⟧Question⟦/doc⟧` or `⟦doc choose @name option:"A" option:"B"⟧Question⟦/doc⟧`. Their answer comes back here.',
    "Write each control directly in your response, outside code. Replace the placeholders and keep the request reference unchanged.",
    to.atWork ? "Answer it with exactly one of these. It does not end your Run: you were at work here before it came, and you go on:"
      : to.kept ? "End this turn with exactly one of these. You stay in this conversation afterwards: the program may ask you again here, and a person who writes here reaches you:"
      : "End this turn with exactly one of these. It ends your Run, so do it last:", "",
    `- \`⟦doc request reply:${requestRef}⟧<answer>⟦/doc⟧\` when it is done. The answer must be ${answer}`,
    ...(types.length ? ["", fence(types.join("\n")), ""] : []),
    `- \`⟦doc request refuse:${requestRef}⟧<why>⟦/doc⟧\` when you will not do it.`,
    `- \`⟦doc request broke:${requestRef}⟧<why>⟦/doc⟧\` when you tried and could not.`,
    // A delegate answers or gives the request back; only the holder the program asked passes it on.
    ...(request.delegatedBy ? [] : [`- \`⟦doc request delegate:${requestRef} @name⟧<why>⟦/doc⟧\` when another person or Agent here should answer the whole request.`]),
    "", `A turn that ends without one of these is recorded as failed.${request.by === null ? "" : ` The request closes at ${new Date(request.by).toISOString()}.`}`,
  ].join("\n");
  return { body: asked + answering, answerFrom: asked.length };
}
/**
 * A request of a person or an Agent as its live-document card shows it
 * (`appMetadata.nornRequest`): what is asked, rich options/multi-select/preview,
 * who holds it, and until when.
 */
export type NornRequestCard = NornRequestCardMetadata;
/** Who asks, what silence means, and optional rich card presentation from the program source. */
export interface NornAsking {
  asker: string | null;
  otherwise: string | null;
  presentation?: NornRequestCardPresentation;
}
export type NornCardHolder =
  | string
  | { kind: "person"; userId: string }
  | { kind: "agent"; instanceId?: string | null };

export function nornRequestCard(
  request: Pick<LedgerRequest, "verb" | "holder" | "text" | "about" | "context" | "options" | "by" | "delegatedBy">,
  requestRef: string,
  holder: NornCardHolder,
  asking: NornAsking = { asker: null, otherwise: null },
): NornRequestCard {
  const normalizedHolder = typeof holder === "string"
    ? { kind: "person" as const, userId: holder }
    : holder;
  const presentation = asking.presentation;
  const baseOptions = (request.options ?? []).map(show);
  const richOptions = presentation?.richOptions;
  const options = baseOptions.length > 0 ? baseOptions : (richOptions?.map(opt => opt.value) ?? []);
  const presentationFields: Partial<NornRequestCardPresentation> = presentation
    ? { ...presentation, ...(richOptions?.length ? { richOptions } : {}) }
    : (richOptions?.length ? { richOptions } : {});
  return {
    ref: requestRef,
    verb: request.verb,
    holder: request.holder,
    holderKind: normalizedHolder.kind,
    holderUserId: normalizedHolder.kind === "person" ? normalizedHolder.userId : null,
    ...(normalizedHolder.kind === "agent" && normalizedHolder.instanceId
      ? { holderInstanceId: normalizedHolder.instanceId } : {}),
    text: request.text,
    about: request.about,
    context: request.context,
    options,
    by: request.by === null ? null : new Date(request.by).toISOString(),
    asker: asking.asker,
    otherwise: asking.otherwise,
    delegatedBy: request.delegatedBy ?? null,
    ...presentationFields,
  };
}
/**
 * Who asks a request, what silence means, and any rich card presentation
 * metadata embedded in the program's header comment.
 */
export function nornAsking(program: { authorMention: string | null; source: string; askedWithCommand: boolean }): NornAsking {
  let otherwise: string | null = null;
  if (program.askedWithCommand) {
    const variantMatch = /^\| NoReply => Answered\(([A-Z][A-Za-z0-9]*)\)$/mu.exec(program.source);
    if (variantMatch?.[1]) {
      otherwise = variantMatch[1];
    } else {
      const stringMatch = /^\| NoReply => Answered\(("(?:[^"\\]|\\.)*")\)$/mu.exec(program.source);
      if (stringMatch?.[1]) {
        try {
          const parsed = JSON.parse(stringMatch[1]);
          if (typeof parsed === "string") otherwise = parsed;
        } catch { /* ignore malformed string */ }
      }
    }
  }
  const presentation = parseNornCardPresentation(program.source);
  return {
    asker: program.authorMention?.replace(/^@/u, "") ?? null,
    otherwise,
    ...(presentation ? { presentation } : {}),
  };
}
/**
 * The same request in words, for whoever reads the conversation without the
 * card: the person's name first, so it tells them as a mention does. A person
 * is shown what is asked, never the request's reference; the card carries it.
 */
export function nornPersonBody(request: LedgerRequest, asking: NornAsking = { asker: null, otherwise: null },
  delegation: Delegation | null = null): string {
  // What is asked comes first: a list of conversations shows the start of the message, and that is what its
  // reader needs. The first line is plain words; the rest of a longer question follows as the program wrote it.
  const [first = "", ...more] = request.text.split("\n");
  const richLabels = asking.presentation?.richOptions?.map(option => option.label);
  const answerSummary = richLabels?.length
    ? `${asking.presentation?.selectionMode === "multiple" ? "one or more of" : "one of"}: ${richLabels.join(", ")}`
    : answerText(request).split("\n")[0];
  return [`${request.holder} ${first.replace(/[`*_[\]]/gu, "").trim()}`,
    ...(more.join("").trim() ? ["", fence(request.text)] : []),
    ...(request.about === null ? [] : ["", "About:", fence(request.about)]),
    ...(request.context === null ? [] : ["", "Given:", fence(request.context)]),
    ...delegationLines(request, delegation, "person"),
    "", `Answer on this card: ${answerSummary}.${request.by === null ? ""
      : ` It closes at ${new Date(request.by).toISOString()}${asking.otherwise === null ? "" : `; without an answer, ${asking.otherwise}`}.`} ${
      asking.asker ?? "A program"} asks.`,
  ].join("\n");
}
/**
 * Canonical display text for a settled Norn value across every surface
 * (cards, Page status, conversation views, program end notices, reopen):
 * unwraps plain strings without Norn quotes AND unwraps `{ text }` host report records.
 */
export function formatNornReplyValue(value: Value): string {
  if (value.type === "string") return value.value;
  if (value.type === "record" && Object.keys(value.fields).length === 1 && value.fields.text?.type === "string") {
    return value.fields.text.value;
  }
  return show(value);
}

/**
 * Canonical display text for any settled Norn `Reply`, shared across cards,
 * Page program request lists, `nornRequestView`, and reopen provenance.
 */
export function formatNornReplyText(
  reply: Reply,
  options: { otherwise?: string | null; omitPrivateRead?: boolean } = {},
): string | null {
  switch (reply.tag) {
    case "Answered":
      return options.omitPrivateRead ? null : formatNornReplyValue(reply.value);
    case "Refused":
    case "Broke":
      return reply.reason;
    case "NoReply":
      return options.otherwise ? `It closed without an answer, so ${options.otherwise}.` : "It closed without an answer.";
    case "Cancelled":
      return "The program no longer asks this.";
    case "Revoked":
      return "The program lost the authority to ask this.";
  }
}

/** How a person's request ended, in a line under its card. */
export function nornOutcomeText(holder: string, reply: Reply, otherwise: string | null = null): string {
  switch (reply.tag) {
    case "Answered": return `${holder} answered: ${formatNornReplyValue(reply.value)}`;
    case "Refused": return `${holder} declined: ${reply.reason}`;
    case "NoReply": return formatNornReplyText(reply, { otherwise })!;
    case "Cancelled": return formatNornReplyText(reply)!;
    case "Revoked": return formatNornReplyText(reply)!;
    default: return reply.reason;
  }
}

/** Structured resolution record attached to the card's `norn-request` command notice. */
export function nornRequestResolution(input: {
  holder: string;
  actorKind: "person" | "agent";
  actorId?: string | null;
  reply: Reply;
  otherwise?: string | null;
  delegatedBy?: string | null;
  answerMessageId?: string | null;
  source?: string | null;
  formAnswers?: Record<string, string[]>;
}): NornRequestResolution {
  const presentation = input.source ? parseNornCardPresentation(input.source) : undefined;
  const candidateOptions: NornRequestOption[] = presentation?.richOptions?.length
    ? presentation.richOptions
    : [{ value: "Yes", label: "Yes" }, { value: "No", label: "No" }];
  const selectionMode = presentation?.selectionMode ?? "single";
  const baseActorLabel = input.holder;
  switch (input.reply.tag) {
    case "Answered": {
      const answerTextValue = formatNornReplyValue(input.reply.value);
      const selectedValues = inferSelectedValuesFromAnswer(answerTextValue, candidateOptions, selectionMode);
      const resolvedFormAnswers = presentation?.questions?.length
        ? parseNornFormAnswers(answerTextValue, presentation.questions, input.formAnswers)
        : input.formAnswers;
      return {
        status: "answered",
        actorKind: input.actorKind,
        actorLabel: baseActorLabel,
        ...(input.actorId ? { actorId: input.actorId } : {}),
        ...(selectedValues.length ? { selectedValues } : {}),
        ...(resolvedFormAnswers && Object.keys(resolvedFormAnswers).length > 0 ? { formAnswers: resolvedFormAnswers } : {}),
        text: answerTextValue,
        ...(input.delegatedBy ? { delegatedBy: input.delegatedBy } : {}),
        ...(input.answerMessageId ? { answerMessageId: input.answerMessageId } : {}),
      };
    }
    case "Refused":
      return {
        status: "refused",
        actorKind: input.actorKind,
        actorLabel: baseActorLabel,
        ...(input.actorId ? { actorId: input.actorId } : {}),
        text: input.reply.reason,
        ...(input.delegatedBy ? { delegatedBy: input.delegatedBy } : {}),
        ...(input.answerMessageId ? { answerMessageId: input.answerMessageId } : {}),
      };
    case "Broke":
      return {
        status: "broke",
        actorKind: input.actorKind,
        actorLabel: baseActorLabel,
        ...(input.actorId ? { actorId: input.actorId } : {}),
        text: input.reply.reason,
        ...(input.answerMessageId ? { answerMessageId: input.answerMessageId } : {}),
      };
    case "NoReply":
      return {
        status: "no_reply",
        actorKind: "system",
        actorLabel: "System",
        ...(input.otherwise ? { otherwise: input.otherwise, selectedValues: [input.otherwise] } : {}),
      };
    case "Cancelled":
      return { status: "cancelled", actorKind: "system", actorLabel: "Program" };
    case "Revoked":
      return { status: "revoked", actorKind: "system", actorLabel: "Program" };
  }
}

/** One question an Agent asks with a command instead of writing its program (`xmatrix confirm`, `choose`, `ask`). */
export interface NornQuestion {
  verb: "ask" | "confirm" | "choose";
  who: string;
  question: string;
  /** What `choose` offers: Norn constructors, shorthand strings (`Label :: Desc`), or rich option objects. */
  options?: (string | NornRequestOption)[];
  /** Explicit rich option specs (optional alternative to `options`). */
  richOptions?: NornRequestOption[];
  /** Short category badge shown on the live-document card (`header`). */
  header?: string;
  /** True for multi-select checkbox cards (`choose-many`). */
  multiple?: boolean;
  /** True to offer an inline "Other / custom input" escape hatch. */
  allowOther?: boolean;
  /** Quick-pick suggestions for open `ask` cards. */
  suggestions?: string[];
  /** When it closes without an answer: a duration (`1d`) or a time (`2026-11-20T09:00Z`). */
  by?: string;
  /** The answer taken when it closes unanswered; without one, the asker reads that nobody replied. */
  otherwise?: string;
}

const RESERVED_NORN_CONSTRUCTORS = new Set([
  "Yes", "No", "Answered", "Refused", "Broke", "NoReply", "Cancelled", "Revoked", "Some", "None", "Ok", "Error", "First", "Second",
]);
const isValidNornConstructor = (value: string): boolean =>
  /^[A-Z][A-Za-z0-9]{0,40}$/u.test(value) && !RESERVED_NORN_CONSTRUCTORS.has(value);

/**
 * Extracts trailing markdown bullet options (`- [推荐] Label :: Description`) from
 * a `choose` question body when no explicit `options` were provided in the header.
 */
function extractBodyBulletOptions(question: string): { prompt: string; parsed: NornRequestOption[] } {
  const lines = question.replace(/\r\n/gu, "\n").split("\n");
  const parsed: NornRequestOption[] = [];
  let cutIndex = lines.length;
  for (let i = lines.length - 1; i >= 0; i--) {
    const trimmed = lines[i]!.trim();
    if (!trimmed) {
      if (parsed.length > 0) cutIndex = i;
      continue;
    }
    const bullet = /^[-*]\s+(.+)$/u.exec(trimmed);
    if (!bullet) break;
    const opt = parseNornRequestOptionShorthand(bullet[1]!);
    if (!opt) break;
    parsed.unshift(opt);
    cutIndex = i;
  }
  if (parsed.length < 2) return { prompt: question, parsed: [] };
  const prompt = lines.slice(0, cutIndex).join("\n").trim();
  return prompt ? { prompt, parsed } : { prompt: question, parsed: [] };
}

function normalizeQuestionOptions(input: NornQuestion): { prompt: string; options: NornRequestOption[] } {
  if (input.verb === "confirm") {
    return {
      prompt: input.question,
      options: input.richOptions?.length === 2
        ? input.richOptions
        : [{ value: "Yes", label: "Yes" }, { value: "No", label: "No" }],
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
  const fromBody = extractBodyBulletOptions(input.question);
  return { prompt: fromBody.prompt, options: fromBody.parsed };
}

/**
 * The program for one question: the request, waited on, with what silence
 * means when the asker said so. Its result is the reply itself, so the asker
 * reads `Answered(…)`, `Refused(…)` or `NoReply`. Returns why it cannot be asked.
 */
export function nornQuestionSource(input: NornQuestion): { source: string } | { refusal: string } {
  if (!/^@[^\s@:()]{1,80}(?::[1-9]\d{0,8})?$/u.test(input.who)) return { refusal: "Name whom to ask, as in @Daniel" };
  if (input.by !== undefined && !/^(?:[1-9]\d{0,3}(?:m|h|d)|\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z)$/u.test(input.by)) {
    return { refusal: "--by is a duration such as 4h or 2d, or a UTC time such as 2026-11-20T09:00Z" };
  }
  const { prompt, options: richOptions } = normalizeQuestionOptions(input);
  const optionValues = richOptions.map(option => option.value);
  if (input.verb === "choose") {
    if (!nornQuestionAskGate(input.verb, new Set(optionValues).size) || new Set(optionValues).size !== optionValues.length) {
      return { refusal: "Give two or more different options for choose" };
    }
  }
  const isStrictConstructorChoose = input.verb === "choose"
    && !input.multiple
    && !input.allowOther
    && optionValues.every(isValidNornConstructor);
  const isRichAskChoose = input.verb === "choose" && !isStrictConstructorChoose;

  if (input.otherwise !== undefined) {
    if (input.by === undefined) {
      return { refusal: optionValues.length ? `--otherwise is one of ${optionValues.join(", ")}, and needs --by: it is the answer taken when that time passes`
        : "--otherwise needs a question with options, and --by" };
    }
    if (!isRichAskChoose && !optionValues.includes(input.otherwise)) {
      return { refusal: optionValues.length ? `--otherwise is one of ${optionValues.join(", ")}, and needs --by: it is the answer taken when that time passes`
        : "--otherwise needs a question with options, and --by" };
    }
    if (isRichAskChoose && !optionValues.includes(input.otherwise) && !richOptions.some(opt => opt.label === input.otherwise)) {
      return { refusal: `--otherwise must match one of the options (${optionValues.join(", ")})` };
    }
  }

  const hasRichOptionMeta = richOptions.some(opt =>
    opt.label !== opt.value || Boolean(opt.description) || Boolean(opt.preview) || Boolean(opt.recommended));
  const presentation: NornRequestCardPresentation | undefined = (
    input.header || input.multiple || input.allowOther || isRichAskChoose || hasRichOptionMeta || input.suggestions?.length
  ) ? {
    ...(input.header ? { header: input.header } : {}),
    ...(input.verb === "choose" && (input.multiple || isRichAskChoose || hasRichOptionMeta)
      ? { selectionMode: input.multiple ? "multiple" as const : "single" as const } : {}),
    ...(input.allowOther !== undefined ? { allowOther: input.allowOther } : {}),
    ...((isRichAskChoose || hasRichOptionMeta || (input.verb === "confirm" && input.richOptions?.length === 2))
      ? { richOptions } : {}),
    ...(input.suggestions?.length ? { suggestions: input.suggestions } : {}),
  } : undefined;
  const headerComment = serializeNornCardPresentation(presentation);

  let bodyLines: string[];
  if (isStrictConstructorChoose) {
    const request = `choose(${input.who}, ${JSON.stringify(prompt)}, [${optionValues.join(", ")}]${
      input.by === undefined ? "" : `, ~by=${input.by}`})->wait`;
    bodyLines = [
      `type choice = ${optionValues.join(" | ")}`,
      ...(input.otherwise === undefined
        ? [request]
        : [`switch ${request} {`, `| NoReply => Answered(${input.otherwise})`, "| other => other", "}"]),
    ];
  } else if (isRichAskChoose) {
    const request = `ask(${input.who}, ${JSON.stringify(prompt)}${
      input.by === undefined ? "" : `, ~by=${input.by}`})->wait`;
    bodyLines = input.otherwise === undefined
      ? [request]
      : [`switch ${request} {`, `| NoReply => Answered(${JSON.stringify(input.otherwise)})`, "| other => other", "}"];
  } else {
    const request = `${input.verb}(${input.who}, ${JSON.stringify(prompt)}${
      input.by === undefined ? "" : `, ~by=${input.by}`})->wait`;
    bodyLines = input.otherwise === undefined
      ? [request]
      : [`switch ${request} {`, `| NoReply => Answered(${input.otherwise})`, "| other => other", "}"];
  }

  const source = [...(headerComment ? [headerComment] : []), ...bodyLines].join("\n");
  const checked = checkNornProgram(source);
  return "refusal" in checked ? { refusal: checked.refusal } : { source };
}

/** Formats a harness questionnaire's questions into its compact Norn prompt headline. */
export function nornHarnessQuestionPrompt(questions: readonly NornRequestFormQuestion[]): string {
  const lone = questions.length === 1 ? questions[0] : undefined;
  return lone ? lone.label : questions.map((q, idx) => `${idx + 1}. ${q.label}`).join("\n");
}

/**
 * Compiles a harness-originated questionnaire (Claude AskUserQuestion,
 * Codex request_user_input, ACP elicitation) into a Norn program so it
 * participates in the unified Norn request ledger (Needs you, delegation to
 * people or AI Agents, live cursors, and structured Human/AI attribution).
 */
export function nornHarnessQuestionSource(input: {
  who: string;
  questions: readonly NornRequestFormQuestion[];
  harnessBridge: NornRequestHarnessBridge;
}): { source: string } | { refusal: string } {
  if (!/^@[^\s@:()]{1,80}$/u.test(input.who) || input.questions.length === 0) {
    return { refusal: "Harness question requires a valid holder and at least one question" };
  }
  const lone = input.questions.length === 1 ? input.questions[0] : undefined;
  const prompt = nornHarnessQuestionPrompt(input.questions);
  const presentation: NornRequestCardPresentation = {
    ...(lone?.header ? { header: lone.header } : {}),
    ...(lone ? { selectionMode: lone.selectionMode, allowOther: lone.allowOther } : {}),
    ...(lone && lone.options.length > 0 ? { richOptions: lone.options } : {}),
    questions: [...input.questions],
    harnessBridge: input.harnessBridge,
  };
  const headerComment = serializeNornCardPresentation(presentation);
  const source = [
    ...(headerComment ? [headerComment] : []),
    `ask(${input.who}, ${JSON.stringify(prompt)})->wait`,
  ].join("\n");
  const checked = checkNornProgram(source);
  return "refusal" in checked ? { refusal: checked.refusal } : { source };
}

/** Message bodies are refused above this size, so a request that cannot fit is never delivered. */
const MAX_DELIVERY_BYTES = 60 * 1024;

/**
 * How a program ended, as its Channel reads it. A page's program ends in the
 * conversation that is the program, so there it is the outcome alone.
 */
export function nornEndBody(ended: Ledger["ended"], onPage = false): string {
  const [finished, stopped, lost] = onPage ? ["Finished", "Stopped", "Ended without its result"]
    : ["The program finished", "The program stopped", "The program ended without its result"];
  if (!ended) return onPage ? "Ended." : "The program ended.";
  if (ended.status === "completed") return `${finished}: ${ended.result ? show(ended.result) : "()"}`;
  return ended.error ? `${stopped}: ${ended.error}` : `${lost}: ${ended.result ? show(ended.result) : "failed"}`;
}

/**
 * How a `norn-end:` message is posted: never with `launch: true`. An Answered
 * payload can embed harness launcher tokens (`@agent` is cursor's launcher),
 * and registration dispatch then fails because the end message is not a Norn
 * delivery source (XMATRIX-HUB-FJ). A page end stays quiet; an Agent-authored
 * program wakes that Instance alone; a Human-authored program stays quiet.
 */
export function nornEndDelivery(report: {
  authorInstanceId?: string | null;
}, page?: { waitsOn: string[] }): {
  quiet?: true;
  onlyInstanceId?: string;
  waitsOn?: string[];
} {
  if (page) return { quiet: true, waitsOn: page.waitsOn };
  if (report.authorInstanceId) return { onlyInstanceId: report.authorInstanceId };
  return { quiet: true };
}

/** An answer as a reader takes it in: unwraps plain strings and `{ text }` reports uniformly. */
export const plainAnswer = (value: Value): string => formatNornReplyValue(value);
/** A program's result: what it answered with, without the `Answered(…)` around it. */
export const plainResult = (value: Value): string =>
  value.type === "variant" && value.name === "Answered" && value.args.length === 1 ? formatNornReplyValue(value.args[0]!) : formatNornReplyValue(value);

/** A program ended from outside, by whoever may stop it: nobody is to be told that it stopped by itself. */
const ENDED_FROM_OUTSIDE = /^(?:Stopped in the conversation|Removed (?:from|with) its page)$/u;
/** How a request ended without an answer, after its holder's name. */
function unanswered(reply: Reply): string {
  switch (reply.tag) {
    case "Broke": return `did not finish: ${reply.reason}`;
    case "Refused": return `declined: ${reply.reason}`;
    case "NoReply": return "did not answer in time";
    default: return "was not answered";
  }
}
/**
 * How a Page's program ended, as its conversation reads it, and whom that
 * waits on. What an Agent answered stands in the conversation under its name
 * already, so a result that is that answer is not said again. A program that
 * failed on an Agent's work or on its own error names the people who answered
 * it (or, with none, whoever saved it) and says where it stopped: nothing goes
 * on by itself from there, and the Agent that stayed in the conversation takes
 * what they say next.
 */
export function nornPageEnd(program: { ended: Ledger["ended"]; requests: Record<string, LedgerRequest> | null;
  people: { userId: string; name: string }[]; authority: { userId: string; name: string | null } }): { body: string; waitsOn: string[] } {
  const { ended } = program;
  const requests = Object.values(program.requests ?? {}).sort((a, b) => (a.settledAt ?? 0) - (b.settledAt ?? 0));
  if (ended?.status === "completed") {
    const result = ended.result ? plainResult(ended.result) : "";
    const told = requests.some(request => !personHolder(request.holder) && request.reply?.tag === "Answered" && plainAnswer(request.reply.value) === result);
    return { body: told || !result || result === "()" ? "Finished." : `Finished: ${result}`, waitsOn: [] };
  }
  if (!ended || (ended.error !== null && ENDED_FROM_OUTSIDE.test(ended.error))) return { body: nornEndBody(ended, true), waitsOn: [] };
  const last = requests.filter(request => request.reply !== null && !["Answered", "Cancelled"].includes(request.reply.tag)).at(-1);
  // A person who declined, or let their own request close, ended it themselves: they are not then waited on for it.
  if (ended.error === null && last && personHolder(last.holder)) return { body: nornEndBody(ended, true), waitsOn: [] };
  const people = program.people.length ? program.people
    : [{ userId: program.authority.userId, name: program.authority.name ? `@${program.authority.name}` : "" }];
  const asked = last?.text.split("\n")[0]?.replace(/[`*_[\]]/gu, "").trim() ?? "";
  const where = ended.error !== null ? `the program stopped: ${ended.error}`
    // The holder's name is written without its @: this tells people, and summons nobody.
    : last && appRequest(last) ? `${appName(last.action.app)} ${last.text} ${unanswered(last.reply!)}`
    : last ? `${last.holder.replace(/^@/u, "")}, asked “${asked.length > 200 ? `${asked.slice(0, 200)}…` : asked}”, ${unanswered(last.reply!)}`
    : nornEndBody(ended, true);
  const names = [...new Set(people.map(person => person.name).filter(name => /^@[^\s@]+$/u.test(name)))].join(" ");
  return { body: `${names ? `${names} ` : ""}This stopped before it was finished: ${where}. Nothing more happens by itself: say here what to do next.`,
    waitsOn: [...new Set(people.map(person => person.userId))] };
}

/** How long a pass waits before trying again a program this build cannot check. */
const NORN_RECHECK_MS = 5 * 60_000;
export interface NornPassResult {
  status: "running" | "completed" | "failed";
  /** Why what this pass carried was not taken: an answer, a delegation, a taking back. Absent when it was. */
  refusal?: string;
  /** A delegate refused or failed the request: it went back to this participant, who delegated it (Norn spec §7). */
  returnedTo?: string;
  /** Active branch conversations for a Page program (`forEach(~per)` / `Std.each` / `spawn(~key)`). */
  branches?: NornBranchChannel[];
  /** Conversations (program and/or branch) whose work changed in this pass and need coordinator reconciliation. */
  wakeChannels?: string[];
  /** `Holds.kind` keys (`"<source>:<Type>"`) the program holds (samples or listens to) after this pass. */
  holding?: string[];
  /** Canonical settled Reply written to the ledger when this pass answered/refused a request directly. */
  settledReply?: Reply;
}
/** A host-asserted fact update applied to the program's ledger via `hold(...)`. */
export interface NornHoldUpdate {
  source: string;
  typeName: string;
  id: string;
  /** Validated Norn value to hold, or `null` to retract. */
  value: Value | null;
  /** Explicit override for `Holds.changes` emission; defaults to `false` when authored by the program itself. */
  notify?: boolean;
}
/** What a call does to one request of the program, in the step that runs its pass. */
export type NornAct =
  /** Its holder ends it: an answer typed or given, a refusal, a failure. */
  | { requestId: string; epoch: number; reply: Reply | { typed: string }; formAnswers?: Record<string, string[]> }
  /** Its holder delegates it to one participant, who answers it for them (Norn spec §7). */
  | { requestId: string; epoch: number; delegateTo: string; reason?: string }
  /** Whoever delegated it takes it back. */
  | { requestId: string; reclaim: true };
/**
 * Why this host cannot take a delegation of `request` to `to`, before the
 * ledger is asked: a participant it cannot deliver to, or a person for a
 * request whose conditions only an Agent can meet.
 */
function delegationRefusal(request: LedgerRequest, to: string): string | undefined {
  if (!agentHolder(to) && !personHolder(to) && !instanceHolder(to)) return `This host cannot deliver a request to ${to}`;
  if (personHolder(to) && Object.keys(request.conditions ?? {}).length) return `${to} is a person: the request's conditions, such as ~repo, apply to an Agent`;
  return undefined;
}
const reference = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return `r${[...bytes].map(byte => "abcdefghijkmnpqrstuvwxyz23456789"[byte % 32]).join("")}`;
};

/**
 * The program from the top, until every request it has open is one this host
 * can deliver: one it cannot ends `Broke` at once with the reason, and the
 * program is evaluated again, so it reads the failure in the same pass. Each
 * evaluation is handed to `each`; the last one is returned.
 */
export function nornPasses(code: Code, ledger: Ledger, now: number, each: (pass: Pass) => void = () => {}, options: PassOptions = {}): Pass {
  // Each round ends at least one request this host cannot deliver, so the rounds end.
  for (;;) {
    const pass = evaluate(code, ledger, now, options);
    // A request the program's changed text no longer makes is called off, so nobody goes on working for a
    // program that will not read the answer: its Agent is let go, and a person's card says it is no longer asked.
    for (const left of pass.unreached) settle(ledger, left.id, left.holder, { tag: "Cancelled" }, now, left.epoch);
    each(pass);
    let undelivered = false;
    for (const request of Object.values(ledger.requests)) {
      if (request.reply !== null || request.verb === "spawn") continue;
      // One of a group takes the request for the group: the first this host can reach.
      const taker = request.candidates?.find(holder => deliverable({ holder, delegatedBy: null }));
      if (taker) take(ledger, request.id, taker, now);
      const reason = !deliverable(request) ? `This host cannot deliver a request to ${request.holder} yet`
        : appRequest(request) ? appRefusal(request) ?? null
        : personHolder(request.holder) && Object.keys(request.conditions ?? {}).length ? `${request.holder} is a person: conditions such as ~repo apply to an Agent`
        : (personHolder(request.holder) ? undefined : summonConditions(request).refusal)
          ?? (utf8ByteLength(nornDelivery(request, reference()).body) > MAX_DELIVERY_BYTES ? "The request is too large to deliver in one message" : null);
      if (reason === null) continue;
      settle(ledger, request.id, request.holder, { tag: "Broke", reason }, now, request.epoch);
      undelivered = true;
    }
    if (!undelivered) return pass;
  }
}

/**
 * One pass over a program's ledger: a stop, the answer this call carries,
 * the requests nobody works on any more, then the program from the top.
 * Requests this host cannot deliver end at once, so the program reads why.
 */
/** Retain 24h of CloudEvent dedup keys (capped at 2,048) in `ledger.seenEvents`; permanent per-program dedup lives in `data.norn_event_deliveries`. */
export const NORN_SEEN_EVENTS_TTL_MS = 24 * 60 * 60 * 1_000;
export const NORN_SEEN_EVENTS_MAX_KEYS = 2_048;

/**
 * Prunes expired and excess entries from `ledger.seenEvents` in place so
 * long-running event programs do not bloat `data.norn_programs.ledger_json`.
 * Permanent per-program deduplication is enforced by `data.norn_event_deliveries`.
 */
export function compactNornSeenEvents(
  ledger: Ledger,
  nowMs: number,
  options: { ttlMs?: number; maxKeys?: number } = {},
): number {
  const seen = ledger.seenEvents;
  if (!seen) return 0;
  const entries = Object.entries(seen);
  if (entries.length === 0) {
    delete ledger.seenEvents;
    return 0;
  }
  const ttlMs = Math.max(0, options.ttlMs ?? NORN_SEEN_EVENTS_TTL_MS);
  const maxKeys = Math.max(0, Math.trunc(options.maxKeys ?? NORN_SEEN_EVENTS_MAX_KEYS));
  const cutoff = nowMs - ttlMs;
  const kept: Array<[string, number]> = [];
  for (const [key, at] of entries) {
    if (typeof at === "number" && Number.isFinite(at) && at >= cutoff) {
      kept.push([key, at]);
    }
  }
  if (kept.length > maxKeys) {
    kept.sort((a, b) => (b[1] - a[1]) || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    kept.length = maxKeys;
  }
  const dropped = entries.length - kept.length;
  if (dropped === 0) return 0;
  if (kept.length === 0) {
    delete ledger.seenEvents;
  } else {
    ledger.seenEvents = Object.fromEntries(kept);
  }
  return dropped;
}

export function nornStep(act?: NornAct,
  /** An outside event and the streams it matches in this program (legacy text or CloudEvents 1.0.2). */
  occurred?: { id: string; streams: readonly NornStream[]; what: string; cloudEvent?: CloudEventInput },
  options?: {
    libraries?: Readonly<Record<string, string>>;
    replacePinnedLibraries?: boolean;
    pinDependencies?: boolean;
    /** Host-asserted `Holds` updates to apply before evaluating this pass. */
    holds?: readonly NornHoldUpdate[];
    /** Conversation ID of an Agent edit that triggered `holds` (used for anti-self-trigger `notify: false`). */
    editorConversationId?: string;
  }): NornStep<NornPassResult> {
  return (state: NornProgramState) => {
    // The host's receipt travels with the occurrence. Older ledgers have no receipt on their occurrences.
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
    // When a running v2 replay program is revised or adopts libraries while idle (no open non-spawn requests),
    // and the new source checks cleanly without legacy ~key, upgrade it seamlessly to continuation snapshots (v3)
    // carrying over its standing loop cursors so no past ticks replay.
    if (options?.replacePinnedLibraries && scheme === 2 && state.stopReason === null
      && Object.values(ledger.requests).every(r => r.reply !== null || r.verb === "spawn")) {
      const v3Check = checkNornProgram(state.source, {
        ...(activeLibraries && Object.keys(activeLibraries).length ? { libraries: activeLibraries } : {}),
        ...(ledger.pinnedBuiltinLibraries ? { pinnedBuiltins: ledger.pinnedBuiltinLibraries } : {}),
      });
      if (!("refusal" in v3Check)) {
        const carryover = Object.entries(ledger.entries)
          .filter(([key]) => key.startsWith("loop:"))
          .map(([, e]) => e.value as unknown as { lastTimerAt?: number | null; timerSpec?: string | null; sealedRounds?: number; sealedTimerInstants?: number[]; streams?: Record<string, number> })
          .filter(v => v && typeof v === "object")
          .map(v => ({
            lastTimerAt: v.lastTimerAt ?? null,
            timerSpec: v.timerSpec ?? null,
            sealedRounds: v.sealedRounds ?? 0,
            sealedTimerInstants: Array.isArray(v.sealedTimerInstants) ? [...v.sealedTimerInstants] : [],
            streams: v.streams && typeof v.streams === "object" ? { ...v.streams } : {},
          }));
        for (const req of Object.values(ledger.requests)) {
          if (req.reply === null && req.verb === "spawn") { req.reply = { tag: "Cancelled" }; req.settledAt = now; }
        }
        ledger.identityScheme = 3;
        delete ledger.uniqueAddresses;
        ledger.pinnedStd = NORN_STD;
        ledger.pinnedBuiltinLibraries ??= { ...BUILTIN_NORN_LIBRARY_SOURCES };
        // Seed continuation state so the new v3 pass starts with carried-over loop cursors and non-colliding request IDs.
        const maxReqSeq = Object.keys(ledger.requests).length;
        ledger.continuation = {
          codeId: v3Check.code.id,
          pinnedAst: v3Check.code.ast,
          nextSeq: maxReqSeq,
          nextLoopOrdinal: 0,
          rootFiberId: "f0",
          fibers: {
            f0: {
              id: "f0",
              owner: { kind: "root" },
              machine: start(v3Check.code, now),
              scope: "root",
              spawnOwner: null,
              deadlines: [],
              wait: null,
              loops: [],
            },
          },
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
      const isSelfChannel = Boolean(
        options.editorConversationId && (options.editorConversationId === state.channelId || branchChannels.includes(options.editorConversationId)),
      );
      const beforeOcc = ledger.occurrences.length;
      const beforeHolds = JSON.stringify(ledger.holds ?? null);
      for (const update of options.holds) {
        hold(ledger, holdKind(update.source, update.typeName), update.id, update.value, now, {
          notify: update.notify ?? !isSelfChannel,
        });
      }
      if (!act && !occurred && !options.libraries && !options.replacePinnedLibraries
        && ledger.occurrences.length === beforeOcc && JSON.stringify(ledger.holds ?? null) === beforeHolds) {
        return { write: null, result: { status: "running" } };
      }
    }
    if (occurred && state.stopReason === null) {
      const legacyStreams = occurred.streams.filter(stream => stream.name !== "Events.events");
      const eventsStreams = occurred.streams.filter(stream => stream.name === "Events.events");
      let deliveredAny = false;
      let recordedError = false;
      if (legacyStreams.length > 0 && !ledger.occurrences.some(entry => entry.outsideEventId === occurred.id)) {
        for (const stream of legacyStreams) {
          occur(ledger, stream, text(occurred.what), now);
          ledger.occurrences.at(-1)!.outsideEventId = occurred.id;
        }
        deliveredAny = true;
      }
      if (eventsStreams.length > 0 && occurred.cloudEvent) {
        const spec = NORN_CONNECTOR_EVENT_MANIFESTS
          .find(m => m.app === occurred.cloudEvent!.app)
          ?.events.find(e => e.kind === occurred.cloudEvent!.kind);
        const form = spec ? manifestEventForm(spec) : undefined;
        const res = deliverEvent(ledger, occurred.cloudEvent, now, { ...(form ? { form } : {}), matchSources: eventsStreams });
        if (res.delivered) deliveredAny = true;
        else if (res.errors?.length) recordedError = true;
      }
      if (!deliveredAny && !recordedError) {
        return { write: null, result: { status: "running" } };
      }
    }
    const prevRequests = new Map(state.requests.map(row => [row.requestId, row]));
    const draining = state.stopReason === NORN_REMOVED_FROM_PAGE;
    let refusal: string | undefined, returnedTo: string | undefined, nextDue: number | null = null, taken = false;
    let settledReply: Reply | undefined;
    let drainingRemaining = false;
    // What the program says is new to the ledger in the pass that says it, so it is collected here and nowhere else.
    const said: { to: string; text: string }[] = [];
    let waits: unknown[] = [];
    let latestPassBranches: Pass["branches"] = [];
    let latestHolding: string[] = [];
    // A program is checked where it is written, so text that does not check here was written for another
    // build of the Hub: one being rolled out, or one rolled back. The program is left as it is and the pass is
    // tried again later, on a build that reads it. Stopping or draining needs no reading of the text, so it is
    // taken either way.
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
          return { write: { retryAtMs: now + NORN_RECHECK_MS, ...(occurred ? { ledger } : {}) },
            result: { status: "running", refusal: `The program does not check on this build of the Hub yet:\n${checked.refusal}` } };
        }
        checkedCode = checked.code;
      } else {
        // Close any expired in-flight requests under their original `~by` deadline before checking remaining work.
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
          // A delegate's refusal or failure ends nothing: the request went back to whoever delegated it.
          returnedTo = (ledger.delegations ?? []).slice(told).find(entry => entry.kind === "returned")?.to;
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
        // The host held it for a connected app, and the time it gave itself to hear of an outcome has passed.
        if (appRequest(request)) {
          settle(ledger, request.id, request.holder, { tag: "Broke", reason: request.verb === "prepare"
            ? "Nobody answered this approval request in 30 days"
            : request.verb === "read" ? "The read stopped without a confirmed result"
              : "The action stopped without a confirmed result; it was not tried again" }, now, row.epoch);
          continue;
        }
        const person = personHolder(request.holder);
        const handedOn = ledger.evidence.some(entry => entry.request === request.id && entry.reason === NORN_HANDED_ON_REASON);
        // Work that broke off (a turn that failed, a Run that never started) is not the Agent giving up: the request
        // goes once to a new Instance, as a new holding, which is delivered again. While draining after block removal,
        // never respawn a new Instance: settle immediately as Broke instead.
        if (!draining && !person && row.brokeOff && nornBrokeHandoffGate(handedOn ? 1 : 0, false) === "hand_on_once") {
          ledger.evidence.push({ request: request.id, holder: request.holder, at: now, reason: NORN_HANDED_ON_REASON,
            reply: { tag: "Broke", reason: "The Agent's work on this request broke off without an answer" } });
          request.epoch++;
          continue;
        }
        settle(ledger, request.id, request.holder, { tag: "Broke", reason: person ? `${request.holder} can no longer read this conversation`
          : handedOn ? "The Agent's work on this request ended without an answer, the second time on a new Instance"
          : "The Agent's work on this request ended without an answer" }, now, row.epoch);
      }
      if (draining) {
        // Graceful drain: keep already-delivered (or delegated) in-flight requests open without evaluating
        // subsequent steps, next rounds, or switch retry/fallback branches. Undelivered requests and
        // pending `prepare` approvals (which can never reach `perform`) are cancelled immediately.
        const delegatedIds = new Set((ledger.delegations ?? []).map(entry => entry.request));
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
        if (inFlight.length === 0) {
          stop(ledger, now, state.stopReason!);
        } else {
          for (const request of inFlight) {
            if (request.by !== null && (nextDue === null || request.by < nextDue)) nextDue = request.by;
          }
          drainingRemaining = true;
        }
      } else {
        nornPasses(checkedCode!, ledger, now, pass => {
          nextDue = pass.nextDue;
          latestPassBranches = pass.branches;
          // Surface `accepting` request validator rejections directly back to the respondent so they can retry.
          if (act && asked && "reply" in act) {
            const validationError = pass.validationErrors?.find(err => err.id === asked.id);
            if (validationError) {
              refusal = validationError.reason;
              taken = false;
              settledReply = undefined;
            }
          }
          // The streams a plain wait is on, and those the program's loops take from while a handler works:
          // an event on one of the latter is kept for the loop, which handles it when the round is over.
          const streams = [...(pass.waiting?.targets ?? []).flatMap(target => target.kind === "stream" ? [target.source] : []), ...pass.listening];
          const uniqueStreams = streams.filter((stream, index) => streams.findIndex(other => eventKey(other) === eventKey(stream)) === index);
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
          // A round whose handler ended in anything but an answer is told in the program's conversation, once.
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
            Object.values(ledger.requests)
              .filter(req => req.reply === null && req.verb !== "spawn")
              .map(req => ledger.requestBranches?.[req.id])
              .filter((key): key is string => Boolean(key)),
          );
          for (const entry of Object.values(ledger.branchMeta)) {
            entry.active = activeBranchKeys.has(entry.key);
            if (entry.active) activeBranches.push({ key: entry.key, label: entry.label, scope: entry.scope, channelId: entry.channelId });
          }
        }
      } else {
        // Nested `forEach` loops prepend `loop:` on each nesting level (`loop:loop:...`);
        // stripping leading `loop:` prefixes restores a strict slash-delimited ancestry path.
        const normalizeBranchScope = (scope: string): string => scope.replace(/^(?:loop:)+/u, "");
        type BranchDescriptor = NornBranchChannel & { active: boolean; spawnId?: string };
        const descriptors: BranchDescriptor[] = [];
        for (const branch of latestPassBranches) {
          const loopName = branch.loop.replace(/^loop:/u, "");
          let partition = branch.partition;
          if (partition.startsWith("\"") && partition.endsWith("\"")) {
            try {
              const parsed = JSON.parse(partition);
              if (typeof parsed === "string") partition = parsed;
            } catch { /* keep raw partition representation */ }
          }
          const key = `${loopName}:${partition}`;
          descriptors.push({
            key,
            label: partition,
            scope: branch.scope,
            channelId: nornBranchConversationId(state.pageId, state.pageName, key),
            active: true,
          });
        }
        for (const req of Object.values(ledger.requests)) {
          if (req.verb !== "spawn" || req.text === "$spawn" || !req.spawnScope) continue;
          const spawnNorm = normalizeBranchScope(req.spawnScope);
          const outer = descriptors
            .filter(d => {
              if (d.spawnId) return false;
              const dNorm = normalizeBranchScope(d.scope);
              return spawnNorm === dNorm || spawnNorm.startsWith(`${dNorm}/`);
            })
            .sort((a, b) => normalizeBranchScope(b.scope).length - normalizeBranchScope(a.scope).length)[0];
          const key = outer ? `${outer.key}/spawn:${req.text}` : `spawn:${req.text}`;
          const label = outer ? `${outer.label} · ${req.text}` : req.text;
          descriptors.push({
            key,
            label,
            scope: req.spawnScope,
            channelId: nornBranchConversationId(state.pageId, state.pageName, key),
            active: req.reply === null,
            spawnId: req.id,
          });
        }
        if (descriptors.length > 0 || ledger.branchMeta) {
          const meta = (ledger.branchMeta ??= {});
          const reqBranches = (ledger.requestBranches ??= {});
          for (const existing of Object.values(meta)) existing.active = false;
          for (const desc of descriptors) {
            meta[desc.key] = { key: desc.key, label: desc.label, scope: desc.scope, channelId: desc.channelId, active: desc.active };
          }
          const byScopeDesc = [...descriptors]
            .map(desc => ({ desc, norm: normalizeBranchScope(desc.scope) }))
            .sort((a, b) => b.norm.length - a.norm.length);
          const bySpawnId = new Map(descriptors.filter(d => d.spawnId).map(d => [d.spawnId!, d]));
          for (const req of Object.values(ledger.requests)) {
            // A connected app's prepare, perform or read stays in the program's conversation.
            // The branch isolates Agent instances; the approval card, the receipt and an
            // attachment the action names (an MP4 for X.prepareVideo) are read where the
            // program runs. A request already recorded on a branch keeps that channel.
            if (req.verb === "spawn" || reqBranches[req.id] || appRequest(req)) continue;
            const reqNorm = normalizeBranchScope(req.scope ?? req.openedBy ?? "");
            const matched = byScopeDesc.find(({ norm }) => reqNorm === norm || reqNorm.startsWith(`${norm}/`))?.desc
              ?? (req.spawnOwner ? bySpawnId.get(req.spawnOwner) : undefined);
            if (matched) reqBranches[req.id] = matched.key;
          }
          for (const entry of Object.values(meta)) {
            if (entry.active) activeBranches.push({ key: entry.key, label: entry.label, scope: entry.scope, channelId: entry.channelId });
          }
        }
      }
    }
    const status = ledger.ended ? ledger.ended.status : "running";
    const indexedRequests = Object.values(ledger.requests)
      .filter(request => request.verb !== "spawn" && (prevRequests.has(request.id) || request.reply === null))
      .map(request => {
        const branchKey = ledger.requestBranches?.[request.id];
        const branchChannelId = branchKey ? ledger.branchMeta?.[branchKey]?.channelId : undefined;
        return {
          requestId: request.id,
          requestRef: prevRequests.get(request.id)?.requestRef ?? reference(),
          epoch: request.epoch,
          holder: request.holder,
          settled: request.reply !== null,
          delegated: Boolean(request.delegatedBy),
          ...(branchChannelId ? { channelId: branchChannelId } : {}),
        };
      });
    const wakeSet = new Set<string>();
    if (status !== "running" || said.length > 0) wakeSet.add(state.channelId);
    for (const req of indexedRequests) {
      const targetChannel = req.channelId ?? state.channelId;
      const prev = prevRequests.get(req.requestId);
      if (!prev || prev.epoch !== req.epoch || prev.settled !== req.settled || (!req.settled && !prev.delivered)) {
        wakeSet.add(targetChannel);
      }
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
    // A report can race the immediate bridge or retry it after a crash. Labels
    // can contain commas and newlines, so the text reply alone is lossy.
    if (act && "reply" in act && act.formAnswers && settledReply?.tag === "Answered" &&
        refusal === undefined && !returnedTo && state.programId.startsWith(NORN_HARNESS_PREFIX)) {
      ledger.harnessAnswers = act.formAnswers;
    }
    compactNornSeenEvents(ledger, now);
    const write: NornProgramWrite = { ledger, state: status, nextDueMs: ledger.ended ? null : nextDue,
      ...(drainingRemaining ? { stopReason: state.stopReason } : {}),
      // Only external participant requests that were or will be delivered are indexed; internal `spawn` handles are settled by the evaluator.
      requests: indexedRequests,
      waits, notices: said.map(({ to, text: body }) => ({ noticeId: reference(), recipient: to, body })) };
    return { write, result: {
      status,
      ...(refusal === undefined ? {} : { refusal }),
      ...(returnedTo ? { returnedTo } : {}),
      ...(activeBranches.length ? { branches: activeBranches } : {}),
      ...(wakeSet.size ? { wakeChannels: [...wakeSet] } : {}),
      ...(latestHolding.length ? { holding: latestHolding } : {}),
      ...(settledReply && refusal === undefined && !returnedTo ? { settledReply } : {}),
    } };
  };
}

/**
 * Each `norn run` or `norn 1 lib` block of a text that does not check as written, and why:
 * what whoever just wrote the text is told at once.
 */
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
      seedNames: [block.name],
      libraryProblems: catalog.problems,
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

/** How a block's opening line reads, to say which block a problem is about. */
export const nornBlockSource = (name: string, edition?: string): string =>
  edition === undefined ? `\`\`\`norn run ${name}` : `\`\`\`norn ${edition} run ${name}`;

/** The ledger a program starts from. */
export const nornStartLedger = (nowMs: number): Ledger => emptyLedger(nowMs);

/** An outside stream as a program named it: `ciFailed("acme/app")`, `appEvent("sentry", ~feature="issue.created")`, or `Events.events(...)`. */
export type NornStream = Extract<Value, { type: "source" }>;

export function isNornStream(value: unknown): value is NornStream {
  const stream = value as Partial<NornStream> | null;
  return stream?.type === "source" && stream.kind === "stream" && typeof stream.name === "string" && Array.isArray(stream.args);
}
/** The text a program wrote in a stream's position or label, when it wrote text there. */
const streamText = (value: { type: string; value?: unknown } | undefined): string | undefined =>
  value?.type === "string" && typeof value.value === "string" ? value.value : undefined;

/** Which `Events.events(Events.kind(app, kind), ~source=?, ~subject=?)` streams a CloudEvent matches. */
export const eventsStream = (app: string, kind: string, source?: string, subject?: string) => (stream: NornStream): boolean => {
  if (stream.name !== "Events.events") return false;
  const kindArg = stream.args[0];
  if (!kindArg || kindArg.type !== "variant" || kindArg.name !== "EventKind" || kindArg.args.length !== 2) return false;
  if (streamText(kindArg.args[0]) !== app || streamText(kindArg.args[1]) !== kind) return false;
  if (stream.labels?.source !== undefined && streamText(stream.labels.source) !== source) return false;
  if (stream.labels?.subject !== undefined && streamText(stream.labels.subject) !== subject) return false;
  return true;
};

/** Which streams a GitHub event on a repository's default branch is an occurrence of. */
export const githubStream = (kind: "ci-failed" | "merged", repository: string) => (stream: NornStream): boolean =>
  stream.name === (kind === "ci-failed" ? "ciFailed" : "prMerged") && streamText(stream.args[0]) === repository;
/** Which streams a connected app's event is an occurrence of: the app, and its feature when the program named one. */
export const appStream = (provider: string, feature: string) => (stream: NornStream): boolean =>
  stream.name === "appEvent" && streamText(stream.args[0]) === provider &&
  (stream.labels?.feature === undefined || streamText(stream.labels.feature) === feature);
