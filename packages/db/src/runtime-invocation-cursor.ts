import {
  decodeInvocationPageCursorStruct,
  encodeInvocationPageCursorFields,
} from "#mbt/db_core";

/** A pagination position is never an access grant; every page rechecks Channel access. */
export type InvocationLaunchPosition = [string, string];
export type InvocationRejectionPosition = [string, string, number];
export interface InvocationPagePosition {
  launch: InvocationLaunchPosition | null | undefined;
  rejection: InvocationRejectionPosition | null | undefined;
  continuation?: InvocationLaunchPosition | null;
  execution?: InvocationLaunchPosition | null;
  target?: InvocationLaunchPosition | null;
}

export function decodeInvocationPageCursor(value: unknown, scope: string): InvocationPagePosition {
  if (value === undefined || value === null) return { launch: undefined, rejection: undefined };
  if (typeof value !== "string") throw new Error("Invalid invocation cursor");
  const decoded = decodeInvocationPageCursorStruct(value, scope);
  if (
    !decoded.valid ||
    (decoded.has_launch && !Number.isFinite(Date.parse(decoded.launch_ts))) ||
    (decoded.has_rejection && !Number.isFinite(Date.parse(decoded.rejection_ts))) ||
    (decoded.has_continuation && !Number.isFinite(Date.parse(decoded.continuation_ts))) ||
    (decoded.has_execution && !Number.isFinite(Date.parse(decoded.execution_ts))) ||
    (decoded.has_target && !Number.isFinite(Date.parse(decoded.target_ts)))
  ) {
    throw new Error("Invalid invocation cursor");
  }
  return {
    launch: decoded.has_launch ? [decoded.launch_ts, decoded.launch_id] : null,
    rejection: decoded.has_rejection
      ? [decoded.rejection_ts, decoded.rejection_id, decoded.rejection_ord]
      : null,
    continuation: decoded.has_continuation
      ? [decoded.continuation_ts, decoded.continuation_id]
      : null,
    execution: decoded.has_execution
      ? [decoded.execution_ts, decoded.execution_id]
      : null,
    target: decoded.has_target ? [decoded.target_ts, decoded.target_id] : null,
  };
}

export function encodeInvocationPageCursor(position: InvocationPagePosition, scope: string): string | null {
  const encoded = encodeInvocationPageCursorFields(
    scope,
    Boolean(position.launch),
    position.launch?.[0] ?? "",
    position.launch?.[1] ?? "",
    Boolean(position.rejection),
    position.rejection?.[0] ?? "",
    position.rejection?.[1] ?? "",
    position.rejection?.[2] ?? 0,
    Boolean(position.continuation),
    position.continuation?.[0] ?? "",
    position.continuation?.[1] ?? "",
    Boolean(position.execution),
    position.execution?.[0] ?? "",
    position.execution?.[1] ?? "",
    Boolean(position.target),
    position.target?.[0] ?? "",
    position.target?.[1] ?? "",
  );
  return encoded ?? null;
}
