#!/usr/bin/env node
/**
 * Default-Deny Static Purity + Unidirectional Information-Flow Control (IFC) Gate
 * (`scripts/check-unidirectional-ifc.mjs`).
 *
 * Uses the real TypeScript Compiler API (`typescript` AST + TypeChecker) with
 * **DEFAULT-DENY** rules (not name blacklists):
 *
 *   1. Default-Deny Transitive Purity & Deep Immutability (`analyzePurity`):
 *      On every `@xmatrix-pure` module (discovered automatically across the repo):
 *        - Only `const` bindings are allowed (no `var`, no `let` reassignment, no
 *          `=` / `+=` / `++` / `--` / `delete` on variables, properties, or indices).
 *        - **Default-Deny globals**: only a minimal allowlist of pure standard roots
 *          (`Math.{min,max,floor,ceil,round,trunc,abs,sign}`, `Number`, `String`,
 *          `Boolean`, `BigInt`, `Array.isArray`, `Object.{freeze,keys,entries,values}`,
 *          read-only `Map`/`Set`, `RegExp`, `undefined`, `NaN`, `Infinity`) may be
 *          referenced. Destructuring `const { now } = Date` or touching `globalThis`
 *          is rejected on reference itself.
 *        - **Default-Deny methods & computed calls**: only an explicit non-mutating
 *          method allowlist (`.map`, `.filter`, `.reduce`, `.slice`, `.get`, `.has`,
 *          etc.) may be accessed/called. `.bind`, `.call`, `.apply`, `.push`,
 *          `arr["push"](1)`, etc. are all rejected by default.
 *        - **Transitive call-chain verification**: calling any function not verified
 *          pure (including external helpers reading `Date.now()` or mutating aliases)
 *          is rejected by default.
 *
 *   2. Capability-Propagating Unidirectional IFC (`analyzeUnidirectionalIfc`):
 *      - **Write capabilities are propagated as first-class values** through aliases
 *        (`const w = writeBody`), destructuring (`const { dispatch } = view`), object/
 *        array wrappers (`{ w: writeBody }`, `[writeBody]`), `.bind`, bracket calls
 *        (`obj["writeBody"]`, `view["dispatch"]`), and conditional selection.
 *      - **Complete implicit control-flow (`pc`)**: tracks `if`/`else`, `? :`, `switch`,
 *        `&&`/`||`, **sequential `pc` elevation after tainted early `return`/`throw`/
 *        `break`/`continue`**, AND **downstream-controlled callback selection**
 *        (`const cb = proj.hasText ? cbA : cbB; cb();`).
 *      - **Real production discovery**: scans all production `.ts`/`.tsx` files under
 *        `apps/web/src/components/{dashboard,document,pages}` (not a hardcoded 4-file list).
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import {
  checkHistoryBookPorts,
  checkStreamStorePorts,
  NON_TS_ASSET_SPEC_RE,
  SIMPLE_TYPE_FLAGS,
} from "./check-history-book-ports.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// --- Default-Deny Pure Allowlists ---

const PURE_MATH_PROPS = new Set([
  "min", "max", "floor", "ceil", "round", "trunc", "abs", "sign", "clz32", "imul",
]);

const PURE_NUMBER_PROPS = new Set([
  "isFinite", "isSafeInteger", "isInteger", "isNaN", "MAX_SAFE_INTEGER", "MIN_SAFE_INTEGER", "parseInt", "parseFloat",
]);

const PURE_OBJECT_PROPS = new Set([
  "freeze", "keys", "values", "entries", "is", "hasOwn",
]);

const PURE_ARRAY_STATIC_PROPS = new Set([
  "isArray", "from", "of",
]);

const PURE_GLOBAL_VALUE_ALLOWLIST = new Set([
  "undefined", "NaN", "Infinity",
  "Number", "String", "Boolean", "BigInt",
  "Map", "Set", "RegExp", "Error", "TypeError",
  "Math", "Object", "Array",
]);

const PURE_METHOD_ALLOWLIST = new Set([
  "map", "filter", "reduce", "reduceRight", "find", "findIndex", "some", "every",
  "slice", "concat", "includes", "indexOf", "lastIndexOf", "join", "flat", "flatMap",
  "at", "trim", "trimStart", "trimEnd", "padStart", "padEnd",
  "startsWith", "endsWith", "toLowerCase", "toUpperCase", "split", "replace", "replaceAll",
  "match", "exec", "test", "charAt", "charCodeAt", "codePointAt", "substring", "repeat",
  "get", "has", "keys", "values", "entries", "toString", "valueOf",
]);

// --- IFC Capability & Downstream Type Seeds ---

export const DOWNSTREAM_TYPE_RE = /\b(?:ReadOnlyProjection|DownstreamRead|DownstreamProjection|HistorySnapshot|WarmupMessage|WarmupPage|StreamPreview|BlockStreamEntry|EphemeralRemoteEditDraft|PersistenceAck|RuntimeMetadata|RuntimeProjection|IndexedDBCache|CompletionMenuState|ReadOnlyEditorProjection)\b/u;
const DOWNSTREAM_LEVEL_RE = /__ifcLevel["']?\s*:\s*["']L[01]["']/u;

export const WRITE_CAPABILITY_TYPE_RE = /\b(?:EditorView|WriteCapability|BodyWritePort|AuthorityWritePort)\b/u;
export const PROSEMIRROR_TX_TYPE_RE = /\b(?:Transaction|Transform)\b/u;
export const YJS_DOC_TYPE_RE = /\b(?:XmlFragment|XmlText|YText|YXmlFragment)\b/u;

// ProseMirror Transaction-only mutation methods (MUST have Transaction/Transform receiver type — NOT String.prototype.replace!)
const PROSEMIRROR_TX_METHODS = new Set([
  "insertText", "replaceWith", "replace", "replaceRange", "replaceRangeWith", "deleteRange", "delete",
]);

// Domain authority/body write port methods (always write capabilities regardless of receiver name)
export const DOMAIN_WRITE_METHODS = new Set([
  "commitBlock", "editMessage", "updateMessageBody",
  "patchMessage", "applyExternalDraft", "submitBodyWrite", "writeBody",
  "setBody", "replaceBody", "writeShardFragment", "applyUpdate",
]);

export const WRITE_CAPABILITY_FUNCTIONS = new Set([
  "writeShardFragment", "commitBlock", "editMessage", "updateMessageBody",
  "patchMessage", "applyExternalDraft", "submitBodyWrite", "writeBody",
  "setBody", "replaceBody", "applyUpdate", "applyExternalDraftRef",
]);

// Unidirectional monotonic stream-projection hooks whose subscription/input MUST NOT
// be conditionally gated or severed by local UI edit/click state (e.g. `!liveEditActive ? id : undefined`).
export const UNCONDITIONAL_STREAM_PROJECTION_HOOKS = new Set([
  "useBlockStreamEntry",
  "useBlockLocalCommit",
  "useSmoothStreamState",
]);

export const EDITOR_HUB_BOUNDARY_BASENAMES = new Set([
  "use-flow-selection-delete.ts",
  "use-channel-block-yjs-pool.ts",
  "channel-block-do-host.ts",
  "channel-block-session.ts",
  "channel-open-bundle-cache.ts",
  "use-workspace-shell-tail-cache.ts",
  "workspace-admin-views.tsx",
  "channel-document-adapter.ts",
]);

// --- Shared AST / Symbol Helpers ---

function getLine(sf, node) {
  return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
}

function getEnclosingFunction(node) {
  let cur = node.parent;
  while (cur) {
    if (
      ts.isFunctionDeclaration(cur)
      || ts.isFunctionExpression(cur)
      || ts.isArrowFunction(cur)
      || ts.isMethodDeclaration(cur)
    ) {
      return cur;
    }
    cur = cur.parent;
  }
  return null;
}

function functionLabel(fn, sf) {
  if (fn.name && ts.isIdentifier(fn.name)) return fn.name.text;
  if (fn.parent && ts.isVariableDeclaration(fn.parent) && ts.isIdentifier(fn.parent.name)) {
    return fn.parent.name.text;
  }
  if (fn.parent && ts.isPropertyAssignment(fn.parent) && ts.isIdentifier(fn.parent.name)) {
    return fn.parent.name.text;
  }
  return `<anonymous@${getLine(sf, fn)}>`;
}

function resolveSymbol(checker, node) {
  if (!node) return null;
  let sym = checker.getSymbolAtLocation(node);
  if (sym && (sym.flags & ts.SymbolFlags.Alias)) {
    try {
      sym = checker.getAliasedSymbol(sym);
    } catch {
      // ignore unresolved alias
    }
  }
  return sym ?? null;
}

function getFunctionDeclFromSymbol(sym) {
  if (!sym) return null;
  const decls = sym.getDeclarations?.() ?? [];
  for (const d of decls) {
    if (ts.isFunctionDeclaration(d) || ts.isMethodDeclaration(d)) return d;
    if (ts.isVariableDeclaration(d) && d.initializer) {
      if (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer)) {
        return d.initializer;
      }
    }
    if (ts.isPropertyAssignment(d) && d.initializer) {
      if (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer)) {
        return d.initializer;
      }
    }
  }
  return null;
}

function isTypePosition(node) {
  let cur = node.parent;
  while (cur) {
    if (
      ts.isTypeNode(cur)
      || ts.isTypeAliasDeclaration(cur)
      || ts.isInterfaceDeclaration(cur)
      || ts.isTypeParameterDeclaration(cur)
      || ts.isImportClause(cur)
      || ts.isImportSpecifier(cur)
      || ts.isExportSpecifier(cur)
      || ts.isPropertySignature(cur)
      || ts.isMethodSignature(cur)
    ) {
      return true;
    }
    cur = cur.parent;
  }
  return false;
}

function isDeclarationName(node) {
  const p = node.parent;
  if (!p) return false;
  if ((ts.isVariableDeclaration(p) || ts.isParameter(p) || ts.isFunctionDeclaration(p) || ts.isBindingElement(p)) && p.name === node) {
    return true;
  }
  if (ts.isPropertyAssignment(p) && p.name === node) return true;
  if (ts.isPropertyAccessExpression(p) && p.name === node) return true;
  if (ts.isMethodDeclaration(p) && p.name === node) return true;
  if (ts.isLabeledStatement(p) && p.label === node) return true;
  return false;
}

function symbolHasDeclarationMatching(sym, predicate) {
  if (!sym) return false;
  return (sym.getDeclarations?.() ?? []).some((d) => {
    const sf = d.getSourceFile();
    return Boolean(sf && predicate(sf));
  });
}

function isSymbolDeclaredInUserCode(sym) {
  return symbolHasDeclarationMatching(sym, (sf) => !sf.isDeclarationFile);
}

function isSymbolFromPurePackage(sym) {
  return symbolHasDeclarationMatching(
    sym,
    (sf) =>
      sf.fileName.includes("packages/core-mbt/")
      || sf.fileName.includes("@xmatrix/core-mbt")
      || sf.fileName.includes("apps/web/src/generated/"),
  );
}

// ============================================================================
// 1. Default-Deny Transitive Purity & Deep Immutability Checker
// ============================================================================

export function analyzePurity(program, targetFilePaths, depsCollector) {
  const checker = program.getTypeChecker();
  const targetSet = new Set(targetFilePaths.map((p) => path.resolve(p)));
  const violations = [];

  const fnDirectImpure = new Map();
  const fnCallees = new Map();
  const fnSourceFile = new Map();

  function recordDirect(fn, sf, reason) {
    if (!fn) {
      if (targetSet.has(path.resolve(sf.fileName))) {
        violations.push({
          code: "PURITY_VIOLATION",
          file: sf.fileName,
          line: reason.line,
          message: reason.message,
        });
      }
      return;
    }
    if (!fnDirectImpure.has(fn)) fnDirectImpure.set(fn, []);
    fnDirectImpure.get(fn).push(reason);
  }

  // Only scan pure target files + files transitively imported by them (avoids scanning unrelated 200+ UI files during purity check)
  const reachablePurityFiles = new Set(targetSet);
  const queue = [...targetSet];
  while (queue.length > 0) {
    const cur = queue.pop();
    const sf = program.getSourceFile(cur);
    if (!sf || sf.isDeclarationFile) continue;
    for (const stmt of sf.statements) {
      const moduleSpec =
        (ts.isImportDeclaration(stmt) || ts.isExportDeclaration(stmt))
        && stmt.moduleSpecifier
        && ts.isStringLiteral(stmt.moduleSpecifier)
          ? stmt.moduleSpecifier
          : null;
      if (moduleSpec) {
        const modSym = resolveSymbol(checker, moduleSpec);
        const modFile = modSym?.valueDeclaration?.getSourceFile?.()?.fileName;
        if (modFile && !modFile.endsWith(".d.ts") && !reachablePurityFiles.has(path.resolve(modFile))) {
          reachablePurityFiles.add(path.resolve(modFile));
          queue.push(path.resolve(modFile));
        }
      }
    }
  }

  if (depsCollector) {
    for (const file of reachablePurityFiles) depsCollector.add(file);
  }

  for (const sf of program.getSourceFiles()) {
    if (sf.isDeclarationFile) continue;
    if (!reachablePurityFiles.has(path.resolve(sf.fileName))) continue;
    const isTarget = targetSet.has(path.resolve(sf.fileName));

    function visit(node) {
      const fn = getEnclosingFunction(node);
      if (
        ts.isFunctionDeclaration(node)
        || ts.isFunctionExpression(node)
        || ts.isArrowFunction(node)
        || ts.isMethodDeclaration(node)
      ) {
        fnSourceFile.set(node, sf);
      }

      // 1. Only `const` bindings allowed in pure target files (no `var`, no `let` in target files;
      //    for imported non-target helpers we still detect mutation/ambient reads).
      if (ts.isVariableDeclarationList(node)) {
        const isConst = Boolean(node.flags & ts.NodeFlags.Const);
        const isLet = Boolean(node.flags & ts.NodeFlags.Let);
        if (!isConst && !isLet) {
          recordDirect(fn, sf, { line: getLine(sf, node), message: "`var` declaration is forbidden in pure code" });
        } else if (isTarget && isLet) {
          recordDirect(fn, sf, { line: getLine(sf, node), message: "Mutable `let` binding is forbidden in pure modules; use `const`" });
        }
      }

      // 2. Forbid all assignment operators (`=`, `+=`, etc.) and `++`/`--`/`delete`
      if (ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment) {
        const targetText = node.left.getText(sf);
        const kind = (ts.isPropertyAccessExpression(node.left) || ts.isElementAccessExpression(node.left))
          ? `Mutable property/index write '${targetText}' (including via const alias) is forbidden`
          : `Variable reassignment '${targetText}' is forbidden`;
        recordDirect(fn, sf, { line: getLine(sf, node), message: kind });
      }
      if (
        (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node))
        && (node.operator === ts.SyntaxKind.PlusPlusToken || node.operator === ts.SyntaxKind.MinusMinusToken)
      ) {
        recordDirect(fn, sf, { line: getLine(sf, node), message: `Mutating unary operator on '${node.operand.getText(sf)}' is forbidden` });
      }
      if (ts.isDeleteExpression(node)) {
        recordDirect(fn, sf, { line: getLine(sf, node), message: `Mutable 'delete ${node.expression.getText(sf)}' is forbidden` });
      }

      // 3. Default-Deny Global Identifier Check (catches `const { now } = Date`, `Date.now()`, `globalThis`, `window`, `Reflect`, etc. ON REFERENCE!)
      if (ts.isIdentifier(node) && !isTypePosition(node) && !isDeclarationName(node)) {
        const sym = resolveSymbol(checker, node);
        const isUserDeclared = isSymbolDeclaredInUserCode(sym);
        const isCoreMbt = isSymbolFromPurePackage(sym);
        if (!isUserDeclared && !isCoreMbt) {
          const name = node.text;
          if (!PURE_GLOBAL_VALUE_ALLOWLIST.has(name)) {
            recordDirect(fn, sf, {
              line: getLine(sf, node),
              message: `Non-allowlisted global/ambient reference '${name}' is forbidden in pure code`,
            });
          } else if (name === "Math" || name === "Object" || name === "Array") {
            // Bare `Math`, `Object`, or `Array` (e.g. `const { random } = Math` or `const a = Object`) is forbidden;
            // ONLY direct allowlisted static property reads (`Math.min`, `Object.keys`, `Array.isArray`) are permitted!
            const parent = node.parent;
            if (!ts.isPropertyAccessExpression(parent) || parent.expression !== node) {
              recordDirect(fn, sf, {
                line: getLine(sf, node),
                message: `Destructuring/aliasing '${name}' is forbidden in pure code; call allowlisted static helpers directly`,
              });
            } else {
              const prop = parent.name.text;
              const ok =
                (name === "Math" && PURE_MATH_PROPS.has(prop))
                || (name === "Object" && PURE_OBJECT_PROPS.has(prop))
                || (name === "Array" && PURE_ARRAY_STATIC_PROPS.has(prop));
              if (!ok) {
                recordDirect(fn, sf, {
                  line: getLine(sf, parent),
                  message: `Non-allowlisted static member '${name}.${prop}' is forbidden in pure code`,
                });
              }
            }
          } else if (name === "Number") {
            const parent = node.parent;
            if (ts.isPropertyAccessExpression(parent) && parent.expression === node && !PURE_NUMBER_PROPS.has(parent.name.text)) {
              recordDirect(fn, sf, {
                line: getLine(sf, parent),
                message: `Non-allowlisted 'Number.${parent.name.text}' is forbidden in pure code`,
              });
            }
          }
        }
      }

      // 4. Default-Deny `new X(...)`: ONLY `new Map(...)`, `new Set(...)`, `new RegExp(...)` are allowed.
      // Stateful `/g` and `/y` regex flags mutate `lastIndex` on `.exec()`/`.test()`, violating purity.
      if (ts.isRegularExpressionLiteral(node)) {
        const lastSlash = node.text.lastIndexOf("/");
        const flags = lastSlash >= 0 ? node.text.slice(lastSlash + 1) : "";
        if (flags.includes("g") || flags.includes("y")) {
          recordDirect(fn, sf, {
            line: getLine(sf, node),
            message: `Stateful regex literal '${node.text}' with /g or /y flag mutates lastIndex and is forbidden in pure code`,
          });
        }
      }
      if (ts.isNewExpression(node)) {
        const ctor = ts.isIdentifier(node.expression) ? node.expression.text : node.expression.getText(sf);
        if (ctor !== "Map" && ctor !== "Set" && ctor !== "RegExp") {
          recordDirect(fn, sf, {
            line: getLine(sf, node),
            message: `Impure constructor 'new ${ctor}(...)' is forbidden in pure code`,
          });
        } else if (ctor === "RegExp" && node.arguments && node.arguments.length >= 2) {
          const flagsArg = node.arguments[1];
          const flagsText = ts.isStringLiteral(flagsArg) || ts.isNoSubstitutionTemplateLiteral(flagsArg) ? flagsArg.text : null;
          if (flagsText === null || flagsText.includes("g") || flagsText.includes("y")) {
            recordDirect(fn, sf, {
              line: getLine(sf, node),
              message: `RegExp constructor with dynamic or stateful (/g, /y) flags is forbidden in pure code`,
            });
          }
        }
      }

      // 5. Default-Deny `.bind` / `.call` / `.apply` & non-allowlisted method references (even WITHOUT immediate call!)
      if (ts.isPropertyAccessExpression(node)) {
        const prop = node.name.text;
        if (prop === "bind" || prop === "call" || prop === "apply") {
          recordDirect(fn, sf, {
            line: getLine(sf, node),
            message: `Reflective/bound method escape '.${prop}' is forbidden in pure code`,
          });
        } else if (isTarget) {
          // Check if property resolves to a callable method on a non-user-struct (e.g. Array/Map/Set/String/Object)
          const propType = checker.getTypeAtLocation(node);
          const isCallable = propType && propType.getCallSignatures().length > 0;
          const isStaticGlobal = ts.isIdentifier(node.expression) && ["Math", "Object", "Array", "Number"].includes(node.expression.text);
          const isUserObjProp = isSymbolDeclaredInUserCode(resolveSymbol(checker, node));
          if (isCallable && !isStaticGlobal && !isUserObjProp && !PURE_METHOD_ALLOWLIST.has(prop)) {
            recordDirect(fn, sf, {
              line: getLine(sf, node),
              message: `Non-allowlisted method '.${prop}' (default-deny in pure modules) is forbidden`,
            });
          }
        }
      }

      // 6. Default-Deny computed calls (`obj[key](...)`) & track transitive call graph
      if (ts.isCallExpression(node)) {
        if (ts.isElementAccessExpression(node.expression)) {
          recordDirect(fn, sf, {
            line: getLine(sf, node),
            message: `Computed bracket call '${node.expression.getText(sf)}(...)' is forbidden in pure code`,
          });
        }
        // Check non-target calls too for mutating methods (e.g., helper calling `arr.push(1)`)
        if (ts.isPropertyAccessExpression(node.expression)) {
          const prop = node.expression.name.text;
          const isStaticGlobal = ts.isIdentifier(node.expression.expression) && ["Math", "Object", "Array", "Number"].includes(node.expression.expression.text);
          const isUserProp = isSymbolDeclaredInUserCode(resolveSymbol(checker, node.expression));
          if (!isStaticGlobal && !isUserProp && !PURE_METHOD_ALLOWLIST.has(prop)) {
            recordDirect(fn, sf, {
              line: getLine(sf, node),
              message: `Non-allowlisted method call '.${prop}()' is forbidden in pure code`,
            });
          }
        }

        // Record interprocedural call edge for transitive purity checking
        const sym = resolveSymbol(checker, node.expression);
        const calleeFn = getFunctionDeclFromSymbol(sym);
        if (fn && calleeFn && calleeFn !== fn) {
          if (!fnCallees.has(fn)) fnCallees.set(fn, new Set());
          fnCallees.get(fn).add(calleeFn);
        }
        for (const arg of node.arguments) {
          if (ts.isIdentifier(arg)) {
            const cbFn = getFunctionDeclFromSymbol(resolveSymbol(checker, arg));
            if (fn && cbFn && cbFn !== fn) {
              if (!fnCallees.has(fn)) fnCallees.set(fn, new Set());
              fnCallees.get(fn).add(cbFn);
            }
          }
        }
      }

      ts.forEachChild(node, visit);
    }

    visit(sf);
  }

  // Fixed-point transitive impurity propagation along the call graph
  const fnTransitiveImpure = new Map();
  for (const [fn, reasons] of fnDirectImpure.entries()) {
    const sf = fnSourceFile.get(fn);
    if (sf && reasons.length > 0) {
      fnTransitiveImpure.set(fn, { chain: [functionLabel(fn, sf)], reason: reasons[0] });
    }
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (const [caller, callees] of fnCallees.entries()) {
      if (fnTransitiveImpure.has(caller)) continue;
      for (const callee of callees) {
        const imp = fnTransitiveImpure.get(callee);
        if (imp) {
          const sf = fnSourceFile.get(caller);
          fnTransitiveImpure.set(caller, {
            chain: [sf ? functionLabel(caller, sf) : "<fn>", ...imp.chain],
            reason: imp.reason,
          });
          changed = true;
          break;
        }
      }
    }
  }

  for (const [fn, info] of fnTransitiveImpure.entries()) {
    const sf = fnSourceFile.get(fn);
    if (!sf || !targetSet.has(path.resolve(sf.fileName))) continue;
    const directReasons = fnDirectImpure.get(fn);
    if (directReasons && directReasons.length > 0) {
      for (const r of directReasons) {
        violations.push({
          code: "PURITY_VIOLATION",
          file: sf.fileName,
          line: r.line,
          message: `${functionLabel(fn, sf)}: ${r.message}`,
        });
      }
    } else {
      violations.push({
        code: "TRANSITIVE_IMPURITY",
        file: sf.fileName,
        line: getLine(sf, fn),
        message: `${info.chain.join(" -> ")}: indirect impure call (${info.reason.message})`,
      });
    }
  }

  return violations;
}

// ============================================================================
// 2. Capability-Propagating, Early-Return & Callee-Selection Unidirectional IFC
// ============================================================================

function branchContainsEarlyExit(node) {
  if (!node) return false;
  if (
    ts.isReturnStatement(node)
    || ts.isThrowStatement(node)
    || ts.isBreakStatement(node)
    || ts.isContinueStatement(node)
  ) {
    return true;
  }
  if (ts.isFunctionLike(node)) return false;
  let found = false;
  ts.forEachChild(node, (c) => {
    if (!found && branchContainsEarlyExit(c)) found = true;
  });
  return found;
}

function isPrimitiveTypeNode(tn) {
  if (!tn) return false;
  switch (tn.kind) {
    case ts.SyntaxKind.StringKeyword:
    case ts.SyntaxKind.NumberKeyword:
    case ts.SyntaxKind.BooleanKeyword:
    case ts.SyntaxKind.VoidKeyword:
    case ts.SyntaxKind.UndefinedKeyword:
    case ts.SyntaxKind.NullKeyword:
    case ts.SyntaxKind.NeverKeyword:
    case ts.SyntaxKind.BigIntKeyword:
    case ts.SyntaxKind.SymbolKeyword:
    case ts.SyntaxKind.LiteralType:
      return true;
    case ts.SyntaxKind.ArrayType:
      return isPrimitiveTypeNode(tn.elementType);
    case ts.SyntaxKind.UnionType:
      return tn.types.every(isPrimitiveTypeNode);
    case ts.SyntaxKind.ParenthesizedType:
      return isPrimitiveTypeNode(tn.type);
    default:
      return false;
  }
}

function isNonDownstreamExprNode(node) {
  switch (node.kind) {
    case ts.SyntaxKind.StringLiteral:
    case ts.SyntaxKind.NumericLiteral:
    case ts.SyntaxKind.BigIntLiteral:
    case ts.SyntaxKind.NoSubstitutionTemplateLiteral:
    case ts.SyntaxKind.RegularExpressionLiteral:
    case ts.SyntaxKind.TrueKeyword:
    case ts.SyntaxKind.FalseKeyword:
    case ts.SyntaxKind.NullKeyword:
    case ts.SyntaxKind.JsxText:
    case ts.SyntaxKind.JsxElement:
    case ts.SyntaxKind.JsxSelfClosingElement:
    case ts.SyntaxKind.JsxFragment:
    case ts.SyntaxKind.TypeOfExpression:
    case ts.SyntaxKind.VoidExpression:
    case ts.SyntaxKind.ArrowFunction:
    case ts.SyntaxKind.FunctionExpression:
      return true;
    default:
      return false;
  }
}

const STRICT_PRIMITIVE_TYPE_FLAGS =
  ts.TypeFlags.StringLike
  | ts.TypeFlags.NumberLike
  | ts.TypeFlags.BooleanLike
  | ts.TypeFlags.Undefined
  | ts.TypeFlags.Null
  | ts.TypeFlags.Void
  | ts.TypeFlags.Never
  | ts.TypeFlags.ESSymbolLike
  | ts.TypeFlags.BigIntLike;

function isStrictlyPrimitiveType(t) {
  if (!t) return false;
  if (t.flags & STRICT_PRIMITIVE_TYPE_FLAGS) return true;
  if (t.isUnion?.() && t.types?.length > 0) {
    return t.types.every((member) => Boolean(member.flags & STRICT_PRIMITIVE_TYPE_FLAGS));
  }
  return false;
}

function canResolveToCallee(node) {
  switch (node.kind) {
    case ts.SyntaxKind.Identifier:
    case ts.SyntaxKind.PropertyAccessExpression:
    case ts.SyntaxKind.ElementAccessExpression:
    case ts.SyntaxKind.ParenthesizedExpression:
    case ts.SyntaxKind.AsExpression:
    case ts.SyntaxKind.NonNullExpression:
    case ts.SyntaxKind.SatisfiesExpression:
    case ts.SyntaxKind.ArrowFunction:
    case ts.SyntaxKind.FunctionExpression:
    case ts.SyntaxKind.ConditionalExpression:
    case ts.SyntaxKind.CallExpression:
      return true;
    default:
      return false;
  }
}

function isStaticWriteMethodName(name) {
  return (
    DOMAIN_WRITE_METHODS.has(name)
    || name === "dispatch"
    || PROSEMIRROR_TX_METHODS.has(name)
    || name === "insert"
    || name === "delete"
  );
}

function mightBeStaticWriteCap(node, depth = 0) {
  if (!node || depth > 8) return false;
  if (
    ts.isParenthesizedExpression(node)
    || ts.isAsExpression(node)
    || ts.isNonNullExpression(node)
    || ts.isSatisfiesExpression(node)
  ) {
    return mightBeStaticWriteCap(node.expression, depth + 1);
  }
  if (ts.isIdentifier(node)) return WRITE_CAPABILITY_FUNCTIONS.has(node.text);
  if (ts.isPropertyAccessExpression(node)) {
    const m = node.name.text;
    if (m === "bind" || m === "call" || m === "apply") {
      return mightBeStaticWriteCap(node.expression, depth + 1);
    }
    return isStaticWriteMethodName(m);
  }
  if (ts.isElementAccessExpression(node)) {
    const arg = node.argumentExpression;
    if (ts.isStringLiteral(arg)) return isStaticWriteMethodName(arg.text);
    return ts.isObjectLiteralExpression(node.expression) || ts.isArrayLiteralExpression(node.expression);
  }
  if (ts.isConditionalExpression(node)) {
    return mightBeStaticWriteCap(node.whenTrue, depth + 1) || mightBeStaticWriteCap(node.whenFalse, depth + 1);
  }
  if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "bind") {
    return mightBeStaticWriteCap(node.expression.expression, depth + 1);
  }
  return false;
}

function isAlwaysPrimitiveTypeExpr(node) {
  if (!node) return false;
  if (isNonDownstreamExprNode(node) || node.kind === ts.SyntaxKind.UndefinedKeyword) return true;
  if (ts.isTemplateExpression(node)) return true;
  if (ts.isPrefixUnaryExpression(node)) {
    const op = node.operator;
    return (
      op === ts.SyntaxKind.ExclamationToken
      || op === ts.SyntaxKind.PlusToken
      || op === ts.SyntaxKind.MinusToken
      || op === ts.SyntaxKind.TildeToken
    );
  }
  if (ts.isBinaryExpression(node)) {
    switch (node.operatorToken.kind) {
      case ts.SyntaxKind.EqualsEqualsToken:
      case ts.SyntaxKind.ExclamationEqualsToken:
      case ts.SyntaxKind.EqualsEqualsEqualsToken:
      case ts.SyntaxKind.ExclamationEqualsEqualsToken:
      case ts.SyntaxKind.LessThanToken:
      case ts.SyntaxKind.LessThanEqualsToken:
      case ts.SyntaxKind.GreaterThanToken:
      case ts.SyntaxKind.GreaterThanEqualsToken:
      case ts.SyntaxKind.InstanceOfKeyword:
      case ts.SyntaxKind.InKeyword:
        return true;
      default:
        return false;
    }
  }
  return false;
}

export function analyzeUnidirectionalIfc(
  program,
  targetFilePaths,
  depsCollector,
  importRootsCollector,
  importRootExportsCollector,
) {
  const checker = program.getTypeChecker();
  const targetSet = new Set(targetFilePaths.map((p) => path.resolve(p)));
  const allSourceFiles = program
    .getSourceFiles()
    .filter((sf) => !sf.isDeclarationFile && targetSet.has(path.resolve(sf.fileName)));

  // Memoize expensive TypeChecker lookups per Type, Symbol & AST node.
  const symCache = new WeakMap();
  const fnDeclCache = new WeakMap();
  const bindingSymsCache = new WeakMap();
  const earlyExitCache = new WeakMap();
  const nodeTypeCache = new WeakMap();
  const typeDownstreamCache = new WeakMap();
  const nodeDownstreamCache = new WeakMap();
  const symSafeNonDownstreamCache = new WeakMap();
  const receiverMatchCaches = new Map([
    [WRITE_CAPABILITY_TYPE_RE, new WeakMap()],
    [PROSEMIRROR_TX_TYPE_RE, new WeakMap()],
    [YJS_DOC_TYPE_RE, new WeakMap()],
  ]);

  function resolveSym(node) {
    if (!node) return null;
    if (symCache.has(node)) return symCache.get(node);
    const sym = resolveSymbol(checker, node);
    symCache.set(node, sym);
    return sym;
  }

  function getFnDecl(sym) {
    if (!sym) return null;
    if (fnDeclCache.has(sym)) return fnDeclCache.get(sym);
    const fn = getFunctionDeclFromSymbol(sym);
    fnDeclCache.set(sym, fn);
    return fn;
  }

  function collectBindingSymbolsCached(nameNode, out) {
    if (ts.isIdentifier(nameNode)) {
      const sym = resolveSym(nameNode);
      if (sym) out.push(sym);
    } else if (ts.isObjectBindingPattern(nameNode) || ts.isArrayBindingPattern(nameNode)) {
      for (const el of nameNode.elements) {
        if (ts.isBindingElement(el)) collectBindingSymbolsCached(el.name, out);
      }
    }
  }

  function getBindingSymbols(nameNode) {
    if (!nameNode) return [];
    let cached = bindingSymsCache.get(nameNode);
    if (cached) return cached;
    cached = [];
    collectBindingSymbolsCached(nameNode, cached);
    bindingSymsCache.set(nameNode, cached);
    return cached;
  }

  function hasEarlyExit(node) {
    if (!node) return false;
    if (earlyExitCache.has(node)) return earlyExitCache.get(node);
    const result = branchContainsEarlyExit(node);
    earlyExitCache.set(node, result);
    return result;
  }

  function getNodeType(node) {
    if (!node) return null;
    if (nodeTypeCache.has(node)) return nodeTypeCache.get(node);
    let t = null;
    try {
      t = checker.getTypeAtLocation(node) ?? null;
    } catch {
      t = null;
    }
    nodeTypeCache.set(node, t);
    return t;
  }

  // Taint & capability state maps (computed to fixed point)
  const taintedSymbols = new Map(); // ts.Symbol -> origin reason
  const taintedReturns = new Map(); // fnNode -> origin reason
  const assignedFns = new Map(); // ts.Symbol -> Set<fnNode>
  const stateSetterToGetter = new Map(); // setterSym -> stateSym

  // Write capability propagation (closes alias, destructure, wrapper, `.bind`, bracket-call bypasses!)
  const writeCapSymbols = new Map(); // ts.Symbol -> capability label
  const writeCapReturns = new Map(); // fnNode -> capability label
  const fnInvokesWriteCap = new Map(); // fnNode -> capability label (transitive!)

  function markSymbol(sym, reason) {
    if (!sym || taintedSymbols.has(sym)) return false;
    taintedSymbols.set(sym, reason);
    return true;
  }

  function markWriteCap(sym, label) {
    if (!sym || writeCapSymbols.has(sym)) return false;
    writeCapSymbols.set(sym, label);
    return true;
  }

  function recordAssignedFn(sym, fnNode) {
    if (!sym || !fnNode) return false;
    if (!assignedFns.has(sym)) assignedFns.set(sym, new Set());
    if (assignedFns.get(sym).has(fnNode)) return false;
    assignedFns.get(sym).add(fnNode);
    return true;
  }

  function resolveCalleeFunctions(expr, seen = new Set()) {
    if (!expr || !canResolveToCallee(expr) || seen.has(expr)) return [];
    seen.add(expr);
    if (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr) || ts.isNonNullExpression(expr) || ts.isSatisfiesExpression(expr)) {
      return resolveCalleeFunctions(expr.expression, seen);
    }
    if (ts.isArrowFunction(expr) || ts.isFunctionExpression(expr)) {
      return [expr];
    }
    if (ts.isConditionalExpression(expr)) {
      const a = resolveCalleeFunctions(expr.whenTrue, seen);
      const b = resolveCalleeFunctions(expr.whenFalse, seen);
      if (a.length === 0) return b;
      if (b.length === 0) return a;
      return [...new Set([...a, ...b])];
    }
    if (ts.isCallExpression(expr)) {
      if (ts.isPropertyAccessExpression(expr.expression) && expr.expression.name.text === "bind") {
        return resolveCalleeFunctions(expr.expression.expression, seen);
      }
      return [];
    }
    const sym = resolveSym(expr);
    if (!sym) return [];
    const direct = getFnDecl(sym);
    const assigned = assignedFns.get(sym);
    if (!direct && !assigned) return [];
    const out = [];
    if (direct) out.push(direct);
    if (assigned) {
      for (const fn of assigned) {
        if (!out.includes(fn)) out.push(fn);
      }
    }
    return out;
  }

  function classifyDownstreamType(t, visiting = new Set()) {
    if (!t || (t.flags & SIMPLE_TYPE_FLAGS)) return null;
    if (typeDownstreamCache.has(t)) return typeDownstreamCache.get(t);
    if (visiting.has(t)) return null;
    visiting.add(t);

    let result = null;
    try {
      const symName = t.getSymbol?.()?.getName?.();
      const aliasName = t.aliasSymbol?.getName?.();
      if (symName && DOWNSTREAM_TYPE_RE.test(symName)) {
        result = `downstream type '${symName}'`;
      } else if (aliasName && DOWNSTREAM_TYPE_RE.test(aliasName)) {
        result = `downstream type '${aliasName}'`;
      } else if (t.isUnionOrIntersection?.()) {
        for (const member of t.types) {
          const inner = classifyDownstreamType(member, visiting);
          if (inner) {
            result = inner;
            break;
          }
        }
      } else {
        const matchFormattedType = () => {
          const str = checker.typeToString(t);
          return (DOWNSTREAM_TYPE_RE.test(str) || DOWNSTREAM_LEVEL_RE.test(str))
            ? `downstream type '${str}'`
            : null;
        };
        const levelProp = t.getProperty?.("__ifcLevel");
        if (levelProp) {
          result = matchFormattedType();
        }
        if (!result && t.aliasTypeArguments?.length) {
          for (const arg of t.aliasTypeArguments) {
            const inner = classifyDownstreamType(arg, visiting);
            if (inner) {
              result = inner;
              break;
            }
          }
        }
        if (!result && (t.flags & ts.TypeFlags.Object) && (t.objectFlags & ts.ObjectFlags.Reference)) {
          const typeArgs = checker.getTypeArguments(t);
          for (const arg of typeArgs) {
            const inner = classifyDownstreamType(arg, visiting);
            if (inner) {
              result = inner;
              break;
            }
          }
        }
        // Anonymous object types (`{ foo: ReadOnlyProjection }`) have no named symbol;
        // check their formatted string so nested downstream properties still taint the wrapper.
        if (!result && !aliasName && (!symName || symName === "__type" || symName === "__object")) {
          result = matchFormattedType();
        }
      }
    } catch {
      result = null;
    }

    visiting.delete(t);
    typeDownstreamCache.set(t, result);
    return result;
  }

  function isDownstreamType(node) {
    if (!node || isNonDownstreamExprNode(node)) return null;
    if (nodeDownstreamCache.has(node)) return nodeDownstreamCache.get(node);
    const t = getNodeType(node);
    const result = classifyDownstreamType(t);
    nodeDownstreamCache.set(node, result);
    return result;
  }

  function isSymbolDefinitelyNonDownstream(sym) {
    if (!sym) return false;
    if (symSafeNonDownstreamCache.has(sym)) return symSafeNonDownstreamCache.get(sym);
    let safe = false;
    try {
      const decls = sym.declarations;
      if (decls?.length === 1 && ts.isFunctionDeclaration(decls[0])) {
        safe = true;
      } else {
        const decl = sym.valueDeclaration ?? decls?.[0];
        if (decl) {
          const t = checker.getTypeOfSymbolAtLocation(sym, decl);
          if (isStrictlyPrimitiveType(t)) {
            safe = true;
          } else if (
            t
            && !(t.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown))
            && !t.isUnionOrIntersection?.()
            && t.getCallSignatures?.().length > 0
            && (t.getProperties?.().length ?? 0) === 0
            && !classifyDownstreamType(t)
          ) {
            safe = true;
          }
        }
      }
    } catch {
      safe = false;
    }
    symSafeNonDownstreamCache.set(sym, safe);
    return safe;
  }

  function typeMatchesRegex(t, re) {
    if (!t || (t.flags & SIMPLE_TYPE_FLAGS)) return false;
    let cache = receiverMatchCaches.get(re);
    if (!cache) {
      cache = new WeakMap();
      receiverMatchCaches.set(re, cache);
    }
    if (cache.has(t)) return cache.get(t);
    let matched = false;
    try {
      const symName = t.getSymbol?.()?.getName?.() ?? t.aliasSymbol?.getName?.() ?? "";
      if (symName && re.test(symName)) {
        matched = true;
      } else if (t.isUnionOrIntersection?.()) {
        matched = t.types.some((member) => {
          if (member.flags & SIMPLE_TYPE_FLAGS) return false;
          const mn = member.getSymbol?.()?.getName?.() ?? member.aliasSymbol?.getName?.() ?? "";
          return (mn && re.test(mn)) || re.test(checker.typeToString(member));
        });
      } else {
        matched = re.test(checker.typeToString(t));
      }
    } catch {
      matched = false;
    }
    cache.set(t, matched);
    return matched;
  }

  function receiverTypeMatches(node, re) {
    let cur = node;
    while (cur) {
      if (typeMatchesRegex(getNodeType(cur), re)) return true;
      if (
        ts.isParenthesizedExpression(cur)
        || ts.isAsExpression(cur)
        || ts.isSatisfiesExpression(cur)
        || ts.isNonNullExpression(cur)
        || ts.isTypeAssertionExpression(cur)
      ) {
        cur = cur.expression;
        continue;
      }
      break;
    }
    return false;
  }

  function lookupWriteCapSymbol(node) {
    if (writeCapSymbols.size === 0) return null;
    const sym = resolveSym(node);
    return sym && writeCapSymbols.has(sym) ? writeCapSymbols.get(sym) : null;
  }

  function isCallableWriteCap(node, seen = new Set()) {
    if (!node || isNonDownstreamExprNode(node) || seen.has(node)) return null;
    seen.add(node);
    if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node) || ts.isSatisfiesExpression(node)) {
      return isCallableWriteCap(node.expression, seen);
    }
    if (ts.isIdentifier(node)) {
      if (WRITE_CAPABILITY_FUNCTIONS.has(node.text)) return `${node.text}()`;
      return lookupWriteCapSymbol(node);
    }
    if (ts.isPropertyAccessExpression(node)) {
      const m = node.name.text;
      if (m === "bind" || m === "call" || m === "apply") {
        return isCallableWriteCap(node.expression, seen);
      }
      if (DOMAIN_WRITE_METHODS.has(m)) return `.${m}()`;
      if (m === "dispatch" && receiverTypeMatches(node.expression, WRITE_CAPABILITY_TYPE_RE)) {
        return "EditorView.dispatch()";
      }
      if (PROSEMIRROR_TX_METHODS.has(m) && receiverTypeMatches(node.expression, PROSEMIRROR_TX_TYPE_RE)) {
        return `Transaction.${m}()`;
      }
      if ((m === "insert" || m === "delete") && receiverTypeMatches(node.expression, YJS_DOC_TYPE_RE)) {
        return `Yjs.${m}()`;
      }
      return lookupWriteCapSymbol(node);
    }
    if (ts.isElementAccessExpression(node)) {
      const arg = node.argumentExpression;
      if (ts.isStringLiteral(arg)) {
        if (DOMAIN_WRITE_METHODS.has(arg.text)) return `["${arg.text}"]()`;
        if (arg.text === "dispatch" && receiverTypeMatches(node.expression, WRITE_CAPABILITY_TYPE_RE)) {
          return 'EditorView["dispatch"]()';
        }
        if (PROSEMIRROR_TX_METHODS.has(arg.text) && receiverTypeMatches(node.expression, PROSEMIRROR_TX_TYPE_RE)) {
          return `Transaction["${arg.text}"]()`;
        }
      }
      // Dynamic key access on a container known to hold a write capability (e.g. `fns[0]`, `writePort[k]`)
      const recvCap = exprWriteCapability(node.expression, seen);
      if (recvCap) return `${recvCap}[...]`;
      return null;
    }
    if (ts.isConditionalExpression(node)) {
      return isCallableWriteCap(node.whenTrue, seen) ?? isCallableWriteCap(node.whenFalse, seen);
    }
    if (ts.isCallExpression(node)) {
      if (ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "bind") {
        return isCallableWriteCap(node.expression.expression, seen);
      }
      if (writeCapReturns.size === 0) return null;
      for (const fn of resolveCalleeFunctions(node.expression)) {
        if (writeCapReturns.has(fn)) return writeCapReturns.get(fn);
      }
    }
    return null;
  }

  function exprWriteCapability(node, seen = new Set()) {
    if (!node || isNonDownstreamExprNode(node) || seen.has(node)) return null;
    const direct = isCallableWriteCap(node, seen);
    if (direct) return direct;
    seen.add(node);
    if (ts.isObjectLiteralExpression(node)) {
      for (const prop of node.properties) {
        if (ts.isPropertyAssignment(prop)) {
          const cap = exprWriteCapability(prop.initializer, seen);
          if (cap) return cap;
        } else if (ts.isShorthandPropertyAssignment(prop)) {
          const cap = exprWriteCapability(prop.name, seen);
          if (cap) return cap;
        } else if (ts.isSpreadAssignment(prop)) {
          const cap = exprWriteCapability(prop.expression, seen);
          if (cap) return cap;
        }
      }
      return null;
    }
    if (ts.isArrayLiteralExpression(node)) {
      for (const el of node.elements) {
        const cap = ts.isSpreadElement(el) ? exprWriteCapability(el.expression, seen) : exprWriteCapability(el, seen);
        if (cap) return cap;
      }
      return null;
    }
    return null;
  }

  // Per-function parametric summaries (1-CFA context sensitivity: calling `helper(tainted)` in a
  // read-only preview MUST NOT taint `helper(cleanUserInput)` in an unrelated editor file!)
  const fnParamFlowsToReturn = new Map(); // fnNode -> Set<paramIndex>
  const fnParamFlowsToSink = new Map(); // fnNode -> Map<paramIndex, sinkCapLabel>
  const summarizedFiles = new Set();

  const STATIC_WRITE_CAP_TEXT_RE = /\b(?:commitBlock|editMessage|updateMessageBody|patchMessage|applyExternalDraft|applyExternalDraftRef|submitBodyWrite|writeBody|setBody|replaceBody|writeShardFragment|applyUpdate|dispatch|insertText|replaceWith|replace|replaceRange|replaceRangeWith|deleteRange|delete|insert)\b/u;

  const staticWriteCapTextCache = new WeakMap();
  function fileHasStaticWriteCapText(sf) {
    if (!sf) return false;
    if (staticWriteCapTextCache.has(sf)) return staticWriteCapTextCache.get(sf);
    const has = STATIC_WRITE_CAP_TEXT_RE.test(sf.text);
    staticWriteCapTextCache.set(sf, has);
    return has;
  }

  function summarizeSourceFile(sf) {
    if (!sf || summarizedFiles.has(sf)) return;
    summarizedFiles.add(sf);
    if (depsCollector) depsCollector.add(sf.fileName);
    const hasStaticWriteCapText = fileHasStaticWriteCapText(sf);
    function scanFn(node) {
      if (
        ts.isFunctionDeclaration(node)
        || ts.isFunctionExpression(node)
        || ts.isArrowFunction(node)
        || ts.isMethodDeclaration(node)
      ) {
        if (node.body) {
          const localParamDeps = new Map(); // ts.Symbol -> Set<paramIndex>
          const localParamNames = new Set();
          const collectBindingNames = (nameNode, idx, depsSet) => {
            if (ts.isIdentifier(nameNode)) {
              const sym = resolveSym(nameNode);
              if (sym) {
                localParamDeps.set(sym, depsSet ?? new Set([idx]));
                localParamNames.add(nameNode.text);
              }
            } else if (ts.isObjectBindingPattern(nameNode) || ts.isArrayBindingPattern(nameNode)) {
              for (const el of nameNode.elements) {
                if (ts.isBindingElement(el)) collectBindingNames(el.name, idx, depsSet);
              }
            }
          };
          if (node.parameters.length > 0) {
            node.parameters.forEach((p, idx) => collectBindingNames(p.name, idx, null));
          }

          const hasParams = localParamDeps.size > 0;
          if (hasParams || hasStaticWriteCapText) {
            const exprParamDeps = (e) => {
              const deps = new Set();
              if (!e || !hasParams) return deps;
              const walkDeps = (n) => {
                if (ts.isIdentifier(n)) {
                  if (localParamNames.has(n.text)) {
                    const s = resolveSym(n);
                    if (s && localParamDeps.has(s)) {
                      for (const idx of localParamDeps.get(s)) deps.add(idx);
                    }
                  }
                  return;
                }
                if (ts.isFunctionLike(n)) return;
                ts.forEachChild(n, walkDeps);
              };
              walkDeps(e);
              return deps;
            };
            const retSet = new Set();
            const sinkMap = new Map();
            const walkBody = (n) => {
              if (hasParams && ts.isVariableDeclaration(n) && n.initializer) {
                const d = exprParamDeps(n.initializer);
                if (d.size > 0) {
                  collectBindingNames(n.name, -1, d);
                }
              }
              if (ts.isReturnStatement(n) && n.expression) {
                if (hasParams) {
                  for (const idx of exprParamDeps(n.expression)) retSet.add(idx);
                }
                if (hasStaticWriteCapText && !writeCapReturns.has(node)) {
                  const retCap = exprWriteCapability(n.expression);
                  if (retCap) writeCapReturns.set(node, retCap);
                }
              }
              if (hasStaticWriteCapText && ts.isCallExpression(n) && mightBeStaticWriteCap(n.expression)) {
                const cap = isCallableWriteCap(n.expression);
                if (cap) {
                  if (!fnInvokesWriteCap.has(node)) fnInvokesWriteCap.set(node, cap);
                  if (hasParams && n.arguments.length > 0) {
                    for (const a of n.arguments) {
                      for (const idx of exprParamDeps(a)) sinkMap.set(idx, cap);
                    }
                  }
                }
              }
              if (n !== node && ts.isFunctionLike(n)) return;
              ts.forEachChild(n, walkBody);
            };
            if (ts.isArrowFunction(node) && !ts.isBlock(node.body)) {
              if (hasParams) {
                for (const idx of exprParamDeps(node.body)) retSet.add(idx);
              }
              if (hasStaticWriteCapText && !writeCapReturns.has(node)) {
                const retCap = exprWriteCapability(node.body);
                if (retCap) writeCapReturns.set(node, retCap);
              }
              if (hasStaticWriteCapText && ts.isCallExpression(node.body) && mightBeStaticWriteCap(node.body.expression)) {
                const cap = isCallableWriteCap(node.body.expression);
                if (cap) {
                  if (!fnInvokesWriteCap.has(node)) fnInvokesWriteCap.set(node, cap);
                  if (hasParams && node.body.arguments.length > 0) {
                    for (const a of node.body.arguments) {
                      for (const idx of exprParamDeps(a)) sinkMap.set(idx, cap);
                    }
                  }
                }
              }
            } else {
              walkBody(node.body);
            }
            if (retSet.size > 0) fnParamFlowsToReturn.set(node, retSet);
            if (sinkMap.size > 0) fnParamFlowsToSink.set(node, sinkMap);
          }
        }
      }
      ts.forEachChild(node, scanFn);
    }
    scanFn(sf);
  }

  let frozenExprTaintCache = null;

  function exprTaint(node) {
    if (!node || isNonDownstreamExprNode(node)) return null;
    if (frozenExprTaintCache?.has(node)) return frozenExprTaintCache.get(node);
    const result = computeExprTaint(node);
    if (frozenExprTaintCache) frozenExprTaintCache.set(node, result);
    return result;
  }

  function computeExprTaint(node) {
    if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node) || ts.isSatisfiesExpression(node)) {
      return exprTaint(node.expression);
    }
    if (ts.isIdentifier(node)) {
      const sym = resolveSym(node);
      if (sym && taintedSymbols.has(sym)) return taintedSymbols.get(sym);
      if (sym && isSymbolDefinitelyNonDownstream(sym)) return null;
      const dt = isDownstreamType(node);
      if (dt) return `${node.text} (${dt})`;
      return null;
    }
    if (ts.isPropertyAccessExpression(node)) {
      return exprTaint(node.expression) ?? isDownstreamType(node);
    }
    if (ts.isElementAccessExpression(node)) {
      return exprTaint(node.expression) ?? exprTaint(node.argumentExpression) ?? isDownstreamType(node);
    }
    if (ts.isBinaryExpression(node)) {
      return exprTaint(node.left) ?? exprTaint(node.right);
    }
    if (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) {
      return exprTaint(node.operand);
    }
    if (ts.isConditionalExpression(node)) {
      return exprTaint(node.condition) ?? exprTaint(node.whenTrue) ?? exprTaint(node.whenFalse);
    }
    if (ts.isTemplateExpression(node)) {
      for (const span of node.templateSpans) {
        const t = exprTaint(span.expression);
        if (t) return t;
      }
      return null;
    }
    if (ts.isObjectLiteralExpression(node)) {
      for (const prop of node.properties) {
        if (ts.isPropertyAssignment(prop)) {
          const t = exprTaint(prop.initializer);
          if (t) return t;
        } else if (ts.isShorthandPropertyAssignment(prop)) {
          const t = exprTaint(prop.name);
          if (t) return t;
        } else if (ts.isSpreadAssignment(prop)) {
          const t = exprTaint(prop.expression);
          if (t) return t;
        }
      }
      return null;
    }
    if (ts.isArrayLiteralExpression(node)) {
      for (const el of node.elements) {
        const t = ts.isSpreadElement(el) ? exprTaint(el.expression) : exprTaint(el);
        if (t) return t;
      }
      return null;
    }
    if (ts.isAwaitExpression(node)) {
      return exprTaint(node.expression);
    }
    if (ts.isCallExpression(node)) {
      const dt = isDownstreamType(node);
      if (dt) return dt;
      if (ts.isPropertyAccessExpression(node.expression)) {
        const recvTaint = exprTaint(node.expression.expression);
        if (recvTaint) return recvTaint;
      }
      let taintedArgIndices = null;
      if (node.arguments.length > 0) {
        for (let idx = 0; idx < node.arguments.length; idx += 1) {
          const at = exprTaint(node.arguments[idx]);
          if (at) {
            if (!taintedArgIndices) taintedArgIndices = [];
            taintedArgIndices.push([idx, at]);
          }
        }
      }
      for (const calleeFn of resolveCalleeFunctions(node.expression)) {
        if (taintedArgIndices) {
          const calleeSf = calleeFn.getSourceFile?.();
          if (calleeSf && !calleeSf.isDeclarationFile && targetSet.has(path.resolve(calleeSf.fileName))) {
            summarizeSourceFile(calleeSf);
          }
          // Context-sensitive return taint: only propagate if an arg at THIS call site flows to return
          const retParams = fnParamFlowsToReturn.get(calleeFn);
          if (retParams) {
            for (const [idx, at] of taintedArgIndices) {
              if (retParams.has(idx)) return at;
            }
          }
        }
        if (taintedReturns.has(calleeFn)) {
          return taintedReturns.get(calleeFn);
        }
      }
      if (ts.isPropertyAccessExpression(node.expression) && ts.isIdentifier(node.expression.expression)) {
        const callPath = `${node.expression.expression.text}.${node.expression.name.text}`;
        if (/^(?:JSON\.stringify|JSON\.parse|Promise\.resolve|Object\.values|Object\.entries|Array\.from)$/u.test(callPath)) {
          for (const a of node.arguments) {
            const t = exprTaint(a);
            if (t) return t;
          }
        }
      }
      if (ts.isIdentifier(node.expression) && /^(?:String|Number|Boolean)$/u.test(node.expression.text)) {
        for (const a of node.arguments) {
          const t = exprTaint(a);
          if (t) return t;
        }
      }
      return null;
    }
    return isDownstreamType(node);
  }

  // Demand-driven sound worklist for large multi-hundred-file programs:
  // A file can only hold downstream taint if it either references a downstream
  // type/level seed directly, imports a module whose exports expose a downstream
  // type, or imports a module that dynamically produces exported taint/returns
  // or invokes callbacks with tainted values. On-demand activation guarantees
  // cross-file `launder(): string` and callback attacks still activate all
  // downstream consumers while skipping hundreds of provably clean UI files.
  const targetSfByFileName = new Map(allSourceFiles.map((sf) => [sf.fileName, sf]));
  const seededFiles = new Set();
  const activeSourceFiles = [];
  const activeFileSet = new Set();
  const importerEntriesByFile = new Map(); // targetFile -> Map<importerFile, Set<string> | null>
  const propagatedExportsByFile = new Map(); // fileName -> Set<string> | null (null = all exports)
  const exportedSymbolNamesCache = new WeakMap();

  function recordImportRoot(fileName, exportNames) {
    if (importRootsCollector) importRootsCollector.add(fileName);
    if (!importRootExportsCollector) return;
    if (exportNames === null) {
      importRootExportsCollector.set(fileName, null);
      return;
    }
    const existing = importRootExportsCollector.get(fileName);
    if (existing === null) return;
    if (!existing) {
      importRootExportsCollector.set(fileName, new Set(exportNames));
    } else {
      for (const name of exportNames) existing.add(name);
    }
  }

  function extractImportedNamesForSpecifier(impNode) {
    const parent = impNode?.parent;
    if (!parent) return null;
    if (ts.isImportDeclaration(parent)) {
      const clause = parent.importClause;
      if (!clause) return null; // side-effect import -> fail closed
      const names = new Set();
      if (clause.name) names.add("default");
      if (clause.namedBindings) {
        if (ts.isNamespaceImport(clause.namedBindings)) return null;
        if (ts.isNamedImports(clause.namedBindings)) {
          for (const el of clause.namedBindings.elements) {
            names.add((el.propertyName ?? el.name).text);
          }
        }
      }
      return names.size > 0 ? names : null;
    }
    if (ts.isExportDeclaration(parent)) {
      const ec = parent.exportClause;
      if (!ec || ts.isNamespaceExport(ec)) return null;
      if (ts.isNamedExports(ec)) {
        const names = new Set();
        for (const el of ec.elements) {
          names.add((el.propertyName ?? el.name).text);
        }
        return names.size > 0 ? names : null;
      }
      return null;
    }
    return null;
  }

  function recordImporterEdge(targetFile, importerFile, importedNames) {
    let entries = importerEntriesByFile.get(targetFile);
    if (!entries) {
      entries = new Map();
      importerEntriesByFile.set(targetFile, entries);
    }
    if (!entries.has(importerFile)) {
      entries.set(importerFile, importedNames === null ? null : new Set(importedNames));
      return;
    }
    const existing = entries.get(importerFile);
    if (existing === null) return;
    if (importedNames === null) {
      entries.set(importerFile, null);
      return;
    }
    for (const name of importedNames) existing.add(name);
  }

  function getExportedSymbolNames(sf) {
    if (exportedSymbolNamesCache.has(sf)) return exportedSymbolNamesCache.get(sf);
    const map = new Map(); // ts.Symbol -> Set<exportName>
    const add = (sym, name) => {
      if (!sym) return;
      let set = map.get(sym);
      if (!set) {
        set = new Set();
        map.set(sym, set);
      }
      set.add(name);
    };
    const modSym = resolveSym(sf);
    if (modSym) {
      for (const exp of checker.getExportsOfModule(modSym)) {
        const name = exp.getName();
        add(exp, name);
        if (exp.flags & ts.SymbolFlags.Alias) {
          try {
            add(checker.getAliasedSymbol(exp), name);
          } catch {
            // ignore unresolved alias
          }
        }
      }
    }
    exportedSymbolNamesCache.set(sf, map);
    return map;
  }

  function getExportedFunctionNames(fn, sf) {
    const exportedSymNames = getExportedSymbolNames(sf);
    const names = new Set();
    const collectFromSym = (sym) => {
      const found = sym && exportedSymNames.get(sym);
      if (found) {
        for (const n of found) names.add(n);
      }
    };
    if (fn.name && ts.isIdentifier(fn.name)) {
      collectFromSym(resolveSym(fn.name));
    }
    if (fn.parent && ts.isVariableDeclaration(fn.parent) && ts.isIdentifier(fn.parent.name)) {
      collectFromSym(resolveSym(fn.parent.name));
    }
    if (names.size > 0) return names;
    let cur = fn;
    while (cur && cur !== sf) {
      if ((ts.isFunctionDeclaration(cur) || ts.isClassDeclaration(cur)) && cur.name && ts.isIdentifier(cur.name)) {
        collectFromSym(resolveSym(cur.name));
        if (names.size > 0) return names;
      } else if (ts.isVariableDeclaration(cur)) {
        for (const sym of getBindingSymbols(cur.name)) collectFromSym(sym);
        if (names.size > 0) return names;
      }
      const mods = ts.canHaveModifiers?.(cur) ? ts.getModifiers(cur) : cur.modifiers;
      if (mods?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)) {
        return new Set(["default"]);
      }
      if (mods?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
        // Exported nested/complex declaration without a direct symbol match -> fail closed.
        return null;
      }
      if (ts.isExportAssignment(cur)) return null;
      cur = cur.parent;
    }
    return new Set();
  }

  function seedSourceFile(sf) {
    if (!sf || seededFiles.has(sf)) return;
    seededFiles.add(sf);
    function seed(node) {
      if (ts.isFunctionDeclaration(node) && node.name && WRITE_CAPABILITY_FUNCTIONS.has(node.name.text)) {
        const sym = resolveSym(node.name);
        if (sym) markWriteCap(sym, `${node.name.text}()`);
      }
      if (ts.isParameter(node) || ts.isVariableDeclaration(node)) {
        const skipNameTypeCheck =
          isPrimitiveTypeNode(node.type)
          || (ts.isVariableDeclaration(node)
            && !node.type
            && ts.isIdentifier(node.name)
            && Boolean(node.initializer)
            && (
              isAlwaysPrimitiveTypeExpr(node.initializer)
              || ts.isArrowFunction(node.initializer)
              || ts.isFunctionExpression(node.initializer)
            ));
        let dt = skipNameTypeCheck ? null : isDownstreamType(node.name);
        if (!dt && node.initializer && (!ts.isIdentifier(node.name) || node.type)) {
          dt = isDownstreamType(node.initializer);
        }
        if (dt) {
          for (const sym of getBindingSymbols(node.name)) markSymbol(sym, `${node.name.getText(sf)} (${dt})`);
        }
      }
      ts.forEachChild(node, seed);
    }
    seed(sf);
  }

  function activateSourceFile(sf) {
    if (!sf || activeFileSet.has(sf)) return false;
    activeFileSet.add(sf);
    activeSourceFiles.push(sf);
    summarizeSourceFile(sf);
    seedSourceFile(sf);
    return true;
  }

  function importerMatchesExportNames(importedNames, exportNames) {
    if (exportNames === null || importedNames === null) return true;
    for (const name of exportNames) {
      if (importedNames.has(name)) return true;
    }
    return false;
  }

  function enqueueImportersOf(fileName, exportNames = null) {
    const existing = propagatedExportsByFile.get(fileName);
    if (existing === null) return false;
    let deltaNames = null;
    if (exportNames === null) {
      propagatedExportsByFile.set(fileName, null);
      recordImportRoot(fileName, null);
    } else {
      deltaNames = new Set();
      const targetSetNames = existing ?? new Set();
      for (const name of exportNames) {
        if (!targetSetNames.has(name)) {
          targetSetNames.add(name);
          deltaNames.add(name);
        }
      }
      if (deltaNames.size === 0) return false;
      propagatedExportsByFile.set(fileName, targetSetNames);
      recordImportRoot(fileName, deltaNames);
    }
    let added = false;
    for (const [impFile, importedNames] of importerEntriesByFile.get(fileName) ?? []) {
      if (!importerMatchesExportNames(importedNames, deltaNames)) continue;
      const impSf = targetSfByFileName.get(impFile);
      if (impSf && activateSourceFile(impSf)) {
        added = true;
      }
    }
    return added;
  }

  const useDemandDrivenWorklist =
    allSourceFiles.length > 20
    && typeof program.getResolvedModuleFromModuleSpecifier === "function";

  if (!useDemandDrivenWorklist) {
    for (const sf of allSourceFiles) {
      activateSourceFile(sf);
      recordImportRoot(sf.fileName, null);
    }
  } else {
    const seedFileNames = new Set();
    const unresolvedSeedFiles = new Set();
    let hasGlobalAugmentation = false;
    for (const sf of program.getSourceFiles()) {
      if (sf.fileName.includes("/node_modules/")) continue;
      if ((sf.moduleAugmentations?.length ?? 0) > 0 || sf.text.includes("declare global")) {
        if (DOWNSTREAM_TYPE_RE.test(sf.text) || sf.text.includes("__ifcLevel")) {
          hasGlobalAugmentation = true;
          break;
        }
      }
      if (!sf.isDeclarationFile && (DOWNSTREAM_TYPE_RE.test(sf.text) || sf.text.includes("__ifcLevel"))) {
        seedFileNames.add(sf.fileName);
      }
      if (!sf.isDeclarationFile) {
        for (const imp of sf.imports ?? []) {
          const target = program.getResolvedModuleFromModuleSpecifier(imp, sf)?.resolvedModule?.resolvedFileName;
          if (!target) {
            if (
              typeof imp.text === "string"
              && (imp.text.startsWith(".") || imp.text.startsWith("@/"))
              && !NON_TS_ASSET_SPEC_RE.test(imp.text)
            ) {
              seedFileNames.add(sf.fileName);
              unresolvedSeedFiles.add(sf.fileName);
            }
            continue;
          }
          recordImporterEdge(target, sf.fileName, extractImportedNamesForSpecifier(imp));
        }
      }
    }

    if (hasGlobalAugmentation) {
      for (const sf of allSourceFiles) {
        activateSourceFile(sf);
        recordImportRoot(sf.fileName, null);
      }
    } else {
      const getDownstreamExportedNames = (sf) => {
        const modSym = resolveSym(sf);
        if (!modSym) return null; // fail closed -> all exports
        const exposed = new Set();
        for (const exp of checker.getExportsOfModule(modSym)) {
          const expName = exp.getName();
          let isDownstream = DOWNSTREAM_TYPE_RE.test(expName);
          if (!isDownstream) {
            for (const decl of exp.declarations ?? []) {
              const dsf = decl.getSourceFile();
              if (dsf === sf) {
                const text = decl.getText(sf);
                if (DOWNSTREAM_TYPE_RE.test(text) || text.includes("__ifcLevel")) {
                  isDownstream = true;
                  break;
                }
              }
            }
          }
          if (!isDownstream) {
            try {
              if (classifyDownstreamType(checker.getTypeOfSymbolAtLocation(exp, sf))) {
                isDownstream = true;
              }
            } catch {
              // ignore
            }
          }
          if (!isDownstream) {
            try {
              if (classifyDownstreamType(checker.getDeclaredTypeOfSymbol(exp))) {
                isDownstream = true;
              }
            } catch {
              // ignore
            }
          }
          if (isDownstream) exposed.add(expName);
        }
        return exposed;
      };

      const visited = new Set(seedFileNames);
      const queue = [...seedFileNames];
      while (queue.length > 0) {
        const cur = queue.pop();
        if (depsCollector) depsCollector.add(cur);
        const targetSf = targetSfByFileName.get(cur);
        if (targetSf) activateSourceFile(targetSf);
        const curSf = program.getSourceFile(cur);
        if (!curSf) continue;
        const exposed = unresolvedSeedFiles.has(cur) ? null : getDownstreamExportedNames(curSf);
        if (exposed !== null && exposed.size === 0) continue;
        if (exposed === null) {
          propagatedExportsByFile.set(cur, null);
          recordImportRoot(cur, null);
        } else {
          const existing = propagatedExportsByFile.get(cur);
          if (existing !== null) {
            const merged = existing ?? new Set();
            for (const name of exposed) merged.add(name);
            propagatedExportsByFile.set(cur, merged);
          }
          recordImportRoot(cur, exposed);
        }
        for (const [impFile, importedNames] of importerEntriesByFile.get(cur) ?? []) {
          if (!importerMatchesExportNames(importedNames, exposed)) continue;
          const impTargetSf = targetSfByFileName.get(impFile);
          if (impTargetSf) activateSourceFile(impTargetSf);
          if (!visited.has(impFile)) {
            visited.add(impFile);
            queue.push(impFile);
          }
        }
      }
    }
  }

  // Fixed-point propagation of:
  //   (a) downstream taint (explicit + implicit `pc` including early return!),
  //   (b) write capabilities (through aliases, destructuring, wrappers, `.bind`, returns),
  //   (c) candidate functions (`const cb = cond ? fnA : fnB`, `holder.fn = cb`),
  //   (d) transitive `fnInvokesWriteCap` (so selecting a callback that indirectly writes is caught!).
  // Fail-closed: run up to MAX_FIXED_POINT_ITERATIONS (handles 30+/100+ hop chains cleanly),
  // and if still not converged, emit a hard `FIXED_POINT_NOT_CONVERGED` error instead of passing!
  const MAX_FIXED_POINT_ITERATIONS = 512;
  let dirtyFiles = new Set(activeSourceFiles);
  let changed = true;
  let iter = 0;
  while (changed && iter < MAX_FIXED_POINT_ITERATIONS) {
    changed = false;
    iter += 1;
    const nextDirtyFiles = new Set();
    const markFileAndImportersDirty = (fileSf) => {
      if (!fileSf) return;
      if (!useDemandDrivenWorklist) {
        for (const activeSf of activeSourceFiles) nextDirtyFiles.add(activeSf);
        return;
      }
      if (activeFileSet.has(fileSf)) nextDirtyFiles.add(fileSf);
      for (const impFile of importerEntriesByFile.get(fileSf.fileName)?.keys() ?? []) {
        const impSf = targetSfByFileName.get(impFile);
        if (impSf && activeFileSet.has(impSf)) nextDirtyFiles.add(impSf);
      }
    };
    const markSymOwnerDirty = (sym) => {
      if (!useDemandDrivenWorklist || !sym) return;
      for (const decl of sym.declarations ?? []) {
        const ownerSf = decl.getSourceFile?.();
        if (ownerSf && activeFileSet.has(ownerSf)) markFileAndImportersDirty(ownerSf);
      }
    };
    for (let fileIdx = 0; fileIdx < activeSourceFiles.length; fileIdx += 1) {
      const sf = activeSourceFiles[fileIdx];
      if (iter > 1 && !dirtyFiles.has(sf)) continue;
      let fileChanged = false;
      const sfAllPropagated = propagatedExportsByFile.has(sf.fileName) && propagatedExportsByFile.get(sf.fileName) === null;
      const sfExportedSymNames = useDemandDrivenWorklist && !sfAllPropagated
        ? getExportedSymbolNames(sf)
        : null;
      const markSymbolInFile = (sym, reason) => {
        if (!markSymbol(sym, reason)) return false;
        fileChanged = true;
        markSymOwnerDirty(sym);
        const expNames = sfExportedSymNames?.get(sym);
        if (expNames && expNames.size > 0) {
          enqueueImportersOf(sf.fileName, expNames);
        }
        return true;
      };
      const markTaintedReturnInFile = (fn, reason) => {
        if (!fn || taintedReturns.has(fn)) return false;
        taintedReturns.set(fn, reason);
        fileChanged = true;
        const fnSf = fn.getSourceFile?.();
        if (fnSf && fnSf !== sf) markFileAndImportersDirty(fnSf);
        if (useDemandDrivenWorklist && !sfAllPropagated) {
          const expNames = getExportedFunctionNames(fn, sf);
          if (expNames === null) {
            enqueueImportersOf(sf.fileName, null);
          } else if (expNames.size > 0) {
            enqueueImportersOf(sf.fileName, expNames);
          }
        }
        return true;
      };

      function propagateStmtList(stmts, initialPcTaint, enclosingFn) {
        let seqPcTaint = initialPcTaint;
        for (const st of stmts) {
          propagate(st, seqPcTaint, enclosingFn);
          // Early-return / throw / break / continue under tainted condition elevates `pc`
          // for ALL subsequent statements in the block!
          if (ts.isIfStatement(st)) {
            if (!seqPcTaint && (hasEarlyExit(st.thenStatement) || hasEarlyExit(st.elseStatement))) {
              const condTaint = exprTaint(st.expression);
              if (condTaint) seqPcTaint = condTaint;
            }
          } else if (ts.isSwitchStatement(st)) {
            if (!seqPcTaint && hasEarlyExit(st.caseBlock)) {
              const condTaint = exprTaint(st.expression);
              if (condTaint) seqPcTaint = condTaint;
            }
          }
        }
      }

      function propagate(node, pcTaint, enclosingFn) {
        if (ts.isBlock(node)) {
          propagateStmtList(node.statements, pcTaint, enclosingFn);
          return;
        }
        if (ts.isSourceFile(node)) {
          propagateStmtList(node.statements, pcTaint, null);
          return;
        }
        if (ts.isCaseClause(node) || ts.isDefaultClause(node)) {
          propagateStmtList(node.statements, pcTaint, enclosingFn);
          return;
        }
        const nextEnclosingFn =
          ts.isFunctionDeclaration(node)
          || ts.isFunctionExpression(node)
          || ts.isArrowFunction(node)
          || ts.isMethodDeclaration(node)
            ? node
            : enclosingFn;

        if (ts.isVariableDeclaration(node) && node.initializer) {
          const syms = getBindingSymbols(node.name);
          const t = pcTaint ?? exprTaint(node.initializer);
          if (t) {
            for (const sym of syms) {
              if (markSymbolInFile(sym, t)) changed = true;
            }
          }
          // Propagate write capabilities through aliases, destructuring (`const { dispatch } = view`), wrappers
          if (ts.isObjectBindingPattern(node.name)) {
            for (const el of node.name.elements) {
              if (!ts.isBindingElement(el)) continue;
              const propKey = el.propertyName && ts.isIdentifier(el.propertyName)
                ? el.propertyName.text
                : (ts.isIdentifier(el.name) ? el.name.text : null);
              const isDestructuredCap =
                propKey !== null
                && (
                  DOMAIN_WRITE_METHODS.has(propKey)
                  || (propKey === "dispatch" && receiverTypeMatches(node.initializer, WRITE_CAPABILITY_TYPE_RE))
                  || (PROSEMIRROR_TX_METHODS.has(propKey) && receiverTypeMatches(node.initializer, PROSEMIRROR_TX_TYPE_RE))
                );
              if (isDestructuredCap) {
                for (const sym of getBindingSymbols(el.name)) {
                  if (markWriteCap(sym, `.${propKey}()`)) changed = true;
                }
              }
            }
          } else {
            const cap = exprWriteCapability(node.initializer);
            if (cap) {
              for (const sym of syms) {
                if (markWriteCap(sym, cap)) changed = true;
              }
            }
          }
          // Propagate candidate functions (including ternary `const cb = cond ? fnA : fnB`)
          if (ts.isIdentifier(node.name)) {
            const fns = resolveCalleeFunctions(node.initializer);
            if (fns.length > 0) {
              const varSym = resolveSym(node.name);
              for (const fn of fns) {
                if (recordAssignedFn(varSym, fn)) changed = true;
              }
            }
          }
          // Link `[state, setState] = useState(init)`
          if (
            ts.isArrayBindingPattern(node.name)
            && ts.isCallExpression(node.initializer)
            && ts.isIdentifier(node.initializer.expression)
            && node.initializer.expression.text === "useState"
          ) {
            const stateEl = node.name.elements[0];
            const setterEl = node.name.elements[1];
            const stateSym = stateEl && ts.isBindingElement(stateEl) && ts.isIdentifier(stateEl.name)
              ? resolveSym(stateEl.name)
              : null;
            const setterSym = setterEl && ts.isBindingElement(setterEl) && ts.isIdentifier(setterEl.name)
              ? resolveSym(setterEl.name)
              : null;
            if (stateSym && setterSym) stateSetterToGetter.set(setterSym, stateSym);
            if (stateSym && node.initializer.arguments[0]) {
              const tInit = exprTaint(node.initializer.arguments[0]);
              if (tInit && markSymbolInFile(stateSym, tInit)) changed = true;
            }
          }
        }

        if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
          const propOrVarSym = resolveSym(node.left);
          for (const fn of resolveCalleeFunctions(node.right)) {
            if (recordAssignedFn(propOrVarSym, fn)) changed = true;
          }
          const cap = exprWriteCapability(node.right);
          if (cap) {
            if (markWriteCap(propOrVarSym, cap)) changed = true;
            const lhsRoot = ts.isPropertyAccessExpression(node.left) ? node.left.expression : node.left;
            if (markWriteCap(resolveSym(lhsRoot), cap)) changed = true;
          }
          const t = pcTaint ?? exprTaint(node.right);
          if (t) {
            const lhsRoot = ts.isPropertyAccessExpression(node.left) ? node.left.expression : node.left;
            const sym = resolveSym(lhsRoot);
            if (sym && markSymbolInFile(sym, t)) changed = true;
            if (propOrVarSym && markSymbolInFile(propOrVarSym, t)) changed = true;
          }
        }

        if (ts.isReturnStatement(node) && node.expression) {
          if (enclosingFn) {
            if (!taintedReturns.has(enclosingFn)) {
              const t = pcTaint ?? exprTaint(node.expression);
              if (t && markTaintedReturnInFile(enclosingFn, t)) {
                changed = true;
              }
            }
            if (!writeCapReturns.has(enclosingFn)) {
              const cap = exprWriteCapability(node.expression);
              if (cap) {
                writeCapReturns.set(enclosingFn, cap);
                changed = true;
              }
            }
          }
        }
        if (ts.isArrowFunction(node) && !ts.isBlock(node.body)) {
          if (!taintedReturns.has(node)) {
            const t = pcTaint ?? exprTaint(node.body);
            if (t && markTaintedReturnInFile(node, t)) {
              changed = true;
            }
          }
          if (!writeCapReturns.has(node)) {
            const cap = exprWriteCapability(node.body);
            if (cap) {
              writeCapReturns.set(node, cap);
              changed = true;
            }
          }
        }

        if (ts.isCallExpression(node)) {
          // Track which functions directly or transitively invoke a write capability
          if (enclosingFn && !fnInvokesWriteCap.has(enclosingFn)) {
            const directCap = isCallableWriteCap(node.expression);
            if (directCap) {
              fnInvokesWriteCap.set(enclosingFn, directCap);
              changed = true;
            }
          }
          const calleeFns = resolveCalleeFunctions(node.expression);
          for (const calleeFn of calleeFns) {
            const calleeSf = calleeFn.getSourceFile?.();
            if (
              calleeSf
              && !calleeSf.isDeclarationFile
              && fileHasStaticWriteCapText(calleeSf)
              && targetSet.has(path.resolve(calleeSf.fileName))
            ) {
              summarizeSourceFile(calleeSf);
            }
            if (enclosingFn && !fnInvokesWriteCap.has(enclosingFn) && fnInvokesWriteCap.has(calleeFn)) {
              fnInvokesWriteCap.set(enclosingFn, fnInvokesWriteCap.get(calleeFn));
              changed = true;
            }
          }

          // If an exported function invokes one of its callback parameters with a tainted
          // argument, activate importers so cross-file callbacks passed to it are checked.
          if (
            useDemandDrivenWorklist
            && !sfAllPropagated
            && enclosingFn
            && ts.isIdentifier(node.expression)
            && node.arguments.length > 0
          ) {
            const expNames = getExportedFunctionNames(enclosingFn, sf);
            if (expNames === null || expNames.size > 0) {
              const callSym = resolveSym(node.expression);
              const isOwnParam = callSym && enclosingFn.parameters.some((p) => getBindingSymbols(p.name).includes(callSym));
              if (isOwnParam && node.arguments.some((a) => Boolean(pcTaint ?? exprTaint(a)))) {
                if (enqueueImportersOf(sf.fileName, expNames)) changed = true;
              }
            }
          }

          // React setState(tainted) -> taint state
          if (stateSetterToGetter.size > 0 && ts.isIdentifier(node.expression)) {
            const setterSym = resolveSym(node.expression);
            const stateSym = setterSym ? stateSetterToGetter.get(setterSym) : null;
            if (stateSym && node.arguments[0]) {
              const tVal = pcTaint ?? exprTaint(node.arguments[0]);
              if (tVal && markSymbolInFile(stateSym, `${tVal} -> setState()`)) changed = true;
            }
          }

          // Container writes & `.then`/`.forEach`/`.map`
          if (ts.isPropertyAccessExpression(node.expression)) {
            const method = node.expression.name.text;
            if (method === "push" || method === "unshift" || method === "set" || method === "add") {
              for (const arg of node.arguments) {
                const tArg = pcTaint ?? exprTaint(arg);
                if (tArg) {
                  const recvSym = resolveSym(node.expression.expression);
                  if (recvSym && markSymbolInFile(recvSym, `${tArg} -> .${method}()`)) changed = true;
                }
              }
            }
            if (method === "then" || method === "forEach" || method === "map" || method === "flatMap" || method === "filter") {
              const recvTaint = exprTaint(node.expression.expression);
              if (recvTaint) {
                const cbArg = node.arguments[0];
                for (const cbFn of cbArg ? resolveCalleeFunctions(cbArg) : []) {
                  if (cbFn.parameters[0]) {
                    for (const sym of getBindingSymbols(cbFn.parameters[0].name)) {
                      if (markSymbolInFile(sym, `${recvTaint} -> .${method}()`)) changed = true;
                    }
                  }
                }
              }
            }
          }

          // Interprocedural propagation:
          //   - For local/private helper functions (defined in the SAME source file), propagate arg -> param & callbacks
          //     directly (catching local cross-callback / holder.fn / closure attacks).
          //   - For cross-file shared utilities, rely on context-sensitive `fnParamFlowsToReturn` / `fnParamFlowsToSink`
          //     so a read-only caller never poisons unrelated callers of a pure utility!
          for (const calleeFn of calleeFns) {
            const sameFile = calleeFn.getSourceFile?.() === sf;
            node.arguments.forEach((arg, idx) => {
              const param = calleeFn.parameters[idx];
              if (!param) return;
              if (sameFile) {
                // Property-granular propagation when passing an object literal to a destructured object param
                if (ts.isObjectLiteralExpression(arg) && ts.isObjectBindingPattern(param.name)) {
                  const spreadTaint = arg.properties.find((p) => ts.isSpreadAssignment(p))
                    ? exprTaint(arg)
                    : null;
                  for (const el of param.name.elements) {
                    if (!ts.isBindingElement(el)) continue;
                    const propKey = el.propertyName && ts.isIdentifier(el.propertyName)
                      ? el.propertyName.text
                      : (ts.isIdentifier(el.name) ? el.name.text : null);
                    if (!propKey) continue;
                    const matchingProp = arg.properties.find(
                      (p) =>
                        (ts.isPropertyAssignment(p) && ts.isIdentifier(p.name) && p.name.text === propKey)
                        || (ts.isShorthandPropertyAssignment(p) && p.name.text === propKey),
                    );
                    const propExpr = matchingProp
                      ? (ts.isPropertyAssignment(matchingProp) ? matchingProp.initializer : matchingProp.name)
                      : null;
                    const pt = pcTaint ?? spreadTaint ?? (propExpr ? exprTaint(propExpr) : null);
                    if (pt) {
                      for (const sym of getBindingSymbols(el.name)) {
                        if (markSymbolInFile(sym, `${pt} -> param '${propKey}'`)) changed = true;
                      }
                    }
                  }
                } else {
                  const t = pcTaint ?? exprTaint(arg);
                  if (t) {
                    for (const sym of getBindingSymbols(param.name)) {
                      if (markSymbolInFile(sym, `${t} -> param '${param.name.getText()}'`)) changed = true;
                    }
                  }
                }
              }
              const cap = exprWriteCapability(arg);
              if (cap) {
                const calleeSf = calleeFn.getSourceFile?.();
                if (calleeSf && !calleeSf.isDeclarationFile && targetSet.has(path.resolve(calleeSf.fileName))) {
                  if (activateSourceFile(calleeSf)) changed = true;
                }
                for (const sym of getBindingSymbols(param.name)) {
                  if (markWriteCap(sym, cap)) {
                    changed = true;
                    markSymOwnerDirty(sym);
                  }
                }
              }
              const cbFns = resolveCalleeFunctions(arg);
              if (cbFns.length > 0 && ts.isIdentifier(param.name)) {
                const paramSym = resolveSym(param.name);
                if (paramSym && calleeFn.body) {
                  const scanInvocations = (n) => {
                    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && resolveSym(n.expression) === paramSym) {
                      n.arguments.forEach((callArg, cIdx) => {
                        const ct = exprTaint(callArg);
                        if (ct) {
                          for (const cbFn of cbFns) {
                            if (cbFn.parameters[cIdx]) {
                              for (const sym of getBindingSymbols(cbFn.parameters[cIdx].name)) {
                                if (markSymbolInFile(sym, `${ct} -> callback`)) changed = true;
                              }
                            }
                          }
                        }
                      });
                    }
                    ts.forEachChild(n, scanInvocations);
                  };
                  scanInvocations(calleeFn.body);
                }
              }
            });
          }
        }

        if (ts.isIfStatement(node)) {
          const condTaint = pcTaint ?? exprTaint(node.expression);
          propagate(node.expression, pcTaint, nextEnclosingFn);
          propagate(node.thenStatement, condTaint, nextEnclosingFn);
          if (node.elseStatement) propagate(node.elseStatement, condTaint, nextEnclosingFn);
          return;
        }
        if (ts.isConditionalExpression(node)) {
          const condTaint = pcTaint ?? exprTaint(node.condition);
          propagate(node.condition, pcTaint, nextEnclosingFn);
          propagate(node.whenTrue, condTaint, nextEnclosingFn);
          propagate(node.whenFalse, condTaint, nextEnclosingFn);
          return;
        }
        if (ts.isSwitchStatement(node)) {
          const condTaint = pcTaint ?? exprTaint(node.expression);
          propagate(node.expression, pcTaint, nextEnclosingFn);
          propagate(node.caseBlock, condTaint, nextEnclosingFn);
          return;
        }
        if (ts.isWhileStatement(node) || ts.isDoStatement(node)) {
          const condTaint = pcTaint ?? exprTaint(node.expression);
          propagate(node.expression, pcTaint, nextEnclosingFn);
          propagate(node.statement, condTaint, nextEnclosingFn);
          return;
        }
        if (ts.isForStatement(node)) {
          if (node.initializer) propagate(node.initializer, pcTaint, nextEnclosingFn);
          const condTaint = pcTaint ?? (node.condition ? exprTaint(node.condition) : null);
          if (node.condition) propagate(node.condition, pcTaint, nextEnclosingFn);
          if (node.incrementor) propagate(node.incrementor, condTaint, nextEnclosingFn);
          propagate(node.statement, condTaint, nextEnclosingFn);
          return;
        }
        if (ts.isForOfStatement(node) || ts.isForInStatement(node)) {
          const iterTaint = pcTaint ?? exprTaint(node.expression);
          propagate(node.expression, pcTaint, nextEnclosingFn);
          if (iterTaint) {
            if (ts.isVariableDeclarationList(node.initializer)) {
              for (const d of node.initializer.declarations) {
                for (const sym of getBindingSymbols(d.name)) {
                  if (markSymbolInFile(sym, `${iterTaint} -> loop item`)) changed = true;
                }
              }
            } else if (ts.isIdentifier(node.initializer)) {
              const sym = resolveSym(node.initializer);
              if (sym && markSymbolInFile(sym, `${iterTaint} -> loop item`)) changed = true;
            }
          }
          propagate(node.statement, iterTaint, nextEnclosingFn);
          return;
        }
        if (
          ts.isBinaryExpression(node)
          && (
            node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
            || node.operatorToken.kind === ts.SyntaxKind.BarBarToken
            || node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken
          )
        ) {
          const leftTaint = pcTaint ?? exprTaint(node.left);
          propagate(node.left, pcTaint, nextEnclosingFn);
          propagate(node.right, leftTaint, nextEnclosingFn);
          return;
        }

        ts.forEachChild(node, (child) => propagate(child, pcTaint, nextEnclosingFn));
      }

      const activeBeforeFile = activeSourceFiles.length;
      const prevChanged = changed;
      changed = false;
      propagate(sf, null, null);
      const sfMutated = fileChanged || changed;
      if (sfMutated) {
        markFileAndImportersDirty(sf);
      }
      changed = prevChanged || sfMutated;
      for (let newIdx = activeBeforeFile; newIdx < activeSourceFiles.length; newIdx += 1) {
        const addedSf = activeSourceFiles[newIdx];
        dirtyFiles.add(addedSf);
        nextDirtyFiles.add(addedSf);
      }
    }
    if (!useDemandDrivenWorklist && changed) {
      for (const activeSf of activeSourceFiles) nextDirtyFiles.add(activeSf);
    }
    dirtyFiles = nextDirtyFiles;
  }

  // Final pass: flag ANY explicit OR implicit flow (including early-return `pc`,
  // aliased write capabilities, bracket calls, downstream-selected callbacks passed to helpers,
  // and fail-closed non-convergence!)
  frozenExprTaintCache = new WeakMap();
  const portDepsCollector = depsCollector ? new Set() : null;
  const portImportRootsCollector = (importRootsCollector || importRootExportsCollector) ? new Set() : null;
  const violations = [
    ...checkHistoryBookPorts(program, portDepsCollector, portImportRootsCollector),
    ...checkStreamStorePorts(program, portDepsCollector, portImportRootsCollector),
  ];
  if (portDepsCollector) {
    for (const file of portDepsCollector) {
      if (depsCollector) depsCollector.add(file);
    }
  }
  if (portImportRootsCollector) {
    for (const file of portImportRootsCollector) {
      recordImportRoot(file, null);
    }
  }
  const seenKey = new Set();

  if (changed) {
    violations.push({
      code: "FIXED_POINT_NOT_CONVERGED",
      file: allSourceFiles[0]?.fileName ?? "<program>",
      line: 1,
      message: `IFC taint fixed-point did not converge within ${MAX_FIXED_POINT_ITERATIONS} iterations (fail-closed)`,
    });
  }

  function addViolation(code, sf, node, message) {
    const line = getLine(sf, node);
    const key = `${code}:${sf.fileName}:${line}:${message}`;
    if (seenKey.has(key)) return;
    seenKey.add(key);
    violations.push({ code, file: sf.fileName, line, message });
  }

  for (const sf of activeSourceFiles) {
    if (!targetSet.has(path.resolve(sf.fileName))) continue;

    function checkStmtList(stmts, initialPcTaint) {
      let seqPcTaint = initialPcTaint;
      for (const st of stmts) {
        checkSinks(st, seqPcTaint);
        if (ts.isIfStatement(st)) {
          if (!seqPcTaint && (hasEarlyExit(st.thenStatement) || hasEarlyExit(st.elseStatement))) {
            const condTaint = exprTaint(st.expression);
            if (condTaint) seqPcTaint = condTaint;
          }
        } else if (ts.isSwitchStatement(st)) {
          if (!seqPcTaint && hasEarlyExit(st.caseBlock)) {
            const condTaint = exprTaint(st.expression);
            if (condTaint) seqPcTaint = condTaint;
          }
        }
      }
    }

    function checkSinks(node, pcTaint) {
      if (ts.isBlock(node)) {
        checkStmtList(node.statements, pcTaint);
        return;
      }
      if (ts.isSourceFile(node)) {
        checkStmtList(node.statements, pcTaint);
        return;
      }
      if (ts.isCaseClause(node) || ts.isDefaultClause(node)) {
        checkStmtList(node.statements, pcTaint);
        return;
      }

      if (ts.isCallExpression(node)) {
        const directCap = isCallableWriteCap(node.expression);
        const calleeFns = resolveCalleeFunctions(node.expression);
        for (const fn of calleeFns) {
          const fnSf = fn.getSourceFile?.();
          if (
            fnSf
            && !fnSf.isDeclarationFile
            && fileHasStaticWriteCapText(fnSf)
            && targetSet.has(path.resolve(fnSf.fileName))
          ) {
            summarizeSourceFile(fnSf);
          }
        }
        const indirectCap = calleeFns.map((fn) => fnInvokesWriteCap.get(fn)).find(Boolean) ?? null;
        const effectiveCap = directCap ?? indirectCap;
        const calleeTaint = exprTaint(node.expression);

        // 1. Downstream-controlled callback / callee selection (`const cb = proj.hasText ? cbA : cbB; cb();`)
        if (effectiveCap && calleeTaint) {
          addViolation(
            "IMPLICIT_REVERSE_FLOW",
            sf,
            node,
            `Downstream tainted expression (${calleeTaint}) selects write-capable callee '${effectiveCap}'`,
          );
        }

        // 1b. Downstream-selected write-capable callback passed to an arbitrary helper (`const cb = proj.hasText ? cbA : cbB; run(cb);`)
        for (const arg of node.arguments) {
          const argTaint = exprTaint(arg);
          if (!argTaint) continue;
          const argDirectCap = isCallableWriteCap(arg);
          const argCbCap = resolveCalleeFunctions(arg).map((fn) => fnInvokesWriteCap.get(fn)).find(Boolean) ?? null;
          const argCap = argDirectCap ?? argCbCap;
          if (argCap) {
            addViolation(
              "IMPLICIT_REVERSE_FLOW",
              sf,
              node,
              `Downstream tainted callback/capability (${argTaint}) invoking '${argCap}' passed to '${node.expression.getText(sf)}'`,
            );
          }
        }

        // 2. Write capability called under tainted control-flow (`if (proj.hasText) return; write(A)` or `if (proj.hasText) write(A)`)
        if (effectiveCap && pcTaint) {
          addViolation(
            "IMPLICIT_REVERSE_FLOW",
            sf,
            node,
            `Write capability '${effectiveCap}' executed under tainted downstream control-flow (${pcTaint})`,
          );
        }

        // 3. Explicit tainted argument flowing into a write capability (direct, aliased, `.bind`, bracket-called, or via cross-file sink summary!)
        if (directCap) {
          for (const arg of node.arguments) {
            const argTaint = exprTaint(arg);
            if (argTaint) {
              addViolation(
                "EXPLICIT_REVERSE_FLOW",
                sf,
                node,
                `Downstream tainted value (${argTaint}) flows into write capability '${directCap}'`,
              );
            }
          }
        } else {
          for (const calleeFn of calleeFns) {
            const sinkMap = fnParamFlowsToSink.get(calleeFn);
            if (!sinkMap) continue;
            for (const [idx, capLabel] of sinkMap.entries()) {
              const arg = node.arguments[idx];
              if (!arg) continue;
              const argTaint = exprTaint(arg);
              if (argTaint) {
                addViolation(
                  "EXPLICIT_REVERSE_FLOW",
                  sf,
                  node,
                  `Downstream tainted value (${argTaint}) flows via '${calleeFn.name?.getText?.() ?? "<fn>"}' into write capability '${capLabel}'`,
                );
              }
            }
          }
        }
      }

      if (ts.isIfStatement(node)) {
        const condTaint = pcTaint ?? exprTaint(node.expression);
        checkSinks(node.expression, pcTaint);
        checkSinks(node.thenStatement, condTaint);
        if (node.elseStatement) checkSinks(node.elseStatement, condTaint);
        return;
      }
      if (ts.isConditionalExpression(node)) {
        const condTaint = pcTaint ?? exprTaint(node.condition);
        checkSinks(node.condition, pcTaint);
        checkSinks(node.whenTrue, condTaint);
        checkSinks(node.whenFalse, condTaint);
        return;
      }
      if (ts.isSwitchStatement(node)) {
        const condTaint = pcTaint ?? exprTaint(node.expression);
        checkSinks(node.expression, pcTaint);
        checkSinks(node.caseBlock, condTaint);
        return;
      }
      if (ts.isWhileStatement(node) || ts.isDoStatement(node)) {
        const condTaint = pcTaint ?? exprTaint(node.expression);
        checkSinks(node.expression, pcTaint);
        checkSinks(node.statement, condTaint);
        return;
      }
      if (ts.isForStatement(node)) {
        if (node.initializer) checkSinks(node.initializer, pcTaint);
        const condTaint = pcTaint ?? (node.condition ? exprTaint(node.condition) : null);
        if (node.condition) checkSinks(node.condition, pcTaint);
        if (node.incrementor) checkSinks(node.incrementor, condTaint);
        checkSinks(node.statement, condTaint);
        return;
      }
      if (ts.isForOfStatement(node) || ts.isForInStatement(node)) {
        const iterTaint = pcTaint ?? exprTaint(node.expression);
        checkSinks(node.expression, pcTaint);
        checkSinks(node.statement, iterTaint);
        return;
      }
      if (
        ts.isBinaryExpression(node)
        && (
          node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
          || node.operatorToken.kind === ts.SyntaxKind.BarBarToken
          || node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken
        )
      ) {
        const leftTaint = pcTaint ?? exprTaint(node.left);
        checkSinks(node.left, pcTaint);
        checkSinks(node.right, leftTaint);
        return;
      }

      ts.forEachChild(node, (child) => checkSinks(child, pcTaint));
    }

    checkSinks(sf, null);
  }

  // 4. Unidirectional stream-projection non-cutoff gate (runs across ALL target files,
  //    independent of taint worklist): `useBlockStreamEntry`, `useBlockLocalCommit`, and
  //    `useSmoothStreamState` must ALWAYS subscribe unconditionally — local UI edit/click
  //    state MUST NEVER conditionally blank or detach the monotonic `DO -> Store -> Row` stream.
  const streamHookRe = /\b(?:useBlockStreamEntry|useBlockLocalCommit|useSmoothStreamState)\b/u;
  for (const sf of allSourceFiles) {
    if (!targetSet.has(path.resolve(sf.fileName))) continue;
    if (!streamHookRe.test(sf.text)) continue;

    function unwrapExpr(expr) {
      let cur = expr;
      while (cur && (ts.isParenthesizedExpression(cur) || ts.isAsExpression(cur) || ts.isNonNullExpression(cur))) {
        cur = cur.expression;
      }
      return cur;
    }

    function hasConditionalBranchAncestor(node) {
      let cur = node.parent;
      while (cur) {
        if (
          ts.isFunctionDeclaration(cur)
          || ts.isFunctionExpression(cur)
          || ts.isArrowFunction(cur)
          || ts.isMethodDeclaration(cur)
        ) {
          return false;
        }
        if (ts.isIfStatement(cur) || ts.isConditionalExpression(cur) || ts.isSwitchStatement(cur)) {
          return true;
        }
        if (
          ts.isBinaryExpression(cur)
          && (
            cur.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
            || cur.operatorToken.kind === ts.SyntaxKind.BarBarToken
          )
        ) {
          return true;
        }
        cur = cur.parent;
      }
      return false;
    }

    function findConditionalCutoffReason(expr, depth = 0, seenSyms = new Set()) {
      const node = unwrapExpr(expr);
      if (!node || depth > 5) return null;
      if (ts.isConditionalExpression(node)) {
        return `conditional expression '${node.getText(sf)}'`;
      }
      if (
        ts.isBinaryExpression(node)
        && (
          node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
          || (
            node.operatorToken.kind === ts.SyntaxKind.BarBarToken
            && (
              findConditionalCutoffReason(node.left, depth + 1, seenSyms) !== null
              || findConditionalCutoffReason(node.right, depth + 1, seenSyms) !== null
            )
          )
        )
      ) {
        return `logical gate '${node.getText(sf)}'`;
      }
      if (ts.isIdentifier(node)) {
        const sym = resolveSym(node);
        if (!sym || seenSyms.has(sym)) return null;
        seenSyms.add(sym);
        for (const decl of sym.getDeclarations?.() ?? []) {
          if (ts.isVariableDeclaration(decl) && decl.initializer) {
            const inner = findConditionalCutoffReason(decl.initializer, depth + 1, seenSyms);
            if (inner) return `variable '${node.text}' initialized via ${inner}`;
          }
        }
        // Check if a `let` variable is reassigned inside a conditional branch in the same file.
        let reassignedInBranch = false;
        const scanAssign = (n) => {
          if (reassignedInBranch) return;
          if (
            ts.isBinaryExpression(n)
            && n.operatorToken.kind === ts.SyntaxKind.EqualsToken
            && ts.isIdentifier(n.left)
            && resolveSym(n.left) === sym
          ) {
            if (hasConditionalBranchAncestor(n) || findConditionalCutoffReason(n.right, depth + 1, seenSyms)) {
              reassignedInBranch = true;
              return;
            }
          }
          ts.forEachChild(n, scanAssign);
        };
        const enclosingFn = getEnclosingFunction(node);
        if (enclosingFn) scanAssign(enclosingFn);
        if (reassignedInBranch) {
          return `conditionally reassigned variable '${node.text}'`;
        }
      }
      return null;
    }

    function checkUnconditionalStreamHooks(node) {
      if (ts.isCallExpression(node)) {
        const callee = unwrapExpr(node.expression);
        const hookName = ts.isIdentifier(callee)
          ? callee.text
          : ts.isPropertyAccessExpression(callee)
            ? callee.name.text
            : null;
        if (hookName && UNCONDITIONAL_STREAM_PROJECTION_HOOKS.has(hookName)) {
          if (hasConditionalBranchAncestor(node)) {
            addViolation(
              "STREAM_PROJECTION_GATED",
              sf,
              node,
              `Unidirectional stream hook '${hookName}' must be subscribed unconditionally (not inside a conditional branch)`,
            );
          } else if (node.arguments.length > 0) {
            const cutoffReason = findConditionalCutoffReason(node.arguments[0]);
            if (cutoffReason) {
              addViolation(
                "STREAM_PROJECTION_GATED",
                sf,
                node,
                `Unidirectional stream hook '${hookName}' primary input must not be conditionally gated (${cutoffReason})`,
              );
            }
          }
        }
      }
      ts.forEachChild(node, checkUnconditionalStreamHooks);
    }

    checkUnconditionalStreamHooks(sf);
  }

  return violations;
}

const IN_MEMORY_COMPILER_OPTIONS = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  types: [],
};
let cachedInMemoryBaseHost = null;
const cachedInMemoryLibSourceFiles = new Map();

function getInMemoryBaseHost() {
  if (!cachedInMemoryBaseHost) {
    cachedInMemoryBaseHost = ts.createCompilerHost(IN_MEMORY_COMPILER_OPTIONS);
  }
  return cachedInMemoryBaseHost;
}

/**
 * Helper for tests & CI: compile an in-memory set of TypeScript files (`Map<filename, source>`)
 * and run both `analyzePurity` and `analyzeUnidirectionalIfc`.
 */
export function analyzeInMemoryTs(filesMap, options = {}) {
  const fileNames = [...filesMap.keys()].map((f) => path.resolve("/virtual", f));
  const byAbs = new Map();
  for (const [k, v] of filesMap.entries()) {
    byAbs.set(path.resolve("/virtual", k), v);
  }

  const compilerOptions = IN_MEMORY_COMPILER_OPTIONS;
  const baseHost = getInMemoryBaseHost();
  const host = {
    ...baseHost,
    getCurrentDirectory: () => "/virtual",
    fileExists: (f) => byAbs.has(path.resolve(f)) || baseHost.fileExists(f),
    readFile: (f) => byAbs.get(path.resolve(f)) ?? baseHost.readFile(f),
    getSourceFile: (f, lang) => {
      const abs = path.resolve(f);
      if (byAbs.has(abs)) return ts.createSourceFile(abs, byAbs.get(abs), lang, true);
      const cacheKey = `${abs}\0${typeof lang === "object" ? lang.languageVersion : lang}`;
      if (cachedInMemoryLibSourceFiles.has(cacheKey)) {
        return cachedInMemoryLibSourceFiles.get(cacheKey);
      }
      const sf = baseHost.getSourceFile(f, lang);
      if (sf) cachedInMemoryLibSourceFiles.set(cacheKey, sf);
      return sf;
    },
    resolveModuleNames: (moduleNames, containingFile) =>
      moduleNames.map((name) => {
        if (name.startsWith(".")) {
          const base = path.resolve(path.dirname(containingFile), name);
          for (const cand of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
            if (byAbs.has(cand)) {
              return { resolvedFileName: cand, extension: ts.Extension.Ts, isExternalLibraryImport: false };
            }
          }
        }
        return ts.resolveModuleName(name, containingFile, compilerOptions, baseHost).resolvedModule;
      }),
  };
  const program = ts.createProgram(fileNames, compilerOptions, host);
  const purityTargets = options.purityFiles
    ? options.purityFiles.map((f) => path.resolve("/virtual", f))
    : fileNames;
  const ifcTargets = options.ifcFiles
    ? options.ifcFiles.map((f) => path.resolve("/virtual", f))
    : fileNames;

  return {
    purityViolations: options.checkPurity === false
      ? []
      : analyzePurity(program, purityTargets, options.depsCollector),
    ifcViolations: options.checkIfc === false
      ? []
      : analyzeUnidirectionalIfc(
          program,
          ifcTargets,
          options.depsCollector,
          options.importRootsCollector,
          options.importRootExportsCollector,
        ),
  };
}

// ============================================================================
// 2b. Structural Unidirectional Boundary Gates (Editor, Attachments, Hub DO)
// ============================================================================

function astContainsIdentifier(node, name) {
  let found = false;
  function walk(n) {
    if (found) return;
    if (ts.isIdentifier(n) && n.text === name) {
      found = true;
      return;
    }
    ts.forEachChild(n, walk);
  }
  walk(node);
  return found;
}

function astContainsPropertyAccess(node, propName) {
  let found = false;
  function walk(n) {
    if (found) return;
    if (ts.isPropertyAccessExpression(n) && n.name.text === propName) {
      found = true;
      return;
    }
    ts.forEachChild(n, walk);
  }
  walk(node);
  return found;
}

function astContainsCallTo(node, methodOrFnName) {
  let found = false;
  function walk(n) {
    if (found) return;
    if (ts.isCallExpression(n)) {
      const expr = n.expression;
      if (
        (ts.isIdentifier(expr) && expr.text === methodOrFnName)
        || (ts.isPropertyAccessExpression(expr) && expr.name.text === methodOrFnName)
      ) {
        found = true;
        return;
      }
    }
    ts.forEachChild(n, walk);
  }
  walk(node);
  return found;
}

/**
 * Verifies five structural unidirectional boundaries across Web document/CRDT
 * adapters and Hub DO / document-patch persistence owners using real TypeScript
 * AST traversal (zero brittle regex blacklists):
 *   1. `use-flow-selection-delete.ts`: `buildPlanFromDomSelection` enforces
 *      strict container containment (`commonAncestorContainer`) and forbids
 *      `intersectsNode(container)` fallback (blocks `L0 -> L3` whole-page wipe).
 *   2. `use-channel-block-yjs-pool.ts`: `new ChannelBlockYjsPool({...})` wires
 *      both `onSessionCommitted` and `onSessionRejected` (no silent swallow).
 *   3. `channel-block-do-host.ts`: every `ensureLoaded(...)` call inside
 *      `ChannelBlockDoHost` goes strictly through `loadPersistedAndReconcile`,
 *      which invokes `blockSessionDormantReloadAction`.
 *   4. `channel-block-session.ts`: `closeAgentStream` persists snapshots on the
 *      0-client path as well as active-client paths, and both `performFlush`
 *      and `shouldDeferIdleFlush` gate empty tombstones on `hasAttachments`.
 *   5. `channel-document-adapter.ts`: every `{ kind: "recall" }` emitted by
 *      `planChannelDocumentPatch` sits under an `if` branch checking `hasAttachments`.
 */
export function analyzeUnidirectionalEditorHubBoundaries(program, targetFilePaths) {
  const violations = [];
  const add = (code, sf, node, message) => {
    violations.push({
      code,
      file: sf.fileName,
      line: getLine(sf, node),
      message,
    });
  };

  for (const filePath of targetFilePaths) {
    const sf = program.getSourceFile(filePath);
    if (!sf) continue;
    const base = path.basename(filePath);

    if (base === "use-flow-selection-delete.ts") {
      function visitSelection(node) {
        if (
          ts.isVariableDeclaration(node)
          && ts.isIdentifier(node.name)
          && node.name.text === "buildPlanFromDomSelection"
          && node.initializer
        ) {
          let sawContainerContains = false;
          function walkBody(n) {
            if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) {
              const method = n.expression.name.text;
              if (method === "intersectsNode" && n.arguments.length === 1 && astContainsIdentifier(n.arguments[0], "container")) {
                add(
                  "L0_SELECTION_ESCAPE_CONTAINMENT",
                  sf,
                  n,
                  "buildPlanFromDomSelection must not accept selections merely intersecting `container` (allows unfocused browser Cmd/Ctrl+A to wipe Flow text).",
                );
              }
              if (
                method === "contains"
                && astContainsIdentifier(n.expression.expression, "container")
                && n.arguments.length === 1
                && astContainsPropertyAccess(n.arguments[0], "commonAncestorContainer")
              ) {
                sawContainerContains = true;
              }
            }
            ts.forEachChild(n, walkBody);
          }
          walkBody(node.initializer);
          if (!sawContainerContains) {
            add(
              "L0_SELECTION_ESCAPE_CONTAINMENT",
              sf,
              node,
              "buildPlanFromDomSelection must require `container.contains(range.commonAncestorContainer)` before mutating Flow blocks.",
            );
          }
        }
        ts.forEachChild(node, visitSelection);
      }
      visitSelection(sf);
    }

    if (base === "use-channel-block-yjs-pool.ts") {
      function visitPool(node) {
        if (
          ts.isNewExpression(node)
          && ts.isIdentifier(node.expression)
          && node.expression.text === "ChannelBlockYjsPool"
          && node.arguments?.[0]
          && ts.isObjectLiteralExpression(node.arguments[0])
        ) {
          const propNames = new Set();
          for (const prop of node.arguments[0].properties) {
            if ((ts.isPropertyAssignment(prop) || ts.isMethodDeclaration(prop) || ts.isShorthandPropertyAssignment(prop)) && ts.isIdentifier(prop.name)) {
              propNames.add(prop.name.text);
            }
          }
          if (!propNames.has("onSessionCommitted") || !propNames.has("onSessionRejected")) {
            add(
              "CRDT_POOL_MISSING_REJECTION_HANDLER",
              sf,
              node,
              "useChannelBlockYjsPool must wire both `onSessionCommitted` and `onSessionRejected` so late CRDT flush rejections clear optimistic local commits.",
            );
          }
        }
        ts.forEachChild(node, visitPool);
      }
      visitPool(sf);
    }

    if (base === "channel-block-do-host.ts") {
      let sawReconcileMethod = false;
      function visitDoHost(node, enclosingMethod) {
        let nextEnclosing = enclosingMethod;
        if (ts.isMethodDeclaration(node) && ts.isIdentifier(node.name)) {
          nextEnclosing = node.name.text;
          if (node.name.text === "loadPersistedAndReconcile") {
            sawReconcileMethod = true;
            if (!node.body || !astContainsCallTo(node.body, "blockSessionDormantReloadAction")) {
              add(
                "DO_HOST_BYPASS_DORMANT_RECONCILE",
                sf,
                node,
                "ChannelBlockDoHost.loadPersistedAndReconcile must verify dormant snapshots via `blockSessionDormantReloadAction`.",
              );
            }
          }
        }
        if (
          ts.isCallExpression(node)
          && ts.isPropertyAccessExpression(node.expression)
          && node.expression.name.text === "ensureLoaded"
        ) {
          if (nextEnclosing !== "loadPersistedAndReconcile") {
            add(
              "DO_HOST_BYPASS_DORMANT_RECONCILE",
              sf,
              node,
              `ChannelBlockDoHost.${nextEnclosing ?? "<anonymous>"} must not call ensureLoaded() directly; route all cold and post-hibernation reloads through loadPersistedAndReconcile().`,
            );
          }
        }
        ts.forEachChild(node, (child) => visitDoHost(child, nextEnclosing));
      }
      visitDoHost(sf, null);
      if (!sawReconcileMethod) {
        add(
          "DO_HOST_BYPASS_DORMANT_RECONCILE",
          sf,
          sf,
          "ChannelBlockDoHost must define `loadPersistedAndReconcile` as the single dormant reload gate.",
        );
      }
    }

    if (base === "channel-block-session.ts") {
      function visitSession(node) {
        if (ts.isMethodDeclaration(node) && ts.isIdentifier(node.name) && node.body) {
          const name = node.name.text;
          if (name === "shouldDeferIdleFlush" || name === "performFlush") {
            if (!astContainsPropertyAccess(node.body, "hasAttachments")) {
              add(
                "DO_SESSION_ATTACHMENT_TOMBSTONE_UNGUARDED",
                sf,
                node,
                `ChannelBlockSession.${name} must check \`this.hasAttachments\` before allowing empty-block tombstoning.`,
              );
            }
          }
          if (name === "performFlush") {
            function walkFlushCatch(n, insideCatch, guardedByPermanent) {
              if (ts.isCatchClause(n)) {
                ts.forEachChild(n, (child) => walkFlushCatch(child, true, false));
                return;
              }
              if (insideCatch && ts.isIfStatement(n)) {
                const checksPermanent =
                  astContainsIdentifier(n.expression, "isPermanentRejection")
                  || astContainsCallTo(n.expression, "isPermanentFlushError");
                walkFlushCatch(n.thenStatement, true, guardedByPermanent || checksPermanent);
                if (n.elseStatement) {
                  walkFlushCatch(n.elseStatement, true, guardedByPermanent);
                }
                return;
              }
              if (
                insideCatch
                && !guardedByPermanent
                && ts.isCallExpression(n)
                && ts.isIdentifier(n.expression)
                && n.expression.text === "writeShardFragment"
                && n.arguments.some((arg) => astContainsPropertyAccess(arg, "committedBody"))
              ) {
                add(
                  "DO_SESSION_TRANSIENT_TOMBSTONE_ROLLBACK",
                  sf,
                  n,
                  "ChannelBlockSession.performFlush must not roll back `this.fragment` to `this.committedBody` on transient persistence failures; gate rollback strictly on permanent rejection.",
                );
              }
              ts.forEachChild(n, (child) => walkFlushCatch(child, insideCatch, guardedByPermanent));
            }
            walkFlushCatch(node.body, false, false);
          }
          if (name === "closeAgentStream") {
            let hasZeroClientPersist = false;
            function walkClose(n, insideClientsPositiveIf) {
              if (ts.isIfStatement(n)) {
                const isClientsPositive =
                  astContainsPropertyAccess(n.expression, "clients")
                  && astContainsPropertyAccess(n.expression, "size")
                  && n.expression.getText(sf).includes("> 0");
                walkClose(n.thenStatement, insideClientsPositiveIf || isClientsPositive);
                if (n.elseStatement) {
                  walkClose(n.elseStatement, insideClientsPositiveIf);
                }
                return;
              }
              if (
                ts.isCallExpression(n)
                && ts.isPropertyAccessExpression(n.expression)
                && n.expression.name.text === "persistSnapshot"
                && !insideClientsPositiveIf
              ) {
                hasZeroClientPersist = true;
              }
              ts.forEachChild(n, (child) => walkClose(child, insideClientsPositiveIf));
            }
            walkClose(node.body, false);
            if (!hasZeroClientPersist) {
              add(
                "DO_SESSION_ZERO_CLIENT_STREAM_UNPERSISTED",
                sf,
                node,
                "ChannelBlockSession.closeAgentStream must persist the updated snapshot even when 0 human Yjs clients are connected.",
              );
            }
          }
        }
        ts.forEachChild(node, visitSession);
      }
      visitSession(sf);
    }

    if (base === "channel-open-bundle-cache.ts") {
      const CHANNEL_SIDECAR_KEYS = new Set([
        "channel-evaluation-traces",
        "channel-pending-cross-space-reads",
        "connector-action-approvals",
        "channel-outline",
      ]);
      const CHANNEL_SIDECAR_CALLS = new Set([
        "seedConversationMemory",
        "privateConnectorResultQueryKey",
        "bundledLaunchesKey",
      ]);
      function visitBundleCache(node) {
        if (ts.isFunctionDeclaration(node) && node.name?.text === "applyChannelOpenBundleToCaches" && node.body) {
          let gateStatementIndex = -1;
          let sawRecordWatermark = false;
          const stmts = node.body.statements;
          for (let i = 0; i < stmts.length; i += 1) {
            const stmt = stmts[i];
            if (
              ts.isIfStatement(stmt)
              && astContainsCallTo(stmt.expression, "canApplyChannelOpenBundleSidecars")
              && stmt.thenStatement.getText(sf).includes("return")
            ) {
              gateStatementIndex = i;
            }
            if (astContainsCallTo(stmt, "recordChannelOpenBundleSidecarRevision")) {
              sawRecordWatermark = true;
            }
          }
          if (gateStatementIndex < 0 || !sawRecordWatermark) {
            add(
              "OPEN_BUNDLE_SIDECAR_REVISION_UNGUARDED",
              sf,
              node,
              "applyChannelOpenBundleToCaches must gate channel-scoped sidecar writes behind `canApplyChannelOpenBundleSidecars` and advance the watermark via `recordChannelOpenBundleSidecarRevision`.",
            );
          } else {
            for (let i = 0; i < gateStatementIndex; i += 1) {
              function scanBeforeGate(n) {
                if (ts.isStringLiteral(n) && CHANNEL_SIDECAR_KEYS.has(n.text)) {
                  add(
                    "OPEN_BUNDLE_SIDECAR_REVISION_UNGUARDED",
                    sf,
                    n,
                    `Channel-scoped sidecar key "${n.text}" must be written strictly after the monotonic \`canApplyChannelOpenBundleSidecars\` gate.`,
                  );
                }
                if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && CHANNEL_SIDECAR_CALLS.has(n.expression.text)) {
                  add(
                    "OPEN_BUNDLE_SIDECAR_REVISION_UNGUARDED",
                    sf,
                    n,
                    `Channel-scoped sidecar helper \`${n.expression.text}()\` must run strictly after the monotonic \`canApplyChannelOpenBundleSidecars\` gate.`,
                  );
                }
                ts.forEachChild(n, scanBeforeGate);
              }
              scanBeforeGate(stmts[i]);
            }
          }
        }
        ts.forEachChild(node, visitBundleCache);
      }
      visitBundleCache(sf);
    }

    if (base === "use-workspace-shell-tail-cache.ts") {
      function visitTailCache(node) {
        if (
          ts.isIfStatement(node)
          && ts.isBinaryExpression(node.expression)
          && astContainsPropertyAccess(node.expression.left, "type")
          && ts.isStringLiteral(node.expression.right)
          && node.expression.right.text === "channel-upsert"
        ) {
          const thenText = node.thenStatement;
          if (astContainsCallTo(thenText, "replaceChannel") || !astContainsCallTo(thenText, "mergePeerBroadcastChannel")) {
            add(
              "CROSSTAB_CATALOG_UPSERT_UNGUARDED",
              sf,
              node.thenStatement,
              "Cross-tab `channel-upsert` broadcast handler must merge through `mergePeerBroadcastChannel` instead of raw `replaceChannel`.",
            );
          }
        }
        ts.forEachChild(node, visitTailCache);
      }
      visitTailCache(sf);
    }

    if (base === "workspace-admin-views.tsx") {
      function visitAdminViews(node) {
        if (ts.isFunctionDeclaration(node) && node.name?.text === "mergeChannelListHydratedFields" && node.body) {
          if (
            !astContainsCallTo(node.body, "mergeMonotonicChannelAuthority")
            || !astContainsCallTo(node.body, "mergeMonotonicSequence")
          ) {
            add(
              "CROSSTAB_CATALOG_UPSERT_UNGUARDED",
              sf,
              node,
              "mergeChannelListHydratedFields must merge `contentAuthority` via `mergeMonotonicChannelAuthority` and `historyHeadSequence` via `mergeMonotonicSequence`.",
            );
          }
        }
        ts.forEachChild(node, visitAdminViews);
      }
      visitAdminViews(sf);
    }

    if (base === "channel-document-adapter.ts") {
      function visitAdapter(node) {
        if (ts.isFunctionDeclaration(node) && node.name?.text === "planChannelDocumentPatch" && node.body) {
          function walkPatch(n, guardedByAttachments) {
            if (ts.isIfStatement(n)) {
              const checksAtt = astContainsPropertyAccess(n.expression, "hasAttachments");
              walkPatch(n.thenStatement, guardedByAttachments || checksAtt);
              if (n.elseStatement) {
                walkPatch(n.elseStatement, guardedByAttachments || checksAtt);
              }
              return;
            }
            if (ts.isObjectLiteralExpression(n)) {
              const isRecallLiteral = n.properties.some(
                (p) =>
                  ts.isPropertyAssignment(p)
                  && ts.isIdentifier(p.name)
                  && p.name.text === "kind"
                  && ts.isStringLiteral(p.initializer)
                  && p.initializer.text === "recall",
              );
              if (isRecallLiteral && !guardedByAttachments) {
                add(
                  "DOC_PATCH_UNGUARDED_ATTACHMENT_RECALL",
                  sf,
                  n,
                  "planChannelDocumentPatch must guard every `{ kind: \"recall\" }` emission on `hasAttachments` so attachment-bearing chunks are edited instead of recalled.",
                );
              }
            }
            ts.forEachChild(n, (child) => walkPatch(child, guardedByAttachments));
          }
          walkPatch(node.body, false);
        }
        ts.forEachChild(node, visitAdapter);
      }
      visitAdapter(sf);
    }
  }

  return violations;
}

// ============================================================================
// 3. Whole-Directory Repository CLI Runner (Zero Hardcoded 4-File Allowlist)
// ============================================================================

function walkTsFiles(dir, out) {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === "node_modules" || ent.name === "dist" || ent.name === ".next" || ent.name === "generated") continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      walkTsFiles(full, out);
    } else if (/\.(?:ts|tsx)$/u.test(ent.name) && !ent.name.endsWith(".d.ts") && !/\.test\./u.test(ent.name)) {
      out.push(full);
    }
  }
}

const OUTSIDE_EDITOR_SEED_RE = /\/\/\s*@xmatrix-pure\b|\bdeclare\s+(?:global|module)\b|\bimport\s*\(|\brequire\s*\(|__ifcLevel|channel-history-(?:book|input)|channel-block-stream-store|product-tail-cache/u;

function resolveLocalWebFileForIfc(spec, fromFile, webDir) {
  const base = spec.startsWith("@/")
    ? path.join(webDir, "src", spec.slice(2))
    : path.resolve(path.dirname(fromFile), spec);
  const stripped = base.replace(/\.(?:[cm]?js|jsx)$/u, "");
  for (const candidate of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${stripped}.ts`,
    `${stripped}.tsx`,
    path.join(base, "index.ts"),
    path.join(base, "index.tsx"),
    `${base}.mts`,
    `${base}.cts`,
    `${base}.d.ts`,
    `${base}.json`,
  ]) {
    if (fs.existsSync(candidate)) return path.resolve(candidate);
  }
  return null;
}

function selectWebIfcProgramFiles(webDir, allWebFiles, productionFiles, ownerAndReceiptFiles) {
  const coreSet = new Set([
    ...productionFiles.map((f) => path.resolve(f)),
    ...ownerAndReceiptFiles.filter((f) => fs.existsSync(f)).map((f) => path.resolve(f)),
  ]);
  const importersOf = new Map();
  const seedOutside = new Set();
  for (const rawFile of allWebFiles) {
    const file = path.resolve(rawFile);
    if (coreSet.has(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    if (OUTSIDE_EDITOR_SEED_RE.test(text) || DOWNSTREAM_TYPE_RE.test(text)) {
      seedOutside.add(file);
    }
    const pre = ts.preProcessFile(text, true, true);
    if ((pre.ambientExternalModules?.length ?? 0) > 0 || (pre.referencedFiles?.length ?? 0) > 0) {
      seedOutside.add(file);
    }
    for (const { fileName: spec } of pre.importedFiles ?? []) {
      const isLocal = Boolean(spec) && !NON_TS_ASSET_SPEC_RE.test(spec) && (spec.startsWith(".") || spec.startsWith("@/"));
      if (!isLocal) continue;
      const target = resolveLocalWebFileForIfc(spec, file, webDir);
      if (!target) {
        seedOutside.add(file);
      } else {
        if (!importersOf.has(target)) importersOf.set(target, new Set());
        importersOf.get(target).add(file);
      }
    }
  }
  const selected = new Set([...coreSet, ...seedOutside]);
  const queue = [...selected];
  while (queue.length > 0) {
    const cur = queue.pop();
    for (const importer of importersOf.get(cur) ?? []) {
      if (!selected.has(importer)) {
        selected.add(importer);
        queue.push(importer);
      }
    }
  }
  return [...selected].sort();
}

export function runRepoCheck({ depsOutPath = null } = {}) {
  const webDir = path.join(rootDir, "apps/web");
  const scanDirs = [
    path.join(webDir, "src/components/dashboard"),
    path.join(webDir, "src/components/document"),
    path.join(webDir, "src/components/pages"),
  ];
  const productionFiles = [];
  for (const dir of scanDirs) walkTsFiles(dir, productionFiles);

  // Pure modules are discovered automatically by `@xmatrix-pure` pragma.
  const pureFiles = productionFiles.filter((file) => {
    const head = fs.readFileSync(file, "utf8").slice(0, 256);
    return /\/\/\s*@xmatrix-pure\b/u.test(head);
  });

  const ownerAndReceiptFiles = [
    path.join(webDir, "src/components/dashboard/channel-history-book.ts"),
    path.join(webDir, "src/components/dashboard/channel-block-stream-store.ts"),
    path.join(webDir, "src/components/dashboard/channel-history-input.ts"),
    path.join(webDir, "src/lib/relay-v2/product-tail-cache.ts"),
  ];

  const webTsConfigPath = path.join(webDir, "tsconfig.json");
  const parsed = ts.parseJsonConfigFileContent(
    ts.readConfigFile(webTsConfigPath, ts.sys.readFile).config,
    ts.sys,
    path.dirname(webTsConfigPath),
  );
  // Include adapters outside the editor directories that can reach editor/owner
  // modules, receipt modules, ambient augmentations, or dynamic imports.
  const allWebFiles = [];
  walkTsFiles(path.join(webDir, "src"), allWebFiles);
  const webFiles = selectWebIfcProgramFiles(webDir, allWebFiles, productionFiles, ownerAndReceiptFiles);
  const program = ts.createProgram(webFiles, {
    ...parsed.options,
    noEmit: true,
    skipLibCheck: true,
  });

  if (!webFiles.some(file => file.replaceAll("\\", "/").endsWith("/dashboard/channel-history-book.ts"))) {
    throw new Error("HistoryBook owner missing from web check");
  }

  const hubBoundaryFiles = [
    path.join(rootDir, "packages/hub/src/channel-block-do-host.ts"),
    path.join(rootDir, "packages/hub/src/channel-block-session.ts"),
    path.join(rootDir, "packages/hub/src/channel-document-adapter.ts"),
  ].filter((file) => fs.existsSync(file));
  // `analyzeUnidirectionalEditorHubBoundaries` performs pure AST checks without
  // the TypeChecker, so parsing only those 3 files avoids loading 1,400+ Hub
  // program modules and lib declarations.
  const hubBoundarySourceFiles = new Map();
  for (const file of hubBoundaryFiles) {
    hubBoundarySourceFiles.set(
      file,
      ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.ES2022, true),
    );
  }
  const hubAstProgram = {
    getSourceFile: (filePath) => hubBoundarySourceFiles.get(filePath),
  };
  const depsCollector = depsOutPath ? new Set() : null;
  const importRootsCollector = depsOutPath ? new Set() : null;
  const importRootExportsCollector = depsOutPath ? new Map() : null;
  if (depsCollector && importRootsCollector && importRootExportsCollector) {
    for (const file of productionFiles) {
      if (EDITOR_HUB_BOUNDARY_BASENAMES.has(path.basename(file))) depsCollector.add(file);
    }
    for (const file of [
      path.join(rootDir, "apps/web/src/components/dashboard/channel-history-book.ts"),
      path.join(rootDir, "apps/web/src/components/dashboard/channel-block-stream-store.ts"),
      path.join(rootDir, "apps/web/src/components/dashboard/channel-history-input.ts"),
      path.join(rootDir, "apps/web/src/lib/relay-v2/product-tail-cache.ts"),
    ]) {
      if (fs.existsSync(file)) {
        depsCollector.add(file);
        importRootsCollector.add(file);
        importRootExportsCollector.set(file, null);
      }
    }
  }
  const purityViolations = analyzePurity(program, pureFiles, depsCollector);
  const ifcViolations = analyzeUnidirectionalIfc(
    program,
    productionFiles,
    depsCollector,
    importRootsCollector,
    importRootExportsCollector,
  );
  const webBoundaryViolations = analyzeUnidirectionalEditorHubBoundaries(program, productionFiles);
  const hubBoundaryViolations = analyzeUnidirectionalEditorHubBoundaries(hubAstProgram, hubBoundaryFiles);
  const all = [...purityViolations, ...ifcViolations, ...webBoundaryViolations, ...hubBoundaryViolations];

  if (all.length > 0) {
    console.error(`Unidirectional IFC / Purity gate failed (${all.length} violation(s)):`);
    for (const v of all) {
      console.error(`  [${v.code}] ${path.relative(rootDir, v.file)}:${v.line} — ${v.message}`);
    }
    process.exit(1);
  }

  if (depsOutPath && depsCollector && importRootsCollector && importRootExportsCollector) {
    const toSafeRel = (file) => {
      const rel = path.relative(rootDir, path.resolve(file)).replaceAll("\\", "/");
      return !rel.startsWith("..") && !rel.includes("node_modules/") ? rel : null;
    };
    const normalizeRelList = (set) => [...new Set(
      [...set].map(toSafeRel).filter(Boolean),
    )].sort();
    const watchedFiles = normalizeRelList(depsCollector);
    const importRoots = normalizeRelList(importRootsCollector);
    const importRootExports = {};
    for (const rel of importRoots) {
      let merged = undefined;
      for (const [absFile, names] of importRootExportsCollector.entries()) {
        if (toSafeRel(absFile) !== rel) continue;
        if (names === null) {
          merged = null;
          break;
        }
        if (merged === undefined) merged = new Set(names);
        else for (const n of names) merged.add(n);
      }
      importRootExports[rel] = merged === null || merged === undefined ? "*" : [...merged].sort();
    }
    fs.mkdirSync(path.dirname(depsOutPath), { recursive: true });
    fs.writeFileSync(
      depsOutPath,
      `${JSON.stringify({ watchedFiles, importRoots, importRootExports }, null, 2)}\n`,
    );
  }

  console.log(
    `OK: Default-Deny Unidirectional IFC + Purity gate passed (${pureFiles.length} @xmatrix-pure module(s), ${productionFiles.length} production Web dashboard/document/pages module(s) + ${hubBoundaryFiles.length} Hub boundary module(s) scanned).`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const depsIdx = process.argv.indexOf("--deps-out");
  const depsOutPath = depsIdx >= 0 && depsIdx + 1 < process.argv.length ? process.argv[depsIdx + 1] : null;
  runRepoCheck({ depsOutPath });
}
