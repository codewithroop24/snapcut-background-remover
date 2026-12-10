import { PNG } from 'pngjs';

export interface PngAlphaVerification {
  valid: boolean;
  width: number;
  height: number;
  hasAlphaChannel: boolean;
  hasTransparentPixels: boolean;
  reason?: string;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function verifyPngAlphaChannel(buffer: Buffer): PngAlphaVerification {
  if (!buffer || buffer.length < 24 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return {
      valid: false,
      width: 0,
      height: 0,
      hasAlphaChannel: false,
      hasTransparentPixels: false,
      reason: 'Output is not a valid PNG binary.',
    };
  }

  try {
    const parsed = PNG.sync.read(buffer);
    const hasAlphaChannel = parsed.alpha === true || parsed.colorType === 6 || parsed.colorType === 4;
    let hasTransparentPixels = false;

    for (let i = 3; i < parsed.data.length; i += 4) {
      if (parsed.data[i] < 255) {
        hasTransparentPixels = true;
        break;
      }
    }

    if (!hasAlphaChannel) {
      return {
        valid: false,
        width: parsed.width,
        height: parsed.height,
        hasAlphaChannel: false,
        hasTransparentPixels: false,
        reason: 'PNG does not contain an alpha transparency channel.',
      };
    }

    return {
      valid: true,
      width: parsed.width,
      height: parsed.height,
      hasAlphaChannel,
      hasTransparentPixels,
    };
  } catch (err) {
    return {
      valid: false,
      width: 0,
      height: 0,
      hasAlphaChannel: false,
      hasTransparentPixels: false,
      reason: err instanceof Error ? err.message : 'Failed to parse PNG image.',
    };
  }
}
