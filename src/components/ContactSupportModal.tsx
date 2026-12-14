import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Headset,
  Mail,
  MessageCircle,
  Phone,
  Send,
  X,
} from 'lucide-react';
import { useTailor } from '../context/TailorContext';
import {
  buildSupportMessageText,
  buildTelegramSupportUrl,
  buildWhatsAppSupportUrl,
  SUPPORT_CONTACTS,
  validateQuickSupportInput,
} from '../engines/supportUtils';
import { TRANSLATIONS } from '../lib/i18n';

interface ContactSupportModalProps {
  open: boolean;
  onClose: () => void;
}

export function ContactSupportModal({ open, onClose }: ContactSupportModalProps) {
  const { user, language } = useTailor();
  const t = TRANSLATIONS[language];

  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sentChannel, setSentChannel] = useState<'telegram' | 'whatsapp' | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setSentChannel(null);
    setName((prev) => prev || user?.displayName || '');
    setContact((prev) => prev || user?.email || '');
  }, [open, user?.displayName, user?.email]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const validation = validateQuickSupportInput({ name, contact, message, language });
  const formattedText = validation.valid
    ? buildSupportMessageText({ name, contact, message, language })
    : '';
  const telegramQuickUrl = validation.valid ? buildTelegramSupportUrl(formattedText) : '';
  const whatsappQuickUrl = validation.valid ? buildWhatsAppSupportUrl(formattedText) : '';

  const showValidationError = () => {
    setSentChannel(null);
    if (validation.errorKey === 'missing_name') {
      setErrorMsg(t.support.errorMissingName);
    } else if (validation.errorKey === 'missing_contact') {
      setErrorMsg(t.support.errorMissingContact);
    } else {
      setErrorMsg(t.support.errorMissingMessage);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="support-modal-title"
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-xl border border-slate-800 bg-[#0F1318] text-slate-100 shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-5 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#10B981]/15 border border-[#10B981]/35 flex items-center justify-center shrink-0">
              <Headset className="w-4 h-4 text-[#10B981]" />
            </div>
            <div className="min-w-0">
              <h2
                id="support-modal-title"
                className="text-base font-bold text-slate-100 tracking-tight"
              >
                {t.support.modalTitle}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                {t.support.modalSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.support.closeLabel}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Direct One-Click Channels */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-300">
              {t.support.directChannelsTitle}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={SUPPORT_CONTACTS.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-900/80 hover:border-[#10B981]/50 hover:bg-slate-900 px-3.5 py-2.5 transition-colors"
              >
                <div className="w-8 h-8 rounded-md bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
                  <Send className="w-4 h-4 text-sky-400" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100 truncate">
                    {t.support.telegramLabel}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 truncate">
                    {SUPPORT_CONTACTS.telegramHandle}
                  </div>
                </div>
              </a>

              <a
                href={SUPPORT_CONTACTS.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-900/80 hover:border-[#10B981]/50 hover:bg-slate-900 px-3.5 py-2.5 transition-colors"
              >
                <div className="w-8 h-8 rounded-md bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center shrink-0">
                  <MessageCircle className="w-4 h-4 text-[#10B981]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100 truncate">
                    {t.support.whatsappLabel}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400 truncate">
                    {SUPPORT_CONTACTS.whatsappDisplay}
                  </div>
                </div>
              </a>

              <a
                href={SUPPORT_CONTACTS.phoneHref}
                className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-900/80 hover:border-[#10B981]/50 hover:bg-slate-900 px-3.5 py-2.5 transition-colors"
              >
                <div className="w-8 h-8 rounded-md bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center shrink-0">
                  <Phone className="w-4 h-4 text-[#10B981]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100 truncate">
                    {t.support.callLabel}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400 truncate">
                    {SUPPORT_CONTACTS.phoneDisplay}
                  </div>
                </div>
              </a>

              <a
                href={SUPPORT_CONTACTS.emailHref}
                className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-900/80 hover:border-[#10B981]/50 hover:bg-slate-900 px-3.5 py-2.5 transition-colors"
              >
                <div className="w-8 h-8 rounded-md bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4 text-slate-200" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100 truncate">
                    {t.support.emailLabel}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 truncate">
                    {SUPPORT_CONTACTS.email}
                  </div>
                </div>
              </a>
            </div>
          </div>

          {/* Quick-Message Form */}
          <form
            onSubmit={(e) => e.preventDefault()}
            className="border-t border-slate-800 pt-4 space-y-3"
          >
            <h3 className="text-xs font-semibold text-slate-300">
              {t.support.quickFormTitle}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label htmlFor="support-form-name" className="block text-slate-400">
                  {t.support.nameLabel}
                </label>
                <input
                  id="support-form-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder={t.support.namePlaceholder}
                  className="w-full px-3 py-2 rounded-lg border border-slate-800 bg-slate-950 text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-[#10B981]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="support-form-contact" className="block text-slate-400">
                  {t.support.contactLabel}
                </label>
                <input
                  id="support-form-contact"
                  type="text"
                  value={contact}
                  onChange={(e) => {
                    setContact(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder={t.support.contactPlaceholder}
                  className="w-full px-3 py-2 rounded-lg border border-slate-800 bg-slate-950 text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-[#10B981]"
                />
              </div>
            </div>

            <div className="space-y-1 text-xs">
              <label htmlFor="support-form-message" className="block text-slate-400">
                {t.support.messageLabel}
              </label>
              <textarea
                id="support-form-message"
                rows={3}
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder={t.support.messagePlaceholder}
                className="w-full px-3 py-2 rounded-lg border border-slate-800 bg-slate-950 text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-[#10B981] resize-none"
              />
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            {sentChannel && (
              <div className="flex items-center gap-2 rounded-lg border border-[#10B981]/40 bg-[#10B981]/10 px-3 py-2 text-xs text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#10B981]" />
                <span>{t.support.readyHint}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {validation.valid ? (
                <a
                  href={telegramQuickUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    setErrorMsg(null);
                    setSentChannel('telegram');
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#10B981] text-slate-950 hover:bg-emerald-400 transition-colors whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.support.sendTelegram}</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={showValidationError}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#10B981] text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.support.sendTelegram}</span>
                </button>
              )}

              {validation.valid ? (
                <a
                  href={whatsappQuickUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    setErrorMsg(null);
                    setSentChannel('whatsapp');
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold border border-[#10B981]/45 bg-slate-900 text-[#10B981] hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.support.sendWhatsApp}</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={showValidationError}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold border border-[#10B981]/45 bg-slate-900 text-[#10B981] hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.support.sendWhatsApp}</span>
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
