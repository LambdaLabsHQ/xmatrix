import { expect, type Page } from "@playwright/test";

export interface ImageVisibilityProbeResult {
  readonly frames: number;
  readonly missingFrames: number;
  readonly skeletonFrames: number;
  readonly duplicateFrames: number;
  readonly imgReplacedCount: number;
  readonly missingSamples: readonly string[];
}

interface ActiveProbeState {
  running: boolean;
  frames: number;
  missingFrames: number;
  skeletonFrames: number;
  duplicateFrames: number;
  imgReplacedCount: number;
  initialImg: Element | null;
  missingSamples: string[];
}

type ProbeWindow = Window & { __xmatrixImageProbes?: Record<string, ActiveProbeState> };

/**
 * Installs a per-frame (`requestAnimationFrame`) + optional `MutationObserver`
 * visibility probe for `<img alt={alt}>` inside `rootSelector` (or the whole
 * document) to catch even single-frame disappearances, `<MediaSkeleton>` flashes,
 * duplicate tiles, or DOM element teardowns across upload/commit/handoff.
 */
export async function startImageVisibilityProbe(
  page: Page,
  options: {
    readonly key: string;
    readonly alt: string;
    readonly rootSelector?: string;
    readonly observeMutations?: boolean;
  },
): Promise<void> {
  await page.evaluate(({ key, alt, rootSelector, observeMutations }) => {
    const root: ParentNode | null = rootSelector ? document.querySelector(rootSelector) : document;
    const selector = `img[alt=${JSON.stringify(alt)}]`;
    const state: ActiveProbeState = {
      running: true,
      frames: 0,
      missingFrames: 0,
      skeletonFrames: 0,
      duplicateFrames: 0,
      imgReplacedCount: 0,
      initialImg: root?.querySelector(selector) ?? null,
      missingSamples: [],
    };
    const sample = () => {
      const container: ParentNode | null = rootSelector ? document.querySelector(rootSelector) : document;
      if (!container) {
        state.missingFrames += 1;
        return;
      }
      const imgs = Array.from(container.querySelectorAll(selector));
      const visibleImgs = imgs.filter((img) => {
        const rect = img.getBoundingClientRect();
        const cs = getComputedStyle(img);
        return rect.width > 0 && rect.height > 0 && Number(cs.opacity) > 0.5 && cs.visibility !== "hidden";
      });
      if (visibleImgs.length === 0) {
        state.missingFrames += 1;
        if (state.missingSamples.length < 10) {
          const allImgs = Array.from(document.querySelectorAll("img")).map((el) => {
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            return `${el.alt}@${el.src.slice(0, 24)}[${Math.round(r.width)}x${Math.round(r.height)},op=${cs.opacity},vis=${cs.visibility},comp=${el.complete},nw=${el.naturalWidth}]`;
          });
          const editors = document.querySelectorAll("[data-live-block-editor]").length;
          const rows = Array.from(document.querySelectorAll('[id^="message:"]')).map((el) => el.id);
          const portals = document.querySelectorAll('[data-testid="live-block-portal-attachment"]').length;
          state.missingSamples.push(`f=${state.frames} ed=${editors} rows=${rows.join(",")} portals=${portals} imgs=${allImgs.join(";")}`);
        }
      }
      if (imgs.length > 1) state.duplicateFrames += 1;
      if (state.initialImg && visibleImgs[0] && visibleImgs[0] !== state.initialImg) {
        state.imgReplacedCount += 1;
        state.initialImg = visibleImgs[0];
      }
      if (container.querySelector('[aria-label="Loading image"], .app-media-skeleton-image')) {
        state.skeletonFrames += 1;
      }
    };
    const observer = observeMutations && root instanceof Node ? new MutationObserver(() => sample()) : null;
    if (observer && root instanceof Node) {
      observer.observe(root, { childList: true, subtree: true, attributes: true });
    }
    const tick = () => {
      state.frames += 1;
      sample();
      if (state.running) requestAnimationFrame(tick);
      else observer?.disconnect();
    };
    requestAnimationFrame(tick);
    const w = window as ProbeWindow;
    w.__xmatrixImageProbes ??= {};
    w.__xmatrixImageProbes[key] = state;
  }, options);
}

/** Stops the active visibility probe and returns its recorded frame counters. */
export async function stopImageVisibilityProbe(page: Page, key: string): Promise<ImageVisibilityProbeResult> {
  return await page.evaluate((probeKey) => {
    const w = window as ProbeWindow;
    const state = w.__xmatrixImageProbes?.[probeKey];
    if (!state) {
      return { frames: 0, missingFrames: 0, skeletonFrames: 0, duplicateFrames: 0, imgReplacedCount: 0, missingSamples: [] };
    }
    state.running = false;
    delete w.__xmatrixImageProbes?.[probeKey];
    return {
      frames: state.frames,
      missingFrames: state.missingFrames,
      skeletonFrames: state.skeletonFrames,
      duplicateFrames: state.duplicateFrames,
      imgReplacedCount: state.imgReplacedCount,
      missingSamples: state.missingSamples,
    };
  }, key);
}

/** Asserts that a pasted image never disappeared or flashed a skeleton across sampled frames. */
export function expectZeroFlickerImageProbe(
  probe: ImageVisibilityProbeResult,
  options?: { readonly requireSameElement?: boolean },
): void {
  expect(probe.frames).toBeGreaterThan(5);
  expect(probe.missingSamples).toEqual([]);
  expect(probe.missingFrames).toBe(0);
  expect(probe.skeletonFrames).toBe(0);
  if (options?.requireSameElement) {
    expect(probe.duplicateFrames).toBe(0);
    expect(probe.imgReplacedCount).toBe(0);
  }
}
