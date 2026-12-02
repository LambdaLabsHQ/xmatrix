import { UserFacingProblem } from "../../lib/user-facing-error";
import { fitImageDimensions, nextImageCompressionDimensions } from "./image-attachment-compression";
import { MAX_COMPRESSED_IMAGE_DIMENSION } from "./workspace-shell-constants";

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new UserFacingProblem("This image couldn't be read."));
    image.src = src;
  });
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new UserFacingProblem("This image couldn't be compressed."));
        }
      },
      type,
      quality
    );
  });
}

/** Shared quality/scale ladder so canvas and bitmap encoders produce the same result. */
export async function encodeJpegLadder(input: {
  sourceWidth: number;
  sourceHeight: number;
  targetBytes: number;
  encode: (width: number, height: number, quality: number) => Promise<Blob | null>;
}): Promise<Blob | null> {
  let { width, height } = fitImageDimensions(
    { width: input.sourceWidth, height: input.sourceHeight },
    MAX_COMPRESSED_IMAGE_DIMENSION,
  );

  let bestBlob: Blob | null = null;
  for (const quality of [0.86, 0.74, 0.62]) {
    const blob = await input.encode(width, height, quality);
    if (!blob) return bestBlob;
    if (!bestBlob || blob.size < bestBlob.size) {
      bestBlob = blob;
    }
    if (blob.size <= input.targetBytes) {
      return blob;
    }

    ({ width, height } = nextImageCompressionDimensions({
      dimensions: { width, height },
      encodedBytes: blob.size,
      targetBytes: input.targetBytes,
    }));
  }

  return bestBlob;
}

export async function compressImageSourceToJpegBlob(src: string, targetBytes: number): Promise<Blob | null> {
  const image = await loadImage(src);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return null;

  return encodeJpegLadder({
    sourceWidth: image.naturalWidth || image.width,
    sourceHeight: image.naturalHeight || image.height,
    targetBytes,
    encode: async (width, height, quality) => {
      canvas.width = width;
      canvas.height = height;
      context.clearRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      return canvasToBlob(canvas, "image/jpeg", quality);
    },
  });
}
