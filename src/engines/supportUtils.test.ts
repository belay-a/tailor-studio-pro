import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSupportMessageText,
  buildTelegramSupportUrl,
  buildWhatsAppSupportUrl,
  SUPPORT_CONTACTS,
  validateQuickSupportInput,
} from './supportUtils';

describe('supportUtils', () => {
  it('exposes exact configured direct support contact targets', () => {
    assert.equal(SUPPORT_CONTACTS.telegramUrl, 'https://t.me/@Belay_Alem');
    assert.equal(SUPPORT_CONTACTS.whatsappUrl, 'https://wa.me/251963764514');
    assert.equal(SUPPORT_CONTACTS.phoneHref, 'tel:+251989272770');
    assert.equal(SUPPORT_CONTACTS.emailHref, 'mailto:belayalemayehu68@gmail.com');
  });

  it('validates quick-message form fields cleanly without bypassing empty fields', () => {
    assert.deepEqual(
      validateQuickSupportInput({ name: '  ', contact: '0911', message: 'Help' }),
      { valid: false, errorKey: 'missing_name' }
    );
    assert.deepEqual(
      validateQuickSupportInput({ name: 'Abebe', contact: '', message: 'Help' }),
      { valid: false, errorKey: 'missing_contact' }
    );
    assert.deepEqual(
      validateQuickSupportInput({ name: 'Abebe', contact: '0911', message: '   ' }),
      { valid: false, errorKey: 'missing_message' }
    );
    assert.deepEqual(
      validateQuickSupportInput({ name: 'Abebe', contact: '0911', message: 'Need pattern help' }),
      { valid: true }
    );
  });

  it('builds formatted bilingual support messages and encoded Telegram/WhatsApp URLs', () => {
    const enMsg = buildSupportMessageText({
      name: 'Selam',
      contact: '+251911000000',
      message: 'Question about 2D grading',
      language: 'en',
    });
    assert.match(enMsg, /Tailor Studio Pro Support Request/);
    assert.match(enMsg, /Name: Selam/);

    const amMsg = buildSupportMessageText({
      name: 'ሰላም',
      contact: 'selam@example.com',
      message: 'ስለ ፓተርን እገዛ እፈልጋለሁ',
      language: 'am',
    });
    assert.match(amMsg, /Tailor Studio Pro የድጋፍ መልዕክት/);
    assert.match(amMsg, /ስም: ሰላም/);

    const waUrl = buildWhatsAppSupportUrl(amMsg);
    assert.ok(waUrl.startsWith('https://wa.me/251963764514?text='));
    assert.ok(waUrl.includes(encodeURIComponent('ሰላም')));

    const tgUrl = buildTelegramSupportUrl(enMsg);
    assert.ok(tgUrl.startsWith('https://t.me/@Belay_Alem?text='));
    assert.ok(tgUrl.includes(encodeURIComponent('Question about 2D grading')));
  });
});
