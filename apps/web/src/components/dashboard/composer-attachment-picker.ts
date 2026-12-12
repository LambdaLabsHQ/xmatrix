import type { NativeAttachmentPickerSource } from "@/lib/desktop/bridge";

/** Maximum age of an armed one-shot source before `runOpenPanelWith` treats it as stale. */
const PENDING_ATTACHMENT_SOURCE_TTL_MS = 5000;

type PendingAttachmentSourceRecord = {
  source: NativeAttachmentPickerSource;
  expiresAt: number;
};

declare global {
  interface Window {
    __xmatrixPendingAttachmentSource?: PendingAttachmentSourceRecord | null;
  }
}

/**
 * Arms a one-shot attachment source synchronously before `fileInput.click()` so
 * iOS `WKUIDelegate.webView(_:runOpenPanelWith:...)` can atomically read and
 * clear it without losing transient user activation across an async boundary.
 */
function armNativeAttachmentSource(
  source: NativeAttachmentPickerSource,
  now = Date.now(),
): PendingAttachmentSourceRecord {
  const record: PendingAttachmentSourceRecord = {
    source,
    expiresAt: now + PENDING_ATTACHMENT_SOURCE_TTL_MS,
  };
  if (typeof window !== "undefined") {
    window.__xmatrixPendingAttachmentSource = record;
  }
  return record;
}

export function clearPendingAttachmentSource(): void {
  if (typeof window !== "undefined") {
    window.__xmatrixPendingAttachmentSource = null;
  }
}

export type DraftPickOrigin = {
  ownerId: string;
  draftRevision: number;
  scope: string | null;
};

type ActiveAttachmentPicker =
  | {
      readonly kind: "native";
      readonly origin: DraftPickOrigin;
      readonly deliver: (files: FileList | null, origin: DraftPickOrigin) => void;
    }
  | {
      readonly kind: "browser";
      readonly cleanup: () => void;
    };

let activeAttachmentPicker: ActiveAttachmentPicker | null = null;
let sharedNativeFileInput: HTMLInputElement | null = null;
const panelListeners = new Set<() => void>();

function notifyNativePanelListeners() {
  for (const listener of panelListeners) listener();
}

function settleActiveNativePanel(files: FileList | null) {
  const current = activeAttachmentPicker;
  const request = current?.kind === "native" ? current : null;
  if (request) activeAttachmentPicker = null;
  clearPendingAttachmentSource();
  if (request && files && files.length > 0) {
    request.deliver(files, request.origin);
  }
  notifyNativePanelListeners();
}

/**
 * True while either the iOS native open panel or a standard browser
 * `<input type="file">` dialog is active. Live editors consult this so
 * opening a mobile photo/video sheet never triggers a premature blur commit,
 * auto-commit, or draft dismissal before the user finishes choosing files.
 */
export function isAttachmentPickerActive(): boolean {
  return activeAttachmentPicker !== null;
}

const BROWSER_FILE_PICKER_FOCUS_SETTLE_MS = 350;

/**
 * Opens a standard browser `<input type="file">` while keeping
 * `isAttachmentPickerActive()` true until the chooser settles via `change`,
 * `cancel`, or returning window focus (fallback for browsers that omit `cancel`).
 */
export function openBrowserFileInput(inputElement: HTMLInputElement | null): boolean {
  if (!inputElement) return false;
  if (activeAttachmentPicker?.kind === "browser") {
    activeAttachmentPicker.cleanup();
  }
  let focusSettleTimer: ReturnType<typeof setTimeout> | null = null;
  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    if (focusSettleTimer !== null) {
      clearTimeout(focusSettleTimer);
      focusSettleTimer = null;
    }
    inputElement.removeEventListener("change", onChange);
    inputElement.removeEventListener("cancel", onCancel);
    if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
      window.removeEventListener("focus", onWindowFocus);
    }
    if (activeAttachmentPicker?.kind === "browser" && activeAttachmentPicker.cleanup === finish) {
      activeAttachmentPicker = null;
      notifyNativePanelListeners();
    }
  };
  const onChange = () => {
    // Let React's delegated `onChange` start uploading synchronously before
    // listeners observe the picker closing.
    queueMicrotask(finish);
  };
  const onCancel = () => {
    finish();
  };
  const onWindowFocus = () => {
    if (focusSettleTimer !== null) clearTimeout(focusSettleTimer);
    focusSettleTimer = setTimeout(finish, BROWSER_FILE_PICKER_FOCUS_SETTLE_MS);
  };
  activeAttachmentPicker = { kind: "browser", cleanup: finish };
  inputElement.addEventListener("change", onChange, { once: true });
  inputElement.addEventListener("cancel", onCancel, { once: true });
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("focus", onWindowFocus);
  }
  notifyNativePanelListeners();
  inputElement.click();
  return true;
}

function ensureSharedNativeFileInput(): HTMLInputElement | null {
  if (typeof document === "undefined" || !document.body) return null;
  if (sharedNativeFileInput && sharedNativeFileInput.isConnected) {
    return sharedNativeFileInput;
  }
  const input = document.createElement("input");
  input.type = "file";
  input.multiple = true;
  input.tabIndex = -1;
  input.setAttribute("aria-hidden", "true");
  input.style.display = "none";
  input.addEventListener("change", () => {
    const files = input.files;
    settleActiveNativePanel(files);
    input.value = "";
  });
  input.addEventListener("cancel", () => {
    settleActiveNativePanel(null);
    input.value = "";
  });
  document.body.appendChild(input);
  sharedNativeFileInput = input;
  return input;
}

export function subscribeNativeAttachmentPanel(listener: () => void): () => void {
  panelListeners.add(listener);
  return () => panelListeners.delete(listener);
}

/**
 * Returns the currently active page-wide native open-panel origin, or null when
 * idle. WebKit enforces one open panel per WKWebView page, so every Composer
 * observes this single state rather than keeping isolated per-instance locks.
 */
export function getActiveNativeAttachmentPanel(): DraftPickOrigin | null {
  return activeAttachmentPicker?.kind === "native" ? activeAttachmentPicker.origin : null;
}

/**
 * Opens a native iOS open panel through one document-level `<input type="file">`
 * that outlives individual Composer mounts (e.g. closing New Conversation while
 * iCloud downloads), ensuring `change`/`cancel` always settles and unlocks later
 * composers while rejecting stale files from unmounted or switched drafts.
 */
export function openNativeAttachmentPanel(input: {
  source?: NativeAttachmentPickerSource;
  multiple?: boolean;
  accept?: string;
  origin: DraftPickOrigin;
  deliver: (files: FileList | null, origin: DraftPickOrigin) => void;
}): boolean {
  if (activeAttachmentPicker?.kind === "native") return false;
  if (activeAttachmentPicker?.kind === "browser") activeAttachmentPicker.cleanup();
  const element = ensureSharedNativeFileInput();
  if (!element) return false;
  const activeElement = typeof document !== "undefined"
    ? (document.activeElement as { blur?: () => void } | null)
    : null;
  // Mark the native panel active BEFORE resigning editor focus so synchronous
  // `blur` listeners see `isAttachmentPickerActive() === true` and never
  // prematurely commit or dismiss an active live editor.
  activeAttachmentPicker = { kind: "native", origin: input.origin, deliver: input.deliver };
  notifyNativePanelListeners();
  if (activeElement && activeElement !== element && typeof activeElement.blur === "function") {
    // Resign editor focus synchronously before opening iOS's modal picker so
    // UIKit does not resurrect the soft keyboard over the composer on cancel.
    activeElement.blur();
  }
  element.multiple = input.multiple ?? true;
  element.accept = input.accept ?? "";
  if (input.source) armNativeAttachmentSource(input.source);
  else clearPendingAttachmentSource();
  element.click();
  return true;
}
