import type {
  AppCurrency,
  AppLanguage,
  MeasurementUnit,
  ThemeMode,
  UserRole,
} from '../types/tailor';

export interface SignupOnboardingInput {
  workshopName?: string;
  role?: UserRole;
  language?: AppLanguage;
  theme?: ThemeMode;
  unitPreference?: MeasurementUnit;
  currencyPreference?: AppCurrency;
}

export interface NormalizedOnboardingPrefs {
  workshopName: string;
  role: UserRole;
  language: AppLanguage;
  theme: ThemeMode;
  unitPreference: MeasurementUnit;
  currencyPreference: AppCurrency;
}

export const DEFAULT_WORKSHOP_NAME = 'Tailor Studio Pro Atelier';
export const APP_CURRENCIES: ReadonlyArray<{
  code: AppCurrency;
  label: string;
  amLabel: string;
  symbol: string;
}> = [
  { code: 'ETB', label: 'Ethiopian Birr (ETB)', amLabel: 'የኢትዮጵያ ብር (ETB)', symbol: 'ETB' },
  { code: 'USD', label: 'US Dollar (USD)', amLabel: 'የአሜሪካ ዶላር (USD)', symbol: '$' },
  { code: 'EUR', label: 'Euro (EUR)', amLabel: 'ዩሮ (EUR)', symbol: '€' },
  { code: 'GBP', label: 'British Pound (GBP)', amLabel: 'ፓውንድ (GBP)', symbol: '£' },
];

const ALLOWED_ROLES: ReadonlySet<UserRole> = new Set([
  'tailor',
  'designer',
  'workshop_owner',
  'factory',
  'admin',
]);

const ALLOWED_LANGUAGES: ReadonlySet<AppLanguage> = new Set([
  'en',
  'am',
  'om',
  'ar',
  'fr',
  'es',
  'zh',
]);

const ALLOWED_UNITS: ReadonlySet<MeasurementUnit> = new Set(['cm', 'mm', 'in']);
const ALLOWED_CURRENCIES: ReadonlySet<AppCurrency> = new Set(['ETB', 'USD', 'EUR', 'GBP']);

export function normalizeAppCurrency(
  candidate: unknown,
  fallback: AppCurrency = 'ETB'
): AppCurrency {
  if (typeof candidate === 'string' && ALLOWED_CURRENCIES.has(candidate as AppCurrency)) {
    return candidate as AppCurrency;
  }
  return ALLOWED_CURRENCIES.has(fallback) ? fallback : 'ETB';
}

export function normalizeOnboardingPrefs(
  input: SignupOnboardingInput | null | undefined,
  fallback?: Partial<NormalizedOnboardingPrefs>
): NormalizedOnboardingPrefs {
  const rawName = (input?.workshopName ?? fallback?.workshopName ?? '').trim().slice(0, 160);
  const candidateRole = input?.role ?? fallback?.role ?? 'designer';
  const role: UserRole = ALLOWED_ROLES.has(candidateRole) ? candidateRole : 'designer';
  const candidateLang = input?.language ?? fallback?.language ?? 'en';
  const language: AppLanguage = ALLOWED_LANGUAGES.has(candidateLang) ? candidateLang : 'en';
  const candidateTheme = input?.theme ?? fallback?.theme ?? 'dark';
  const theme: ThemeMode = candidateTheme === 'light' ? 'light' : 'dark';
  const candidateUnit = input?.unitPreference ?? fallback?.unitPreference ?? 'cm';
  const unitPreference: MeasurementUnit = ALLOWED_UNITS.has(candidateUnit) ? candidateUnit : 'cm';
  const currencyPreference = normalizeAppCurrency(
    input?.currencyPreference ?? fallback?.currencyPreference,
    'ETB'
  );

  return {
    workshopName: rawName.length >= 2 ? rawName : DEFAULT_WORKSHOP_NAME,
    role,
    language,
    theme,
    unitPreference,
    currencyPreference,
  };
}

export function formatAuthErrorMessage(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg = error instanceof Error ? error.message : String(error ?? '');

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Sign-in window was closed before finishing. Click Continue with Google to try again.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and retry.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while connecting to Google authentication. Check your internet connection and retry.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not yet authorized for Firebase Google sign-in.';
  }
  if (msg.trim()) {
    return msg;
  }
  return 'Could not complete authentication. Please try again.';
}
