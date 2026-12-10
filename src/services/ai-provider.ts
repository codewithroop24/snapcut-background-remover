import { verifyPngAlphaChannel } from '../utils/png.ts';

export class ProviderError extends Error {
  code: string;
  statusCode: number;

  constructor(code: string, message: string, statusCode = 500) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface RemoveBackgroundInput {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  sizeMode?: 'auto' | 'full' | 'preview';
}

export interface RemoveBackgroundOutput {
  buffer: Buffer;
  width: number;
  height: number;
  format: 'png';
  provider: string;
}

export interface BackgroundRemovalProvider {
  readonly name: string;
  isConfigured(): boolean;
  removeBackground(input: RemoveBackgroundInput): Promise<RemoveBackgroundOutput>;
}

export class RemoveBgProvider implements BackgroundRemovalProvider {
  readonly name = 'removebg';
  private readonly apiKey: string;
  private readonly apiUrl: string;

  constructor(
    apiKey = process.env['BACKGROUND_REMOVAL_API_KEY'] ?? '',
    apiUrl = process.env['BACKGROUND_REMOVAL_API_URL'] || 'https://api.remove.bg/v1.0/removebg',
  ) {
    this.apiKey = apiKey.trim();
    this.apiUrl = apiUrl.trim();
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  async removeBackground(input: RemoveBackgroundInput): Promise<RemoveBackgroundOutput> {
    if (!this.isConfigured()) {
      throw new ProviderError(
        'AI_PROVIDER_NOT_CONFIGURED',
        'Background removal API credentials (BACKGROUND_REMOVAL_API_KEY) are not configured on the server. Add your remove.bg API key in Secrets / environment variables to enable live processing.',
        503,
      );
    }

    const maxAttempts = 2;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000);

      try {
        const formData = new FormData();
        const blob = new Blob([new Uint8Array(input.buffer)], { type: input.mimeType });
        formData.append('image_file', blob, input.filename);
        formData.append('size', input.sizeMode ?? 'auto');
        formData.append('format', 'png');

        const response = await fetch(this.apiUrl, {
          method: 'POST',
          headers: {
            'X-Api-Key': this.apiKey,
          },
          body: formData,
          signal: controller.signal,
        });

        clearTimeout(timeout);

        if (!response.ok) {
          const text = await response.text().catch(() => '');
          if (response.status >= 500 && attempt < maxAttempts) {
            lastError = new Error(`Upstream status ${response.status}`);
            await new Promise((r) => setTimeout(r, 700 * attempt));
            continue;
          }
          if (response.status === 402 || response.status === 403) {
            throw new ProviderError(
              'AI_PROVIDER_QUOTA_OR_AUTH',
              'AI provider credentials rejected or provider credits exhausted.',
              502,
            );
          }
          throw new ProviderError(
            'PROCESSING_FAILED',
            `Background removal provider failed (${response.status}): ${text.slice(0, 120) || 'Unable to process image.'}`,
            502,
          );
        }

        const arrayBuffer = await response.arrayBuffer();
        const outputBuffer = Buffer.from(arrayBuffer);
        const verification = verifyPngAlphaChannel(outputBuffer);

        if (!verification.valid) {
          throw new ProviderError(
            'INVALID_PROVIDER_OUTPUT',
            verification.reason ?? 'Provider did not return a valid transparent PNG.',
            502,
          );
        }

        return {
          buffer: outputBuffer,
          width: verification.width,
          height: verification.height,
          format: 'png',
          provider: this.name,
        };
      } catch (error) {
        clearTimeout(timeout);
        if (error instanceof ProviderError) {
          throw error;
        }
        lastError = error;
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 700 * attempt));
          continue;
        }
      }
    }

    throw new ProviderError(
      'AI_PROVIDER_UNREACHABLE',
      lastError instanceof Error && lastError.name === 'AbortError'
        ? 'Background removal request timed out. Please try again.'
        : 'Unable to reach background removal provider. Please try again.',
      504,
    );
  }
}

export function getBackgroundRemovalProvider(): BackgroundRemovalProvider {
  return new RemoveBgProvider();
}
