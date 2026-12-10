export interface PlanDto {
  id: number;
  slug: string;
  name: string;
  tagline: string;
  monthlyPriceCents: number;
  annualPriceCents: number;
  currency: string;
  dailyLimit: number;
  monthlyLimit: number;
  features: string[];
  apiAccess: boolean;
  priorityProcessing: boolean;
  highResDownloads: boolean;
}

export interface CreditPackDto {
  id: string;
  name: string;
  credits: number;
  priceCents: number;
  currency: string;
  description: string;
}

export interface IntegrationStatusDto {
  aiProviderConfigured: boolean;
  aiProviderName: string;
  cloudinaryConfigured: boolean;
  n8nConfigured: boolean;
  razorpayConfigured: boolean;
  retentionMinutes: number;
  guestDailyLimit: number;
}

export interface JobStatusDto {
  jobUuid: string;
  originalFilename: string;
  originalFormat: string;
  originalSize: number;
  width: number | null;
  height: number | null;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'expired';
  provider: string;
  outputFormat: string;
  resultUrl: string | null;
  expiresAt: string;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface UsageDashboardDto {
  profile: {
    id: number;
    uid: string;
    fullName: string;
    email: string;
    avatarUrl: string;
    creditsBalance: number;
    createdAt: string;
  };
  plan: PlanDto;
  subscription: {
    id: number;
    status: string;
    billingCycle: string;
    currentPeriodStart: string;
    currentPeriodEnd: string;
  } | null;
  usage: {
    dailyUsed: number;
    dailyLimit: number;
    monthlyUsed: number;
    monthlyLimit: number;
    remainingCredits: number;
    totalCompleted: number;
  };
  recentJobs: JobStatusDto[];
}
