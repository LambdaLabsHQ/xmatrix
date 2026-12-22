export type StatsCollectionLike<T> =
  | Iterable<[string, T]>
  | { forEach(cb: (value: T, key?: string) => void): void };

interface EventTargetLike {
  addEventListener(
    type: string,
    listener: () => void,
    options?: boolean | AddEventListenerOptions,
  ): void;
  removeEventListener(
    type: string,
    listener: () => void,
    options?: boolean | EventListenerOptions,
  ): void;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function clipText(raw: string, maxChars: number): string {
  const clean = raw.trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(1, maxChars - 1))}…`;
}

export function compactText(raw: string | null | undefined, maxChars: number): string {
  const normalized = (raw ?? "").replace(/\s+/gu, " ").trim();
  if (normalized.length <= maxChars) return normalized;
  return `${normalized.slice(0, Math.max(1, maxChars - 1))}…`;
}

export function trimMapToSize<K, V>(map: Map<K, V>, maxSize: number): void {
  while (map.size > maxSize) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

export function addBoundedToSet(set: Set<string>, key: string, maxSize: number): boolean {
  if (set.has(key)) return false;
  set.add(key);
  if (set.size > maxSize) {
    const oldest = set.values().next().value;
    if (oldest !== undefined) set.delete(oldest);
  }
  return true;
}

export function forEachStatsEntry<T>(
  stats: StatsCollectionLike<T>,
  visit: (entry: T | undefined, key?: string) => void,
): void {
  if (typeof (stats as { forEach?: unknown }).forEach === "function") {
    (stats as { forEach(cb: (value: T, key?: string) => void): void }).forEach(visit);
    return;
  }
  for (const [key, value] of stats as Iterable<[string, T]>) {
    visit(value, key);
  }
}

export function createHiddenAudioElement(options: {
  src?: string;
  loop?: boolean;
  preload?: HTMLAudioElement["preload"];
  autoplay?: boolean;
  datasetKey: "codexVoiceCue" | "codexVoiceSession";
  datasetValue: string;
}): HTMLAudioElement {
  const audio = document.createElement("audio");
  Object.assign(audio, {
    ...(options.src !== undefined ? { src: options.src } : {}),
    ...(options.loop !== undefined ? { loop: options.loop } : {}),
    ...(options.preload !== undefined ? { preload: options.preload } : {}),
    ...(options.autoplay !== undefined ? { autoplay: options.autoplay } : {}),
    muted: false,
    volume: 1,
  });
  audio.setAttribute("playsinline", "true");
  audio.setAttribute("aria-hidden", "true");
  audio.dataset[options.datasetKey] = options.datasetValue;
  Object.assign(audio.style, {
    position: "fixed",
    width: "0",
    height: "0",
    opacity: "0",
    pointerEvents: "none",
  });
  document.body?.appendChild(audio);
  return audio;
}

export function bindListeners(
  target: Partial<EventTargetLike> | null | undefined,
  entries: ReadonlyArray<readonly [string, () => void]>,
  options?: AddEventListenerOptions,
): () => void {
  if (!target?.addEventListener) return () => {};
  for (const [event, listener] of entries) {
    target.addEventListener(event, listener, options);
  }
  return () => {
    for (const [event, listener] of entries) {
      target.removeEventListener?.(event, listener);
    }
  };
}

export function subscribeListener(
  listeners: Set<() => void>,
  listener: () => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
