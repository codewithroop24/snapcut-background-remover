import { z } from 'zod';

export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_IMAGE_MIMES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
] as const;

export const ALLOWED_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;

export interface ImageValidationInput {
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

export type ImageValidationResult =
  | { valid: true; normalizedExt: 'jpg' | 'jpeg' | 'png' | 'webp' }
  | { valid: false; code: 'INVALID_FILE_TYPE' | 'FILE_TOO_LARGE' | 'EMPTY_FILE'; message: string };

export function validateImageFileMeta(input: ImageValidationInput): ImageValidationResult {
  const filename = input.filename.trim();
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  const mime = input.mimeType.toLowerCase();

  const isAllowedExt = (ALLOWED_IMAGE_EXTENSIONS as readonly string[]).includes(ext);
  const isAllowedMime = (ALLOWED_IMAGE_MIMES as readonly string[]).includes(mime);

  if (!isAllowedExt || !isAllowedMime) {
    return {
      valid: false,
      code: 'INVALID_FILE_TYPE',
      message: 'Unsupported file format. Please upload a JPG, JPEG, PNG, or WEBP image.',
    };
  }

  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return {
      valid: false,
      code: 'EMPTY_FILE',
      message: 'The selected image file is empty.',
    };
  }

  if (input.sizeBytes > MAX_IMAGE_SIZE_BYTES) {
    return {
      valid: false,
      code: 'FILE_TOO_LARGE',
      message: 'Image exceeds the 10 MB maximum file size limit.',
    };
  }

  return {
    valid: true,
    normalizedExt: ext as 'jpg' | 'jpeg' | 'png' | 'webp',
  };
}

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

export const signupSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(80),
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .regex(/[A-Za-z]/, 'Password must include at least one letter.')
    .regex(/[0-9]/, 'Password must include at least one number.'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
});

export const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
});

export const contactSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name.').max(80),
  email: z.string().trim().email('Please enter a valid email address.'),
  subject: z.string().trim().min(3, 'Subject must be at least 3 characters.').max(120),
  message: z.string().trim().min(10, 'Message must be at least 10 characters.').max(2000),
});

export const createPaymentSchema = z.object({
  type: z.enum(['subscription', 'credits']),
  planSlug: z.string().optional(),
  billingCycle: z.enum(['monthly', 'annual']).optional(),
  creditPackId: z.string().optional(),
});

export const verifyPaymentSchema = z.object({
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
});
