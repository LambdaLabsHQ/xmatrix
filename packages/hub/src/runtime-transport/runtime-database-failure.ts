import {
  classifyHyperdriveProviderReason,
  databaseFailureEvidence,
  databaseFailureExtras,
  HYPERDRIVE_PROVIDER_REASON_VALUES,
} from "@xmatrix/db";
import { reportError } from "@xmatrix/protocol/error-reporting";
import { serverCodeFailure } from "../server-code-failure";

/** The connector exposes only this finite diagnosis, never driver text. */
export function runtimeDatabaseFailureMetadata(value: unknown): string[] {
  return typeof value === "string" && (value === "unclassified" || HYPERDRIVE_PROVIDER_REASON_VALUES.has(value))
    ? [`Runtime database reason: ${value}`] : [];
}

/**
 * Keep the database client's content-free evidence and deployed code locations.
 * A driver error's message, cause, detail and arbitrary stack text may contain
 * SQL, parameters or credentials; none belongs in a runtime session report.
 */
export function reportRuntimeDatabaseFailure(error: unknown, diagnosticId: string): boolean {
  const attempts = databaseFailureEvidence(error);
  if (!attempts.length) return false;
  const code = attempts.at(-1)!.code;
  const reason = classifyHyperdriveProviderReason(error) ?? "unclassified";
  // Workers run the uploaded index.js bundle. Only its numeric locations and
  // static function names may survive, so source maps retain the failing path
  // without copying the driver's headline or multiline SQL diagnostics.
  const failure = serverCodeFailure(error, "RuntimeDatabaseFailure", `Runtime database operation failed (${code}; ${reason})`);
  reportError(failure, { operation: "runtime.database", fingerprint: ["{{ default }}", code, reason], ids: {
    diagnosticId, ...databaseFailureExtras(attempts), runtime_database_reason: reason,
  } });
  return true;
}
