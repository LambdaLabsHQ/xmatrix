/**
 * Pluggable `DocAiLedger` boundary for Built-in Document AI.
 *
 * - Unmetered deployments (`!spaceBilling.metered`): admits requests with an
 *   in-memory noop ledger so open-source / self-contained CI runs cleanly.
 * - Metered deployments (`spaceBilling.metered`): delegates to the registered
 *   PostgreSQL dual-pool ledger (Track B) or fails closed (`503`) so metered
 *   deployments can never execute unbilled AI inference.
 */
import { spaceBilling } from "@xmatrix/billing";
import { ControlError } from "@xmatrix/db";
import type {
  DocAiCreditErrorCode,
  DocAiFinalizeInput,
  DocAiFinalizeResult,
  DocAiLedger,
  DocAiReserveInput,
  DocAiReserveResult,
} from "@xmatrix/protocol";
import type { Env } from "./types";

export class DocAiLedgerError extends ControlError {
  readonly details?: Record<string, unknown>;

  constructor(
    code: DocAiCreditErrorCode | "ai_ledger_not_configured" | "invalid_ai_reservation",
    status: 400 | 402 | 409 | 503,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(code, status, message, status === 503);
    this.name = "DocAiLedgerError";
    this.details = details;
  }
}

export function createUnmeteredDocAiLedger(): DocAiLedger {
  const reservations = new Map<string, { reservedCredits: number; settled: boolean }>();
  return {
    async reserve(input: DocAiReserveInput): Promise<DocAiReserveResult> {
      const existing = reservations.get(`${input.spaceId}:${input.commandId}`);
      if (existing) {
        return {
          reservationId: `${input.spaceId}:${input.commandId}`,
          plan: "business",
          tier: input.tier,
          pool: input.tier === "select" ? "select" : "standard",
          reservedCredits: existing.reservedCredits,
          replayed: true,
          remainingCredits: 100_000,
        };
      }
      const reservationId = `${input.spaceId}:${input.commandId}`;
      reservations.set(reservationId, { reservedCredits: input.reserveCredits, settled: false });
      return {
        reservationId,
        plan: "business",
        tier: input.tier,
        pool: input.tier === "select" ? "select" : "standard",
        reservedCredits: input.reserveCredits,
        remainingCredits: 100_000,
      };
    },
    async finalize(input: DocAiFinalizeInput): Promise<DocAiFinalizeResult> {
      const entry = reservations.get(input.reservationId);
      const reserved = entry?.reservedCredits ?? Math.max(0, input.actualCreditsCharged);
      const replayed = entry?.settled === true;
      if (entry) entry.settled = true;
      const settledCredits = input.outcome === "failed_refundable"
        ? 0
        : input.outcome === "aborted_ambiguous"
          ? reserved
          : Math.min(reserved, Math.max(0, input.actualCreditsCharged));
      return {
        settledCredits,
        refundedCredits: Math.max(0, reserved - settledCredits),
        remainingCredits: 100_000,
        replayed,
      };
    },
  };
}

export function createFailClosedDocAiLedger(): DocAiLedger {
  return {
    async reserve(): Promise<DocAiReserveResult> {
      throw new DocAiLedgerError(
        "ai_ledger_not_configured",
        503,
        "AI credit ledger is not yet enabled on this deployment",
      );
    },
    async finalize(): Promise<DocAiFinalizeResult> {
      throw new DocAiLedgerError(
        "ai_ledger_not_configured",
        503,
        "AI credit ledger is not yet enabled on this deployment",
      );
    },
  };
}

export function createDefaultDocAiLedger(
  env?: Env,
  createMetered?: (env: Env) => DocAiLedger,
): DocAiLedger {
  if (!spaceBilling.metered) return createUnmeteredDocAiLedger();
  if (env && createMetered) return createMetered(env);
  return createFailClosedDocAiLedger();
}
