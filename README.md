# SnapCut AI

AI-powered image background removal SaaS platform built with React, TypeScript, Tailwind CSS, Express, Drizzle ORM, Cloud SQL (PostgreSQL), Firebase Authentication, Cloudinary, n8n, and Razorpay.

## Features

- **Core Background Removal Workflow (`/editor`)**: Drag-and-drop upload (`JPG`, `JPEG`, `PNG`, `WEBP`, up to `10 MB`), dimension & metadata inspection, asynchronous job processing with browser refresh recovery, neutral transparency checkerboard preview, interactive before/after comparison slider, and alpha-channel PNG download (`snapcut-ai-result.png`).
- **Modular AI Adapter (`src/services/ai-provider.ts`)**: Built around `BackgroundRemovalProvider` with `RemoveBgProvider` (`remove.bg` API) and strict PNG alpha-channel verification via `pngjs`.
- **PostgreSQL + Drizzle ORM (`src/db/`)**: Persistent tables for `profiles`, `plans`, `subscriptions`, `processing_jobs`, `usage_records`, `payments`, `payment_events`, `guest_usage`, and `contact_submissions` with atomic credit reservation and release on failure.
- **Temporary 30-Minute Storage (`src/services/cloudinary.ts`)**: Signed direct upload credentials, authenticated output storage, and scheduled cleanup for expired assets.
- **Payments & Subscriptions (`src/services/razorpay.ts`)**: Monthly/annual subscription plans and credit packs with server-side HMAC-SHA256 verification and idempotent webhook handling.
- **Automation Workflows (`/n8n/workflows/`)**: Exported JSON templates for async image processing, 30-minute asset expiration cleanup, and Razorpay payment webhooks.

## Environment Variables

Copy `.env.example` to `.env` and configure secrets:

- `APP_URL`: Public application URL for callbacks.
- `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`: Cloud SQL PostgreSQL connection parameters.
- `BACKGROUND_REMOVAL_API_KEY`, `BACKGROUND_REMOVAL_API_URL`: AI background removal API key (e.g., `remove.bg`).
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`: Cloudinary temporary storage credentials (`TEMP_RETENTION_MINUTES=30`).
- `N8N_WEBHOOK_URL`, `N8N_WEBHOOK_SECRET`: Authenticated n8n webhook URL and HMAC secret.
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`: Razorpay checkout and webhook secrets.
- `GUEST_DAILY_LIMIT`: Daily processing cap for unauthenticated guests (default `2`).

## Scripts

- `npm run dev` — Start Express + Vite dev server on port `3000`
- `npm run build` — Build production client bundle into `dist/`
- `npm run start` — Run production Express server
- `npm run lint` — TypeScript typecheck (`tsc --noEmit`)
- `npx --yes tsx --test src/utils/snapcut.test.ts` — Run backend/validation unit tests
