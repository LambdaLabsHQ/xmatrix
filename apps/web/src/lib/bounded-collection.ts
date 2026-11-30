/** Inserts `value` as the newest entry of `map` and drops the oldest entry once `map` passes `limit`. */
export function setBounded<K, V>(map: Map<K, V>, key: K, value: V, limit: number): void {
  map.delete(key);
  map.set(key, value);
  if (map.size > limit) map.delete(map.keys().next().value as K);
}

/** Adds `value` as the newest entry of `set` and drops the oldest entry once `set` passes `limit`. */
export function addBounded<T>(set: Set<T>, value: T, limit: number): void {
  set.delete(value);
  set.add(value);
  if (set.size > limit) set.delete(set.keys().next().value as T);
}
