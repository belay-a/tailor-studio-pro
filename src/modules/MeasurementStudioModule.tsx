import { useEffect, useState } from 'react';
import { addDoc, collection, getDocs, limit, query, serverTimestamp, where } from 'firebase/firestore';
import { AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import { FreeNumberInput } from '../components/FreeNumberInput';
import { MeasurementDiagram } from '../components/MeasurementDiagram';
import { useTailor } from '../context/TailorContext';
import {
  computeMasterSloperBreakdown,
  computeSkirtSloperBreakdown,
  computeTrouserSloperBreakdown,
} from '../engines/patternEngine';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { TRANSLATIONS } from '../lib/i18n';
import { optimizeImageForAnalysis } from '../lib/imageUtils';
import {
  deriveMeasurementsFromFourCore,
  deriveMeasurementsFromFourTrouserCore,
  deriveMeasurementsFromThreeSkirtCore,
  fromCm,
  MEASUREMENT_FIELDS,
  SIZE_PRESETS_CM,
  toCm,
  validateMeasurements,
} from '../lib/units';
import type { BodyMeasurements, MeasurementRecord, MeasurementUnit } from '../types/tailor';

export function MeasurementStudioModule() {
  const {
    user,
    language,
    unit,
    setUnit,
    customers,
    activeCustomerId,
    setActiveCustomerId,
    activeMeasurements,
    setActiveMeasurements,
    measurementConfirmed,
    setMeasurementConfirmed,
    activeParams,
    setActiveParams,
    getAuthToken,
    setActiveModule,
    requireFeatureAccess,
    consumeAiCredit,
  } = useTailor();

  const t = TRANSLATIONS[language];
  const [activeField, setActiveField] = useState<keyof BodyMeasurements | null>('bustChest');
  const [profileLabel, setProfileLabel] = useState('Atelier Fitting');
  const [customName, setCustomName] = useState('');
  const [customValCm, setCustomValCm] = useState('');
  const [customKeys, setCustomKeys] = useState<string[]>([]);
  const [history, setHistory] = useState<MeasurementRecord[]>([]);
  const [compareIdx, setCompareIdx] = useState<number>(0);
  const [saveMsg, setSaveMsg] = useState('');

  // Optional AI Photo Estimation (never treated as exact)
  const [aiEstimating, setAiEstimating] = useState(false);
  const [aiWarning, setAiWarning] = useState('');
  const [isAiUnconfirmed, setIsAiUnconfirmed] = useState(false);
  const [entryMode, setEntryMode] = useState<'four_core' | 'three_skirt' | 'four_trouser' | 'full'>(
    activeParams.garmentCategory === 'skirt'
      ? 'three_skirt'
      : activeParams.garmentCategory === 'trousers'
        ? 'four_trouser'
        : 'four_core'
  );

  const warnings = validateMeasurements(activeMeasurements);
  const sloper = computeMasterSloperBreakdown(activeMeasurements, activeParams);
  const skirtSloper = computeSkirtSloperBreakdown(activeMeasurements, activeParams);
  const trouserSloper = computeTrouserSloperBreakdown(activeMeasurements, activeParams);

  const handleFourCoreChange = (
    field: 'length' | 'bustChest' | 'waist' | 'shoulderWidth',
    num: number
  ) => {
    if (!Number.isFinite(num) || num <= 0) return;
    const cm = toCm(num, unit);
    const nextLen = field === 'length' ? cm : sloper.shirtLengthCm;
    const nextChest = field === 'bustChest' ? cm : activeMeasurements.bustChest;
    const nextWaist = field === 'waist' ? cm : activeMeasurements.waist;
    const nextShoulder = field === 'shoulderWidth' ? cm : activeMeasurements.shoulderWidth;

    const derived = deriveMeasurementsFromFourCore(
      nextLen,
      nextChest,
      nextWaist,
      nextShoulder,
      activeMeasurements,
      activeMeasurements.hip
    );
    setActiveMeasurements(derived);
    setActiveParams({ ...activeParams, hemLengthCm: nextLen }, true);
    setIsAiUnconfirmed(false);
    setMeasurementConfirmed(true);
  };

  const handleThreeSkirtChange = (
    field: 'length' | 'hip' | 'waist',
    num: number
  ) => {
    if (!Number.isFinite(num) || num <= 0) return;
    const cm = toCm(num, unit);
    const nextLen = field === 'length' ? cm : skirtSloper.skirtLengthCm;
    const nextHip = field === 'hip' ? cm : activeMeasurements.hip;
    const nextWaist = field === 'waist' ? cm : activeMeasurements.waist;

    const derived = deriveMeasurementsFromThreeSkirtCore(
      nextLen,
      nextHip,
      nextWaist,
      activeMeasurements
    );
    setActiveMeasurements(derived);
    setActiveParams(
      {
        ...activeParams,
        garmentCategory: 'skirt',
        hemLengthCm: nextLen,
        closureType: 'zipper_back',
        sleeveType: 'none',
      },
      true
    );
    setIsAiUnconfirmed(false);
    setMeasurementConfirmed(true);
  };

  const handleFourTrouserChange = (
    field: 'length' | 'waist' | 'hip' | 'legOpening',
    num: number
  ) => {
    if (!Number.isFinite(num) || num <= 0) return;
    const cm = toCm(num, unit);
    const nextLen = field === 'length' ? cm : trouserSloper.trouserLengthCm;
    const nextWaist = field === 'waist' ? cm : activeMeasurements.waist;
    const nextHip = field === 'hip' ? cm : activeMeasurements.hip;
    const nextLegOpening = field === 'legOpening' ? cm : trouserSloper.legOpeningCm;

    const derived = deriveMeasurementsFromFourTrouserCore(
      nextLen,
      nextWaist,
      nextHip,
      nextLegOpening,
      activeMeasurements
    );
    setActiveMeasurements(derived);
    setActiveParams(
      {
        ...activeParams,
        garmentCategory: 'trousers',
        hemLengthCm: nextLen,
        closureType: 'buttons',
        sleeveType: 'none',
      },
      true
    );
    setIsAiUnconfirmed(false);
    setMeasurementConfirmed(true);
  };

  const fetchMeasurementHistory = async (customerId: string, ownerUid: string) => {
    const q = query(
      collection(db, `customers/${customerId}/measurements`),
      where('ownerId', '==', ownerUid),
      limit(50)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Omit<MeasurementRecord, 'id'>) })
    );
    items.sort((a, b) => {
      const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return tb - ta;
    });
    return items.slice(0, 20);
  };

  useEffect(() => {
    if (!user || !activeCustomerId) {
      setHistory([]);
      return;
    }
    const loadHistory = async () => {
      try {
        const items = await fetchMeasurementHistory(activeCustomerId, user.uid);
        setHistory(items);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, `customers/${activeCustomerId}/measurements`);
      }
    };
    void loadHistory();
  }, [user, activeCustomerId]);

  const handleFieldChange = (key: keyof BodyMeasurements, num: number) => {
    if (!Number.isFinite(num) || num <= 0) return;
    const cm = toCm(num, unit);
    setActiveMeasurements({ ...activeMeasurements, [key]: cm });
  };

  const handleSaveToCustomer = async () => {
    if (!user || !activeCustomerId) return;
    try {
      const safeLabel = (profileLabel.trim() || 'Measurement Snapshot').slice(0, 120);
      const safeNotes = (
        warnings.length > 0 ? warnings.join(' | ') : 'Validated in Measurement Studio'
      ).slice(0, 800);
      await addDoc(collection(db, `customers/${activeCustomerId}/measurements`), {
        ownerId: user.uid,
        customerId: activeCustomerId,
        label: safeLabel,
        unit,
        source: isAiUnconfirmed
          ? measurementConfirmed
            ? 'ai_confirmed'
            : 'ai_estimated_unconfirmed'
          : 'manual',
        values: activeMeasurements,
        notes: safeNotes,
        createdAt: serverTimestamp(),
      });
      setSaveMsg('Measurement profile saved to customer history.');
      const items = await fetchMeasurementHistory(activeCustomerId, user.uid);
      setHistory(items);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `customers/${activeCustomerId}/measurements`);
    }
  };

  const handleAiPhotoEstimate = async (file: File | undefined) => {
    if (!file) return;
    if (!requireFeatureAccess('ai_measurement_estimate')) return;
    setAiEstimating(true);
    setAiWarning('');
    try {
      const token = await getAuthToken();
      const { dataUrl, mimeType } = await optimizeImageForAnalysis(file);
      const resp = await fetch('/api/ai/estimate-measurements', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          image: { mimeType, data: dataUrl },
          heightCm: activeMeasurements.height,
          language,
        }),
      });
      const rawText = await resp.text();
      let data: { estimatesCm?: Record<string, unknown>; warning?: string; error?: string };
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error(resp.ok ? 'Invalid response from AI server.' : `Server returned status ${resp.status}. Please retry.`);
      }
      if (!resp.ok) throw new Error(data.error || 'Estimation failed. Please try again.');
      await consumeAiCredit();
      if (data.estimatesCm) {
        const merged: BodyMeasurements = { ...activeMeasurements };
        for (const [k, v] of Object.entries(data.estimatesCm)) {
          if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
            merged[k] = v;
          }
        }
        setActiveMeasurements(merged);
        setIsAiUnconfirmed(true);
        setMeasurementConfirmed(false);
        setAiWarning(data.warning || t.aiEstimateWarning);
      }
    } catch (err) {
      setAiWarning(err instanceof Error ? err.message : 'Estimation failed');
    } finally {
      setAiEstimating(false);
    }
  };

  const comparedRecord = history[compareIdx];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            {t.modules.measurements}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Canonical centimeter storage with real-time mm/in conversion, validation, and customer history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Unit Segmented Control */}
          <div className="flex items-center p-1 rounded-md bg-zinc-200 dark:bg-zinc-800">
            {(['cm', 'mm', 'in'] as MeasurementUnit[]).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setUnit(u)}
                className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                  unit === u
                    ? 'bg-white dark:bg-zinc-950 text-teal-600 dark:text-teal-400 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {u}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={isAiUnconfirmed && !measurementConfirmed}
            onClick={() => {
              setActiveParams(activeParams, true);
              setActiveModule('pattern-2d');
            }}
            className="px-4 py-2 text-xs font-medium rounded-md bg-teal-600 text-white hover:bg-teal-500 disabled:opacity-40 cursor-pointer"
          >
            {t.generatePattern}
          </button>
        </div>
      </div>

      {/* Mandatory AI Estimate Confirmation Banner */}
      {isAiUnconfirmed && (
        <div className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 max-w-2xl">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-amber-300">
                AI-Estimated Values Require Manual Tape-Measure Confirmation
              </p>
              <p className="text-xs text-amber-200/80">{aiWarning || t.aiEstimateWarning}</p>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={measurementConfirmed}
              onChange={(e) => setMeasurementConfirmed(e.target.checked)}
              className="w-4 h-4 accent-teal-500"
            />
            I have manually verified these measurements
          </label>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left Diagram + Size Presets + Optional AI Estimator */}
        <div className="xl:col-span-4 space-y-4">
          <MeasurementDiagram
            values={activeMeasurements}
            unit={unit}
            activeField={activeField}
          />

          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3">
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 block">
              Load Standard Size Preset
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => {
                    setActiveMeasurements(SIZE_PRESETS_CM[sz]);
                    setActiveParams({ ...activeParams, baseSize: sz }, true);
                    setIsAiUnconfirmed(false);
                    setMeasurementConfirmed(true);
                  }}
                  className="px-2 py-1.5 text-xs font-medium rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-teal-600 hover:text-white transition-colors cursor-pointer"
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          {/* Optional AI Photo Estimate */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-teal-400" />
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Optional AI Photo Estimation
              </span>
            </div>
            <p className="text-xs text-zinc-500">
              Uses verified Height ({fromCm(activeMeasurements.height, unit)} {unit}) as reference scale. Always verify manually.
            </p>
            <label className="block">
              <span className="sr-only">Upload full-body reference photo</span>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp"
                disabled={aiEstimating || !user}
                onChange={(e) => void handleAiPhotoEstimate(e.target.files?.[0])}
                className="block w-full text-xs text-zinc-400 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-medium file:bg-zinc-800 file:text-zinc-200 hover:file:bg-zinc-700 cursor-pointer"
              />
            </label>
            {aiEstimating && <p className="text-xs text-teal-400">Estimating proportions...</p>}
            {!user && <p className="text-xs text-zinc-500">Sign in to use AI estimation.</p>}
          </div>
        </div>

        {/* Right Full 22-Field Body Measurement Grid + Customer History */}
        <div className="xl:col-span-8 space-y-6">
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <label className="block text-xs text-zinc-500 mb-1">Customer</label>
                  <select
                    value={activeCustomerId || ''}
                    onChange={(e) => setActiveCustomerId(e.target.value || null)}
                    className="px-3 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  >
                    <option value="">Select customer...</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-zinc-500 mb-1">Snapshot Label</label>
                  <input
                    type="text"
                    value={profileLabel}
                    onChange={(e) => setProfileLabel(e.target.value)}
                    className="px-3 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={!user || !activeCustomerId}
                onClick={() => void handleSaveToCustomer()}
                className="px-4 py-1.5 text-xs font-medium rounded bg-teal-600 text-white hover:bg-teal-500 disabled:opacity-40 cursor-pointer"
              >
                Save Measurement Snapshot
              </button>
            </div>

            {saveMsg && (
              <div className="flex items-center gap-2 text-xs text-emerald-400">
                <CheckCircle2 className="w-4 h-4" /> {saveMsg}
              </div>
            )}

            {/* Mode Switcher: 4-Measure Shirt vs 3-Measure Skirt vs Full 22 Fields */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center p-1 rounded-md bg-zinc-200 dark:bg-zinc-800 gap-1">
                <button
                  type="button"
                  onClick={() => setEntryMode('four_core')}
                  className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
                    entryMode === 'four_core'
                      ? 'bg-white dark:bg-zinc-950 text-teal-600 dark:text-teal-400 shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  4-Measure Shirt (4 የሸሚዝ ልኬት)
                </button>
                <button
                  type="button"
                  onClick={() => setEntryMode('three_skirt')}
                  className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
                    entryMode === 'three_skirt'
                      ? 'bg-white dark:bg-zinc-950 text-teal-600 dark:text-teal-400 shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  3-Measure Skirt (3 የጉርድ ልኬት)
                </button>
                <button
                  type="button"
                  onClick={() => setEntryMode('four_trouser')}
                  className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
                    entryMode === 'four_trouser'
                      ? 'bg-white dark:bg-zinc-950 text-teal-600 dark:text-teal-400 shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  4-Measure Trouser (4 የሱሪ ልኬት)
                </button>
                <button
                  type="button"
                  onClick={() => setEntryMode('full')}
                  className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
                    entryMode === 'full'
                      ? 'bg-white dark:bg-zinc-950 text-teal-600 dark:text-teal-400 shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Full 22-Field Profile
                </button>
              </div>

              {entryMode === 'four_core' && (
                <button
                  type="button"
                  onClick={() => {
                    const nextParams = {
                      ...activeParams,
                      garmentCategory: 'shirt' as const,
                      closureType: 'buttons' as const,
                      necklineStyle: 'collar' as const,
                      sleeveType: activeParams.sleeveType === 'none' ? ('long' as const) : activeParams.sleeveType,
                      hemLengthCm: sloper.shirtLengthCm,
                    };
                    setActiveParams(nextParams, true);
                    setActiveModule('pattern-2d');
                  }}
                  className="px-3.5 py-1.5 text-xs font-medium rounded bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
                >
                  Draft Basic Shirt Pattern (ሸሚዝ ፓተርን ስራ)
                </button>
              )}

              {entryMode === 'three_skirt' && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveParams(
                      {
                        ...activeParams,
                        garmentCategory: 'skirt',
                        closureType: 'zipper_back',
                        sleeveType: 'none',
                        skirtFlareCm: 0,
                        hemLengthCm: skirtSloper.skirtLengthCm,
                      },
                      true
                    );
                    setActiveModule('pattern-2d');
                  }}
                  className="px-3.5 py-1.5 text-xs font-medium rounded bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
                >
                  Draft Basic Skirt Pattern (ጉርድ ፓተርን ስራ)
                </button>
              )}

              {entryMode === 'four_trouser' && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveParams(
                      {
                        ...activeParams,
                        garmentCategory: 'trousers',
                        closureType: 'buttons',
                        sleeveType: 'none',
                        hemLengthCm: trouserSloper.trouserLengthCm,
                      },
                      true
                    );
                    setActiveModule('pattern-2d');
                  }}
                  className="px-3.5 py-1.5 text-xs font-medium rounded bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
                >
                  Draft Trouser Pattern (ሱሪ ፓተርን ስራ)
                </button>
              )}
            </div>

            {entryMode === 'three_skirt' ? (
              <div className="space-y-4">
                <p className="text-xs text-zinc-500">
                  Enter only the 3 lower-body measurements — Length (ቁመት), Hip (ዳሌ ዙሪያ), and Waist (ወገብ ዙሪያ). Applies to all women&apos;s skirts (ጉርድ) and lower-body dress styles (ቀሚስ) with automatic +3cm/+5cm curves, 9cm &amp; 11cm darts, and CB 15cm zipper + 17cm slit.
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-medium text-zinc-500">Style (ስታይል):</span>
                  {[
                    { label: 'Straight / 17cm Slit', flare: 0, pleats: 0 },
                    { label: 'A-Line (+12cm)', flare: 12, pleats: 0 },
                    { label: 'Flared (+24cm)', flare: 24, pleats: 0 },
                    { label: 'Pleated (ሽርሽር)', flare: 14, pleats: 8 },
                  ].map((st) => {
                    const active =
                      activeParams.skirtFlareCm === st.flare &&
                      (activeParams.pleatsCount || 0) === st.pleats;
                    return (
                      <button
                        key={st.label}
                        type="button"
                        onClick={() =>
                          setActiveParams(
                            {
                              ...activeParams,
                              skirtFlareCm: st.flare,
                              pleatsCount: st.pleats,
                            },
                            true
                          )
                        }
                        className={`px-2.5 py-1 text-[11px] font-medium rounded border cursor-pointer ${
                          active
                            ? 'border-teal-500 bg-teal-500/15 text-teal-400'
                            : 'border-zinc-300 dark:border-zinc-700 text-zinc-500 hover:border-teal-500/50'
                        }`}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                      1. Skirt Length (የጉርድ ቁመት)
                    </label>
                    <div className="relative">
                      <FreeNumberInput
                        step={unit === 'in' ? '0.1' : '0.5'}
                        value={fromCm(skirtSloper.skirtLengthCm, unit)}
                        onFocus={() => setActiveField('outseam')}
                        onChangeNumber={(n) => handleThreeSkirtChange('length', n)}
                        className="w-full px-3 py-2 pr-9 text-sm font-mono tabular-nums rounded border border-teal-500/40 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-500">{unit}</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                      2. Hip Circumference (ዳሌ ዙሪያ)
                    </label>
                    <div className="relative">
                      <FreeNumberInput
                        step={unit === 'in' ? '0.1' : '0.5'}
                        value={fromCm(activeMeasurements.hip, unit)}
                        onFocus={() => setActiveField('hip')}
                        onChangeNumber={(n) => handleThreeSkirtChange('hip', n)}
                        className="w-full px-3 py-2 pr-9 text-sm font-mono tabular-nums rounded border border-teal-500/40 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-500">{unit}</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                      3. Waist Circumference (ወገብ ዙሪያ)
                    </label>
                    <div className="relative">
                      <FreeNumberInput
                        step={unit === 'in' ? '0.1' : '0.5'}
                        value={fromCm(activeMeasurements.waist, unit)}
                        onFocus={() => setActiveField('waist')}
                        onChangeNumber={(n) => handleThreeSkirtChange('waist', n)}
                        className="w-full px-3 py-2 pr-9 text-sm font-mono tabular-nums rounded border border-teal-500/40 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-500">{unit}</span>
                    </div>
                  </div>
                </div>

                {/* Live Skirt Formula Breakdown */}
                <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-4 space-y-2">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Auto-Calculated Skirt Formulas (ከ3 ልኬቶች የተሰሉ የጉርድ ቀመሮች)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">ሀ-ለ (የጉርድ ቁመት)</span>
                      <span className="font-mono tabular-nums text-teal-500">{fromCm(skirtSloper.skirtLengthCm, unit)} {unit}</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">ሀ-ሐ / ሀ-መ (ዳሌ÷4 + 3)</span>
                      <span className="font-mono tabular-nums text-teal-500">{fromCm(skirtSloper.hipPanelWidthCm, unit)} {unit}</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">ሐ-ሠ / መ-ቀ (ወገብ–ዳሌ)</span>
                      <span className="font-mono tabular-nums text-teal-500">{fromCm(skirtSloper.waistToHipCm, unit)} {unit}</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">ሐ-ተ / መ-በ (ወገብ÷4 + 3)</span>
                      <span className="font-mono tabular-nums text-teal-500">{fromCm(skirtSloper.waistPanelWidthCm, unit)} {unit}</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">በ/ተ Rise · ቸ Hip Rise</span>
                      <span className="font-mono tabular-nums text-teal-500">+3 cm / +5 cm</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">ዳርት (የፊት / የኋላ × ስፋት)</span>
                      <span className="font-mono tabular-nums text-teal-500">9 / 11 cm × 3 cm</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : entryMode === 'four_trouser' ? (
              <div className="space-y-4">
                <p className="text-xs text-zinc-500">
                  Enter only 4 trouser measurements — Trouser Length (የሱሪ ቁመት), Waist (ወገብ ዙሪያ), Hip (ዳሌ ዙሪያ), and Leg Opening (የእግር ማስገብያ / ቁርጭምጭሚት). Drafts Women&apos;s and Men&apos;s Classic, Slim, Wide Palazzo, and Pleated trousers using the exact ዳሌ/4, ወገብ/4, ጉልበት/4, 7cm hip, 9/11cm darts, and patlet formulas.
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-medium text-zinc-500">Trouser Design (የሱሪ ዲዛይን — ለሴት/ለወንድ):</span>
                  {[
                    { label: 'Classic Straight', fit: 'regular' as const, flare: 0, pleats: 0, leg: 38 },
                    { label: 'Slim Tapered', fit: 'tailored' as const, flare: 0, pleats: 0, leg: 32 },
                    { label: 'Wide Palazzo', fit: 'relaxed' as const, flare: 18, pleats: 0, leg: 54 },
                    { label: 'Double-Pleated', fit: 'regular' as const, flare: 4, pleats: 2, leg: 40 },
                  ].map((st) => {
                    const active =
                      activeParams.fitEase === st.fit &&
                      (activeParams.pleatsCount || 0) === st.pleats &&
                      Math.abs((activeParams.skirtFlareCm || 0) - st.flare) < 3;
                    return (
                      <button
                        key={st.label}
                        type="button"
                        onClick={() => {
                          const derived = deriveMeasurementsFromFourTrouserCore(
                            trouserSloper.trouserLengthCm,
                            activeMeasurements.waist,
                            activeMeasurements.hip,
                            st.leg,
                            activeMeasurements
                          );
                          setActiveMeasurements(derived);
                          setActiveParams(
                            {
                              ...activeParams,
                              garmentCategory: 'trousers',
                              fitEase: st.fit,
                              skirtFlareCm: st.flare,
                              pleatsCount: st.pleats,
                              closureType: 'buttons',
                              sleeveType: 'none',
                            },
                            true
                          );
                        }}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded border cursor-pointer ${
                          active
                            ? 'border-teal-500 bg-teal-500/15 text-teal-400'
                            : 'border-zinc-300 dark:border-zinc-700 text-zinc-500 hover:border-teal-500/50'
                        }`}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                      1. Trouser Length (የሱሪ ቁመት)
                    </label>
                    <div className="relative">
                      <FreeNumberInput
                        step={unit === 'in' ? '0.1' : '0.5'}
                        value={fromCm(trouserSloper.trouserLengthCm, unit)}
                        onFocus={() => setActiveField('outseam')}
                        onChangeNumber={(n) => handleFourTrouserChange('length', n)}
                        className="w-full px-3 py-2 pr-9 text-sm font-mono tabular-nums rounded border border-teal-500/40 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-500">{unit}</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                      2. Waist Circumference (ወገብ ዙሪያ)
                    </label>
                    <div className="relative">
                      <FreeNumberInput
                        step={unit === 'in' ? '0.1' : '0.5'}
                        value={fromCm(activeMeasurements.waist, unit)}
                        onFocus={() => setActiveField('waist')}
                        onChangeNumber={(n) => handleFourTrouserChange('waist', n)}
                        className="w-full px-3 py-2 pr-9 text-sm font-mono tabular-nums rounded border border-teal-500/40 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-500">{unit}</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                      3. Hip Circumference (ዳሌ ዙሪያ)
                    </label>
                    <div className="relative">
                      <FreeNumberInput
                        step={unit === 'in' ? '0.1' : '0.5'}
                        value={fromCm(activeMeasurements.hip, unit)}
                        onFocus={() => setActiveField('hip')}
                        onChangeNumber={(n) => handleFourTrouserChange('hip', n)}
                        className="w-full px-3 py-2 pr-9 text-sm font-mono tabular-nums rounded border border-teal-500/40 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-500">{unit}</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                      4. Leg Opening (የእግር ማስገብያ)
                    </label>
                    <div className="relative">
                      <FreeNumberInput
                        step={unit === 'in' ? '0.1' : '0.5'}
                        value={fromCm(trouserSloper.legOpeningCm, unit)}
                        onFocus={() => setActiveField('ankle')}
                        onChangeNumber={(n) => handleFourTrouserChange('legOpening', n)}
                        className="w-full px-3 py-2 pr-9 text-sm font-mono tabular-nums rounded border border-teal-500/40 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-500">{unit}</span>
                    </div>
                  </div>
                </div>

                {/* Live Trouser Formula Breakdown */}
                <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-4 space-y-2">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Auto-Calculated Trouser Formulas (ከ4 ልኬቶች የተሰሉ የሱሪ ቀመሮች)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">A-B-C-D (ዳሌ ÷ 4)</span>
                      <span className="font-mono tabular-nums text-teal-500">{fromCm(trouserSloper.frameWidthCm, unit)} {unit}</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">A-X / B-X (ወገብ ÷ 4)</span>
                      <span className="font-mono tabular-nums text-teal-500">{fromCm(trouserSloper.waistQuarterCm, unit)} {unit}</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">S-S1 / S-S2 (ጉልበት ÷ 4)</span>
                      <span className="font-mono tabular-nums text-teal-500">{fromCm(trouserSloper.kneeQuarterCm, unit)} {unit}</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">V-V1 / V-V2 (እግር ÷ 4)</span>
                      <span className="font-mono tabular-nums text-teal-500">{fromCm(trouserSloper.legOpeningQuarterCm, unit)} {unit}</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">A-M (ጉልበት) · D-D1 (Hip)</span>
                      <span className="font-mono tabular-nums text-teal-500">{fromCm(trouserSloper.kneeDropCm, unit)} {unit} · 7 cm</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">ዳርት (የፊት / የኋላ) · Back X-X1</span>
                      <span className="font-mono tabular-nums text-teal-500">9 / 11 cm · +3 cm</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : entryMode === 'four_core' ? (
              <div className="space-y-4">
                <p className="text-xs text-zinc-500">
                  Enter only the 4 core measurements — Garment Length, Chest/Bust Circumference, Waist Circumference, and Across Shoulder. All bodice points, necklines, armhole depths, darts, and sleeve curves calculate automatically.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                      1. Garment Length (ቁመት)
                    </label>
                    <div className="relative">
                      <FreeNumberInput
                        step={unit === 'in' ? '0.1' : '0.5'}
                        value={fromCm(sloper.shirtLengthCm, unit)}
                        onFocus={() => setActiveField('backLength')}
                        onChangeNumber={(n) => handleFourCoreChange('length', n)}
                        className="w-full px-3 py-2 pr-9 text-sm font-mono tabular-nums rounded border border-teal-500/40 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-500">{unit}</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                      2. Chest / Bust (ደረት ዙሪያ)
                    </label>
                    <div className="relative">
                      <FreeNumberInput
                        step={unit === 'in' ? '0.1' : '0.5'}
                        value={fromCm(activeMeasurements.bustChest, unit)}
                        onFocus={() => setActiveField('bustChest')}
                        onChangeNumber={(n) => handleFourCoreChange('bustChest', n)}
                        className="w-full px-3 py-2 pr-9 text-sm font-mono tabular-nums rounded border border-teal-500/40 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-500">{unit}</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                      3. Waist (ወገብ ዙሪያ)
                    </label>
                    <div className="relative">
                      <FreeNumberInput
                        step={unit === 'in' ? '0.1' : '0.5'}
                        value={fromCm(activeMeasurements.waist, unit)}
                        onFocus={() => setActiveField('waist')}
                        onChangeNumber={(n) => handleFourCoreChange('waist', n)}
                        className="w-full px-3 py-2 pr-9 text-sm font-mono tabular-nums rounded border border-teal-500/40 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-500">{unit}</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                      4. Across Shoulder (አክሮስ ሾልደር)
                    </label>
                    <div className="relative">
                      <FreeNumberInput
                        step={unit === 'in' ? '0.1' : '0.5'}
                        value={fromCm(activeMeasurements.shoulderWidth, unit)}
                        onFocus={() => setActiveField('shoulderWidth')}
                        onChangeNumber={(n) => handleFourCoreChange('shoulderWidth', n)}
                        className="w-full px-3 py-2 pr-9 text-sm font-mono tabular-nums rounded border border-teal-500/40 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-500">{unit}</span>
                    </div>
                  </div>
                </div>

                {/* Live Calculated Formula Breakdown */}
                <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-4 space-y-2">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Auto-Calculated Master Sloper Formulas (ከ4 ልኬቶች የተሰሉ ቀመሮች)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">ሀ-ሐ / ነ-ዘ (ደረት ÷ 4)</span>
                      <span className="font-mono tabular-nums text-teal-500">{fromCm(sloper.chestLineDropCm, unit)} {unit}</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">ሀ-ሰ / ነ-ኘ (ደረት ÷ 12)</span>
                      <span className="font-mono tabular-nums text-teal-500">{fromCm(sloper.neckWidthCm, unit)} {unit}</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">ሀ-ረ / ኘ-አ (+3cm)</span>
                      <span className="font-mono tabular-nums text-teal-500">{fromCm(sloper.frontNeckDepthCm, unit)} / +3 cm</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">ሀ-ሠ / ነ-ወ (ደረት ÷ 5)</span>
                      <span className="font-mono tabular-nums text-teal-500">{fromCm(sloper.acrossFrameCm, unit)} {unit}</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">ሰ-ቸ / አ-ከ (ትከሻ)</span>
                      <span className="font-mono tabular-nums text-teal-500">{fromCm(sloper.shoulderLengthCm, unit)} {unit}</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">ሐ-ቀ Front (ደረት÷4 + 2 + 1)</span>
                      <span className="font-mono tabular-nums text-teal-500">{fromCm(sloper.frontChestWidthCm, unit)} {unit}</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">ዘ-ጀ Back (ደረት÷4 + 2)</span>
                      <span className="font-mono tabular-nums text-teal-500">{fromCm(sloper.backChestWidthCm, unit)} {unit}</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">መ-በ / ዠ-ጠ (ወገብ÷4 + 2)</span>
                      <span className="font-mono tabular-nums text-teal-500">{fromCm(sloper.waistWidthCm, unit)} {unit}</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-zinc-500">ዳርት ማረፊያ (ደረት ÷ 10)</span>
                      <span className="font-mono tabular-nums text-teal-500">{fromCm(sloper.dartCenterOffsetCm, unit)} {unit}</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <>
                {activeField && (
                  <div className="rounded bg-zinc-100 dark:bg-zinc-950 px-3 py-2 text-xs text-zinc-600 dark:text-zinc-300">
                    <span className="font-semibold text-teal-500">
                      {MEASUREMENT_FIELDS.find((f) => f.key === activeField)?.defaultLabel || activeField}:
                    </span>{' '}
                    {MEASUREMENT_FIELDS.find((f) => f.key === activeField)?.guidance ||
                      'Custom tailor measurement'}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {MEASUREMENT_FIELDS.map((field) => {
                    const displayVal = fromCm(activeMeasurements[field.key], unit);
                    const prevCm = comparedRecord?.values?.[field.key];
                    const delta =
                      prevCm !== undefined
                        ? fromCm(activeMeasurements[field.key] - prevCm, unit)
                        : null;

                    return (
                      <div key={String(field.key)} className="space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="text-xs text-zinc-500 truncate">
                            {field.defaultLabel}
                          </label>
                          {delta !== null && delta !== 0 && (
                            <span className="text-[10px] font-mono tabular-nums text-teal-400">
                              {delta > 0 ? `+${delta}` : delta}
                            </span>
                          )}
                        </div>
                        <div className="relative">
                          <FreeNumberInput
                            step={unit === 'in' ? '0.1' : '0.5'}
                            value={displayVal}
                            onFocus={() => setActiveField(field.key)}
                            onChangeNumber={(n) => handleFieldChange(field.key, n)}
                            className="w-full px-2.5 py-1.5 pr-8 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                          />
                          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-zinc-500">
                            {unit}
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {customKeys.map((ck) => (
                    <div key={ck} className="space-y-1">
                      <label className="text-xs text-teal-400 truncate block">{ck}</label>
                      <FreeNumberInput
                        value={fromCm(activeMeasurements[ck] || 0, unit)}
                        onChangeNumber={(n) => handleFieldChange(ck, n)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-teal-500/40 bg-zinc-950"
                      />
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* Add Custom Measurement */}
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <input
                type="text"
                placeholder="Custom measurement name (e.g. High Hip)"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="px-3 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 flex-1 min-w-[180px]"
              />
              <input
                type="number"
                placeholder={`Value (${unit})`}
                value={customValCm}
                onChange={(e) => setCustomValCm(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 w-28"
              />
              <button
                type="button"
                onClick={() => {
                  const key = customName.trim();
                  const val = Number(customValCm);
                  if (!key || !Number.isFinite(val)) return;
                  setCustomKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
                  setActiveMeasurements({ ...activeMeasurements, [key]: toCm(val, unit) });
                  setCustomName('');
                  setCustomValCm('');
                }}
                className="px-3 py-1.5 text-xs font-medium rounded bg-zinc-800 text-zinc-100 hover:bg-zinc-700 cursor-pointer"
              >
                Add Custom
              </button>
            </div>

            {warnings.length > 0 && (
              <div className="rounded border border-amber-500/40 bg-amber-500/10 p-3 space-y-1">
                {warnings.map((w, i) => (
                  <p key={i} className="text-xs text-amber-300">
                    {w}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Measurement History & Comparison */}
          {history.length > 0 && (
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Measurement History &amp; Comparison
                </h2>
                <select
                  value={compareIdx}
                  onChange={(e) => setCompareIdx(Number(e.target.value))}
                  className="px-2.5 py-1 text-xs rounded border border-zinc-700 bg-zinc-950"
                >
                  {history.map((h, idx) => (
                    <option key={h.id} value={idx}>
                      Compare against: {h.label} ({h.source})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {history.slice(0, 6).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      setActiveMeasurements(h.values);
                      setIsAiUnconfirmed(h.source === 'ai_estimated_unconfirmed');
                      setMeasurementConfirmed(h.source !== 'ai_estimated_unconfirmed');
                    }}
                    className="p-3 rounded border border-zinc-200 dark:border-zinc-800 text-left hover:border-teal-500 cursor-pointer"
                  >
                    <div className="text-xs font-semibold truncate">{h.label}</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5">
                      Bust {fromCm(h.values.bustChest, unit)} · Waist {fromCm(h.values.waist, unit)} {unit}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
