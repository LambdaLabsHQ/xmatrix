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
import { checkHistoryBookPorts, checkStreamStorePorts } from "./check-history-book-ports.mjs";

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

const DOWNSTREAM_TYPE_RE = /\b(?:ReadOnlyProjection|DownstreamRead|DownstreamProjection|HistorySnapshot|WarmupMessage|WarmupPage|StreamPreview|BlockStreamEntry|EphemeralRemoteEditDraft|PersistenceAck|RuntimeMetadata|RuntimeProjection|IndexedDBCache|CompletionMenuState|ReadOnlyEditorProjection)\b/u;
const DOWNSTREAM_LEVEL_RE = /__ifcLevel["']?\s*:\s*["']L[01]["']/u;

const WRITE_CAPABILITY_TYPE_RE = /\b(?:EditorView|WriteCapability|BodyWritePort|AuthorityWritePort)\b/u;
const PROSEMIRROR_TX_TYPE_RE = /\b(?:Transaction|Transform)\b/u;
const YJS_DOC_TYPE_RE = /\b(?:XmlFragment|XmlText|YText|YXmlFragment)\b/u;

// ProseMirror Transaction-only mutation methods (MUST have Transaction/Transform receiver type — NOT String.prototype.replace!)
const PROSEMIRROR_TX_METHODS = new Set([
  "insertText", "replaceWith", "replace", "replaceRange", "replaceRangeWith", "deleteRange", "delete",
]);

// Domain authority/body write port methods (always write capabilities regardless of receiver name)
const DOMAIN_WRITE_METHODS = new Set([
  "commitBlock", "editMessage", "updateMessageBody",
  "patchMessage", "applyExternalDraft", "submitBodyWrite", "writeBody",
  "setBody", "replaceBody", "writeShardFragment", "applyUpdate",
]);

const WRITE_CAPABILITY_FUNCTIONS = new Set([
  "writeShardFragment", "commitBlock", "editMessage", "updateMessageBody",
  "patchMessage", "applyExternalDraft", "submitBodyWrite", "writeBody",
  "setBody", "replaceBody", "applyUpdate", "applyExternalDraftRef",
]);

// Unidirectional monotonic stream-projection hooks whose subscription/input MUST NOT
// be conditionally gated or severed by local UI edit/click state (e.g. `!liveEditActive ? id : undefined`).
const UNCONDITIONAL_STREAM_PROJECTION_HOOKS = new Set([
  "useBlockStreamEntry",
  "useBlockLocalCommit",
  "useSmoothStreamState",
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

function collectBindingSymbols(checker, nameNode, out) {
  if (ts.isIdentifier(nameNode)) {
    const sym = resolveSymbol(checker, nameNode);
    if (sym) out.push(sym);
  } else if (ts.isObjectBindingPattern(nameNode) || ts.isArrayBindingPattern(nameNode)) {
    for (const el of nameNode.elements) {
      if (ts.isBindingElement(el)) collectBindingSymbols(checker, el.name, out);
    }
  }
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
    (sf) => sf.fileName.includes("packages/core-mbt/") || sf.fileName.includes("@xmatrix/core-mbt"),
  );
}

// ============================================================================
// 1. Default-Deny Transitive Purity & Deep Immutability Checker
// ============================================================================

export function analyzePurity(program, targetFilePaths) {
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

      // 4. Default-Deny `new X(...)`: ONLY `new Map(...)`, `new Set(...)`, `new RegExp(...)` are allowed
      if (ts.isNewExpression(node)) {
        const ctor = ts.isIdentifier(node.expression) ? node.expression.text : node.expression.getText(sf);
        if (ctor !== "Map" && ctor !== "Set" && ctor !== "RegExp") {
          recordDirect(fn, sf, {
            line: getLine(sf, node),
            message: `Impure constructor 'new ${ctor}(...)' is forbidden in pure code`,
          });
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

export function analyzeUnidirectionalIfc(program, targetFilePaths) {
  const checker = program.getTypeChecker();
  const targetSet = new Set(targetFilePaths.map((p) => path.resolve(p)));
  const allSourceFiles = program
    .getSourceFiles()
    .filter((sf) => !sf.isDeclarationFile && targetSet.has(path.resolve(sf.fileName)));

  // Memoize expensive TypeChecker lookups per Type & per AST node (50x speedup on whole-directory TSX scans).
  const typeDownstreamCache = new WeakMap();
  const nodeDownstreamCache = new WeakMap();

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
    if (!expr || seen.has(expr)) return [];
    seen.add(expr);
    if (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr) || ts.isNonNullExpression(expr)) {
      return resolveCalleeFunctions(expr.expression, seen);
    }
    if (ts.isArrowFunction(expr) || ts.isFunctionExpression(expr)) {
      return [expr];
    }
    if (ts.isConditionalExpression(expr)) {
      return [...new Set([
        ...resolveCalleeFunctions(expr.whenTrue, seen),
        ...resolveCalleeFunctions(expr.whenFalse, seen),
      ])];
    }
    if (ts.isCallExpression(expr) && ts.isPropertyAccessExpression(expr.expression) && expr.expression.name.text === "bind") {
      return resolveCalleeFunctions(expr.expression.expression, seen);
    }
    const out = [];
    const sym = resolveSymbol(checker, expr);
    const direct = getFunctionDeclFromSymbol(sym);
    if (direct) out.push(direct);
    if (sym && assignedFns.has(sym)) {
      for (const fn of assignedFns.get(sym)) {
        if (!out.includes(fn)) out.push(fn);
      }
    }
    return out;
  }

  function isDownstreamType(node) {
    if (nodeDownstreamCache.has(node)) return nodeDownstreamCache.get(node);
    let result = null;
    try {
      const t = checker.getTypeAtLocation(node);
      if (t) {
        if (typeDownstreamCache.has(t)) {
          result = typeDownstreamCache.get(t);
        } else {
          const symName = t.getSymbol?.()?.getName?.() ?? t.aliasSymbol?.getName?.();
          if (symName && DOWNSTREAM_TYPE_RE.test(symName)) {
            result = `downstream type '${symName}'`;
          } else {
            const str = checker.typeToString(t);
            if (DOWNSTREAM_TYPE_RE.test(str) || DOWNSTREAM_LEVEL_RE.test(str)) {
              result = `downstream type '${str}'`;
            }
          }
          typeDownstreamCache.set(t, result);
        }
      }
    } catch {
      // ignore
    }
    nodeDownstreamCache.set(node, result);
    return result;
  }

  function receiverTypeMatches(node, re) {
    let cur = node;
    while (cur) {
      try {
        const t = checker.getTypeAtLocation(cur);
        if (t) {
          const symName = t.getSymbol?.()?.getName?.() ?? t.aliasSymbol?.getName?.() ?? "";
          if (symName && re.test(symName)) return true;
          if (re.test(checker.typeToString(t))) return true;
        }
      } catch {
        // continue unwrapping casts
      }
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

  function isCallableWriteCap(node, seen = new Set()) {
    if (!node || seen.has(node)) return null;
    seen.add(node);
    if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node) || ts.isSatisfiesExpression(node)) {
      return isCallableWriteCap(node.expression, seen);
    }
    if (ts.isIdentifier(node)) {
      if (WRITE_CAPABILITY_FUNCTIONS.has(node.text)) return `${node.text}()`;
      const sym = resolveSymbol(checker, node);
      if (sym && writeCapSymbols.has(sym)) return writeCapSymbols.get(sym);
      return null;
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
      const sym = resolveSymbol(checker, node);
      if (sym && writeCapSymbols.has(sym)) return writeCapSymbols.get(sym);
      return null;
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
      for (const fn of resolveCalleeFunctions(node.expression)) {
        if (writeCapReturns.has(fn)) return writeCapReturns.get(fn);
      }
    }
    return null;
  }

  function exprWriteCapability(node, seen = new Set()) {
    if (!node || seen.has(node)) return null;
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

  function computeParametricSummaries() {
    for (const sf of allSourceFiles) {
      function scanFn(node) {
        if (
          ts.isFunctionDeclaration(node)
          || ts.isFunctionExpression(node)
          || ts.isArrowFunction(node)
          || ts.isMethodDeclaration(node)
        ) {
          const paramSymToIdx = new Map();
          node.parameters.forEach((p, idx) => {
            const syms = [];
            collectBindingSymbols(checker, p.name, syms);
            for (const s of syms) paramSymToIdx.set(s, idx);
          });
          if (paramSymToIdx.size > 0 && node.body) {
            // Track which local symbols derive from which parameter indices inside this function body
            const localParamDeps = new Map(); // ts.Symbol -> Set<paramIndex>
            for (const [s, idx] of paramSymToIdx.entries()) {
              localParamDeps.set(s, new Set([idx]));
            }
            const exprParamDeps = (e) => {
              const deps = new Set();
              if (!e) return deps;
              const walkDeps = (n) => {
                if (ts.isIdentifier(n)) {
                  const s = resolveSymbol(checker, n);
                  if (s && localParamDeps.has(s)) {
                    for (const idx of localParamDeps.get(s)) deps.add(idx);
                  }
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
              if (ts.isVariableDeclaration(n) && n.initializer) {
                const d = exprParamDeps(n.initializer);
                if (d.size > 0) {
                  const syms = [];
                  collectBindingSymbols(checker, n.name, syms);
                  for (const s of syms) localParamDeps.set(s, d);
                }
              }
              if (ts.isReturnStatement(n) && n.expression) {
                for (const idx of exprParamDeps(n.expression)) retSet.add(idx);
              }
              if (ts.isCallExpression(n)) {
                const cap = isCallableWriteCap(n.expression);
                if (cap) {
                  for (const a of n.arguments) {
                    for (const idx of exprParamDeps(a)) sinkMap.set(idx, cap);
                  }
                }
              }
              if (n !== node && ts.isFunctionLike(n)) return;
              ts.forEachChild(n, walkBody);
            };
            if (ts.isArrowFunction(node) && !ts.isBlock(node.body)) {
              for (const idx of exprParamDeps(node.body)) retSet.add(idx);
              if (ts.isCallExpression(node.body)) {
                const cap = isCallableWriteCap(node.body.expression);
                if (cap) {
                  for (const a of node.body.arguments) {
                    for (const idx of exprParamDeps(a)) sinkMap.set(idx, cap);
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
        ts.forEachChild(node, scanFn);
      }
      scanFn(sf);
    }
  }
  computeParametricSummaries();

  function exprTaint(node) {
    if (!node) return null;
    if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node) || ts.isSatisfiesExpression(node)) {
      return exprTaint(node.expression);
    }
    if (ts.isIdentifier(node)) {
      const sym = resolveSymbol(checker, node);
      if (sym && taintedSymbols.has(sym)) return taintedSymbols.get(sym);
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
      for (const calleeFn of resolveCalleeFunctions(node.expression)) {
        // Context-sensitive return taint: only propagate if an arg at THIS call site flows to return
        const retParams = fnParamFlowsToReturn.get(calleeFn);
        if (retParams) {
          for (const idx of retParams) {
            const arg = node.arguments[idx];
            if (arg) {
              const at = exprTaint(arg);
              if (at) return at;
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

  // Seed downstream sources AND write-capability symbols across all files
  for (const sf of allSourceFiles) {
    function seed(node) {
      if (ts.isFunctionDeclaration(node) && node.name && WRITE_CAPABILITY_FUNCTIONS.has(node.name.text)) {
        const sym = resolveSymbol(checker, node.name);
        if (sym) markWriteCap(sym, `${node.name.text}()`);
      }
      if (ts.isParameter(node) || ts.isVariableDeclaration(node)) {
        const dt = isDownstreamType(node.name) ?? (node.initializer ? isDownstreamType(node.initializer) : null);
        if (dt) {
          const syms = [];
          collectBindingSymbols(checker, node.name, syms);
          for (const sym of syms) markSymbol(sym, `${node.name.getText(sf)} (${dt})`);
        }
      }
      ts.forEachChild(node, seed);
    }
    seed(sf);
  }

  // Fixed-point propagation of:
  //   (a) downstream taint (explicit + implicit `pc` including early return!),
  //   (b) write capabilities (through aliases, destructuring, wrappers, `.bind`, returns),
  //   (c) candidate functions (`const cb = cond ? fnA : fnB`, `holder.fn = cb`),
  //   (d) transitive `fnInvokesWriteCap` (so selecting a callback that indirectly writes is caught!).
  // Fail-closed: run up to MAX_FIXED_POINT_ITERATIONS (handles 30+/100+ hop chains cleanly),
  // and if still not converged, emit a hard `FIXED_POINT_NOT_CONVERGED` error instead of passing!
  const MAX_FIXED_POINT_ITERATIONS = 512;
  let changed = true;
  let iter = 0;
  while (changed && iter < MAX_FIXED_POINT_ITERATIONS) {
    changed = false;
    iter += 1;
    for (const sf of allSourceFiles) {
      function propagateStmtList(stmts, initialPcTaint) {
        let seqPcTaint = initialPcTaint;
        for (const st of stmts) {
          propagate(st, seqPcTaint);
          // Early-return / throw / break / continue under tainted condition elevates `pc`
          // for ALL subsequent statements in the block!
          if (ts.isIfStatement(st)) {
            const condTaint = seqPcTaint ?? exprTaint(st.expression);
            if (condTaint && (branchContainsEarlyExit(st.thenStatement) || branchContainsEarlyExit(st.elseStatement))) {
              seqPcTaint = condTaint;
            }
          } else if (ts.isSwitchStatement(st)) {
            const condTaint = seqPcTaint ?? exprTaint(st.expression);
            if (condTaint && branchContainsEarlyExit(st.caseBlock)) {
              seqPcTaint = condTaint;
            }
          }
        }
      }

      function propagate(node, pcTaint) {
        if (ts.isBlock(node)) {
          propagateStmtList(node.statements, pcTaint);
          return;
        }
        if (ts.isSourceFile(node)) {
          propagateStmtList(node.statements, pcTaint);
          return;
        }
        if (ts.isCaseClause(node) || ts.isDefaultClause(node)) {
          propagateStmtList(node.statements, pcTaint);
          return;
        }

        if (ts.isVariableDeclaration(node) && node.initializer) {
          const syms = [];
          collectBindingSymbols(checker, node.name, syms);
          const t = pcTaint ?? exprTaint(node.initializer);
          if (t) {
            for (const sym of syms) {
              if (markSymbol(sym, t)) changed = true;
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
                const elSyms = [];
                collectBindingSymbols(checker, el.name, elSyms);
                for (const sym of elSyms) {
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
          const fns = resolveCalleeFunctions(node.initializer);
          if (fns.length > 0 && ts.isIdentifier(node.name)) {
            const varSym = resolveSymbol(checker, node.name);
            for (const fn of fns) {
              if (recordAssignedFn(varSym, fn)) changed = true;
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
              ? resolveSymbol(checker, stateEl.name)
              : null;
            const setterSym = setterEl && ts.isBindingElement(setterEl) && ts.isIdentifier(setterEl.name)
              ? resolveSymbol(checker, setterEl.name)
              : null;
            if (stateSym && setterSym) stateSetterToGetter.set(setterSym, stateSym);
            if (stateSym && node.initializer.arguments[0]) {
              const tInit = exprTaint(node.initializer.arguments[0]);
              if (tInit && markSymbol(stateSym, tInit)) changed = true;
            }
          }
        }

        if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
          const propOrVarSym = resolveSymbol(checker, node.left);
          for (const fn of resolveCalleeFunctions(node.right)) {
            if (recordAssignedFn(propOrVarSym, fn)) changed = true;
          }
          const cap = exprWriteCapability(node.right);
          if (cap) {
            if (markWriteCap(propOrVarSym, cap)) changed = true;
            const lhsRoot = ts.isPropertyAccessExpression(node.left) ? node.left.expression : node.left;
            if (markWriteCap(resolveSymbol(checker, lhsRoot), cap)) changed = true;
          }
          const t = pcTaint ?? exprTaint(node.right);
          if (t) {
            const lhsRoot = ts.isPropertyAccessExpression(node.left) ? node.left.expression : node.left;
            const sym = resolveSymbol(checker, lhsRoot);
            if (sym && markSymbol(sym, t)) changed = true;
            if (propOrVarSym && markSymbol(propOrVarSym, t)) changed = true;
          }
        }

        if (ts.isReturnStatement(node) && node.expression) {
          const fn = getEnclosingFunction(node);
          const t = pcTaint ?? exprTaint(node.expression);
          if (fn && t && !taintedReturns.has(fn)) {
            taintedReturns.set(fn, t);
            changed = true;
          }
          const cap = exprWriteCapability(node.expression);
          if (fn && cap && !writeCapReturns.has(fn)) {
            writeCapReturns.set(fn, cap);
            changed = true;
          }
        }
        if (ts.isArrowFunction(node) && !ts.isBlock(node.body)) {
          const t = pcTaint ?? exprTaint(node.body);
          if (t && !taintedReturns.has(node)) {
            taintedReturns.set(node, t);
            changed = true;
          }
          const cap = exprWriteCapability(node.body);
          if (cap && !writeCapReturns.has(node)) {
            writeCapReturns.set(node, cap);
            changed = true;
          }
        }

        if (ts.isCallExpression(node)) {
          // Track which functions directly or transitively invoke a write capability
          const enclosing = getEnclosingFunction(node);
          const directCap = isCallableWriteCap(node.expression);
          if (enclosing && directCap && !fnInvokesWriteCap.has(enclosing)) {
            fnInvokesWriteCap.set(enclosing, directCap);
            changed = true;
          }
          for (const calleeFn of resolveCalleeFunctions(node.expression)) {
            if (enclosing && fnInvokesWriteCap.has(calleeFn) && !fnInvokesWriteCap.has(enclosing)) {
              fnInvokesWriteCap.set(enclosing, fnInvokesWriteCap.get(calleeFn));
              changed = true;
            }
          }

          // React setState(tainted) -> taint state
          if (ts.isIdentifier(node.expression)) {
            const setterSym = resolveSymbol(checker, node.expression);
            const stateSym = setterSym ? stateSetterToGetter.get(setterSym) : null;
            if (stateSym && node.arguments[0]) {
              const tVal = pcTaint ?? exprTaint(node.arguments[0]);
              if (tVal && markSymbol(stateSym, `${tVal} -> setState()`)) changed = true;
            }
          }

          // Container writes & `.then`/`.forEach`/`.map`
          if (ts.isPropertyAccessExpression(node.expression)) {
            const method = node.expression.name.text;
            if (method === "push" || method === "unshift" || method === "set" || method === "add") {
              for (const arg of node.arguments) {
                const tArg = pcTaint ?? exprTaint(arg);
                if (tArg) {
                  const recvSym = resolveSymbol(checker, node.expression.expression);
                  if (recvSym && markSymbol(recvSym, `${tArg} -> .${method}()`)) changed = true;
                }
              }
            }
            const recvTaint = exprTaint(node.expression.expression);
            if (recvTaint && ["then", "forEach", "map", "flatMap", "filter"].includes(method)) {
              const cbArg = node.arguments[0];
              for (const cbFn of cbArg ? resolveCalleeFunctions(cbArg) : []) {
                if (cbFn.parameters[0]) {
                  const syms = [];
                  collectBindingSymbols(checker, cbFn.parameters[0].name, syms);
                  for (const sym of syms) {
                    if (markSymbol(sym, `${recvTaint} -> .${method}()`)) changed = true;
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
          for (const calleeFn of resolveCalleeFunctions(node.expression)) {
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
                      const syms = [];
                      collectBindingSymbols(checker, el.name, syms);
                      for (const sym of syms) {
                        if (markSymbol(sym, `${pt} -> param '${propKey}'`)) changed = true;
                      }
                    }
                  }
                } else {
                  const t = pcTaint ?? exprTaint(arg);
                  if (t) {
                    const syms = [];
                    collectBindingSymbols(checker, param.name, syms);
                    for (const sym of syms) {
                      if (markSymbol(sym, `${t} -> param '${param.name.getText()}'`)) changed = true;
                    }
                  }
                }
              }
              const cap = exprWriteCapability(arg);
              if (cap) {
                const syms = [];
                collectBindingSymbols(checker, param.name, syms);
                for (const sym of syms) {
                  if (markWriteCap(sym, cap)) changed = true;
                }
              }
              const cbFns = resolveCalleeFunctions(arg);
              if (cbFns.length > 0 && ts.isIdentifier(param.name)) {
                const paramSym = resolveSymbol(checker, param.name);
                if (paramSym && calleeFn.body) {
                  const scanInvocations = (n) => {
                    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && resolveSymbol(checker, n.expression) === paramSym) {
                      n.arguments.forEach((callArg, cIdx) => {
                        const ct = exprTaint(callArg);
                        if (ct) {
                          for (const cbFn of cbFns) {
                            if (cbFn.parameters[cIdx]) {
                              const syms = [];
                              collectBindingSymbols(checker, cbFn.parameters[cIdx].name, syms);
                              for (const sym of syms) {
                                if (markSymbol(sym, `${ct} -> callback`)) changed = true;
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
          propagate(node.expression, pcTaint);
          propagate(node.thenStatement, condTaint);
          if (node.elseStatement) propagate(node.elseStatement, condTaint);
          return;
        }
        if (ts.isConditionalExpression(node)) {
          const condTaint = pcTaint ?? exprTaint(node.condition);
          propagate(node.condition, pcTaint);
          propagate(node.whenTrue, condTaint);
          propagate(node.whenFalse, condTaint);
          return;
        }
        if (ts.isSwitchStatement(node)) {
          const condTaint = pcTaint ?? exprTaint(node.expression);
          propagate(node.expression, pcTaint);
          propagate(node.caseBlock, condTaint);
          return;
        }
        if (ts.isWhileStatement(node) || ts.isDoStatement(node)) {
          const condTaint = pcTaint ?? exprTaint(node.expression);
          propagate(node.expression, pcTaint);
          propagate(node.statement, condTaint);
          return;
        }
        if (ts.isForStatement(node)) {
          if (node.initializer) propagate(node.initializer, pcTaint);
          const condTaint = pcTaint ?? (node.condition ? exprTaint(node.condition) : null);
          if (node.condition) propagate(node.condition, pcTaint);
          if (node.incrementor) propagate(node.incrementor, condTaint);
          propagate(node.statement, condTaint);
          return;
        }
        if (ts.isForOfStatement(node) || ts.isForInStatement(node)) {
          const iterTaint = pcTaint ?? exprTaint(node.expression);
          propagate(node.expression, pcTaint);
          if (iterTaint) {
            if (ts.isVariableDeclarationList(node.initializer)) {
              for (const d of node.initializer.declarations) {
                const syms = [];
                collectBindingSymbols(checker, d.name, syms);
                for (const sym of syms) {
                  if (markSymbol(sym, `${iterTaint} -> loop item`)) changed = true;
                }
              }
            } else if (ts.isIdentifier(node.initializer)) {
              const sym = resolveSymbol(checker, node.initializer);
              if (sym && markSymbol(sym, `${iterTaint} -> loop item`)) changed = true;
            }
          }
          propagate(node.statement, iterTaint);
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
          propagate(node.left, pcTaint);
          propagate(node.right, leftTaint);
          return;
        }

        ts.forEachChild(node, (child) => propagate(child, pcTaint));
      }

      propagate(sf, null);
    }
  }

  // Final pass: flag ANY explicit OR implicit flow (including early-return `pc`,
  // aliased write capabilities, bracket calls, downstream-selected callbacks passed to helpers,
  // and fail-closed non-convergence!)
  const violations = [
    ...checkHistoryBookPorts(program),
    ...checkStreamStorePorts(program),
  ];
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

  for (const sf of allSourceFiles) {
    if (!targetSet.has(path.resolve(sf.fileName))) continue;

    function checkStmtList(stmts, initialPcTaint) {
      let seqPcTaint = initialPcTaint;
      for (const st of stmts) {
        checkSinks(st, seqPcTaint);
        if (ts.isIfStatement(st)) {
          const condTaint = seqPcTaint ?? exprTaint(st.expression);
          if (condTaint && (branchContainsEarlyExit(st.thenStatement) || branchContainsEarlyExit(st.elseStatement))) {
            seqPcTaint = condTaint;
          }
        } else if (ts.isSwitchStatement(st)) {
          const condTaint = seqPcTaint ?? exprTaint(st.expression);
          if (condTaint && branchContainsEarlyExit(st.caseBlock)) {
            seqPcTaint = condTaint;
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

    // 4. Unidirectional stream-projection non-cutoff gate:
    //    `useBlockStreamEntry`, `useBlockLocalCommit`, and `useSmoothStreamState`
    //    must ALWAYS subscribe unconditionally — local UI edit/click state MUST NEVER
    //    conditionally blank or detach the monotonic `DO -> Store -> Row` read stream.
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
        const sym = resolveSymbol(checker, node);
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
            && resolveSymbol(checker, n.left) === sym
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
    purityViolations: options.checkPurity === false ? [] : analyzePurity(program, purityTargets),
    ifcViolations: options.checkIfc === false ? [] : analyzeUnidirectionalIfc(program, ifcTargets),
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

function runRepoCheck() {
  const scanDirs = [
    path.join(rootDir, "apps/web/src/components/dashboard"),
    path.join(rootDir, "apps/web/src/components/document"),
    path.join(rootDir, "apps/web/src/components/pages"),
  ];
  const productionFiles = [];
  for (const dir of scanDirs) walkTsFiles(dir, productionFiles);

  // Pure modules are discovered automatically by `@xmatrix-pure` pragma.
  const pureFiles = productionFiles.filter((file) => {
    const head = fs.readFileSync(file, "utf8").slice(0, 256);
    return /\/\/\s*@xmatrix-pure\b/u.test(head);
  });

  const webTsConfigPath = path.join(rootDir, "apps/web/tsconfig.json");
  const parsed = ts.parseJsonConfigFileContent(
    ts.readConfigFile(webTsConfigPath, ts.sys.readFile).config,
    ts.sys,
    path.dirname(webTsConfigPath),
  );
  // Include adapters outside the editor directories in the HistoryBook port check.
  const webFiles = [];
  walkTsFiles(path.join(rootDir, "apps/web/src"), webFiles);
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
  const hubProgram = ts.createProgram(hubBoundaryFiles, {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    noEmit: true,
    skipLibCheck: true,
  });
  const purityViolations = analyzePurity(program, pureFiles);
  const ifcViolations = analyzeUnidirectionalIfc(program, productionFiles);
  const webBoundaryViolations = analyzeUnidirectionalEditorHubBoundaries(program, productionFiles);
  const hubBoundaryViolations = analyzeUnidirectionalEditorHubBoundaries(hubProgram, hubBoundaryFiles);
  const all = [...purityViolations, ...ifcViolations, ...webBoundaryViolations, ...hubBoundaryViolations];

  if (all.length > 0) {
    console.error(`Unidirectional IFC / Purity gate failed (${all.length} violation(s)):`);
    for (const v of all) {
      console.error(`  [${v.code}] ${path.relative(rootDir, v.file)}:${v.line} — ${v.message}`);
    }
    process.exit(1);
  }

  console.log(
    `OK: Default-Deny Unidirectional IFC + Purity gate passed (${pureFiles.length} @xmatrix-pure module(s), ${productionFiles.length} production Web dashboard/document/pages module(s) + ${hubBoundaryFiles.length} Hub boundary module(s) scanned).`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runRepoCheck();
}
