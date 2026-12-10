import crypto from 'node:crypto';

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export function getCloudinaryConfig(): CloudinaryConfig | null {
  const cloudName = process.env['CLOUDINARY_CLOUD_NAME']?.trim() ?? '';
  const apiKey = process.env['CLOUDINARY_API_KEY']?.trim() ?? '';
  const apiSecret = process.env['CLOUDINARY_API_SECRET']?.trim() ?? '';
  if (!cloudName || !apiKey || !apiSecret) {
    return null;
  }
  return { cloudName, apiKey, apiSecret };
}

export function signCloudinaryParams(
  params: Record<string, string | number>,
  apiSecret: string,
): string {
  const sortedKeys = Object.keys(params).sort();
  const payload = sortedKeys
    .filter((k) => params[k] !== undefined && params[k] !== '')
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return crypto
    .createHash('sha1')
    .update(`${payload}${apiSecret}`)
    .digest('hex');
}

export function createCloudinaryUploadSession(publicId: string, folder = 'snapcut-temp') {
  const config = getCloudinaryConfig();
  if (!config) return null;

  const timestamp = Math.floor(Date.now() / 1000);
  const params = {
    folder,
    public_id: publicId,
    timestamp,
    type: 'authenticated',
  };
  const signature = signCloudinaryParams(params, config.apiSecret);

  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudName}/image/upload`,
    apiKey: config.apiKey,
    cloudName: config.cloudName,
    timestamp,
    signature,
    folder,
    publicId,
    type: 'authenticated',
  };
}

export async function uploadPngBufferToCloudinary(
  buffer: Buffer,
  publicId: string,
  folder = 'snapcut-temp',
): Promise<{ publicId: string; signedUrl: string } | null> {
  const config = getCloudinaryConfig();
  if (!config) return null;

  const timestamp = Math.floor(Date.now() / 1000);
  const params = {
    folder,
    public_id: publicId,
    timestamp,
    type: 'authenticated',
  };
  const signature = signCloudinaryParams(params, config.apiSecret);

  const formData = new FormData();
  formData.append('file', new Blob([new Uint8Array(buffer)], { type: 'image/png' }), `${publicId}.png`);
  formData.append('api_key', config.apiKey);
  formData.append('timestamp', String(timestamp));
  formData.append('folder', folder);
  formData.append('public_id', publicId);
  formData.append('type', 'authenticated');
  formData.append('signature', signature);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${config.cloudName}/image/upload`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const msg = await response.text().catch(() => '');
    throw new Error(`Cloudinary upload failed: ${response.status} ${msg.slice(0, 120)}`);
  }

  const data = (await response.json()) as { public_id: string; secure_url: string };
  const signedUrl = createSignedCloudinaryDownloadUrl(data.public_id) ?? data.secure_url;
  return { publicId: data.public_id, signedUrl };
}

export function createSignedCloudinaryDownloadUrl(publicId: string): string | null {
  const config = getCloudinaryConfig();
  if (!config) return null;
  const toSign = `s--`;
  void toSign;
  const versionPath = `${publicId}.png`;
  const digest = crypto
    .createHash('sha1')
    .update(`${versionPath}${config.apiSecret}`)
    .digest('base64url')
    .slice(0, 8);
  return `https://res.cloudinary.com/${config.cloudName}/image/authenticated/s--${digest}--/fl_attachment:snapcut-ai-result/${publicId}.png`;
}

export async function deleteCloudinaryAsset(publicId: string): Promise<boolean> {
  const config = getCloudinaryConfig();
  if (!config || !publicId) return false;

  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryParams(
    { public_id: publicId, timestamp, type: 'authenticated' },
    config.apiSecret,
  );

  const formData = new FormData();
  formData.append('public_id', publicId);
  formData.append('type', 'authenticated');
  formData.append('api_key', config.apiKey);
  formData.append('timestamp', String(timestamp));
  formData.append('signature', signature);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${config.cloudName}/image/destroy`,
    { method: 'POST', body: formData },
  );
  return response.ok;
}
