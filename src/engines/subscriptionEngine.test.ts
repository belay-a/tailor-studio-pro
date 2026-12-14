import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_EMAIL,
  canUseFeature,
  DEFAULT_BILLING_SETTINGS,
  evaluateSubscriptionState,
  getModuleFeatureGate,
  getPlanPrice,
  isAdminEmail,
  TRIAL_DURATION_MS,
} from './subscriptionEngine';
import type { UserProfile } from '../types/tailor';

function makeBaseProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  const now = 1_700_000_000_000;
  return {
    uid: 'user_123',
    email: 'tailor@example.com',
    displayName: 'Test Tailor',
    role: 'designer',
    language: 'en',
    theme: 'dark',
    unitPreference: 'cm',
    plan: 'trial',
    billingCycle: null,
    trialStartDate: now,
    trialEndDate: now + TRIAL_DURATION_MS,
    aiCredits: 10,
    subscriptionStatus: 'trialing',
    subscriptionEndDate: null,
    ...overrides,
  };
}

describe('subscriptionEngine Pro-only model', () => {
  it('detects admin email case-insensitively', () => {
    assert.equal(isAdminEmail(ADMIN_EMAIL), true);
    assert.equal(isAdminEmail('other@example.com'), false);
  });

  it('evaluates active 7-day trial with credits badge', () => {
    const now = 1_700_000_000_000;
    const profile = makeBaseProfile({
      trialStartDate: now,
      trialEndDate: now + 5 * 24 * 60 * 60 * 1000,
      aiCredits: 7,
    });
    const res = evaluateSubscriptionState(profile, 'tailor@example.com', now);
    assert.equal(res.isTrialActive, true);
    assert.equal(res.aiCredits, 7);
    assert.equal(res.statusBadgeText, '7-Day Trial (5 days left) • 7 AI Credits');
  });

  it('maps gated modules cleanly to Pro features', () => {
    assert.equal(getModuleFeatureGate('photo-to-pattern'), 'ai_photo_pattern');
    assert.equal(getModuleFeatureGate('ai-guide'), 'ai_design_assistant');
    assert.equal(getModuleFeatureGate('pattern-2d'), null);
    assert.equal(getModuleFeatureGate('studio-3d'), null);
  });

  it('gates ai_photo_pattern, ai_design_assistant, and ai_sewing_guide when credits hit 0 or trial expires, keeping other tools unlocked', () => {
    const now = 1_700_000_000_000;
    const zeroCreditTrial = evaluateSubscriptionState(
      makeBaseProfile({ aiCredits: 0, trialEndDate: now + 3 * 86400000 }),
      'tailor@example.com',
      now
    );

    // AI Photo-to-Pattern and AI Design & Sewing Guide are blocked without credits
    const photoGate = canUseFeature(zeroCreditTrial, 'ai_photo_pattern', true);
    assert.equal(photoGate.allowed, false);
    assert.equal(photoGate.reason, 'no_credits');

    const designGate = canUseFeature(zeroCreditTrial, 'ai_design_assistant', true);
    assert.equal(designGate.allowed, false);
    assert.equal(designGate.reason, 'no_credits');

    const sewingGate = canUseFeature(zeroCreditTrial, 'ai_sewing_guide', true);
    assert.equal(sewingGate.allowed, false);
    assert.equal(sewingGate.reason, 'no_credits');

    // Expired trial also blocks both AI Photo-to-Pattern and AI Design & Sewing Guide
    const expiredTrial = evaluateSubscriptionState(
      makeBaseProfile({ aiCredits: 5, trialEndDate: now - 1000 }),
      'tailor@example.com',
      now
    );
    assert.equal(expiredTrial.isExpired, true);
    assert.equal(canUseFeature(expiredTrial, 'ai_photo_pattern', true).allowed, false);
    assert.equal(canUseFeature(expiredTrial, 'ai_design_assistant', true).allowed, false);
    assert.equal(canUseFeature(expiredTrial, 'ai_sewing_guide', true).allowed, false);

    // Other features like 3D export, size grading export, and AI measurement estimate remain unlocked
    assert.equal(canUseFeature(zeroCreditTrial, 'export_3d', true).allowed, true);
    assert.equal(canUseFeature(zeroCreditTrial, 'export_grading', true).allowed, true);
    assert.equal(canUseFeature(zeroCreditTrial, 'ai_measurement_estimate', true).allowed, true);
    assert.equal(canUseFeature(expiredTrial, 'export_3d', true).allowed, true);

    // Pro active grants unlimited access to Photo-to-Pattern and AI Design & Sewing Guide
    const proSub = evaluateSubscriptionState(
      makeBaseProfile({
        plan: 'pro',
        billingCycle: 'monthly',
        subscriptionStatus: 'active',
        subscriptionEndDate: now + 20 * 86400000,
        aiCredits: 0,
      }),
      'tailor@example.com',
      now
    );
    assert.equal(proSub.isPaidActive, true);
    assert.equal(canUseFeature(proSub, 'ai_photo_pattern', true).allowed, true);
    assert.equal(canUseFeature(proSub, 'ai_design_assistant', true).allowed, true);
    assert.equal(canUseFeature(proSub, 'ai_sewing_guide', true).allowed, true);
  });

  it('computes Pro pricing correctly in USD and ETB', () => {
    assert.equal(getPlanPrice(DEFAULT_BILLING_SETTINGS, 'pro', 'monthly', 'USD'), 15);
    assert.equal(getPlanPrice(DEFAULT_BILLING_SETTINGS, 'pro', 'yearly', 'USD'), 144);
    assert.equal(getPlanPrice(DEFAULT_BILLING_SETTINGS, 'pro', 'monthly', 'ETB'), 1500);
    assert.equal(getPlanPrice(DEFAULT_BILLING_SETTINGS, 'pro', 'yearly', 'ETB'), 14400);
  });
});
