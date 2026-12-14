import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WORKSHOP_NAME,
  formatAuthErrorMessage,
  normalizeAppCurrency,
  normalizeOnboardingPrefs,
} from './authOnboarding.ts';

describe('authOnboarding helpers', () => {
  it('uses Tailor Studio Pro Atelier default when workshopName is empty or too short', () => {
    const res = normalizeOnboardingPrefs({ workshopName: '   ', role: 'tailor', unitPreference: 'in' });
    assert.equal(res.workshopName, DEFAULT_WORKSHOP_NAME);
    assert.equal(res.role, 'tailor');
    assert.equal(res.unitPreference, 'in');
    assert.equal(res.currencyPreference, 'ETB');
  });

  it('trims and preserves custom workshop name and currency preference', () => {
    const longName = `  Addis Bespoke Atelier ${'x'.repeat(200)}`;
    const res = normalizeOnboardingPrefs({
      workshopName: longName,
      role: 'workshop_owner',
      language: 'am',
      theme: 'light',
      unitPreference: 'mm',
      currencyPreference: 'USD',
    });
    assert.equal(res.workshopName.length, 160);
    assert.ok(res.workshopName.startsWith('Addis Bespoke Atelier'));
    assert.equal(res.role, 'workshop_owner');
    assert.equal(res.language, 'am');
    assert.equal(res.theme, 'light');
    assert.equal(res.unitPreference, 'mm');
    assert.equal(res.currencyPreference, 'USD');
  });

  it('normalizes currencyPreference values and falls back safely', () => {
    assert.equal(normalizeAppCurrency('ETB'), 'ETB');
    assert.equal(normalizeAppCurrency('EUR'), 'EUR');
    assert.equal(normalizeAppCurrency('GBP'), 'GBP');
    assert.equal(normalizeAppCurrency('INVALID', 'USD'), 'USD');
    assert.equal(normalizeAppCurrency(undefined), 'ETB');
  });

  it('maps Firebase auth popup and network error codes cleanly', () => {
    assert.match(
      formatAuthErrorMessage({ code: 'auth/popup-closed-by-user' }),
      /closed before finishing/i
    );
    assert.match(
      formatAuthErrorMessage({ code: 'auth/popup-blocked' }),
      /allow popups/i
    );
    assert.match(
      formatAuthErrorMessage({ code: 'auth/network-request-failed' }),
      /internet connection/i
    );
  });
});
