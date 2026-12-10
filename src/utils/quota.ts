export interface QuotaCheckInput {
  isGuest: boolean;
  dailyUsed: number;
  monthlyUsed: number;
  creditsBalance: number;
  dailyLimit: number;
  monthlyLimit: number;
  guestDailyLimit: number;
}

export type QuotaCheckResult =
  | { allowed: true; remainingToday: number; remainingMonth: number }
  | {
      allowed: false;
      code:
        | 'GUEST_LIMIT_REACHED'
        | 'DAILY_LIMIT_REACHED'
        | 'MONTHLY_LIMIT_REACHED'
        | 'INSUFFICIENT_CREDITS';
      message: string;
    };

export function evaluateQuotaEligibility(input: QuotaCheckInput): QuotaCheckResult {
  if (input.isGuest) {
    if (input.dailyUsed >= input.guestDailyLimit) {
      return {
        allowed: false,
        code: 'GUEST_LIMIT_REACHED',
        message: `Guest limit of ${input.guestDailyLimit} images per day reached. Sign in to continue processing.`,
      };
    }
    return {
      allowed: true,
      remainingToday: Math.max(0, input.guestDailyLimit - input.dailyUsed),
      remainingMonth: Math.max(0, input.guestDailyLimit - input.dailyUsed),
    };
  }

  if (input.creditsBalance < 1) {
    return {
      allowed: false,
      code: 'INSUFFICIENT_CREDITS',
      message: 'You have 0 credits remaining. Upgrade your plan or purchase a credit pack to continue.',
    };
  }

  if (input.dailyUsed >= input.dailyLimit) {
    return {
      allowed: false,
      code: 'DAILY_LIMIT_REACHED',
      message: `Your daily plan limit of ${input.dailyLimit} images has been reached. Upgrade your plan for higher daily capacity.`,
    };
  }

  if (input.monthlyUsed >= input.monthlyLimit) {
    return {
      allowed: false,
      code: 'MONTHLY_LIMIT_REACHED',
      message: `Your monthly plan limit of ${input.monthlyLimit} images has been reached. Upgrade your plan or wait for the next billing cycle.`,
    };
  }

  return {
    allowed: true,
    remainingToday: Math.max(0, input.dailyLimit - input.dailyUsed),
    remainingMonth: Math.max(0, input.monthlyLimit - input.monthlyUsed),
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, i);
  return `${value >= 10 || i === 0 ? value.toFixed(0) : value.toFixed(2)} ${units[i]}`;
}

export function getTodayUtcDateString(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function getMonthPrefixUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 7);
}
