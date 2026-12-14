import type {
  BillingCycle,
  BillingSettings,
  ModuleId,
  SubscriptionPlan,
  SubscriptionStatus,
  UserProfile,
} from '../types/tailor';

export const ADMIN_EMAIL = 'belayalemayehu68@gmail.com';
export const TRIAL_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
export const MONTHLY_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
export const YEARLY_DURATION_MS = 365 * 24 * 60 * 60 * 1000;
export const DEFAULT_TRIAL_AI_CREDITS = 10;

export const DEFAULT_BILLING_SETTINGS: BillingSettings = {
  telebirrNumber: '0989272770',
  cbeAccountNumber: '1000221370884',
  cbeAccountName: 'BELAYNEW ALEMAYEHU',
  intlContactEmail: 'belayalemayehu68@gmail.com',
  intlPaymentInstructions:
    'Send international Card / PayPal payment confirmation or invoice request to belayalemayehu68@gmail.com, then submit your reference ID below.',
  proMonthlyUsd: 15,
  proYearlyUsd: 144,
  proMonthlyEtb: 1500,
  proYearlyEtb: 14400,
};

export type GatedFeature =
  | 'ai_photo_pattern'
  | 'ai_design_assistant'
  | 'ai_sewing_guide'
  | 'ai_measurement_estimate'
  | 'export_3d'
  | 'export_grading';

export const GATED_PRO_FEATURES: ReadonlySet<GatedFeature> = new Set<GatedFeature>([
  'ai_photo_pattern',
  'ai_design_assistant',
  'ai_sewing_guide',
]);

export function getModuleFeatureGate(moduleId: ModuleId): GatedFeature | null {
  if (moduleId === 'photo-to-pattern') return 'ai_photo_pattern';
  if (moduleId === 'ai-guide') return 'ai_design_assistant';
  return null;
}

export interface EvaluatedSubscription {
  plan: SubscriptionPlan;
  billingCycle: BillingCycle | null;
  status: SubscriptionStatus;
  aiCredits: number;
  isAdmin: boolean;
  isUnlimitedAi: boolean;
  isTrialActive: boolean;
  isPaidActive: boolean;
  isExpired: boolean;
  trialDaysLeft: number;
  subscriptionDaysLeft: number;
  statusBadgeText: string;
  statusTone: 'teal' | 'emerald' | 'amber' | 'rose';
  needsExpirySync: boolean;
}

export function isAdminEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === ADMIN_EMAIL;
}

export function toMillis(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'object') {
    const obj = value as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
    if (typeof obj.toMillis === 'function') {
      try {
        return obj.toMillis();
      } catch {
        return null;
      }
    }
    if (typeof obj.seconds === 'number') {
      return obj.seconds * 1000 + Math.round((obj.nanoseconds || 0) / 1_000_000);
    }
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function evaluateSubscriptionState(
  profile: Partial<UserProfile> | null | undefined,
  email?: string | null,
  nowMs = Date.now()
): EvaluatedSubscription {
  const admin = isAdminEmail(email || profile?.email);

  if (admin) {
    return {
      plan: 'pro',
      billingCycle: 'yearly',
      status: 'active',
      aiCredits: 9999,
      isAdmin: true,
      isUnlimitedAi: true,
      isTrialActive: false,
      isPaidActive: true,
      isExpired: false,
      trialDaysLeft: 0,
      subscriptionDaysLeft: 365,
      statusBadgeText: 'Pro (Yearly) Active • Admin',
      statusTone: 'emerald',
      needsExpirySync: false,
    };
  }

  if (!profile) {
    return {
      plan: 'trial',
      billingCycle: null,
      status: 'trialing',
      aiCredits: DEFAULT_TRIAL_AI_CREDITS,
      isAdmin: admin,
      isUnlimitedAi: false,
      isTrialActive: false,
      isPaidActive: false,
      isExpired: false,
      trialDaysLeft: 7,
      subscriptionDaysLeft: 0,
      statusBadgeText: '7-Day Trial · Sign In',
      statusTone: 'teal',
      needsExpirySync: false,
    };
  }

  const rawPlan: SubscriptionPlan = profile.plan || 'trial';
  const billingCycle: BillingCycle | null = profile.billingCycle ?? null;
  const rawStatus: SubscriptionStatus = profile.subscriptionStatus || 'trialing';
  const aiCredits = Math.max(0, Math.round(profile.aiCredits ?? DEFAULT_TRIAL_AI_CREDITS));

  const trialEndMs = toMillis(profile.trialEndDate);
  const subEndMs = toMillis(profile.subscriptionEndDate);

  const isPaidPlan = rawPlan === 'pro';
  const trialExpired = rawPlan === 'trial' && trialEndMs !== null && trialEndMs <= nowMs;
  const paidExpired = isPaidPlan && subEndMs !== null && subEndMs <= nowMs;
  const explicitlyExpired = rawStatus === 'expired' || rawPlan === 'free';

  const isExpired = trialExpired || paidExpired || explicitlyExpired;
  const isPaidActive = isPaidPlan && !paidExpired && rawStatus === 'active';
  const isTrialActive =
    rawPlan === 'trial' &&
    !trialExpired &&
    (rawStatus === 'trialing' || rawStatus === 'pending');

  const needsExpirySync =
    (trialExpired || paidExpired) &&
    rawStatus !== 'expired';

  const trialDaysLeft =
    trialEndMs !== null && trialEndMs > nowMs
      ? Math.max(1, Math.ceil((trialEndMs - nowMs) / (24 * 60 * 60 * 1000)))
      : 0;

  const subscriptionDaysLeft =
    subEndMs !== null && subEndMs > nowMs
      ? Math.max(1, Math.ceil((subEndMs - nowMs) / (24 * 60 * 60 * 1000)))
      : 0;

  let status: SubscriptionStatus = rawStatus;
  if (trialExpired || paidExpired) {
    status = 'expired';
  }

  const cycleLabel = billingCycle === 'yearly' ? 'Yearly' : 'Monthly';

  let statusBadgeText = '';
  let statusTone: EvaluatedSubscription['statusTone'] = 'teal';

  if (isPaidActive) {
    statusBadgeText = `Pro (${cycleLabel}) Active`;
    statusTone = 'emerald';
  } else if (rawStatus === 'pending' && rawPlan !== 'trial') {
    statusBadgeText = 'Payment Pending Verification';
    statusTone = 'amber';
  } else if (isTrialActive) {
    statusBadgeText = `7-Day Trial (${trialDaysLeft} ${trialDaysLeft === 1 ? 'day' : 'days'} left) • ${aiCredits} AI Credits`;
    statusTone = aiCredits <= 2 ? 'amber' : 'teal';
  } else if (rawPlan === 'free') {
    statusBadgeText = 'Free Plan - Upgrade Pro AI';
    statusTone = 'rose';
  } else {
    statusBadgeText = 'Trial Ended - Upgrade Pro AI';
    statusTone = 'rose';
  }

  return {
    plan: rawPlan,
    billingCycle,
    status,
    aiCredits,
    isAdmin: admin,
    isUnlimitedAi: isPaidActive,
    isTrialActive,
    isPaidActive,
    isExpired,
    trialDaysLeft,
    subscriptionDaysLeft,
    statusBadgeText,
    statusTone,
    needsExpirySync,
  };
}

export function getPlanPrice(
  settings: BillingSettings,
  plan: 'pro',
  cycle: BillingCycle,
  currency: 'USD' | 'ETB'
): number {
  if (currency === 'USD') return cycle === 'yearly' ? settings.proYearlyUsd : settings.proMonthlyUsd;
  return cycle === 'yearly' ? settings.proYearlyEtb : settings.proMonthlyEtb;
}

export function canUseFeature(
  sub: EvaluatedSubscription,
  feature: GatedFeature,
  isSignedIn: boolean
): {
  allowed: boolean;
  reason?: 'sign_in' | 'expired' | 'no_credits' | 'plan_locked';
  title: string;
  message: string;
} {
  // AI Photo-to-Pattern and AI Design & Sewing Guide require Pro or active Trial AI credits. All other studio tools are free & unlocked.
  if (!GATED_PRO_FEATURES.has(feature)) {
    return { allowed: true, title: '', message: '' };
  }

  if (sub.isPaidActive) {
    return { allowed: true, title: '', message: '' };
  }

  if (!isSignedIn) {
    return {
      allowed: false,
      reason: 'sign_in',
      title: 'Sign in to Start Your 7-Day Free Trial',
      message:
        'Sign in with Google to receive a 7-Day Free Trial with 10 AI Credits for AI Photo-to-Pattern and AI Design & Sewing Guide.',
    };
  }

  if (sub.isExpired || sub.plan === 'free') {
    return {
      allowed: false,
      reason: sub.plan === 'free' ? 'plan_locked' : 'expired',
      title: 'Upgrade to Pro for AI Studio Tools',
      message:
        sub.plan === 'free'
          ? 'AI Photo-to-Pattern and AI Design & Sewing Guide require the Pro plan. Upgrade to Pro for unlimited AI access.'
          : 'Your 7-day free trial has ended. Upgrade to Pro to unlock unlimited AI Photo-to-Pattern and AI Design & Sewing Guide.',
    };
  }

  if (sub.isTrialActive) {
    if (sub.aiCredits <= 0) {
      return {
        allowed: false,
        reason: 'no_credits',
        title: 'Upgrade to Pro to Continue',
        message:
          'You have used all 10 AI Credits included in your 7-Day Free Trial. Upgrade to Pro for unlimited AI Photo-to-Pattern and AI Design & Sewing Guide.',
      };
    }
    return { allowed: true, title: '', message: '' };
  }

  return {
    allowed: false,
    reason: 'expired',
    title: 'Upgrade to Pro to Continue',
    message: 'Upgrade to Pro to continue using AI Photo-to-Pattern and AI Design & Sewing Guide.',
  };
}

export async function compressReceiptImage(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read receipt image'));
    reader.readAsDataURL(file);
  });

  if (typeof document === 'undefined') return dataUrl.slice(0, 400000);

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 960;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl.slice(0, 400000));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      let compressed = canvas.toDataURL('image/jpeg', 0.72);
      if (compressed.length > 480000) {
        compressed = canvas.toDataURL('image/jpeg', 0.5);
      }
      resolve(compressed);
    };
    img.onerror = () => resolve(dataUrl.slice(0, 400000));
    img.src = dataUrl;
  });
}
