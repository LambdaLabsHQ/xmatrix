/**
 * Shared build, zero-handwritten-bridge `.d.ts` type synthesis, and deterministic
 * shifted Source Map v3 normalization for co-located workspace MoonBit packages
 * (`packages/<pkg>/mbt` -> `packages/<pkg>/src/generated`, `apps/<app>/mbt` -> `apps/<app>/src/generated`).
 */
import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { gzipSync } from "node:zlib";

const execFileAsync = promisify(execFile);

const MOONBIT_VERIFY_CACHE_SCHEMA_VERSION = 1;
const MOONBIT_HASH_SKIP_DIRS = new Set(["_build", ".mooncakes", "target", "node_modules", ".git"]);
const HEX_SHA256_RE = /^[0-9a-f]{64}$/u;

function isEnoent(error) {
  return Boolean(error && typeof error === "object" && error.code === "ENOENT");
}

export function normalizeLf(raw) {
  return raw.replace(/\r\n/gu, "\n");
}

export function readOptionalUtf8(filePath) {
  try {
    return fs.readFileSync(filePath, "utf8");
  } catch (error) {
    if (isEnoent(error)) return null;
    throw error;
  }
}

export function writeFileAtomically(filePath, content) {
  const dir = path.dirname(filePath);
  const base = path.basename(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tempPath = path.join(dir, `.${base}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`);
  try {
    fs.writeFileSync(tempPath, content, { encoding: "utf8", flag: "wx" });
    fs.renameSync(tempPath, filePath);
  } catch (error) {
    fs.rmSync(tempPath, { force: true });
    throw error;
  }
}

function readOptionalDirEntries(dirPath) {
  try {
    return fs.readdirSync(dirPath);
  } catch (error) {
    if (isEnoent(error)) return [];
    throw error;
  }
}

/**
 * Discover all co-located workspace MoonBit packages (`packages/*` and `apps/*`,
 * excluding `packages/core-mbt` which is the Z3 Verified Kernel).
 */
export function discoverCoLocatedMoonBitPackages(repoRoot) {
  const found = [];
  for (const group of ["packages", "apps"]) {
    const groupAbs = path.join(repoRoot, group);
    if (!fs.existsSync(groupAbs)) continue;
    for (const entry of fs.readdirSync(groupAbs).sort()) {
      const relPkg = `${group}/${entry}`;
      if (relPkg === "packages/core-mbt") continue;
      const mbtDir = path.join(groupAbs, entry, "mbt");
      const modFile = path.join(mbtDir, "moon.mod");
      if (fs.existsSync(modFile) && fs.statSync(modFile).isFile()) {
        found.push({
          relPkg,
          mbtDir,
          relMbtDir: `${relPkg}/mbt`,
          generatedDir: path.join(groupAbs, entry, "src", "generated"),
          relGeneratedDir: `${relPkg}/src/generated`,
        });
      }
    }
  }
  const scriptsMbtDir = path.join(repoRoot, "scripts", "mbt");
  const scriptsModFile = path.join(scriptsMbtDir, "moon.mod");
  if (fs.existsSync(scriptsModFile) && fs.statSync(scriptsModFile).isFile()) {
    found.push({
      relPkg: "scripts",
      mbtDir: scriptsMbtDir,
      relMbtDir: "scripts/mbt",
      generatedDir: path.join(repoRoot, "scripts", "generated"),
      relGeneratedDir: "scripts/generated",
      emitEsmPackageJson: true,
    });
  }
  return found;
}

// Per-domain ceilings keep savings in one runtime from hiding growth in another.
// Initial raw/gzip caps round up to 64/16 KiB. Review increases explicitly.
// Keep these inputs in the build library so Turbo and per-root caches see them.
const OUTPUT_LIMITS = {
  "packages/core-mbt": { rawKiB: 256, gzipKiB: 48 },
  "packages/db": { rawKiB: 1792, gzipKiB: 256, jsonParsers: 3, numberTables: 3 },
  "packages/hub": { rawKiB: 8128, gzipKiB: 1120, jsonParsers: 11, numberTables: 11 },
  "packages/protocol": { rawKiB: 8256, gzipKiB: 1184, jsonParsers: 13, numberTables: 13 },
  "apps/web": { rawKiB: 4928, gzipKiB: 704, jsonParsers: 6, numberTables: 6 },
  scripts: { rawKiB: 3072, gzipKiB: 512, jsonParsers: 2, numberTables: 2 },
};

/** Count mapped standard-library sources once per independently linked JS file. */
export function checkMoonBitOutput({ id, generatedDir }, limits = OUTPUT_LIMITS[id]) {
  const files = fs.readdirSync(generatedDir).filter(name => name.endsWith(".js")).sort();
  if (!files.length) throw new Error(`${id}: no generated MoonBit JS found`);
  let raw = 0;
  let gzip = 0;
  const parsers = [];
  const tables = [];
  for (const name of files) {
    const file = path.join(generatedDir, name);
    const js = Buffer.from(normalizeLf(fs.readFileSync(file, "utf8")));
    raw += js.length;
    gzip += gzipSync(js, { level: 6 }).length;
    if (id === "packages/core-mbt") continue; // The verified kernel emits no map.
    const { sources } = JSON.parse(fs.readFileSync(`${file}.map`, "utf8"));
    if (!Array.isArray(sources) || !sources.length) throw new Error(`${id}: missing sources in ${name}.map`);
    if (sources.includes("moon-core://json/parse.mbt")) parsers.push(name);
    if (sources.includes("moon-core://internal/strconv/strconv_eisel_lemire_table.mbt")) tables.push(name);
  }
  const metrics = { rawKiB: Math.ceil(raw / 1024), gzipKiB: Math.ceil(gzip / 1024) };
  if (id !== "packages/core-mbt") {
    metrics.jsonParsers = parsers.length;
    metrics.numberTables = tables.length;
  }
  const failures = [];
  for (const [metric, value] of Object.entries(metrics)) {
    const cap = limits?.[metric];
    if (!Number.isSafeInteger(cap) || cap < 0) failures.push(`missing or invalid ${metric} budget`);
    else if (value > cap) failures.push(`${metric} ${value} > ${cap}`);
  }
  const summary = `${id}: ${files.length} JS, ${raw} bytes raw, ${gzip} bytes gzip, ${JSON.stringify(metrics)}`;
  if (failures.length) {
    throw new Error([
      `MoonBit output budget failed for ${summary}`, ...failures,
      `JSON parser: ${parsers.join(", ")}`, `Number table: ${tables.join(", ")}`,
      "Check foreign_library boundaries and JSON bridges before revising OUTPUT_LIMITS in scripts/moonbit-build-lib.mjs.",
    ].join("\n"));
  }
  return summary;
}

function splitTopLevel(input, delimiter = ",") {
  const parts = [];
  let depthParen = 0;
  let depthBracket = 0;
  let depthBrace = 0;
  let start = 0;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === "(") depthParen += 1;
    else if (ch === ")") depthParen = Math.max(0, depthParen - 1);
    else if (ch === "[") depthBracket += 1;
    else if (ch === "]") depthBracket = Math.max(0, depthBracket - 1);
    else if (ch === "{") depthBrace += 1;
    else if (ch === "}") depthBrace = Math.max(0, depthBrace - 1);
    else if (
      depthParen === 0 &&
      depthBracket === 0 &&
      depthBrace === 0 &&
      input.startsWith(delimiter, i)
    ) {
      parts.push(input.slice(start, i).trim());
      start = i + delimiter.length;
      i += delimiter.length - 1;
    }
  }
  const tail = input.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

/**
 * Parse `pkg.generated.mbti` produced by `moon info` into struct declarations,
 * enum declarations, and public function type signatures.
 */
export function parseMbtiDeclarations(mbtiText) {
  const lines = normalizeLf(mbtiText).split("\n");
  const structs = new Map();
  const enums = new Map();
  const functions = new Map();

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    const fnMatch = line.match(/^pub\s+fn\s+([A-Za-z_][A-Za-z0-9_]*)\s*\((.*)\)\s*->\s*(.+)$/u);
    if (fnMatch) {
      const [, fnName, paramsRaw, retRaw] = fnMatch;
      const params = paramsRaw.trim()
        ? splitTopLevel(paramsRaw, ",").map((p) => {
            const labelSep = p.indexOf(":");
            if (labelSep >= 0) {
              const rawName = p.slice(0, labelSep).replace(/[?~]/gu, "").trim();
              const rawType = p.slice(labelSep + 1).trim();
              return { name: rawName || null, type: rawType };
            }
            return { name: null, type: p.trim() };
          })
        : [];
      functions.set(fnName, { params, returnType: retRaw.trim() });
      continue;
    }

    const structMatch = line.match(/^pub(?:\(all\))?\s+struct\s+([A-Za-z_][A-Za-z0-9_]*)\s*\{$/u);
    if (structMatch) {
      const structName = structMatch[1];
      const fields = [];
      i += 1;
      while (i < lines.length && lines[i].trim() !== "}") {
        const fl = lines[i].trim();
        const fm = fl.match(/^(mut\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.+)$/u);
        if (fm) {
          fields.push({
            mutable: Boolean(fm[1]),
            name: fm[2],
            type: fm[3].trim(),
          });
        }
        i += 1;
      }
      structs.set(structName, fields);
      continue;
    }

    const enumMatch = line.match(/^pub(?:\(all\))?\s+enum\s+([A-Za-z_][A-Za-z0-9_]*)\s*\{$/u);
    if (enumMatch) {
      const enumName = enumMatch[1];
      const variants = [];
      i += 1;
      while (i < lines.length && lines[i].trim() !== "}") {
        const vl = lines[i].trim();
        if (!vl || vl.startsWith("//")) {
          i += 1;
          continue;
        }
        const vm = vl.match(/^([A-Za-z_][A-Za-z0-9_]*)(?:\((.*)\))?$/u);
        if (vm) {
          const payloadTypes = vm[2]?.trim()
            ? splitTopLevel(vm[2], ",").map((part) => {
                const colonIdx = part.indexOf(":");
                return colonIdx >= 0 ? part.slice(colonIdx + 1).trim() : part.trim();
              })
            : [];
          variants.push({ name: vm[1], payloadTypes });
        }
        i += 1;
      }
      enums.set(enumName, variants);
    }
  }

  return { structs, enums, functions };
}

/**
 * Scan `.mbt` source files in a single MoonBit package directory (non-recursive)
 * to map `#export_name("jsName") pub fn mbt_name(param1 : ..., param2 : ...)`
 * so generated `.d.ts` uses readable parameter names and exact `.mbti` types.
 */
export function parseMoonBitExportMappings(pkgDir) {
  const exportToMbt = new Map();
  if (!fs.existsSync(pkgDir)) return exportToMbt;
  const files = fs
    .readdirSync(pkgDir)
    .filter((f) => f.endsWith(".mbt") && !f.endsWith("_test.mbt") && !f.endsWith("_wbtest.mbt"))
    .sort();

  const exportRe =
    /#export_name\(\s*"([^"]+)"\s*\)\s*(?:\/\/[^\n]*\n\s*)*pub\s+fn\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([\s\S]*?)\)\s*->/gu;
  for (const name of files) {
    const src = normalizeLf(fs.readFileSync(path.join(pkgDir, name), "utf8"));
    for (const m of src.matchAll(exportRe)) {
      const [, jsName, mbtName, rawParams] = m;
      const paramNames = rawParams.trim()
        ? splitTopLevel(rawParams, ",").map((p, idx) => {
            const colon = p.indexOf(":");
            const raw = (colon >= 0 ? p.slice(0, colon) : p).replace(/[?~]/gu, "").trim();
            return /^[A-Za-z_$][A-Za-z0-9_$]*$/u.test(raw) ? raw : `arg${idx}`;
          })
        : [];
      exportToMbt.set(jsName, { mbtName, paramNames });
    }
  }
  return exportToMbt;
}

const TS_RESERVED_PARAM_NAMES = new Set([
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "debugger",
  "default",
  "delete",
  "do",
  "else",
  "enum",
  "export",
  "extends",
  "false",
  "finally",
  "for",
  "function",
  "if",
  "import",
  "in",
  "instanceof",
  "new",
  "null",
  "return",
  "super",
  "switch",
  "this",
  "throw",
  "true",
  "try",
  "typeof",
  "var",
  "void",
  "while",
  "with",
  "yield",
]);

function safeTsParamName(name, idx) {
  if (!name || TS_RESERVED_PARAM_NAMES.has(name)) return `arg${idx}`;
  return name;
}

/**
 * Translate a MoonBit `.mbti` type expression into its exact zero-copy JS/TS type
 * emitted by `moonc v1.0+` JS backend.
 */
export function moonBitTypeToTs(
  rawType,
  knownTypeNames,
  { isReturn = false, typeNameMap = null, localAlias = null } = {},
) {
  const t = rawType.trim();
  if (t === "Unit") return isReturn ? "void" : "MoonBit.Unit";
  if (t === "Bool") return "boolean";
  if (
    t === "Int" ||
    t === "Int32" ||
    t === "Int16" ||
    t === "UInt" ||
    t === "UInt16" ||
    t === "Byte" ||
    t === "Char" ||
    t === "Float" ||
    t === "Double"
  ) {
    return "number";
  }
  if (t === "Int64") return "MoonBit.Int64";
  if (t === "UInt64") return "MoonBit.UInt64";
  if (t === "String") return "string";
  if (t === "Bytes") return "Uint8Array";

  const optInner = t.endsWith("?")
    ? t.slice(0, -1).trim()
    : t.match(/^Option\[([\s\S]+)\]$/u)?.[1]?.trim() ?? null;
  if (optInner !== null) {
    // Single-level `T?` is unboxed (`T | undefined`) in MoonBit JS backend.
    if (!optInner.endsWith("?") && !optInner.startsWith("Option[")) {
      return `${moonBitTypeToTs(optInner, knownTypeNames, { typeNameMap, localAlias })} | undefined`;
    }
    return "unknown";
  }

  const fixedArrMatch = t.match(/^FixedArray\[([\s\S]+)\]$/u);
  if (fixedArrMatch) {
    const elemTs = moonBitTypeToTs(fixedArrMatch[1], knownTypeNames, { typeNameMap, localAlias });
    const wrapped = elemTs.includes("|") ? `(${elemTs})` : elemTs;
    return isReturn ? `${wrapped}[]` : `readonly ${wrapped}[]`;
  }

  const resMatch = t.match(/^Result\[([\s\S]+)\]$/u);
  if (resMatch) {
    const args = splitTopLevel(resMatch[1], ",");
    if (args.length === 2) {
      return `MoonBit.Result<${moonBitTypeToTs(args[0], knownTypeNames, { typeNameMap, localAlias })}, ${moonBitTypeToTs(args[1], knownTypeNames, { typeNameMap, localAlias })}>`;
    }
  }

  if (t.startsWith("(") && t.endsWith(")")) {
    const elems = splitTopLevel(t.slice(1, -1), ",");
    if (elems.length >= 2) {
      const fields = elems.map(
        (el, idx) =>
          `readonly _${idx}: ${moonBitTypeToTs(el, knownTypeNames, { isReturn, typeNameMap, localAlias })}`,
      );
      return `{ ${fields.join("; ")} }`;
    }
  }

  if (typeNameMap) {
    if (typeNameMap.has(t)) return typeNameMap.get(t);
    if (localAlias && typeNameMap.has(`@${localAlias}.${t}`)) {
      return typeNameMap.get(`@${localAlias}.${t}`);
    }
  }
  if (knownTypeNames.has(t)) return t;
  return "unknown";
}

/**
 * Upgrade MoonBit's raw `<pkg>.d.ts` using `pkg.generated.mbti` and `#export_name`
 * mappings so TypeScript callers get full `interface` / union / `FixedArray` typing
 * without writing any handwritten TypeScript bridge layer.
 */
export function synthesizeRichMoonBitDts({
  rawDts,
  mbtiText,
  exportMappings,
  importedMbtiByAlias = null,
  moonbitDtsImportPath = "./moonbit.d.ts",
}) {
  const normalizedRaw = normalizeLf(rawDts);
  if (!mbtiText) {
    return normalizedRaw.replace(
      'import type * as MoonBit from "./moonbit.d.ts";',
      `import type * as MoonBit from "${moonbitDtsImportPath}";`,
    );
  }

  const { structs, enums, functions } = parseMbtiDeclarations(mbtiText);
  const typeNameCounts = new Map();
  const bumpTypeCount = (name) => typeNameCounts.set(name, (typeNameCounts.get(name) ?? 0) + 1);
  for (const name of structs.keys()) bumpTypeCount(name);
  for (const name of enums.keys()) bumpTypeCount(name);

  const importedParsed = [];
  if (importedMbtiByAlias) {
    for (const [alias, subText] of [...importedMbtiByAlias.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      const parsedSub = parseMbtiDeclarations(subText);
      for (const name of parsedSub.structs.keys()) bumpTypeCount(name);
      for (const name of parsedSub.enums.keys()) bumpTypeCount(name);
      importedParsed.push({ alias, ...parsedSub });
    }
  }

  const typeNameMap = new Map();
  const knownTypeNames = new Set([...structs.keys(), ...enums.keys()]);
  for (const { alias, structs: subStructs, enums: subEnums } of importedParsed) {
    for (const name of [...subStructs.keys(), ...subEnums.keys()]) {
      const tsName = (typeNameCounts.get(name) ?? 0) > 1 ? `${alias}__${name}` : name;
      typeNameMap.set(`@${alias}.${name}`, tsName);
      knownTypeNames.add(tsName);
    }
  }

  const emitStruct = (tsName, fields, localAlias = null) => {
    const fieldLines = fields.map((f) => {
      const isOptional =
        (f.type.endsWith("?") && !f.type.slice(0, -1).endsWith("?")) ||
        (f.type.startsWith("Option[") && !f.type.slice(7, -1).startsWith("Option["));
      const tsType = moonBitTypeToTs(f.type, knownTypeNames, { isReturn: true, typeNameMap, localAlias });
      const mod = f.mutable ? "" : "readonly ";
      return `  ${mod}${f.name}${isOptional ? "?" : ""}: ${tsType};`;
    });
    return `export interface ${tsName} {\n${fieldLines.join("\n")}\n}`;
  };

  const emitEnum = (tsName, variants, localAlias = null) => {
    const arms = variants.map((v, tagIdx) => {
      if (v.payloadTypes.length === 0) {
        return `  | /* ${v.name} */ { readonly $tag: ${tagIdx} }`;
      }
      const payloadFields = v.payloadTypes.map(
        (pt, pIdx) =>
          `readonly _${pIdx}: ${moonBitTypeToTs(pt, knownTypeNames, { isReturn: true, typeNameMap, localAlias })}`,
      );
      return `  | /* ${v.name} */ { readonly $tag: ${tagIdx}; ${payloadFields.join("; ")} }`;
    });
    return `export type ${tsName} =\n${arms.join("\n")};`;
  };

  const typeBlocks = [];
  for (const [structName, fields] of structs.entries()) {
    typeBlocks.push(emitStruct(structName, fields, null));
  }
  for (const [enumName, variants] of enums.entries()) {
    typeBlocks.push(emitEnum(enumName, variants, null));
  }
  for (const { alias, structs: subStructs, enums: subEnums } of importedParsed) {
    for (const [structName, fields] of subStructs.entries()) {
      const tsName = typeNameMap.get(`@${alias}.${structName}`) ?? structName;
      typeBlocks.push(emitStruct(tsName, fields, alias));
    }
    for (const [enumName, variants] of subEnums.entries()) {
      const tsName = typeNameMap.get(`@${alias}.${enumName}`) ?? enumName;
      typeBlocks.push(emitEnum(tsName, variants, alias));
    }
  }

  // Rewrite `export function <jsName>(...): ...;` declarations when `.mbti` signature is known.
  const upgradedBody = normalizedRaw
    .replace(
      'import type * as MoonBit from "./moonbit.d.ts";',
      `import type * as MoonBit from "${moonbitDtsImportPath}";`,
    )
    .replace(/export\s+function\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\([\s\S]*?\)\s*:\s*[^;]+;/gu, (full, jsName) => {
      const mapped = exportMappings.get(jsName);
      const mbtFnName = mapped?.mbtName ?? jsName;
      const fnSig = functions.get(mbtFnName);
      if (!fnSig) return full;
      const paramsTs = fnSig.params.map((p, idx) => {
        const pName = safeTsParamName(mapped?.paramNames?.[idx] ?? p.name, idx);
        const pType = moonBitTypeToTs(p.type, knownTypeNames, { isReturn: false, typeNameMap });
        return `${pName}: ${pType}`;
      });
      const retTs = moonBitTypeToTs(fnSig.returnType, knownTypeNames, { isReturn: true, typeNameMap });
      return `export function ${jsName}(${paramsTs.join(", ")}): ${retTs};`;
    });

  if (typeBlocks.length === 0) return upgradedBody;

  const importLine = `import type * as MoonBit from "${moonbitDtsImportPath}";`;
  if (upgradedBody.includes(importLine)) {
    return upgradedBody.replace(importLine, `${importLine}\n\n${typeBlocks.join("\n\n")}`);
  }
  return `${typeBlocks.join("\n\n")}\n\n${upgradedBody}`;
}

/**
 * Normalize a `moon build --target js --release --no-strip` Source Map v3 JSON string:
 *   1. Relativize `sources` to `dstJsDir` using POSIX `/` separators (zero machine-path drift).
 *   2. Shift `mappings` down by `prependLineCount` lines (`";".repeat(prependLineCount)`) so
 *      prepended `// Generated from ...` banner lines in `.js` stay 100% line-accurate for
 *      Node V8 coverage projection (`dual-coverage.mjs`) and Sentry/Wrangler stack traces.
 */
export function normalizeGeneratedSourceMap(
  rawMapJson,
  { repoRoot = null, buildPkgDir, dstJsPath, prependLineCount = 1 },
) {
  const parsed = JSON.parse(rawMapJson);
  const dstDir = path.dirname(dstJsPath);
  const resolvedRoot = repoRoot ? path.resolve(repoRoot) : null;
  const sources = Array.isArray(parsed.sources)
    ? parsed.sources.map((src) => {
        const absSrc = path.isAbsolute(src) ? src : path.resolve(buildPkgDir, src);
        const posixAbs = absSrc.replace(/\\/gu, "/");
        const isOutsideRepo =
          (resolvedRoot && !absSrc.startsWith(`${resolvedRoot}${path.sep}`)) ||
          posixAbs.includes("/.moon");
        if (isOutsideRepo) {
          const coreIdx = posixAbs.indexOf("/lib/core/");
          if (coreIdx !== -1) {
            return `moon-core://${posixAbs.slice(coreIdx + "/lib/core/".length)}`;
          }
          return `external://${path.posix.basename(posixAbs)}`;
        }
        return path.relative(dstDir, absSrc).replace(/\\/gu, "/");
      })
    : [];
  const prefix = ";".repeat(Math.max(0, prependLineCount));
  const normalized = {
    version: 3,
    file: path.basename(dstJsPath),
    sources,
    ...(Array.isArray(parsed.sourcesContent) ? { sourcesContent: parsed.sourcesContent } : {}),
    names: Array.isArray(parsed.names) ? parsed.names : [],
    mappings: `${prefix}${typeof parsed.mappings === "string" ? parsed.mappings : ""}`,
  };
  return `${JSON.stringify(normalized)}\n`;
}

function collectAllMoonBitPackages(mbtDir) {
  const results = [];
  function walk(currentDir, relSubPath) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    const pkgContent = readOptionalUtf8(path.join(currentDir, "moon.pkg"));
    if (pkgContent !== null) {
      results.push({ pkgDir: currentDir, relSubPath, pkgContent });
    }
    for (const ent of entries) {
      if (!ent.isDirectory()) continue;
      if (ent.name === "_build" || ent.name === ".mooncakes" || ent.name.startsWith(".")) continue;
      const nextRel = relSubPath ? `${relSubPath}/${ent.name}` : ent.name;
      walk(path.join(currentDir, ent.name), nextRel);
    }
  }
  walk(mbtDir, "");
  return results;
}

function loadImportedLocalMbtiByAlias(mbtDir, pkgDir) {
  const modText = readOptionalUtf8(path.join(mbtDir, "moon.mod")) ?? "";
  const modName = modText.match(/^\s*name\s*=\s*"([^"]+)"/mu)?.[1] ?? "";
  if (!modName) return null;
  const pkgText = readOptionalUtf8(path.join(pkgDir, "moon.pkg")) ?? "";
  const imported = new Map();
  const importRe = /"([^"]+)"(?:\s+as\s+@?([A-Za-z_][A-Za-z0-9_]*))?/gu;
  const importBlock = pkgText.match(/import\s*\{([\s\S]*?)\}/u)?.[1] ?? "";
  for (const m of importBlock.matchAll(importRe)) {
    const fullPkg = m[1];
    if (!fullPkg.startsWith(`${modName}/`)) continue;
    const relSub = fullPkg.slice(modName.length + 1);
    const alias = m[2] ?? path.posix.basename(relSub);
    const subMbti = readOptionalUtf8(path.join(mbtDir, relSub, "pkg.generated.mbti"));
    if (subMbti !== null) imported.set(alias, subMbti);
  }
  return imported.size > 0 ? imported : null;
}

function collectForeignLibraryPackages(mbtDir) {
  const modText = fs.readFileSync(path.join(mbtDir, "moon.mod"), "utf8");
  const modNameMatch = modText.match(/^\s*name\s*=\s*"([^"]+)"/mu);
  const modBase = modNameMatch ? path.posix.basename(modNameMatch[1]) : "core";
  return collectAllMoonBitPackages(mbtDir)
    .filter(({ pkgContent }) => /pkgtype\s*\(\s*kind\s*:\s*"foreign_library"\s*\)/u.test(pkgContent))
    .map(({ pkgDir, relSubPath }) => ({
      pkgDir,
      relSubPath,
      leafName: relSubPath ? path.posix.basename(relSubPath) : modBase,
    }));
}

function hasAnyMoonBitTests(mbtDir) {
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.isDirectory()) {
        if (ent.name === "_build" || ent.name === ".mooncakes" || ent.name.startsWith(".")) continue;
        if (walk(path.join(dir, ent.name))) return true;
      } else if (ent.name.endsWith("_test.mbt") || ent.name.endsWith("_wbtest.mbt")) {
        return true;
      }
    }
    return false;
  }
  return walk(mbtDir);
}

function snapshotMbtiFiles(foreignPkgs) {
  const preInfoMbti = new Map();
  for (const fp of foreignPkgs) {
    const mbtiPath = path.join(fp.pkgDir, "pkg.generated.mbti");
    const rawBefore = readOptionalUtf8(mbtiPath);
    preInfoMbti.set(mbtiPath, rawBefore === null ? null : normalizeLf(rawBefore));
  }
  return preInfoMbti;
}

function checkMbtiDriftAndRestore(repoRoot, preInfoMbti) {
  const drifted = [];
  for (const [mbtiPath, before] of preInfoMbti.entries()) {
    const rawAfter = readOptionalUtf8(mbtiPath);
    const after = rawAfter === null ? null : normalizeLf(rawAfter);
    if (before !== after) {
      if (before === null) fs.rmSync(mbtiPath, { force: true });
      else writeFileAtomically(mbtiPath, before);
      drifted.push(path.relative(repoRoot, mbtiPath).replace(/\\/gu, "/"));
    }
  }
  return drifted;
}

function syncOrCheckCoLocatedGeneratedArtifacts(repoRoot, pkgInfo, foreignPkgs, { writeMode = false } = {}) {
  const { mbtDir, relMbtDir, generatedDir } = pkgInfo;
  const buildRoot = path.join(mbtDir, "_build", "js", "release", "build");
  const expectedFiles = new Map();
  if (pkgInfo.emitEsmPackageJson) {
    expectedFiles.set("package.json", '{\n  "type": "module"\n}\n');
  }
  const banner = `// Generated from ${relMbtDir} via \`node scripts/verify-moonbit.mjs --write\`. Do not edit by hand.\n`;

  for (const fp of foreignPkgs) {
    const outDir = fp.relSubPath ? path.join(buildRoot, fp.relSubPath) : buildRoot;
    const srcJs = path.join(outDir, `${fp.leafName}.js`);
    const srcDts = path.join(outDir, `${fp.leafName}.d.ts`);
    const srcMap = path.join(outDir, `${fp.leafName}.js.map`);
    const srcMoonbitDts = path.join(outDir, "moonbit.d.ts");

    const outSubPrefix = fp.relSubPath ? fp.relSubPath.replace(/\//gu, "-") : fp.leafName;
    const dstJsRel = `${outSubPrefix}.js`;
    const dstDtsRel = `${outSubPrefix}.d.ts`;
    const dstMapRel = `${outSubPrefix}.js.map`;

    if (!expectedFiles.has("moonbit.d.ts")) {
      const moonbitDts = readOptionalUtf8(srcMoonbitDts);
      if (moonbitDts !== null) {
        expectedFiles.set("moonbit.d.ts", normalizeLf(moonbitDts));
      }
    }

    let jsContent = normalizeLf(fs.readFileSync(srcJs, "utf8"));
    jsContent = jsContent.replace(
      /\/\/#\s*sourceMappingURL=.*$/mu,
      `//# sourceMappingURL=${dstMapRel}`,
    );
    expectedFiles.set(dstJsRel, `${banner}${jsContent}`);

    const mbtiPath = path.join(fp.pkgDir, "pkg.generated.mbti");
    const mbtiText = readOptionalUtf8(mbtiPath) ?? "";
    const exportMappings = parseMoonBitExportMappings(fp.pkgDir);
    const importedMbtiByAlias = loadImportedLocalMbtiByAlias(mbtDir, fp.pkgDir);
    const richDts = synthesizeRichMoonBitDts({
      rawDts: fs.readFileSync(srcDts, "utf8"),
      mbtiText,
      exportMappings,
      importedMbtiByAlias,
      moonbitDtsImportPath: "./moonbit.d.ts",
    });
    expectedFiles.set(dstDtsRel, `${banner}${richDts}`);

    const rawMap = readOptionalUtf8(srcMap);
    if (rawMap !== null) {
      const dstJsAbs = path.join(generatedDir, dstJsRel);
      const normMap = normalizeGeneratedSourceMap(rawMap, {
        repoRoot,
        buildPkgDir: fp.pkgDir,
        dstJsPath: dstJsAbs,
        prependLineCount: 1,
      });
      expectedFiles.set(dstMapRel, normMap);
    }
  }

  const drifted = [];
  if (writeMode) {
    fs.mkdirSync(generatedDir, { recursive: true });
    for (const [relName, content] of expectedFiles.entries()) {
      const dstAbs = path.join(generatedDir, relName);
      writeFileAtomically(dstAbs, content);
    }
    // Remove stale files in `src/generated/` no longer produced by any subpackage.
    for (const existing of readOptionalDirEntries(generatedDir)) {
      if (!expectedFiles.has(existing)) {
        fs.rmSync(path.join(generatedDir, existing), { recursive: true, force: true });
      }
    }
  } else {
    for (const [relName, expected] of expectedFiles.entries()) {
      const dstAbs = path.join(generatedDir, relName);
      const rawActual = readOptionalUtf8(dstAbs);
      const actual = rawActual === null ? null : normalizeLf(rawActual);
      if (actual !== expected) {
        drifted.push(path.relative(repoRoot, dstAbs).replace(/\\/gu, "/"));
      }
    }
    for (const existing of readOptionalDirEntries(generatedDir)) {
      if (!expectedFiles.has(existing)) {
        drifted.push(path.relative(repoRoot, path.join(generatedDir, existing)).replace(/\\/gu, "/"));
      }
    }
  }
  return drifted;
}

export async function runMoonCommand(args, { cwd, env = process.env, label = cwd, logs = [] } = {}) {
  try {
    const { stdout, stderr } = await execFileAsync("moon", args, {
      cwd,
      env,
      maxBuffer: 32 * 1024 * 1024,
    });
    if (stdout) logs.push(stdout);
    if (stderr) logs.push(stderr);
    return stdout;
  } catch (error) {
    if (error?.stdout) logs.push(String(error.stdout));
    if (error?.stderr) logs.push(String(error.stderr));
    const wrapped = new Error(`moon ${args.join(" ")} failed in ${label}: ${error?.message ?? error}`);
    wrapped.output = logs.join("");
    throw wrapped;
  }
}

/**
 * Build, typecheck, unit-test, and synchronize/check all artifacts for one co-located
 * workspace MoonBit domain directory (`<pkg>/mbt` -> `<pkg>/src/generated`).
 * Captures command output per root so bounded-parallel verification across
 * independent roots never interleaves stdout/stderr.
 */
export async function verifyOrBuildCoLocatedMoonBitPackage(
  repoRoot,
  pkgInfo,
  { writeMode = false, env = process.env } = {},
) {
  const { mbtDir, relMbtDir } = pkgInfo;
  const logs = [];
  const run = (args) => runMoonCommand(args, { cwd: mbtDir, env, label: relMbtDir, logs });

  await run(["check", "--deny-warn"]);
  if (hasAnyMoonBitTests(mbtDir)) {
    await run(["test", "--target", "js"]);
  }

  const foreignPkgs = collectForeignLibraryPackages(mbtDir);
  const allPkgs = collectAllMoonBitPackages(mbtDir);
  const preInfoMbti = writeMode ? null : snapshotMbtiFiles(allPkgs);
  await run(["info"]);
  const drifted = writeMode ? [] : checkMbtiDriftAndRestore(repoRoot, preInfoMbti);

  await run(["build", "--target", "js", "--release", "--no-strip"]);
  drifted.push(...syncOrCheckCoLocatedGeneratedArtifacts(repoRoot, pkgInfo, foreignPkgs, { writeMode }));

  return { drifted, packageCount: foreignPkgs.length, output: logs.join("") };
}

const DISABLED_MOONBIT_CACHE = Object.freeze({
  enabled: false,
  cacheFile: null,
  canRead: false,
  canWrite: false,
});

/**
 * Resolve MoonBit per-root content-addressed verification cache configuration
 * from the shared `XMATRIX_TEST_CONTENT_CACHE_*` environment contract.
 */
export function resolveMoonBitCacheConfig(env = process.env) {
  const rawDir = String(env.XMATRIX_TEST_CONTENT_CACHE_DIR ?? "").trim();
  const mode = String(env.XMATRIX_TEST_CONTENT_CACHE_MODE ?? "read-write").trim().toLowerCase();
  const flagOff = env.XMATRIX_TEST_CONTENT_CACHE === "0" || env.XMATRIX_TEST_CONTENT_CACHE === "false";
  if (!rawDir || rawDir === "off" || rawDir === "0" || flagOff || mode === "off" || mode === "disabled") {
    return { ...DISABLED_MOONBIT_CACHE };
  }
  const baseDir = rawDir.startsWith("~/") ? path.join(os.homedir(), rawDir.slice(2)) : path.resolve(rawDir);
  return {
    enabled: true,
    cacheFile: path.join(baseDir, "moonbit-verify.json"),
    canRead: mode !== "write-only",
    canWrite: mode !== "read-only",
  };
}

export function loadMoonBitPassCache(cacheFile) {
  const entries = new Map();
  if (!cacheFile) return entries;
  const raw = readOptionalUtf8(cacheFile);
  if (raw === null) return entries;
  try {
    const parsed = JSON.parse(raw);
    if (
      parsed?.schemaVersion !== MOONBIT_VERIFY_CACHE_SCHEMA_VERSION ||
      !parsed.entries ||
      typeof parsed.entries !== "object"
    ) {
      return entries;
    }
    for (const [key, value] of Object.entries(parsed.entries)) {
      if (typeof value === "string" && HEX_SHA256_RE.test(value)) {
        entries.set(key, value);
      }
    }
  } catch {
    return new Map();
  }
  return entries;
}

export function saveMoonBitPassCache(cacheFile, entriesMap) {
  if (!cacheFile) return;
  const sortedEntries = Object.fromEntries(
    [...entriesMap.entries()].sort((a, b) => a[0].localeCompare(b[0])),
  );
  const payload = `${JSON.stringify(
    {
      schemaVersion: MOONBIT_VERIFY_CACHE_SCHEMA_VERSION,
      entries: sortedEntries,
    },
    null,
    2,
  )}\n`;
  writeFileAtomically(cacheFile, payload);
}

function moonModDeclaresDependencies(moonModText) {
  // Fail closed if a module root declares any external or path-based `deps`
  // outside its own directory tree so cross-root dependencies can never be missed.
  const stripped = normalizeLf(moonModText)
    .replace(/\/\/[^\n]*/gu, "")
    .replace(/#[^\n]*/gu, "");
  return /^\s*(?:"deps"|deps)\s*[:=]/mu.test(stripped);
}

function lstatOptional(targetPath) {
  try {
    return fs.lstatSync(targetPath);
  } catch (error) {
    if (isEnoent(error)) return null;
    throw error;
  }
}

function hashDirectoryTree(hasher, label, dirAbs, { required = false } = {}) {
  const rootStat = lstatOptional(dirAbs);
  if (rootStat === null) {
    if (required) return false;
    hasher.update(`${label}:<missing>\0`);
    return true;
  }
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) return false;

  const walk = (currentDir, relPrefix) => {
    const names = fs.readdirSync(currentDir).sort((a, b) => a.localeCompare(b));
    for (const name of names) {
      const fullPath = path.join(currentDir, name);
      const st = lstatOptional(fullPath);
      if (st === null || st.isSymbolicLink()) return false;
      const relPosix = relPrefix ? `${relPrefix}/${name}` : name;
      if (st.isDirectory()) {
        if (MOONBIT_HASH_SKIP_DIRS.has(name)) continue;
        if (!walk(fullPath, relPosix)) return false;
        continue;
      }
      if (!st.isFile()) return false;
      const bytes = fs.readFileSync(fullPath);
      hasher.update(`${label}/${relPosix}\0${bytes.length}\0`);
      hasher.update(bytes);
      hasher.update("\0");
    }
    return true;
  };

  hasher.update(`${label}:<dir>\0`);
  return walk(dirAbs, "");
}

/**
 * Compute a strict, fail-closed SHA-256 content hash for one MoonBit module root.
 * Returns `null` (forcing fresh verification) if toolchain versions are unavailable,
 * `moon.mod` declares cross-root/external deps, symlinks appear, or any required
 * verification script/file is missing.
 */
export function hashMoonBitRootInputs(
  repoRoot,
  rootSpec,
  {
    moonVersion = "",
    z3Version = "",
    extraFiles = [],
    runtimeIdentity = `${process.platform}:${process.arch}:${process.version}`,
  } = {},
) {
  const cleanMoon = String(moonVersion).trim();
  if (!cleanMoon) return null;
  const cleanZ3 = String(z3Version).trim();
  if (rootSpec.requiresZ3 && !cleanZ3) return null;

  const moonModText = readOptionalUtf8(path.join(rootSpec.mbtDir, "moon.mod"));
  const moonModJsonText = readOptionalUtf8(path.join(rootSpec.mbtDir, "moon.mod.json"));
  if (moonModText === null && moonModJsonText === null) return null;
  if (moonModText !== null && moonModDeclaresDependencies(moonModText)) return null;
  if (moonModJsonText !== null && moonModDeclaresDependencies(moonModJsonText)) return null;

  const hasher = createHash("sha256");
  hasher.update(`schema:${MOONBIT_VERIFY_CACHE_SCHEMA_VERSION}\0`);
  hasher.update(`runtime:${runtimeIdentity}\0`);
  hasher.update(`root:${rootSpec.id}\0`);
  hasher.update(`moon:${cleanMoon}\0`);
  if (rootSpec.requiresZ3) hasher.update(`z3:${cleanZ3}\0`);

  const sortedExtra = [...new Set(extraFiles.map((f) => f.replaceAll("\\", "/")))].sort((a, b) =>
    a.localeCompare(b),
  );
  for (const relFile of sortedExtra) {
    const absFile = path.resolve(repoRoot, relFile);
    const st = lstatOptional(absFile);
    if (st === null || st.isSymbolicLink() || !st.isFile()) return null;
    const bytes = fs.readFileSync(absFile);
    hasher.update(`extra/${relFile}\0${bytes.length}\0`);
    hasher.update(bytes);
    hasher.update("\0");
  }

  if (!hashDirectoryTree(hasher, "mbt", rootSpec.mbtDir, { required: true })) return null;
  if (!hashDirectoryTree(hasher, "generated", rootSpec.generatedDir, { required: false })) return null;
  return hasher.digest("hex");
}

export function countMoonBitSourceFiles(mbtDir) {
  let count = 0;
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.isDirectory()) {
        if (MOONBIT_HASH_SKIP_DIRS.has(ent.name)) continue;
        walk(path.join(dir, ent.name));
      } else if (ent.name.endsWith(".mbt")) {
        count += 1;
      }
    }
  };
  const st = lstatOptional(mbtDir);
  if (st && st.isDirectory()) walk(mbtDir);
  return count;
}

export async function runWithConcurrency(items, concurrency, worker) {
  const limit = Math.max(1, Math.min(items.length || 1, Number(concurrency) || 1));
  const results = Array.from({ length: items.length });
  let nextIndex = 0;
  let firstError = null;

  const runners = Array.from({ length: limit }, async () => {
    while (firstError === null) {
      const idx = nextIndex;
      if (idx >= items.length) break;
      nextIndex += 1;
      try {
        results[idx] = await worker(items[idx], idx);
      } catch (error) {
        if (firstError === null) firstError = error;
        return;
      }
    }
  });
  await Promise.all(runners);
  if (firstError !== null) throw firstError;
  return results;
}
