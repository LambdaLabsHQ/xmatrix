// Generated from packages/protocol/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface CborDecodeResult {
  readonly ok: boolean;
  readonly errorCode?: string | undefined;
  readonly errorMessage?: string | undefined;
  readonly node?: CborNode | undefined;
}

export interface CborDigestResult {
  readonly ok: boolean;
  readonly errorCode?: string | undefined;
  readonly errorMessage?: string | undefined;
  readonly digest?: string | undefined;
}

export interface CborEncodeResult {
  readonly ok: boolean;
  readonly errorCode?: string | undefined;
  readonly errorMessage?: string | undefined;
  readonly bytes?: Uint8Array | undefined;
}

export interface CborNode {
  readonly kind: number;
  readonly boolVal: boolean;
  readonly numVal: number;
  readonly strVal: string;
  readonly bytesVal: Uint8Array;
  readonly intVal: number;
  readonly numVal2: number;
  readonly numVal3: number;
  readonly keys: string[];
  readonly fieldIds: number[];
  readonly states: number[];
  readonly children: CborNode[];
}

export interface FieldPresenceValidateResult {
  readonly ok: boolean;
  readonly errorMessage?: string | undefined;
  readonly fieldIds: number[];
  readonly states: number[];
}

export interface LogicalRecordValidateResult {
  readonly ok: boolean;
  readonly errorMessage?: string | undefined;
  readonly order: number[];
}

export interface MultipartSha256PartInput {
  readonly etag: string;
  readonly inState: string;
  readonly outState: string;
}

export interface ParseAttachmentAuthorityResult {
  readonly ok: boolean;
  readonly errorCode?: string | undefined;
  readonly errorMessage?: string | undefined;
  readonly authority?: RawAttachmentAuthority | undefined;
}

export interface RawAgentBlockStreamAbort {
  readonly requestId?: string | undefined;
  readonly channelId: string;
  readonly blockId: string;
  readonly reason?: string | undefined;
}

export interface RawAgentBlockStreamClose {
  readonly requestId: string;
  readonly channelId: string;
  readonly blockId: string;
  readonly finalBody?: string | undefined;
  readonly finalReplyExecutionId?: string | undefined;
  readonly hasLaunch: boolean;
  readonly launch: boolean;
  readonly hasWait: boolean;
  readonly wait: boolean;
  readonly hasReadThroughSequence: boolean;
  readonly readThroughSequence: number;
  readonly hasMetadata: boolean;
}

export interface RawAgentBlockStreamDelta {
  readonly channelId: string;
  readonly blockId: string;
  readonly seq: number;
  readonly append: string;
}

export interface RawAgentBlockStreamOpen {
  readonly requestId?: string | undefined;
  readonly channelId: string;
  readonly blockId: string;
  readonly mode: string;
  readonly placement?: RawBlockStreamPlacement | undefined;
  readonly initialText?: string | undefined;
  readonly baseBody?: string | undefined;
  readonly hasExpectedEntityVersion: boolean;
  readonly expectedEntityVersion: number;
}

export interface RawAttachmentAuthority {
  readonly attachment: RawAttachmentDescriptor;
  readonly object: RawProjectionObjectRef;
}

export interface RawAttachmentDescriptor {
  readonly id: string;
  readonly name: string;
  readonly mimeType: string;
  readonly size: number;
  readonly version: number;
  readonly hasDurationMs: boolean;
  readonly durationMs: number;
  readonly hasWidth: boolean;
  readonly width: number;
  readonly hasHeight: boolean;
  readonly height: number;
  readonly transcodingStatus?: string | undefined;
}

export interface RawAttachmentUploadPaths {
  readonly single: string;
  readonly multipart: string;
  readonly partPrefix: string;
  readonly scopeSuffix: string;
  readonly complete: string;
}

export interface RawBlockPlacementChildDiff {
  readonly blockId: string;
  readonly position: string;
  readonly hasEntityVersion: boolean;
  readonly entityVersion: number;
}

export interface RawBlockStreamPlacement {
  readonly afterMessageId?: string | undefined;
  readonly underMessageId?: string | undefined;
  readonly replyToMessageId?: string | undefined;
}

export interface RawBlockStreamPlacementResult {
  readonly status: number;
  readonly placement?: RawBlockStreamPlacement | undefined;
}

export interface RawHumanChannelBlockState {
  readonly channelId: string;
  readonly blockId: string;
  readonly entityVersion: number;
  readonly liveRev: number;
  readonly status: string;
  readonly body?: string | undefined;
  readonly hasBaseLiveRev: boolean;
  readonly baseLiveRev: number;
  readonly append?: string | undefined;
  readonly hasFrom: boolean;
  readonly placement?: RawBlockStreamPlacement | undefined;
  readonly hasSince: boolean;
  readonly since: number;
}

export interface RawProjectionObjectRef {
  readonly objectKey: string;
  readonly contentHash: string;
  readonly encodedBytes: number;
  readonly checksum: string;
}

export interface RawUnifiedBlockDiffFrame {
  readonly frameType: string;
  readonly containerId: string;
  readonly containerKind: string;
  readonly blockId: string;
  readonly updatedAt: string;
  readonly collapsed: boolean;
  readonly summary?: string | undefined;
  readonly hasEntityVersion: boolean;
  readonly entityVersion: number;
  readonly homeContainerId?: string | undefined;
  readonly action?: string | undefined;
  readonly position?: string | undefined;
  readonly hasParentBlockId: boolean;
  readonly parentBlockId?: string | undefined;
  readonly role?: string | undefined;
  readonly hasLocalSequence: boolean;
  readonly localSequence: number;
  readonly movedChildren?: readonly RawBlockPlacementChildDiff[] | undefined;
  readonly homeContainerKind?: string | undefined;
  readonly contentHash?: string | undefined;
  readonly body?: string | undefined;
  readonly tombstone?: string | undefined;
  readonly baseRevision: number;
  readonly hasConflict: boolean;
  readonly conflictCount: number;
}

export interface Sha256State {
  readonly words: unknown[];
  readonly block: number[];
  readonly schedule: unknown[];
  pending: number;
  processed: number;
}

export function parseAgentBlockStreamAbortJson(raw: string, id_max_chars: number, channel_id_max_chars: number, reason_max_chars: number): RawAgentBlockStreamAbort | undefined;

export function parseAgentBlockStreamCloseJson(raw: string, body_max_bytes: number, id_max_chars: number, channel_id_max_chars: number): RawAgentBlockStreamClose | undefined;

export function parseAgentBlockStreamDeltaJson(raw: string, delta_max_chars: number, id_max_chars: number, channel_id_max_chars: number): RawAgentBlockStreamDelta | undefined;

export function parseAgentBlockStreamOpenJson(raw: string, body_max_bytes: number, id_max_chars: number, channel_id_max_chars: number): RawAgentBlockStreamOpen | undefined;

export function parseHumanChannelBlockStateJson(raw: string, delta_max_chars: number, body_max_bytes: number, id_max_chars: number, channel_id_max_chars: number): RawHumanChannelBlockState | undefined;

export function parseBlockStreamPlacementJson(raw: string, id_max_chars: number): RawBlockStreamPlacementResult;

export function parseUnifiedBlockDiffFrameJson(raw: string): RawUnifiedBlockDiffFrame | undefined;

export function maxBlockCrossContainerPlacements(): number;

export function digestCanonicalCloneCborV1BytesCore(bytes: Uint8Array): CborDigestResult;

export function digestCanonicalCloneCborV1Core(node: CborNode): CborDigestResult;

export function decodeCanonicalCloneCborV1Core(bytes: Uint8Array): CborDecodeResult;

export function encodeCanonicalCloneCborV1Core(node: CborNode): CborEncodeResult;

export function validateLogicalRecord(field_ids: readonly number[], is_presence: readonly boolean[]): LogicalRecordValidateResult;

export function validateFieldPresence(field_ids: readonly number[], states: readonly number[]): FieldPresenceValidateResult;

export function parseRelayV2MessageAttachmentAuthorityJson(raw: string): ParseAttachmentAuthorityResult;

export function relayV2BlobUploadPathsCore(intent_id: string, visibility_scope_id: string): RawAttachmentUploadPaths;

export function relayV2BlobPartCount(encoded_bytes: number, part_bytes: number): number;

export function relayV2BlobPartBytes(encoded_bytes: number): number;

export function verifyMultipartSha256Chain(part_count: number, expected_digest: string, parts: readonly (MultipartSha256PartInput | undefined)[]): readonly string[] | undefined;

export function sha256DigestBytes(ctx: Sha256State): Uint8Array;

export function sha256DigestHex(ctx: Sha256State): string;

export function sha256Save(ctx: Sha256State): string | undefined;

export function sha256Update(ctx: Sha256State, data: Uint8Array): void;

export function sha256BytesCount(ctx: Sha256State): number;

export function sha256Resume(state_hex: string, processed_bytes: number): Sha256State | undefined;

export function sha256New(): Sha256State;

export function sha256InitialState(): string;
