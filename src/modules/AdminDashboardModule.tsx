import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  Lock,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useTailor } from '../context/TailorContext';
import {
  evaluateSubscriptionState,
  MONTHLY_DURATION_MS,
  toMillis,
  TRIAL_DURATION_MS,
  YEARLY_DURATION_MS,
} from '../engines/subscriptionEngine';
import { db, handleFirestoreError, isOfflineFirestoreError, OperationType } from '../lib/firebase';
import type {
  BillingCycle,
  BillingSettings,
  PaymentRequestRecord,
  SubscriptionPlan,
  SubscriptionStatus,
  UserProfile,
} from '../types/tailor';

type AdminTab = 'payments' | 'users' | 'settings';

export function AdminDashboardModule() {
  const { user, isAdmin, billingSettings, refreshUserProfile } = useTailor();
  const [activeTab, setActiveTab] = useState<AdminTab>('payments');

  const [requests, setRequests] = useState<PaymentRequestRecord[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [userSearch, setUserSearch] = useState('');
  const [previewReceipt, setPreviewReceipt] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Editable per-user drafts
  const [userDrafts, setUserDrafts] = useState<
    Record<
      string,
      {
        plan: SubscriptionPlan;
        billingCycle: BillingCycle | null;
        subscriptionStatus: SubscriptionStatus;
        aiCredits: number;
      }
    >
  >({});

  // Editable payment & pricing settings form
  const [settingsForm, setSettingsForm] = useState<BillingSettings>(billingSettings);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setSettingsForm(billingSettings);
  }, [billingSettings]);

  useEffect(() => {
    if (!isAdmin || !user) return;

    const unsubPayments = onSnapshot(
      query(collection(db, 'payment_requests'), limit(100)),
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PaymentRequestRecord, 'id'>),
        }));
        items.sort((a, b) => (toMillis(b.createdAt) ?? 0) - (toMillis(a.createdAt) ?? 0));
        setRequests(items);
      },
      (err) => {
        if (!isOfflineFirestoreError(err)) {
          handleFirestoreError(err, OperationType.LIST, 'payment_requests');
        }
      }
    );

    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), limit(100)),
      (snap) => {
        const items = snap.docs.map((d) => d.data() as UserProfile);
        items.sort((a, b) => (toMillis(b.createdAt) ?? 0) - (toMillis(a.createdAt) ?? 0));
        setUsersList(items);
      },
      (err) => {
        if (!isOfflineFirestoreError(err)) {
          handleFirestoreError(err, OperationType.LIST, 'users');
        }
      }
    );

    return () => {
      unsubPayments();
      unsubUsers();
    };
  }, [isAdmin, user]);

  const filteredRequests = useMemo(() => {
    if (statusFilter === 'all') return requests;
    return requests.filter((r) => r.status === statusFilter);
  }, [requests, statusFilter]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return usersList;
    return usersList.filter(
      (u) =>
        (u.email || '').toLowerCase().includes(q) ||
        (u.displayName || '').toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
    );
  }, [usersList, userSearch]);

  const pendingCount = useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests]
  );

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-500/30 bg-white p-8 text-center shadow-sm dark:bg-[#0F1216]">
        <Lock className="mx-auto h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-lg font-bold">Access Restricted</h2>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          The Admin Panel is restricted to authorized administrators only.
        </p>
      </div>
    );
  }

  const handleApproveRequest = async (req: PaymentRequestRecord) => {
    if (!user) return;
    setActionBusyId(req.id);
    setBannerMsg(null);
    try {
      const durationMs = req.billingCycle === 'yearly' ? YEARLY_DURATION_MS : MONTHLY_DURATION_MS;
      const subEndDate = Timestamp.fromMillis(Date.now() + durationMs);

      await updateDoc(doc(db, 'payment_requests', req.id), {
        status: 'approved',
        reviewedBy: (user.email || 'belayalemayehu68@gmail.com').slice(0, 160),
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'users', req.userId), {
        plan: 'pro',
        billingCycle: req.billingCycle,
        subscriptionStatus: 'active',
        subscriptionEndDate: subEndDate,
        updatedAt: serverTimestamp(),
      });

      if (req.userId === user.uid) {
        await refreshUserProfile();
      }
      setBannerMsg({
        type: 'ok',
        text: `Approved Pro (${req.billingCycle}) for ${req.userEmail}.`,
      });
    } catch (err) {
      setBannerMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to approve payment request.',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRejectRequest = async (req: PaymentRequestRecord) => {
    if (!user) return;
    setActionBusyId(req.id);
    setBannerMsg(null);
    try {
      await updateDoc(doc(db, 'payment_requests', req.id), {
        status: 'rejected',
        reviewedBy: (user.email || 'belayalemayehu68@gmail.com').slice(0, 160),
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const targetUser = usersList.find((u) => u.uid === req.userId);
      if (targetUser && targetUser.subscriptionStatus === 'pending') {
        await updateDoc(doc(db, 'users', req.userId), {
          subscriptionStatus: 'expired',
          updatedAt: serverTimestamp(),
        });
      }

      setBannerMsg({
        type: 'ok',
        text: `Rejected payment request #${req.transactionId} from ${req.userEmail}.`,
      });
    } catch (err) {
      setBannerMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to reject payment request.',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const getDraft = (u: UserProfile) =>
    userDrafts[u.uid] || {
      plan: u.plan || 'trial',
      billingCycle: u.billingCycle ?? null,
      subscriptionStatus: u.subscriptionStatus || 'trialing',
      aiCredits: u.aiCredits ?? 10,
    };

  const setDraft = (
    uid: string,
    u: UserProfile,
    patch: Partial<{
      plan: SubscriptionPlan;
      billingCycle: BillingCycle | null;
      subscriptionStatus: SubscriptionStatus;
      aiCredits: number;
    }>
  ) => {
    setUserDrafts((prev) => ({
      ...prev,
      [uid]: {
        ...(prev[uid] || getDraft(u)),
        ...patch,
      },
    }));
  };

  const handleSaveUser = async (u: UserProfile) => {
    const draft = getDraft(u);
    setActionBusyId(u.uid);
    setBannerMsg(null);
    try {
      await updateDoc(doc(db, 'users', u.uid), {
        plan: draft.plan,
        billingCycle: draft.billingCycle,
        subscriptionStatus: draft.subscriptionStatus,
        aiCredits: Math.max(0, Math.min(100000, Math.round(Number(draft.aiCredits) || 0))),
        updatedAt: serverTimestamp(),
      });
      setBannerMsg({ type: 'ok', text: `Updated subscription & credits for ${u.email || u.displayName}.` });
    } catch (err) {
      setBannerMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update user.',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleExtendUser = async (
    u: UserProfile,
    mode: 'trial7d' | 'sub30d' | 'sub365d'
  ) => {
    setActionBusyId(u.uid);
    setBannerMsg(null);
    try {
      if (mode === 'trial7d') {
        const base = Math.max(Date.now(), toMillis(u.trialEndDate) ?? Date.now());
        await updateDoc(doc(db, 'users', u.uid), {
          plan: 'trial',
          subscriptionStatus: 'trialing',
          trialEndDate: Timestamp.fromMillis(base + TRIAL_DURATION_MS),
          updatedAt: serverTimestamp(),
        });
        setBannerMsg({ type: 'ok', text: `Extended 7-day trial for ${u.email || u.displayName}.` });
      } else {
        const addMs = mode === 'sub365d' ? YEARLY_DURATION_MS : MONTHLY_DURATION_MS;
        const base = Math.max(Date.now(), toMillis(u.subscriptionEndDate) ?? Date.now());
        await updateDoc(doc(db, 'users', u.uid), {
          plan: 'pro',
          billingCycle: mode === 'sub365d' ? 'yearly' : 'monthly',
          subscriptionStatus: 'active',
          subscriptionEndDate: Timestamp.fromMillis(base + addMs),
          updatedAt: serverTimestamp(),
        });
        setBannerMsg({
          type: 'ok',
          text: `Extended Pro subscription by ${mode === 'sub365d' ? '365 days' : '30 days'} for ${u.email || u.displayName}.`,
        });
      }
    } catch (err) {
      setBannerMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to extend user dates.',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setBannerMsg(null);
    try {
      await setDoc(
        doc(db, 'settings', 'billing'),
        {
          telebirrNumber: settingsForm.telebirrNumber.trim().slice(0, 40),
          cbeAccountNumber: settingsForm.cbeAccountNumber.trim().slice(0, 64),
          cbeAccountName: settingsForm.cbeAccountName.trim().slice(0, 140),
          intlContactEmail: settingsForm.intlContactEmail.trim().slice(0, 160),
          intlPaymentInstructions: settingsForm.intlPaymentInstructions.trim().slice(0, 800),
          proMonthlyUsd: Number(settingsForm.proMonthlyUsd) || 0,
          proYearlyUsd: Number(settingsForm.proYearlyUsd) || 0,
          proMonthlyEtb: Number(settingsForm.proMonthlyEtb) || 0,
          proYearlyEtb: Number(settingsForm.proYearlyEtb) || 0,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setBannerMsg({ type: 'ok', text: 'Global Pro payment & pricing settings saved.' });
    } catch (err) {
      setBannerMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save payment settings.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const formatDate = (val: unknown) => {
    const ms = toMillis(val);
    if (!ms) return '—';
    return new Date(ms).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#0F1216]">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold">Admin Panel — Pro AI Subscriptions</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Verify Telebirr/CBE/International Pro payments, manage trials &amp; AI credits, and configure Pro pricing.
            </p>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 font-semibold text-amber-700 dark:text-amber-300">
            {pendingCount} Pending Approvals
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold dark:border-white/10 dark:bg-[#101317]">
            {usersList.length} Users Loaded
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3 dark:border-white/10">
        {(
          [
            { id: 'payments', label: 'Payment Requests', icon: CreditCard, count: pendingCount },
            { id: 'users', label: 'Manage Users', icon: Users, count: usersList.length },
            { id: 'settings', label: 'Payment Settings', icon: Settings2 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'bg-teal-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:border-teal-500/50 dark:border-white/10 dark:bg-[#101317] dark:text-slate-300'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
              {'count' in tab && typeof tab.count === 'number' && (
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {bannerMsg && (
        <div
          className={`flex items-center justify-between rounded-lg border px-4 py-2.5 text-xs font-medium ${
            bannerMsg.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          <span>{bannerMsg.text}</span>
          <button type="button" onClick={() => setBannerMsg(null)} className="ml-3 opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* TAB 1: PAYMENT REQUESTS */}
      {activeTab === 'payments' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['pending', 'approved', 'rejected', 'all'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                  statusFilter === st
                    ? 'bg-teal-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 dark:border-white/10 dark:bg-[#101317] dark:text-slate-300'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {filteredRequests.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-white/10 dark:bg-[#0F1216] dark:text-slate-400">
              No {statusFilter === 'all' ? '' : statusFilter} payment requests found.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center dark:border-white/10 dark:bg-[#0F1216]"
                >
                  <div className="space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">{req.userName}</span>
                      <span className="text-slate-500 dark:text-slate-400">({req.userEmail})</span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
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

                    <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300">
                      <span className="font-semibold capitalize text-teal-600 dark:text-teal-400">
                        Pro ({req.billingCycle})
                      </span>
                      <span>
                        Amount:{' '}
                        <strong>
                          {req.currency === 'ETB' ? `${req.amount.toLocaleString()} ETB` : `$${req.amount} USD`}
                        </strong>
                      </span>
                      <span>
                        Method: <strong>{req.paymentMethod}</strong>
                      </span>
                      <span>
                        TX ID: <code className="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-white/10">{req.transactionId}</code>
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <Clock className="h-3 w-3" /> {formatDate(req.createdAt)}
                      </span>
                    </div>

                    {req.notes && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Notes: {req.notes}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {req.receiptImage && (
                      <button
                        type="button"
                        onClick={() => setPreviewReceipt(req.receiptImage || null)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-white/15 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View Receipt
                      </button>
                    )}
                    {req.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={actionBusyId === req.id}
                          onClick={() => void handleApproveRequest(req)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={actionBusyId === req.id}
                          onClick={() => void handleRejectRequest(req)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MANAGE USERS */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search user by email, name, or UID..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs focus:border-teal-500 focus:outline-none dark:border-white/10 dark:bg-[#0F1216]"
            />
          </div>

          <div className="space-y-3">
            {filteredUsers.map((u) => {
              const draft = getDraft(u);
              const evalState = evaluateSubscriptionState(u, u.email);
              return (
                <div
                  key={u.uid}
                  className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-white/10 dark:bg-[#0F1216]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-sm font-bold">
                        <span>{u.displayName}</span>
                        <span className="rounded border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[10px] font-semibold text-teal-600 dark:text-teal-300">
                          {evalState.statusBadgeText}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {u.email || 'No email'} · UID: <span className="font-mono">{u.uid}</span>
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Trial ends: <strong>{formatDate(u.trialEndDate)}</strong> · Sub ends:{' '}
                      <strong>{formatDate(u.subscriptionEndDate)}</strong>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-500">Plan</label>
                      <select
                        value={draft.plan}
                        onChange={(e) => setDraft(u.uid, u, { plan: e.target.value as SubscriptionPlan })}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-[#0B0D0F]"
                      >
                        <option value="trial">Trial</option>
                        <option value="free">Free</option>
                        <option value="pro">Pro</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] text-slate-500">Billing Cycle</label>
                      <select
                        value={draft.billingCycle || ''}
                        onChange={(e) =>
                          setDraft(u.uid, u, {
                            billingCycle: (e.target.value || null) as BillingCycle | null,
                          })
                        }
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-[#0B0D0F]"
                      >
                        <option value="">None</option>
                        <option value="monthly">Monthly</option>
                        <option value="yearly">Yearly</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] text-slate-500">Status</label>
                      <select
                        value={draft.subscriptionStatus}
                        onChange={(e) =>
                          setDraft(u.uid, u, {
                            subscriptionStatus: e.target.value as SubscriptionStatus,
                          })
                        }
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-[#0B0D0F]"
                      >
                        <option value="trialing">Trialing</option>
                        <option value="active">Active</option>
                        <option value="pending">Pending</option>
                        <option value="expired">Expired</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] text-slate-500">AI Credits</label>
                      <input
                        type="number"
                        min={0}
                        max={100000}
                        value={draft.aiCredits}
                        onChange={(e) =>
                          setDraft(u.uid, u, { aiCredits: Number(e.target.value) })
                        }
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-[#0B0D0F]"
                      />
                    </div>

                    <div className="flex items-end gap-1.5">
                      <button
                        type="button"
                        disabled={actionBusyId === u.uid}
                        onClick={() => void handleSaveUser(u)}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-500 disabled:opacity-50 cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" /> Save
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                    <span className="text-slate-500">Quick Extend:</span>
                    <button
                      type="button"
                      disabled={actionBusyId === u.uid}
                      onClick={() => void handleExtendUser(u, 'trial7d')}
                      className="rounded border border-slate-200 px-2.5 py-1 font-medium hover:border-teal-500 dark:border-white/10 cursor-pointer"
                    >
                      +7d Trial
                    </button>
                    <button
                      type="button"
                      disabled={actionBusyId === u.uid}
                      onClick={() => void handleExtendUser(u, 'sub30d')}
                      className="rounded border border-slate-200 px-2.5 py-1 font-medium hover:border-teal-500 dark:border-white/10 cursor-pointer"
                    >
                      +30d Active
                    </button>
                    <button
                      type="button"
                      disabled={actionBusyId === u.uid}
                      onClick={() => void handleExtendUser(u, 'sub365d')}
                      className="rounded border border-slate-200 px-2.5 py-1 font-medium hover:border-teal-500 dark:border-white/10 cursor-pointer"
                    >
                      +365d Active
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: PAYMENT SETTINGS */}
      {activeTab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="space-y-6 rounded-xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#0F1216]"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Telebirr Number</label>
              <input
                type="text"
                required
                value={settingsForm.telebirrNumber}
                onChange={(e) => setSettingsForm({ ...settingsForm, telebirrNumber: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-[#0B0D0F]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">CBE Account Number</label>
              <input
                type="text"
                required
                value={settingsForm.cbeAccountNumber}
                onChange={(e) => setSettingsForm({ ...settingsForm, cbeAccountNumber: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-[#0B0D0F]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">CBE Account Name</label>
              <input
                type="text"
                required
                value={settingsForm.cbeAccountName}
                onChange={(e) => setSettingsForm({ ...settingsForm, cbeAccountName: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-[#0B0D0F]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">International Billing Email</label>
              <input
                type="email"
                required
                value={settingsForm.intlContactEmail}
                onChange={(e) => setSettingsForm({ ...settingsForm, intlContactEmail: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-[#0B0D0F]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">International Payment Instructions</label>
            <textarea
              rows={2}
              value={settingsForm.intlPaymentInstructions}
              onChange={(e) =>
                setSettingsForm({ ...settingsForm, intlPaymentInstructions: e.target.value })
              }
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-[#0B0D0F]"
            />
          </div>

          {/* Pro Pricing */}
          <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-white/10">
            <h3 className="text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
              Pro Plan Pricing (Photo-to-Pattern &amp; AI Guide)
            </h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] text-slate-500">Monthly (USD)</label>
                <input
                  type="number"
                  min={0}
                  value={settingsForm.proMonthlyUsd}
                  onChange={(e) => setSettingsForm({ ...settingsForm, proMonthlyUsd: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-white/10 dark:bg-[#0B0D0F]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-500">Yearly (USD)</label>
                <input
                  type="number"
                  min={0}
                  value={settingsForm.proYearlyUsd}
                  onChange={(e) => setSettingsForm({ ...settingsForm, proYearlyUsd: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-white/10 dark:bg-[#0B0D0F]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-500">Monthly (ETB)</label>
                <input
                  type="number"
                  min={0}
                  value={settingsForm.proMonthlyEtb}
                  onChange={(e) => setSettingsForm({ ...settingsForm, proMonthlyEtb: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-white/10 dark:bg-[#0B0D0F]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-500">Yearly (ETB)</label>
                <input
                  type="number"
                  min={0}
                  value={settingsForm.proYearlyEtb}
                  onChange={(e) => setSettingsForm({ ...settingsForm, proYearlyEtb: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-white/10 dark:bg-[#0B0D0F]"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-2 text-xs font-bold text-white hover:bg-teal-500 disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {savingSettings ? 'Saving Settings...' : 'Save Payment Settings'}
            </button>
          </div>
        </form>
      )}

      {/* Receipt Lightbox */}
      {previewReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewReceipt(null)}
        >
          <div className="relative max-h-[88vh] max-w-2xl overflow-hidden rounded-xl border border-white/15 bg-[#0F1216] p-2">
            <button
              type="button"
              onClick={() => setPreviewReceipt(null)}
              className="absolute right-3 top-3 rounded-full bg-black/70 p-1.5 text-white hover:bg-black"
              aria-label="Close receipt preview"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={previewReceipt}
              alt="Payment receipt"
              className="max-h-[82vh] w-auto rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
