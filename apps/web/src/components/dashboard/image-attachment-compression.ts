export type ImageDimensions = {
  width: number;
  height: number;
};

function safeDimension(value: number): number {
  return Number.isFinite(value) ? Math.max(1, Math.round(value)) : 1;
}

/** Keeps an image's aspect ratio while fitting its longest edge in `maxDimension`. */
export function fitImageDimensions(
  dimensions: ImageDimensions,
  maxDimension: number,
): ImageDimensions {
  const width = safeDimension(dimensions.width);
  const height = safeDimension(dimensions.height);
  const longestEdge = Math.max(width, height);
  if (!Number.isFinite(maxDimension) || maxDimension <= 0 || longestEdge <= maxDimension) {
    return { width, height };
  }

  const scale = maxDimension / longestEdge;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Estimate the next JPEG dimensions from the previous encoded size. JPEG sizes
 * are approximately proportional to pixel count, so this avoids repeatedly
 * re-encoding the same large bitmap with small, fixed reductions.
 */
export function nextImageCompressionDimensions(input: {
  dimensions: ImageDimensions;
  encodedBytes: number;
  targetBytes: number;
}): ImageDimensions {
  const dimensions = {
    width: safeDimension(input.dimensions.width),
    height: safeDimension(input.dimensions.height),
  };
  if (
    !Number.isFinite(input.encodedBytes) ||
    !Number.isFinite(input.targetBytes) ||
    input.encodedBytes <= input.targetBytes ||
    input.targetBytes <= 0
  ) {
    return dimensions;
  }

  // Leave a little headroom for JPEG entropy variance. The bounds avoid one
  // drastic visual-quality drop while ensuring oversized images converge fast.
  const scale = Math.max(0.5, Math.min(0.98, Math.sqrt(input.targetBytes / input.encodedBytes) * 0.96));
  const width = Math.max(1, Math.round(dimensions.width * scale));
  const height = Math.max(1, Math.round(dimensions.height * scale));
  if (width < dimensions.width || height < dimensions.height) return { width, height };

  return {
    width: Math.max(1, dimensions.width - 1),
    height: Math.max(1, dimensions.height - 1),
  };
}
