import { and, desc, eq, gte, like, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  plans,
  processingJobs,
  profiles,
  subscriptions,
  usageRecords,
} from '../db/schema.ts';
import type { CreditPackDto, PlanDto } from '../types/api.ts';
import { getMonthPrefixUtc, getTodayUtcDateString } from '../utils/quota.ts';

const DEFAULT_PLANS: Array<Omit<PlanDto, 'id'> & { sortOrder: number }> = [
  {
    slug: 'free',
    name: 'Free',
    tagline: 'For personal trials and occasional cutouts',
    monthlyPriceCents: 0,
    annualPriceCents: 0,
    currency: 'INR',
    dailyLimit: 3,
    monthlyLimit: 15,
    features: [
      'Up to 3 daily background removals',
      '15 monthly processing allowance',
      'Standard AI processing speed',
      'Transparent PNG downloads',
      '30-minute temporary secure storage',
    ],
    apiAccess: false,
    priorityProcessing: false,
    highResDownloads: false,
    sortOrder: 1,
  },
  {
    slug: 'pro',
    name: 'Pro',
    tagline: 'For creators, designers, and e-commerce sellers',
    monthlyPriceCents: 79900,
    annualPriceCents: 799000,
    currency: 'INR',
    dailyLimit: 40,
    monthlyLimit: 300,
    features: [
      'Up to 40 daily background removals',
      '300 monthly processing credits',
      'Priority AI processing queue',
      'Full-resolution transparent PNG downloads',
      'Processing history dashboard & priority support',
    ],
    apiAccess: false,
    priorityProcessing: true,
    highResDownloads: true,
    sortOrder: 2,
  },
  {
    slug: 'business',
    name: 'Business',
    tagline: 'For teams, studios, and API-driven workflows',
    monthlyPriceCents: 249900,
    annualPriceCents: 2499000,
    currency: 'INR',
    dailyLimit: 200,
    monthlyLimit: 1500,
    features: [
      'Up to 200 daily background removals',
      '1,500 monthly processing credits',
      'Dedicated priority processing',
      'Commercial usage rights subject to provider terms',
      'REST API & webhook automation access',
    ],
    apiAccess: true,
    priorityProcessing: true,
    highResDownloads: true,
    sortOrder: 3,
  },
];

export const CREDIT_PACKS: CreditPackDto[] = [
  {
    id: 'pack_25',
    name: '25 Credit Pack',
    credits: 25,
    priceCents: 29900,
    currency: 'INR',
    description: 'Pay-as-you-go credits with no recurring subscription.',
  },
  {
    id: 'pack_100',
    name: '100 Credit Pack',
    credits: 100,
    priceCents: 89900,
    currency: 'INR',
    description: 'Ideal for seasonal product catalogs and campaigns.',
  },
  {
    id: 'pack_500',
    name: '500 Credit Pack',
    credits: 500,
    priceCents: 349900,
    currency: 'INR',
    description: 'High-volume studio pack for large media batches.',
  },
];

export async function ensureDefaultPlans(): Promise<PlanDto[]> {
  try {
    const existing = await db
      .select()
      .from(plans)
      .where(eq(plans.isActive, true))
      .orderBy(plans.sortOrder);

    if (existing.length === 0) {
      for (const p of DEFAULT_PLANS) {
        await db
          .insert(plans)
          .values({
            slug: p.slug,
            name: p.name,
            tagline: p.tagline,
            monthlyPriceCents: p.monthlyPriceCents,
            annualPriceCents: p.annualPriceCents,
            currency: p.currency,
            dailyLimit: p.dailyLimit,
            monthlyLimit: p.monthlyLimit,
            features: p.features,
            apiAccess: p.apiAccess,
            priorityProcessing: p.priorityProcessing,
            highResDownloads: p.highResDownloads,
            isActive: true,
            sortOrder: p.sortOrder,
          })
          .onConflictDoNothing({ target: plans.slug });
      }
      return await db
        .select()
        .from(plans)
        .where(eq(plans.isActive, true))
        .orderBy(plans.sortOrder);
    }

    return existing;
  } catch (error) {
    console.error('Database query failed in ensureDefaultPlans:', error);
    throw new Error('Unable to load subscription plans.', { cause: error });
  }
}

export async function getOrCreateProfile(params: {
  uid: string;
  email: string;
  fullName?: string;
  avatarUrl?: string;
}) {
  try {
    const existing = await db
      .select()
      .from(profiles)
      .where(eq(profiles.uid, params.uid))
      .limit(1);

    if (existing[0]) {
      if (
        (params.email && existing[0].email !== params.email) ||
        (params.avatarUrl && !existing[0].avatarUrl)
      ) {
        const [updated] = await db
          .update(profiles)
          .set({
            email: params.email || existing[0].email,
            avatarUrl: existing[0].avatarUrl || params.avatarUrl || '',
            updatedAt: new Date(),
          })
          .where(eq(profiles.id, existing[0].id))
          .returning();
        return updated;
      }
      return existing[0];
    }

    const [created] = await db
      .insert(profiles)
      .values({
        uid: params.uid,
        email: params.email || 'user@snapcut.ai',
        fullName: params.fullName || params.email?.split('@')[0] || 'SnapCut User',
        avatarUrl: params.avatarUrl || '',
        creditsBalance: 15,
      })
      .onConflictDoUpdate({
        target: profiles.uid,
        set: {
          email: params.email || 'user@snapcut.ai',
          updatedAt: new Date(),
        },
      })
      .returning();

    return created;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Unable to synchronize user profile.', { cause: error });
  }
}

export async function getActivePlanForUser(userId: number) {
  const allPlans = await ensureDefaultPlans();
  const freePlan = allPlans.find((p) => p.slug === 'free') ?? allPlans[0];

  const [sub] = await db
    .select()
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.userId, userId),
        eq(subscriptions.status, 'active'),
        gte(subscriptions.currentPeriodEnd, new Date()),
      ),
    )
    .orderBy(desc(subscriptions.createdAt))
    .limit(1);

  if (!sub) {
    return { plan: freePlan, subscription: null };
  }

  const matchedPlan = allPlans.find((p) => p.id === sub.planId) ?? freePlan;
  return { plan: matchedPlan, subscription: sub };
}

export async function getUserUsageCounts(userId: number) {
  const today = getTodayUtcDateString();
  const monthPrefix = getMonthPrefixUtc();

  const [dailyRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(usageRecords)
    .where(and(eq(usageRecords.userId, userId), eq(usageRecords.usageDate, today)));

  const [monthlyRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(usageRecords)
    .where(and(eq(usageRecords.userId, userId), like(usageRecords.usageDate, `${monthPrefix}%`)));

  const [completedRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(processingJobs)
    .where(and(eq(processingJobs.userId, userId), eq(processingJobs.status, 'completed')));

  return {
    dailyUsed: dailyRow?.count ?? 0,
    monthlyUsed: monthlyRow?.count ?? 0,
    totalCompleted: completedRow?.count ?? 0,
  };
}
