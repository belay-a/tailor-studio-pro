import type { AppLanguage } from '../types/tailor';

export const SUPPORT_CONTACTS = {
  telegramHandle: '@Belay_Alem',
  telegramUrl: 'https://t.me/@Belay_Alem',
  whatsappNumber: '251963764514',
  whatsappDisplay: '+251 963764514',
  whatsappUrl: 'https://wa.me/251963764514',
  phoneDisplay: '+251 989272770',
  phoneHref: 'tel:+251989272770',
  email: 'belayalemayehu68@gmail.com',
  emailHref: 'mailto:belayalemayehu68@gmail.com',
} as const;

export interface QuickSupportInput {
  name: string;
  contact: string;
  message: string;
  language?: AppLanguage;
}

export type QuickSupportErrorKey = 'missing_name' | 'missing_contact' | 'missing_message';

export function validateQuickSupportInput(input: QuickSupportInput): {
  valid: boolean;
  errorKey?: QuickSupportErrorKey;
} {
  if (!input.name.trim()) {
    return { valid: false, errorKey: 'missing_name' };
  }
  if (!input.contact.trim()) {
    return { valid: false, errorKey: 'missing_contact' };
  }
  if (!input.message.trim()) {
    return { valid: false, errorKey: 'missing_message' };
  }
  return { valid: true };
}

export function buildSupportMessageText(input: QuickSupportInput): string {
  const cleanName = input.name.trim().slice(0, 120);
  const cleanContact = input.contact.trim().slice(0, 160);
  const cleanMessage = input.message.trim().slice(0, 1000);

  if (input.language === 'am') {
    return [
      'Tailor Studio Pro የድጋፍ መልዕክት',
      `ስም: ${cleanName}`,
      `ስልክ / ኢሜይል: ${cleanContact}`,
      `መልዕክት: ${cleanMessage}`,
    ].join('\n');
  }

  return [
    'Tailor Studio Pro Support Request',
    `Name: ${cleanName}`,
    `Phone / Email: ${cleanContact}`,
    `Message: ${cleanMessage}`,
  ].join('\n');
}

export function buildWhatsAppSupportUrl(messageText?: string): string {
  const trimmed = (messageText || '').trim();
  if (!trimmed) return SUPPORT_CONTACTS.whatsappUrl;
  return `${SUPPORT_CONTACTS.whatsappUrl}?text=${encodeURIComponent(trimmed)}`;
}

export function buildTelegramSupportUrl(messageText?: string): string {
  const trimmed = (messageText || '').trim();
  if (!trimmed) return SUPPORT_CONTACTS.telegramUrl;
  return `${SUPPORT_CONTACTS.telegramUrl}?text=${encodeURIComponent(trimmed)}`;
}
