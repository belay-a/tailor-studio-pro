import { useState } from 'react';
import { FreeNumberInput } from '../components/FreeNumberInput';
import { useTailor } from '../context/TailorContext';
import { formatCategoryLabel, GARMENT_CATEGORIES } from '../lib/categories';
import { TRANSLATIONS } from '../lib/i18n';
import {
  deriveMeasurementsFromFourCore,
  deriveMeasurementsFromFourTrouserCore,
  deriveMeasurementsFromThreeSkirtCore,
} from '../lib/units';
import type { GarmentCategory, PatternParameters, SizeCode } from '../types/tailor';

export function NewDesignModule() {
  const {
    language,
    user,
    customers,
    activeProjectName,
    setActiveProjectName,
    activeCustomerId,
    setActiveCustomerId,
    activeMeasurements,
    setActiveMeasurements,
    activeParams,
    setActiveParams,
    activePieces,
    activeFabric,
    activeFabricColor,
    selectGarmentCategory,
    setActiveModule,
    createProject,
  } = useTailor();

  const t = TRANSLATIONS[language];
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const [customFields, setCustomFields] = useState<Array<{ key: string; label: string; valueCm: number }>>([
    { key: 'custom_len', label: 'Custom Length (ልዩ ቁመት)', valueCm: activeParams.hemLengthCm || 70 },
    { key: 'custom_chest', label: 'Custom Chest (ልዩ ደረት)', valueCm: activeMeasurements.bustChest || 90 },
    { key: 'custom_waist', label: 'Custom Waist (ልዩ ወገብ)', valueCm: activeMeasurements.waist || 74 },
  ]);
  const [newLabel, setNewLabel] = useState('');
  const [newVal, setNewVal] = useState('');
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editVal, setEditVal] = useState('');

  const handleAddCustomField = () => {
    const lbl = newLabel.trim();
    const val = Number(newVal);
    if (!lbl || !Number.isFinite(val) || val <= 0) return;
    const key = `custom_${Date.now()}`;
    const next = [...customFields, { key, label: lbl, valueCm: val }];
    setCustomFields(next);
    setNewLabel('');
    setNewVal('');
    setActiveMeasurements({
      ...activeMeasurements,
      [key]: val,
    });
    if (lbl.toLowerCase().includes('length') || lbl.toLowerCase().includes('ቁመት')) {
      updateParam('hemLengthCm', val);
    }
  };

  const handleUpdateCustomField = (key: string) => {
    const val = Number(editVal);
    if (!Number.isFinite(val) || val <= 0) return;
    const next = customFields.map((f) => (f.key === key ? { ...f, valueCm: val } : f));
    setCustomFields(next);
    setEditingKey(null);
    setEditVal('');
    setActiveMeasurements({
      ...activeMeasurements,
      [key]: val,
    });
    const target = customFields.find((f) => f.key === key);
    if (target && (target.label.toLowerCase().includes('length') || target.label.toLowerCase().includes('ቁመት'))) {
      updateParam('hemLengthCm', val);
    }
  };

  const handleDeleteCustomField = (key: string) => {
    const next = customFields.filter((f) => f.key !== key);
    setCustomFields(next);
    if (editingKey === key) setEditingKey(null);
  };

  const updateParam = <K extends keyof PatternParameters>(key: K, value: PatternParameters[K]) => {
    setActiveParams({ ...activeParams, [key]: value }, true);
  };

  const handleSelectCategory = (catId: GarmentCategory) => {
    selectGarmentCategory(catId);
  };

  const handleFourInputUpdate = (
    key: 'length' | 'bustChest' | 'waist' | 'shoulderWidth' | 'hip',
    val: number
  ) => {
    if (!Number.isFinite(val) || val <= 0) return;
    const len = key === 'length' ? val : activeParams.hemLengthCm;
    const chest = key === 'bustChest' ? val : activeMeasurements.bustChest;
    const waist = key === 'waist' ? val : activeMeasurements.waist;
    const shoulder = key === 'shoulderWidth' ? val : activeMeasurements.shoulderWidth;
    const hip = key === 'hip' ? val : activeMeasurements.hip;
    setActiveMeasurements(
      deriveMeasurementsFromFourCore(len, chest, waist, shoulder, activeMeasurements, hip)
    );
    if (key === 'length') {
      updateParam('hemLengthCm', len);
    }
  };

  const handleSkirtThreeInputUpdate = (
    key: 'length' | 'hip' | 'waist',
    val: number
  ) => {
    if (!Number.isFinite(val) || val <= 0) return;
    const len = key === 'length' ? val : activeParams.hemLengthCm;
    const hip = key === 'hip' ? val : activeMeasurements.hip;
    const waist = key === 'waist' ? val : activeMeasurements.waist;
    setActiveMeasurements(
      deriveMeasurementsFromThreeSkirtCore(len, hip, waist, activeMeasurements)
    );
    if (key === 'length') {
      updateParam('hemLengthCm', len);
    }
  };

  const handleTrouserFourInputUpdate = (
    key: 'length' | 'waist' | 'hip' | 'legOpening',
    val: number
  ) => {
    if (!Number.isFinite(val) || val <= 0) return;
    const len = key === 'length' ? val : activeParams.hemLengthCm;
    const waist = key === 'waist' ? val : activeMeasurements.waist;
    const hip = key === 'hip' ? val : activeMeasurements.hip;
    const legOpening = key === 'legOpening' ? val : activeMeasurements.ankle;
    setActiveMeasurements(
      deriveMeasurementsFromFourTrouserCore(len, waist, hip, legOpening, activeMeasurements)
    );
    if (key === 'length') {
      updateParam('hemLengthCm', len);
    }
  };

  const handleSaveProject = async () => {
    if (!user) return;
    setSaving(true);
    setSavedMsg('');
    try {
      const cust = customers.find((c) => c.id === activeCustomerId);
      await createProject({
        name: activeProjectName,
        customerId: activeCustomerId || '',
        customerName: cust?.name || 'Standard Block',
        garmentType: activeParams.garmentCategory,
        fabricName: activeFabric?.name || 'Studio Muslin',
        fabricColor: activeFabricColor,
        measurements: activeMeasurements,
        patternParams: activeParams,
        patternPieces: activePieces,
        status: 'pattern_ready',
      });
      setSavedMsg('Project, pattern geometry & measurements saved and synced.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            {t.modules['new-design']}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Configure garment block, ease allowances, closures, and construction parameters.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {user && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveProject()}
              className="px-4 py-2 text-xs font-medium rounded-md border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 hover:border-teal-500 cursor-pointer"
            >
              {saving ? 'Saving...' : t.save}
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveModule('pattern-2d')}
            className="px-4 py-2 text-xs font-medium rounded-md bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
          >
            {t.generatePattern}
          </button>
          <button
            type="button"
            onClick={() => setActiveModule('studio-3d')}
            className="px-4 py-2 text-xs font-medium rounded-md bg-zinc-800 text-zinc-100 hover:bg-zinc-700 cursor-pointer"
          >
            {t.sendTo3D}
          </button>
        </div>
      </div>

      {savedMsg && (
        <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-400">
          {savedMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Garment Category Selection */}
        <div className="lg:col-span-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-500 mb-1.5">
                Project Name
              </label>
              <input
                type="text"
                value={activeProjectName}
                onChange={(e) => setActiveProjectName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-500 mb-1.5">
                Customer Profile
              </label>
              <select
                value={activeCustomerId || ''}
                onChange={(e) => setActiveCustomerId(e.target.value || null)}
                className="w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              >
                <option value="">Standard Size Block ({activeParams.baseSize})</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-zinc-500 mb-2">
              Garment Category
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {GARMENT_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat.id)}
                  className={`px-3 py-2.5 rounded-md border text-left transition-colors cursor-pointer ${
                    activeParams.garmentCategory === cat.id
                      ? 'border-teal-500 bg-teal-500/10 text-teal-600 dark:text-teal-300'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600'
                  }`}
                >
                  <div className="text-xs font-semibold truncate">
                    {formatCategoryLabel(cat.id, { language })}
                  </div>
                  <div className="text-[11px] text-zinc-500">{cat.group}</div>
                </button>
              ))}
            </div>
          </div>

          {/* 3-Measure Skirt or 4-Measure Bodice Formula Quick Entry */}
          <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4 space-y-2.5">
            {activeParams.garmentCategory === 'skirt' ? (
              <>
                <span className="block text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  3-Measure Skirt Sloper Inputs (መሰረታዊ 3 የጉርድ ልኬቶች — cm)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Skirt Length (የጉርድ ቁመት)</label>
                    <FreeNumberInput
                      value={activeParams.hemLengthCm}
                      onChangeNumber={(n) => handleSkirtThreeInputUpdate('length', n)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Hip (ዳሌ ዙሪያ)</label>
                    <FreeNumberInput
                      value={activeMeasurements.hip}
                      onChangeNumber={(n) => handleSkirtThreeInputUpdate('hip', n)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Waist (ወገብ ዙሪያ)</label>
                    <FreeNumberInput
                      value={activeMeasurements.waist}
                      onChangeNumber={(n) => handleSkirtThreeInputUpdate('waist', n)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                </div>
              </>
            ) : activeParams.garmentCategory === 'trousers' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="block text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    4-Measure Trouser Inputs (መሰረታዊ 4 የሱሪ ልኬቶች — cm)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: 'Classic', fit: 'regular' as const, flare: 0, pleats: 0, leg: 38 },
                      { label: 'Slim', fit: 'tailored' as const, flare: 0, pleats: 0, leg: 32 },
                      { label: 'Wide Palazzo', fit: 'relaxed' as const, flare: 18, pleats: 0, leg: 54 },
                      { label: 'Pleated', fit: 'regular' as const, flare: 4, pleats: 2, leg: 40 },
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
                            setActiveMeasurements(
                              deriveMeasurementsFromFourTrouserCore(
                                activeParams.hemLengthCm,
                                activeMeasurements.waist,
                                activeMeasurements.hip,
                                st.leg,
                                activeMeasurements
                              )
                            );
                            setActiveParams(
                              {
                                ...activeParams,
                                fitEase: st.fit,
                                skirtFlareCm: st.flare,
                                pleatsCount: st.pleats,
                              },
                              true
                            );
                          }}
                          className={`px-2 py-0.5 text-[11px] font-medium rounded border cursor-pointer ${
                            active
                              ? 'border-teal-500 bg-teal-500/15 text-teal-400'
                              : 'border-zinc-300 dark:border-zinc-700 text-zinc-500'
                          }`}
                        >
                          {st.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Trouser Length (የሱሪ ቁመት)</label>
                    <FreeNumberInput
                      value={activeParams.hemLengthCm}
                      onChangeNumber={(n) => handleTrouserFourInputUpdate('length', n)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Waist (ወገብ ዙሪያ)</label>
                    <FreeNumberInput
                      value={activeMeasurements.waist}
                      onChangeNumber={(n) => handleTrouserFourInputUpdate('waist', n)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Hip (ዳሌ ዙሪያ)</label>
                    <FreeNumberInput
                      value={activeMeasurements.hip}
                      onChangeNumber={(n) => handleTrouserFourInputUpdate('hip', n)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Leg Opening (የእግር ማስገብያ)</label>
                    <FreeNumberInput
                      value={Number(activeMeasurements.ankle.toFixed(1))}
                      onChangeNumber={(n) => handleTrouserFourInputUpdate('legOpening', n)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-teal-500/40 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                </div>
              </>
            ) : ['dress', 'wedding_dress', 'traditional', 'abaya'].includes(activeParams.garmentCategory) ? (
              <>
                <span className="block text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Dress &amp; Gown Measure Inputs (የቀሚስ ልኬቶች — cm)
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Length (ቁመት)</label>
                    <FreeNumberInput
                      value={activeParams.hemLengthCm}
                      onChangeNumber={(n) => handleFourInputUpdate('length', n)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Chest/Bust (ደረት)</label>
                    <FreeNumberInput
                      value={activeMeasurements.bustChest}
                      onChangeNumber={(n) => handleFourInputUpdate('bustChest', n)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Hip (ዳሌ ዙሪያ)</label>
                    <FreeNumberInput
                      value={activeMeasurements.hip}
                      onChangeNumber={(n) => {
                        if (Number.isFinite(n) && n > 0) {
                          setActiveMeasurements({ ...activeMeasurements, hip: n });
                        }
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Waist (ወገብ ዙሪያ)</label>
                    <FreeNumberInput
                      value={activeMeasurements.waist}
                      onChangeNumber={(n) => handleFourInputUpdate('waist', n)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Across Shoulder (ትከሻ)</label>
                    <FreeNumberInput
                      value={activeMeasurements.shoulderWidth}
                      onChangeNumber={(n) => handleFourInputUpdate('shoulderWidth', n)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                </div>
              </>
            ) : activeParams.garmentCategory === 'custom' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="block text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Custom Garment Measurements &amp; Formulas (ልዩ ልብስ ልኬቶች እና ቀመሮች)
                  </span>
                  <span className="text-[11px] text-teal-400 font-mono">
                    {customFields.length} custom parameter(s) active
                  </span>
                </div>

                <div className="space-y-2.5 pt-2">
                  {customFields.map((field) => (
                    <div
                      key={field.key}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-2.5 text-xs"
                    >
                      <div className="font-medium text-zinc-800 dark:text-zinc-200">
                        {field.label}
                      </div>
                      <div className="flex items-center gap-2">
                        {editingKey === field.key ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              value={editVal}
                              onChange={(e) => setEditVal(e.target.value)}
                              className="w-20 px-2 py-1 text-xs font-mono rounded border border-teal-500 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                              placeholder="cm"
                            />
                            <button
                              type="button"
                              onClick={() => handleUpdateCustomField(field.key)}
                              className="px-2.5 py-1 text-xs font-medium rounded bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingKey(null)}
                              className="px-2 py-1 text-xs rounded bg-zinc-800 text-zinc-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className="font-mono tabular-nums text-teal-500 font-semibold">
                              {field.valueCm} cm
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingKey(field.key);
                                setEditVal(String(field.valueCm));
                              }}
                              className="px-2 py-1 text-[11px] rounded bg-zinc-800 text-zinc-300 hover:bg-zinc-700 cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomField(field.key)}
                              className="px-2 py-1 text-[11px] rounded bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                    <input
                      type="text"
                      placeholder="Measurement Name (e.g. High Hip)"
                      value={newLabel}
                      onChange={(e) => setNewLabel(e.target.value)}
                      className="px-3 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 flex-1 min-w-[160px]"
                    />
                    <input
                      type="number"
                      placeholder="Value (cm)"
                      value={newVal}
                      onChange={(e) => setNewVal(e.target.value)}
                      className="px-3 py-1.5 text-xs font-mono rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 w-24"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomField}
                      className="px-3 py-1.5 text-xs font-medium rounded bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
                    >
                      + Add Measurement
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <span className="block text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  4-Measure Master Sloper Inputs (መሰረታዊ 4 ልኬቶች — cm)
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Length (ቁመት)</label>
                    <FreeNumberInput
                      value={activeParams.hemLengthCm}
                      onChangeNumber={(n) => handleFourInputUpdate('length', n)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Chest/Bust (ደረት)</label>
                    <FreeNumberInput
                      value={activeMeasurements.bustChest}
                      onChangeNumber={(n) => handleFourInputUpdate('bustChest', n)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Waist (ወገብ)</label>
                    <FreeNumberInput
                      value={activeMeasurements.waist}
                      onChangeNumber={(n) => handleFourInputUpdate('waist', n)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-500 mb-1">Across Shoulder</label>
                    <FreeNumberInput
                      value={activeMeasurements.shoulderWidth}
                      onChangeNumber={(n) => handleFourInputUpdate('shoulderWidth', n)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Construction & Ease Parameters */}
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Pattern &amp; Wearing Ease Rules
          </h2>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-500 mb-1">Base Size</label>
              <select
                value={activeParams.baseSize}
                onChange={(e) => updateParam('baseSize', e.target.value as SizeCode)}
                className="w-full px-2.5 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              >
                {(['XS', 'S', 'M', 'L', 'XL', 'XXL', 'CUSTOM'] as SizeCode[]).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-zinc-500 mb-1">Fit Profile</label>
              <select
                value={activeParams.fitEase}
                onChange={(e) => {
                  const fit = e.target.value as PatternParameters['fitEase'];
                  const ease = fit === 'tailored' ? 3 : fit === 'relaxed' ? 12 : 6;
                  setActiveParams(
                    {
                      ...activeParams,
                      fitEase: fit,
                      bustEaseCm: ease,
                      waistEaseCm: Math.max(2, ease - 2),
                      hipEaseCm: ease,
                    },
                    true
                  );
                }}
                className="w-full px-2.5 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              >
                <option value="tailored">Tailored (+3 cm)</option>
                <option value="regular">Regular (+6 cm)</option>
                <option value="relaxed">Relaxed (+12 cm)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-500 mb-1">Neckline</label>
              <select
                value={activeParams.necklineStyle}
                onChange={(e) =>
                  updateParam('necklineStyle', e.target.value as PatternParameters['necklineStyle'])
                }
                className="w-full px-2.5 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              >
                <option value="crew">Crew</option>
                <option value="v_neck">V-Neck</option>
                <option value="boat">Boat</option>
                <option value="collar">Classic Collar</option>
                <option value="mandarin">Mandarin</option>
                <option value="sweetheart">Sweetheart</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-zinc-500 mb-1">Sleeve Type</label>
              <select
                value={activeParams.sleeveType}
                onChange={(e) =>
                  updateParam('sleeveType', e.target.value as PatternParameters['sleeveType'])
                }
                className="w-full px-2.5 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              >
                <option value="none">Sleeveless</option>
                <option value="short">Short</option>
                <option value="three_quarter">3/4 Length</option>
                <option value="long">Long</option>
                <option value="bell">Bell Sleeve</option>
              </select>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-zinc-500">Garment Length</span>
                <span className="font-mono tabular-nums">{activeParams.hemLengthCm} cm</span>
              </div>
              <input
                type="range"
                min={25}
                max={175}
                value={Math.max(25, Math.min(175, activeParams.hemLengthCm))}
                onChange={(e) => updateParam('hemLengthCm', Number(e.target.value))}
                className="w-full accent-teal-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-zinc-500">Skirt / Hem Flare</span>
                <span className="font-mono tabular-nums">{activeParams.skirtFlareCm} cm</span>
              </div>
              <input
                type="range"
                min={0}
                max={35}
                value={activeParams.skirtFlareCm}
                onChange={(e) => updateParam('skirtFlareCm', Number(e.target.value))}
                className="w-full accent-teal-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-zinc-500">Seam Allowance</span>
                <span className="font-mono tabular-nums">{activeParams.seamAllowanceCm} cm</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={3}
                step={0.25}
                value={activeParams.seamAllowanceCm}
                onChange={(e) => updateParam('seamAllowanceCm', Number(e.target.value))}
                className="w-full accent-teal-500"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
