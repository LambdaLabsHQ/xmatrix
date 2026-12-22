import type { XExecutingUpload, XUploadOutcome, XUploadReference } from "@xmatrix/db";

const JOB_KEY = "job:v1";
const RECOVERY_MS = 150_000;
const MAX_ATTEMPTS = 12;
const UNCERTAIN_RECEIPT = "The X video action stopped without a confirmed result. It was not automatically retried. Check the connected account for the upload or the post before requesting it again.";

export type XUploadResult = { status: "completed" | "failed" | "blocked"; receipt: string; result?: { summary: string; url?: string } };
interface Job extends XUploadReference { phase: "queued" | "started" | "done"; attempts: number }
interface Transaction {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: Job): Promise<void>;
  setAlarm(at: number): Promise<void>;
  deleteAlarm(): Promise<void>;
}
interface Storage extends Transaction { transaction<T>(operation: (tx: Transaction) => Promise<T>): Promise<T> }
export interface XUploadExecutorOperations {
  executingUpload(ref: XUploadReference): Promise<XExecutingUpload | null>;
  settleUpload(input: XUploadReference & XUploadResult): Promise<{ stored: boolean }>;
  uploadOutcome(ref: XUploadReference): Promise<XUploadOutcome | null>;
  clearUploadOutcome(ref: XUploadReference): Promise<void>;
  execute(job: XExecutingUpload): Promise<XUploadResult>;
  publish(outcome: XUploadOutcome): Promise<void>;
}

function reference(input: XUploadReference): XUploadReference {
  for (const v of [input?.requestId, input?.spaceId, input?.channelId]) {
    if (typeof v !== "string" || !v || v !== v.trim() || v.length > 240 || /\p{Cc}/u.test(v)) throw new Error("Invalid X upload reference");
  }
  return { requestId: input.requestId, spaceId: input.spaceId, channelId: input.channelId };
}

function requireJob(value: Job): Job {
  reference(value);
  if (!["queued", "started", "done"].includes(value.phase) || !Number.isInteger(value.attempts) || value.attempts < 0 || value.attempts > MAX_ATTEMPTS) {
    throw new Error("Invalid X upload executor state");
  }
  return value;
}

const sameReference = (a: XUploadReference, b: XUploadReference): boolean =>
  a.requestId === b.requestId && a.spaceId === b.spaceId && a.channelId === b.channelId;

export class XUploadExecutor {
  constructor(private readonly storage: Storage, private readonly operations: XUploadExecutorOperations, private readonly now = Date.now) {}

  async enqueue(input: XUploadReference): Promise<void> {
    const ref = reference(input);
    await this.storage.transaction(async tx => {
      const current = await tx.get<Job>(JOB_KEY);
      if (current) {
        requireJob(current);
        if (!sameReference(current, ref)) throw new Error("X upload executor reference mismatch");
        if (current.phase === "done") return;
        if (current.attempts === MAX_ATTEMPTS) await tx.put(JOB_KEY, { ...current, attempts: 0 });
      } else await tx.put(JOB_KEY, { ...ref, phase: "queued", attempts: 0 });
      await tx.setAlarm(this.now() + 1);
    });
  }

  private async persist(expected: Job, next: Job, alarmAt: number | null): Promise<boolean> {
    return this.storage.transaction(async tx => {
      const current = await tx.get<Job>(JOB_KEY);
      if (!current || !sameReference(expected, current) || current.phase !== expected.phase || current.attempts !== expected.attempts) return false;
      await tx.put(JOB_KEY, next);
      if (alarmAt === null) await tx.deleteAlarm();
      else await tx.setAlarm(alarmAt);
      return true;
    });
  }

  async alarm(): Promise<void> {
    const stored = await this.storage.get<Job>(JOB_KEY);
    if (!stored) {
      await this.storage.deleteAlarm();
      return;
    }
    let job = requireJob(stored);
    if (job.phase === "done" || job.attempts >= MAX_ATTEMPTS) {
      await this.storage.deleteAlarm();
      return;
    }
    await this.storage.setAlarm(this.now() + RECOVERY_MS);
    try {
      let outcome = await this.operations.uploadOutcome(job);
      if (!outcome) {
        const executing = await this.operations.executingUpload(job);
        if (!executing) {
          await this.persist(job, { ...job, phase: "done" }, null);
          return;
        }
        let result: XUploadResult;
        if (job.phase === "queued") {
          const started: Job = { ...job, phase: "started" };
          if (!await this.persist(job, started, this.now() + RECOVERY_MS)) return;
          job = started;
          try { result = await this.operations.execute(executing); }
          catch { result = { status: "failed", receipt: UNCERTAIN_RECEIPT }; }
        } else result = { status: "failed", receipt: UNCERTAIN_RECEIPT };
        await this.operations.settleUpload({ ...reference(job), ...result });
        outcome = await this.operations.uploadOutcome(job);
      }
      if (outcome) {
        await this.operations.publish(outcome);
        await this.operations.clearUploadOutcome(job);
      }
      await this.persist(job, { ...job, phase: "done" }, null);
    } catch {
      const previous = job;
      job = { ...job, attempts: job.attempts + 1 };
      const exhausted = job.attempts >= MAX_ATTEMPTS;
      const delay = Math.min(60_000, 2_000 * 2 ** (job.attempts - 1));
      if (!await this.persist(previous, job, exhausted ? null : this.now() + delay)) return;
      if (exhausted) console.warn("X upload delivery retry budget exhausted", { requestId: job.requestId, spaceId: job.spaceId, channelId: job.channelId });
    }
  }
}
