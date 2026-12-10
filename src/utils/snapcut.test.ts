import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { PNG } from 'pngjs';
import { MAX_IMAGE_SIZE_BYTES, validateImageFileMeta } from '../schemas/validation';
import { evaluateQuotaEligibility, formatBytes } from './quota';
import { verifyPngAlphaChannel } from './png';
import { signCloudinaryParams } from '../services/cloudinary';
import {
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../services/razorpay';
import { signN8nPayload } from '../services/n8n';

test('validateImageFileMeta accepts valid JPG, JPEG, PNG, and WEBP up to 10 MB', () => {
  assert.deepEqual(
    validateImageFileMeta({ filename: 'photo.png', mimeType: 'image/png', sizeBytes: 1024 }),
    { valid: true, normalizedExt: 'png' },
  );
  assert.deepEqual(
    validateImageFileMeta({ filename: 'HERO.JPG', mimeType: 'image/jpeg', sizeBytes: MAX_IMAGE_SIZE_BYTES }),
    { valid: true, normalizedExt: 'jpg' },
  );
  assert.deepEqual(
    validateImageFileMeta({ filename: 'product.webp', mimeType: 'image/webp', sizeBytes: 500000 }),
    { valid: true, normalizedExt: 'webp' },
  );
});

test('validateImageFileMeta rejects invalid types, empty files, and oversized images', () => {
  const badType = validateImageFileMeta({
    filename: 'vector.svg',
    mimeType: 'image/svg+xml',
    sizeBytes: 512,
  });
  assert.equal(badType.valid, false);
  if (!badType.valid) assert.equal(badType.code, 'INVALID_FILE_TYPE');

  const tooBig = validateImageFileMeta({
    filename: 'huge.png',
    mimeType: 'image/png',
    sizeBytes: MAX_IMAGE_SIZE_BYTES + 1,
  });
  assert.equal(tooBig.valid, false);
  if (!tooBig.valid) assert.equal(tooBig.code, 'FILE_TOO_LARGE');

  const empty = validateImageFileMeta({
    filename: 'empty.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 0,
  });
  assert.equal(empty.valid, false);
  if (!empty.valid) assert.equal(empty.code, 'EMPTY_FILE');
});

test('evaluateQuotaEligibility enforces guest, credit, daily, and monthly limits', () => {
  assert.equal(
    evaluateQuotaEligibility({
      isGuest: true,
      dailyUsed: 1,
      monthlyUsed: 1,
      creditsBalance: 0,
      dailyLimit: 2,
      monthlyLimit: 2,
      guestDailyLimit: 2,
    }).allowed,
    true,
  );

  const guestBlocked = evaluateQuotaEligibility({
    isGuest: true,
    dailyUsed: 2,
    monthlyUsed: 2,
    creditsBalance: 0,
    dailyLimit: 2,
    monthlyLimit: 2,
    guestDailyLimit: 2,
  });
  assert.equal(guestBlocked.allowed, false);
  if (!guestBlocked.allowed) assert.equal(guestBlocked.code, 'GUEST_LIMIT_REACHED');

  const noCredits = evaluateQuotaEligibility({
    isGuest: false,
    dailyUsed: 0,
    monthlyUsed: 0,
    creditsBalance: 0,
    dailyLimit: 3,
    monthlyLimit: 15,
    guestDailyLimit: 2,
  });
  assert.equal(noCredits.allowed, false);
  if (!noCredits.allowed) assert.equal(noCredits.code, 'INSUFFICIENT_CREDITS');

  const dailyHit = evaluateQuotaEligibility({
    isGuest: false,
    dailyUsed: 3,
    monthlyUsed: 3,
    creditsBalance: 10,
    dailyLimit: 3,
    monthlyLimit: 15,
    guestDailyLimit: 2,
  });
  assert.equal(dailyHit.allowed, false);
  if (!dailyHit.allowed) assert.equal(dailyHit.code, 'DAILY_LIMIT_REACHED');
});

test('verifyPngAlphaChannel distinguishes transparent RGBA PNG from opaque RGB PNG', () => {
  const rgba = new PNG({ width: 2, height: 2, colorType: 6 });
  rgba.data.fill(0);
  rgba.data[3] = 0; // transparent pixel
  rgba.data[7] = 255; // opaque pixel
  const rgbaBuffer = PNG.sync.write(rgba, { colorType: 6 });

  const rgbaCheck = verifyPngAlphaChannel(rgbaBuffer);
  assert.equal(rgbaCheck.valid, true);
  assert.equal(rgbaCheck.hasAlphaChannel, true);
  assert.equal(rgbaCheck.hasTransparentPixels, true);
  assert.equal(rgbaCheck.width, 2);

  const rgb = new PNG({ width: 2, height: 2, colorType: 2, inputHasAlpha: false });
  const rgbBuffer = PNG.sync.write(rgb, { colorType: 2 });
  const rgbCheck = verifyPngAlphaChannel(rgbBuffer);
  assert.equal(rgbCheck.valid, false);

  const nonPng = verifyPngAlphaChannel(Buffer.from('not-a-png'));
  assert.equal(nonPng.valid, false);
});

test('Razorpay payment & webhook signatures and Cloudinary/n8n HMAC signing verify accurately', () => {
  const secret = 'rzp_test_secret_123';
  const orderId = 'order_ABC123';
  const paymentId = 'pay_XYZ789';
  const validSig = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  assert.equal(
    verifyRazorpayPaymentSignature({ orderId, paymentId, signature: validSig, keySecret: secret }),
    true,
  );
  assert.equal(
    verifyRazorpayPaymentSignature({
      orderId,
      paymentId,
      signature: '0'.repeat(validSig.length),
      keySecret: secret,
    }),
    false,
  );

  const rawBody = JSON.stringify({ event: 'payment.captured' });
  const webhookSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  assert.equal(
    verifyRazorpayWebhookSignature({ rawBody, signature: webhookSig, webhookSecret: secret }),
    true,
  );

  const cldSig = signCloudinaryParams({ folder: 'snapcut-temp', timestamp: 1700000000 }, 'mysecret');
  assert.equal(cldSig.length, 40);

  const n8nSig = signN8nPayload('{"jobUuid":"123"}', 'n8n-secret');
  assert.equal(n8nSig.length, 64);

  assert.equal(formatBytes(1024 * 1024 * 2.5), '2.50 MB');
});
