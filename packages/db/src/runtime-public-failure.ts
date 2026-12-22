import {
  isSpawnFailureCode,
  publicRuntimeErrorCode as mbtPublicRuntimeErrorCode,
  resolvePublicLaunchFailureCode,
  resolvePublicLaunchFailureMessage,
} from "#mbt/db_core";
import { publicMachineStartupFailure } from "@xmatrix/protocol";

/** Public diagnostics are stable classifications, never redacted stderr/SQL text. */
export function publicRuntimeErrorCode(value: unknown): string | undefined {
  return typeof value === "string" ? mbtPublicRuntimeErrorCode(value) : undefined;
}

export function publicLaunchFailureCode(code: unknown, detail: unknown): string | undefined {
  const codeStr = typeof code === "string" ? code : undefined;
  const failure = codeStr !== undefined && isSpawnFailureCode(codeStr)
    ? publicMachineStartupFailure(detail)
    : undefined;
  return resolvePublicLaunchFailureCode(codeStr, failure?.code);
}

export function publicLaunchFailureMessage(code: unknown, detail?: unknown): string {
  const codeStr = typeof code === "string" ? code : undefined;
  const failure = codeStr !== undefined && isSpawnFailureCode(codeStr)
    ? publicMachineStartupFailure(detail)
    : undefined;
  return resolvePublicLaunchFailureMessage(codeStr, failure?.summary);
}
