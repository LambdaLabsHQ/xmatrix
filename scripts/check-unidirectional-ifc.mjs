#!/usr/bin/env node
/**
 * Default-Deny Static Purity + Unidirectional Information-Flow Control (IFC) Gate
 * (`scripts/check-unidirectional-ifc.mjs`).
 *
 * Thin TypeScript Compiler API (`typescript` AST + TypeChecker) extractor shell;
 * default-deny purity rules & transitive call-graph solver, IFC fixed-point
 * taint/capability/early-return/callback solver, 8 Editor/Hub structural
 * boundary verifiers, and reverse-import file selection run in
 * `scripts/mbt/ci_and_gates_core`.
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
import {
  uifcCheckIsStaticWriteMethod,
  uifcCheckIsWriteCapFn,
  uifcClassifyWriteCapMethod,
  uifcEvaluateEditorHubBoundariesJson,
  uifcEvaluatePurityJson,
  uifcSelectWebProgramFiles,
  uifcSolveIfcDataflowJson,
} from "./generated/scripts_bundle.js";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const DOWNSTREAM_TYPE_RE = /\b(?:ReadOnlyProjection|DownstreamRead|DownstreamProjection|HistorySnapshot|WarmupMessage|WarmupPage|StreamPreview|BlockStreamEntry|EphemeralRemoteEditDraft|PersistenceAck|RuntimeMetadata|RuntimeProjection|IndexedDBCache|CompletionMenuState|ReadOnlyEditorProjection)\b/u;
const DOWNSTREAM_LEVEL_RE = /__ifcLevel["']?\s*:\s*["']L[01]["']/u;
export const WRITE_CAPABILITY_TYPE_RE = /\b(?:EditorView|WriteCapability|BodyWritePort|AuthorityWritePort)\b/u;
export const PROSEMIRROR_TX_TYPE_RE = /\b(?:Transaction|Transform)\b/u;
export const YJS_DOC_TYPE_RE = /\b(?:XmlFragment|XmlText|YText|YXmlFragment)\b/u;
const PROSEMIRROR_TX_METHODS = new Set(["insertText", "replaceWith", "replace", "replaceRange", "replaceRangeWith", "deleteRange", "delete"]);
export const DOMAIN_WRITE_METHODS = new Set([
  "commitBlock", "editMessage", "updateMessageBody", "patchMessage", "applyExternalDraft",
  "submitBodyWrite", "writeBody", "setBody", "replaceBody", "writeShardFragment", "applyUpdate",
]);
export const WRITE_CAPABILITY_FUNCTIONS = new Set([...DOMAIN_WRITE_METHODS, "applyExternalDraftRef"]);
export const UNCONDITIONAL_STREAM_PROJECTION_HOOKS = new Set(["useBlockStreamEntry", "useBlockLocalCommit", "useSmoothStreamState"]);
export const EDITOR_HUB_BOUNDARY_BASENAMES = new Set([
  "use-flow-selection-delete.ts", "use-channel-block-yjs-pool.ts", "channel-block-do-host.ts",
  "channel-block-session.ts", "channel-open-bundle-cache.ts", "use-workspace-shell-tail-cache.ts",
  "workspace-admin-views.tsx", "channel-document-adapter.ts",
]);

const STATIC_GLOBAL_NAMES = new Set(["Math", "Object", "Array", "Number"]);
const STATIC_WRITE_CAP_TEXT_RE = /\b(?:commitBlock|editMessage|updateMessageBody|patchMessage|applyExternalDraft|applyExternalDraftRef|submitBodyWrite|writeBody|setBody|replaceBody|writeShardFragment|applyUpdate|dispatch|insertText|replaceWith|replace|replaceRange|replaceRangeWith|deleteRange|delete|insert)\b/u;
const OUTSIDE_EDITOR_SEED_RE = /\/\/\s*@xmatrix-pure\b|\bdeclare\s+(?:global|module)\b|\bimport\s*\(|\brequire\s*\(|__ifcLevel|channel-history-(?:book|input)|channel-block-stream-store|product-tail-cache/u;
const PASS_THROUGH_CALL_RE = /^(?:JSON\.stringify|JSON\.parse|Promise\.resolve|Object\.values|Object\.entries|Array\.from)$/u;
const PASS_THROUGH_ID_RE = /^(?:String|Number|Boolean)$/u;
const SAFE_NON_DOWNSTREAM_TYPE_NAMES = new Set([
  "Array", "ReadonlyArray", "Set", "ReadonlySet", "Map", "ReadonlyMap",
  "WeakSet", "WeakMap", "Promise", "RegExp", "Date", "URL", "URLSearchParams",
  "Error", "TypeError", "RangeError", "AbortController", "AbortSignal",
  "Headers", "Request", "Response", "FormData", "Blob", "File",
  "HTMLElement", "HTMLDivElement", "HTMLInputElement", "HTMLTextAreaElement",
  "HTMLButtonElement", "HTMLSpanElement", "HTMLAnchorElement", "HTMLImageElement",
  "Element", "Node", "Event", "MouseEvent", "KeyboardEvent", "ClipboardEvent",
  "FocusEvent", "PointerEvent", "InputEvent", "TouchEvent", "WheelEvent",
  "RefObject", "MutableRefObject", "CSSProperties", "ReactElement", "ReactNode",
]);
const NON_NARROWABLE_UNSAFE_TYPE_FLAGS =
  ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.TypeParameter |
  ts.TypeFlags.NonPrimitive | ts.TypeFlags.Index | ts.TypeFlags.IndexedAccess |
  ts.TypeFlags.Conditional | ts.TypeFlags.Substitution;
const STRICT_PRIMITIVE_TYPE_FLAGS =
  ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike | ts.TypeFlags.BooleanLike |
  ts.TypeFlags.Undefined | ts.TypeFlags.Null | ts.TypeFlags.Void |
  ts.TypeFlags.Never | ts.TypeFlags.ESSymbolLike | ts.TypeFlags.BigIntLike;

const getLine = (sf, node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
const isFnNode = (n) => ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isArrowFunction(n) || ts.isMethodDeclaration(n);

function getEnclosingFunction(node) {
  for (let cur = node.parent; cur; cur = cur.parent) {
    if (isFnNode(cur)) return cur;
  }
  return null;
}

function functionLabel(fn, sf) {
  if (fn.name && ts.isIdentifier(fn.name)) return fn.name.text;
  if (fn.parent && (ts.isVariableDeclaration(fn.parent) || ts.isPropertyAssignment(fn.parent)) && ts.isIdentifier(fn.parent.name)) {
    return fn.parent.name.text;
  }
  return `<anonymous@${getLine(sf, fn)}>`;
}

function resolveSymbol(checker, node) {
  if (!node) return null;
  let sym = checker.getSymbolAtLocation(node);
  if (sym && (sym.flags & ts.SymbolFlags.Alias)) {
    try { sym = checker.getAliasedSymbol(sym); } catch { /* ignore */ }
  }
  return sym ?? null;
}

function getFunctionDeclFromSymbol(sym) {
  if (!sym) return null;
  for (const d of sym.getDeclarations?.() ?? []) {
    if (ts.isFunctionDeclaration(d) || ts.isMethodDeclaration(d)) return d;
    if ((ts.isVariableDeclaration(d) || ts.isPropertyAssignment(d)) && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) {
      return d.initializer;
    }
  }
  return null;
}

function isTypePosition(node) {
  for (let cur = node.parent; cur; cur = cur.parent) {
    if (
      ts.isTypeNode(cur) || ts.isTypeAliasDeclaration(cur) || ts.isInterfaceDeclaration(cur) ||
      ts.isTypeParameterDeclaration(cur) || ts.isImportClause(cur) || ts.isImportSpecifier(cur) ||
      ts.isExportSpecifier(cur) || ts.isPropertySignature(cur) || ts.isMethodSignature(cur)
    ) return true;
  }
  return false;
}

function isDeclarationName(node) {
  const p = node.parent;
  if (!p) return false;
  return (
    ((ts.isVariableDeclaration(p) || ts.isParameter(p) || ts.isFunctionDeclaration(p) || ts.isBindingElement(p)) && p.name === node) ||
    ((ts.isPropertyAssignment(p) || ts.isPropertyAccessExpression(p) || ts.isMethodDeclaration(p)) && p.name === node) ||
    (ts.isLabeledStatement(p) && p.label === node)
  );
}

const symbolMatchesSf = (sym, pred) => Boolean(sym && (sym.getDeclarations?.() ?? []).some((d) => { const sf = d.getSourceFile(); return Boolean(sf && pred(sf)); }));
const isSymbolDeclaredInUserCode = (sym) => symbolMatchesSf(sym, (sf) => !sf.isDeclarationFile);
const isSymbolFromPurePackage = (sym) => symbolMatchesSf(sym, (sf) =>
  sf.fileName.includes("packages/core-mbt/") || sf.fileName.includes("@xmatrix/core-mbt") || sf.fileName.includes("apps/web/src/generated/"));

// ============================================================================
// 1. Default-Deny Transitive Purity Checker (AST Extractor -> MoonBit Solver)
// ============================================================================

export function analyzePurity(program, targetFilePaths, depsCollector) {
  const checker = program.getTypeChecker();
  const targetSet = new Set(targetFilePaths.map((p) => path.resolve(p)));
  const reachable = new Set(targetSet);
  const queue = [...targetSet];
  while (queue.length > 0) {
    const sf = program.getSourceFile(queue.pop());
    if (!sf || sf.isDeclarationFile) continue;
    for (const stmt of sf.statements) {
      const spec = (ts.isImportDeclaration(stmt) || ts.isExportDeclaration(stmt)) && stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier) ? stmt.moduleSpecifier : null;
      if (!spec) continue;
      const modFile = resolveSymbol(checker, spec)?.valueDeclaration?.getSourceFile?.()?.fileName;
      if (modFile && !modFile.endsWith(".d.ts") && !reachable.has(path.resolve(modFile))) {
        reachable.add(path.resolve(modFile));
        queue.push(path.resolve(modFile));
      }
    }
  }
  if (depsCollector) for (const f of reachable) depsCollector.add(f);

  const fnIds = new Map();
  const fnMeta = [];
  const events = [];
  const callEdges = [];
  const getFnId = (fn, sf) => {
    if (!fn) return -1;
    let id = fnIds.get(fn);
    if (id === undefined) {
      id = fnMeta.length;
      fnIds.set(fn, id);
      const fnSf = fn.getSourceFile?.() ?? sf;
      fnMeta.push({ id, label: functionLabel(fn, fnSf), file: path.resolve(fnSf.fileName), line: getLine(fnSf, fn) });
    }
    return id;
  };

  for (const sf of program.getSourceFiles()) {
    if (sf.isDeclarationFile || !reachable.has(path.resolve(sf.fileName))) continue;
    const absFile = path.resolve(sf.fileName);
    const isTarget = targetSet.has(absFile);

    function visit(node) {
      const fn = getEnclosingFunction(node);
      const fnId = getFnId(fn, sf);
      if (isFnNode(node)) getFnId(node, sf);

      if (ts.isVariableDeclarationList(node)) {
        const isConst = Boolean(node.flags & ts.NodeFlags.Const);
        const isLet = Boolean(node.flags & ts.NodeFlags.Let);
        if (!isConst && !isLet) events.push({ kind: "var", fnId, file: absFile, line: getLine(sf, node) });
        else if (isTarget && isLet) events.push({ kind: "let", fnId, file: absFile, line: getLine(sf, node) });
      }
      if (ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment) {
        const kind = (ts.isPropertyAccessExpression(node.left) || ts.isElementAccessExpression(node.left)) ? "assign-prop" : "assign-var";
        events.push({ kind, fnId, file: absFile, line: getLine(sf, node), text: node.left.getText(sf) });
      }
      if ((ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) && (node.operator === ts.SyntaxKind.PlusPlusToken || node.operator === ts.SyntaxKind.MinusMinusToken)) {
        events.push({ kind: "unary-mut", fnId, file: absFile, line: getLine(sf, node), text: node.operand.getText(sf) });
      }
      if (ts.isDeleteExpression(node)) {
        events.push({ kind: "delete", fnId, file: absFile, line: getLine(sf, node), text: node.expression.getText(sf) });
      }
      if (ts.isIdentifier(node) && !isTypePosition(node) && !isDeclarationName(node)) {
        const sym = resolveSymbol(checker, node);
        if (!isSymbolDeclaredInUserCode(sym) && !isSymbolFromPurePackage(sym)) {
          const p = node.parent;
          const hasProp = ts.isPropertyAccessExpression(p) && p.expression === node;
          events.push({ kind: "global-ref", fnId, file: absFile, line: getLine(sf, node), name: node.text, hasProp, prop: hasProp ? p.name.text : "", propLine: hasProp ? getLine(sf, p) : getLine(sf, node) });
        }
      }
      if (ts.isRegularExpressionLiteral(node)) {
        events.push({ kind: "regex-lit", fnId, file: absFile, line: getLine(sf, node), text: node.text });
      }
      if (ts.isNewExpression(node)) {
        const name = ts.isIdentifier(node.expression) ? node.expression.text : node.expression.getText(sf);
        const hasFlagsArg = name === "RegExp" && Boolean(node.arguments && node.arguments.length >= 2);
        const flagsArg = hasFlagsArg ? node.arguments[1] : null;
        const isStaticFlags = Boolean(flagsArg && (ts.isStringLiteral(flagsArg) || ts.isNoSubstitutionTemplateLiteral(flagsArg)));
        events.push({ kind: "new-expr", fnId, file: absFile, line: getLine(sf, node), name, hasFlagsArg, isStaticFlags, flagsText: isStaticFlags ? flagsArg.text : "" });
      }
      if (ts.isPropertyAccessExpression(node)) {
        const prop = node.name.text;
        const isReflective = prop === "bind" || prop === "call" || prop === "apply";
        if (isReflective || isTarget) {
          const propType = isTarget && !isReflective ? checker.getTypeAtLocation(node) : null;
          events.push({
            kind: "prop-access", fnId, file: absFile, line: getLine(sf, node), prop,
            isCallable: Boolean(propType && propType.getCallSignatures().length > 0),
            isStaticGlobal: ts.isIdentifier(node.expression) && STATIC_GLOBAL_NAMES.has(node.expression.text),
            isUserProp: isTarget && !isReflective ? isSymbolDeclaredInUserCode(resolveSymbol(checker, node)) : false,
          });
        }
      }
      if (ts.isCallExpression(node)) {
        if (ts.isElementAccessExpression(node.expression)) {
          events.push({ kind: "computed-call", fnId, file: absFile, line: getLine(sf, node), text: node.expression.getText(sf) });
        }
        if (ts.isPropertyAccessExpression(node.expression)) {
          events.push({
            kind: "method-call", fnId, file: absFile, line: getLine(sf, node), prop: node.expression.name.text,
            isStaticGlobal: ts.isIdentifier(node.expression.expression) && STATIC_GLOBAL_NAMES.has(node.expression.expression.text),
            isUserProp: isSymbolDeclaredInUserCode(resolveSymbol(checker, node.expression)),
          });
        }
        const calleeFn = getFunctionDeclFromSymbol(resolveSymbol(checker, node.expression));
        if (fn && calleeFn && calleeFn !== fn) callEdges.push([fnId, getFnId(calleeFn, sf)]);
        for (const arg of node.arguments) {
          if (ts.isIdentifier(arg)) {
            const cbFn = getFunctionDeclFromSymbol(resolveSymbol(checker, arg));
            if (fn && cbFn && cbFn !== fn) callEdges.push([fnId, getFnId(cbFn, sf)]);
          }
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(sf);
  }
  return JSON.parse(uifcEvaluatePurityJson(JSON.stringify({ targetFiles: [...targetSet], fnMeta, events, callEdges })));
}

// ============================================================================
// 2. Capability-Propagating Unidirectional IFC (TS IR Extractor -> MoonBit Solver)
// ============================================================================

function branchContainsEarlyExit(node) {
  if (!node) return false;
  if (ts.isReturnStatement(node) || ts.isThrowStatement(node) || ts.isBreakStatement(node) || ts.isContinueStatement(node)) return true;
  if (ts.isFunctionLike(node)) return false;
  let found = false;
  ts.forEachChild(node, (c) => { if (!found && branchContainsEarlyExit(c)) found = true; });
  return found;
}

function isPrimitiveTypeNode(tn) {
  if (!tn) return false;
  switch (tn.kind) {
    case ts.SyntaxKind.StringKeyword: case ts.SyntaxKind.NumberKeyword: case ts.SyntaxKind.BooleanKeyword:
    case ts.SyntaxKind.VoidKeyword: case ts.SyntaxKind.UndefinedKeyword: case ts.SyntaxKind.NullKeyword:
    case ts.SyntaxKind.NeverKeyword: case ts.SyntaxKind.BigIntKeyword: case ts.SyntaxKind.SymbolKeyword:
    case ts.SyntaxKind.LiteralType: return true;
    case ts.SyntaxKind.ArrayType: return isPrimitiveTypeNode(tn.elementType);
    case ts.SyntaxKind.UnionType: return tn.types.every(isPrimitiveTypeNode);
    case ts.SyntaxKind.ParenthesizedType: return isPrimitiveTypeNode(tn.type);
    default: return false;
  }
}

function isNonDownstreamExprNode(node) {
  switch (node.kind) {
    case ts.SyntaxKind.StringLiteral: case ts.SyntaxKind.NumericLiteral: case ts.SyntaxKind.BigIntLiteral:
    case ts.SyntaxKind.NoSubstitutionTemplateLiteral: case ts.SyntaxKind.RegularExpressionLiteral:
    case ts.SyntaxKind.TrueKeyword: case ts.SyntaxKind.FalseKeyword: case ts.SyntaxKind.NullKeyword:
    case ts.SyntaxKind.JsxText: case ts.SyntaxKind.JsxElement: case ts.SyntaxKind.JsxSelfClosingElement:
    case ts.SyntaxKind.JsxFragment: case ts.SyntaxKind.TypeOfExpression: case ts.SyntaxKind.VoidExpression:
    case ts.SyntaxKind.ArrowFunction: case ts.SyntaxKind.FunctionExpression: return true;
    default: return false;
  }
}

function isAlwaysPrimitiveTypeExpr(node) {
  if (!node) return false;
  if (isNonDownstreamExprNode(node) || node.kind === ts.SyntaxKind.UndefinedKeyword || ts.isTemplateExpression(node)) return true;
  if (ts.isPrefixUnaryExpression(node)) {
    return node.operator === ts.SyntaxKind.ExclamationToken || node.operator === ts.SyntaxKind.PlusToken ||
      node.operator === ts.SyntaxKind.MinusToken || node.operator === ts.SyntaxKind.TildeToken;
  }
  if (ts.isBinaryExpression(node)) {
    const k = node.operatorToken.kind;
    return k >= ts.SyntaxKind.LessThanToken && k <= ts.SyntaxKind.ExclamationEqualsEqualsToken ||
      k === ts.SyntaxKind.InstanceOfKeyword || k === ts.SyntaxKind.InKeyword;
  }
  return false;
}

function isStrictlyPrimitiveType(t) {
  if (!t) return false;
  if (t.flags & STRICT_PRIMITIVE_TYPE_FLAGS) return true;
  return Boolean(t.isUnion?.() && t.types?.length > 0 && t.types.every((m) => Boolean(m.flags & STRICT_PRIMITIVE_TYPE_FLAGS)));
}

function unwrapExpr(expr) {
  let cur = expr;
  while (cur && (ts.isParenthesizedExpression(cur) || ts.isAsExpression(cur) || ts.isNonNullExpression(cur) || ts.isSatisfiesExpression(cur))) {
    cur = cur.expression;
  }
  return cur;
}

export function analyzeUnidirectionalIfc(
  program,
  targetFilePaths,
  depsCollector,
  importRootsCollector,
  importRootExportsCollector,
  options = {},
) {
  const excludeTestFiles = Boolean(options?.excludeTestFiles);
  const checker = program.getTypeChecker();
  const targetSet = new Set(targetFilePaths.map((p) => path.resolve(p)));
  const allSourceFiles = program.getSourceFiles().filter((sf) => !sf.isDeclarationFile && targetSet.has(path.resolve(sf.fileName)));

  const symCache = new WeakMap();
  const fnDeclCache = new WeakMap();
  const nodeTypeCache = new WeakMap();
  const typeDownstreamCache = new WeakMap();
  const nodeDownstreamCache = new WeakMap();
  const typeSafeNonDownstreamCache = new WeakMap();
  const symSafeNonDownstreamCache = new WeakMap();
  const receiverMatchCaches = new Map([[WRITE_CAPABILITY_TYPE_RE, new WeakMap()], [PROSEMIRROR_TX_TYPE_RE, new WeakMap()], [YJS_DOC_TYPE_RE, new WeakMap()]]);
  const exportedSymNamesCache = new WeakMap();

  const resolveSym = (n) => {
    if (!n) return null;
    if (symCache.has(n)) return symCache.get(n);
    const s = resolveSymbol(checker, n);
    symCache.set(n, s);
    return s;
  };
  const getFnDecl = (s) => {
    if (!s) return null;
    if (fnDeclCache.has(s)) return fnDeclCache.get(s);
    const f = getFunctionDeclFromSymbol(s);
    fnDeclCache.set(s, f);
    return f;
  };
  const getBindingSymbols = (nameNode, out = []) => {
    if (!nameNode) return out;
    if (ts.isIdentifier(nameNode)) { const s = resolveSym(nameNode); if (s) out.push(s); }
    else if (ts.isObjectBindingPattern(nameNode) || ts.isArrayBindingPattern(nameNode)) {
      for (const el of nameNode.elements) if (ts.isBindingElement(el)) getBindingSymbols(el.name, out);
    }
    return out;
  };
  const getNodeType = (n) => {
    if (!n) return null;
    if (nodeTypeCache.has(n)) return nodeTypeCache.get(n);
    let t = null;
    try { t = checker.getTypeAtLocation(n) ?? null; } catch { t = null; }
    nodeTypeCache.set(n, t);
    return t;
  };

  function classifyDownstreamType(t, visiting = new Set()) {
    if (!t || (t.flags & SIMPLE_TYPE_FLAGS)) return null;
    if (typeDownstreamCache.has(t)) return typeDownstreamCache.get(t);
    if (visiting.has(t)) return null;
    visiting.add(t);
    let result = null;
    try {
      const symName = t.getSymbol?.()?.getName?.();
      const aliasName = t.aliasSymbol?.getName?.();
      if (symName && DOWNSTREAM_TYPE_RE.test(symName)) result = `downstream type '${symName}'`;
      else if (aliasName && DOWNSTREAM_TYPE_RE.test(aliasName)) result = `downstream type '${aliasName}'`;
      else if (t.isUnionOrIntersection?.()) {
        for (const m of t.types) { const inner = classifyDownstreamType(m, visiting); if (inner) { result = inner; break; } }
      } else {
        const matchStr = () => {
          const str = checker.typeToString(t);
          return (DOWNSTREAM_TYPE_RE.test(str) || DOWNSTREAM_LEVEL_RE.test(str)) ? `downstream type '${str}'` : null;
        };
        if (t.getProperty?.("__ifcLevel")) result = matchStr();
        if (!result && t.aliasTypeArguments?.length) {
          for (const a of t.aliasTypeArguments) { const inner = classifyDownstreamType(a, visiting); if (inner) { result = inner; break; } }
        }
        if (!result && (t.flags & ts.TypeFlags.Object) && (t.objectFlags & ts.ObjectFlags.Reference)) {
          for (const a of checker.getTypeArguments(t)) { const inner = classifyDownstreamType(a, visiting); if (inner) { result = inner; break; } }
        }
        if (!result && !aliasName && (!symName || symName === "__type" || symName === "__object")) result = matchStr();
      }
    } catch { result = null; }
    visiting.delete(t);
    typeDownstreamCache.set(t, result);
    return result;
  }

  const isDownstreamType = (n) => {
    if (!n || isNonDownstreamExprNode(n)) return null;
    if (nodeDownstreamCache.has(n)) return nodeDownstreamCache.get(n);
    const res = classifyDownstreamType(getNodeType(n));
    nodeDownstreamCache.set(n, res);
    return res;
  };

  function isTypeDefinitelyNonDownstream(t, depth = 0) {
    if (!t || depth > 4) return false;
    if (isStrictlyPrimitiveType(t)) return true;
    if (typeSafeNonDownstreamCache.has(t)) return typeSafeNonDownstreamCache.get(t);
    let safe = false;
    if (t.flags & NON_NARROWABLE_UNSAFE_TYPE_FLAGS) {
      safe = false;
    } else if (t.isUnion?.()) {
      safe = t.types.length > 0 && t.types.every((m) => isTypeDefinitelyNonDownstream(m, depth + 1));
    } else if (t.isIntersection?.()) {
      safe = false;
    } else if (!classifyDownstreamType(t)) {
      if (t.getCallSignatures?.().length > 0 && (t.getProperties?.().length ?? 0) === 0) {
        safe = true;
      } else {
        const symName = t.getSymbol?.()?.getName?.() ?? t.aliasSymbol?.getName?.();
        if (symName && SAFE_NON_DOWNSTREAM_TYPE_NAMES.has(symName)) {
          safe = true;
          if (t.aliasTypeArguments?.length) {
            for (const a of t.aliasTypeArguments) {
              if (!isTypeDefinitelyNonDownstream(a, depth + 1)) { safe = false; break; }
            }
          }
          if (safe && (t.flags & ts.TypeFlags.Object) && (t.objectFlags & ts.ObjectFlags.Reference)) {
            for (const a of checker.getTypeArguments(t)) {
              if (!isTypeDefinitelyNonDownstream(a, depth + 1)) { safe = false; break; }
            }
          }
        }
      }
    }
    typeSafeNonDownstreamCache.set(t, safe);
    return safe;
  }

  function isSymbolDefinitelyNonDownstream(sym) {
    if (!sym) return false;
    if (symSafeNonDownstreamCache.has(sym)) return symSafeNonDownstreamCache.get(sym);
    let safe = false;
    try {
      if (sym.declarations?.length === 1 && ts.isFunctionDeclaration(sym.declarations[0])) safe = true;
      else {
        const decl = sym.valueDeclaration ?? sym.declarations?.[0];
        if (decl) {
          const declSf = decl.getSourceFile?.();
          const t = checker.getTypeOfSymbolAtLocation(sym, decl);
          if (
            declSf
            && program.isSourceFileDefaultLibrary(declSf)
            && t
            && !(t.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown))
            && !classifyDownstreamType(t)
          ) {
            safe = true;
          } else {
            safe = isTypeDefinitelyNonDownstream(t);
          }
        }
      }
    } catch { safe = false; }
    symSafeNonDownstreamCache.set(sym, safe);
    return safe;
  }

  function receiverTypeMatches(node, re) {
    const cache = receiverMatchCaches.get(re);
    let cur = node;
    while (cur) {
      if (isAlwaysPrimitiveTypeExpr(cur)) return false;
      if (ts.isIdentifier(cur) && isSymbolDefinitelyNonDownstream(resolveSym(cur))) return false;
      const t = getNodeType(cur);
      if (t && !(t.flags & SIMPLE_TYPE_FLAGS)) {
        let matched = cache.get(t);
        if (matched === undefined) {
          matched = false;
          try {
            const sn = t.getSymbol?.()?.getName?.() ?? t.aliasSymbol?.getName?.() ?? "";
            if (sn && re.test(sn)) matched = true;
            else if (t.isUnionOrIntersection?.()) {
              matched = t.types.some((m) => !(m.flags & SIMPLE_TYPE_FLAGS) && (re.test(m.getSymbol?.()?.getName?.() ?? m.aliasSymbol?.getName?.() ?? "") || re.test(checker.typeToString(m))));
            } else matched = re.test(checker.typeToString(t));
          } catch { matched = false; }
          cache.set(t, matched);
        }
        if (matched) return true;
      }
      if (ts.isParenthesizedExpression(cur) || ts.isAsExpression(cur) || ts.isSatisfiesExpression(cur) || ts.isNonNullExpression(cur) || ts.isTypeAssertionExpression(cur)) {
        cur = cur.expression;
        continue;
      }
      break;
    }
    return false;
  }

  // Symbol/Function integer ID registries shared across MoonBit solver rounds
  const symToId = new Map();
  const fnToId = new Map();
  const symFnDecls = [];
  const seenSymFnDecl = new Set();
  const getSymId = (sym) => {
    if (!sym) return -1;
    let id = symToId.get(sym);
    if (id === undefined) {
      id = symToId.size;
      symToId.set(sym, id);
      const decl = getFnDecl(sym);
      if (decl && !seenSymFnDecl.has(id)) {
        seenSymFnDecl.add(id);
        symFnDecls.push([id, getFnId(decl)]);
      }
    }
    return id;
  };
  const getFnId = (fn) => {
    if (!fn) return -1;
    let id = fnToId.get(fn);
    if (id === undefined) { id = fnToId.size; fnToId.set(fn, id); }
    return id;
  };

  function getExportedSymbolNames(sf) {
    if (exportedSymNamesCache.has(sf)) return exportedSymNamesCache.get(sf);
    const map = new Map();
    const add = (sym, name) => { if (!sym) return; if (!map.has(sym)) map.set(sym, new Set()); map.get(sym).add(name); };
    const modSym = resolveSym(sf);
    if (modSym) {
      for (const exp of checker.getExportsOfModule(modSym)) {
        add(exp, exp.getName());
        if (exp.flags & ts.SymbolFlags.Alias) { try { add(checker.getAliasedSymbol(exp), exp.getName()); } catch { /* ignore */ } }
      }
    }
    exportedSymNamesCache.set(sf, map);
    return map;
  }

  function getExportedFunctionNames(fn, sf) {
    const map = getExportedSymbolNames(sf);
    const names = new Set();
    const pull = (sym) => { const f = sym && map.get(sym); if (f) for (const n of f) names.add(n); };
    if (fn.name && ts.isIdentifier(fn.name)) pull(resolveSym(fn.name));
    if (fn.parent && ts.isVariableDeclaration(fn.parent) && ts.isIdentifier(fn.parent.name)) pull(resolveSym(fn.parent.name));
    if (names.size > 0) return names;
    for (let cur = fn; cur && cur !== sf; cur = cur.parent) {
      if ((ts.isFunctionDeclaration(cur) || ts.isClassDeclaration(cur)) && cur.name && ts.isIdentifier(cur.name)) { pull(resolveSym(cur.name)); if (names.size > 0) return names; }
      else if (ts.isVariableDeclaration(cur)) { for (const s of getBindingSymbols(cur.name)) pull(s); if (names.size > 0) return names; }
      const mods = ts.canHaveModifiers?.(cur) ? ts.getModifiers(cur) : cur.modifiers;
      if (mods?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)) return new Set(["default"]);
      if (mods?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) || ts.isExportAssignment(cur)) return null;
    }
    return new Set();
  }

  // Demand-driven worklist & importer edges
  const targetSfByFileName = new Map(allSourceFiles.map((sf) => [sf.fileName, sf]));
  const importerEntriesByFile = new Map();
  const propagatedExportsByFile = new Map();
  const recordImportRoot = (fileName, exportNames) => {
    if (importRootsCollector) importRootsCollector.add(fileName);
    if (!importRootExportsCollector) return;
    if (exportNames === null) { importRootExportsCollector.set(fileName, null); return; }
    const ex = importRootExportsCollector.get(fileName);
    if (ex === null) return;
    if (!ex) importRootExportsCollector.set(fileName, new Set(exportNames));
    else for (const n of exportNames) ex.add(n);
  };
  const extractImportedNames = (impNode) => {
    const p = impNode?.parent;
    if (!p) return null;
    if (ts.isImportDeclaration(p)) {
      const cl = p.importClause;
      if (!cl) return null;
      const names = new Set();
      if (cl.name) names.add("default");
      if (cl.namedBindings) {
        if (ts.isNamespaceImport(cl.namedBindings)) return null;
        if (ts.isNamedImports(cl.namedBindings)) for (const el of cl.namedBindings.elements) names.add((el.propertyName ?? el.name).text);
      }
      return names.size > 0 ? names : null;
    }
    if (ts.isExportDeclaration(p) && p.exportClause && ts.isNamedExports(p.exportClause)) {
      return new Set(p.exportClause.elements.map((el) => (el.propertyName ?? el.name).text));
    }
    return null;
  };
  const importerMatches = (impNames, expNames) => expNames === null || impNames === null || [...expNames].some((n) => impNames.has(n));

  const useDemandDriven = allSourceFiles.length > 20 && typeof program.getResolvedModuleFromModuleSpecifier === "function";
  const activeFiles = new Set();
  const loweredFiles = [];
  const seedTaintedSyms = [];
  const seedWriteCapSyms = [];
  const fnParamToReturn = [];
  const fnParamToSink = [];
  const seedWriteCapReturns = [];
  const seedFnInvokesWriteCap = [];
  const functionsMeta = [];
  const fileExportedSyms = {};
  const summarizedFiles = new Set();
  const summarizedFns = new Set();
  const fileHasStaticWcCache = new WeakMap();
  const getFileHasStaticWc = (sf) => {
    if (fileHasStaticWcCache.has(sf)) return fileHasStaticWcCache.get(sf);
    const hit = STATIC_WRITE_CAP_TEXT_RE.test(sf.text);
    fileHasStaticWcCache.set(sf, hit);
    return hit;
  };

  function classifyPropWriteCap(expr, propName, isBracket) {
    if (!uifcCheckIsStaticWriteMethod(propName)) return "";
    return uifcClassifyWriteCapMethod(
      propName,
      propName === "dispatch" && receiverTypeMatches(expr, WRITE_CAPABILITY_TYPE_RE),
      PROSEMIRROR_TX_METHODS.has(propName) && receiverTypeMatches(expr, PROSEMIRROR_TX_TYPE_RE),
      (propName === "insert" || propName === "delete") && receiverTypeMatches(expr, YJS_DOC_TYPE_RE),
      isBracket,
    );
  }

  function ensureSymFnSummarized(sym) {
    const fn = getFnDecl(sym);
    const csf = fn?.getSourceFile?.();
    if (csf && !csf.isDeclarationFile && targetSet.has(path.resolve(csf.fileName))) {
      summarizeFunction(fn, csf);
    }
  }

  function lowerExpr(rawNode, sf) {
    const node = unwrapExpr(rawNode);
    if (!node) return { k: "lit" };
    if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
      const fnId = registerFnMeta(node, sf);
      return ts.isBlock(node.body)
        ? { k: "fn", fnId, bodyStmt: lowerStmt(node.body, sf) }
        : { k: "fn", fnId, bodyExpr: lowerExpr(node.body, sf) };
    }
    if (isNonDownstreamExprNode(node)) return { k: "lit" };
    if (ts.isIdentifier(node)) {
      const sym = resolveSym(node);
      ensureSymFnSummarized(sym);
      const s = getSymId(sym);
      const dt = sym && isSymbolDefinitelyNonDownstream(sym) ? "" : (isDownstreamType(node) ? `${node.text} (${isDownstreamType(node)})` : "");
      const wc = uifcCheckIsWriteCapFn(node.text) ? `${node.text}()` : "";
      return { k: "id", s, ...(dt ? { dt } : {}), ...(wc ? { wc } : {}) };
    }
    if (ts.isPropertyAccessExpression(node)) {
      const m = node.name.text;
      const sym = resolveSym(node);
      ensureSymFnSummarized(sym);
      const dt = isDownstreamType(node) ?? "";
      const wc = (m === "bind" || m === "call" || m === "apply") ? "" : classifyPropWriteCap(node.expression, m, false);
      return { k: "prop", o: lowerExpr(node.expression, sf), m, s: getSymId(sym), ...(dt ? { dt } : {}), ...(wc ? { wc } : {}) };
    }
    if (ts.isElementAccessExpression(node)) {
      const arg = node.argumentExpression;
      const dt = isDownstreamType(node) ?? "";
      const wc = ts.isStringLiteral(arg) ? classifyPropWriteCap(node.expression, arg.text, true) : "";
      return { k: "elem", o: lowerExpr(node.expression, sf), a: lowerExpr(arg, sf), s: getSymId(resolveSym(node)), ...(dt ? { dt } : {}), ...(wc ? { wc } : {}) };
    }
    if (ts.isBinaryExpression(node)) {
      const k = node.operatorToken.kind;
      const op = k === ts.SyntaxKind.EqualsToken ? "=" : k === ts.SyntaxKind.AmpersandAmpersandToken ? "&&" : k === ts.SyntaxKind.BarBarToken ? "||" : k === ts.SyntaxKind.QuestionQuestionToken ? "??" : "other";
      const extra = op === "=" ? {
        lhsSym: getSymId(resolveSym(node.left)),
        lhsRootSym: getSymId(resolveSym(ts.isPropertyAccessExpression(node.left) ? node.left.expression : node.left)),
      } : {};
      return { k: "bin", op, l: lowerExpr(node.left, sf), r: lowerExpr(node.right, sf), ...extra };
    }
    if (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) return { k: "un", e: lowerExpr(node.operand, sf) };
    if (ts.isAwaitExpression(node)) return { k: "un", e: lowerExpr(node.expression, sf) };
    if (ts.isConditionalExpression(node)) return { k: "cond", c: lowerExpr(node.condition, sf), t: lowerExpr(node.whenTrue, sf), e: lowerExpr(node.whenFalse, sf) };
    if (ts.isTemplateExpression(node)) return { k: "tpl", els: node.templateSpans.map((sp) => lowerExpr(sp.expression, sf)) };
    if (ts.isObjectLiteralExpression(node)) {
      let hasSpread = false;
      const props = [];
      for (const p of node.properties) {
        if (ts.isPropertyAssignment(p)) props.push({ key: ts.isIdentifier(p.name) ? p.name.text : "", e: lowerExpr(p.initializer, sf) });
        else if (ts.isShorthandPropertyAssignment(p)) props.push({ key: p.name.text, e: lowerExpr(p.name, sf) });
        else if (ts.isSpreadAssignment(p)) { hasSpread = true; props.push({ key: "", e: lowerExpr(p.expression, sf) }); }
      }
      return { k: "obj", props, hasSpread };
    }
    if (ts.isArrayLiteralExpression(node)) {
      return { k: "arr", els: node.elements.map((el) => lowerExpr(ts.isSpreadElement(el) ? el.expression : el, sf)) };
    }
    if (ts.isCallExpression(node)) {
      ensureSymFnSummarized(resolveSym(node.expression));
      const isPassThrough =
        (ts.isPropertyAccessExpression(node.expression) && ts.isIdentifier(node.expression.expression) && PASS_THROUGH_CALL_RE.test(`${node.expression.expression.text}.${node.expression.name.text}`)) ||
        (ts.isIdentifier(node.expression) && PASS_THROUGH_ID_RE.test(node.expression.text));
      const isAlwaysPrimitiveCall =
        (ts.isIdentifier(node.expression) && PASS_THROUGH_ID_RE.test(node.expression.text))
        || (ts.isPropertyAccessExpression(node.expression) && ts.isIdentifier(node.expression.expression) && (
          node.expression.expression.text === "Math"
          || (node.expression.expression.text === "JSON" && node.expression.name.text === "stringify")
          || (node.expression.expression.text === "Date" && node.expression.name.text === "now")
          || (node.expression.expression.text === "Array" && node.expression.name.text === "isArray")
        ));
      const dt = isAlwaysPrimitiveCall ? "" : (isDownstreamType(node) ?? "");
      return {
        k: "call",
        callee: lowerExpr(node.expression, sf),
        args: node.arguments.map((a) => lowerExpr(a, sf)),
        line: getLine(sf, node),
        calleeText: node.expression.getText(sf),
        ...(dt ? { dt } : {}),
        ...(isPassThrough ? { isPassThrough: true } : {}),
      };
    }
    const dt = isDownstreamType(node) ?? "";
    return dt ? { k: "other", dt } : { k: "lit" };
  }

  function lowerVarDecl(decl, sf) {
    if (!decl.initializer) return { k: "lit" };
    const syms = getBindingSymbols(decl.name).map(getSymId).filter((x) => x >= 0);
    const out = { k: "var", syms, init: lowerExpr(decl.initializer, sf) };
    if (ts.isObjectBindingPattern(decl.name)) {
      out.isObjDestructure = true;
      const dcs = [];
      for (const el of decl.name.elements) {
        if (!ts.isBindingElement(el)) continue;
        const propKey = el.propertyName && ts.isIdentifier(el.propertyName) ? el.propertyName.text : (ts.isIdentifier(el.name) ? el.name.text : null);
        if (propKey && classifyPropWriteCap(decl.initializer, propKey, false)) {
          for (const s of getBindingSymbols(el.name)) dcs.push([getSymId(s), `.${propKey}()`]);
        }
      }
      if (dcs.length > 0) out.destructuredCaps = dcs;
    }
    if (ts.isIdentifier(decl.name)) out.varSym = getSymId(resolveSym(decl.name));
    if (ts.isArrayBindingPattern(decl.name) && ts.isCallExpression(decl.initializer) && ts.isIdentifier(decl.initializer.expression) && decl.initializer.expression.text === "useState") {
      const sEl = decl.name.elements[0];
      const setEl = decl.name.elements[1];
      const stateSym = sEl && ts.isBindingElement(sEl) && ts.isIdentifier(sEl.name) ? getSymId(resolveSym(sEl.name)) : -1;
      const setterSym = setEl && ts.isBindingElement(setEl) && ts.isIdentifier(setEl.name) ? getSymId(resolveSym(setEl.name)) : -1;
      if (stateSym >= 0 && setterSym >= 0) out.statePair = [stateSym, setterSym];
      if (stateSym >= 0 && decl.initializer.arguments[0]) {
        out.useStateSym = stateSym;
        out.useStateInit = lowerExpr(decl.initializer.arguments[0], sf);
      }
    }
    return out;
  }

  function lowerStmt(node, sf) {
    if (!node) return { k: "lit" };
    if (ts.isBlock(node) || ts.isSourceFile(node)) return { k: "block", stmts: node.statements.map((st) => lowerStmt(st, sf)) };
    if (ts.isCaseClause(node) || ts.isDefaultClause(node)) return { k: "block", stmts: node.statements.map((st) => lowerStmt(st, sf)) };
    if (ts.isVariableStatement(node)) {
      const decls = node.declarationList.declarations.map((d) => lowerVarDecl(d, sf));
      return decls.length === 1 ? decls[0] : { k: "block", stmts: decls };
    }
    if (ts.isExpressionStatement(node)) return { k: "expr", e: lowerExpr(node.expression, sf) };
    if (ts.isReturnStatement(node)) return { k: "ret", ...(node.expression ? { e: lowerExpr(node.expression, sf) } : {}) };
    if (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)) {
      const fnId = registerFnMeta(node, sf);
      return node.body ? { k: "fnDecl", fnId, body: lowerStmt(node.body, sf) } : { k: "lit" };
    }
    if (ts.isIfStatement(node)) {
      return {
        k: "if", c: lowerExpr(node.expression, sf), t: lowerStmt(node.thenStatement, sf),
        ...(node.elseStatement ? { e: lowerStmt(node.elseStatement, sf) } : {}),
        hasEarlyExit: branchContainsEarlyExit(node.thenStatement) || branchContainsEarlyExit(node.elseStatement),
      };
    }
    if (ts.isSwitchStatement(node)) {
      return {
        k: "switch", c: lowerExpr(node.expression, sf),
        cases: node.caseBlock.clauses.map((cl) => lowerStmt(cl, sf)),
        hasEarlyExit: branchContainsEarlyExit(node.caseBlock),
      };
    }
    if (ts.isWhileStatement(node) || ts.isDoStatement(node)) {
      return { k: "loop", c: lowerExpr(node.expression, sf), body: lowerStmt(node.statement, sf) };
    }
    if (ts.isForStatement(node)) {
      const init = node.initializer
        ? (ts.isVariableDeclarationList(node.initializer) ? { k: "block", stmts: node.initializer.declarations.map((d) => lowerVarDecl(d, sf)) } : { k: "expr", e: lowerExpr(node.initializer, sf) })
        : undefined;
      return { k: "loop", ...(init ? { init } : {}), ...(node.condition ? { c: lowerExpr(node.condition, sf) } : {}), ...(node.incrementor ? { inc: lowerExpr(node.incrementor, sf) } : {}), body: lowerStmt(node.statement, sf) };
    }
    if (ts.isForOfStatement(node) || ts.isForInStatement(node)) {
      const iterSyms = [];
      if (ts.isVariableDeclarationList(node.initializer)) {
        for (const d of node.initializer.declarations) for (const s of getBindingSymbols(d.name)) iterSyms.push(getSymId(s));
      } else if (ts.isIdentifier(node.initializer)) iterSyms.push(getSymId(resolveSym(node.initializer)));
      return { k: "loop", c: lowerExpr(node.expression, sf), iterSyms: iterSyms.filter((x) => x >= 0), body: lowerStmt(node.statement, sf) };
    }
    if (ts.isTryStatement(node)) {
      const stmts = [lowerStmt(node.tryBlock, sf)];
      if (node.catchClause) stmts.push(lowerStmt(node.catchClause.block, sf));
      if (node.finallyBlock) stmts.push(lowerStmt(node.finallyBlock, sf));
      return { k: "block", stmts };
    }
    if (ts.isClassDeclaration(node)) {
      return { k: "block", stmts: node.members.filter(ts.isMethodDeclaration).map((m) => lowerStmt(m, sf)) };
    }
    if (ts.isExportAssignment(node)) return { k: "expr", e: lowerExpr(node.expression, sf) };
    return { k: "lit" };
  }

  const registeredFns = new Set();
  function registerFnMeta(fn, sf) {
    const id = getFnId(fn);
    if (registeredFns.has(id)) return id;
    registeredFns.add(id);
    const paramSyms = [];
    const paramNames = [];
    const paramObjBindings = [];
    const singleParamSyms = new Set();
    fn.parameters.forEach((p, idx) => {
      const syms = getBindingSymbols(p.name).map(getSymId).filter((x) => x >= 0);
      paramSyms.push(syms);
      paramNames.push(p.name.getText(sf));
      if (ts.isIdentifier(p.name) && syms.length === 1) singleParamSyms.add(syms[0]);
      if (ts.isObjectBindingPattern(p.name)) {
        const props = [];
        for (const el of p.name.elements) {
          if (!ts.isBindingElement(el)) continue;
          const key = el.propertyName && ts.isIdentifier(el.propertyName) ? el.propertyName.text : (ts.isIdentifier(el.name) ? el.name.text : null);
          if (key) props.push({ key, syms: getBindingSymbols(el.name).map(getSymId).filter((x) => x >= 0) });
        }
        paramObjBindings.push({ paramIdx: idx, props });
      }
    });
    const paramCallbackCalls = [];
    if (fn.body && singleParamSyms.size > 0) {
      const scanCb = (n) => {
        if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) {
          const ps = getSymId(resolveSym(n.expression));
          if (singleParamSyms.has(ps)) {
            paramCallbackCalls.push({ paramSym: ps, args: n.arguments.map((a) => lowerExpr(a, sf)) });
          }
        }
        ts.forEachChild(n, scanCb);
      };
      scanCb(fn.body);
    }
    const exp = getExportedFunctionNames(fn, sf);
    functionsMeta.push({
      id, file: sf.fileName, name: functionLabel(fn, sf), paramSyms, paramNames,
      paramObjBindings, paramCallbackCalls,
      exportsAll: exp === null, exportNames: exp ? [...exp] : [],
    });
    return id;
  }

  function summarizeFunction(node, sf) {
    if (!node || !node.body || summarizedFns.has(node)) return;
    summarizedFns.add(node);
    if (depsCollector) depsCollector.add(sf.fileName);
    const hasStaticWc = getFileHasStaticWc(sf);
    const fnId = getFnId(node);
    const localParamDeps = new Map();
    const localParamNames = new Set();
    const bind = (nameNode, idx, depsSet) => {
      if (ts.isIdentifier(nameNode)) {
        const sym = resolveSym(nameNode);
        if (sym) { localParamDeps.set(sym, depsSet ?? new Set([idx])); localParamNames.add(nameNode.text); }
      } else if (ts.isObjectBindingPattern(nameNode) || ts.isArrayBindingPattern(nameNode)) {
        for (const el of nameNode.elements) if (ts.isBindingElement(el)) bind(el.name, idx, depsSet);
      }
    };
    node.parameters.forEach((p, idx) => bind(p.name, idx, null));
    const hasParams = localParamDeps.size > 0;
    if (hasParams || hasStaticWc) {
      const exprDeps = (e) => {
        const d = new Set();
        if (!e || !hasParams) return d;
        const walk = (n) => {
          if (ts.isIdentifier(n)) {
            if (localParamNames.has(n.text)) {
              const s = resolveSym(n);
              if (s && localParamDeps.has(s)) for (const i of localParamDeps.get(s)) d.add(i);
            }
            return;
          }
          if (ts.isFunctionLike(n)) return;
          ts.forEachChild(n, walk);
        };
        walk(e);
        return d;
      };
      const staticWcOf = (expr) => {
        const u = unwrapExpr(expr);
        if (!u) return "";
        if (ts.isIdentifier(u)) return uifcCheckIsWriteCapFn(u.text) ? `${u.text}()` : "";
        if (ts.isPropertyAccessExpression(u)) {
          const m = u.name.text;
          return (m === "bind" || m === "call" || m === "apply") ? staticWcOf(u.expression) : classifyPropWriteCap(u.expression, m, false);
        }
        if (ts.isElementAccessExpression(u) && ts.isStringLiteral(u.argumentExpression)) {
          return classifyPropWriteCap(u.expression, u.argumentExpression.text, true);
        }
        return "";
      };
      const retSet = new Set();
      const sinkMap = new Map();
      const checkNode = (n) => {
        if (hasParams && ts.isVariableDeclaration(n) && n.initializer) {
          const d = exprDeps(n.initializer);
          if (d.size > 0) bind(n.name, -1, d);
        }
        if (ts.isReturnStatement(n) && n.expression) {
          if (hasParams) for (const i of exprDeps(n.expression)) retSet.add(i);
          if (hasStaticWc) { const cap = staticWcOf(n.expression); if (cap) seedWriteCapReturns.push([fnId, cap]); }
        }
        if (hasStaticWc && ts.isCallExpression(n)) {
          const cap = staticWcOf(n.expression);
          if (cap) {
            seedFnInvokesWriteCap.push([fnId, cap]);
            if (hasParams) for (const a of n.arguments) for (const i of exprDeps(a)) sinkMap.set(i, cap);
          }
        }
        if (n !== node && ts.isFunctionLike(n)) return;
        ts.forEachChild(n, checkNode);
      };
      if (ts.isArrowFunction(node) && !ts.isBlock(node.body)) {
        if (hasParams) for (const i of exprDeps(node.body)) retSet.add(i);
        if (hasStaticWc) {
          const cap = staticWcOf(node.body);
          if (cap) seedWriteCapReturns.push([fnId, cap]);
          if (ts.isCallExpression(node.body)) {
            const c = staticWcOf(node.body.expression);
            if (c) {
              seedFnInvokesWriteCap.push([fnId, c]);
              if (hasParams) for (const a of node.body.arguments) for (const i of exprDeps(a)) sinkMap.set(i, c);
            }
          }
        }
      } else checkNode(node.body);
      if (retSet.size > 0) fnParamToReturn.push({ fnId, params: [...retSet] });
      if (sinkMap.size > 0) fnParamToSink.push({ fnId, sinks: [...sinkMap.entries()] });
    }
  }

  function summarizeFile(sf) {
    if (!sf || summarizedFiles.has(sf)) return;
    summarizedFiles.add(sf);
    if (depsCollector) depsCollector.add(sf.fileName);
    const scanFn = (node) => {
      if (isFnNode(node) && node.body) {
        summarizeFunction(node, sf);
      }
      ts.forEachChild(node, scanFn);
    };
    scanFn(sf);
  }

  function activateAndLowerFile(sf) {
    if (!sf || activeFiles.has(sf)) return false;
    activeFiles.add(sf);
    summarizeFile(sf);
    const seed = (node) => {
      if (ts.isFunctionDeclaration(node) && node.name && WRITE_CAPABILITY_FUNCTIONS.has(node.name.text)) {
        const s = getSymId(resolveSym(node.name));
        if (s >= 0) seedWriteCapSyms.push([s, `${node.name.text}()`]);
      }
      if (ts.isParameter(node) || ts.isVariableDeclaration(node)) {
        const skip = isPrimitiveTypeNode(node.type) || (ts.isVariableDeclaration(node) && !node.type && ts.isIdentifier(node.name) && Boolean(node.initializer) && (isAlwaysPrimitiveTypeExpr(node.initializer) || ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer)));
        let dt = skip ? null : (ts.isIdentifier(node.name) && isSymbolDefinitelyNonDownstream(resolveSym(node.name)) ? null : isDownstreamType(node.name));
        if (!dt && node.initializer && (!ts.isIdentifier(node.name) || node.type)) dt = isDownstreamType(node.initializer);
        if (dt) {
          for (const sym of getBindingSymbols(node.name)) {
            const id = getSymId(sym);
            if (id >= 0) seedTaintedSyms.push([id, `${node.name.getText(sf)} (${dt})`]);
          }
        }
      }
      ts.forEachChild(node, seed);
    };
    seed(sf);
    const expMap = getExportedSymbolNames(sf);
    fileExportedSyms[sf.fileName] = [...expMap.entries()].map(([sym, names]) => ({ sym: getSymId(sym), names: [...names] })).filter((e) => e.sym >= 0);
    loweredFiles.push({ file: sf.fileName, body: lowerStmt(sf, sf) });
    return true;
  }

  function enqueueImporters(fileName, exportNames = null) {
    const existing = propagatedExportsByFile.get(fileName);
    if (existing === null) return false;
    let delta = null;
    if (exportNames === null) {
      propagatedExportsByFile.set(fileName, null);
      recordImportRoot(fileName, null);
    } else {
      delta = new Set();
      const merged = existing ?? new Set();
      for (const n of exportNames) if (!merged.has(n)) { merged.add(n); delta.add(n); }
      if (delta.size === 0) return false;
      propagatedExportsByFile.set(fileName, merged);
      recordImportRoot(fileName, delta);
    }
    let added = false;
    for (const [impFile, impNames] of importerEntriesByFile.get(fileName) ?? []) {
      if (!importerMatches(impNames, delta)) continue;
      const impSf = targetSfByFileName.get(impFile);
      if (impSf && activateAndLowerFile(impSf)) added = true;
    }
    return added;
  }

  if (!useDemandDriven) {
    for (const sf of allSourceFiles) { activateAndLowerFile(sf); recordImportRoot(sf.fileName, null); }
  } else {
    const seedFileNames = new Set();
    const unresolvedSeeds = new Set();
    let hasGlobalAug = false;
    for (const sf of program.getSourceFiles()) {
      if (sf.fileName.includes("/node_modules/")) continue;
      if (excludeTestFiles && /\.test\./u.test(path.basename(sf.fileName))) continue;
      if (((sf.moduleAugmentations?.length ?? 0) > 0 || sf.text.includes("declare global")) && (DOWNSTREAM_TYPE_RE.test(sf.text) || sf.text.includes("__ifcLevel"))) {
        hasGlobalAug = true;
        break;
      }
      if (!sf.isDeclarationFile && (DOWNSTREAM_TYPE_RE.test(sf.text) || sf.text.includes("__ifcLevel"))) seedFileNames.add(sf.fileName);
      if (!sf.isDeclarationFile) {
        for (const imp of sf.imports ?? []) {
          const target = program.getResolvedModuleFromModuleSpecifier(imp, sf)?.resolvedModule?.resolvedFileName;
          if (!target) {
            if (typeof imp.text === "string" && (imp.text.startsWith(".") || imp.text.startsWith("@/")) && !NON_TS_ASSET_SPEC_RE.test(imp.text)) {
              seedFileNames.add(sf.fileName);
              unresolvedSeeds.add(sf.fileName);
            }
            continue;
          }
          let entries = importerEntriesByFile.get(target);
          if (!entries) { entries = new Map(); importerEntriesByFile.set(target, entries); }
          const names = extractImportedNames(imp);
          if (!entries.has(sf.fileName)) entries.set(sf.fileName, names === null ? null : new Set(names));
          else if (entries.get(sf.fileName) !== null) {
            if (names === null) entries.set(sf.fileName, null);
            else for (const n of names) entries.get(sf.fileName).add(n);
          }
        }
      }
    }
    if (hasGlobalAug) {
      for (const sf of allSourceFiles) { activateAndLowerFile(sf); recordImportRoot(sf.fileName, null); }
    } else {
      const getDownstreamExports = (sf) => {
        const modSym = resolveSym(sf);
        if (!modSym) return null;
        const exposed = new Set();
        for (const exp of checker.getExportsOfModule(modSym)) {
          const name = exp.getName();
          let hit = DOWNSTREAM_TYPE_RE.test(name);
          if (!hit) {
            for (const d of exp.declarations ?? []) {
              if (d.getSourceFile() === sf && (DOWNSTREAM_TYPE_RE.test(d.getText(sf)) || d.getText(sf).includes("__ifcLevel"))) { hit = true; break; }
            }
          }
          if (!hit) { try { if (classifyDownstreamType(checker.getTypeOfSymbolAtLocation(exp, sf))) hit = true; } catch { /* ignore */ } }
          if (!hit) { try { if (classifyDownstreamType(checker.getDeclaredTypeOfSymbol(exp))) hit = true; } catch { /* ignore */ } }
          if (hit) exposed.add(name);
        }
        return exposed;
      };
      const visited = new Set(seedFileNames);
      const queue = [...seedFileNames];
      while (queue.length > 0) {
        const cur = queue.pop();
        if (depsCollector) depsCollector.add(cur);
        const tsf = targetSfByFileName.get(cur);
        if (tsf) activateAndLowerFile(tsf);
        const csf = program.getSourceFile(cur);
        if (!csf) continue;
        const exposed = unresolvedSeeds.has(cur) ? null : getDownstreamExports(csf);
        if (exposed !== null && exposed.size === 0) continue;
        if (exposed === null) { propagatedExportsByFile.set(cur, null); recordImportRoot(cur, null); }
        else {
          const ex = propagatedExportsByFile.get(cur);
          if (ex !== null) { const m = ex ?? new Set(); for (const n of exposed) m.add(n); propagatedExportsByFile.set(cur, m); }
          recordImportRoot(cur, exposed);
        }
        for (const [impFile, impNames] of importerEntriesByFile.get(cur) ?? []) {
          if (!importerMatches(impNames, exposed)) continue;
          const itsf = targetSfByFileName.get(impFile);
          if (itsf) activateAndLowerFile(itsf);
          if (!visited.has(impFile)) { visited.add(impFile); queue.push(impFile); }
        }
      }
    }
  }

  let solverResult = { violations: [], taintedExports: {}, activatedFiles: [] };
  for (let round = 0; round < 32; round += 1) {
    solverResult = JSON.parse(uifcSolveIfcDataflowJson(JSON.stringify({
      useDemandDriven,
      maxIterations: 512,
      targetFiles: allSourceFiles.map((sf) => sf.fileName),
      seedTaintedSyms,
      seedWriteCapSyms,
      fnParamToReturn,
      fnParamToSink,
      seedWriteCapReturns,
      seedFnInvokesWriteCap,
      functions: functionsMeta,
      symFnDecls,
      fileExportedSyms,
      files: loweredFiles,
    })));
    let expanded = false;
    for (const [fname, expList] of Object.entries(solverResult.taintedExports || {})) {
      if (enqueueImporters(fname, expList === null ? null : new Set(expList))) expanded = true;
    }
    for (const f of solverResult.activatedFiles || []) {
      const sf = targetSfByFileName.get(f);
      if (sf && activateAndLowerFile(sf)) expanded = true;
    }
    if (!expanded) break;
  }

  const portDeps = depsCollector ? new Set() : null;
  const portRoots = (importRootsCollector || importRootExportsCollector) ? new Set() : null;
  const portOptions = excludeTestFiles ? { excludeTestFiles: true } : undefined;
  const violations = [
    ...checkHistoryBookPorts(program, portDeps, portRoots, portOptions),
    ...checkStreamStorePorts(program, portDeps, portRoots, portOptions),
    ...(solverResult.violations || []),
  ];
  if (portDeps) for (const f of portDeps) depsCollector.add(f);
  if (portRoots) for (const f of portRoots) recordImportRoot(f, null);

  // Unidirectional stream-projection non-cutoff gate across ALL target files
  const streamHookRe = /\b(?:useBlockStreamEntry|useBlockLocalCommit|useSmoothStreamState)\b/u;
  for (const sf of allSourceFiles) {
    if (!streamHookRe.test(sf.text)) continue;
    const hasCondAncestor = (node) => {
      for (let cur = node.parent; cur; cur = cur.parent) {
        if (isFnNode(cur)) return false;
        if (ts.isIfStatement(cur) || ts.isConditionalExpression(cur) || ts.isSwitchStatement(cur)) return true;
        if (ts.isBinaryExpression(cur) && (cur.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken || cur.operatorToken.kind === ts.SyntaxKind.BarBarToken)) return true;
      }
      return false;
    };
    const findCutoff = (expr, depth = 0, seen = new Set()) => {
      const node = unwrapExpr(expr);
      if (!node || depth > 5) return null;
      if (ts.isConditionalExpression(node)) return `conditional expression '${node.getText(sf)}'`;
      if (ts.isBinaryExpression(node) && (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken || (node.operatorToken.kind === ts.SyntaxKind.BarBarToken && (findCutoff(node.left, depth + 1, seen) || findCutoff(node.right, depth + 1, seen))))) {
        return `logical gate '${node.getText(sf)}'`;
      }
      if (ts.isIdentifier(node)) {
        const sym = resolveSym(node);
        if (!sym || seen.has(sym)) return null;
        seen.add(sym);
        for (const decl of sym.getDeclarations?.() ?? []) {
          if (ts.isVariableDeclaration(decl) && decl.initializer) {
            const inner = findCutoff(decl.initializer, depth + 1, seen);
            if (inner) return `variable '${node.text}' initialized via ${inner}`;
          }
        }
        let reassigned = false;
        const scan = (n) => {
          if (reassigned) return;
          if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isIdentifier(n.left) && resolveSym(n.left) === sym) {
            if (hasCondAncestor(n) || findCutoff(n.right, depth + 1, seen)) { reassigned = true; return; }
          }
          ts.forEachChild(n, scan);
        };
        const encl = getEnclosingFunction(node);
        if (encl) scan(encl);
        if (reassigned) return `conditionally reassigned variable '${node.text}'`;
      }
      return null;
    };
    const checkHooks = (node) => {
      if (ts.isCallExpression(node)) {
        const callee = unwrapExpr(node.expression);
        const hookName = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : null;
        if (hookName && UNCONDITIONAL_STREAM_PROJECTION_HOOKS.has(hookName)) {
          if (hasCondAncestor(node)) {
            violations.push({ code: "STREAM_PROJECTION_GATED", file: sf.fileName, line: getLine(sf, node), message: `Unidirectional stream hook '${hookName}' must be subscribed unconditionally (not inside a conditional branch)` });
          } else if (node.arguments.length > 0) {
            const reason = findCutoff(node.arguments[0]);
            if (reason) violations.push({ code: "STREAM_PROJECTION_GATED", file: sf.fileName, line: getLine(sf, node), message: `Unidirectional stream hook '${hookName}' primary input must not be conditionally gated (${reason})` });
          }
        }
      }
      ts.forEachChild(node, checkHooks);
    };
    checkHooks(sf);
  }
  return violations;
}

const IN_MEMORY_COMPILER_OPTIONS = {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler, strict: true, noEmit: true, skipLibCheck: true, types: [],
};
let cachedInMemoryBaseHost = null;
const cachedInMemoryLibSourceFiles = new Map();

export function analyzeInMemoryTs(filesMap, options = {}) {
  const fileNames = [...filesMap.keys()].map((f) => path.resolve("/virtual", f));
  const byAbs = new Map([...filesMap.entries()].map(([k, v]) => [path.resolve("/virtual", k), v]));
  if (!cachedInMemoryBaseHost) cachedInMemoryBaseHost = ts.createCompilerHost(IN_MEMORY_COMPILER_OPTIONS);
  const baseHost = cachedInMemoryBaseHost;
  const host = {
    ...baseHost,
    getCurrentDirectory: () => "/virtual",
    fileExists: (f) => byAbs.has(path.resolve(f)) || baseHost.fileExists(f),
    readFile: (f) => byAbs.get(path.resolve(f)) ?? baseHost.readFile(f),
    getSourceFile: (f, lang) => {
      const abs = path.resolve(f);
      if (byAbs.has(abs)) return ts.createSourceFile(abs, byAbs.get(abs), lang, true);
      const key = `${abs}\0${typeof lang === "object" ? lang.languageVersion : lang}`;
      if (cachedInMemoryLibSourceFiles.has(key)) return cachedInMemoryLibSourceFiles.get(key);
      const sf = baseHost.getSourceFile(f, lang);
      if (sf) cachedInMemoryLibSourceFiles.set(key, sf);
      return sf;
    },
    resolveModuleNames: (names, containing) => names.map((name) => {
      if (name.startsWith(".")) {
        const base = path.resolve(path.dirname(containing), name);
        for (const c of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
          if (byAbs.has(c)) return { resolvedFileName: c, extension: ts.Extension.Ts, isExternalLibraryImport: false };
        }
      }
      return ts.resolveModuleName(name, containing, IN_MEMORY_COMPILER_OPTIONS, baseHost).resolvedModule;
    }),
  };
  const program = ts.createProgram(fileNames, IN_MEMORY_COMPILER_OPTIONS, host);
  const purityTargets = options.purityFiles ? options.purityFiles.map((f) => path.resolve("/virtual", f)) : fileNames;
  const ifcTargets = options.ifcFiles ? options.ifcFiles.map((f) => path.resolve("/virtual", f)) : fileNames;
  return {
    purityViolations: options.checkPurity === false ? [] : analyzePurity(program, purityTargets, options.depsCollector),
    ifcViolations: options.checkIfc === false ? [] : analyzeUnidirectionalIfc(program, ifcTargets, options.depsCollector, options.importRootsCollector, options.importRootExportsCollector),
  };
}

// ============================================================================
// 2b. Structural Unidirectional Boundary Gates (AST Facts -> MoonBit Verifier)
// ============================================================================

const astHas = (node, pred) => {
  let found = false;
  const walk = (n) => { if (found) return; if (pred(n)) { found = true; return; } ts.forEachChild(n, walk); };
  walk(node);
  return found;
};
const astHasId = (node, name) => astHas(node, (n) => ts.isIdentifier(n) && n.text === name);
const astHasProp = (node, name) => astHas(node, (n) => ts.isPropertyAccessExpression(n) && n.name.text === name);
const astHasCall = (node, name) => astHas(node, (n) => ts.isCallExpression(n) && ((ts.isIdentifier(n.expression) && n.expression.text === name) || (ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === name)));

export function analyzeUnidirectionalEditorHubBoundaries(program, targetFilePaths) {
  const facts = [];
  const push = (kind, sf, node, name = "") => facts.push({ kind, file: sf.fileName, line: getLine(sf, node), name });

  for (const filePath of targetFilePaths) {
    const sf = program.getSourceFile(filePath);
    if (!sf) continue;
    const base = path.basename(filePath);

    if (base === "use-flow-selection-delete.ts") {
      const visit = (node) => {
        if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === "buildPlanFromDomSelection" && node.initializer) {
          let sawContains = false;
          const walk = (n) => {
            if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) {
              const m = n.expression.name.text;
              if (m === "intersectsNode" && n.arguments.length === 1 && astHasId(n.arguments[0], "container")) push("selection-intersects-container", sf, n);
              if (m === "contains" && astHasId(n.expression.expression, "container") && n.arguments.length === 1 && astHasProp(n.arguments[0], "commonAncestorContainer")) sawContains = true;
            }
            ts.forEachChild(n, walk);
          };
          walk(node.initializer);
          if (!sawContains) push("selection-missing-contains", sf, node);
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    } else if (base === "use-channel-block-yjs-pool.ts") {
      const visit = (node) => {
        if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "ChannelBlockYjsPool" && node.arguments?.[0] && ts.isObjectLiteralExpression(node.arguments[0])) {
          const props = new Set(node.arguments[0].properties.filter((p) => (ts.isPropertyAssignment(p) || ts.isMethodDeclaration(p) || ts.isShorthandPropertyAssignment(p)) && ts.isIdentifier(p.name)).map((p) => p.name.text));
          if (!props.has("onSessionCommitted") || !props.has("onSessionRejected")) push("pool-missing-handlers", sf, node);
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    } else if (base === "channel-block-do-host.ts") {
      let sawReconcile = false;
      const visit = (node, encl) => {
        let next = encl;
        if (ts.isMethodDeclaration(node) && ts.isIdentifier(node.name)) {
          next = node.name.text;
          if (next === "loadPersistedAndReconcile") {
            sawReconcile = true;
            if (!node.body || !astHasCall(node.body, "blockSessionDormantReloadAction")) push("do-host-missing-reconcile-call", sf, node);
          }
        }
        if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "ensureLoaded" && next !== "loadPersistedAndReconcile") {
          push("do-host-direct-ensure-loaded", sf, node, next ?? "<anonymous>");
        }
        ts.forEachChild(node, (c) => visit(c, next));
      };
      visit(sf, null);
      if (!sawReconcile) push("do-host-missing-reconcile-method", sf, sf);
    } else if (base === "channel-block-session.ts") {
      const visit = (node) => {
        if (ts.isMethodDeclaration(node) && ts.isIdentifier(node.name) && node.body) {
          const name = node.name.text;
          if ((name === "shouldDeferIdleFlush" || name === "performFlush") && !astHasProp(node.body, "hasAttachments")) {
            push("session-tombstone-unguarded", sf, node, name);
          }
          if (name === "performFlush") {
            const walkCatch = (n, inCatch, guarded) => {
              if (ts.isCatchClause(n)) { ts.forEachChild(n, (c) => walkCatch(c, true, false)); return; }
              if (inCatch && ts.isIfStatement(n)) {
                const perm = astHasId(n.expression, "isPermanentRejection") || astHasCall(n.expression, "isPermanentFlushError");
                walkCatch(n.thenStatement, true, guarded || perm);
                if (n.elseStatement) walkCatch(n.elseStatement, true, guarded);
                return;
              }
              if (inCatch && !guarded && ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "writeShardFragment" && n.arguments.some((a) => astHasProp(a, "committedBody"))) {
                push("session-transient-rollback", sf, n);
              }
              ts.forEachChild(n, (c) => walkCatch(c, inCatch, guarded));
            };
            walkCatch(node.body, false, false);
          }
          if (name === "closeAgentStream") {
            let hasZero = false;
            const walkClose = (n, inPos) => {
              if (ts.isIfStatement(n)) {
                const pos = astHasProp(n.expression, "clients") && astHasProp(n.expression, "size") && n.expression.getText(sf).includes("> 0");
                walkClose(n.thenStatement, inPos || pos);
                if (n.elseStatement) walkClose(n.elseStatement, inPos);
                return;
              }
              if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === "persistSnapshot" && !inPos) hasZero = true;
              ts.forEachChild(n, (c) => walkClose(c, inPos));
            };
            walkClose(node.body, false);
            if (!hasZero) push("session-zero-client-unpersisted", sf, node);
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    } else if (base === "channel-open-bundle-cache.ts") {
      const SIDECAR_KEYS = new Set(["channel-evaluation-traces", "channel-pending-cross-space-reads", "connector-action-approvals", "channel-outline"]);
      const SIDECAR_CALLS = new Set(["seedConversationMemory", "privateConnectorResultQueryKey", "bundledLaunchesKey"]);
      const visit = (node) => {
        if (ts.isFunctionDeclaration(node) && node.name?.text === "applyChannelOpenBundleToCaches" && node.body) {
          let gateIdx = -1;
          let sawWm = false;
          node.body.statements.forEach((st, i) => {
            if (ts.isIfStatement(st) && astHasCall(st.expression, "canApplyChannelOpenBundleSidecars") && st.thenStatement.getText(sf).includes("return")) gateIdx = i;
            if (astHasCall(st, "recordChannelOpenBundleSidecarRevision")) sawWm = true;
          });
          if (gateIdx < 0 || !sawWm) push("open-bundle-missing-gate", sf, node);
          else {
            const scan = (n) => {
              if (ts.isStringLiteral(n) && SIDECAR_KEYS.has(n.text)) push("open-bundle-key-before-gate", sf, n, n.text);
              if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && SIDECAR_CALLS.has(n.expression.text)) push("open-bundle-call-before-gate", sf, n, n.expression.text);
              ts.forEachChild(n, scan);
            };
            for (let i = 0; i < gateIdx; i += 1) scan(node.body.statements[i]);
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    } else if (base === "use-workspace-shell-tail-cache.ts") {
      const visit = (node) => {
        if (ts.isIfStatement(node) && ts.isBinaryExpression(node.expression) && astHasProp(node.expression.left, "type") && ts.isStringLiteral(node.expression.right) && node.expression.right.text === "channel-upsert") {
          if (astHasCall(node.thenStatement, "replaceChannel") || !astHasCall(node.thenStatement, "mergePeerBroadcastChannel")) push("crosstab-tail-upsert", sf, node.thenStatement);
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    } else if (base === "workspace-admin-views.tsx") {
      const visit = (node) => {
        if (ts.isFunctionDeclaration(node) && node.name?.text === "mergeChannelListHydratedFields" && node.body) {
          if (!astHasCall(node.body, "mergeMonotonicChannelAuthority") || !astHasCall(node.body, "mergeMonotonicSequence")) push("crosstab-admin-hydrate", sf, node);
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    } else if (base === "channel-document-adapter.ts") {
      const visit = (node) => {
        if (ts.isFunctionDeclaration(node) && node.name?.text === "planChannelDocumentPatch" && node.body) {
          const walk = (n, guarded) => {
            if (ts.isIfStatement(n)) {
              const g = guarded || astHasProp(n.expression, "hasAttachments");
              walk(n.thenStatement, g);
              if (n.elseStatement) walk(n.elseStatement, g);
              return;
            }
            if (ts.isObjectLiteralExpression(n) && !guarded && n.properties.some((p) => ts.isPropertyAssignment(p) && ts.isIdentifier(p.name) && p.name.text === "kind" && ts.isStringLiteral(p.initializer) && p.initializer.text === "recall")) {
              push("doc-patch-unguarded-recall", sf, n);
            }
            ts.forEachChild(n, (c) => walk(c, guarded));
          };
          walk(node.body, false);
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
  }
  return JSON.parse(uifcEvaluateEditorHubBoundariesJson(JSON.stringify(facts)));
}

// ============================================================================
// 3. Whole-Directory Repository CLI Runner
// ============================================================================

function walkTsFiles(dir, out) {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === "node_modules" || ent.name === "dist" || ent.name === ".next" || ent.name === "generated") continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkTsFiles(full, out);
    else if (/\.(?:ts|tsx)$/u.test(ent.name) && !ent.name.endsWith(".d.ts") && !/\.test\./u.test(ent.name)) out.push(full);
  }
}

function resolveLocalWebFileForIfc(spec, fromFile, webDir) {
  const base = spec.startsWith("@/") ? path.join(webDir, "src", spec.slice(2)) : path.resolve(path.dirname(fromFile), spec);
  const stripped = base.replace(/\.(?:[cm]?js|jsx)$/u, "");
  for (const c of [base, `${base}.ts`, `${base}.tsx`, `${stripped}.ts`, `${stripped}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx"), `${base}.mts`, `${base}.cts`, `${base}.d.ts`, `${base}.json`]) {
    if (fs.existsSync(c)) return path.resolve(c);
  }
  return null;
}

function selectWebIfcProgramFiles(webDir, allWebFiles, productionFiles, ownerAndReceiptFiles) {
  const coreSet = new Set([...productionFiles.map((f) => path.resolve(f)), ...ownerAndReceiptFiles.filter((f) => fs.existsSync(f)).map((f) => path.resolve(f))]);
  const initialFiles = [...coreSet];
  const edges = [];
  for (const rawFile of allWebFiles) {
    const file = path.resolve(rawFile);
    if (coreSet.has(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    let seeded = OUTSIDE_EDITOR_SEED_RE.test(text) || DOWNSTREAM_TYPE_RE.test(text);
    const pre = ts.preProcessFile(text, true, true);
    if ((pre.ambientExternalModules?.length ?? 0) > 0 || (pre.referencedFiles?.length ?? 0) > 0) seeded = true;
    for (const { fileName: spec } of pre.importedFiles ?? []) {
      if (!spec || NON_TS_ASSET_SPEC_RE.test(spec) || (!spec.startsWith(".") && !spec.startsWith("@/"))) continue;
      const target = resolveLocalWebFileForIfc(spec, file, webDir);
      if (!target) seeded = true;
      else edges.push([target, file]);
    }
    if (seeded) initialFiles.push(file);
  }
  return uifcSelectWebProgramFiles(JSON.stringify({ initialFiles, edges }));
}

export function runRepoCheck({
  depsOutPath = null,
  program: sharedProgram = null,
  exitOnFailure = true,
  quiet = false,
} = {}) {
  const webDir = path.join(rootDir, "apps/web");
  const productionFiles = [];
  for (const sub of ["dashboard", "document", "pages"]) walkTsFiles(path.join(webDir, "src/components", sub), productionFiles);
  const pureFiles = productionFiles.filter((f) => /\/\/\s*@xmatrix-pure\b/u.test(fs.readFileSync(f, "utf8").slice(0, 256)));
  const ownerAndReceiptFiles = [
    path.join(webDir, "src/components/dashboard/channel-history-book.ts"),
    path.join(webDir, "src/components/dashboard/channel-block-stream-store.ts"),
    path.join(webDir, "src/components/dashboard/channel-history-input.ts"),
    path.join(webDir, "src/lib/relay-v2/product-tail-cache.ts"),
  ];
  let program = sharedProgram;
  const excludeTestFiles = Boolean(sharedProgram);
  if (!program) {
    const webTsConfigPath = path.join(webDir, "tsconfig.json");
    const parsed = ts.parseJsonConfigFileContent(ts.readConfigFile(webTsConfigPath, ts.sys.readFile).config, ts.sys, path.dirname(webTsConfigPath));
    const allWebFiles = [];
    walkTsFiles(path.join(webDir, "src"), allWebFiles);
    const webFiles = selectWebIfcProgramFiles(webDir, allWebFiles, productionFiles, ownerAndReceiptFiles);
    program = ts.createProgram(webFiles, { ...parsed.options, noEmit: true, skipLibCheck: true });
    if (!webFiles.some((f) => f.replaceAll("\\", "/").endsWith("/dashboard/channel-history-book.ts"))) {
      throw new Error("HistoryBook owner missing from web check");
    }
  } else if (!program.getSourceFile(path.join(webDir, "src/components/dashboard/channel-history-book.ts"))) {
    throw new Error("HistoryBook owner missing from web check");
  }
  const hubBoundaryFiles = [
    path.join(rootDir, "packages/hub/src/channel-block-do-host.ts"),
    path.join(rootDir, "packages/hub/src/channel-block-session.ts"),
    path.join(rootDir, "packages/hub/src/channel-document-adapter.ts"),
  ].filter((f) => fs.existsSync(f));
  const hubSfs = new Map(hubBoundaryFiles.map((f) => [f, ts.createSourceFile(f, fs.readFileSync(f, "utf8"), ts.ScriptTarget.ES2022, true)]));
  const depsCollector = depsOutPath ? new Set() : null;
  const importRootsCollector = depsOutPath ? new Set() : null;
  const importRootExportsCollector = depsOutPath ? new Map() : null;
  if (depsCollector && importRootsCollector && importRootExportsCollector) {
    for (const f of productionFiles) if (EDITOR_HUB_BOUNDARY_BASENAMES.has(path.basename(f))) depsCollector.add(f);
    for (const f of ownerAndReceiptFiles) {
      if (fs.existsSync(f)) { depsCollector.add(f); importRootsCollector.add(f); importRootExportsCollector.set(f, null); }
    }
  }
  const all = [
    ...analyzePurity(program, pureFiles, depsCollector),
    ...analyzeUnidirectionalIfc(
      program,
      productionFiles,
      depsCollector,
      importRootsCollector,
      importRootExportsCollector,
      excludeTestFiles ? { excludeTestFiles: true } : undefined,
    ),
    ...analyzeUnidirectionalEditorHubBoundaries(program, productionFiles),
    ...analyzeUnidirectionalEditorHubBoundaries({ getSourceFile: (p) => hubSfs.get(p) }, hubBoundaryFiles),
  ];
  if (all.length > 0) {
    const lines = [
      `Unidirectional IFC / Purity gate failed (${all.length} violation(s)):`,
      ...all.map((v) => `  [${v.code}] ${path.relative(rootDir, v.file)}:${v.line} — ${v.message}`),
    ];
    const errorText = `${lines.join("\n")}\n`;
    if (!quiet) process.stderr.write(errorText);
    if (exitOnFailure) process.exit(1);
    return { ok: false, violations: all, stdout: "", stderr: errorText };
  }
  if (depsOutPath && depsCollector && importRootsCollector && importRootExportsCollector) {
    const toSafeRel = (f) => { const r = path.relative(rootDir, path.resolve(f)).replaceAll("\\", "/"); return !r.startsWith("..") && !r.includes("node_modules/") ? r : null; };
    const watchedFiles = [...new Set([...depsCollector].map(toSafeRel).filter(Boolean))].sort();
    const importRoots = [...new Set([...importRootsCollector].map(toSafeRel).filter(Boolean))].sort();
    const importRootExports = {};
    for (const rel of importRoots) {
      let merged;
      for (const [abs, names] of importRootExportsCollector.entries()) {
        if (toSafeRel(abs) !== rel) continue;
        if (names === null) { merged = null; break; }
        merged = merged === undefined ? new Set(names) : new Set([...merged, ...names]);
      }
      importRootExports[rel] = merged === null || merged === undefined ? "*" : [...merged].sort();
    }
    fs.mkdirSync(path.dirname(depsOutPath), { recursive: true });
    fs.writeFileSync(depsOutPath, `${JSON.stringify({ watchedFiles, importRoots, importRootExports }, null, 2)}\n`);
  }
  const summary = `OK: Default-Deny Unidirectional IFC + Purity gate passed (${pureFiles.length} @xmatrix-pure module(s), ${productionFiles.length} production Web dashboard/document/pages module(s) + ${hubBoundaryFiles.length} Hub boundary module(s) scanned).`;
  if (!quiet) console.log(summary);
  return { ok: true, violations: [], stdout: `${summary}\n`, stderr: "" };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const depsIdx = process.argv.indexOf("--deps-out");
  runRepoCheck({ depsOutPath: depsIdx >= 0 && depsIdx + 1 < process.argv.length ? process.argv[depsIdx + 1] : null });
}
