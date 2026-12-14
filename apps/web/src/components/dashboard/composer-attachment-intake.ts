/** Shared attachment intake candidate type used by drop-zone helpers. */

export type AttachmentIntakeCandidate<TFile> = {
  file: TFile;
  /** Dropped directories reach `DataTransfer.files` looking like empty files. */
  isDirectory?: boolean;
};
