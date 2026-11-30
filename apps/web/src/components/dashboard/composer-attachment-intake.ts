/**
 * Attachment intake: the one place every source of files (window drop, paste,
 * the paperclip picker, the desktop clipboard bridge) turns raw files into
 * pending rows.
 *
 * The composer used to branch per source, and each branch owned its own
 * "processing" flag. The drop branch simply forgot one, so a dropped file was
 * invisible until its upload started — and `canSend` stayed true through the
 * gap, letting Enter send the message the attachment was meant for. Planning is
 * pure and synchronous here precisely so the caller can commit every row before
 * it is allowed to await anything: no await, no gap, for any source.
 */

import type { AttachmentKind } from "@xmatrix/protocol";
import type { Disposer, Scope } from "@/lib/lifecycle/scope";

export type AttachmentIntakeCandidate<TFile> = {
  file: TFile;
  /** Dropped directories reach `DataTransfer.files` looking like empty files. */
  isDirectory?: boolean;
};

export type AttachmentIntakeEntry<TFile> = {
  id: string;
  file: TFile;
  name: string;
  kind: AttachmentKind;
  size: number;
  /**
   * Set when the file can never upload. The row is still created — a rejected
   * file has to say why on screen rather than vanish on the way in.
   */
  rejection: string | null;
};

export type AttachmentIntakePlan<TFile> = {
  entries: AttachmentIntakeEntry<TFile>[];
  error: string | null;
};

type IntakeFileShape = { name?: string; size?: number };

export function attachmentsDisabledError(): string {
  return "Preparing the thread before attachments can be added.";
}

export function planAttachmentIntake<TFile extends IntakeFileShape>(input: {
  candidates: readonly AttachmentIntakeCandidate<TFile>[];
  attachmentsEnabled: boolean;
  maxBytes: number;
  maxBytesLabel: string;
  kindOf: (file: TFile) => AttachmentKind;
  nameOf: (kind: AttachmentKind) => string;
  makeId: () => string;
}): AttachmentIntakePlan<TFile> {
  if (input.candidates.length === 0) {
    return { entries: [], error: null };
  }
  if (!input.attachmentsEnabled) {
    return { entries: [], error: attachmentsDisabledError() };
  }

  const entries = input.candidates.map((candidate) => {
    const kind = candidate.isDirectory ? "file" : input.kindOf(candidate.file);
    const size = candidate.file.size ?? 0;
    return {
      id: input.makeId(),
      file: candidate.file,
      name: candidate.file.name || input.nameOf(kind),
      kind,
      size,
      rejection: attachmentIntakeRejection({
        isDirectory: candidate.isDirectory === true,
        size,
        maxBytes: input.maxBytes,
        maxBytesLabel: input.maxBytesLabel,
      }),
    };
  });

  return { entries, error: null };
}

function attachmentIntakeRejection(input: {
  isDirectory: boolean;
  size: number;
  maxBytes: number;
  maxBytesLabel: string;
}): string | null {
  // A folder is the one drop the OS hands over as a zero-byte file, so it has to
  // be named before the size checks turn it into a confusing "empty file".
  if (input.isDirectory) return "Folders can't be attached — zip it first.";
  if (input.size <= 0) return "This file is empty.";
  if (input.size > input.maxBytes) return `File must be ${input.maxBytesLabel} or smaller.`;
  return null;
}

export type AbortableRequest = { abort: () => void };

/**
 * Scope-backed RAII cancellation for in-flight attachment uploads.
 *
 * Every draft upload attaches its cancellation disposer to the composer visit's
 * `Scope`; leaving a channel or unmounting disposes the scope and aborts every
 * non-detached task automatically (no generation counters). A task handed over
 * to a sent message (`detach`) outlives the visit until cancelled by id.
 */
export function createAttachmentUploadRegistry(scope: Scope) {
  const tasks = new Map<string, { cancelled: boolean; request: AbortableRequest | null; detach: Disposer }>();

  const cancel = (id: string) => {
    const task = tasks.get(id);
    if (!task) return;
    task.cancelled = true;
    tasks.delete(id);
    task.detach();
    task.request?.abort();
  };

  return {
    begin(id: string): boolean {
      if (!scope.alive) return false;
      const task = { cancelled: false, request: null as AbortableRequest | null, detach: () => {} };
      tasks.set(id, task);
      task.detach = scope.defer(() => cancel(id));
      return true;
    },
    /** Returns false when the task is already dead, so the caller can skip sending. */
    trackRequest(id: string, request: AbortableRequest): boolean {
      const task = tasks.get(id);
      if (!task || task.cancelled) {
        request.abort();
        return false;
      }
      task.request = request;
      return true;
    },
    isLive(id: string): boolean {
      const task = tasks.get(id);
      return Boolean(task && !task.cancelled);
    },
    /** Detaches from the visit Scope so the upload outlives channel switches. */
    detach(id: string): boolean {
      const task = tasks.get(id);
      if (!task || task.cancelled) return false;
      task.detach();
      task.detach = () => {};
      return true;
    },
    /** The send did not happen; re-bind to the visit Scope (cancels immediately if dead). */
    reattach(id: string): boolean {
      const task = tasks.get(id);
      if (!task || task.cancelled) return false;
      task.detach();
      task.detach = scope.defer(() => cancel(id));
      return !task.cancelled;
    },
    cancel,
    /** The task reached a terminal state on its own; release its Scope disposer. */
    settle(id: string) {
      const task = tasks.get(id);
      if (!task) return;
      tasks.delete(id);
      task.detach();
    },
  };
}

export type AttachmentUploadRegistry = ReturnType<typeof createAttachmentUploadRegistry>;

/**
 * Gate for concurrent uploads. Returns a runner that starts at most `limit`
 * tasks at a time and hands back one promise per task in call order, so the
 * caller can still commit results in intake order while the network work
 * overlaps.
 */
export function boundedConcurrency(limit: number): <T>(task: () => Promise<T>) => Promise<T> {
  const ceiling = Math.max(1, Math.floor(limit));
  const waiting: Array<() => void> = [];
  let active = 0;

  function release() {
    active -= 1;
    const next = waiting.shift();
    if (next) next();
  }

  return function run<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const start = () => {
        active += 1;
        let settled: Promise<T>;
        try {
          settled = task();
        } catch (error) {
          release();
          reject(error);
          return;
        }
        settled.then(
          (value) => {
            release();
            resolve(value);
          },
          (error) => {
            release();
            reject(error);
          }
        );
      };

      if (active < ceiling) start();
      else waiting.push(start);
    });
  };
}

export const ATTACHMENT_UPLOAD_CONCURRENCY = 3;
