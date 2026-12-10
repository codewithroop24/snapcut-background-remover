import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const profiles = pgTable(
  'profiles',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    fullName: text('full_name').notNull().default(''),
    email: text('email').notNull(),
    avatarUrl: text('avatar_url').default(''),
    creditsBalance: integer('credits_balance').notNull().default(5),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('profiles_uid_idx').on(table.uid)],
);

export const plans = pgTable('plans', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  tagline: text('tagline').notNull(),
  monthlyPriceCents: integer('monthly_price_cents').notNull(),
  annualPriceCents: integer('annual_price_cents').notNull(),
  currency: text('currency').notNull().default('INR'),
  dailyLimit: integer('daily_limit').notNull(),
  monthlyLimit: integer('monthly_limit').notNull(),
  features: jsonb('features').$type<string[]>().notNull(),
  apiAccess: boolean('api_access').notNull().default(false),
  priorityProcessing: boolean('priority_processing').notNull().default(false),
  highResDownloads: boolean('high_res_downloads').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    planId: integer('plan_id')
      .references(() => plans.id)
      .notNull(),
    razorpaySubscriptionId: text('razorpay_subscription_id'),
    status: text('status').notNull().default('active'),
    billingCycle: text('billing_cycle').notNull().default('monthly'),
    currentPeriodStart: timestamp('current_period_start').defaultNow().notNull(),
    currentPeriodEnd: timestamp('current_period_end').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('subscriptions_user_idx').on(table.userId)],
);

export const processingJobs = pgTable(
  'processing_jobs',
  {
    id: serial('id').primaryKey(),
    jobUuid: text('job_uuid').notNull().unique(),
    userId: integer('user_id').references(() => profiles.id, { onDelete: 'set null' }),
    guestKey: text('guest_key'),
    originalFilename: text('original_filename').notNull(),
    originalFormat: text('original_format').notNull(),
    originalSize: integer('original_size').notNull(),
    width: integer('width'),
    height: integer('height'),
    status: text('status').notNull().default('queued'),
    provider: text('provider').notNull().default('removebg'),
    outputFormat: text('output_format').notNull().default('png'),
    temporaryOriginalAssetId: text('temporary_original_asset_id'),
    temporaryOutputAssetId: text('temporary_output_asset_id'),
    temporaryResultUrl: text('temporary_result_url'),
    expiresAt: timestamp('expires_at').notNull(),
    errorCode: text('error_code'),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [
    index('jobs_user_created_idx').on(table.userId, table.createdAt),
    index('jobs_expires_idx').on(table.expiresAt),
  ],
);

export const usageRecords = pgTable(
  'usage_records',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    processingJobId: integer('processing_job_id')
      .references(() => processingJobs.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    creditsUsed: integer('credits_used').notNull().default(1),
    usageDate: text('usage_date').notNull(), // YYYY-MM-DD
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('usage_user_date_idx').on(table.userId, table.usageDate)],
);

export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    planId: integer('plan_id').references(() => plans.id),
    razorpayPaymentId: text('razorpay_payment_id'),
    razorpayOrderId: text('razorpay_order_id').notNull().unique(),
    amountCents: integer('amount_cents').notNull(),
    currency: text('currency').notNull().default('INR'),
    paymentType: text('payment_type').notNull().default('subscription'),
    creditsGranted: integer('credits_granted').notNull().default(0),
    paymentStatus: text('payment_status').notNull().default('created'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('payments_user_idx').on(table.userId)],
);

export const paymentEvents = pgTable('payment_events', {
  id: serial('id').primaryKey(),
  providerEventId: text('provider_event_id').notNull().unique(),
  eventType: text('event_type').notNull(),
  processingStatus: text('processing_status').notNull().default('received'),
  receivedAt: timestamp('received_at').defaultNow().notNull(),
  processedAt: timestamp('processed_at'),
});

export const guestUsage = pgTable(
  'guest_usage',
  {
    id: serial('id').primaryKey(),
    guestKey: text('guest_key').notNull(),
    usageDate: text('usage_date').notNull(),
    count: integer('count').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('guest_usage_key_date_idx').on(table.guestKey, table.usageDate)],
);

export const contactSubmissions = pgTable('contact_submissions', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const profilesRelations = relations(profiles, ({ many }) => ({
  subscriptions: many(subscriptions),
  processingJobs: many(processingJobs),
  usageRecords: many(usageRecords),
  payments: many(payments),
}));

export const subscriptionsRelations = relations(subscriptions, ({ one }) => ({
  profile: one(profiles, { fields: [subscriptions.userId], references: [profiles.id] }),
  plan: one(plans, { fields: [subscriptions.planId], references: [plans.id] }),
}));

export const processingJobsRelations = relations(processingJobs, ({ one }) => ({
  profile: one(profiles, { fields: [processingJobs.userId], references: [profiles.id] }),
}));
