/**
 * Deterministic, lossless encoding for legacy structured-clone values (backed by `#mbt/cbor_crypto`).
 *
 * The byte layout is the `canonical-clone-cbor-v1` contract documented in
 * `docs/architecture/relay-storage-summary-zh.md`. This is intentionally not
 * a general-purpose CBOR implementation: accepting another CBOR spelling or
 * another application tag would make record digests non-portable.
 */
import {
  type CborNode,
  decodeCanonicalCloneCborV1Core,
  digestCanonicalCloneCborV1BytesCore,
  digestCanonicalCloneCborV1Core,
  encodeCanonicalCloneCborV1Core,
  validateFieldPresence,
  validateLogicalRecord,
} from "#mbt/cbor_crypto";
import {
  tailCborApplicationTagsJson,
  tailCborMakePrimitiveNode,
  tailCborParseArrayIndex,
} from "#mbt/protocol_tail";

export const CANONICAL_CLONE_CBOR_V1_ENCODING = "canonical-clone-cbor-v1" as const;

/**
 * Normative application-tag registry shared by Hub, Browser, and CLI codecs.
 *
 * These numbers are wire format, not implementation details. A new logical
 * value must use a new codec version rather than changing this registry.
 */
/** @testonly */
export const CANONICAL_CLONE_CBOR_V1_APPLICATION_TAGS: Readonly<{
  readonly undefined: 60_000;
  readonly hole: 60_001;
  readonly number: 60_002;
  readonly bigint: 60_003;
  readonly date: 60_004;
  readonly arrayBuffer: 60_005;
  readonly arrayBufferView: 60_006;
  readonly object: 60_007;
  readonly fieldPresence: 60_008;
  readonly array: 60_009;
  readonly logicalRecord: 60_010;
  readonly cloneString: 60_011;
}> = Object.freeze(JSON.parse(tailCborApplicationTagsJson()));

const EMPTY_BYTES = new Uint8Array(0);
const EMPTY_STRINGS: string[] = [];
const EMPTY_NUMBERS: number[] = [];
const EMPTY_NODES: CborNode[] = [];

export type CanonicalCloneFieldPresenceState = 0 | 1 | 2;
export type CanonicalCloneFieldPresenceEntry = readonly [
  fieldId: number,
  state: CanonicalCloneFieldPresenceState,
];
export type CanonicalCloneLogicalRecordEntry = readonly [fieldId: number, value: unknown];

export type CanonicalCloneCborV1ErrorCode =
  | "invalid-field-presence"
  | "invalid-logical-record"
  | "malformed-cbor"
  | "shared-identity"
  | "unsupported-object"
  | "unsupported-type";

export class CanonicalCloneCborV1Error extends Error {
  readonly code: CanonicalCloneCborV1ErrorCode;

  constructor(code: CanonicalCloneCborV1ErrorCode, message: string) {
    super(message);
    this.name = "CanonicalCloneCborV1Error";
    this.code = code;
  }
}

function fail(code: CanonicalCloneCborV1ErrorCode, message: string): never {
  throw new CanonicalCloneCborV1Error(code, message);
}

/** Explicit tag-60008 value for a descriptor's stable field-id registry. */
export class CanonicalCloneFieldPresence {
  readonly entries: readonly CanonicalCloneFieldPresenceEntry[];

  constructor(entries: Iterable<CanonicalCloneFieldPresenceEntry>) {
    const raw = [...entries];
    const fieldIds: number[] = Array.from({ length: raw.length });
    const states: number[] = Array.from({ length: raw.length });
    for (let i = 0; i < raw.length; i += 1) {
      const [fieldId, state] = raw[i]!;
      fieldIds[i] = typeof fieldId === "number" ? fieldId : Number.NaN;
      states[i] = typeof state === "number" && Number.isInteger(state) ? state : -1;
    }
    const res = validateFieldPresence(fieldIds, states);
    if (!res.ok) {
      fail("invalid-field-presence", res.errorMessage ?? "invalid field presence");
    }
    const normalized: CanonicalCloneFieldPresenceEntry[] = Array.from({ length: res.fieldIds.length });
    for (let i = 0; i < res.fieldIds.length; i += 1) {
      normalized[i] = Object.freeze([
        res.fieldIds[i]!,
        res.states[i]! as CanonicalCloneFieldPresenceState,
      ] as const);
    }
    this.entries = Object.freeze(normalized);
    Object.freeze(this);
  }
}

/** Explicit tag-60010 value. Exactly one direct field must be tag 60008. */
export class CanonicalCloneLogicalRecord {
  readonly entries: readonly CanonicalCloneLogicalRecordEntry[];

  constructor(entries: Iterable<CanonicalCloneLogicalRecordEntry>) {
    const raw = [...entries];
    const fieldIds: number[] = Array.from({ length: raw.length });
    const isPresence: boolean[] = Array.from({ length: raw.length });
    for (let i = 0; i < raw.length; i += 1) {
      const [fieldId, value] = raw[i]!;
      fieldIds[i] = typeof fieldId === "number" ? fieldId : Number.NaN;
      isPresence[i] = value instanceof CanonicalCloneFieldPresence;
    }
    const res = validateLogicalRecord(fieldIds, isPresence);
    if (!res.ok) {
      fail("invalid-logical-record", res.errorMessage ?? "invalid logical record");
    }
    const normalized: CanonicalCloneLogicalRecordEntry[] = Array.from({ length: res.order.length });
    for (let i = 0; i < res.order.length; i += 1) {
      const [fieldId, value] = raw[res.order[i]!]!;
      normalized[i] = Object.freeze([fieldId, value] as const);
    }
    this.entries = Object.freeze(normalized);
    Object.freeze(this);
  }
}

export function canonicalCloneFieldPresence(
  entries: Iterable<CanonicalCloneFieldPresenceEntry>,
): CanonicalCloneFieldPresence {
  return new CanonicalCloneFieldPresence(entries);
}

export function canonicalCloneLogicalRecord(
  entries: Iterable<CanonicalCloneLogicalRecordEntry>,
): CanonicalCloneLogicalRecord {
  return new CanonicalCloneLogicalRecord(entries);
}

/** Encode one complete logical value. The returned bytes are newly owned. */
export function encodeCanonicalCloneCborV1(value: unknown): Uint8Array {
  const node = toCborNode(value, new WeakSet<object>(), "$");
  const res = encodeCanonicalCloneCborV1Core(node);
  if (!res.ok || !res.bytes) {
    fail(
      (res.errorCode ?? "unsupported-object") as CanonicalCloneCborV1ErrorCode,
      res.errorMessage ?? "CBOR encoding failed",
    );
  }
  return res.bytes;
}

/** Decode and validate one complete canonical-clone-cbor-v1 value. */
export function decodeCanonicalCloneCborV1(bytes: Uint8Array): unknown {
  if (!(bytes instanceof Uint8Array)) {
    fail("malformed-cbor", "encoded value must be a Uint8Array");
  }
  const res = decodeCanonicalCloneCborV1Core(bytes);
  if (!res.ok || !res.node) {
    fail(
      (res.errorCode ?? "malformed-cbor") as CanonicalCloneCborV1ErrorCode,
      res.errorMessage ?? "malformed CBOR",
    );
  }
  return fromCborNode(res.node);
}

/** SHA-256(codec id || 0x00 || canonical logical bytes), as lowercase hex. */
export async function digestCanonicalCloneCborV1(value: unknown): Promise<string> {
  const node = toCborNode(value, new WeakSet<object>(), "$");
  const res = digestCanonicalCloneCborV1Core(node);
  if (!res.ok || res.digest === undefined) {
    fail(
      (res.errorCode ?? "unsupported-object") as CanonicalCloneCborV1ErrorCode,
      res.errorMessage ?? "CBOR digest failed",
    );
  }
  return res.digest;
}

/** Validate and digest already-encoded logical bytes using the v1 domain separator. */
export async function digestCanonicalCloneCborV1Bytes(bytes: Uint8Array): Promise<string> {
  if (!(bytes instanceof Uint8Array)) {
    fail("malformed-cbor", "encoded value must be a Uint8Array");
  }
  const res = digestCanonicalCloneCborV1BytesCore(bytes);
  if (!res.ok || res.digest === undefined) {
    fail(
      (res.errorCode ?? "malformed-cbor") as CanonicalCloneCborV1ErrorCode,
      res.errorMessage ?? "malformed CBOR",
    );
  }
  return res.digest;
}

const VIEW_TYPES = [
  DataView,
  Int8Array,
  Uint8Array,
  Uint8ClampedArray,
  Int16Array,
  Uint16Array,
  Int32Array,
  Uint32Array,
  Float32Array,
  Float64Array,
  BigInt64Array,
  BigUint64Array,
] as const;

type TypedArrayConstructor = new (
  buffer: ArrayBuffer,
  byteOffset: number,
  length: number,
) => Exclude<ArrayBufferView, DataView>;

function makeNode(
  kind: number,
  overrides: Partial<{
    boolVal: boolean;
    numVal: number;
    strVal: string;
    bytesVal: Uint8Array;
    intVal: number;
    numVal2: number;
    numVal3: number;
    keys: string[];
    fieldIds: number[];
    states: number[];
    children: CborNode[];
  }> = {},
): CborNode {
  return {
    kind,
    boolVal: overrides.boolVal ?? false,
    numVal: overrides.numVal ?? 0,
    strVal: overrides.strVal ?? "",
    bytesVal: overrides.bytesVal ?? EMPTY_BYTES,
    intVal: overrides.intVal ?? 0,
    numVal2: overrides.numVal2 ?? 0,
    numVal3: overrides.numVal3 ?? 0,
    keys: overrides.keys ?? EMPTY_STRINGS,
    fieldIds: overrides.fieldIds ?? EMPTY_NUMBERS,
    states: overrides.states ?? EMPTY_NUMBERS,
    children: overrides.children ?? EMPTY_NODES,
  };
}

function claimIdentity(value: object, seen: WeakSet<object>, path: string): void {
  if (seen.has(value)) {
    fail("shared-identity", `${path} repeats an object, array, view, or backing-buffer identity`);
  }
  seen.add(value);
}

function validateArrayBuffer(buffer: ArrayBuffer, path: string): Uint8Array {
  if (Object.getPrototypeOf(buffer) !== ArrayBuffer.prototype) {
    fail("unsupported-object", `${path} uses an ArrayBuffer subclass`);
  }
  if ((buffer as ArrayBuffer & { resizable?: boolean }).resizable === true) {
    fail("unsupported-object", `${path} is resizable and has no v1 representation`);
  }
  try {
    void buffer.byteLength;
    return new Uint8Array(buffer);
  } catch {
    fail("unsupported-object", `${path} is a detached ArrayBuffer`);
  }
}

function viewSubtype(value: ArrayBufferView): number {
  const prototype = Object.getPrototypeOf(value);
  const subtype = VIEW_TYPES.findIndex((constructor) => prototype === constructor.prototype);
  if (subtype < 0) fail("unsupported-object", "unsupported TypedArray/DataView subtype or subclass");
  return subtype;
}

function arrayIndex(key: string): number | null {
  const parsed = tailCborParseArrayIndex(key);
  return parsed >= 0 ? parsed : null;
}

type DataDescriptor = PropertyDescriptor & { value: unknown };

function getArrayElementDescriptors(value: unknown[], path: string): Map<number, DataDescriptor> {
  const descriptors = new Map<number, DataDescriptor>();
  for (const key of Reflect.ownKeys(value)) {
    if (key === "length") continue;
    if (typeof key === "symbol") fail("unsupported-type", `${path} contains a symbol key`);
    const index = arrayIndex(key);
    if (index === null || index >= value.length) {
      fail("unsupported-object", `${path} contains non-index array property ${JSON.stringify(key)}`);
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key)!;
    if (!("value" in descriptor)) fail("unsupported-object", `${path}[${index}] is an accessor`);
    if (!descriptor.enumerable) {
      fail("unsupported-object", `${path}[${index}] is non-enumerable and has no v1 representation`);
    }
    descriptors.set(index, descriptor as DataDescriptor);
  }
  return descriptors;
}

function toCborNode(value: unknown, seen: WeakSet<object>, path: string): CborNode {
  if (value === null) return tailCborMakePrimitiveNode(0, false, 0, "", 0);
  if (typeof value === "boolean") return tailCborMakePrimitiveNode(1, value, 0, "", 0);
  if (value === undefined) return tailCborMakePrimitiveNode(2, false, 0, "", 0);
  if (typeof value === "number") return tailCborMakePrimitiveNode(4, false, value, "", 0);
  if (typeof value === "bigint") {
    const negative = value < 0n;
    const magnitude = negative ? -value : value;
    return tailCborMakePrimitiveNode(5, false, 0, magnitude === 0n ? "" : magnitude.toString(16), negative ? 1 : 0);
  }
  if (typeof value === "string") return tailCborMakePrimitiveNode(13, false, 0, value, 0);
  if (typeof value !== "object") {
    fail("unsupported-type", `${path} contains unsupported ${typeof value}`);
  }

  claimIdentity(value, seen, path);

  if (value instanceof CanonicalCloneFieldPresence) {
    if (Object.getPrototypeOf(value) !== CanonicalCloneFieldPresence.prototype) {
      fail("unsupported-object", `${path} uses a field-presence subclass`);
    }
    const fieldIds: number[] = Array.from({ length: value.entries.length });
    const states: number[] = Array.from({ length: value.entries.length });
    for (let i = 0; i < value.entries.length; i += 1) {
      fieldIds[i] = value.entries[i]![0];
      states[i] = value.entries[i]![1];
    }
    return makeNode(10, { fieldIds, states });
  }

  if (value instanceof CanonicalCloneLogicalRecord) {
    if (Object.getPrototypeOf(value) !== CanonicalCloneLogicalRecord.prototype) {
      fail("unsupported-object", `${path} uses a logical-record subclass`);
    }
    const fieldIds: number[] = Array.from({ length: value.entries.length });
    const children: CborNode[] = Array.from({ length: value.entries.length });
    for (let i = 0; i < value.entries.length; i += 1) {
      const [fieldId, fieldValue] = value.entries[i]!;
      fieldIds[i] = fieldId;
      children[i] = toCborNode(fieldValue, seen, `${path}.field(${fieldId})`);
    }
    return makeNode(12, { fieldIds, children });
  }

  if (value instanceof Date) {
    if (Object.getPrototypeOf(value) !== Date.prototype) {
      fail("unsupported-object", `${path} uses a Date subclass`);
    }
    const epochMillis = Date.prototype.getTime.call(value);
    return makeNode(6, { boolVal: !Number.isNaN(epochMillis), numVal: epochMillis });
  }

  if (value instanceof ArrayBuffer) {
    return makeNode(7, { bytesVal: validateArrayBuffer(value, path) });
  }

  if (ArrayBuffer.isView(value)) {
    const view = value as ArrayBufferView;
    let subtype: number;
    let byteOffset: number;
    let logicalLength: number;
    try {
      subtype = viewSubtype(view);
      byteOffset = view.byteOffset;
      logicalLength = subtype === 0
        ? view.byteLength
        : (view as ArrayBufferView & { readonly length: number }).length;
    } catch (error) {
      if (error instanceof CanonicalCloneCborV1Error) throw error;
      fail("unsupported-object", `${path} is a detached or invalid ArrayBuffer view`);
    }
    const backing = view.buffer;
    if (!(backing instanceof ArrayBuffer)) {
      fail("unsupported-object", `${path} has a non-ArrayBuffer backing store`);
    }
    claimIdentity(backing, seen, `${path}.buffer`);
    const bytesVal = validateArrayBuffer(backing, `${path}.buffer`);
    return makeNode(8, {
      intVal: subtype,
      numVal2: byteOffset,
      numVal3: logicalLength,
      bytesVal,
    });
  }

  if (Array.isArray(value)) {
    if (Object.getPrototypeOf(value) !== Array.prototype) {
      fail("unsupported-object", `${path} uses a non-standard array prototype`);
    }
    const descriptors = getArrayElementDescriptors(value, path);
    const children: CborNode[] = Array.from({ length: value.length });
    for (let i = 0; i < value.length; i += 1) {
      const descriptor = descriptors.get(i);
      children[i] = descriptor
        ? toCborNode(descriptor.value, seen, `${path}[${i}]`)
        : makeNode(3);
    }
    return makeNode(11, { children });
  }

  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    fail("unsupported-object", `${path} is not a plain or null-prototype object`);
  }
  const keys: string[] = [];
  const children: CborNode[] = [];
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key === "symbol") fail("unsupported-type", `${path} contains a symbol key`);
    const descriptor = Object.getOwnPropertyDescriptor(value, key)!;
    if (!("value" in descriptor)) fail("unsupported-object", `${path}.${key} is an accessor`);
    if (!descriptor.enumerable) {
      fail("unsupported-object", `${path}.${key} is non-enumerable and has no v1 representation`);
    }
    keys.push(key);
    children.push(toCborNode(descriptor.value, seen, `${path}.${key}`));
  }
  return makeNode(9, { boolVal: prototype === null, keys, children });
}

function exactArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return copy.buffer;
}

function fromCborNode(node: CborNode): unknown {
  switch (node.kind) {
    case 0:
      return null;
    case 1:
      return node.boolVal;
    case 2:
      return undefined;
    case 4:
      return node.numVal;
    case 5: {
      if (node.strVal.length === 0) return 0n;
      const magnitude = BigInt(`0x${node.strVal}`);
      return node.intVal === 1 ? -magnitude : magnitude;
    }
    case 6:
      return node.boolVal ? new Date(node.numVal) : new Date(Number.NaN);
    case 7:
      return exactArrayBuffer(node.bytesVal);
    case 8: {
      const buffer = exactArrayBuffer(node.bytesVal);
      const constructor = VIEW_TYPES[node.intVal]!;
      if (node.intVal === 0) return new DataView(buffer, node.numVal2, node.numVal3);
      return new (constructor as TypedArrayConstructor)(buffer, node.numVal2, node.numVal3);
    }
    case 9: {
      const result: Record<string, unknown> = node.boolVal ? Object.create(null) : {};
      for (let i = 0; i < node.keys.length; i += 1) {
        Object.defineProperty(result, node.keys[i]!, {
          configurable: true,
          enumerable: true,
          value: fromCborNode(node.children[i]!),
          writable: true,
        });
      }
      return result;
    }
    case 10: {
      const entries: CanonicalCloneFieldPresenceEntry[] = Array.from({ length: node.fieldIds.length });
      for (let i = 0; i < node.fieldIds.length; i += 1) {
        entries[i] = [node.fieldIds[i]!, node.states[i]! as CanonicalCloneFieldPresenceState];
      }
      return new CanonicalCloneFieldPresence(entries);
    }
    case 11: {
      const result: unknown[] = [];
      result.length = node.children.length;
      for (let i = 0; i < node.children.length; i += 1) {
        const child = node.children[i]!;
        if (child.kind !== 3) result[i] = fromCborNode(child);
      }
      return result;
    }
    case 12: {
      const entries: CanonicalCloneLogicalRecordEntry[] = Array.from({ length: node.fieldIds.length });
      for (let i = 0; i < node.fieldIds.length; i += 1) {
        entries[i] = [node.fieldIds[i]!, fromCborNode(node.children[i]!)];
      }
      return new CanonicalCloneLogicalRecord(entries);
    }
    case 13:
      return node.strVal;
    default:
      fail("malformed-cbor", "unsupported decoded CBOR node kind");
  }
}
