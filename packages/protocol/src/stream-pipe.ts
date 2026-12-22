/**
 * Pure functional stream-processing primitives (`pipeStream`, `pipeValue`, composable
 * stream operators, and immutable keyed-list folds).
 *
 * No singletons, no classes, no state-machine enums — each stream owns only the
 * values flowing through its pipeline.
 */

export type StreamEmit<T> = (value: T) => void;
export type PipeOperator<A, B> = (next: StreamEmit<B>) => StreamEmit<A>;

/** @testonly Left-to-right value pipeline: `pipeValue(x, f, g) === g(f(x))`. */
export function pipeValue<A, B>(a: A, ab: (a: A) => B): B;
export function pipeValue<A, B, C>(a: A, ab: (a: A) => B, bc: (b: B) => C): C;
export function pipeValue<A, B, C, D>(a: A, ab: (a: A) => B, bc: (b: B) => C, cd: (c: C) => D): D;
export function pipeValue<A, B, C, D, E>(a: A, ab: (a: A) => B, bc: (b: B) => C, cd: (c: C) => D, de: (d: D) => E): E;
export function pipeValue<A, B, C, D, E, F>(
  a: A,
  ab: (a: A) => B,
  bc: (b: B) => C,
  cd: (c: C) => D,
  de: (d: D) => E,
  ef: (e: E) => F,
): F;
export function pipeValue(initial: unknown, ...fns: ReadonlyArray<(value: unknown) => unknown>): unknown {
  let acc = initial;
  for (const fn of fns) acc = fn(acc);
  return acc;
}

/** Left-to-right stream operator composition: `pipeStream(op1, op2)(sink) === op1(op2(sink))`. */
export function pipeStream<A, B>(op1: PipeOperator<A, B>): PipeOperator<A, B>;
export function pipeStream<A, B, C>(op1: PipeOperator<A, B>, op2: PipeOperator<B, C>): PipeOperator<A, C>;
export function pipeStream<A, B, C, D>(op1: PipeOperator<A, B>, op2: PipeOperator<B, C>, op3: PipeOperator<C, D>): PipeOperator<A, D>;
export function pipeStream<A, B, C, D, E>(
  op1: PipeOperator<A, B>,
  op2: PipeOperator<B, C>,
  op3: PipeOperator<C, D>,
  op4: PipeOperator<D, E>,
): PipeOperator<A, E>;
export function pipeStream<A, B, C, D, E, F>(
  op1: PipeOperator<A, B>,
  op2: PipeOperator<B, C>,
  op3: PipeOperator<C, D>,
  op4: PipeOperator<D, E>,
  op5: PipeOperator<E, F>,
): PipeOperator<A, F>;
export function pipeStream(...ops: ReadonlyArray<PipeOperator<unknown, unknown>>): PipeOperator<unknown, unknown> {
  return (sink) => {
    let emit = sink;
    for (let i = ops.length - 1; i >= 0; i -= 1) {
      emit = ops[i]!(emit);
    }
    return emit;
  };
}

/** Transforms each emitted value with `fn`. */
export function mapStream<A, B>(fn: (value: A) => B): PipeOperator<A, B> {
  return (next) => (value) => next(fn(value));
}

/** Emits only values satisfying `pred`. */
export function filterStream<A, B extends A>(pred: (value: A) => value is B): PipeOperator<A, B>;
export function filterStream<A>(pred: (value: A) => boolean): PipeOperator<A, A>;
export function filterStream<A>(pred: (value: A) => boolean): PipeOperator<A, A> {
  return (next) => (value) => {
    if (pred(value)) next(value);
  };
}

/** Expands each emitted value into zero or more downstream values in order. */
export function flatMapStream<A, B>(fn: (value: A) => readonly B[]): PipeOperator<A, B> {
  return (next) => (value) => {
    for (const item of fn(value)) next(item);
  };
}

/** Pure stream fold: emits every accumulated value `acc = fn(acc, value)`. */
export function scanStream<A, B>(fn: (acc: B, value: A) => B, seed: B): PipeOperator<A, B> {
  return (next) => {
    let acc = seed;
    return (value) => {
      acc = fn(acc, value);
      next(acc);
    };
  };
}

/** Suppresses consecutive values deemed equal by `equals`. */
export function dedupStream<A>(equals: (prev: A, next: A) => boolean): PipeOperator<A, A> {
  return (next) => {
    let hasPrev = false;
    let prev: A;
    return (value) => {
      if (hasPrev && equals(prev, value)) return;
      hasPrev = true;
      prev = value;
      next(value);
    };
  };
}

/** Pairs each emitted value with its predecessor (`[seed, first]`, `[first, second]`, ...). */
export function pairwiseStream<A>(seed: A): PipeOperator<A, readonly [A, A]> {
  return (next) => {
    let prev = seed;
    return (value) => {
      const pair: readonly [A, A] = [prev, value];
      prev = value;
      next(pair);
    };
  };
}

/**
 * Pure immutable keyed-record fold: guarantees every key appears at most once in the
 * returned `readonly T[]`, preserving `===` reference identity on no-op deletions.
 */
export function upsertByKey<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
  entry: T,
  keep: boolean,
): readonly T[] {
  const targetKey = keyOf(entry);
  const existingIndex = items.findIndex((item) => keyOf(item) === targetKey);
  if (!keep) {
    if (existingIndex < 0) return items;
    const next = [...items.slice(0, existingIndex), ...items.slice(existingIndex + 1)];
    return next;
  }
  if (existingIndex < 0) return [...items, entry];
  const next = items.slice();
  next[existingIndex] = entry;
  return next;
}

/**
 * Pure immutable filter that returns the original `items` reference when every item
 * satisfies `pred` (zero allocation, `===` stability for React subscriptions).
 */
export function filterRecords<T>(
  items: readonly T[],
  pred: (item: T) => boolean,
): readonly T[] {
  let dropped = false;
  for (const item of items) {
    if (!pred(item)) {
      dropped = true;
      break;
    }
  }
  return dropped ? items.filter(pred) : items;
}
