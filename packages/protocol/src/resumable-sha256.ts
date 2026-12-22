/**
 * Synchronous SHA-256 whose state can be saved between requests (backed by `#mbt/cbor_crypto`).
 */
import {
  sha256BytesCount,
  sha256DigestBytes,
  sha256DigestHex,
  sha256New,
  sha256Resume,
  sha256Save,
  sha256Update,
  verifyMultipartSha256Chain as mbtVerifyMultipartSha256Chain,
} from "#mbt/cbor_crypto";

/** Standard FIPS 180-4 SHA-256 initial chaining state (H0) in lowercase hex. */
export const SHA256_INITIAL_STATE =
  "6a09e667bb67ae853c6ef372a54ff53a510e527f9b05688c1f83d9ab5be0cd19";

export interface MultipartSha256PartRecord {
  readonly etag: string;
  readonly inState: string;
  readonly outState: string;
}

/**
 * Proves by induction that `partCount` independently hashed parts concatenate
 * to `expectedDigest`:
 *   1. Part 1 started from `SHA256_INITIAL_STATE`.
 *   2. Every subsequent part `k` started from `part[k - 1].outState`.
 *   3. The final part produced `expectedDigest`.
 * Returns the ordered part ETags if and only if the entire chain holds;
 * returns `null` if any part is missing or any link is broken.
 */
export function verifyMultipartSha256Chain(input: {
  partCount: number;
  expectedDigest: string;
  parts: ReadonlyMap<number, MultipartSha256PartRecord>;
}): readonly string[] | null {
  if (
    !Number.isSafeInteger(input.partCount) ||
    input.partCount < 1 ||
    input.partCount > input.parts.size
  ) {
    return null;
  }
  const ordered: Array<MultipartSha256PartRecord | undefined> = [];
  for (let partNumber = 1; partNumber <= input.partCount; partNumber += 1) {
    ordered.push(input.parts.get(partNumber));
  }
  return mbtVerifyMultipartSha256Chain(input.partCount, input.expectedDigest, ordered) ?? null;
}

export class ResumableSha256 {
  readonly #ctx: ReturnType<typeof sha256New>;

  /**
   * Resumes after `processedBytes` (a multiple of 64) whose state was saved by
   * `save()`; with no state, starts a new digest.
   */
  constructor(saved?: { state: string; processedBytes: number }) {
    if (!saved) {
      this.#ctx = sha256New();
      return;
    }
    const resumed = sha256Resume(saved.state, saved.processedBytes);
    if (!resumed) {
      throw new TypeError("SHA-256 state is invalid");
    }
    this.#ctx = resumed;
  }

  get bytes(): number {
    return sha256BytesCount(this.#ctx);
  }

  update(data: Uint8Array): void {
    sha256Update(this.#ctx, data);
  }

  /** The state to resume from; only on a block boundary, which every whole part ends on. */
  save(): string {
    const saved = sha256Save(this.#ctx);
    if (saved === undefined) {
      throw new TypeError("SHA-256 state is saved only on a block boundary");
    }
    return saved;
  }

  /** The lowercase hex digest of everything hashed. */
  digest(): string {
    return sha256DigestHex(this.#ctx);
  }

  /** The raw 32-byte digest of everything hashed. */
  digestBytes(): Uint8Array {
    return sha256DigestBytes(this.#ctx);
  }
}
