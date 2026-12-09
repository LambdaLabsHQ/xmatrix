import { getDesktopBridge } from "@/lib/desktop/bridge";
import { fitImageDimensions } from "./image-attachment-compression";
import type { Conversion, Output } from "mediabunny";

/** @testonly */
export const MIN_CLIENT_VIDEO_COMPRESSION_BYTES = 1_000_000;
/**
 * `mediabunny` writes into an in-memory `BufferTarget` and slices a copy on
 * finalize (2x peak JS heap). Above 128 MB, skip client re-encoding so large
 * recordings stream straight to multipart upload without OOMing the tab.
 *
 * @testonly
 */
export const MAX_CLIENT_VIDEO_COMPRESSION_BYTES = 128 * 1024 * 1024;

/** @testonly */
export interface VideoCompressionEligibilityInput {
  readonly fileSize: number;
  readonly hasVideoEncoder: boolean;
  readonly aborted?: boolean;
  readonly isMobileClient?: boolean;
  readonly deviceMemoryGb?: number | null;
}

/**
 * Pure decision gate for browser-side WebCodecs video re-encoding.
 *
 * Mobile WebViews/browsers (iOS WKWebView, Mobile Safari, Android Chrome)
 * expose `VideoEncoder`, but running frame-by-frame WebCodecs transcoding and
 * in-memory `BufferTarget` allocation on the main thread saturates CPU/GPU/RAM
 * and triggers iOS thermal throttling that lingers long after an upload fails.
 * Phones already capture and export compatible H.264/HEVC clips natively, and
 * the Hub streams channel video via signed Range tickets, so skip re-encoding
 * on mobile and low-memory devices.
 *
 * @testonly
 */
export function shouldCompressVideoAttachment(input: VideoCompressionEligibilityInput): boolean {
  if (input.aborted || !input.hasVideoEncoder) return false;
  if (!Number.isFinite(input.fileSize)) return false;
  if (input.fileSize <= MIN_CLIENT_VIDEO_COMPRESSION_BYTES) return false;
  if (input.fileSize > MAX_CLIENT_VIDEO_COMPRESSION_BYTES) return false;
  if (input.isMobileClient) return false;
  if (typeof input.deviceMemoryGb === "number" && Number.isFinite(input.deviceMemoryGb) && input.deviceMemoryGb > 0 && input.deviceMemoryGb <= 2) {
    return false;
  }
  return true;
}

/** @testonly */
export function isMobileVideoCompressionClient(): boolean {
  if (getDesktopBridge()?.nativeAttachmentOpenPanel) return true;
  if (typeof navigator !== "undefined") {
    const ua = navigator.userAgent || "";
    if (/iPhone|iPad|iPod|Android|Mobile/iu.test(ua)) return true;
    // iPadOS requesting desktop site reports Macintosh UA with multi-touch support.
    if (/Macintosh/iu.test(ua) && (navigator.maxTouchPoints ?? 0) > 1) return true;
  }
  if (typeof window !== "undefined") {
    try {
      if (window.matchMedia?.("(pointer: coarse)")?.matches) return true;
    } catch {
      // Ignore matchMedia failures in synthetic environments.
    }
    if (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0 && window.innerWidth > 0 && window.innerWidth < 1024) {
      return true;
    }
  }
  return false;
}

function readDeviceMemoryGb(): number | null {
  if (typeof navigator === "undefined") return null;
  const raw = (navigator as Navigator & { deviceMemory?: unknown }).deviceMemory;
  return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
}

/** Best effort: unsupported codecs, mobile clients, and failed conversions keep the original. */
export async function prepareVideoAttachmentFile(
  file: File,
  options: { signal?: AbortSignal; onProgress?: (progress: number) => void } = {},
): Promise<File> {
  if (
    !shouldCompressVideoAttachment({
      fileSize: file.size,
      hasVideoEncoder: typeof VideoEncoder !== "undefined",
      aborted: options.signal?.aborted,
      isMobileClient: isMobileVideoCompressionClient(),
      deviceMemoryGb: readDeviceMemoryGb(),
    })
  ) {
    return file;
  }

  // Load the demuxer/encoder only when a video actually needs compression.
  const media = await import("mediabunny").catch(() => null);
  if (!media || options.signal?.aborted) return file;
  const input = new media.Input({ source: new media.BlobSource(file), formats: media.ALL_FORMATS });
  let conversion: Conversion | undefined;
  let output: Output | undefined;
  let stopped = false;
  const stop = () => {
    stopped = true;
    void conversion?.cancel().catch(() => undefined);
    void output?.cancel().catch(() => undefined);
    input.dispose();
  };
  options.signal?.addEventListener("abort", stop, { once: true });
  const deadline = setTimeout(stop, 120_000);
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video || !(await video.canDecode())) return file;
    const dimensions = fitImageDimensions({
      width: await video.getDisplayWidth(), height: await video.getDisplayHeight(),
    }, 1280);
    // Chroma-subsampled encoders require even dimensions, including portrait clips.
    const even = (value: number) => Math.max(2, Math.floor(value / 2) * 2);
    const width = even(dimensions.width);
    const height = even(dimensions.height);
    const quality = new media.Quality({ bitrate: 2_500_000 });
    const audioCodecs = await Promise.all((await input.getAudioTracks()).map((track) => track.getCodec()));
    const mp4AudioSupported = audioCodecs.every((codec) => codec === "aac") || await media.canEncodeAudio("aac");
    const codec = await media.getFirstEncodableVideoCodec(
      mp4AudioSupported ? ["avc", "vp9", "vp8"] : ["vp9", "vp8"], { width, height, quality },
    );
    if (!codec || stopped) return file;
    const mp4 = codec === "avc";
    const target = new media.BufferTarget();
    // No reason to keep allocating when the result can no longer save bytes.
    target.on("write", ({ end }) => {
      if (end >= file.size) throw new Error("Compressed video is larger than its source.");
    });
    output = new media.Output({
      format: mp4 ? new media.Mp4OutputFormat({ fastStart: "fragmented" }) : new media.WebMOutputFormat(),
      target,
    });
    conversion = await media.Conversion.init({
      input, output,
      video: async (track) => {
        const size = fitImageDimensions({
          width: await track.getDisplayWidth(), height: await track.getDisplayHeight(),
        }, 1280);
        return { codec, width: even(size.width), height: even(size.height), fit: "contain", quality };
      },
      // Already-compatible audio is copied; other audio is converted, never silently dropped.
      audio: { codec: mp4 ? "aac" : "opus" },
      showWarnings: false,
    });
    if (stopped || !conversion.isValid || conversion.discardedTracks.length > 0) return file;
    let lastProgress = -1;
    conversion.onProgress = (progress) => {
      const percent = Math.floor(progress * 100);
      if (percent !== lastProgress) {
        lastProgress = percent;
        options.onProgress?.(percent);
      }
    };
    options.onProgress?.(0);
    await conversion.execute();
    const buffer = target.buffer;
    if (stopped || !buffer?.byteLength || buffer.byteLength >= file.size) return file;
    // A declared but empty input track may be omitted by the muxer without
    // appearing in discardedTracks. Accept only a result with every media track.
    const result = new media.Input({ source: new media.BufferSource(buffer), formats: media.ALL_FORMATS });
    try {
      const [sourceVideo, sourceAudio, resultVideo, resultAudio] = await Promise.all([
        input.getVideoTracks(), input.getAudioTracks(), result.getVideoTracks(), result.getAudioTracks(),
      ]);
      if (sourceVideo.length !== resultVideo.length || sourceAudio.length !== resultAudio.length) return file;
      for (const track of [...resultVideo, ...resultAudio]) {
        if (!(await new media.EncodedPacketSink(track).getFirstPacket({ metadataOnly: true }))) return file;
      }
      if (stopped) return file;
    } finally { result.dispose(); }
    const base = (file.name || "video").replace(/\.[^.]+$/, "") || "video";
    return new File([buffer], `${base}.${mp4 ? "mp4" : "webm"}`, {
      type: mp4 ? "video/mp4" : "video/webm", lastModified: file.lastModified,
    });
  } catch {
    return file;
  } finally {
    clearTimeout(deadline);
    options.signal?.removeEventListener("abort", stop);
    // `conversion.execute()` calls `void this.cancel()` on error, which flips
    // `_state = 'canceled'` immediately so a second `conversion.cancel()` can
    // return before `output.cancel()` finishes closing WebCodecs encoders.
    // Explicitly await `output.cancel()` too before disposing the input.
    await conversion?.cancel().catch(() => undefined);
    await output?.cancel().catch(() => undefined);
    input.dispose();
  }
}
