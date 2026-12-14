import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Crown,
  Globe,
  ImagePlus,
  Lock,
  Smartphone,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useTailor } from '../context/TailorContext';
import { compressReceiptImage, getPlanPrice } from '../engines/subscriptionEngine';
import type { BillingCycle } from '../types/tailor';

export function UpgradePlanModal() {
  const {
    user,
    signInGoogle,
    subscription,
    billingSettings,
    myPaymentRequests,
    upgradeModalOpen,
    upgradeReason,
    closeUpgradeModal,
    submitPaymentRequest,
  } = useTailor();

  const [billingCycle, setBillingCycle] = useState<BillingCycle>('yearly');
  const [paymentTab, setPaymentTab] = useState<'ethiopia' | 'international'>('ethiopia');
  const [ethiopiaMethod, setEthiopiaMethod] = useState<'Telebirr' | 'CBE'>('Telebirr');
  const [transactionId, setTransactionId] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptImage, setReceiptImage] = useState<string | undefined>(undefined);
  const [receiptName, setReceiptName] = useState<string>('');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const proUsd = getPlanPrice(billingSettings, 'pro', billingCycle, 'USD');
  const proEtb = getPlanPrice(billingSettings, 'pro', billingCycle, 'ETB');

  const activeCurrency: 'ETB' | 'USD' = paymentTab === 'ethiopia' ? 'ETB' : 'USD';
  const activeAmount = getPlanPrice(billingSettings, 'pro', billingCycle, activeCurrency);

  const sortedRequests = useMemo(
    () =>
      [...myPaymentRequests].sort((a, b) => {
        const ta = typeof a.createdAt === 'object' && a.createdAt && 'seconds' in a.createdAt ? Number((a.createdAt as { seconds: number }).seconds) : 0;
        const tb = typeof b.createdAt === 'object' && b.createdAt && 'seconds' in b.createdAt ? Number((b.createdAt as { seconds: number }).seconds) : 0;
        return tb - ta;
      }),
    [myPaymentRequests]
  );

  if (!upgradeModalOpen) return null;

  const handleCopy = (label: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const handleReceiptChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressReceiptImage(file);
      setReceiptImage(compressed);
      setReceiptName(file.name);
      setErrorMsg(null);
    } catch {
      setErrorMsg('Could not process receipt image. Please try a JPG or PNG screenshot.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitSuccess(false);

    if (!user) {
      setErrorMsg('Please sign in with Google first so we can link the upgrade to your account.');
      return;
    }
    if (transactionId.trim().length < 2) {
      setErrorMsg('Please enter your payment transaction or reference ID.');
      return;
    }

    setSubmitting(true);
    try {
      await submitPaymentRequest({
        plan: 'pro',
        billingCycle,
        amount: activeAmount,
        currency: activeCurrency,
        paymentMethod: paymentTab === 'ethiopia' ? ethiopiaMethod : 'International',
        transactionId: transactionId.trim(),
        receiptImage,
        notes: notes.trim() || undefined,
      });
      setSubmitSuccess(true);
      setTransactionId('');
      setNotes('');
      setReceiptImage(undefined);
      setReceiptName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit payment request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-modal-title"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-white/10 dark:bg-[#0F1216] dark:text-slate-100">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-white/10">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-teal-500/15 text-teal-600 dark:text-teal-400">
                <Crown className="h-4 w-4" />
              </span>
              <h2 id="upgrade-modal-title" className="text-lg font-bold tracking-tight">
                {upgradeReason ? 'Upgrade to Pro AI Suite' : 'Upgrade to Pro Plan'}
              </h2>
              <span className="rounded-md border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                {subscription.statusBadgeText}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {upgradeReason ||
                'All 2D CAD, 3D Garment Studio, Measurement Studio, and Cost Estimator tools are 100% free & unlocked. Upgrade to Pro for unlimited AI Photo-to-Pattern and AI Design & Sewing Guide.'}
            </p>
          </div>
          <button
            type="button"
            onClick={closeUpgradeModal}
            aria-label="Close upgrade modal"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {!user && (
            <div className="flex flex-col gap-3 rounded-xl border border-teal-500/30 bg-teal-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-teal-900 dark:text-teal-200">
                  Start your 7-Day Free Trial with 10 AI Credits
                </p>
                <p className="text-xs text-teal-800/80 dark:text-teal-300/80">
                  Sign in with Google to receive your trial credits instantly. All standard studio tools are completely free.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void signInGoogle()}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-500"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Sign in with Google
              </button>
            </div>
          )}

          {/* Billing Cycle Toggle */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/10 dark:bg-[#0B0D0F]">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                  billingCycle === 'monthly'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-teal-600 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('yearly')}
                className={`flex items-center gap-2 rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                  billingCycle === 'yearly'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-teal-600 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <span>Yearly</span>
              </button>
            </div>
            <span className="rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              Save 20% with Yearly
            </span>
          </div>

          {/* 2 Tiers Grid */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Free / All Studio Tools Unlocked */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-5 dark:border-white/10 dark:bg-[#101317]">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold">Standard Atelier (Free)</h3>
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                    Always Free
                  </span>
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold">$0</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">(0 ETB)</span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  All foundational pattern and 3D design tools are free and unlocked.
                </p>
                <ul className="mt-4 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    <span>7-Day Trial includes 10 AI Credits (Photo AI &amp; Sewing Guide)</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    <span>Full 2D CAD Pattern Studio &amp; Custom Drafting</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    <span>3D Draping Studio, OBJ/GLB Export &amp; Size Grading</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    <span>Customers, Fabric Inventory, Cost Estimator &amp; Orders</span>
                  </li>
                </ul>
              </div>
              <div className="mt-5 border-t border-slate-200 pt-3 text-center text-xs font-medium text-slate-500 dark:border-white/10 dark:text-slate-400">
                {subscription.plan === 'trial'
                  ? `Active Trial (${subscription.aiCredits} AI credits remaining)`
                  : 'All core features unlocked'}
              </div>
            </div>

            {/* Pro Plan for AI Photo-to-Pattern */}
            <div className="flex flex-col justify-between rounded-xl border border-teal-500 bg-teal-50/70 p-5 ring-2 ring-teal-500/30 dark:border-teal-500 dark:bg-teal-950/25">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold">Pro AI Studio Suite</h3>
                  <span className="rounded bg-teal-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    AI Unlimited
                  </span>
                </div>
                <div className="mt-3">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-extrabold">${proUsd}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      /{billingCycle === 'yearly' ? 'year' : 'month'}
                    </span>
                    {billingCycle === 'yearly' && (
                      <span className="ml-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        (${Math.round(proUsd / 12)}/mo)
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs font-semibold text-teal-700 dark:text-teal-300">
                    {proEtb.toLocaleString()} ETB/{billingCycle === 'yearly' ? 'year' : 'month'}
                  </p>
                </div>
                <ul className="mt-4 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-500" />
                    <span className="font-semibold">Unlimited AI Photo-to-Pattern generations</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-500" />
                    <span className="font-semibold">Unlimited AI Design &amp; Sewing Guide</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-500" />
                    <span>Gemini multimodal garment analysis &amp; tailored sewing steps</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-500" />
                    <span>Priority AI response time &amp; high-res pattern routing</span>
                  </li>
                </ul>
              </div>
              <div className="mt-5">
                <div className="w-full rounded-lg bg-teal-600 py-2.5 text-center text-xs font-bold text-white shadow-sm">
                  Pro Plan Selected for Checkout
                </div>
              </div>
            </div>
          </div>

          {/* Checkout Section */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 dark:border-white/10 dark:bg-[#0B0D0F]">
            <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
              <div>
                <h3 className="text-sm font-bold">
                  Checkout — Pro AI Plan ({billingCycle === 'yearly' ? 'Yearly' : 'Monthly'})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Total due:{' '}
                  <span className="font-bold text-slate-900 dark:text-white">
                    {activeCurrency === 'ETB'
                      ? `${activeAmount.toLocaleString()} ETB`
                      : `$${activeAmount} USD`}
                  </span>
                </p>
              </div>

              {/* Payment Tabs */}
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-[#101317]">
                <button
                  type="button"
                  onClick={() => setPaymentTab('ethiopia')}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    paymentTab === 'ethiopia'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  Ethiopian Local Payment
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentTab('international')}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    paymentTab === 'international'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  International Payment
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {paymentTab === 'ethiopia' ? (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {/* Ethiopian Transfer Accounts */}
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#101317]">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                        Transfer Details (ETB)
                      </span>
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {activeAmount.toLocaleString()} ETB
                      </span>
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-[#0B0D0F]">
                        <div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">Telebirr</div>
                          <div className="font-mono font-bold text-slate-900 dark:text-white">
                            {billingSettings.telebirrNumber}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy('telebirr', billingSettings.telebirrNumber)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] font-medium hover:bg-slate-200 dark:border-white/15 dark:hover:bg-white/10"
                        >
                          {copiedField === 'telebirr' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                          {copiedField === 'telebirr' ? 'Copied' : 'Copy'}
                        </button>
                      </div>

                      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-[#0B0D0F]">
                        <div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            CBE (Commercial Bank of Ethiopia)
                          </div>
                          <div className="font-mono font-bold text-slate-900 dark:text-white">
                            {billingSettings.cbeAccountNumber}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                            Account Name: <span className="font-semibold">{billingSettings.cbeAccountName}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy('cbe', billingSettings.cbeAccountNumber)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] font-medium hover:bg-slate-200 dark:border-white/15 dark:hover:bg-white/10"
                        >
                          {copiedField === 'cbe' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                          {copiedField === 'cbe' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold">Select Payment Method</label>
                      <div className="grid grid-cols-2 gap-2">
                        {(['Telebirr', 'CBE'] as const).map((method) => (
                          <button
                            key={method}
                            type="button"
                            onClick={() => setEthiopiaMethod(method)}
                            className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                              ethiopiaMethod === method
                                ? 'border-teal-500 bg-teal-500/15 text-teal-700 dark:text-teal-300'
                                : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-white/10 dark:text-slate-400'
                            }`}
                          >
                            {method}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Verification Form */}
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#101317]">
                    <div>
                      <label htmlFor="tx-id-input" className="mb-1 block text-xs font-semibold">
                        Transaction / Reference ID <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="tx-id-input"
                        type="text"
                        required
                        value={transactionId}
                        onChange={(e) => setTransactionId(e.target.value)}
                        placeholder={ethiopiaMethod === 'Telebirr' ? 'e.g. BL94X72K1P' : 'e.g. FT25114XYZ99'}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-teal-500 focus:outline-none dark:border-white/15 dark:bg-[#0B0D0F] dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        Receipt Screenshot (Optional)
                      </label>
                      <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-600 hover:border-teal-500 dark:border-white/20 dark:text-slate-300">
                        <span className="flex items-center gap-2 truncate">
                          <ImagePlus className="h-4 w-4 shrink-0 text-teal-500" />
                          <span className="truncate">{receiptName || 'Upload transfer screenshot (JPG/PNG)'}</span>
                        </span>
                        <Upload className="h-3.5 w-3.5 shrink-0" />
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleReceiptChange}
                          className="hidden"
                        />
                      </label>
                      {receiptImage && (
                        <div className="mt-2 flex items-center gap-2">
                          <img
                            src={receiptImage}
                            alt="Receipt preview"
                            className="h-12 w-12 rounded border border-slate-200 object-cover dark:border-white/10"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setReceiptImage(undefined);
                              setReceiptName('');
                            }}
                            className="text-[11px] font-medium text-rose-500 hover:underline"
                          >
                            Remove image
                          </button>
                        </div>
                      )}
                    </div>

                    <div>
                      <label htmlFor="payment-notes-input" className="mb-1 block text-xs font-semibold">
                        Notes (Optional)
                      </label>
                      <input
                        id="payment-notes-input"
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Sender name or phone number"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-teal-500 focus:outline-none dark:border-white/15 dark:bg-[#0B0D0F] dark:text-white"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#101317]">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                        <CreditCard className="h-3.5 w-3.5" />
                        International Billing (USD)
                      </span>
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        ${activeAmount} USD
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {billingSettings.intlPaymentInstructions}
                    </p>
                    <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-[#0B0D0F]">
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Billing Contact</div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {billingSettings.intlContactEmail}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy('intlEmail', billingSettings.intlContactEmail)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] font-medium hover:bg-slate-200 dark:border-white/15 dark:hover:bg-white/10"
                      >
                        {copiedField === 'intlEmail' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                        {copiedField === 'intlEmail' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#101317]">
                    <div>
                      <label htmlFor="intl-tx-id" className="mb-1 block text-xs font-semibold">
                        Payment / Card / PayPal Reference ID <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="intl-tx-id"
                        type="text"
                        required
                        value={transactionId}
                        onChange={(e) => setTransactionId(e.target.value)}
                        placeholder="e.g. PAYID-99281 or Invoice Ref"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-teal-500 focus:outline-none dark:border-white/15 dark:bg-[#0B0D0F] dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        Confirmation Screenshot (Optional)
                      </label>
                      <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-600 hover:border-teal-500 dark:border-white/20 dark:text-slate-300">
                        <span className="flex items-center gap-2 truncate">
                          <ImagePlus className="h-4 w-4 shrink-0 text-teal-500" />
                          <span className="truncate">{receiptName || 'Upload receipt image (JPG/PNG)'}</span>
                        </span>
                        <Upload className="h-3.5 w-3.5 shrink-0" />
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleReceiptChange}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {submitSuccess && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Payment submitted! Your account will be upgraded to Pro once verified.</span>
                </div>
              )}

              <div className="flex flex-col-reverse items-center justify-between gap-3 pt-1 sm:flex-row">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Admin verification activates your Pro ({billingCycle}) plan for unlimited AI Photo-to-Pattern and AI Design &amp; Sewing Guide immediately upon review.
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-600 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-teal-500 disabled:opacity-50 sm:w-auto"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {submitting
                    ? 'Submitting Payment...'
                    : `Submit ${activeCurrency === 'ETB' ? `${activeAmount.toLocaleString()} ETB` : `$${activeAmount}`} Payment`}
                </button>
              </div>
            </form>
          </div>

          {/* User's Recent Payment Submissions */}
          {sortedRequests.length > 0 && (
            <div className="rounded-xl border border-slate-200 p-4 dark:border-white/10">
              <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Your Payment Requests
              </h4>
              <div className="space-y-2">
                {sortedRequests.slice(0, 4).map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-[#101317]"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-semibold capitalize">
                        Pro ({req.billingCycle})
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">•</span>
                      <span>
                        {req.currency === 'ETB' ? `${req.amount.toLocaleString()} ETB` : `$${req.amount}`} via {req.paymentMethod}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        #{req.transactionId}
                      </span>
                    </div>
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold capitalize ${
                        req.status === 'approved'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : req.status === 'rejected'
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
