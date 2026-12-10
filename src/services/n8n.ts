import crypto from 'node:crypto';

export function isN8nConfigured(): boolean {
  const url = process.env['N8N_WEBHOOK_URL']?.trim() ?? '';
  const secret = process.env['N8N_WEBHOOK_SECRET']?.trim() ?? '';
  return Boolean(url && secret);
}

export function signN8nPayload(payload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

export function verifyN8nSignature(rawBody: string | Buffer, signature: string): boolean {
  const secret = process.env['N8N_WEBHOOK_SECRET']?.trim() ?? '';
  if (!secret || !signature) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export async function triggerN8nProcessingWorkflow(payload: {
  jobUuid: string;
  callbackUrl: string;
  assetId?: string;
}): Promise<boolean> {
  const url = process.env['N8N_WEBHOOK_URL']?.trim() ?? '';
  const secret = process.env['N8N_WEBHOOK_SECRET']?.trim() ?? '';
  if (!url || !secret) return false;

  const body = JSON.stringify(payload);
  const signature = signN8nPayload(body, secret);

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-SnapCut-Signature': signature,
    },
    body,
  });

  return response.ok;
}
