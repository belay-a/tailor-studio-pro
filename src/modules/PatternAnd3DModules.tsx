import { useEffect, useMemo, useState } from 'react';
import { Check, Download, FileText, FolderPlus, Layers, Link2, Save, Search, Trash2 } from 'lucide-react';
import { ActivePatternBar } from '../components/ActivePatternBar';
import { FabricSwatchLibraryPanel } from '../components/FabricSwatchLibraryPanel';
import { FreeNumberInput } from '../components/FreeNumberInput';
import { Garment3DViewport } from '../components/Garment3DViewport';
import { Pattern2DCadCanvas } from '../components/Pattern2DCadCanvas';
import { BUILTIN_FABRIC_CATALOG, useTailor } from '../context/TailorContext';
import {
  buildSavedPatternJsonPayload,
  resolveSavedPatternExportData,
} from '../engines/collectionAndOrderUtils';
import {
  exportPatternDXF,
  exportPatternJSON,
  exportPatternPDF,
  exportPatternSVG,
} from '../engines/exportEngine';
import {
  CHILDRENS_GRADING_TABLE,
  gradePatternPieces,
  STANDARD_GRADING_TABLE,
} from '../engines/gradingEngine';
import { DEFAULT_PATTERN_PARAMS } from '../engines/patternEngine';
import { exportTechPackPDF } from '../engines/techPackEngine';
import {
  formatCategoryLabel,
  GARMENT_CATEGORIES,
  getCategoryMeta,
} from '../lib/categories';
import { TRANSLATIONS } from '../lib/i18n';
import {
  deriveMeasurementsFromFourCore,
  deriveMeasurementsFromFourTrouserCore,
  deriveMeasurementsFromThreeSkirtCore,
} from '../lib/units';
import type { BodyMeasurements, GarmentCategory, SavedPattern } from '../types/tailor';

export function Pattern2DStudioModule() {
  const {
    user,
    language,
    activeProjectName,
    activeMeasurements,
    setActiveMeasurements,
    activeParams,
    setActiveParams,
    activePieces,
    setActivePieces,
    undoDesign,
    redoDesign,
    canUndo,
    canRedo,
    savePatternToCollection,
    setActiveModule,
    activeProjectId,
    projects,
    updateProject,
    assignCurrentPatternToProject,
    activeFabric,
    activeFabricColor,
    userProfile,
    selectGarmentCategory,
    saveActiveProjectChanges,
  } = useTailor();

  const t = TRANSLATIONS[language];
  const [patternName, setPatternName] = useState(activeProjectName);
  const [assignTargetProjectId, setAssignTargetProjectId] = useState('');
  const [showFabricLibrary, setShowFabricLibrary] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    setPatternName(activeProjectName);
  }, [activeProjectName]);

  const editableProjects = useMemo(
    () =>
      projects.filter(
        (p) => p.status !== 'completed' || user?.email === 'belayalemayehu68@gmail.com'
      ),
    [projects, user?.email]
  );

  useEffect(() => {
    if (activeProjectId && editableProjects.some((p) => p.id === activeProjectId)) {
      setAssignTargetProjectId(activeProjectId);
    } else if (!assignTargetProjectId && editableProjects.length > 0) {
      setAssignTargetProjectId(editableProjects[0].id);
    }
  }, [activeProjectId, editableProjects, assignTargetProjectId]);

  const handleFourMeasureChange = (
    key: 'length' | 'bustChest' | 'waist' | 'shoulderWidth' | 'hip',
    val: number
  ) => {
    if (!Number.isFinite(val) || val <= 0) return;
    const len = key === 'length' ? val : activeParams.hemLengthCm;
    const chest = key === 'bustChest' ? val : activeMeasurements.bustChest;
    const waist = key === 'waist' ? val : activeMeasurements.waist;
    const shoulder = key === 'shoulderWidth' ? val : activeMeasurements.shoulderWidth;
    const hip = key === 'hip' ? val : activeMeasurements.hip;
    const derived = deriveMeasurementsFromFourCore(
      len,
      chest,
      waist,
      shoulder,
      activeMeasurements,
      hip
    );
    setActiveMeasurements(derived);
    if (key === 'length') {
      setActiveParams({ ...activeParams, hemLengthCm: len }, true);
    }
  };

  const handleThreeSkirtChange = (key: 'length' | 'hip' | 'waist', val: number) => {
    if (!Number.isFinite(val) || val <= 0) return;
    const len = key === 'length' ? val : activeParams.hemLengthCm;
    const hip = key === 'hip' ? val : activeMeasurements.hip;
    const waist = key === 'waist' ? val : activeMeasurements.waist;
    const derived = deriveMeasurementsFromThreeSkirtCore(len, hip, waist, activeMeasurements);
    setActiveMeasurements(derived);
    if (key === 'length') {
      setActiveParams({ ...activeParams, hemLengthCm: len }, true);
    }
  };

  const handleFourTrouserChange = (
    key: 'length' | 'waist' | 'hip' | 'legOpening',
    val: number
  ) => {
    if (!Number.isFinite(val) || val <= 0) return;
    const len = key === 'length' ? val : activeParams.hemLengthCm;
    const waist = key === 'waist' ? val : activeMeasurements.waist;
    const hip = key === 'hip' ? val : activeMeasurements.hip;
    const legOpening = key === 'legOpening' ? val : activeMeasurements.ankle;
    const derived = deriveMeasurementsFromFourTrouserCore(
      len,
      waist,
      hip,
      legOpening,
      activeMeasurements
    );
    setActiveMeasurements(derived);
    if (key === 'length') {
      setActiveParams({ ...activeParams, hemLengthCm: len }, true);
    }
  };

  const handleSaveCollection = async () => {
    await savePatternToCollection(patternName);
    if (activeProjectId) {
      await updateProject(activeProjectId, {
        name: patternName || activeProjectName,
        patternParams: activeParams,
        patternPieces: activePieces,
        measurements: activeMeasurements,
        garmentType: activeParams.garmentCategory,
        fabricName: activeFabric?.name || 'Studio Muslin',
        fabricColor: activeFabricColor,
      });
    } else {
      await saveActiveProjectChanges();
    }
    setMsg('Pattern block & custom geometry saved across workspace.');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            {t.modules['pattern-2d']}
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Drag vertices, add/remove points, mirror, rotate, scale, validate seam lengths, and export true 1:1 patterns.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Garment category"
            value={activeParams.garmentCategory}
            onChange={(e) => selectGarmentCategory(e.target.value as GarmentCategory)}
            className="px-2.5 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
          >
            {GARMENT_CATEGORIES.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {formatCategoryLabel(cat.id, { language })}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={patternName}
            onChange={(e) => setPatternName(e.target.value)}
            placeholder="Pattern name"
            className="px-2.5 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 w-44"
          />

          {user && (
            <button
              type="button"
              onClick={() => void handleSaveCollection()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-zinc-800 text-zinc-100 hover:bg-zinc-700 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" /> Save Block
            </button>
          )}

          {user && editableProjects.length > 0 && (
            <div className="inline-flex items-center gap-1">
              <select
                aria-label="Assign active block to project"
                value={assignTargetProjectId}
                onChange={(e) => setAssignTargetProjectId(e.target.value)}
                className="px-2 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 max-w-[165px]"
              >
                {editableProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={async () => {
                  if (!assignTargetProjectId) return;
                  const ok = await assignCurrentPatternToProject(assignTargetProjectId);
                  if (ok) {
                    const target = editableProjects.find((p) => p.id === assignTargetProjectId);
                    setMsg(
                      `Assigned ${formatCategoryLabel(activeParams.garmentCategory)} pattern to project "${target?.name || ''}".`
                    );
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-teal-500/50 text-teal-600 dark:text-teal-300 hover:bg-teal-500/10 cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" /> Assign
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowFabricLibrary((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-amber-600 text-white hover:bg-amber-500 cursor-pointer"
          >
            Fabric Swatches
          </button>

          <button
            type="button"
            onClick={() => setActiveModule('studio-3d')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" /> {t.sendTo3D}
          </button>
        </div>
      </div>

      {showFabricLibrary && (
        <div className="mb-4">
          <FabricSwatchLibraryPanel onClose={() => setShowFabricLibrary(false)} />
        </div>
      )}

      <ActivePatternBar showCategorySwitcher={false} />

      {/* Live 3-Measure Skirt or 4-Measure Shirt Measurement Bar */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3 flex flex-wrap items-center gap-4">
        {activeParams.garmentCategory === 'skirt' ? (
          <>
            <span className="text-xs font-semibold text-teal-500">
              3-Measure Skirt Sloper (የጉርድ ቀመር):
            </span>
            <label className="flex items-center gap-1.5 text-xs text-zinc-500">
              Skirt Length (የጉርድ ቁመት)
              <FreeNumberInput
                value={activeParams.hemLengthCm}
                onChangeNumber={(n) => handleThreeSkirtChange('length', n)}
                className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-zinc-500">
              Hip (ዳሌ)
              <FreeNumberInput
                value={activeMeasurements.hip}
                onChangeNumber={(n) => handleThreeSkirtChange('hip', n)}
                className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-zinc-500">
              Waist (ወገብ)
              <FreeNumberInput
                value={activeMeasurements.waist}
                onChangeNumber={(n) => handleThreeSkirtChange('waist', n)}
                className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              />
            </label>
          </>
        ) : activeParams.garmentCategory === 'trousers' ? (
          <>
            <span className="text-xs font-semibold text-teal-500">
              4-Measure Trouser Sloper (የሱሪ ቀመር):
            </span>
            <label className="flex items-center gap-1.5 text-xs text-zinc-500">
              Length (የሱሪ ቁመት)
              <FreeNumberInput
                value={activeParams.hemLengthCm}
                onChangeNumber={(n) => handleFourTrouserChange('length', n)}
                className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-zinc-500">
              Waist (ወገብ)
              <FreeNumberInput
                value={activeMeasurements.waist}
                onChangeNumber={(n) => handleFourTrouserChange('waist', n)}
                className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-zinc-500">
              Hip (ዳሌ)
              <FreeNumberInput
                value={activeMeasurements.hip}
                onChangeNumber={(n) => handleFourTrouserChange('hip', n)}
                className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-zinc-500">
              Leg Opening (እግር ማስገብያ)
              <FreeNumberInput
                value={Number(activeMeasurements.ankle.toFixed(1))}
                onChangeNumber={(n) => handleFourTrouserChange('legOpening', n)}
                className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded border border-teal-500/40 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              />
            </label>
          </>
        ) : (
          <>
            <span className="text-xs font-semibold text-teal-500">
              4-Measure Live Sloper (ቀመር):
            </span>
            <label className="flex items-center gap-1.5 text-xs text-zinc-500">
              Length (ቁመት)
              <FreeNumberInput
                value={activeParams.hemLengthCm}
                onChangeNumber={(n) => handleFourMeasureChange('length', n)}
                className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-zinc-500">
              Chest (ደረት)
              <FreeNumberInput
                value={activeMeasurements.bustChest}
                onChangeNumber={(n) => handleFourMeasureChange('bustChest', n)}
                className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-zinc-500">
              Waist (ወገብ)
              <FreeNumberInput
                value={activeMeasurements.waist}
                onChangeNumber={(n) => handleFourMeasureChange('waist', n)}
                className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-zinc-500">
              Across Shoulder
              <FreeNumberInput
                value={activeMeasurements.shoulderWidth}
                onChangeNumber={(n) => handleFourMeasureChange('shoulderWidth', n)}
                className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              />
            </label>
            {(activeParams.garmentCategory === 'dress' ||
              activeParams.garmentCategory === 'wedding_dress' ||
              activeParams.garmentCategory === 'traditional' ||
              activeParams.garmentCategory === 'abaya' ||
              activeParams.garmentCategory === 'coat') && (
              <label className="flex items-center gap-1.5 text-xs text-zinc-500">
                Hip (ዳሌ)
                <FreeNumberInput
                  value={activeMeasurements.hip}
                  onChangeNumber={(n) => handleFourMeasureChange('hip', n)}
                  className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded border border-teal-500/40 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                />
              </label>
            )}
          </>
        )}
        {(activeParams.garmentCategory === 'skirt' ||
          activeParams.garmentCategory === 'dress' ||
          activeParams.garmentCategory === 'wedding_dress' ||
          activeParams.garmentCategory === 'traditional' ||
          activeParams.garmentCategory === 'abaya') && (
          <div className="flex flex-wrap items-center gap-1.5 ml-auto">
            {[
              { label: 'Straight', flare: 0, pleats: 0 },
              { label: 'A-Line', flare: 12, pleats: 0 },
              { label: 'Flared', flare: 24, pleats: 0 },
              { label: 'Pleated', flare: 14, pleats: 8 },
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
                      { ...activeParams, skirtFlareCm: st.flare, pleatsCount: st.pleats },
                      true
                    )
                  }
                  className={`px-2 py-1 text-[11px] font-medium rounded border cursor-pointer ${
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
        )}
        {activeParams.garmentCategory === 'trousers' && (
          <div className="flex flex-wrap items-center gap-1.5 ml-auto">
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
                  className={`px-2 py-1 text-[11px] font-medium rounded border cursor-pointer ${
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
        )}
      </div>

      {msg && (
        <div className="rounded border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400">
          {msg}
        </div>
      )}

      <Pattern2DCadCanvas
        pieces={activePieces}
        onChangePieces={setActivePieces}
        onUndo={undoDesign}
        onRedo={redoDesign}
        canUndo={canUndo}
        canRedo={canRedo}
        measurements={activeMeasurements}
        params={activeParams}
        projectName={activeProjectName}
        fabric={activeFabric}
        fabricColor={activeFabricColor}
        workshopName={userProfile?.workshopName}
      />
    </div>
  );
}

export function Studio3DModule() {
  const {
    language,
    activeMeasurements,
    activePieces,
    activeParams,
    activeFabric,
    setActiveFabric,
    activeFabricColor,
    setActiveFabricColor,
    activeProjectName,
    fabrics,
    setActiveModule,
    selectGarmentCategory,
    userProfile,
    requireFeatureAccess,
  } = useTailor();

  const t = TRANSLATIONS[language];
  const [showFabricLibrary, setShowFabricLibrary] = useState(false);
  const allFabrics = [
    ...fabrics,
    ...BUILTIN_FABRIC_CATALOG.map((f, idx) => ({ ...f, id: `builtin-${idx}`, ownerId: 'catalog' })),
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            {t.modules['studio-3d']}
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Realistic Female &amp; Male 3D human model and tailored garment simulation generated directly from your 2D pattern geometry and measurements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeFabric?.id || ''}
            onChange={(e) => {
              const found = allFabrics.find((f) => f.id === e.target.value) || null;
              setActiveFabric(found);
              if (found) setActiveFabricColor(found.color);
            }}
            className="px-3 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
          >
            {allFabrics.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.category}, {f.weightGsm} gsm)
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowFabricLibrary((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-amber-600 text-white hover:bg-amber-500 cursor-pointer"
          >
            Fabric Swatches
          </button>

          <button
            type="button"
            onClick={() => {
              if (!requireFeatureAccess('export_3d')) return;
              exportTechPackPDF({
                projectName: activeProjectName,
                workshopName: userProfile?.workshopName,
                measurements: activeMeasurements,
                pieces: activePieces,
                params: activeParams,
                fabric: activeFabric,
                fabricColor: activeFabricColor,
              });
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            Tech Pack PDF
          </button>

          <button
            type="button"
            onClick={() => setActiveModule('pattern-2d')}
            className="px-3 py-1.5 text-xs font-medium rounded bg-zinc-800 text-zinc-100 hover:bg-zinc-700 cursor-pointer"
          >
            Edit 2D Pattern
          </button>
        </div>
      </div>

      {showFabricLibrary && (
        <div className="mb-4">
          <FabricSwatchLibraryPanel onClose={() => setShowFabricLibrary(false)} />
        </div>
      )}

      <ActivePatternBar />

      {/* Category Preview Strip synced with 2D Pattern Blocks */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 px-3 py-2 flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mr-1">
          Pattern Category:
        </span>
        {GARMENT_CATEGORIES.map((cat) => {
          const isActive = activeParams.garmentCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => selectGarmentCategory(cat.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded border cursor-pointer transition-colors ${
                isActive
                  ? 'bg-teal-600 text-white border-teal-500'
                  : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-teal-500/60'
              }`}
            >
              {formatCategoryLabel(cat.id, { short: true, language })}
            </button>
          );
        })}
      </div>

      <Garment3DViewport
        measurements={activeMeasurements}
        pieces={activePieces}
        params={activeParams}
        fabric={activeFabric}
        fabricColor={activeFabricColor}
        onColorChange={setActiveFabricColor}
        projectName={activeProjectName}
        onBeforeExport={() => requireFeatureAccess('export_3d')}
      />
    </div>
  );
}

export function SizeGradingModule() {
  const {
    language,
    activePieces,
    activeParams,
    activeMeasurements,
    activeFabric,
    activeFabricColor,
    activeProjectName,
    userProfile,
    requireFeatureAccess,
  } = useTailor();
  const t = TRANSLATIONS[language];
  const [gradeSystem, setGradeSystem] = useState<'adult' | 'childrens' | 'custom'>('adult');
  const [selectedSizes, setSelectedSizes] = useState<string[]>(['XS', 'S', 'M', 'L', 'XL']);
  const [customBustStep, setCustomBustStep] = useState(5);
  const [customLenStep, setCustomLenStep] = useState(1.5);
  const [previewPieceIdx, setPreviewPieceIdx] = useState(0);

  const safePieceIdx = Math.min(previewPieceIdx, Math.max(0, activePieces.length - 1));

  const gradedSets =
    gradeSystem === 'childrens'
      ? CHILDRENS_GRADING_TABLE.map((row) =>
          gradePatternPieces(activePieces, row.bustDeltaCm, row.lengthDeltaCm, row.label)
        )
      : gradeSystem === 'custom'
        ? [-2, -1, 0, 1, 2].map((step) =>
            gradePatternPieces(
              activePieces,
              step * customBustStep,
              step * customLenStep,
              `Custom ${step >= 0 ? `+${step}` : step}`
            )
          )
        : STANDARD_GRADING_TABLE.filter((row) => selectedSizes.includes(row.size)).map((row) =>
            gradePatternPieces(
              activePieces,
              row.bustDeltaCm,
              row.lengthDeltaCm,
              `${row.size} (EU ${row.euSize} / UK ${row.ukSize} / US ${row.usSize})`
            )
          );

  const dynamicViewBox = useMemo(() => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const set of gradedSets) {
      const p = set.pieces[safePieceIdx];
      if (!p) continue;
      for (const pt of p.points) {
        minX = Math.min(minX, pt.x);
        minY = Math.min(minY, pt.y);
        maxX = Math.max(maxX, pt.x);
        maxY = Math.max(maxY, pt.y);
      }
    }
    if (!Number.isFinite(minX)) return '-10 -10 75 130';
    const pad = 8;
    const w = Math.max(20, maxX - minX + pad * 2);
    const h = Math.max(20, maxY - minY + pad * 2);
    return `${(minX - pad).toFixed(1)} ${(minY - pad).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`;
  }, [gradedSets, safePieceIdx]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            {t.modules['size-grading']}
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Multi-size nested pattern grading from base size {activeParams.baseSize} across international and custom rule tables.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 rounded-md bg-zinc-200 dark:bg-zinc-800">
            {(['adult', 'childrens', 'custom'] as const).map((sys) => (
              <button
                key={sys}
                type="button"
                onClick={() => setGradeSystem(sys)}
                className={`px-3 py-1 text-xs font-medium rounded capitalize cursor-pointer ${
                  gradeSystem === sys
                    ? 'bg-white dark:bg-zinc-950 text-teal-500 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {sys === 'adult' ? 'Adult XS–XXL' : sys === 'childrens' ? "Children's" : 'Custom Rules'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (!requireFeatureAccess('export_grading')) return;
              exportTechPackPDF({
                projectName: activeProjectName,
                workshopName: userProfile?.workshopName,
                measurements: activeMeasurements,
                pieces: activePieces,
                params: activeParams,
                fabric: activeFabric,
                fabricColor: activeFabricColor,
                gradeSystem: gradeSystem === 'childrens' ? 'childrens' : 'adult',
              });
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            Export Tech Pack PDF
          </button>
        </div>
      </div>

      <ActivePatternBar />

      {gradeSystem === 'adult' && (
        <div className="flex flex-wrap items-center gap-2">
          {STANDARD_GRADING_TABLE.map((row) => {
            const active = selectedSizes.includes(row.size);
            return (
              <button
                key={row.size}
                type="button"
                onClick={() =>
                  setSelectedSizes((prev) =>
                    active && prev.length > 1
                      ? prev.filter((s) => s !== row.size)
                      : active
                        ? prev
                        : [...prev, row.size]
                  )
                }
                className={`px-3 py-1.5 text-xs font-medium rounded border cursor-pointer ${
                  active
                    ? 'border-teal-500 bg-teal-500/15 text-teal-400'
                    : 'border-zinc-700 text-zinc-400'
                }`}
              >
                {row.size} · EU {row.euSize}
              </button>
            );
          })}
        </div>
      )}

      {gradeSystem === 'custom' && (
        <div className="flex flex-wrap items-center gap-4 rounded-lg border border-zinc-800 bg-zinc-900 p-4">
          <label className="text-xs text-zinc-400 flex items-center gap-2">
            Bust/Chest Grade Increment (cm):
            <FreeNumberInput
              step="0.5"
              allowZero
              minValid={0}
              value={customBustStep}
              onChangeNumber={(n) => setCustomBustStep(n)}
              className="w-20 px-2 py-1 rounded border border-zinc-700 bg-zinc-950 font-mono text-zinc-100"
            />
          </label>
          <label className="text-xs text-zinc-400 flex items-center gap-2">
            Length Grade Increment (cm):
            <FreeNumberInput
              step="0.5"
              allowZero
              minValid={0}
              value={customLenStep}
              onChangeNumber={(n) => setCustomLenStep(n)}
              className="w-20 px-2 py-1 rounded border border-zinc-700 bg-zinc-950 font-mono text-zinc-100"
            />
          </label>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Nested Overlay SVG Preview */}
        <div className="lg:col-span-5 rounded-lg border border-zinc-800 bg-[#0d1014] p-4 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
            <select
              aria-label="Select pattern piece for nested grading preview"
              value={safePieceIdx}
              onChange={(e) => setPreviewPieceIdx(Number(e.target.value))}
              className="px-2 py-1 rounded border border-zinc-700 bg-zinc-950 text-zinc-200 text-xs"
            >
              {activePieces.map((piece, idx) => (
                <option key={piece.id} value={idx}>
                  {piece.code} — {piece.name}
                </option>
              ))}
            </select>
            <span className="font-mono">{gradedSets.length} sizes</span>
          </div>
          <svg viewBox={dynamicViewBox} className="w-full h-[380px]">
            {gradedSets.map((set, idx) => {
              const p = set.pieces[safePieceIdx];
              if (!p) return null;
              const pts = p.points.map((pt) => `${pt.x},${pt.y}`).join(' ');
              const colors = ['#38bdf8', '#2dd4bf', '#10b981', '#f59e0b', '#fb7185', '#a78bfa'];
              return (
                <polygon
                  key={set.sizeLabel}
                  points={pts}
                  fill="none"
                  stroke={colors[idx % colors.length]}
                  strokeWidth="0.65"
                />
              );
            })}
          </svg>
        </div>

        {/* Grade Differences Table */}
        <div className="lg:col-span-7 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 text-left">
                <th className="py-2 pr-4">Size / Standard</th>
                <th className="py-2 pr-4">Quarter-Width Δ</th>
                <th className="py-2 pr-4">Length Δ</th>
                <th className="py-2 text-right">Total Piece Area</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {gradedSets.map((g) => (
                <tr key={g.sizeLabel}>
                  <td className="py-2.5 pr-4 font-medium">{g.sizeLabel}</td>
                  <td className="py-2.5 pr-4 font-mono tabular-nums text-teal-500">
                    {g.widthDeltaCm >= 0 ? `+${g.widthDeltaCm}` : g.widthDeltaCm} cm
                  </td>
                  <td className="py-2.5 pr-4 font-mono tabular-nums">
                    {g.lengthDeltaCm >= 0 ? `+${g.lengthDeltaCm}` : g.lengthDeltaCm} cm
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums">
                    {(g.totalAreaCm2 / 10000).toFixed(2)} m²
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function PatternCollectionCard({
  pat,
  language,
  fallbackMeasurements,
  editableProjects,
  selectedProjectId,
  assignedMessage,
  onSelectProject,
  onAssignToProject,
  onCreateProjectFromPattern,
  onUpdateCategory,
  onLoad,
  onDelete,
}: {
  pat: SavedPattern;
  language: ReturnType<typeof useTailor>['language'];
  fallbackMeasurements: BodyMeasurements;
  editableProjects: ReturnType<typeof useTailor>['projects'];
  selectedProjectId: string;
  assignedMessage?: string;
  onSelectProject: (projectId: string) => void;
  onAssignToProject: () => void;
  onCreateProjectFromPattern: () => void;
  onUpdateCategory: (cat: GarmentCategory) => void;
  onLoad: (
    moduleId: 'pattern-2d' | 'studio-3d' | 'fabric-calculator' | 'size-grading'
  ) => void;
  onDelete: () => void;
}) {
  const handleExport = (format: 'svg' | 'dxf' | 'pdf' | 'json') => {
    const { params, measurements, pieces } = resolveSavedPatternExportData(
      pat,
      fallbackMeasurements
    );
    if (format === 'svg') {
      exportPatternSVG(pieces, pat.name, params);
      return;
    }
    if (format === 'dxf') {
      exportPatternDXF(pieces, pat.name);
      return;
    }
    if (format === 'pdf') {
      exportPatternPDF(pieces, pat.name, params, 'A4_FIT', measurements);
      return;
    }
    exportPatternJSON(pat.name, buildSavedPatternJsonPayload(pat, fallbackMeasurements));
  };

  return (
    <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3 flex flex-col justify-between">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {pat.name}
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
              {formatCategoryLabel(pat.garmentType, { language })} · Base {pat.baseSize} ·{' '}
              {pat.pieceCount} pcs
            </p>
          </div>
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-rose-500 hover:border-rose-500/60 cursor-pointer shrink-0 transition-colors"
            aria-label={`Delete ${pat.name}`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>
        </div>

        {/* Category Organization */}
        <div className="flex items-center justify-between gap-2 text-xs">
          <label
            htmlFor={`pat-cat-${pat.id}`}
            className="text-zinc-500 shrink-0"
          >
            Category
          </label>
          <select
            id={`pat-cat-${pat.id}`}
            aria-label={`Change category for ${pat.name}`}
            value={pat.garmentType}
            onChange={(e) => onUpdateCategory(e.target.value as GarmentCategory)}
            className="px-2 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 max-w-[190px]"
          >
            {GARMENT_CATEGORIES.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {formatCategoryLabel(cat.id, { language })}
              </option>
            ))}
          </select>
        </div>

        {/* Export / Download for this pattern */}
        <div className="pt-2.5 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-500">
            <Download className="w-3 h-3 text-teal-500" />
            <span>Export / Download</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => handleExport('svg')}
              aria-label={`Export ${pat.name} as SVG`}
              className="py-1 text-[11px] font-medium rounded border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-teal-500 hover:text-teal-500 cursor-pointer"
            >
              SVG
            </button>
            <button
              type="button"
              onClick={() => handleExport('dxf')}
              aria-label={`Export ${pat.name} as DXF`}
              className="py-1 text-[11px] font-medium rounded border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-teal-500 hover:text-teal-500 cursor-pointer"
            >
              DXF
            </button>
            <button
              type="button"
              onClick={() => handleExport('pdf')}
              aria-label={`Export ${pat.name} as A4 PDF`}
              title="Download scaled A4 PDF with pattern & measurements"
              className="py-1 text-[11px] font-medium rounded border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-teal-500 hover:text-teal-500 cursor-pointer whitespace-nowrap"
            >
              A4 PDF
            </button>
            <button
              type="button"
              onClick={() => handleExport('json')}
              aria-label={`Download ${pat.name} as JSON`}
              className="py-1 text-[11px] font-medium rounded border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-teal-500 hover:text-teal-500 cursor-pointer"
            >
              JSON
            </button>
          </div>
        </div>

        {/* Assign to Existing or New Project */}
        <div className="pt-2.5 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-zinc-500">Assign to Project</span>
            <button
              type="button"
              onClick={onCreateProjectFromPattern}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
            >
              <FolderPlus className="w-3 h-3" /> New Project
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <select
              aria-label={`Select project to assign ${pat.name}`}
              value={selectedProjectId}
              onChange={(e) => onSelectProject(e.target.value)}
              disabled={editableProjects.length === 0}
              className="flex-1 min-w-0 px-2 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 disabled:opacity-50"
            >
              {editableProjects.length === 0 ? (
                <option value="">No editable projects</option>
              ) : (
                editableProjects.map((proj) => (
                  <option key={proj.id} value={proj.id}>
                    {proj.name} ({getCategoryMeta(proj.garmentType).shortLabel})
                  </option>
                ))
              )}
            </select>
            <button
              type="button"
              disabled={!selectedProjectId || editableProjects.length === 0}
              onClick={onAssignToProject}
              className="px-2.5 py-1.5 text-xs font-medium rounded border border-teal-500/60 text-teal-600 dark:text-teal-300 hover:bg-teal-500/10 disabled:opacity-40 cursor-pointer shrink-0"
            >
              Assign
            </button>
          </div>
          {assignedMessage && (
            <p className="flex items-center gap-1 text-[11px] text-emerald-500">
              <Check className="w-3 h-3 shrink-0" /> {assignedMessage}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5 pt-1">
        <button
          type="button"
          onClick={() => onLoad('pattern-2d')}
          className="py-1.5 text-xs font-medium rounded bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
        >
          2D CAD
        </button>
        <button
          type="button"
          onClick={() => onLoad('studio-3d')}
          className="py-1.5 text-xs font-medium rounded bg-zinc-800 text-zinc-100 hover:bg-zinc-700 cursor-pointer"
        >
          3D Studio
        </button>
        <button
          type="button"
          onClick={() => onLoad('fabric-calculator')}
          className="py-1.5 text-xs font-medium rounded border border-zinc-300 dark:border-zinc-700 hover:border-teal-500 cursor-pointer"
        >
          Fabric Calc
        </button>
        <button
          type="button"
          onClick={() => onLoad('size-grading')}
          className="py-1.5 text-xs font-medium rounded border border-zinc-300 dark:border-zinc-700 hover:border-teal-500 cursor-pointer"
        >
          Grading
        </button>
      </div>
    </div>
  );
}

export function PatternCollectionModule() {
  const {
    user,
    language,
    savedPatterns,
    projects,
    loadSavedPatternIntoStudio,
    loadProjectIntoStudio,
    savePatternToCollection,
    updateSavedPatternCategory,
    assignPatternToProject,
    createProject,
    deleteSavedPattern,
    setActiveModule,
    activeProjectName,
    activeParams,
    activePieces,
    activeFabric,
    activeFabricColor,
    activeMeasurements,
  } = useTailor();

  const t = TRANSLATIONS[language];
  const [selectedCategory, setSelectedCategory] = useState<'all' | GarmentCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grouped' | 'grid'>('grouped');
  const [savePatternName, setSavePatternName] = useState(activeProjectName || '');
  const [saveCategory, setSaveCategory] = useState<GarmentCategory>(activeParams.garmentCategory);
  const [savingPattern, setSavingPattern] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState('');
  const [projectSelectionByPattern, setProjectSelectionByPattern] = useState<
    Record<string, string>
  >({});
  const [statusNoticeByPattern, setStatusNoticeByPattern] = useState<Record<string, string>>({});

  useEffect(() => {
    setSavePatternName(activeProjectName || '');
    setSaveCategory(activeParams.garmentCategory);
  }, [activeProjectName, activeParams.garmentCategory]);

  const handleSaveCurrentPattern = async () => {
    if (!user || !savePatternName.trim() || savingPattern) return;
    setSavingPattern(true);
    try {
      await savePatternToCollection(savePatternName.trim(), saveCategory);
      setSaveFeedback(
        `Saved "${savePatternName.trim()}" under ${formatCategoryLabel(saveCategory, { language })}`
      );
      setTimeout(() => setSaveFeedback(''), 3000);
    } finally {
      setSavingPattern(false);
    }
  };

  const editableProjects = useMemo(
    () =>
      projects.filter(
        (p) => p.status !== 'completed' || user?.email === 'belayalemayehu68@gmail.com'
      ),
    [projects, user?.email]
  );

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<GarmentCategory, number>> = {};
    for (const pat of savedPatterns) {
      counts[pat.garmentType] = (counts[pat.garmentType] || 0) + 1;
    }
    return counts;
  }, [savedPatterns]);

  const filterCategories = useMemo(() => {
    const keySpotlight: GarmentCategory[] = ['dress', 'jacket', 'trousers', 'traditional'];
    return GARMENT_CATEGORIES.filter(
      (cat) => (categoryCounts[cat.id] || 0) > 0 || keySpotlight.includes(cat.id)
    );
  }, [categoryCounts]);

  const filteredPatterns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return savedPatterns.filter((pat) => {
      if (selectedCategory !== 'all' && pat.garmentType !== selectedCategory) return false;
      if (!q) return true;
      const meta = getCategoryMeta(pat.garmentType);
      return (
        pat.name.toLowerCase().includes(q) ||
        meta.label.toLowerCase().includes(q) ||
        meta.pluralLabel.toLowerCase().includes(q) ||
        pat.baseSize.toLowerCase().includes(q)
      );
    });
  }, [savedPatterns, selectedCategory, searchQuery]);

  const groupedSections = useMemo(() => {
    const byCat = new Map<GarmentCategory, SavedPattern[]>();
    for (const pat of filteredPatterns) {
      const list = byCat.get(pat.garmentType) || [];
      list.push(pat);
      byCat.set(pat.garmentType, list);
    }
    const ordered: Array<{ category: GarmentCategory; patterns: SavedPattern[] }> = [];
    for (const cat of GARMENT_CATEGORIES) {
      const list = byCat.get(cat.id);
      if (list && list.length > 0) {
        ordered.push({ category: cat.id, patterns: list });
        byCat.delete(cat.id);
      }
    }
    for (const [cat, list] of byCat.entries()) {
      ordered.push({ category: cat, patterns: list });
    }
    return ordered;
  }, [filteredPatterns]);

  const getSelectedProjectId = (patId: string) => {
    const chosen = projectSelectionByPattern[patId];
    if (chosen && editableProjects.some((p) => p.id === chosen)) return chosen;
    return editableProjects[0]?.id || '';
  };

  const handleAssignToProject = async (pat: SavedPattern) => {
    const projId = getSelectedProjectId(pat.id);
    if (!projId) return;
    const ok = await assignPatternToProject(pat, projId);
    if (ok) {
      const target = editableProjects.find((p) => p.id === projId);
      setStatusNoticeByPattern((prev) => ({
        ...prev,
        [pat.id]: `Assigned to "${target?.name || 'project'}"`,
      }));
      setTimeout(() => {
        setStatusNoticeByPattern((prev) => {
          const next = { ...prev };
          delete next[pat.id];
          return next;
        });
      }, 2500);
    }
  };

  const handleCreateProjectFromPattern = async (pat: SavedPattern) => {
    const createdId = await createProject({
      name: `${pat.name} Project`,
      garmentType: pat.garmentType,
      category: pat.category || pat.garmentType,
      status: 'pattern_ready',
      fabricName: activeFabric?.name || 'Studio Muslin',
      fabricColor: activeFabricColor,
      measurements: pat.measurements || activeMeasurements,
      patternParams: {
        ...DEFAULT_PATTERN_PARAMS,
        ...(pat.parameters || {}),
        garmentCategory: pat.garmentType,
        baseSize: pat.baseSize,
        seamAllowanceCm: pat.seamAllowanceCm,
      },
      patternPieces: pat.patternPieces,
    });
    if (createdId) {
      loadSavedPatternIntoStudio(pat, 'studio-3d');
    }
  };

  const renderCard = (pat: SavedPattern) => (
    <PatternCollectionCard
      key={pat.id}
      pat={pat}
      language={language}
      fallbackMeasurements={activeMeasurements}
      editableProjects={editableProjects}
      selectedProjectId={getSelectedProjectId(pat.id)}
      assignedMessage={statusNoticeByPattern[pat.id]}
      onSelectProject={(projectId) =>
        setProjectSelectionByPattern((prev) => ({ ...prev, [pat.id]: projectId }))
      }
      onAssignToProject={() => void handleAssignToProject(pat)}
      onCreateProjectFromPattern={() => void handleCreateProjectFromPattern(pat)}
      onUpdateCategory={(cat) => void updateSavedPatternCategory(pat.id, cat)}
      onLoad={(mod) => loadSavedPatternIntoStudio(pat, mod)}
      onDelete={() => void deleteSavedPattern(pat.id)}
    />
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            {t.modules['pattern-collection']}
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Save worked pattern blocks by garment category, export SVG/DXF/PDF/JSON per pattern, assign to projects, or open in 2D/3D studios.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search patterns or category..."
              className="pl-8 pr-3 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 w-56"
            />
          </div>

          <div className="flex items-center p-0.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800/80">
            <button
              type="button"
              onClick={() => setViewMode('grouped')}
              className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                viewMode === 'grouped'
                  ? 'bg-teal-600 text-white'
                  : 'text-zinc-600 dark:text-zinc-300'
              }`}
            >
              By Category
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-teal-600 text-white'
                  : 'text-zinc-600 dark:text-zinc-300'
              }`}
            >
              All Grid
            </button>
          </div>
        </div>
      </div>

      {/* Save Active Studio Pattern directly by Category */}
      {user && (
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              <Save className="w-4 h-4 text-teal-500" />
              <span>Save Active Pattern by Category</span>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-zinc-500">
              Base {activeParams.baseSize} · {activePieces.length} pcs · SA {activeParams.seamAllowanceCm} cm
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end text-xs">
            <div className="sm:col-span-5 space-y-1">
              <label htmlFor="save-pattern-name" className="block text-[11px] text-zinc-500">
                Pattern Name
              </label>
              <input
                id="save-pattern-name"
                type="text"
                value={savePatternName}
                onChange={(e) => setSavePatternName(e.target.value)}
                placeholder="e.g. Emerald Midi Dress Block"
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              />
            </div>
            <div className="sm:col-span-4 space-y-1">
              <label htmlFor="save-pattern-category" className="block text-[11px] text-zinc-500">
                Garment Category
              </label>
              <select
                id="save-pattern-category"
                value={saveCategory}
                onChange={(e) => setSaveCategory(e.target.value as GarmentCategory)}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              >
                {GARMENT_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {formatCategoryLabel(cat.id, { language })}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <button
                type="button"
                disabled={!savePatternName.trim() || savingPattern}
                onClick={() => void handleSaveCurrentPattern()}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 font-medium rounded bg-teal-600 text-white hover:bg-teal-500 disabled:opacity-40 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingPattern ? 'Saving...' : 'Save Pattern'}</span>
              </button>
            </div>
          </div>
          {saveFeedback && (
            <p className="flex items-center gap-1.5 text-xs text-emerald-500">
              <Check className="w-3.5 h-3.5 shrink-0" /> {saveFeedback}
            </p>
          )}
        </div>
      )}

      {/* Category Filter Bar */}
      {user && savedPatterns.length > 0 && (
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 px-3 py-2 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-2.5 py-1 text-xs font-medium rounded border cursor-pointer transition-colors ${
              selectedCategory === 'all'
                ? 'bg-teal-600 text-white border-teal-500'
                : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-teal-500/60'
            }`}
          >
            All ({savedPatterns.length})
          </button>
          {filterCategories.map((cat) => {
            const count = categoryCounts[cat.id] || 0;
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded border cursor-pointer transition-colors ${
                  active
                    ? 'bg-teal-600 text-white border-teal-500'
                    : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-teal-500/60'
                }`}
              >
                {formatCategoryLabel(cat.id, { plural: true, language })} ({count})
              </button>
            );
          })}
        </div>
      )}

      {!user ? (
        <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-8 text-center text-sm text-zinc-400">
          Sign in with Google to view and synchronize your saved pattern collection.
        </div>
      ) : savedPatterns.length === 0 ? (
        <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-8 text-center space-y-3">
          <p className="text-sm text-zinc-400">
            No patterns saved yet. Open the 2D Pattern Studio and click Save Block.
          </p>
          <button
            type="button"
            onClick={() => setActiveModule('pattern-2d')}
            className="px-4 py-2 text-xs font-medium rounded bg-teal-600 text-white cursor-pointer"
          >
            Open 2D Pattern Studio
          </button>
        </div>
      ) : filteredPatterns.length === 0 ? (
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center space-y-3">
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            No saved patterns match the current category or search filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSearchQuery('');
            }}
            className="px-3.5 py-1.5 text-xs font-medium rounded border border-zinc-300 dark:border-zinc-700 hover:border-teal-500 cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : viewMode === 'grouped' && selectedCategory === 'all' ? (
        <div className="space-y-6">
          {groupedSections.map((section) => (
            <section key={section.category} className="space-y-3">
              <div className="flex items-baseline justify-between border-b border-zinc-200 dark:border-zinc-800 pb-1.5">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {formatCategoryLabel(section.category, { plural: true, language })}
                </h2>
                <span className="text-xs font-mono tabular-nums text-zinc-500">
                  {section.patterns.length} {section.patterns.length === 1 ? 'pattern' : 'patterns'}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {section.patterns.map((pat) => renderCard(pat))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPatterns.map((pat) => renderCard(pat))}
        </div>
      )}

      {/* Keep reference to loadProjectIntoStudio cleanly available if needed */}
      {editableProjects.length > 0 && savedPatterns.length > 0 && (
        <div className="text-[11px] text-zinc-500 flex flex-wrap items-center gap-2 pt-1">
          <span>Active Projects ready for assignment:</span>
          {editableProjects.slice(0, 4).map((proj, idx) => (
            <button
              key={proj.id}
              type="button"
              onClick={() => loadProjectIntoStudio(proj, 'studio-3d')}
              className="text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
            >
              {idx > 0 ? '· ' : ''}
              {proj.name} ({getCategoryMeta(proj.garmentType).shortLabel})
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
