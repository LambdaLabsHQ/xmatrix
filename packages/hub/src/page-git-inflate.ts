/**
 * zlib inflate (RFC 1950 around RFC 1951) that also reports how many input
 * bytes a stream used.
 */
import { inflateAt as mbtInflateAt } from "#mbt/runtime_policies";

/** Inflates the zlib stream at `start`; `end` is the offset just past it, checksum included. */
export function inflateAt(input: Uint8Array, start: number): { data: Uint8Array; end: number } {
  const res = mbtInflateAt(input, start);
  if (!res.ok) throw new Error(res.error);
  return { data: res.data, end: res.end };
}
