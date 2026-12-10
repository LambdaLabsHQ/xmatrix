// Vendored from norn-lang/norn@071ab292601705a832cc3b63c49054a0a0429b24; Apache-2.0. Regenerate with scripts/vendor-norn-core.mjs.
// Whether a reported value has the form its request asked for (docs/types.md §5a).
import type { Form, ReportForm } from "../frontend/check/forms.js";
import { number, show, variant, type Value } from "./value.js";
import {
  ExpectAny,
  ExpectBool,
  ExpectFloat,
  ExpectInt,
  ExpectJson,
  ExpectString,
  ExpectUnit,
  TagBool,
  TagFloat,
  TagInt,
  TagList,
  TagOther,
  TagRecord,
  TagString,
  TagUnit,
  baseFormMatches,
  checkRecordField,
  checkRecordShape,
  decodeGate,
  type expectedBaseForm,
  type jsonValueTag,
} from "./generated/decode_core.js";

/** Structured path error for form/payload validation: reports every mismatch at once. */
export interface FormPathError {
  path: string;
  expected: string;
  found: string;
}

/** Collects ALL path mismatches `(path, expected, found)` in one pass. */
export function mismatchAll(
  value: Value,
  report: ReportForm,
  options: { ignoreExtraFields?: boolean } = {},
): FormPathError[] {
  const errors: FormPathError[] = [];
  const pending: [Value, Form, string][] = [[value, report.form, "$"]];
  while (pending.length > 0) {
    const [found, form, path] = pending.pop()!;
    if (form.kind === "any") continue;
    if (form.kind === "base") {
      if (form.name === "json") continue;
      if (found.type !== form.name) errors.push({ path, expected: form.name, found: found.type });
    } else if (form.kind === "list") {
      if (found.type !== "list") {
        errors.push({ path, expected: "a list", found: found.type });
      } else {
        for (let i = found.values.length - 1; i >= 0; i--) {
          pending.push([found.values[i]!, form.element, `${path}[${i}]`]);
        }
      }
    } else if (form.kind === "tuple") {
      if (found.type !== "tuple" || found.values.length !== form.elements.length) {
        errors.push({ path, expected: `a tuple of ${form.elements.length}`, found: found.type === "tuple" ? `tuple of ${found.values.length}` : found.type });
      } else {
        for (let i = found.values.length - 1; i >= 0; i--) {
          pending.push([found.values[i]!, form.elements[i]!, `${path}[${i}]`]);
        }
      }
    } else {
      const definition = report.definitions[form.name];
      if (!definition || definition.kind === "host") continue;
      if (definition.kind === "record") {
        if (found.type !== "record") {
          errors.push({ path, expected: form.name, found: found.type });
          continue;
        }
        const names = Object.keys(found.fields);
        if (!options.ignoreExtraFields) {
          for (const extra of names) {
            if (!definition.fields.some((f) => f.name === extra)) {
              errors.push({ path: `${path}.${extra}`, expected: `one of ${definition.fields.map((f) => f.name).join(", ")}`, found: `unexpected field ${extra}` });
            }
          }
        }
        for (let i = definition.fields.length - 1; i >= 0; i--) {
          const field = definition.fields[i]!;
          const hasField = Object.hasOwn(found.fields, field.name);
          if (!hasField) {
            errors.push({ path: `${path}.${field.name}`, expected: `${form.name} field ${field.name}`, found: "missing" });
          } else {
            pending.push([found.fields[field.name]!, field.form, `${path}.${field.name}`]);
          }
        }
      } else {
        const constructor = found.type === "variant" ? definition.constructors.find((ctor) => ctor.name === found.name) : undefined;
        if (found.type !== "variant" || constructor === undefined) {
          errors.push({ path, expected: `one of ${definition.constructors.map((ctor) => ctor.name).join(", ")}`, found: found.type === "variant" ? found.name : found.type });
        } else if (found.args.length !== constructor.args.length) {
          errors.push({ path, expected: `${constructor.name} with ${constructor.args.length} value${constructor.args.length === 1 ? "" : "s"}`, found: `${found.args.length} (${show(found)})` });
        } else {
          for (let i = found.args.length - 1; i >= 0; i--) {
            pending.push([found.args[i]!, constructor.args[i]!, `${path}.${constructor.name}[${i}]`]);
          }
        }
      }
    }
  }
  return errors;
}

/** Null when the value fits; otherwise what does not, in words for whoever answered. */
export function mismatch(value: Value, report: ReportForm): string | null {
  const pending: [Value, Form][] = [[value, report.form]];
  for (let pair = pending.pop(); pair !== undefined; pair = pending.pop()) {
    const [found, form] = pair;
    if (form.kind === "any") continue;
    if (form.kind === "base") {
      if (form.name === "json") continue;
      if (found.type !== form.name) return `expected ${form.name}, found ${found.type}`;
    } else if (form.kind === "list") {
      if (found.type !== "list") return `expected a list, found ${found.type}`;
      for (const item of found.values) pending.push([item, form.element]);
    } else if (form.kind === "tuple") {
      if (found.type !== "tuple" || found.values.length !== form.elements.length) return `expected a tuple of ${form.elements.length}`;
      found.values.forEach((item, index) => pending.push([item, form.elements[index]!]));
    } else {
      const definition = report.definitions[form.name]!;
      if (definition.kind === "host") continue; // Only the host can make or check one of these.
      if (definition.kind === "record") {
        if (found.type !== "record") return `expected ${form.name}, found ${found.type}`;
        const names = Object.keys(found.fields);
        if (names.length !== definition.fields.length) return `expected the fields of ${form.name}: ${definition.fields.map((field) => field.name).join(", ")}`;
        for (const field of definition.fields) {
          if (!Object.hasOwn(found.fields, field.name)) return `${form.name} needs the field ${field.name}`;
          pending.push([found.fields[field.name]!, field.form]);
        }
      } else {
        const constructor = found.type === "variant" ? definition.constructors.find((ctor) => ctor.name === found.name) : undefined;
        if (found.type !== "variant" || constructor === undefined) return `expected one of ${definition.constructors.map((ctor) => ctor.name).join(", ")}`;
        if (found.args.length !== constructor.args.length) return `${constructor.name} takes ${constructor.args.length} value${constructor.args.length === 1 ? "" : "s"}`;
        found.args.forEach((item, index) => pending.push([item, constructor.args[index]!]));
      }
    }
  }
  return null;
}

function toJsonValueTag(value: Value): jsonValueTag {
  switch (value.type) {
    case "int": return TagInt;
    case "float": return TagFloat;
    case "string": return TagString;
    case "bool": return TagBool;
    case "unit": return TagUnit;
    case "list": return TagList;
    case "record": return TagRecord;
    default: return TagOther;
  }
}

function toExpectedBase(name: string): expectedBaseForm | null {
  switch (name) {
    case "json": return ExpectJson;
    case "int": return ExpectInt;
    case "float": return ExpectFloat;
    case "string": return ExpectString;
    case "bool": return ExpectBool;
    case "unit": return ExpectUnit;
    default: return null;
  }
}

/**
 * Validates (and coerces JSON numbers->float / null->None for option<T>) a decoded
 * JSON value against its statically elaborated target `ReportForm`.
 * Backed by Z3-proved `core/decode.norn` (`decodeGate`, `baseFormMatches`,
 * `checkRecordField`, `checkRecordShape`).
 */
export function decodeWithForm(
  value: Value,
  report: ReportForm,
): { ok: true; value: Value } | { ok: false; error: string } {
  const check = (found: Value, form: Form, path: string): { ok: true; value: Value } | { ok: false; error: string } => {
    if (form.kind === "any") {
      return baseFormMatches(ExpectAny, toJsonValueTag(found)) ? { ok: true, value: found } : { ok: false, error: `${path}: invalid value` };
    }
    if (form.kind === "base") {
      const expected = toExpectedBase(form.name);
      if (expected !== null) {
        if (!baseFormMatches(expected, toJsonValueTag(found))) {
          return { ok: false, error: `${path}: expected ${form.name}, found ${found.type}` };
        }
        if (form.name === "float" && found.type === "int") {
          return { ok: true, value: number(Number(found.value)) };
        }
        return { ok: true, value: found };
      }
      if (found.type !== form.name) {
        return { ok: false, error: `${path}: expected ${form.name}, found ${found.type}` };
      }
      return { ok: true, value: found };
    }
    if (form.kind === "list") {
      if (found.type !== "list") return { ok: false, error: `${path}: expected list, found ${found.type}` };
      const out: Value[] = [];
      for (let i = 0; i < found.values.length; i++) {
        const elem = check(found.values[i]!, form.element, `${path}[${i}]`);
        if (!elem.ok) return elem;
        out.push(elem.value);
      }
      return { ok: true, value: { type: "list", values: out } };
    }
    if (form.kind === "tuple") {
      const items = found.type === "tuple" || found.type === "list" ? found.values : null;
      if (items === null || items.length !== form.elements.length) {
        return { ok: false, error: `${path}: expected tuple of ${form.elements.length}` };
      }
      const out: Value[] = [];
      for (let i = 0; i < form.elements.length; i++) {
        const elem = check(items[i]!, form.elements[i]!, `${path}[${i}]`);
        if (!elem.ok) return elem;
        out.push(elem.value);
      }
      return { ok: true, value: { type: "tuple", values: out } };
    }
    const definition = report.definitions[form.name];
    if (!definition || definition.kind === "host") return { ok: true, value: found };
    if (definition.kind === "record") {
      if (found.type !== "record") return { ok: false, error: `${path}: expected ${form.name}, found ${found.type}` };
      const fields: Record<string, Value> = Object.create(null);
      let firstError: string | null = null;
      for (const field of definition.fields) {
        const hasField = Object.hasOwn(found.fields, field.name);
        if (!hasField) {
          const decision = checkRecordField(false, false);
          if (decision.tag === "FieldMissing") {
            firstError ??= `${path}.${field.name}: missing field ${field.name} on ${form.name}`;
          }
          continue;
        }
        const res = check(found.fields[field.name]!, field.form, `${path}.${field.name}`);
        const decision = checkRecordField(true, res.ok);
        if (decision.tag !== "FieldOk") {
          firstError ??= res.ok ? `${path}.${field.name}: mismatch` : res.error;
        } else if (res.ok) {
          fields[field.name] = res.value;
        }
      }
      const allowed = new Set(definition.fields.map((f) => f.name));
      const extraKeys = Object.keys(found.fields).filter((k) => !allowed.has(k));
      const shapeDecision = checkRecordShape(firstError === null, extraKeys.length, false);
      if (shapeDecision.tag === "DecodeErr") {
        return { ok: false, error: firstError ?? `${path}: unexpected field ${extraKeys[0]} on ${form.name}` };
      }
      return { ok: true, value: { type: "record", fields } };
    }
    // Variant (including `option<T>` JSON null / non-null representation).
    if (form.name.startsWith("option<") && found.type !== "variant") {
      const someCtor = definition.constructors.find((c) => c.name === "Some");
      if (found.type === "unit") return { ok: true, value: variant("None") };
      if (someCtor && someCtor.args.length === 1) {
        const inner = check(found, someCtor.args[0]!, path);
        if (!inner.ok) return inner;
        return { ok: true, value: variant("Some", inner.value) };
      }
    }
    if (found.type === "string") {
      const ctor = definition.constructors.find((c) => c.name === found.value && c.args.length === 0);
      if (ctor) return { ok: true, value: variant(ctor.name) };
    }
    if (found.type === "record") {
      const keys = Object.keys(found.fields);
      if (keys.length === 1) {
        const ctor = definition.constructors.find((c) => c.name === keys[0]! && c.args.length > 0);
        const payload = ctor ? found.fields[ctor.name] : undefined;
        if (ctor && payload?.type === "list" && payload.values.length === ctor.args.length) {
          const outArgs: Value[] = [];
          for (let i = 0; i < ctor.args.length; i++) {
            const argRes = check(payload.values[i]!, ctor.args[i]!, `${path}.${ctor.name}[${i}]`);
            if (!argRes.ok) return argRes;
            outArgs.push(argRes.value);
          }
          return { ok: true, value: variant(ctor.name, ...outArgs) };
        }
      }
    }
    const ctor = found.type === "variant" ? definition.constructors.find((c) => c.name === found.name) : undefined;
    if (found.type !== "variant" || !ctor || found.args.length !== ctor.args.length) {
      return { ok: false, error: `${path}: expected ${form.name}, found ${show(found)}` };
    }
    const outArgs: Value[] = [];
    for (let i = 0; i < ctor.args.length; i++) {
      const argRes = check(found.args[i]!, ctor.args[i]!, `${path}.${ctor.name}[${i}]`);
      if (!argRes.ok) return argRes;
      outArgs.push(argRes.value);
    }
    return { ok: true, value: variant(ctor.name, ...outArgs) };
  };

  const checked = check(value, report.form, "$");
  const gate = decodeGate(true, false, checked.ok);
  if (!checked.ok) return checked;
  if (gate.tag === "DecodeErr") return { ok: false, error: gate._0 };
  return { ok: true, value: checked.value };
}
