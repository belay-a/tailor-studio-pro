import { useState } from 'react';
import { AlertCircle, CheckCircle2, Crown, ImagePlus, Layers, Lock, RefreshCw, Scissors, Sparkles } from 'lucide-react';
import { useTailor } from '../context/TailorContext';
import { canUseFeature } from '../engines/subscriptionEngine';
import { TRANSLATIONS } from '../lib/i18n';
import { optimizeImageForAnalysis } from '../lib/imageUtils';
import type { GarmentAnalysisResult, PatternParameters } from '../types/tailor';

interface UploadedRefImage {
  id: string;
  angle: string;
  mimeType: string;
  dataUrl: string;
  label: string;
}

const SAMPLE_REFERENCE_GARMENTS = [
  {
    id: 'sample-dress',
    label: 'Emerald Boat-Neck Midi Dress',
    angle: 'Front',
    src: '/src/assets/images/ref_tailored_dress_1796610147209.jpg',
  },
  {
    id: 'sample-jacket',
    label: 'Structured Charcoal Wool Blazer',
    angle: 'Front',
    src: '/src/assets/images/ref_structured_jacket_1796610147519.jpg',
  },
  {
    id: 'sample-trousers',
    label: 'High-Waist Pleated Linen Trousers',
    angle: 'Front',
    src: '/src/assets/images/ref_pleated_trousers_1796610148369.jpg',
  },
];

export function PhotoToPatternModule() {
  const {
    user,
    language,
    customers,
    activeCustomerId,
    setActiveCustomerId,
    activeParams,
    setActiveParams,
    setActiveModule,
    getAuthToken,
    signInGoogle,
    subscription,
    requireFeatureAccess,
    consumeAiCredit,
    openUpgradeModal,
  } = useTailor();

  const t = TRANSLATIONS[language];
  const [images, setImages] = useState<UploadedRefImage[]>([]);
  const [notes, setNotes] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [analysis, setAnalysis] = useState<GarmentAnalysisResult | null>(null);
  const [confirmations, setConfirmations] = useState<Record<string, string>>({});

  const handleFileUpload = async (files: FileList | null, angle = 'Front') => {
    if (!files) return;
    setErrorMsg('');
    const list = Array.from(files).slice(0, 4 - images.length);
    const loaded: UploadedRefImage[] = [];

    for (const file of list) {
      if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type.toLowerCase())) {
        setErrorMsg('Only JPG, JPEG, PNG, and WEBP images are supported.');
        continue;
      }
      const { dataUrl, mimeType } = await optimizeImageForAnalysis(file);
      loaded.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${file.name}`,
        angle,
        mimeType,
        dataUrl,
        label: file.name,
      });
    }
    setImages((prev) => [...prev, ...loaded].slice(0, 4));
  };

  const addSampleReference = async (sample: (typeof SAMPLE_REFERENCE_GARMENTS)[number]) => {
    setErrorMsg('');
    const resp = await fetch(sample.src);
    const blob = await resp.blob();
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(blob);
    });
    setImages((prev) =>
      [
        ...prev,
        {
          id: `${sample.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          angle: sample.angle,
          mimeType: blob.type || 'image/jpeg',
          dataUrl,
          label: sample.label,
        },
      ].slice(0, 4)
    );
  };

  const handleAnalyze = async () => {
    if (images.length === 0) return;
    if (!requireFeatureAccess('ai_photo_pattern')) return;
    setAnalyzing(true);
    setErrorMsg('');
    try {
      const token = await getAuthToken();
      const resp = await fetch('/api/ai/analyze-garment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          images: images.map((img) => ({
            mimeType: img.mimeType,
            data: img.dataUrl,
            angle: img.angle,
          })),
          notes,
          language,
        }),
      });
      const rawText = await resp.text();
      let data: GarmentAnalysisResult & { error?: string };
      try {
        data = JSON.parse(rawText) as GarmentAnalysisResult & { error?: string };
      } catch {
        throw new Error(resp.ok ? 'Invalid response from AI server.' : `Server returned status ${resp.status}. Please retry.`);
      }
      if (!resp.ok) throw new Error(data.error || 'Garment analysis failed. Please try again.');
      await consumeAiCredit();
      setAnalysis(data);
      const defaults: Record<string, string> = {};
      for (const item of data.uncertainOrHiddenDetails || []) {
        defaults[item.field] = item.defaultOption;
      }
      setConfirmations(defaults);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Garment analysis failed. Please try again.');
    } finally {
      setAnalyzing(false);
    }
  };

  const normalizeCategory = (raw?: string): PatternParameters['garmentCategory'] => {
    const v = (raw || '').toLowerCase().trim();
    if (v.includes('blazer') || v.includes('jacket')) return 'jacket';
    if (v.includes('suit')) return 'suit';
    if (v.includes('coat') || v.includes('trench') || v.includes('overcoat')) return 'coat';
    if (v.includes('trouser') || v.includes('pant') || v.includes('jean')) return 'trousers';
    if (v.includes('skirt')) return 'skirt';
    if (v.includes('shirt') || v.includes('blouse')) return 'shirt';
    if (v.includes('abaya') || v.includes('kaftan')) return 'abaya';
    if (v.includes('wedding') || v.includes('bridal') || v.includes('gown')) return 'wedding_dress';
    if (v.includes('habesha') || v.includes('traditional') || v.includes('kemis')) return 'traditional';
    if (v.includes('child') || v.includes('kid')) return 'childrens';
    if (v.includes('uniform')) return 'uniform';
    if (v.includes('dress')) return 'dress';
    return activeParams.garmentCategory;
  };

  const normalizeNeckline = (
    rawStyle: string | undefined,
    rawNeckDesc: string | undefined,
    rawCollarDesc: string | undefined,
    cat: PatternParameters['garmentCategory']
  ): PatternParameters['necklineStyle'] => {
    const joined = `${rawStyle || ''} ${rawNeckDesc || ''} ${rawCollarDesc || ''}`.toLowerCase();
    if (
      (cat === 'jacket' || cat === 'suit' || cat === 'coat') &&
      (joined.includes('lapel') || joined.includes('collar') || joined.includes('notch') || joined.includes('v'))
    ) {
      return 'collar';
    }
    if (joined.includes('mandarin') || joined.includes('stand')) return 'mandarin';
    if (joined.includes('collar') || joined.includes('lapel') || joined.includes('shirt')) return 'collar';
    if (joined.includes('sweetheart')) return 'sweetheart';
    if (joined.includes('boat') || joined.includes('bateau')) return 'boat';
    if (joined.includes('v_neck') || joined.includes('v-neck') || joined.includes('v neck')) return 'v_neck';
    if (joined.includes('crew') || joined.includes('round') || joined.includes('scoop') || joined.includes('jewel')) {
      return 'crew';
    }
    return activeParams.necklineStyle;
  };

  const normalizeSleeve = (raw?: string): PatternParameters['sleeveType'] => {
    const v = (raw || '').toLowerCase();
    if (v.includes('none') || v.includes('sleeveless') || v.includes('strap')) return 'none';
    if (v.includes('bell') || v.includes('flare')) return 'bell';
    if (v.includes('raglan')) return 'raglan';
    if (v.includes('three') || v.includes('3/4') || v.includes('elbow')) return 'three_quarter';
    if (v.includes('short') || v.includes('cap')) return 'short';
    if (v.includes('long') || v.includes('full')) return 'long';
    return activeParams.sleeveType;
  };

  const normalizePocket = (raw?: string): PatternParameters['pocketStyle'] => {
    const v = (raw || '').toLowerCase();
    if (v.includes('welt') || v.includes('flap') || v.includes('jetted')) return 'welt';
    if (v.includes('patch')) return 'patch';
    if (v.includes('side') || v.includes('seam') || v.includes('slash')) return 'side_seam';
    if (v.includes('none') || v.includes('no pocket')) return 'none';
    return activeParams.pocketStyle;
  };

  const normalizeClosure = (raw?: string): PatternParameters['closureType'] => {
    const v = (raw || '').toLowerCase();
    if (v.includes('button') || v.includes('breasted')) return 'buttons';
    if (v.includes('side')) return 'zipper_side';
    if (v.includes('zip')) return 'zipper_back';
    if (v.includes('wrap')) return 'wrap';
    if (v.includes('none') || v.includes('pullover') || v.includes('slip')) return 'none';
    return activeParams.closureType;
  };

  const buildParamsFromAnalysis = (): PatternParameters => {
    if (!analysis) return activeParams;
    const rp = analysis.recommendedPatternParams || ({} as PatternParameters);
    const cat = normalizeCategory(rp.garmentCategory || analysis.garmentType);
    const necklineStyle = normalizeNeckline(
      rp.necklineStyle,
      analysis.neckline,
      analysis.collar,
      cat
    );
    const rawNeckDepth = Number(rp.necklineDepthCm) || activeParams.necklineDepthCm;
    const safeNeckDepth =
      necklineStyle === 'collar' || necklineStyle === 'mandarin'
        ? Math.min(10, Math.max(6.5, rawNeckDepth > 13 ? 8 : rawNeckDepth))
        : Math.min(20, Math.max(4, rawNeckDepth));

    const next: PatternParameters = {
      ...activeParams,
      garmentCategory: cat,
      bustEaseCm: analysis.recommendedEaseCm?.bustEase ?? activeParams.bustEaseCm,
      waistEaseCm: analysis.recommendedEaseCm?.waistEase ?? activeParams.waistEaseCm,
      hipEaseCm: analysis.recommendedEaseCm?.hipEase ?? activeParams.hipEaseCm,
      necklineStyle,
      necklineDepthCm: safeNeckDepth,
      sleeveType: normalizeSleeve(rp.sleeveType || analysis.sleeveType),
      sleeveLengthCm: rp.sleeveLengthCm || activeParams.sleeveLengthCm,
      hemLengthCm: rp.hemLengthCm || activeParams.hemLengthCm,
      skirtFlareCm: rp.skirtFlareCm ?? activeParams.skirtFlareCm,
      dartIntakeCm: rp.dartIntakeCm ?? activeParams.dartIntakeCm,
      waistSuppressionCm: rp.waistSuppressionCm ?? activeParams.waistSuppressionCm,
      pleatsCount: rp.pleatsCount ?? activeParams.pleatsCount,
      pocketStyle: normalizePocket(rp.pocketStyle || analysis.pockets),
      closureType: normalizeClosure(rp.closureType || analysis.closures),
      buttonCount: rp.buttonCount ?? activeParams.buttonCount,
      unfoldOnFold: true,
    };

    for (const [field, val] of Object.entries(confirmations)) {
      const lowerField = field.toLowerCase();
      const lowerVal = val.toLowerCase();
      if (lowerField.includes('closure') || lowerField.includes('zip') || lowerField.includes('button')) {
        next.closureType = normalizeClosure(lowerVal);
      } else if (lowerField.includes('pocket')) {
        next.pocketStyle = normalizePocket(lowerVal);
      } else if (lowerField.includes('sleeve')) {
        next.sleeveType = normalizeSleeve(lowerVal);
      }
    }
    return next;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            {t.modules['photo-to-pattern']}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Upload front, back, or side garment photographs (JPG, PNG, WEBP). Gemini multimodal AI extracts construction details and routes confirmed measurements to the 2D CAD &amp; 3D studios.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openUpgradeModal()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-teal-500/30 bg-teal-500/10 px-3 py-1.5 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>
            {subscription.isPaidActive
              ? 'Unlimited Pro AI'
              : subscription.isTrialActive
              ? `${subscription.aiCredits} AI Credits Left`
              : 'Upgrade to Unlock AI'}
          </span>
        </button>
      </div>

      {user && !canUseFeature(subscription, 'ai_photo_pattern', true).allowed && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5 text-amber-800 dark:text-amber-200">
            <Lock className="h-4 w-4 shrink-0 text-amber-500" />
            <span>{canUseFeature(subscription, 'ai_photo_pattern', true).message}</span>
          </div>
          <button
            type="button"
            onClick={() => openUpgradeModal(canUseFeature(subscription, 'ai_photo_pattern', true).message)}
            className="inline-flex items-center gap-1.5 rounded-md bg-teal-600 px-3 py-1.5 font-semibold text-white hover:bg-teal-500 cursor-pointer"
          >
            <Crown className="h-3.5 w-3.5" />
            Upgrade to Pro
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Upload & Reference Selector */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
            <label className="flex flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 p-6 text-center cursor-pointer hover:border-teal-500 transition-colors">
              <ImagePlus className="w-7 h-7 text-teal-500 mb-2" />
              <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                Upload Garment Photos (up to 4)
              </span>
              <span className="text-xs text-zinc-500 mt-1">JPG, JPEG, PNG, WEBP</span>
              <input
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp"
                onChange={(e) => void handleFileUpload(e.target.files)}
                className="hidden"
              />
            </label>

            {images.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                {images.map((img, idx) => (
                  <div
                    key={img.id}
                    className="relative rounded border border-zinc-700 overflow-hidden bg-zinc-950"
                  >
                    <img
                      src={img.dataUrl}
                      alt={img.label}
                      className="w-full h-36 object-cover"
                    />
                    <div className="p-2 flex items-center justify-between gap-1 bg-zinc-900">
                      <select
                        value={img.angle}
                        onChange={(e) =>
                          setImages((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, angle: e.target.value } : it))
                          )
                        }
                        className="text-[11px] bg-zinc-800 text-zinc-200 rounded px-1.5 py-0.5"
                      >
                        <option value="Front">Front</option>
                        <option value="Back">Back</option>
                        <option value="Side">Side</option>
                        <option value="Detail">Detail</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-[11px] text-rose-400 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div>
              <label className="block text-xs text-zinc-500 mb-1">
                Tailoring Notes (optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Invisible back zipper, mid-calf length, medium-weight linen..."
                className="w-full px-3 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
            </div>

            {!user ? (
              <button
                type="button"
                onClick={() => void signInGoogle()}
                className="w-full py-2.5 text-xs font-medium rounded-md bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
              >
                {t.signInGoogle} to Analyze Garments
              </button>
            ) : (
              <button
                type="button"
                disabled={analyzing || images.length === 0}
                onClick={() => void handleAnalyze()}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs font-medium rounded-md bg-teal-600 text-white hover:bg-teal-500 disabled:opacity-40 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                {analyzing ? 'Analyzing Garment Structure...' : 'Analyze Garment with AI'}
              </button>
            )}

            {errorMsg && (
              <div className="rounded border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300 space-y-2">
                <p>{errorMsg}</p>
                <button
                  type="button"
                  disabled={analyzing || images.length === 0}
                  onClick={() => void handleAnalyze()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-rose-500/20 text-rose-200 hover:bg-rose-500/30 font-medium cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Retry Analysis
                </button>
              </div>
            )}
          </div>

          {/* Studio Reference Presets */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3">
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 block">
              Or Load Studio Reference Photograph
            </span>
            <div className="grid grid-cols-3 gap-2">
              {SAMPLE_REFERENCE_GARMENTS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => void addSampleReference(sample)}
                  className="text-left rounded border border-zinc-200 dark:border-zinc-800 overflow-hidden hover:border-teal-500 cursor-pointer"
                >
                  <img
                    src={sample.src}
                    alt={sample.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-24 object-cover"
                  />
                  <div className="p-1.5 text-[11px] font-medium truncate">{sample.label}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right AI Interpretation & Confirmation Pipeline */}
        <div className="lg:col-span-7 space-y-4">
          {!analysis ? (
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center space-y-2">
              <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                Awaiting Reference Photo Analysis
              </p>
              <p className="text-xs text-zinc-500 max-w-md mx-auto">
                Upload a garment photo or pick a studio sample on the left. The AI engine will separate observed details from hidden construction features and ask you to confirm before drafting.
              </p>
            </div>
          ) : (
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-5">
              {/* Honest Scale & Construction Disclaimer */}
              <div className="rounded border border-amber-500/40 bg-amber-500/10 p-3 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <p className="text-xs text-amber-200">
                  {analysis.accuracyDisclaimer ||
                    'A photograph cannot determine exact body measurements, hidden seam allowances, or true physical scale. Confirm missing details and pair with verified customer measurements below.'}
                </p>
              </div>

              {/* Detected Details */}
              <div className="space-y-2">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  1. Detected Garment Interpretation
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  {(analysis.detectedDetails || []).map((d, i) => (
                    <div
                      key={i}
                      className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-2.5"
                    >
                      <div className="text-[11px] text-zinc-500">
                        {d.label} · {d.source} ({d.confidence})
                      </div>
                      <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                        {d.value}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Uncertain / Hidden Details Confirmation */}
              {analysis.uncertainOrHiddenDetails?.length > 0 && (
                <div className="space-y-3 border-t border-zinc-200 dark:border-zinc-800 pt-4">
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    2. Confirm Uncertain or Hidden Construction Details
                  </h2>
                  <div className="space-y-2.5">
                    {analysis.uncertainOrHiddenDetails.map((item, itemIdx) => (
                      <div
                        key={`${item.field}-${itemIdx}`}
                        className="rounded border border-zinc-200 dark:border-zinc-800 p-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="max-w-md">
                          <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                            {item.question}
                          </div>
                          <div className="text-[11px] text-zinc-500 mt-0.5">{item.reason}</div>
                        </div>
                        <select
                          value={confirmations[item.field] || item.defaultOption}
                          onChange={(e) =>
                            setConfirmations((prev) => ({ ...prev, [item.field]: e.target.value }))
                          }
                          className="px-2.5 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                        >
                          {(item.options || [item.defaultOption]).map((opt, optIdx) => (
                            <option key={`${opt}-${optIdx}`} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Pair With Actual Measurements & Route to 2D/3D */}
              <div className="space-y-3 border-t border-zinc-200 dark:border-zinc-800 pt-4">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  3. Select Customer Measurements &amp; Generate Pattern
                </h2>
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={activeCustomerId || ''}
                    onChange={(e) => setActiveCustomerId(e.target.value || null)}
                    className="px-3 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  >
                    <option value="">Use Current Studio Measurements (Size {activeParams.baseSize})</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setActiveModule('measurements')}
                    className="text-xs font-medium text-teal-500 hover:underline cursor-pointer"
                  >
                    Edit Body Measurements
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveParams(buildParamsFromAnalysis(), true);
                      setActiveModule('pattern-2d');
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
                  >
                    <Scissors className="w-4 h-4" />
                    Generate Editable 2D Pattern
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveParams(buildParamsFromAnalysis(), true);
                      setActiveModule('studio-3d');
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-zinc-800 text-zinc-100 hover:bg-zinc-700 cursor-pointer"
                  >
                    <Layers className="w-4 h-4" />
                    Preview Directly in 3D Studio
                  </button>
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Ready for 2D &amp; 3D pipeline
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
