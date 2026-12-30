export const MAX_IMAGE_UPLOAD = 1_500_000;
export const MAX_IMAGE_DIMENSION = 1200;
export const IMAGE_CLEANUP_GRACE_DAYS = 7;
export function cleanupGraceDays(configured?: string) {
  const days = Number(configured);
  return Number.isInteger(days) && days >= 1 && days <= 90
    ? days
    : IMAGE_CLEANUP_GRACE_DAYS;
}

export type WebpInfo = { width: number; height: number };

function u24(bytes: Uint8Array, at: number) {
  return bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16);
}

/** Validate a complete RIFF/WebP container and extract dimensions without decoding pixels. */
export function inspectWebp(bytes: Uint8Array): WebpInfo | null {
  if (
    bytes.length < 30 ||
    String.fromCharCode(...bytes.subarray(0, 4)) !== "RIFF" ||
    String.fromCharCode(...bytes.subarray(8, 12)) !== "WEBP" ||
    new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true) !== bytes.length - 8
  ) return null;

  let at = 12;
  let dimensions: WebpInfo | null = null;
  let imageChunk = false;
  while (at + 8 <= bytes.length) {
    const type = String.fromCharCode(...bytes.subarray(at, at + 4));
    const size = new DataView(bytes.buffer, bytes.byteOffset + at + 4, 4).getUint32(0, true);
    const start = at + 8;
    const end = start + size;
    if (end > bytes.length) return null;
    if (type === "VP8X") {
      if (size !== 10) return null;
      dimensions = { width: u24(bytes, start + 4) + 1, height: u24(bytes, start + 7) + 1 };
    } else if (type === "VP8 ") {
      if (size < 10 || bytes[start + 3] !== 0x9d || bytes[start + 4] !== 0x01 || bytes[start + 5] !== 0x2a) return null;
      dimensions = {
        width: (bytes[start + 6] | (bytes[start + 7] << 8)) & 0x3fff,
        height: (bytes[start + 8] | (bytes[start + 9] << 8)) & 0x3fff,
      };
      imageChunk = true;
    } else if (type === "VP8L") {
      if (size < 5 || bytes[start] !== 0x2f) return null;
      dimensions = {
        width: 1 + bytes[start + 1] + ((bytes[start + 2] & 0x3f) << 8),
        height: 1 + (bytes[start + 2] >> 6) + (bytes[start + 3] << 2) + ((bytes[start + 4] & 0x0f) << 10),
      };
      imageChunk = true;
    }
    if (type === "VP8X") {
      // Extended files contain a separate VP8/VP8L image chunk later in the container.
    }
    if (dimensions && (dimensions.width < 1 || dimensions.height < 1 || dimensions.width > MAX_IMAGE_DIMENSION || dimensions.height > MAX_IMAGE_DIMENSION)) return null;
    at = end + (size & 1);
  }
  if (at !== bytes.length || !imageChunk || !dimensions) return null;
  if (dimensions.width < 1 || dimensions.height < 1 || dimensions.width > MAX_IMAGE_DIMENSION || dimensions.height > MAX_IMAGE_DIMENSION) return null;
  return dimensions;
}

export function imageId(reference: string | undefined): string | null {
  const match = reference?.match(/^\/api\/image\?id=([a-f0-9-]{36})$/i);
  return match?.[1] || null;
}
