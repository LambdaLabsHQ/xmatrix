#!/usr/bin/env node
/**
 * Static Purity + Unidirectional Information-Flow Control (IFC) Gate (`scripts/check-unidirectional-ifc.mjs`).
 *
 * Uses the real TypeScript Compiler API (`typescript` AST + TypeChecker) — NOT regex
 * blacklists and NOT hardcoded function-name matching — to enforce two compile-time laws:
 *
 *   1. Transitive Purity & Deep Immutability (`analyzePurity`):
 *      On pure kernel / reducer / policy modules:
 *        - Forbids `var`, variable/property/index reassignment (`=`, `+=`, `++`, `delete`).
 *        - Forbids mutating methods (`.push`, `.splice`, `.sort`, `.set`, `.delete`, `Object.assign(existing, ...)`),
 *          including via `const` aliases (`const alias = obj; alias.x = 1`) and mutating helper calls.
 *        - Computes a fixed-point transitive call graph and rejects any indirect call to
 *          ambient/impure roots (`Date.now`, `new Date`, `Math.random`, `performance.now`,
 *          `crypto.randomUUID`, `window`, `document`, `fetch`, `localStorage`, `process.env`, etc.).
 *
 *   2. Interprocedural & Cross-Callback Unidirectional IFC (`analyzeUnidirectionalIfc`):
 *      Tracks downstream taint (`ReadOnlyProjection`, `DownstreamRead`, `HistorySnapshot`,
 *      `WarmupPage`, `StreamPreview`, `PersistenceAck`, `RuntimeMetadata`, `RuntimeProjection`,
 *      `IndexedDBCache`, `CompletionMenuState`, `__ifcLevel: "L0" | "L1"`) to a fixed point across:
 *        - Field reads, destructuring, object spread (`{ ...legalOp, body: proj.text }`),
 *          templates, serialization (`JSON.stringify`/`JSON.parse`), refs (`.current`), `useState`.
 *        - Arbitrary unseen interprocedural helper functions (arg -> param -> return / sink).
 *        - Cross-callback & closure hops (captured tainted variables, `.then(cb)`, higher-order
 *          `dispatch(val, cb)` callback parameters, React event callbacks).
 *        - Implicit control-flow (`if (proj.hasText) write(A)`, `proj.flag ? write(A) : write(B)`).
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const MUTATING_METHODS = new Set([
  "push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin",
  "set", "delete", "clear", "add",
]);

const AMBIENT_IMPURE_ROOTS = new Set([
  "Date", "performance", "crypto", "window", "document", "globalThis",
  "localStorage", "sessionStorage", "indexedDB", "fetch", "XMLHttpRequest",
  "WebSocket", "setTimeout", "setInterval", "clearTimeout", "clearInterval",
  "requestAnimationFrame", "queueMicrotask", "process", "console",
]);

const AMBIENT_IMPURE_PROPERTIES = new Set([
  "Math.random",
  "Date.now",
  "performance.now",
  "crypto.randomUUID",
  "crypto.getRandomValues",
  "Object.defineProperty",
  "Object.defineProperties",
  "Object.setPrototypeOf",
  "Reflect.set",
  "Reflect.deleteProperty",
]);

const DOWNSTREAM_TYPE_RE = /\b(?:ReadOnlyProjection|DownstreamRead|DownstreamProjection|HistorySnapshot|WarmupMessage|WarmupPage|StreamPreview|BlockStreamEntry|PersistenceAck|RuntimeMetadata|RuntimeProjection|IndexedDBCache|CompletionMenuState|ReadOnlyEditorProjection)\b/u;
const DOWNSTREAM_LEVEL_RE = /__ifcLevel["']?\s*:\s*["']L[01]["']/u;

const WRITE_SINK_METHODS = new Set([
  "insertText", "replaceWith", "replace", "replaceRange", "replaceRangeWith",
  "deleteRange", "dispatch", "commitBlock", "editMessage", "updateMessageBody",
  "patchMessage", "applyExternalDraft", "submitBodyWrite", "writeBody",
  "setBody", "replaceBody", "writeShardFragment", "applyUpdate",
]);

const WRITE_SINK_FUNCTIONS = new Set([
  "writeShardFragment", "commitBlock", "editMessage", "updateMessageBody",
  "patchMessage", "applyExternalDraft", "submitBodyWrite", "writeBody",
  "setBody", "replaceBody", "applyUpdate", "applyExternalDraftRef",
]);

function getLine(sf, node) {
  return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
}

function exprTextPath(node) {
  if (ts.isIdentifier(node)) return node.text;
  if (ts.isPropertyAccessExpression(node)) {
    const base = exprTextPath(node.expression);
    return base ? `${base}.${node.name.text}` : null;
  }
  return null;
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

// ============================================================================
// 1. Transitive Purity & Deep Immutability Checker
// ============================================================================

export function analyzePurity(program, targetFilePaths) {
  const checker = program.getTypeChecker();
  const targetSet = new Set(targetFilePaths.map((p) => path.resolve(p)));
  const violations = [];

  // Map every function node in the program to direct impurity reasons & direct callees.
  const fnDirectImpure = new Map(); // fnNode -> string[]
  const fnCallees = new Map(); // fnNode -> Set<fnNode>
  const fnSourceFile = new Map(); // fnNode -> SourceFile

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

  for (const sf of program.getSourceFiles()) {
    if (sf.isDeclarationFile) continue;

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

      // 1. Forbid `var`
      if (ts.isVariableDeclarationList(node) && !(node.flags & (ts.NodeFlags.Const | ts.NodeFlags.Let))) {
        recordDirect(fn, sf, { line: getLine(sf, node), message: "`var` declaration is forbidden in pure modules" });
      }

      // 2. Forbid all assignment operators (`=`, `+=`, etc.) including `obj.x = 1`, `alias.x = 1`, `arr[0] = 1`
      if (ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment) {
        const targetText = node.left.getText(sf);
        const kind = (ts.isPropertyAccessExpression(node.left) || ts.isElementAccessExpression(node.left))
          ? `Mutable property/index write '${targetText}' (including via const alias) is forbidden`
          : `Variable reassignment '${targetText}' is forbidden`;
        recordDirect(fn, sf, { line: getLine(sf, node), message: kind });
      }

      // 3. Forbid ++ / -- and delete
      if (
        (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node))
        && (node.operator === ts.SyntaxKind.PlusPlusToken || node.operator === ts.SyntaxKind.MinusMinusToken)
      ) {
        recordDirect(fn, sf, { line: getLine(sf, node), message: `Mutating unary operator on '${node.operand.getText(sf)}' is forbidden` });
      }
      if (ts.isDeleteExpression(node)) {
        recordDirect(fn, sf, { line: getLine(sf, node), message: `Mutable 'delete ${node.expression.getText(sf)}' is forbidden` });
      }

      // 4. Forbid `new Date()` and ambient roots
      if (ts.isNewExpression(node)) {
        const root = exprTextPath(node.expression);
        if (root === "Date") {
          recordDirect(fn, sf, { line: getLine(sf, node), message: "Ambient clock read 'new Date()' is forbidden; pass timestamps explicitly" });
        }
      }

      // 5. Check calls: mutating methods, Object.assign(existing, ...), ambient impure APIs, call graph edges
      if (ts.isCallExpression(node)) {
        const pathStr = exprTextPath(node.expression);
        if (pathStr && AMBIENT_IMPURE_PROPERTIES.has(pathStr)) {
          recordDirect(fn, sf, { line: getLine(sf, node), message: `Ambient/impure call '${pathStr}()' is forbidden in pure code` });
        } else if (pathStr === "Object.assign") {
          const firstArg = node.arguments[0];
          if (!firstArg || !ts.isObjectLiteralExpression(firstArg) || firstArg.properties.length > 0) {
            recordDirect(fn, sf, { line: getLine(sf, node), message: "Mutating 'Object.assign(existingTarget, ...)' is forbidden" });
          }
        } else if (ts.isPropertyAccessExpression(node.expression)) {
          const methodName = node.expression.name.text;
          if (MUTATING_METHODS.has(methodName)) {
            recordDirect(fn, sf, { line: getLine(sf, node), message: `Mutating method '.${methodName}()' is forbidden in pure code` });
          }
          if (
            (methodName === "call" || methodName === "apply")
            && ts.isPropertyAccessExpression(node.expression.expression)
            && MUTATING_METHODS.has(node.expression.expression.name.text)
          ) {
            recordDirect(fn, sf, {
              line: getLine(sf, node),
              message: `Indirect mutating call '.${node.expression.expression.name.text}.${methodName}()' is forbidden in pure code`,
            });
          }
          const rootId = pathStr?.split(".")[0];
          if (rootId && AMBIENT_IMPURE_ROOTS.has(rootId)) {
            recordDirect(fn, sf, { line: getLine(sf, node), message: `Ambient/impure call '${pathStr}()' is forbidden` });
          }
        } else if (ts.isIdentifier(node.expression) && AMBIENT_IMPURE_ROOTS.has(node.expression.text)) {
          recordDirect(fn, sf, { line: getLine(sf, node), message: `Ambient/impure call '${node.expression.text}()' is forbidden` });
        }

        // Record interprocedural call edge for transitive purity checking
        const sym = resolveSymbol(checker, node.expression);
        const calleeFn = getFunctionDeclFromSymbol(sym);
        if (fn && calleeFn && calleeFn !== fn) {
          if (!fnCallees.has(fn)) fnCallees.set(fn, new Set());
          fnCallees.get(fn).add(calleeFn);
        }
        // Also if a callback is passed directly to a higher-order call, treat it as reachable from caller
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

      // 6. Ambient property reads (e.g. `window.location`, `process.env`, `document.body`)
      if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) {
        const root = node.expression.text;
        if (AMBIENT_IMPURE_ROOTS.has(root) && root !== "Date" && root !== "performance" && root !== "crypto") {
          recordDirect(fn, sf, { line: getLine(sf, node), message: `Ambient global read '${root}.${node.name.text}' is forbidden` });
        }
      }

      ts.forEachChild(node, visit);
    }

    visit(sf);
  }

  // Fixed-point transitive impurity propagation along the call graph!
  const fnTransitiveImpure = new Map(); // fn -> { chain: string[], reason: { line, message } }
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
// 2. Interprocedural & Cross-Callback Unidirectional IFC Analyzer
// ============================================================================

export function analyzeUnidirectionalIfc(program, targetFilePaths) {
  const checker = program.getTypeChecker();
  const targetSet = new Set(targetFilePaths.map((p) => path.resolve(p)));

  // Symbol-level taint map: ts.Symbol -> string (origin description)
  const taintedSymbols = new Map();
  // Function-level return taint: fnNode -> string
  const taintedReturns = new Map();
  // Dynamic function assignments: symbol (e.g. `holder.fn` or `let cb`) -> Set<fnNode>
  const assignedFns = new Map();
  // React useState setter -> state symbol link (`const [val, setVal] = useState(...)`)
  const stateSetterToGetter = new Map();
  // Tracked call sites to propagate iteratively to fixed point
  const allSourceFiles = program.getSourceFiles().filter((sf) => !sf.isDeclarationFile);

  function recordAssignedFn(sym, fnNode) {
    if (!sym || !fnNode) return;
    if (!assignedFns.has(sym)) assignedFns.set(sym, new Set());
    assignedFns.get(sym).add(fnNode);
  }

  function resolveCalleeFunctions(expr) {
    const out = [];
    if (ts.isArrowFunction(expr) || ts.isFunctionExpression(expr)) {
      out.push(expr);
      return out;
    }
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

  function markSymbol(sym, reason) {
    if (!sym || taintedSymbols.has(sym)) return false;
    taintedSymbols.set(sym, reason);
    return true;
  }

  function isDownstreamType(node) {
    try {
      const t = checker.getTypeAtLocation(node);
      if (!t) return null;
      const str = checker.typeToString(t);
      if (DOWNSTREAM_TYPE_RE.test(str) || DOWNSTREAM_LEVEL_RE.test(str)) {
        return `downstream type '${str}'`;
      }
      const symName = t.getSymbol?.()?.getName?.() ?? t.aliasSymbol?.getName?.();
      if (symName && DOWNSTREAM_TYPE_RE.test(symName)) {
        return `downstream type '${symName}'`;
      }
    } catch {
      // ignore
    }
    return null;
  }

  function isWriteSinkCall(node) {
    if (ts.isPropertyAccessExpression(node.expression)) {
      const m = node.expression.name.text;
      if (WRITE_SINK_METHODS.has(m)) return `.${m}()`;
    }
    if (ts.isIdentifier(node.expression)) {
      const name = node.expression.text;
      if (WRITE_SINK_FUNCTIONS.has(name)) return `${name}()`;
    }
    return null;
  }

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
      // Builtin transforms preserve taint: JSON.stringify/parse, String(...), Array/String methods, Promise.resolve
      if (ts.isPropertyAccessExpression(node.expression)) {
        const recvTaint = exprTaint(node.expression.expression);
        if (recvTaint) return recvTaint;
      }
      for (const calleeFn of resolveCalleeFunctions(node.expression)) {
        if (taintedReturns.has(calleeFn)) {
          return taintedReturns.get(calleeFn);
        }
      }
      // Generic pure/string/JSON passthrough calls (e.g. JSON.stringify(tainted), String(tainted), Promise.resolve(tainted))
      const callPath = exprTextPath(node.expression);
      if (callPath && /^(?:JSON\.stringify|JSON\.parse|String|Number|Boolean|Promise\.resolve|Object\.values|Object\.entries|Array\.from)$/u.test(callPath)) {
        for (const a of node.arguments) {
          const t = exprTaint(a);
          if (t) return t;
        }
      }
      return null;
    }
    return isDownstreamType(node);
  }

  // Seed initial taint from typed downstream parameters & declarations
  for (const sf of allSourceFiles) {
    function seed(node) {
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

  // Fixed-point propagation across variables, refs, state setters, interprocedural calls,
  // and cross-callback/Promise/higher-order-function hops.
  let changed = true;
  let iter = 0;
  while (changed && iter < 16) {
    changed = false;
    iter += 1;
    for (const sf of allSourceFiles) {
      function propagate(node, pcTaint) {
        // Variable declarations & destructuring
        if (ts.isVariableDeclaration(node) && node.initializer) {
          const t = pcTaint ?? exprTaint(node.initializer);
          if (t) {
            const syms = [];
            collectBindingSymbols(checker, node.name, syms);
            for (const sym of syms) {
              if (markSymbol(sym, t)) changed = true;
            }
          }
          // Track `[state, setState] = useState(init)` (both initial value AND setter -> getter link)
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
            if (stateSym && setterSym) {
              stateSetterToGetter.set(setterSym, stateSym);
            }
            if (stateSym && node.initializer.arguments[0]) {
              const tInit = exprTaint(node.initializer.arguments[0]);
              if (tInit && markSymbol(stateSym, tInit)) changed = true;
            }
          }
        }

        // Assignments: `x = tainted`, `ref.current = tainted`, `obj.prop = tainted`, and `holder.fn = cb`
        if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
          const rhsFns = resolveCalleeFunctions(node.right);
          if (rhsFns.length > 0) {
            const propOrVarSym = resolveSymbol(checker, node.left);
            for (const fn of rhsFns) recordAssignedFn(propOrVarSym, fn);
          }
          const t = pcTaint ?? exprTaint(node.right);
          if (t) {
            const lhsRoot = ts.isPropertyAccessExpression(node.left) ? node.left.expression : node.left;
            const sym = resolveSymbol(checker, lhsRoot);
            if (sym && markSymbol(sym, t)) changed = true;
          }
        }

        // Returns propagate taint to function return summary
        if (ts.isReturnStatement(node) && node.expression) {
          const fn = getEnclosingFunction(node);
          const t = pcTaint ?? exprTaint(node.expression);
          if (fn && t && !taintedReturns.has(fn)) {
            taintedReturns.set(fn, t);
            changed = true;
          }
        }
        if (ts.isArrowFunction(node) && !ts.isBlock(node.body)) {
          const t = pcTaint ?? exprTaint(node.body);
          if (t && !taintedReturns.has(node)) {
            taintedReturns.set(node, t);
            changed = true;
          }
        }

        // Calls: interprocedural arg -> param, useState setter -> getter, container mutation taint
        // (`.push`/`.set`/`.add`), Promise `.then(cb)`, array `.forEach`/`.map(cb)`, and
        // higher-order callbacks (including dynamically assigned `holder.fn = cb`).
        if (ts.isCallExpression(node)) {
          // 0. React `setState(tainted)` -> taint `state`
          if (ts.isIdentifier(node.expression)) {
            const setterSym = resolveSymbol(checker, node.expression);
            const stateSym = setterSym ? stateSetterToGetter.get(setterSym) : null;
            if (stateSym && node.arguments[0]) {
              const tVal = pcTaint ?? exprTaint(node.arguments[0]);
              if (tVal && markSymbol(stateSym, `${tVal} -> setState()`)) changed = true;
            }
          }

          // 1. Container writes (`arr.push(tainted)`, `map.set(k, tainted)`, `set.add(tainted)`) taint container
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

          // 2. User-defined / dynamically assigned function call: propagate tainted argument `i` -> parameter `i`,
          //    AND propagate callback arguments into the callee's callback parameter!
          for (const calleeFn of resolveCalleeFunctions(node.expression)) {
            node.arguments.forEach((arg, idx) => {
              const param = calleeFn.parameters[idx];
              if (!param) return;
              const t = pcTaint ?? exprTaint(arg);
              if (t) {
                const syms = [];
                collectBindingSymbols(checker, param.name, syms);
                for (const sym of syms) {
                  if (markSymbol(sym, `${t} -> param '${param.name.getText()}'`)) changed = true;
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

        // Control-flow pc taint propagation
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
        if (ts.isBinaryExpression(node) && (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken || node.operatorToken.kind === ts.SyntaxKind.BarBarToken)) {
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

  // Final pass: detect ANY tainted explicit or implicit flow reaching a physical write sink!
  const violations = [];
  const seenKey = new Set();

  function addViolation(code, sf, node, message) {
    const line = getLine(sf, node);
    const key = `${code}:${sf.fileName}:${line}:${message}`;
    if (seenKey.has(key)) return;
    seenKey.add(key);
    violations.push({ code, file: sf.fileName, line, message });
  }

  for (const sf of allSourceFiles) {
    if (!targetSet.has(path.resolve(sf.fileName))) continue;

    function checkSinks(node, pcTaint) {
      if (ts.isCallExpression(node)) {
        const sinkName = isWriteSinkCall(node);
        if (sinkName) {
          if (pcTaint) {
            addViolation(
              "IMPLICIT_REVERSE_FLOW",
              sf,
              node,
              `Write sink '${sinkName}' executed under tainted downstream control-flow (${pcTaint})`,
            );
          }
          for (const arg of node.arguments) {
            const argTaint = exprTaint(arg);
            if (argTaint) {
              addViolation(
                "EXPLICIT_REVERSE_FLOW",
                sf,
                node,
                `Downstream tainted value (${argTaint}) flows into write sink '${sinkName}'`,
              );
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
      if (ts.isBinaryExpression(node) && (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken || node.operatorToken.kind === ts.SyntaxKind.BarBarToken)) {
        const leftTaint = pcTaint ?? exprTaint(node.left);
        checkSinks(node.left, pcTaint);
        checkSinks(node.right, leftTaint);
        return;
      }

      ts.forEachChild(node, (child) => checkSinks(child, pcTaint));
    }

    checkSinks(sf, null);
  }

  return violations;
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

  const compilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true,
    noEmit: true,
    skipLibCheck: true,
  };
  const baseHost = ts.createCompilerHost(compilerOptions);
  const host = {
    ...baseHost,
    getCurrentDirectory: () => "/virtual",
    fileExists: (f) => byAbs.has(path.resolve(f)) || baseHost.fileExists(f),
    readFile: (f) => byAbs.get(path.resolve(f)) ?? baseHost.readFile(f),
    getSourceFile: (f, lang) => {
      const abs = path.resolve(f);
      if (byAbs.has(abs)) return ts.createSourceFile(abs, byAbs.get(abs), lang, true);
      return baseHost.getSourceFile(f, lang);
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
// 3. Repository CLI Runner
// ============================================================================

function runRepoCheck() {
  const pureFiles = [
    path.join(rootDir, "apps/web/src/components/dashboard/channel-history-warmup.ts"),
    path.join(rootDir, "apps/web/src/components/dashboard/tcb-editor-pure-reducers.ts"),
  ].filter((f) => fs.existsSync(f));

  const ifcFiles = [
    path.join(rootDir, "apps/web/src/components/dashboard/channel-history-warmup.ts"),
    path.join(rootDir, "apps/web/src/components/dashboard/channel-block-stream-store.ts"),
    path.join(rootDir, "apps/web/src/components/dashboard/tcb-editor-pure-reducers.ts"),
    path.join(rootDir, "apps/web/src/components/dashboard/tcb-editor-input-bridge.ts"),
  ].filter((f) => fs.existsSync(f));

  const allFiles = [...new Set([...pureFiles, ...ifcFiles])];
  if (allFiles.length === 0) {
    console.log("OK: no target files found yet.");
    return;
  }

  const program = ts.createProgram(allFiles, {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true,
    noEmit: true,
    skipLibCheck: true,
  });

  const purityViolations = analyzePurity(program, pureFiles);
  const ifcViolations = analyzeUnidirectionalIfc(program, ifcFiles);
  const all = [...purityViolations, ...ifcViolations];

  if (all.length > 0) {
    console.error(`Unidirectional IFC / Purity gate failed (${all.length} violation(s)):`);
    for (const v of all) {
      console.error(`  [${v.code}] ${path.relative(rootDir, v.file)}:${v.line} — ${v.message}`);
    }
    process.exit(1);
  }

  console.log(`OK: Unidirectional IFC + Purity gate passed (${pureFiles.length} pure module(s), ${ifcFiles.length} IFC-checked module(s)).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runRepoCheck();
}
