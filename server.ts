import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { and, desc, eq, lt, sql } from 'drizzle-orm';
import { imageSize } from 'image-size';
import { db } from './src/db/index.ts';
import {
  contactSubmissions,
  guestUsage,
  paymentEvents,
  payments,
  plans,
  processingJobs,
  profiles,
  subscriptions,
  usageRecords,
} from './src/db/schema.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  contactSchema,
  createPaymentSchema,
  profileUpdateSchema,
  validateImageFileMeta,
  verifyPaymentSchema,
} from './src/schemas/validation.ts';
import { getBackgroundRemovalProvider, ProviderError } from './src/services/ai-provider.ts';
import {
  createCloudinaryUploadSession,
  deleteCloudinaryAsset,
  getCloudinaryConfig,
  uploadPngBufferToCloudinary,
} from './src/services/cloudinary.ts';
import { isN8nConfigured, triggerN8nProcessingWorkflow, verifyN8nSignature } from './src/services/n8n.ts';
import {
  CREDIT_PACKS,
  ensureDefaultPlans,
  getActivePlanForUser,
  getOrCreateProfile,
  getUserUsageCounts,
} from './src/services/plans.ts';
import {
  createRazorpayOrder,
  getRazorpayConfig,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from './src/services/razorpay.ts';
import { evaluateQuotaEligibility, getTodayUtcDateString } from './src/utils/quota.ts';

const PORT = 3000;
const RETENTION_MINUTES = Math.max(5, Number(process.env['TEMP_RETENTION_MINUTES'] || 30));
const GUEST_DAILY_LIMIT = Math.max(1, Number(process.env['GUEST_DAILY_LIMIT'] || 2));

interface CachedTempAsset {
  buffer: Buffer;
  mimeType: string;
  expiresAt: number;
}

// Temporary in-memory TTL store for active downloads when Cloudinary is not configured.
// Strictly purged on expiration matching TEMP_RETENTION_MINUTES (never permanent storage).
const tempResultCache = new Map<string, CachedTempAsset>();
const inFlightIdempotency = new Map<string, string>();
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateLimitBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) {
    return false;
  }
  bucket.count += 1;
  return true;
}

function getGuestKey(req: Request): string {
  const clientHeader = String(req.headers['x-snapcut-client'] || '').trim();
  const forwarded = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local')
    .split(',')[0]
    .trim();
  return crypto
    .createHash('sha256')
    .update(`${forwarded}:${clientHeader || 'browser'}`)
    .digest('hex')
    .slice(0, 32);
}

async function expireStaleJobs(): Promise<number> {
  const now = new Date();
  // Purge local TTL cache first
  for (const [k, asset] of tempResultCache.entries()) {
    if (asset.expiresAt <= now.getTime()) {
      tempResultCache.delete(k);
    }
  }

  try {
    const stale = await db
      .select()
      .from(processingJobs)
      .where(
        and(
          lt(processingJobs.expiresAt, now),
          sql`${processingJobs.status} IN ('completed', 'queued', 'processing')`,
        ),
      )
      .limit(50);

    for (const job of stale) {
      if (job.temporaryOriginalAssetId) {
        await deleteCloudinaryAsset(job.temporaryOriginalAssetId).catch((err) =>
          console.error('Failed to delete original Cloudinary asset:', err),
        );
      }
      if (job.temporaryOutputAssetId) {
        await deleteCloudinaryAsset(job.temporaryOutputAssetId).catch((err) =>
          console.error('Failed to delete output Cloudinary asset:', err),
        );
      }
      tempResultCache.delete(job.jobUuid);
      await db
        .update(processingJobs)
        .set({
          status: 'expired',
          temporaryResultUrl: null,
          temporaryOriginalAssetId: null,
          temporaryOutputAssetId: null,
        })
        .where(eq(processingJobs.id, job.id));
    }

    return stale.length;
  } catch (err) {
    console.error('Background expiration check failed:', err);
    return 0;
  }
}

async function releaseReservedJobCredit(jobId: number, userId: number | null, guestKey: string | null) {
  await db.transaction(async (tx) => {
    if (userId) {
      const deleted = await tx
        .delete(usageRecords)
        .where(and(eq(usageRecords.processingJobId, jobId), eq(usageRecords.userId, userId)))
        .returning();
      if (deleted.length > 0) {
        await tx
          .update(profiles)
          .set({ creditsBalance: sql`${profiles.creditsBalance} + ${deleted[0].creditsUsed}` })
          .where(eq(profiles.id, userId));
      }
    } else if (guestKey) {
      const today = getTodayUtcDateString();
      await tx
        .update(guestUsage)
        .set({ count: sql`GREATEST(0, ${guestUsage.count} - 1)`, updatedAt: new Date() })
        .where(and(eq(guestUsage.guestKey, guestKey), eq(guestUsage.usageDate, today)));
    }
  });
}

async function runAsyncBackgroundRemoval(params: {
  jobId: number;
  jobUuid: string;
  userId: number | null;
  guestKey: string | null;
  buffer: Buffer;
  filename: string;
  mimeType: string;
  highRes: boolean;
  expiresAt: Date;
}) {
  const provider = getBackgroundRemovalProvider();
  try {
    const result = await provider.removeBackground({
      buffer: params.buffer,
      filename: params.filename,
      mimeType: params.mimeType,
      sizeMode: params.highRes ? 'full' : 'auto',
    });

    let outputAssetId: string | null = null;
    let resultUrl = `/api/jobs/${params.jobUuid}/download`;

    if (getCloudinaryConfig()) {
      const uploaded = await uploadPngBufferToCloudinary(
        result.buffer,
        `out_${params.jobUuid}`,
        'snapcut-temp',
      );
      if (uploaded) {
        outputAssetId = uploaded.publicId;
        resultUrl = `/api/jobs/${params.jobUuid}/download`;
      }
    }

    tempResultCache.set(params.jobUuid, {
      buffer: result.buffer,
      mimeType: 'image/png',
      expiresAt: params.expiresAt.getTime(),
    });

    await db
      .update(processingJobs)
      .set({
        status: 'completed',
        width: result.width,
        height: result.height,
        temporaryOutputAssetId: outputAssetId,
        temporaryResultUrl: resultUrl,
        completedAt: new Date(),
      })
      .where(eq(processingJobs.id, params.jobId));
  } catch (err) {
    const code = err instanceof ProviderError ? err.code : 'PROCESSING_FAILED';
    const message =
      err instanceof ProviderError
        ? err.message
        : 'Unable to process this image. Please try again.';

    await releaseReservedJobCredit(params.jobId, params.userId, params.guestKey).catch((e) =>
      console.error('Credit release error:', e),
    );

    await db
      .update(processingJobs)
      .set({
        status: 'failed',
        errorCode: code,
        errorMessage: message,
      })
      .where(eq(processingJobs.id, params.jobId));
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    express.json({
      limit: '16mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );

  // Public integration configuration status & plans
  app.get('/api/plans', async (_req, res) => {
    try {
      const dbPlans = await ensureDefaultPlans();
      const provider = getBackgroundRemovalProvider();
      res.json({
        success: true,
        plans: dbPlans,
        creditPacks: CREDIT_PACKS,
        integrations: {
          aiProviderConfigured: provider.isConfigured(),
          aiProviderName: provider.name,
          cloudinaryConfigured: Boolean(getCloudinaryConfig()),
          n8nConfigured: isN8nConfigured(),
          razorpayConfigured: Boolean(getRazorpayConfig()),
          retentionMinutes: RETENTION_MINUTES,
          guestDailyLimit: GUEST_DAILY_LIMIT,
        },
      });
    } catch (error) {
      console.error('GET /api/plans failed:', error);
      res.status(500).json({
        success: false,
        error: { code: 'PLANS_FETCH_FAILED', message: 'Unable to load pricing plans.' },
      });
    }
  });

  // Upload session (Cloudinary signed credentials or direct validated upload session)
  app.post('/api/upload/session', optionalAuth, async (req: AuthRequest, res) => {
    const clientIpKey = getGuestKey(req);
    if (!checkRateLimit(`upload:${clientIpKey}`, 25, 60_000)) {
      res.status(429).json({
        success: false,
        error: { code: 'RATE_LIMITED', message: 'Too many upload requests. Please wait a minute.' },
      });
      return;
    }

    const { filename, mimeType, sizeBytes } = req.body ?? {};
    const validation = validateImageFileMeta({
      filename: String(filename || ''),
      mimeType: String(mimeType || ''),
      sizeBytes: Number(sizeBytes || 0),
    });

    if (!validation.valid) {
      res.status(400).json({
        success: false,
        error: { code: validation.code, message: validation.message },
      });
      return;
    }

    const sessionId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + RETENTION_MINUTES * 60_000);
    const cloudinarySession = createCloudinaryUploadSession(`orig_${sessionId}`, 'snapcut-temp');

    res.json({
      success: true,
      sessionId,
      storageProvider: cloudinarySession ? 'cloudinary' : 'server-ephemeral',
      cloudinary: cloudinarySession,
      expiresAt: expiresAt.toISOString(),
    });
  });

  app.post('/api/upload/complete', optionalAuth, async (req: AuthRequest, res) => {
    const { sessionId, publicId } = req.body ?? {};
    if (!sessionId) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_SESSION', message: 'Missing upload session ID.' },
      });
      return;
    }
    res.json({
      success: true,
      sessionId: String(sessionId),
      verifiedAssetId: publicId ? String(publicId) : null,
    });
  });

  // Core AI background removal job endpoint
  app.post('/api/process', optionalAuth, async (req: AuthRequest, res) => {
    const guestKey = getGuestKey(req);
    if (!checkRateLimit(`process:${req.user?.uid || guestKey}`, 15, 60_000)) {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'Processing rate limit exceeded. Please wait before submitting another image.',
        },
      });
      return;
    }

    const {
      filename,
      mimeType,
      sizeBytes,
      imageBase64,
      cloudinaryPublicId,
      cloudinaryUrl,
      idempotencyKey,
    } = req.body ?? {};

    if (idempotencyKey && inFlightIdempotency.has(String(idempotencyKey))) {
      const existingUuid = inFlightIdempotency.get(String(idempotencyKey))!;
      res.json({ success: true, jobId: existingUuid, status: 'processing' });
      return;
    }

    const validation = validateImageFileMeta({
      filename: String(filename || ''),
      mimeType: String(mimeType || ''),
      sizeBytes: Number(sizeBytes || 0),
    });

    if (!validation.valid) {
      res.status(400).json({
        success: false,
        error: { code: validation.code, message: validation.message },
      });
      return;
    }

    let imageBuffer: Buffer | null = null;
    if (typeof imageBase64 === 'string' && imageBase64.length > 0) {
      const cleaned = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
      imageBuffer = Buffer.from(cleaned, 'base64');
    } else if (typeof cloudinaryUrl === 'string' && cloudinaryUrl.startsWith('https://')) {
      const fetched = await fetch(cloudinaryUrl).catch(() => null);
      if (fetched && fetched.ok) {
        imageBuffer = Buffer.from(await fetched.arrayBuffer());
      }
    }

    if (!imageBuffer || imageBuffer.length === 0) {
      res.status(400).json({
        success: false,
        error: { code: 'EMPTY_FILE', message: 'Image payload is missing or unreadable.' },
      });
      return;
    }

    if (imageBuffer.length > 10 * 1024 * 1024) {
      res.status(400).json({
        success: false,
        error: { code: 'FILE_TOO_LARGE', message: 'Image exceeds the 10 MB maximum file size limit.' },
      });
      return;
    }

    let detectedWidth: number | null = null;
    let detectedHeight: number | null = null;
    try {
      const dims = imageSize(imageBuffer);
      detectedWidth = dims.width ?? null;
      detectedHeight = dims.height ?? null;
    } catch {
      res.status(400).json({
        success: false,
        error: {
          code: 'CORRUPT_IMAGE',
          message: 'The uploaded file is not a valid JPG, PNG, or WEBP image.',
        },
      });
      return;
    }

    try {
      const today = getTodayUtcDateString();
      const jobUuid = crypto.randomUUID();
      const expiresAt = new Date(Date.now() + RETENTION_MINUTES * 60_000);
      let userId: number | null = null;
      let highRes = false;

      if (req.user) {
        const profile = await getOrCreateProfile({
          uid: req.user.uid,
          email: req.user.email ?? '',
          fullName: req.user.name,
          avatarUrl: req.user.picture,
        });
        userId = profile.id;
        const { plan } = await getActivePlanForUser(profile.id);
        const counts = await getUserUsageCounts(profile.id);
        highRes = plan.highResDownloads;

        const quota = evaluateQuotaEligibility({
          isGuest: false,
          dailyUsed: counts.dailyUsed,
          monthlyUsed: counts.monthlyUsed,
          creditsBalance: profile.creditsBalance,
          dailyLimit: plan.dailyLimit,
          monthlyLimit: plan.monthlyLimit,
          guestDailyLimit: GUEST_DAILY_LIMIT,
        });

        if (!quota.allowed) {
          res.status(403).json({
            success: false,
            error: { code: quota.code, message: quota.message },
          });
          return;
        }
      } else {
        const [guestRow] = await db
          .select()
          .from(guestUsage)
          .where(and(eq(guestUsage.guestKey, guestKey), eq(guestUsage.usageDate, today)))
          .limit(1);

        const quota = evaluateQuotaEligibility({
          isGuest: true,
          dailyUsed: guestRow?.count ?? 0,
          monthlyUsed: guestRow?.count ?? 0,
          creditsBalance: 1,
          dailyLimit: GUEST_DAILY_LIMIT,
          monthlyLimit: GUEST_DAILY_LIMIT,
          guestDailyLimit: GUEST_DAILY_LIMIT,
        });

        if (!quota.allowed) {
          res.status(403).json({
            success: false,
            error: { code: quota.code, message: quota.message },
          });
          return;
        }
      }

      // Atomic reservation + job creation
      const createdJob = await db.transaction(async (tx) => {
        if (userId) {
          const [decremented] = await tx
            .update(profiles)
            .set({
              creditsBalance: sql`${profiles.creditsBalance} - 1`,
              updatedAt: new Date(),
            })
            .where(and(eq(profiles.id, userId), sql`${profiles.creditsBalance} >= 1`))
            .returning();

          if (!decremented) {
            throw new ProviderError(
              'INSUFFICIENT_CREDITS',
              'Insufficient credits to process this image.',
              403,
            );
          }
        } else {
          await tx
            .insert(guestUsage)
            .values({ guestKey, usageDate: today, count: 1 })
            .onConflictDoUpdate({
              target: [guestUsage.guestKey, guestUsage.usageDate],
              set: { count: sql`${guestUsage.count} + 1`, updatedAt: new Date() },
            });
        }

        const [job] = await tx
          .insert(processingJobs)
          .values({
            jobUuid,
            userId,
            guestKey: userId ? null : guestKey,
            originalFilename: String(filename).slice(0, 180),
            originalFormat: validation.normalizedExt,
            originalSize: imageBuffer!.length,
            width: detectedWidth,
            height: detectedHeight,
            status: 'processing',
            provider: getBackgroundRemovalProvider().name,
            outputFormat: 'png',
            temporaryOriginalAssetId: cloudinaryPublicId ? String(cloudinaryPublicId) : null,
            expiresAt,
          })
          .returning();

        if (userId) {
          await tx.insert(usageRecords).values({
            userId,
            processingJobId: job.id,
            creditsUsed: 1,
            usageDate: today,
          });
        }

        return job;
      });

      if (idempotencyKey) {
        inFlightIdempotency.set(String(idempotencyKey), jobUuid);
        setTimeout(() => inFlightIdempotency.delete(String(idempotencyKey)), 60_000);
      }

      // Trigger n8n workflow if configured, otherwise execute modular provider worker asynchronously
      if (isN8nConfigured() && cloudinaryPublicId) {
        const appUrl = process.env['APP_URL'] || `http://localhost:${PORT}`;
        await triggerN8nProcessingWorkflow({
          jobUuid,
          callbackUrl: `${appUrl}/api/n8n/callback`,
          assetId: String(cloudinaryPublicId),
        }).catch((err) => {
          console.error('n8n trigger failed, running local worker:', err);
          void runAsyncBackgroundRemoval({
            jobId: createdJob.id,
            jobUuid,
            userId,
            guestKey: userId ? null : guestKey,
            buffer: imageBuffer!,
            filename: String(filename),
            mimeType: String(mimeType),
            highRes,
            expiresAt,
          });
        });
      } else {
        setImmediate(() => {
          void runAsyncBackgroundRemoval({
            jobId: createdJob.id,
            jobUuid,
            userId,
            guestKey: userId ? null : guestKey,
            buffer: imageBuffer!,
            filename: String(filename),
            mimeType: String(mimeType),
            highRes,
            expiresAt,
          });
        });
      }

      res.status(202).json({
        success: true,
        jobId: jobUuid,
        status: 'processing',
        expiresAt: expiresAt.toISOString(),
        format: 'png',
      });
    } catch (error) {
      if (error instanceof ProviderError) {
        res.status(error.statusCode).json({
          success: false,
          error: { code: error.code, message: error.message },
        });
        return;
      }
      console.error('POST /api/process error:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'PROCESSING_FAILED',
          message: 'Unable to start image processing. Please try again.',
        },
      });
    }
  });

  // Poll job status (supports page refresh recovery)
  app.get('/api/jobs/:id', optionalAuth, async (req: AuthRequest, res) => {
    const jobUuid = String(req.params['id'] || '');
    const guestKey = getGuestKey(req);

    try {
      const [job] = await db
        .select()
        .from(processingJobs)
        .where(eq(processingJobs.jobUuid, jobUuid))
        .limit(1);

      if (!job) {
        res.status(404).json({
          success: false,
          error: { code: 'JOB_NOT_FOUND', message: 'Processing job not found.' },
        });
        return;
      }

      if (job.userId) {
        if (!req.user) {
          res.status(403).json({
            success: false,
            error: { code: 'FORBIDDEN', message: 'Sign in required to view this job.' },
          });
          return;
        }
        const profile = await getOrCreateProfile({
          uid: req.user.uid,
          email: req.user.email ?? '',
        });
        if (profile.id !== job.userId) {
          res.status(403).json({
            success: false,
            error: { code: 'FORBIDDEN', message: 'You do not have access to this job.' },
          });
          return;
        }
      } else if (job.guestKey && job.guestKey !== guestKey) {
        res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Unauthorized job access.' },
        });
        return;
      }

      if (job.status === 'completed' && job.expiresAt < new Date()) {
        tempResultCache.delete(job.jobUuid);
        await db
          .update(processingJobs)
          .set({ status: 'expired', temporaryResultUrl: null })
          .where(eq(processingJobs.id, job.id));
        job.status = 'expired';
        job.temporaryResultUrl = null;
      }

      res.json({
        success: true,
        jobId: job.jobUuid,
        status: job.status,
        resultUrl: job.status === 'completed' ? `/api/jobs/${job.jobUuid}/download` : null,
        format: job.outputFormat,
        job: {
          jobUuid: job.jobUuid,
          originalFilename: job.originalFilename,
          originalFormat: job.originalFormat,
          originalSize: job.originalSize,
          width: job.width,
          height: job.height,
          status: job.status,
          provider: job.provider,
          outputFormat: job.outputFormat,
          resultUrl: job.status === 'completed' ? `/api/jobs/${job.jobUuid}/download` : null,
          expiresAt: job.expiresAt.toISOString(),
          errorCode: job.errorCode,
          errorMessage: job.errorMessage,
          createdAt: job.createdAt.toISOString(),
          completedAt: job.completedAt ? job.completedAt.toISOString() : null,
        },
      });
    } catch (error) {
      console.error('GET /api/jobs/:id error:', error);
      res.status(500).json({
        success: false,
        error: { code: 'JOB_FETCH_FAILED', message: 'Unable to retrieve processing status.' },
      });
    }
  });

  // Download genuine transparent PNG output
  app.get('/api/jobs/:id/download', optionalAuth, async (req: AuthRequest, res) => {
    const jobUuid = String(req.params['id'] || '');
    const guestKey = getGuestKey(req);

    try {
      const [job] = await db
        .select()
        .from(processingJobs)
        .where(eq(processingJobs.jobUuid, jobUuid))
        .limit(1);

      if (!job) {
        res.status(404).json({
          success: false,
          error: { code: 'JOB_NOT_FOUND', message: 'Image result not found.' },
        });
        return;
      }

      if (job.userId) {
        if (!req.user) {
          res.status(403).json({
            success: false,
            error: { code: 'FORBIDDEN', message: 'Sign in required to download this image.' },
          });
          return;
        }
        const profile = await getOrCreateProfile({
          uid: req.user.uid,
          email: req.user.email ?? '',
        });
        if (profile.id !== job.userId) {
          res.status(403).json({
            success: false,
            error: { code: 'FORBIDDEN', message: 'Unauthorized download attempt.' },
          });
          return;
        }
      } else if (job.guestKey && job.guestKey !== guestKey) {
        res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Unauthorized download attempt.' },
        });
        return;
      }

      if (job.status === 'expired' || job.expiresAt < new Date()) {
        tempResultCache.delete(jobUuid);
        res.status(410).json({
          success: false,
          error: {
            code: 'ASSET_EXPIRED',
            message: 'Temporary storage has expired for this image. Please re-process to generate a new PNG.',
          },
        });
        return;
      }

      const cached = tempResultCache.get(jobUuid);
      if (!cached) {
        res.status(410).json({
          success: false,
          error: {
            code: 'ASSET_EXPIRED',
            message: 'Temporary output is no longer available.',
          },
        });
        return;
      }

      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Content-Disposition', 'attachment; filename="snapcut-ai-result.png"');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(cached.buffer);
    } catch (error) {
      console.error('GET /api/jobs/:id/download error:', error);
      res.status(500).json({
        success: false,
        error: { code: 'DOWNLOAD_FAILED', message: 'Unable to download processed image.' },
      });
    }
  });

  // Authenticated user dashboard usage & recent jobs
  app.get('/api/usage', requireAuth, async (req: AuthRequest, res) => {
    try {
      await expireStaleJobs();
      const profile = await getOrCreateProfile({
        uid: req.user!.uid,
        email: req.user!.email ?? '',
        fullName: req.user!.name,
        avatarUrl: req.user!.picture,
      });

      const { plan, subscription } = await getActivePlanForUser(profile.id);
      const counts = await getUserUsageCounts(profile.id);
      const jobs = await db
        .select()
        .from(processingJobs)
        .where(eq(processingJobs.userId, profile.id))
        .orderBy(desc(processingJobs.createdAt))
        .limit(20);

      res.json({
        success: true,
        profile: {
          id: profile.id,
          uid: profile.uid,
          fullName: profile.fullName,
          email: profile.email,
          avatarUrl: profile.avatarUrl ?? '',
          creditsBalance: profile.creditsBalance,
          createdAt: profile.createdAt.toISOString(),
        },
        plan,
        subscription: subscription
          ? {
              id: subscription.id,
              status: subscription.status,
              billingCycle: subscription.billingCycle,
              currentPeriodStart: subscription.currentPeriodStart.toISOString(),
              currentPeriodEnd: subscription.currentPeriodEnd.toISOString(),
            }
          : null,
        usage: {
          dailyUsed: counts.dailyUsed,
          dailyLimit: plan.dailyLimit,
          monthlyUsed: counts.monthlyUsed,
          monthlyLimit: plan.monthlyLimit,
          remainingCredits: profile.creditsBalance,
          totalCompleted: counts.totalCompleted,
        },
        recentJobs: jobs.map((j) => ({
          jobUuid: j.jobUuid,
          originalFilename: j.originalFilename,
          originalFormat: j.originalFormat,
          originalSize: j.originalSize,
          width: j.width,
          height: j.height,
          status: j.status,
          provider: j.provider,
          outputFormat: j.outputFormat,
          resultUrl:
            j.status === 'completed' && tempResultCache.has(j.jobUuid)
              ? `/api/jobs/${j.jobUuid}/download`
              : null,
          expiresAt: j.expiresAt.toISOString(),
          errorCode: j.errorCode,
          errorMessage: j.errorMessage,
          createdAt: j.createdAt.toISOString(),
          completedAt: j.completedAt ? j.completedAt.toISOString() : null,
        })),
      });
    } catch (error) {
      console.error('GET /api/usage error:', error);
      res.status(500).json({
        success: false,
        error: { code: 'USAGE_FETCH_FAILED', message: 'Unable to load dashboard usage data.' },
      });
    }
  });

  // Subscription status
  app.get('/api/subscription', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateProfile({
        uid: req.user!.uid,
        email: req.user!.email ?? '',
      });
      const { plan, subscription } = await getActivePlanForUser(profile.id);
      const paymentHistory = await db
        .select()
        .from(payments)
        .where(eq(payments.userId, profile.id))
        .orderBy(desc(payments.createdAt))
        .limit(10);

      res.json({
        success: true,
        plan,
        subscription,
        payments: paymentHistory,
      });
    } catch (error) {
      console.error('GET /api/subscription error:', error);
      res.status(500).json({
        success: false,
        error: { code: 'SUBSCRIPTION_FETCH_FAILED', message: 'Unable to load subscription.' },
      });
    }
  });

  // Cancel active subscription
  app.post('/api/cancel-subscription', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateProfile({
        uid: req.user!.uid,
        email: req.user!.email ?? '',
      });

      const updated = await db
        .update(subscriptions)
        .set({ status: 'cancelled', updatedAt: new Date() })
        .where(and(eq(subscriptions.userId, profile.id), eq(subscriptions.status, 'active')))
        .returning();

      if (updated.length === 0) {
        res.status(404).json({
          success: false,
          error: { code: 'NO_ACTIVE_SUBSCRIPTION', message: 'No active paid subscription found.' },
        });
        return;
      }

      res.json({ success: true, status: 'cancelled' });
    } catch (error) {
      console.error('POST /api/cancel-subscription error:', error);
      res.status(500).json({
        success: false,
        error: { code: 'CANCEL_FAILED', message: 'Unable to cancel subscription.' },
      });
    }
  });

  // Razorpay order creation
  app.post('/api/create-payment', requireAuth, async (req: AuthRequest, res) => {
    const parsed = createPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_REQUEST', message: parsed.error.issues[0]?.message ?? 'Invalid checkout request.' },
      });
      return;
    }

    if (!getRazorpayConfig()) {
      res.status(503).json({
        success: false,
        error: {
          code: 'PAYMENT_PROVIDER_NOT_CONFIGURED',
          message:
            'Razorpay credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured on the server. Add them to Secrets / environment variables to enable checkout.',
        },
      });
      return;
    }

    try {
      const profile = await getOrCreateProfile({
        uid: req.user!.uid,
        email: req.user!.email ?? '',
      });

      let amountPaise = 0;
      let currency = 'INR';
      let planId: number | null = null;
      let creditsGranted = 0;
      const notes: Record<string, string> = {
        userId: String(profile.id),
        type: parsed.data.type,
      };

      if (parsed.data.type === 'subscription') {
        const allPlans = await ensureDefaultPlans();
        const plan = allPlans.find((p) => p.slug === parsed.data.planSlug);
        if (!plan || plan.slug === 'free') {
          res.status(400).json({
            success: false,
            error: { code: 'INVALID_PLAN', message: 'Please choose a paid subscription plan.' },
          });
          return;
        }
        const cycle = parsed.data.billingCycle ?? 'monthly';
        amountPaise = cycle === 'annual' ? plan.annualPriceCents : plan.monthlyPriceCents;
        currency = plan.currency;
        planId = plan.id;
        creditsGranted = plan.monthlyLimit;
        notes['planId'] = String(plan.id);
        notes['billingCycle'] = cycle;
      } else {
        const pack = CREDIT_PACKS.find((c) => c.id === parsed.data.creditPackId);
        if (!pack) {
          res.status(400).json({
            success: false,
            error: { code: 'INVALID_PACK', message: 'Please select a valid credit pack.' },
          });
          return;
        }
        amountPaise = pack.priceCents;
        currency = pack.currency;
        creditsGranted = pack.credits;
        notes['creditPackId'] = pack.id;
      }

      const order = await createRazorpayOrder({
        amountPaise,
        currency,
        receipt: `rcpt_${profile.id}_${Date.now()}`,
        notes,
      });

      await db.insert(payments).values({
        userId: profile.id,
        planId,
        razorpayOrderId: order.id,
        amountCents: order.amount,
        currency: order.currency,
        paymentType: parsed.data.type,
        creditsGranted,
        paymentStatus: 'created',
      });

      res.json({
        success: true,
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        keyId: order.keyId,
      });
    } catch (error) {
      console.error('POST /api/create-payment error:', error);
      res.status(502).json({
        success: false,
        error: { code: 'PAYMENT_INIT_FAILED', message: 'Unable to initialize Razorpay checkout.' },
      });
    }
  });

  // Verify Razorpay checkout signature & grant entitlement atomically
  app.post('/api/verify-payment', requireAuth, async (req: AuthRequest, res) => {
    const parsed = verifyPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_SIGNATURE_PAYLOAD', message: 'Invalid payment verification payload.' },
      });
      return;
    }

    const valid = verifyRazorpayPaymentSignature({
      orderId: parsed.data.razorpayOrderId,
      paymentId: parsed.data.razorpayPaymentId,
      signature: parsed.data.razorpaySignature,
    });

    if (!valid) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_SIGNATURE', message: 'Payment signature verification failed.' },
      });
      return;
    }

    try {
      const profile = await getOrCreateProfile({
        uid: req.user!.uid,
        email: req.user!.email ?? '',
      });

      await db.transaction(async (tx) => {
        const [payment] = await tx
          .select()
          .from(payments)
          .where(
            and(
              eq(payments.razorpayOrderId, parsed.data.razorpayOrderId),
              eq(payments.userId, profile.id),
            ),
          )
          .limit(1);

        if (!payment || payment.paymentStatus === 'captured') {
          return;
        }

        await tx
          .update(payments)
          .set({
            razorpayPaymentId: parsed.data.razorpayPaymentId,
            paymentStatus: 'captured',
          })
          .where(eq(payments.id, payment.id));

        await tx
          .update(profiles)
          .set({
            creditsBalance: sql`${profiles.creditsBalance} + ${payment.creditsGranted}`,
            updatedAt: new Date(),
          })
          .where(eq(profiles.id, profile.id));

        if (payment.paymentType === 'subscription' && payment.planId) {
          const periodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
          await tx
            .update(subscriptions)
            .set({ status: 'superseded', updatedAt: new Date() })
            .where(and(eq(subscriptions.userId, profile.id), eq(subscriptions.status, 'active')));

          await tx.insert(subscriptions).values({
            userId: profile.id,
            planId: payment.planId,
            status: 'active',
            billingCycle: 'monthly',
            currentPeriodStart: new Date(),
            currentPeriodEnd: periodEnd,
          });
        }
      });

      res.json({ success: true, verified: true });
    } catch (error) {
      console.error('POST /api/verify-payment error:', error);
      res.status(500).json({
        success: false,
        error: { code: 'VERIFICATION_ERROR', message: 'Unable to finalize verified payment.' },
      });
    }
  });

  // Razorpay server-to-server webhook with idempotency
  app.post('/api/payment-webhook', async (req: Request & { rawBody?: Buffer }, res) => {
    const signature = String(req.headers['x-razorpay-signature'] || '');
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));

    if (!verifyRazorpayWebhookSignature({ rawBody, signature })) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_WEBHOOK_SIGNATURE', message: 'Webhook signature invalid.' },
      });
      return;
    }

    const eventId = String(req.headers['x-razorpay-event-id'] || req.body?.payload?.payment?.entity?.id || '');
    const eventType = String(req.body?.event || 'unknown');

    if (!eventId) {
      res.status(400).json({
        success: false,
        error: { code: 'MISSING_EVENT_ID', message: 'Missing provider event ID.' },
      });
      return;
    }

    try {
      const existing = await db
        .select()
        .from(paymentEvents)
        .where(eq(paymentEvents.providerEventId, eventId))
        .limit(1);

      if (existing[0]) {
        res.json({ success: true, duplicate: true });
        return;
      }

      await db.insert(paymentEvents).values({
        providerEventId: eventId,
        eventType,
        processingStatus: 'processed',
        processedAt: new Date(),
      });

      const paymentEntity = req.body?.payload?.payment?.entity;
      if (eventType === 'payment.captured' && paymentEntity?.order_id) {
        await db.transaction(async (tx) => {
          const [payment] = await tx
            .select()
            .from(payments)
            .where(eq(payments.razorpayOrderId, String(paymentEntity.order_id)))
            .limit(1);

          if (payment && payment.paymentStatus !== 'captured') {
            await tx
              .update(payments)
              .set({
                razorpayPaymentId: String(paymentEntity.id || ''),
                paymentStatus: 'captured',
              })
              .where(eq(payments.id, payment.id));

            await tx
              .update(profiles)
              .set({
                creditsBalance: sql`${profiles.creditsBalance} + ${payment.creditsGranted}`,
                updatedAt: new Date(),
              })
              .where(eq(profiles.id, payment.userId));
          }
        });
      } else if (eventType === 'payment.failed' && paymentEntity?.order_id) {
        await db
          .update(payments)
          .set({ paymentStatus: 'failed' })
          .where(eq(payments.razorpayOrderId, String(paymentEntity.order_id)));
      }

      res.json({ success: true });
    } catch (error) {
      console.error('POST /api/payment-webhook error:', error);
      res.status(500).json({
        success: false,
        error: { code: 'WEBHOOK_FAILED', message: 'Webhook processing error.' },
      });
    }
  });

  // n8n workflow callback & scheduled cleanup endpoints
  app.post('/api/n8n/callback', async (req: Request & { rawBody?: Buffer }, res) => {
    const signature = String(req.headers['x-snapcut-signature'] || '');
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));

    if (!verifyN8nSignature(rawBody, signature)) {
      res.status(401).json({
        success: false,
        error: { code: 'INVALID_SIGNATURE', message: 'Invalid n8n callback signature.' },
      });
      return;
    }

    const { jobUuid, status, temporaryOutputAssetId, temporaryResultUrl, errorMessage } =
      req.body ?? {};
    const [job] = await db
      .select()
      .from(processingJobs)
      .where(eq(processingJobs.jobUuid, String(jobUuid || '')))
      .limit(1);

    if (!job) {
      res.status(404).json({ success: false, error: { code: 'JOB_NOT_FOUND', message: 'Job not found.' } });
      return;
    }

    if (job.status === 'completed' || job.status === 'failed') {
      res.json({ success: true, idempotent: true });
      return;
    }

    if (status === 'completed') {
      await db
        .update(processingJobs)
        .set({
          status: 'completed',
          temporaryOutputAssetId: temporaryOutputAssetId ? String(temporaryOutputAssetId) : null,
          temporaryResultUrl: temporaryResultUrl ? String(temporaryResultUrl) : null,
          completedAt: new Date(),
        })
        .where(eq(processingJobs.id, job.id));
    } else {
      await releaseReservedJobCredit(job.id, job.userId, job.guestKey);
      await db
        .update(processingJobs)
        .set({
          status: 'failed',
          errorCode: 'WORKFLOW_FAILED',
          errorMessage: String(errorMessage || 'Workflow processing failed.'),
        })
        .where(eq(processingJobs.id, job.id));
    }

    res.json({ success: true });
  });

  app.post('/api/cleanup/expired', async (req: Request & { rawBody?: Buffer }, res) => {
    const signature = String(req.headers['x-snapcut-signature'] || '');
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));
    if (isN8nConfigured() && !verifyN8nSignature(rawBody, signature)) {
      res.status(401).json({
        success: false,
        error: { code: 'INVALID_SIGNATURE', message: 'Unauthorized cleanup trigger.' },
      });
      return;
    }
    const cleaned = await expireStaleJobs();
    res.json({ success: true, expiredCount: cleaned });
  });

  // Profile update & Account deletion
  app.patch('/api/profile', requireAuth, async (req: AuthRequest, res) => {
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_PROFILE', message: parsed.error.issues[0]?.message ?? 'Invalid input.' },
      });
      return;
    }

    try {
      const profile = await getOrCreateProfile({
        uid: req.user!.uid,
        email: req.user!.email ?? '',
      });
      const [updated] = await db
        .update(profiles)
        .set({ fullName: parsed.data.fullName, updatedAt: new Date() })
        .where(eq(profiles.id, profile.id))
        .returning();

      res.json({ success: true, profile: updated });
    } catch (error) {
      console.error('PATCH /api/profile error:', error);
      res.status(500).json({
        success: false,
        error: { code: 'PROFILE_UPDATE_FAILED', message: 'Unable to update profile.' },
      });
    }
  });

  app.delete('/api/account', requireAuth, async (req: AuthRequest, res) => {
    try {
      const [deleted] = await db
        .delete(profiles)
        .where(eq(profiles.uid, req.user!.uid))
        .returning();
      res.json({ success: true, deleted: Boolean(deleted) });
    } catch (error) {
      console.error('DELETE /api/account error:', error);
      res.status(500).json({
        success: false,
        error: { code: 'ACCOUNT_DELETE_FAILED', message: 'Unable to delete account data.' },
      });
    }
  });

  // Contact form persistence
  app.post('/api/contact', async (req, res) => {
    const guestKey = getGuestKey(req);
    if (!checkRateLimit(`contact:${guestKey}`, 5, 60_000)) {
      res.status(429).json({
        success: false,
        error: { code: 'RATE_LIMITED', message: 'Please wait before sending another message.' },
      });
      return;
    }

    const parsed = contactSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid contact form input.' },
      });
      return;
    }

    try {
      const [created] = await db
        .insert(contactSubmissions)
        .values({
          name: parsed.data.name,
          email: parsed.data.email,
          subject: parsed.data.subject,
          message: parsed.data.message,
        })
        .returning();

      res.status(201).json({ success: true, submissionId: created.id });
    } catch (error) {
      console.error('POST /api/contact error:', error);
      res.status(500).json({
        success: false,
        error: { code: 'CONTACT_FAILED', message: 'Unable to submit message. Please try again.' },
      });
    }
  });

  // Periodic cleanup for expired 30-minute temporary assets
  setInterval(() => {
    void expireStaleJobs();
  }, 5 * 60_000);

  // Vite dev middleware or production static assets
  if (process.env['NODE_ENV'] === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Centralized error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled Express error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected server error occurred.' },
    });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SnapCut AI server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
