#!/usr/bin/env node
/**
 * xMatrix Pure Unidirectional IFC-DSL Compiler (`scripts/compile-ifc-dsl.mjs`).
 *
 * Parses `packages/core-mbt/ifc/unidirectional_doc.ifc`, statically checks:
 *   1. Strict atomic integrity lattice (`L3 > L2 > L1 > L0`, no union levels).
 *   2. Strict purity & immutability (no `var`/`mut`, no field/variable reassignment,
 *      no ambient clock/random/DOM/IO calls).
 *   3. Explicit AND implicit (`pc`) information-flow non-interference:
 *      - Expression integrity = min of all inputs read.
 *      - `if cond { a } else { b }` lowers branch `pc` to `min(pc, level(cond))`.
 *      - State field update `f: expr` requires `min(pc, level(expr)) >= level(f)`.
 *      - Unpacking a low field (`let x = s.preview_body_hash`) keeps `L1`, so
 *        repacking it into an `L2`/`L3` field or `AtomicCommitPlan` fails at compile time.
 *      - Emitting `AtomicCommitPlan(body, ver, settled)` requires `pc >= L2` and all
 *        three arguments `>= L2`; partial/split body-or-ledger effects are unexpressible.
 *   4. Terminal `sink` declarations MUST return `Void`.
 *
 * Emits `packages/core-mbt/mbt/unidirectional_ifc_generated.mbt` with MoonBit
 * structs, reducers, and Z3 `proof_ensure` Goguen-Meseguer inductive trace
 * non-interference lemmas.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { argv, exit } from "node:process";
import { fileURLToPath } from "node:url";

const fs = { readFileSync, writeFileSync, existsSync };
const path = { dirname, join, resolve };
const process = { argv, exit };
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_SRC = join(repoRoot, "packages/core-mbt/ifc/unidirectional_doc.ifc");
const DEFAULT_OUT = join(repoRoot, "packages/core-mbt/mbt/unidirectional_ifc_generated.mbt");

export const LEVEL_RANK = Object.freeze({ L0: 0, L1: 1, L2: 2, L3: 3 });
const RANK_TO_LEVEL = Object.freeze(["L0", "L1", "L2", "L3"]);

const FORBIDDEN_IMPURE_KEYWORDS = new Set([
  "var", "mut", "while", "for", "loop", "throw", "try", "catch", "eval", "async", "await",
]);
const FORBIDDEN_AMBIENT_ROOTS = new Set([
  "Date", "Math", "performance", "crypto", "window", "document", "globalThis",
  "localStorage", "sessionStorage", "indexedDB", "fetch", "process", "console",
]);

function minRank(a, b) {
  return a < b ? a : b;
}

export class IfcCompileError extends Error {
  constructor(code, message, line = 0) {
    super(line > 0 ? `[${code}] line ${line}: ${message}` : `[${code}] ${message}`);
    this.name = "IfcCompileError";
    this.code = code;
    this.line = line;
  }
}

// --- Lexer ---

function tokenize(source) {
  const tokens = [];
  let i = 0;
  let line = 1;
  const n = source.length;
  while (i < n) {
    const ch = source[i];
    if (ch === "\n") {
      line += 1;
      i += 1;
      continue;
    }
    if (/\s/u.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === "/" && source[i + 1] === "/") {
      while (i < n && source[i] !== "\n") i += 1;
      continue;
    }
    const two = source.slice(i, i + 2);
    if (["->", ">=", "<=", "==", "!=", "&&", "||", "+=", "-=", "++", "--"].includes(two)) {
      if (two === "+=" || two === "-=" || two === "++" || two === "--") {
        throw new IfcCompileError("IMPURE_MUTATION", `Mutable operator '${two}' is forbidden in pure IFC-DSL`, line);
      }
      tokens.push({ kind: "op", value: two, line });
      i += 2;
      continue;
    }
    if ("{}()[];,:|><+-=.".includes(ch)) {
      tokens.push({ kind: "sym", value: ch, line });
      i += 1;
      continue;
    }
    if (/[0-9]/u.test(ch)) {
      const start = i;
      while (i < n && /[0-9]/u.test(source[i])) i += 1;
      tokens.push({ kind: "int", value: source.slice(start, i), line });
      continue;
    }
    if (/[A-Za-z_]/u.test(ch)) {
      const start = i;
      while (i < n && /[A-Za-z0-9_]/u.test(source[i])) i += 1;
      const word = source.slice(start, i);
      if (FORBIDDEN_IMPURE_KEYWORDS.has(word)) {
        throw new IfcCompileError("IMPURE_SYNTAX", `Impure/mutable keyword '${word}' is forbidden in pure IFC-DSL`, line);
      }
      tokens.push({ kind: "ident", value: word, line });
      continue;
    }
    throw new IfcCompileError("LEX_ERROR", `Unexpected character '${ch}'`, line);
  }
  tokens.push({ kind: "eof", value: "", line });
  return tokens;
}

// --- Parser ---

class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.pos = 0;
  }

  peek(offset = 0) {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }

  next() {
    const t = this.peek();
    this.pos += 1;
    return t;
  }

  expect(kind, value) {
    const t = this.next();
    if (t.kind !== kind || (value !== undefined && t.value !== value)) {
      throw new IfcCompileError(
        "PARSE_ERROR",
        `Expected ${value ? `'${value}'` : kind}, got '${t.value || t.kind}'`,
        t.line,
      );
    }
    return t;
  }

  match(kind, value) {
    const t = this.peek();
    if (t.kind === kind && (value === undefined || t.value === value)) {
      this.pos += 1;
      return true;
    }
    return false;
  }

  parseLevel() {
    const t = this.expect("ident");
    if (!(t.value in LEVEL_RANK)) {
      throw new IfcCompileError("INVALID_LEVEL", `Unknown integrity level '${t.value}'`, t.line);
    }
    if (this.peek().kind === "sym" && this.peek().value === "|") {
      throw new IfcCompileError(
        "UNION_LEVEL_FORBIDDEN",
        `Union integrity levels (like '${t.value} | ...') are forbidden; every level must be an atomic singleton`,
        t.line,
      );
    }
    return { name: t.value, rank: LEVEL_RANK[t.value], line: t.line };
  }

  parseProgram() {
    let lattice = null;
    let state = null;
    let effect = null;
    const reducers = [];
    const sinks = [];

    while (this.peek().kind !== "eof") {
      const t = this.peek();
      if (t.kind === "ident" && t.value === "lattice") {
        lattice = this.parseLattice();
      } else if (t.kind === "ident" && t.value === "state") {
        state = this.parseState();
      } else if (t.kind === "ident" && t.value === "effect") {
        effect = this.parseEffect();
      } else if (t.kind === "ident" && t.value === "pure") {
        reducers.push(this.parseReducer());
      } else if (t.kind === "ident" && t.value === "reducer") {
        throw new IfcCompileError("MISSING_PURE", "Every reducer must be explicitly declared `pure reducer`", t.line);
      } else if (t.kind === "ident" && t.value === "sink") {
        sinks.push(this.parseSink());
      } else {
        throw new IfcCompileError("PARSE_ERROR", `Unexpected top-level token '${t.value}'`, t.line);
      }
    }

    if (!lattice || !state || !effect) {
      throw new IfcCompileError("INCOMPLETE_PROGRAM", "IFC-DSL program must declare lattice, state, and effect");
    }
    return { lattice, state, effect, reducers, sinks };
  }

  parseLattice() {
    const start = this.expect("ident", "lattice");
    const name = this.expect("ident").value;
    this.expect("sym", "=");
    const order = [this.expect("ident").value];
    while (this.match("sym", ">")) {
      order.push(this.expect("ident").value);
    }
    this.expect("sym", ";");
    const expected = ["L3", "L2", "L1", "L0"];
    if (order.length !== expected.length || order.some((v, idx) => v !== expected[idx])) {
      throw new IfcCompileError(
        "INVALID_LATTICE",
        `Lattice '${name}' must be strictly 'L3 > L2 > L1 > L0', got '${order.join(" > ")}'`,
        start.line,
      );
    }
    return { name, order, line: start.line };
  }

  parseState() {
    const start = this.expect("ident", "state");
    const name = this.expect("ident").value;
    this.expect("sym", "{");
    const fields = [];
    while (!this.match("sym", "}")) {
      const level = this.parseLevel();
      const fieldName = this.expect("ident").value;
      this.expect("sym", ":");
      const typeName = this.expect("ident").value;
      this.expect("sym", ";");
      fields.push({ name: fieldName, level: level.name, rank: level.rank, type: typeName, line: level.line });
    }
    return { name, fields, line: start.line };
  }

  parseEffect() {
    const start = this.expect("ident", "effect");
    const name = this.expect("ident").value;
    this.expect("sym", "=");
    const variants = [];
    do {
      const vTok = this.expect("ident");
      const params = [];
      if (this.match("sym", "(")) {
        if (!this.match("sym", ")")) {
          do {
            const pName = this.expect("ident").value;
            this.expect("sym", ":");
            const pType = this.expect("ident").value;
            params.push({ name: pName, type: pType });
          } while (this.match("sym", ","));
          this.expect("sym", ")");
        }
      }
      variants.push({ name: vTok.value, params, line: vTok.line });
    } while (this.match("sym", "|"));
    this.expect("sym", ";");
    return { name, variants, line: start.line };
  }

  parseSink() {
    const start = this.expect("ident", "sink");
    const name = this.expect("ident").value;
    this.expect("sym", "(");
    const level = this.parseLevel();
    const paramName = this.expect("ident").value;
    this.expect("sym", ":");
    const paramType = this.expect("ident").value;
    this.expect("sym", ")");
    this.expect("op", "->");
    const retTok = this.expect("ident");
    this.expect("sym", ";");
    return { name, level: level.name, rank: level.rank, paramName, paramType, returnType: retTok.value, line: start.line };
  }

  parseReducer() {
    const start = this.expect("ident", "pure");
    this.expect("ident", "reducer");
    const name = this.expect("ident").value;
    this.expect("sym", "(");
    const stateParamName = this.expect("ident").value;
    this.expect("sym", ":");
    const stateParamType = this.expect("ident").value;
    const params = [];
    while (this.match("sym", ",")) {
      if (this.peek().kind === "sym" && this.peek().value === ")") break;
      const level = this.parseLevel();
      const pName = this.expect("ident").value;
      this.expect("sym", ":");
      const pType = this.expect("ident").value;
      params.push({ name: pName, level: level.name, rank: level.rank, type: pType, line: level.line });
    }
    this.expect("sym", ")");
    this.expect("op", "->");
    this.expect("sym", "(");
    const retStateType = this.expect("ident").value;
    this.expect("sym", ",");
    const retEffectType = this.expect("ident").value;
    this.expect("sym", ")");
    this.expect("sym", "{");

    const bindings = [];
    while (this.peek().kind === "ident" && this.peek().value === "let") {
      bindings.push(this.parseLet());
    }
    // Reject bare assignment statements (mutation).
    if (this.peek().kind === "ident" && (this.peek(1).value === "=" || this.peek(1).value === ".")) {
      const bad = this.peek();
      if (this.peek(1).value === "=") {
        throw new IfcCompileError("IMPURE_REASSIGN", `Reassignment to '${bad.value}' is forbidden; all bindings are immutable`, bad.line);
      }
      if (this.peek(1).value === "." && this.peek(3).value === "=") {
        throw new IfcCompileError("IMPURE_FIELD_WRITE", `In-place field mutation on '${bad.value}' is forbidden`, bad.line);
      }
    }

    this.expect("sym", "(");
    const resultStateExpr = this.parseExpr();
    this.expect("sym", ",");
    const resultEffectExpr = this.parseExpr();
    this.expect("sym", ")");
    this.expect("sym", "}");

    return {
      name,
      stateParamName,
      stateParamType,
      params,
      retStateType,
      retEffectType,
      bindings,
      resultStateExpr,
      resultEffectExpr,
      line: start.line,
    };
  }

  parseLet() {
    const start = this.expect("ident", "let");
    const name = this.expect("ident").value;
    let declaredLevel = null;
    let declaredType = null;
    if (this.match("sym", ":")) {
      declaredLevel = this.parseLevel();
      declaredType = this.expect("ident").value;
    }
    this.expect("sym", "=");
    const expr = this.parseExpr();
    this.expect("sym", ";");
    return { name, declaredLevel, declaredType, expr, line: start.line };
  }

  parseExpr(allowRecord = true) {
    if (this.peek().kind === "ident" && this.peek().value === "if") {
      const start = this.next();
      const cond = this.parseExpr(false);
      this.expect("sym", "{");
      const thenBranch = this.parseExpr(true);
      this.expect("sym", "}");
      this.expect("ident", "else");
      this.expect("sym", "{");
      const elseBranch = this.parseExpr(true);
      this.expect("sym", "}");
      return { kind: "if", cond, thenBranch, elseBranch, line: start.line };
    }
    return this.parseOr(allowRecord);
  }

  parseOr(allowRecord = true) {
    let left = this.parseAnd(allowRecord);
    while (this.peek().kind === "op" && this.peek().value === "||") {
      const op = this.next();
      left = { kind: "binop", op: op.value, left, right: this.parseAnd(allowRecord), line: op.line };
    }
    return left;
  }

  parseAnd(allowRecord = true) {
    let left = this.parseCmp(allowRecord);
    while (this.peek().kind === "op" && this.peek().value === "&&") {
      const op = this.next();
      left = { kind: "binop", op: op.value, left, right: this.parseCmp(allowRecord), line: op.line };
    }
    return left;
  }

  parseCmp(allowRecord = true) {
    let left = this.parseAdd(allowRecord);
    const t = this.peek();
    if ((t.kind === "sym" && (t.value === ">" || t.value === "<")) ||
        (t.kind === "op" && [">=", "<=", "==", "!="].includes(t.value))) {
      this.next();
      left = { kind: "binop", op: t.value, left, right: this.parseAdd(allowRecord), line: t.line };
    }
    return left;
  }

  parseAdd(allowRecord = true) {
    let left = this.parsePrimary(allowRecord);
    while (this.peek().kind === "sym" && (this.peek().value === "+" || this.peek().value === "-")) {
      const op = this.next();
      left = { kind: "binop", op: op.value, left, right: this.parsePrimary(allowRecord), line: op.line };
    }
    return left;
  }

  parsePrimary(allowRecord = true) {
    const t = this.peek();
    if (t.kind === "int") {
      this.next();
      return { kind: "int", value: t.value, line: t.line };
    }
    if (t.kind === "ident" && (t.value === "true" || t.value === "false")) {
      this.next();
      return { kind: "bool", value: t.value === "true", line: t.line };
    }
    if (t.kind === "sym" && t.value === "(") {
      this.next();
      const inner = this.parseExpr(true);
      this.expect("sym", ")");
      return inner;
    }
    if (t.kind === "ident") {
      const id = this.next();
      if (FORBIDDEN_AMBIENT_ROOTS.has(id.value)) {
        throw new IfcCompileError("IMPURE_AMBIENT_READ", `Ambient/impure root '${id.value}' is forbidden; pass external values explicitly`, id.line);
      }
      // Record construction: DocumentKernel { field: expr, ... }
      if (allowRecord && /^[A-Z]/u.test(id.value) && this.peek().kind === "sym" && this.peek().value === "{") {
        this.next();
        const fields = [];
        while (!this.match("sym", "}")) {
          const fTok = this.expect("ident");
          this.expect("sym", ":");
          const val = this.parseExpr();
          fields.push({ name: fTok.value, expr: val, line: fTok.line });
          this.match("sym", ",");
        }
        return { kind: "record", typeName: id.value, fields, line: id.line };
      }
      // Constructor / call: AtomicCommitPlan(a, b, c)
      if (this.peek().kind === "sym" && this.peek().value === "(") {
        this.next();
        const args = [];
        if (!this.match("sym", ")")) {
          do {
            args.push(this.parseExpr());
          } while (this.match("sym", ","));
          this.expect("sym", ")");
        }
        return { kind: "call", callee: id.value, args, line: id.line };
      }
      // Field access: s.field
      if (this.peek().kind === "sym" && this.peek().value === ".") {
        this.next();
        const fTok = this.expect("ident");
        if (this.peek().kind === "sym" && this.peek().value === "(") {
          throw new IfcCompileError("IMPURE_METHOD_CALL", `Method call '${id.value}.${fTok.value}(...)' is forbidden in pure IFC-DSL`, fTok.line);
        }
        return { kind: "field", target: id.value, field: fTok.value, line: fTok.line };
      }
      return { kind: "ident", name: id.value, line: id.line };
    }
    throw new IfcCompileError("PARSE_ERROR", `Unexpected expression token '${t.value || t.kind}'`, t.line);
  }
}

// --- Static IFC Lattice & Purity Typechecker ---

function typecheckProgram(ast) {
  const stateFields = new Map();
  for (const f of ast.state.fields) {
    if (stateFields.has(f.name)) {
      throw new IfcCompileError("DUPLICATE_FIELD", `Duplicate state field '${f.name}'`, f.line);
    }
    stateFields.set(f.name, f);
  }

  // Enforce indivisible AtomicCommitPlan & forbid split body/ledger write effects.
  const effectVariants = new Map();
  for (const v of ast.effect.variants) {
    effectVariants.set(v.name, v);
  }
  const atomicVariant = effectVariants.get("AtomicCommitPlan");
  if (!atomicVariant || atomicVariant.params.length !== 3) {
    throw new IfcCompileError(
      "SPLIT_COMMIT_FORBIDDEN",
      "Effect must declare indivisible AtomicCommitPlan(next_body_hash, next_version, next_settled_count)",
      ast.effect.line,
    );
  }
  for (const v of ast.effect.variants) {
    if (v.name !== "AtomicCommitPlan" && v.name !== "NoWrite") {
      throw new IfcCompileError(
        "SPLIT_EFFECT_FORBIDDEN",
        `Forbidden effect variant '${v.name}': only indivisible AtomicCommitPlan and NoWrite are allowed`,
        v.line,
      );
    }
  }

  // Enforce RenderSink -> Void and valid parameter type/level.
  const validSinkParamTypes = new Set(["Int", "Int64", "Bool", ast.state.name]);
  for (const s of ast.sinks) {
    if (s.returnType !== "Void") {
      throw new IfcCompileError(
        "NON_VOID_SINK",
        `Render sink '${s.name}' must return 'Void', got '${s.returnType}'`,
        s.line,
      );
    }
    if (!validSinkParamTypes.has(s.paramType)) {
      throw new IfcCompileError(
        "TYPE_ERROR",
        `Render sink '${s.name}' has invalid parameter type '${s.paramType}'`,
        s.line,
      );
    }
    if (s.level && !(s.level in LEVEL_RANK)) {
      throw new IfcCompileError(
        "TYPE_ERROR",
        `Render sink '${s.name}' has unknown integrity level '${s.level}'`,
        s.line,
      );
    }
  }

  const checkedReducers = [];

  for (const r of ast.reducers) {
    if (r.stateParamType !== ast.state.name || r.retStateType !== ast.state.name) {
      throw new IfcCompileError("TYPE_ERROR", `Reducer '${r.name}' state type mismatch`, r.line);
    }
    if (r.retEffectType !== ast.effect.name) {
      throw new IfcCompileError("TYPE_ERROR", `Reducer '${r.name}' effect type mismatch`, r.line);
    }

    const env = new Map();
    env.set(r.stateParamName, { type: ast.state.name, rank: LEVEL_RANK.L3, isStateParam: true });
    for (const p of r.params) {
      if (env.has(p.name)) {
        throw new IfcCompileError("DUPLICATE_PARAM", `Duplicate parameter '${p.name}'`, p.line);
      }
      env.set(p.name, { type: p.type, rank: p.rank, isStateParam: false });
    }

    const maxParamRank = r.params.reduce((acc, p) => Math.max(acc, p.rank), LEVEL_RANK.L0);

    function infer(expr, pcRank) {
      switch (expr.kind) {
        case "int":
          return { type: "Int", rank: pcRank, isIntLiteral: true, emitsCommit: false };
        case "bool":
          return { type: "Bool", rank: pcRank, emitsCommit: false };
        case "ident": {
          if (expr.name === "NoWrite") {
            return { type: ast.effect.name, rank: pcRank, emitsCommit: false };
          }
          const binding = env.get(expr.name);
          if (!binding) {
            throw new IfcCompileError("UNBOUND_IDENT", `Unknown identifier '${expr.name}'`, expr.line);
          }
          return {
            type: binding.type,
            rank: minRank(pcRank, binding.rank),
            emitsCommit: Boolean(binding.emitsCommit),
            exactStateRecord: binding.exactStateRecord,
          };
        }
        case "field": {
          const target = env.get(expr.target);
          if (!target || target.type !== ast.state.name) {
            throw new IfcCompileError("TYPE_ERROR", `Cannot read field '${expr.field}' on '${expr.target}'`, expr.line);
          }
          const sf = stateFields.get(expr.field);
          if (!sf) {
            throw new IfcCompileError("UNKNOWN_FIELD", `Unknown state field '${expr.field}'`, expr.line);
          }
          // Outer record integrity (`target.rank`) MUST bound every field read from it!
          // Reading `.authored_body_hash` from an `L0`/`L1` record yields `min(pc, target.rank, sf.rank)` <= L0/L1.
          const effRank = minRank(pcRank, minRank(target.rank, sf.rank));
          return {
            type: sf.type,
            rank: effRank,
            emitsCommit: false,
            preservedFieldOf: target.isStateParam ? sf.name : null,
          };
        }
        case "binop": {
          const l = infer(expr.left, pcRank);
          const rt = infer(expr.right, pcRank);
          const rank = minRank(pcRank, minRank(l.rank, rt.rank));
          const numericOk = (t) => t === "Int" || t === "Int64";
          if (expr.op === "+" || expr.op === "-") {
            if (!numericOk(l.type) || !numericOk(rt.type)) {
              throw new IfcCompileError("TYPE_ERROR", `Arithmetic '${expr.op}' requires Int/Int64`, expr.line);
            }
            const outType = l.type === "Int64" || rt.type === "Int64" ? "Int64" : "Int";
            return { type: outType, rank, emitsCommit: false };
          }
          if ([">", "<", ">=", "<="].includes(expr.op)) {
            if (!numericOk(l.type) || !numericOk(rt.type)) {
              throw new IfcCompileError("TYPE_ERROR", `Ordering '${expr.op}' requires Int/Int64, got '${l.type}' and '${rt.type}'`, expr.line);
            }
            return { type: "Bool", rank, emitsCommit: false };
          }
          if (expr.op === "==" || expr.op === "!=") {
            const eqCompatible = l.type === rt.type || (numericOk(l.type) && numericOk(rt.type));
            if (!eqCompatible) {
              throw new IfcCompileError("TYPE_ERROR", `Equality '${expr.op}' type mismatch: '${l.type}' vs '${rt.type}'`, expr.line);
            }
            return { type: "Bool", rank, emitsCommit: false };
          }
          if (expr.op === "&&" || expr.op === "||") {
            if (l.type !== "Bool" || rt.type !== "Bool") {
              throw new IfcCompileError("TYPE_ERROR", `Logical '${expr.op}' requires Bool`, expr.line);
            }
            return { type: "Bool", rank, emitsCommit: false };
          }
          throw new IfcCompileError("TYPE_ERROR", `Unknown operator '${expr.op}'`, expr.line);
        }
        case "if": {
          const c = infer(expr.cond, pcRank);
          if (c.type !== "Bool") {
            throw new IfcCompileError("TYPE_ERROR", `Condition in 'if' must be Bool, got '${c.type}'`, expr.line);
          }
          const branchPc = minRank(pcRank, c.rank);
          const tRes = infer(expr.thenBranch, branchPc);
          const eRes = infer(expr.elseBranch, branchPc);
          const compatibleType =
            tRes.type === eRes.type
            || (tRes.isIntLiteral && (eRes.type === "Int" || eRes.type === "Int64"))
            || (eRes.isIntLiteral && (tRes.type === "Int" || tRes.type === "Int64"));
          if (!compatibleType) {
            throw new IfcCompileError("TYPE_ERROR", `Branch type mismatch: '${tRes.type}' vs '${eRes.type}'`, expr.line);
          }
          const outType = tRes.isIntLiteral ? eRes.type : tRes.type;
          let exactStateRecord;
          if (tRes.exactStateRecord && eRes.exactStateRecord) {
            const preservedHighFields = new Set(
              [...tRes.exactStateRecord.preservedHighFields].filter((f) => eRes.exactStateRecord.preservedHighFields.has(f)),
            );
            exactStateRecord = { preservedHighFields };
          }
          return {
            type: outType,
            rank: minRank(branchPc, minRank(tRes.rank, eRes.rank)),
            emitsCommit: tRes.emitsCommit || eRes.emitsCommit,
            ...(exactStateRecord ? { exactStateRecord } : {}),
          };
        }
        case "call": {
          if (expr.callee !== "AtomicCommitPlan") {
            throw new IfcCompileError("UNKNOWN_CALL", `Call to '${expr.callee}' is forbidden; only AtomicCommitPlan(...) is allowed`, expr.line);
          }
          if (expr.args.length !== 3) {
            throw new IfcCompileError("SPLIT_COMMIT_FORBIDDEN", "AtomicCommitPlan requires all 3 arguments (body, version, settled)", expr.line);
          }
          if (pcRank < LEVEL_RANK.L3) {
            throw new IfcCompileError(
              "IMPLICIT_FLOW_VIOLATION",
              `Cannot emit AtomicCommitPlan under non-L3 control-flow pc=${RANK_TO_LEVEL[pcRank]} (requires L3 authored input)`,
              expr.line,
            );
          }
          const expectedTypes = ["Int64", "Int64", "Int"];
          const requiredRanks = [LEVEL_RANK.L3, LEVEL_RANK.L2, LEVEL_RANK.L2];
          let minArgRank = pcRank;
          expr.args.forEach((arg, idx) => {
            const aRes = infer(arg, pcRank);
            const ok = aRes.type === expectedTypes[idx] || (aRes.isIntLiteral && (expectedTypes[idx] === "Int" || expectedTypes[idx] === "Int64"));
            if (!ok) {
              throw new IfcCompileError("TYPE_ERROR", `AtomicCommitPlan arg #${idx + 1} expects ${expectedTypes[idx]}, got ${aRes.type}`, arg.line);
            }
            if (aRes.rank < requiredRanks[idx]) {
              throw new IfcCompileError(
                "REVERSE_FLOW_VIOLATION",
                `AtomicCommitPlan arg #${idx + 1} has integrity ${RANK_TO_LEVEL[aRes.rank]} (requires >= ${RANK_TO_LEVEL[requiredRanks[idx]]})`,
                arg.line,
              );
            }
            minArgRank = minRank(minArgRank, aRes.rank);
          });
          return { type: ast.effect.name, rank: minArgRank, emitsCommit: true };
        }
        case "record": {
          if (expr.typeName !== ast.state.name) {
            throw new IfcCompileError("TYPE_ERROR", `Unknown record type '${expr.typeName}'`, expr.line);
          }
          const seen = new Set();
          const preservedHighFields = new Set();
          for (const f of expr.fields) {
            const sf = stateFields.get(f.name);
            if (!sf) {
              throw new IfcCompileError("UNKNOWN_FIELD", `Unknown state field '${f.name}'`, f.line);
            }
            if (seen.has(f.name)) {
              throw new IfcCompileError("DUPLICATE_FIELD", `Duplicate field '${f.name}' in record`, f.line);
            }
            seen.add(f.name);
            const vRes = infer(f.expr, pcRank);
            const typeOk = vRes.type === sf.type || (vRes.isIntLiteral && (sf.type === "Int" || sf.type === "Int64"));
            if (!typeOk) {
              throw new IfcCompileError("TYPE_ERROR", `Field '${f.name}' expects ${sf.type}, got ${vRes.type}`, f.line);
            }
            const effRank = minRank(pcRank, vRes.rank);
            if (effRank < sf.rank) {
              throw new IfcCompileError(
                "REVERSE_FLOW_VIOLATION",
                `Illegal reverse flow into '${f.name}' (${sf.level}): expression has integrity ${RANK_TO_LEVEL[effRank]} (pc=${RANK_TO_LEVEL[pcRank]})`,
                f.line,
              );
            }
            if (sf.rank >= LEVEL_RANK.L2 && vRes.preservedFieldOf === sf.name) {
              preservedHighFields.add(sf.name);
            }
          }
          for (const sf of ast.state.fields) {
            if (!seen.has(sf.name)) {
              throw new IfcCompileError("MISSING_FIELD", `Record '${expr.typeName}' missing field '${sf.name}'`, expr.line);
            }
          }
          return { type: ast.state.name, rank: pcRank, emitsCommit: false, exactStateRecord: { preservedHighFields } };
        }
        default:
          throw new IfcCompileError("INTERNAL_ERROR", `Unhandled expr kind '${expr.kind}'`);
      }
    }

    for (const b of r.bindings) {
      if (env.has(b.name)) {
        throw new IfcCompileError("IMPURE_SHADOW", `Duplicate binding '${b.name}' in reducer '${r.name}'`, b.line);
      }
      const res = infer(b.expr, LEVEL_RANK.L3);
      if (b.declaredLevel) {
        if (res.rank < b.declaredLevel.rank) {
          throw new IfcCompileError(
            "REVERSE_FLOW_VIOLATION",
            `Binding '${b.name}' declared ${b.declaredLevel.name} cannot receive ${RANK_TO_LEVEL[res.rank]} value`,
            b.line,
          );
        }
        const typeOk = res.type === b.declaredType || (res.isIntLiteral && (b.declaredType === "Int" || b.declaredType === "Int64"));
        if (!typeOk) {
          throw new IfcCompileError("TYPE_ERROR", `Binding '${b.name}' declared ${b.declaredType}, got ${res.type}`, b.line);
        }
        env.set(b.name, {
          type: b.declaredType,
          rank: b.declaredLevel.rank,
          emitsCommit: res.emitsCommit,
          exactStateRecord: res.exactStateRecord,
        });
      } else {
        env.set(b.name, {
          type: res.type,
          rank: res.rank,
          emitsCommit: res.emitsCommit,
          exactStateRecord: res.exactStateRecord,
        });
      }
    }

    const stateOut = infer(r.resultStateExpr, LEVEL_RANK.L3);
    const effectOut = infer(r.resultEffectExpr, LEVEL_RANK.L3);
    if (stateOut.type !== ast.state.name) {
      throw new IfcCompileError("TYPE_ERROR", `Reducer '${r.name}' must return ${ast.state.name}`, r.line);
    }
    if (effectOut.type !== ast.effect.name) {
      throw new IfcCompileError("TYPE_ERROR", `Reducer '${r.name}' must return ${ast.effect.name}`, r.line);
    }

    // Returning a whole `DocumentKernel` record directly (e.g. a low-integrity parameter `L0 low_rec`
    // or a low-branched `if low_flag { s } else { low_rec }`) MUST NOT bypass per-field lattice checks!
    const isDirectStateParam =
      r.resultStateExpr.kind === "ident" && r.resultStateExpr.name === r.stateParamName;
    if (!isDirectStateParam && !stateOut.exactStateRecord) {
      throw new IfcCompileError(
        "REVERSE_FLOW_VIOLATION",
        `Reducer '${r.name}' cannot return an unverified whole '${ast.state.name}' record (rank ${RANK_TO_LEVEL[stateOut.rank]}); construct '${ast.state.name} { ... }' explicitly so every field is checked`,
        r.line,
      );
    }
    if (!isDirectStateParam && stateOut.rank < LEVEL_RANK.L3) {
      throw new IfcCompileError(
        "REVERSE_FLOW_VIOLATION",
        `Reducer '${r.name}' state result has integrity ${RANK_TO_LEVEL[stateOut.rank]} < L3`,
        r.line,
      );
    }

    // Only reducers triggered by an explicit L3 authored event may emit `AtomicCommitPlan`.
    // L2 checkpoint rules may advance committed baseline, NEVER originate a body write plan.
    if (maxParamRank < LEVEL_RANK.L3 && effectOut.emitsCommit) {
      throw new IfcCompileError(
        "CHECKPOINT_WRITE_FORBIDDEN",
        `Reducer '${r.name}' (max input ${RANK_TO_LEVEL[maxParamRank]}) cannot emit AtomicCommitPlan; only L3 authored reducers may emit body write plans`,
        r.line,
      );
    }

    // Low reducers (all event inputs <= L1) are statically guaranteed to emit NoWrite
    // AND preserve every L2/L3 state field verbatim.
    const isLowOnly = maxParamRank <= LEVEL_RANK.L1;
    if (isLowOnly) {
      if (effectOut.emitsCommit) {
        throw new IfcCompileError(
          "LOW_REDUCER_WRITE_FORBIDDEN",
          `Low-integrity reducer '${r.name}' (max input ${RANK_TO_LEVEL[maxParamRank]}) cannot emit AtomicCommitPlan`,
          r.line,
        );
      }
      const preserved = isDirectStateParam
        ? new Set(ast.state.fields.filter((f) => f.rank >= LEVEL_RANK.L2).map((f) => f.name))
        : (stateOut.exactStateRecord?.preservedHighFields ?? new Set());
      for (const sf of ast.state.fields) {
        if (sf.rank >= LEVEL_RANK.L2 && !preserved.has(sf.name)) {
          throw new IfcCompileError(
            "NON_INTERFERENCE_VIOLATION",
            `Low-integrity reducer '${r.name}' must preserve high field '${sf.name}' (${sf.level}) identically`,
            r.line,
          );
        }
      }
    }

    checkedReducers.push({ ...r, maxParamRank, isLowOnly, emitsCommit: effectOut.emitsCommit });
  }

  return { ast, stateFields, checkedReducers };
}

// --- MoonBit + Z3 Codegen ---

function inferFieldTypeForExpr(expr, stateFields, localTypes) {
  if (expr.kind === "field") return stateFields.get(expr.field)?.type ?? "Int";
  if (expr.kind === "ident") return localTypes.get(expr.name) ?? "Int";
  if (expr.kind === "binop") {
    const lt = inferFieldTypeForExpr(expr.left, stateFields, localTypes);
    if (lt === "Int64") return "Int64";
    return inferFieldTypeForExpr(expr.right, stateFields, localTypes);
  }
  return "Int";
}

function emitTypedExprMbt(expr, stateFields, localTypes, targetType = null) {
  switch (expr.kind) {
    case "int":
      return targetType === "Int64" ? `${expr.value}L` : expr.value;
    case "bool":
      return expr.value ? "true" : "false";
    case "ident":
      return expr.name;
    case "field":
      return `${expr.target}.${expr.field}`;
    case "binop": {
      const numType = targetType === "Int64" || inferFieldTypeForExpr(expr.left, stateFields, localTypes) === "Int64" || inferFieldTypeForExpr(expr.right, stateFields, localTypes) === "Int64"
        ? "Int64"
        : "Int";
      const operandType = (expr.op === "&&" || expr.op === "||") ? "Bool" : numType;
      return `(${emitTypedExprMbt(expr.left, stateFields, localTypes, operandType)} ${expr.op} ${emitTypedExprMbt(expr.right, stateFields, localTypes, operandType)})`;
    }
    case "if":
      return `if ${emitTypedExprMbt(expr.cond, stateFields, localTypes, "Bool")} { ${emitTypedExprMbt(expr.thenBranch, stateFields, localTypes, targetType)} } else { ${emitTypedExprMbt(expr.elseBranch, stateFields, localTypes, targetType)} }`;
    case "record":
      return `{\n    ${expr.fields.map((f) => `${f.name}: ${emitTypedExprMbt(f.expr, stateFields, localTypes, stateFields.get(f.name)?.type)}`).join(",\n    ")},\n  }`;
    default:
      throw new IfcCompileError("CODEGEN_ERROR", `Unsupported expr '${expr.kind}'`);
  }
}

function emitEffectCodegen(expr, stateFields, localTypes) {
  if (expr.kind === "ident" && expr.name === "NoWrite") {
    return { kind: "0", body: "0L", version: "0L", settled: "0" };
  }
  if (expr.kind === "call" && expr.callee === "AtomicCommitPlan") {
    return {
      kind: "1",
      body: emitTypedExprMbt(expr.args[0], stateFields, localTypes, "Int64"),
      version: emitTypedExprMbt(expr.args[1], stateFields, localTypes, "Int64"),
      settled: emitTypedExprMbt(expr.args[2], stateFields, localTypes, "Int"),
    };
  }
  if (expr.kind === "if") {
    const cond = emitTypedExprMbt(expr.cond, stateFields, localTypes, "Bool");
    const t = emitEffectCodegen(expr.thenBranch, stateFields, localTypes);
    const e = emitEffectCodegen(expr.elseBranch, stateFields, localTypes);
    return {
      kind: `if ${cond} { ${t.kind} } else { ${e.kind} }`,
      body: `if ${cond} { ${t.body} } else { ${e.body} }`,
      version: `if ${cond} { ${t.version} } else { ${e.version} }`,
      settled: `if ${cond} { ${t.settled} } else { ${e.settled} }`,
    };
  }
  throw new IfcCompileError("CODEGEN_ERROR", `Unsupported effect expression '${expr.kind}'`);
}

function generateMoonBit(checked) {
  const { ast, stateFields, checkedReducers } = checked;
  const lines = [];
  lines.push("// Generated from packages/core-mbt/ifc/unidirectional_doc.ifc via `node scripts/compile-ifc-dsl.mjs --write`. Do not edit by hand.");
  lines.push("//");
  lines.push("// Pure, total, IFC-checked Unidirectional Document Kernel.");
  lines.push("// Every reducer is statically checked against `L3 > L2 > L1 > L0` (explicit + implicit `pc` flow)");
  lines.push("// AND formally verified by Z3 (`moon prove --deny-warn`) for Goguen-Meseguer non-interference.");
  lines.push("");

  lines.push("///|");
  lines.push("pub(all) struct IfcDocState {");
  for (const f of ast.state.fields) {
    lines.push(`  ${f.name} : ${f.type}`);
  }
  lines.push("}");
  lines.push("");

  lines.push("///|");
  lines.push("/// Indivisible write plan output (`write_plan_kind`: 0 = NoWrite, 1 = AtomicCommitPlan).");
  lines.push("pub(all) struct IfcStepOutcome {");
  lines.push("  next : IfcDocState");
  lines.push("  write_plan_kind : Int");
  lines.push("  plan_body_hash : Int64");
  lines.push("  plan_version : Int64");
  lines.push("  plan_settled_count : Int");
  lines.push("}");
  lines.push("");

  // Helper: map any reducer's local bindings + state/effect expressions into concrete MoonBit expressions
  // parameterized by a state identifier, so EVERY reducer (including any newly added `.ifc` rule!)
  // automatically gets a complete Z3 `proof_ensure` AND an independent Z3 Goguen-Meseguer
  // non-interference lemma — zero hardcoded reducer names!
  const highFields = ast.state.fields.filter((f) => f.rank >= LEVEL_RANK.L2);
  const highEq = (a, b) => highFields.map((f) => `${a}.${f.name} == ${b}.${f.name}`).join(" && ");

  function inlineBindings(expr, bindingMap) {
    if (!expr) return expr;
    switch (expr.kind) {
      case "ident":
        return bindingMap.has(expr.name) ? inlineBindings(bindingMap.get(expr.name), bindingMap) : expr;
      case "binop":
        return { ...expr, left: inlineBindings(expr.left, bindingMap), right: inlineBindings(expr.right, bindingMap) };
      case "if":
        return {
          ...expr,
          cond: inlineBindings(expr.cond, bindingMap),
          thenBranch: inlineBindings(expr.thenBranch, bindingMap),
          elseBranch: inlineBindings(expr.elseBranch, bindingMap),
        };
      case "call":
        return { ...expr, args: expr.args.map((a) => inlineBindings(a, bindingMap)) };
      case "record":
        return { ...expr, fields: expr.fields.map((f) => ({ ...f, expr: inlineBindings(f.expr, bindingMap) })) };
      default:
        return expr;
    }
  }

  function hasArithmetic(expr) {
    if (!expr) return false;
    if (expr.kind === "binop" && (expr.op === "+" || expr.op === "-")) return true;
    if (expr.kind === "binop") return hasArithmetic(expr.left) || hasArithmetic(expr.right);
    if (expr.kind === "if") return hasArithmetic(expr.cond) || hasArithmetic(expr.thenBranch) || hasArithmetic(expr.elseBranch);
    if (expr.kind === "record") return expr.fields.some((f) => hasArithmetic(f.expr));
    if (expr.kind === "call") return expr.args.some((a) => hasArithmetic(a));
    return false;
  }

  for (const r of checkedReducers) {
    const localTypes = new Map();
    for (const p of r.params) localTypes.set(p.name, p.type);
    const bindingMap = new Map();
    for (const b of r.bindings) {
      bindingMap.set(b.name, b.expr);
      if (b.declaredType) localTypes.set(b.name, b.declaredType);
    }

    const inlinedState = inlineBindings(r.resultStateExpr, bindingMap);
    const inlinedEffect = inlineBindings(r.resultEffectExpr, bindingMap);
    const effSpec = emitEffectCodegen(inlinedEffect, stateFields, localTypes);
    const needsIntBounds = hasArithmetic(inlinedState) || hasArithmetic(inlinedEffect);

    const fnName = `ifc_dsl_${r.name}`;
    lines.push("///|");
    lines.push(`#export_name("${fnName}")`);
    const paramDecls = [`${r.stateParamName} : IfcDocState`, ...r.params.map((p) => `${p.name} : ${p.type}`)];
    lines.push(`pub fn ${fnName}(`);
    for (const pd of paramDecls) lines.push(`  ${pd},`);
    lines.push(") -> IfcStepOutcome where {");

    if (needsIntBounds) {
      const boundClauses = ast.state.fields
        .filter((f) => f.type === "Int" || f.type === "Int64")
        .map((f) =>
          f.type === "Int64"
            ? `${r.stateParamName}.${f.name} >= 0L && ${r.stateParamName}.${f.name} < 9007199254740990L`
            : `${r.stateParamName}.${f.name} >= 0 && ${r.stateParamName}.${f.name} < 1000000000`,
        );
      for (const p of r.params) {
        if (p.type === "Int") boundClauses.push(`${p.name} >= 0 && ${p.name} < 1000000000`);
        if (p.type === "Int64") boundClauses.push(`${p.name} >= 0L && ${p.name} < 9007199254740990L`);
      }
      lines.push(`  proof_require: ${boundClauses.join(" && ")},`);
    }

    // Emit exact Z3 postcondition for EVERY reducer's high fields + WritePlan (never empty!).
    if (r.isLowOnly) {
      const eqClauses = highFields.map((f) => `out.next.${f.name} == ${r.stateParamName}.${f.name}`).join(" && ");
      lines.push(`  proof_ensure: out => out.write_plan_kind == 0 && out.plan_body_hash == 0L && out.plan_version == 0L && out.plan_settled_count == 0 && ${eqClauses},`);
    } else {
      const fieldEnsures = [];
      if (inlinedState.kind === "record") {
        for (const f of inlinedState.fields) {
          const sf = stateFields.get(f.name);
          if (sf && sf.rank >= LEVEL_RANK.L2) {
            fieldEnsures.push(`out.next.${f.name} == (${emitTypedExprMbt(f.expr, stateFields, localTypes, sf.type)})`);
          }
        }
      } else {
        for (const sf of highFields) {
          fieldEnsures.push(`out.next.${sf.name} == ${r.stateParamName}.${sf.name}`);
        }
      }
      lines.push(`  proof_ensure: out => ${fieldEnsures.join(" && ")},`);
      lines.push(`  proof_ensure: out => out.write_plan_kind == (${effSpec.kind}) && out.plan_body_hash == (${effSpec.body}) && out.plan_version == (${effSpec.version}) && out.plan_settled_count == (${effSpec.settled}),`);
    }

    lines.push("} {");

    const untypedBindingMap = new Map();
    for (const b of r.bindings) {
      if (b.declaredType) {
        const rhs = inlineBindings(b.expr, untypedBindingMap);
        lines.push(`  let ${b.name} : ${b.declaredType} = ${emitTypedExprMbt(rhs, stateFields, localTypes, b.declaredType)}`);
      } else {
        untypedBindingMap.set(b.name, inlineBindings(b.expr, untypedBindingMap));
      }
    }
    const stateExpr = inlineBindings(r.resultStateExpr, untypedBindingMap);
    const effectExpr = inlineBindings(r.resultEffectExpr, untypedBindingMap);

    lines.push(`  let next : IfcDocState = ${emitTypedExprMbt(stateExpr, stateFields, localTypes, ast.state.name)}`);
    const eff = emitEffectCodegen(effectExpr, stateFields, localTypes);
    lines.push(`  {`);
    lines.push(`    next,`);
    lines.push(`    write_plan_kind: ${eff.kind},`);
    lines.push(`    plan_body_hash: ${eff.body},`);
    lines.push(`    plan_version: ${eff.version},`);
    lines.push(`    plan_settled_count: ${eff.settled},`);
    lines.push(`  }`);
    lines.push("}");
    lines.push("");

    // Automatically generate a Z3 Goguen-Meseguer Non-Interference Lemma for EVERY reducer `r`!
    // Fixes all high-integrity parameters (`>= L2`) while allowing BOTH states' low fields AND
    // all low-integrity parameters (`<= L1`) to vary independently, proving identical high outputs & WritePlan.
    const niFnName = `ifc_dsl_ni_${r.name}_holds`;
    const highParams = r.params.filter((p) => p.rank >= LEVEL_RANK.L2);
    const lowParams = r.params.filter((p) => p.rank <= LEVEL_RANK.L1);
    const niParams = [
      "s1 : IfcDocState",
      "s2 : IfcDocState",
      ...highParams.map((p) => `${p.name} : ${p.type}`),
      ...lowParams.map((p) => `${p.name}_a : ${p.type}`),
      ...lowParams.map((p) => `${p.name}_b : ${p.type}`),
    ];
    const callArgs1 = ["s1", ...r.params.map((p) => (p.rank >= LEVEL_RANK.L2 ? p.name : `${p.name}_a`))];
    const callArgs2 = ["s2", ...r.params.map((p) => (p.rank >= LEVEL_RANK.L2 ? p.name : `${p.name}_b`))];
    const niReqs = [highEq("s1", "s2")];
    if (needsIntBounds) {
      for (const sName of ["s1", "s2"]) {
        for (const f of ast.state.fields) {
          if (f.type === "Int") niReqs.push(`${sName}.${f.name} >= 0 && ${sName}.${f.name} < 1000000000`);
          if (f.type === "Int64") niReqs.push(`${sName}.${f.name} >= 0L && ${sName}.${f.name} < 9007199254740990L`);
        }
      }
      for (const p of highParams) {
        if (p.type === "Int") niReqs.push(`${p.name} >= 0 && ${p.name} < 1000000000`);
        if (p.type === "Int64") niReqs.push(`${p.name} >= 0L && ${p.name} < 9007199254740990L`);
      }
      for (const p of lowParams) {
        for (const suf of ["_a", "_b"]) {
          if (p.type === "Int") niReqs.push(`${p.name}${suf} >= 0 && ${p.name}${suf} < 1000000000`);
          if (p.type === "Int64") niReqs.push(`${p.name}${suf} >= 0L && ${p.name}${suf} < 9007199254740990L`);
        }
      }
    }

    lines.push("///|");
    lines.push(`/// Auto-generated Z3 Goguen-Meseguer Non-Interference Lemma for '${r.name}':`);
    lines.push(`/// identical high inputs on any two high-equivalent states (with arbitrary differing low`);
    lines.push(`/// state fields and low inputs) preserve high-equivalence and emit identical WritePlans.`);
    lines.push(`#export_name("${niFnName}")`);
    lines.push(`pub fn ${niFnName}(`);
    for (const np of niParams) lines.push(`  ${np},`);
    lines.push(") -> Bool where {");
    lines.push(`  proof_require: ${niReqs.join(" && ")},`);
    lines.push("  proof_ensure: ok => ok == true,");
    lines.push("} {");
    lines.push(`  let o1 = ${fnName}(${callArgs1.join(", ")})`);
    lines.push(`  let o2 = ${fnName}(${callArgs2.join(", ")})`);
    lines.push(`  ${highEq("o1.next", "o2.next")} && o1.write_plan_kind == o2.write_plan_kind && o1.plan_body_hash == o2.plan_body_hash && o1.plan_version == o2.plan_version && o1.plan_settled_count == o2.plan_settled_count`);
    lines.push("}");
    lines.push("");
  }

  return lines.join("\n");
}

export function compileIfcDsl(source) {
  const tokens = tokenize(source);
  const ast = new Parser(tokens).parseProgram();
  const checked = typecheckProgram(ast);
  const moonbit = generateMoonBit(checked);
  return { ast, checked, moonbit };
}

function main() {
  const writeMode = process.argv.includes("--write");
  const checkMode = process.argv.includes("--check") || !writeMode;
  const srcPath = DEFAULT_SRC;
  const outPath = DEFAULT_OUT;
  const source = fs.readFileSync(srcPath, "utf8");
  const { moonbit } = compileIfcDsl(source);

  if (writeMode) {
    fs.writeFileSync(outPath, moonbit, "utf8");
    console.log(`OK: compiled ${path.relative(rootDir, srcPath)} -> ${path.relative(rootDir, outPath)}`);
    return;
  }
  if (checkMode) {
    const existing = fs.existsSync(outPath) ? fs.readFileSync(outPath, "utf8").replace(/\r\n/gu, "\n") : null;
    if (existing !== moonbit) {
      console.error(`IFC-DSL generated artifact out of date: ${path.relative(rootDir, outPath)}`);
      console.error("Run `node scripts/compile-ifc-dsl.mjs --write` to regenerate.");
      process.exit(1);
    }
    console.log("OK: IFC-DSL compiled cleanly with zero drift.");
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
