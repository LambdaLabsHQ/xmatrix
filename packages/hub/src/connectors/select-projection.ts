import { ProviderRequestError } from "./http";

const FORBIDDEN = new Set(["__proto__", "constructor", "prototype"]);
const IDENT = /^[A-Za-z_$][A-Za-z0-9_$-]{0,127}$/u;
const MAX_EXPR_LENGTH = 500;
const MAX_DEPTH = 12;
const MAX_FIELDS = 32;
const MAX_ARRAY_ITEMS = 500;

export interface SelectStep {
  readonly key: string;
  readonly array: boolean;
}

export interface SelectField {
  readonly alias: string;
  readonly hasAlias?: boolean;
  readonly steps: readonly SelectStep[];
  readonly children?: readonly SelectField[];
}

export interface SelectProjection {
  readonly fields: readonly SelectField[];
  readonly singleValue: boolean;
  readonly rootArray?: boolean;
}

function fail(reason: string): never {
  throw new ProviderRequestError(400, `Invalid select projection: ${reason}`);
}

export function parseSelectProjection(expression: string): SelectProjection {
  const source = expression.trim();
  if (!source) fail("empty expression");
  if (source.length > MAX_EXPR_LENGTH) fail(`expression exceeds ${MAX_EXPR_LENGTH} characters`);
  let index = 0;

  const skip = () => {
    while (index < source.length && /\s/u.test(source[index]!)) index += 1;
  };
  const consume = (ch: string): boolean => {
    skip();
    if (source[index] !== ch) return false;
    index += 1;
    return true;
  };
  const readIdent = (): string => {
    skip();
    const start = index;
    while (index < source.length && /[A-Za-z0-9_$-]/u.test(source[index]!)) index += 1;
    const token = source.slice(start, index);
    if (!token || !IDENT.test(token)) fail(`expected field name near "${source.slice(start, start + 24)}"`);
    if (FORBIDDEN.has(token)) fail(`forbidden field name "${token}"`);
    return token;
  };
  const finishStep = (key: string): SelectStep => {
    if (!source.startsWith("[]", index)) return { key, array: false };
    index += 2;
    return { key, array: true };
  };

  const parseFieldList = (depth: number, braced: boolean): SelectField[] => {
    if (depth > MAX_DEPTH) fail("projection nesting exceeds limit (12)");
    const fields: SelectField[] = [];
    const seen = new Set<string>();
    while (true) {
      if (fields.length >= MAX_FIELDS) fail(`too many projected fields (maximum ${MAX_FIELDS})`);
      const first = readIdent();
      let alias: string | undefined;
      let head = first;
      if (!source.startsWith("[]", index) && consume(":")) {
        alias = first;
        head = readIdent();
      }
      const steps: SelectStep[] = [finishStep(head)];
      let children: SelectField[] | undefined;
      while (true) {
        if (consume("{")) {
          children = parseFieldList(depth + 1, true);
          break;
        }
        if (!consume(".")) break;
        if (consume("{")) {
          children = parseFieldList(depth + 1, true);
          break;
        }
        steps.push(finishStep(readIdent()));
      }
      if (steps.length > MAX_DEPTH) fail("field path is too deep");
      const outAlias = alias ?? steps[steps.length - 1]!.key;
      if (seen.has(outAlias)) fail(`duplicate projected output key "${outAlias}"`);
      seen.add(outAlias);
      fields.push({ alias: outAlias, ...(alias ? { hasAlias: true } : {}), steps, ...(children ? { children } : {}) });
      if (consume(",")) continue;
      if (braced && !consume("}")) fail('expected "}" to close field selection');
      break;
    }
    return fields;
  };

  skip();
  let rootArray = false;
  if (source.startsWith("[]", index)) {
    rootArray = true;
    index += 2;
    skip();
    if (index >= source.length) return { fields: [], singleValue: true, rootArray: true };
    if (!consume(".") && source[index] !== "{") fail('expected "." or "{" after leading "[]"');
  }
  const braced = consume("{");
  const fields = parseFieldList(0, braced);
  skip();
  if (index < source.length) fail(`unexpected trailing text "${source.slice(index, index + 24)}"`);
  return { fields, singleValue: !braced && fields.length === 1 && !fields[0]!.hasAlias, ...(rootArray ? { rootArray: true } : {}) };
}

function evaluateSteps(
  current: unknown,
  steps: readonly SelectStep[],
  stepIndex: number,
  children?: readonly SelectField[],
): unknown {
  if (current === null || current === undefined) return current;
  if (stepIndex >= steps.length) {
    if (!children) return current;
    return Array.isArray(current)
      ? current.slice(0, MAX_ARRAY_ITEMS).map(item => projectObject(item, children))
      : projectObject(current, children);
  }
  if (Array.isArray(current)) {
    return current.slice(0, MAX_ARRAY_ITEMS).map(item => evaluateSteps(item, steps, stepIndex, children));
  }
  if (typeof current !== "object") return undefined;
  const step = steps[stepIndex]!;
  const record = current as Record<string, unknown>;
  const next = Object.hasOwn(record, step.key) ? record[step.key] : undefined;
  if (!step.array) return evaluateSteps(next, steps, stepIndex + 1, children);
  if (!Array.isArray(next)) return next === undefined || next === null ? next : [];
  return next.slice(0, MAX_ARRAY_ITEMS).map(item => evaluateSteps(item, steps, stepIndex + 1, children));
}

function projectObject(value: unknown, fields: readonly SelectField[]): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.slice(0, MAX_ARRAY_ITEMS).map(item => projectObject(item, fields));
  if (typeof value !== "object") return undefined;
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    const picked = evaluateSteps(value, field.steps, 0, field.children);
    if (picked !== undefined) out[field.alias] = picked;
  }
  return out;
}

export function applySelectProjection(value: unknown, projection: SelectProjection): unknown {
  if (projection.rootArray) {
    if (!Array.isArray(value)) return value === undefined || value === null ? value : [];
    const sliced = value.slice(0, MAX_ARRAY_ITEMS);
    if (!projection.fields.length) return sliced;
    return projection.singleValue
      ? sliced.map(item => evaluateSteps(item, projection.fields[0]!.steps, 0, projection.fields[0]!.children))
      : sliced.map(item => projectObject(item, projection.fields));
  }
  if (projection.singleValue) {
    const field = projection.fields[0]!;
    return evaluateSteps(value, field.steps, 0, field.children);
  }
  return projectObject(value, projection.fields);
}
