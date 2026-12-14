import { useMemo, useState } from 'react';
import { Check, FolderKanban, Save } from 'lucide-react';
import { useTailor } from '../context/TailorContext';
import { polygonAreaCm2 } from '../engines/patternEngine';
import {
  formatCategoryLabel,
  GARMENT_CATEGORIES,
  getCategoryMeta,
} from '../lib/categories';
import type { GarmentCategory, ModuleId } from '../types/tailor';

const QUICK_WORKFLOW_TABS: Array<{ id: ModuleId; label: string }> = [
  { id: 'pattern-2d', label: '2D CAD' },
  { id: 'studio-3d', label: '3D Studio' },
  { id: 'size-grading', label: 'Grading' },
  { id: 'fabric-calculator', label: 'Fabric Calc' },
  { id: 'cost-estimator', label: 'Cost' },
];

export function ActivePatternBar({
  showCategorySwitcher = true,
  showQuickNav = true,
}: {
  showCategorySwitcher?: boolean;
  showQuickNav?: boolean;
}) {
  const {
    user,
    language,
    projects,
    savedPatterns,
    activeProjectId,
    activeProjectName,
    activeParams,
    activePieces,
    activeModule,
    setActiveModule,
    loadProjectIntoStudio,
    loadSavedPatternIntoStudio,
    selectGarmentCategory,
    saveActiveProjectChanges,
  } = useTailor();

  const [savedNotice, setSavedNotice] = useState(false);
  const [sourceCategoryFilter, setSourceCategoryFilter] = useState<'all' | GarmentCategory>('all');

  const totalAreaM2 = useMemo(() => {
    const areaCm2 = activePieces.reduce(
      (sum, p) => sum + polygonAreaCm2(p.points) * Math.max(1, p.cutQty),
      0
    );
    return (areaCm2 / 10000).toFixed(2);
  }, [activePieces]);

  const filteredProjects = useMemo(
    () =>
      sourceCategoryFilter === 'all'
        ? projects
        : projects.filter((p) => p.garmentType === sourceCategoryFilter),
    [projects, sourceCategoryFilter]
  );

  const filteredSavedPatterns = useMemo(
    () =>
      sourceCategoryFilter === 'all'
        ? savedPatterns
        : savedPatterns.filter((pat) => pat.garmentType === sourceCategoryFilter),
    [savedPatterns, sourceCategoryFilter]
  );

  const availableFilterCategories = useMemo(() => {
    const present = new Set<GarmentCategory>();
    for (const p of projects) present.add(p.garmentType);
    for (const pat of savedPatterns) present.add(pat.garmentType);
    return GARMENT_CATEGORIES.filter((cat) => present.has(cat.id));
  }, [projects, savedPatterns]);

  const currentSelectValue = activeProjectId ? `project:${activeProjectId}` : 'active:current';

  const handleSelectSource = (val: string) => {
    if (val.startsWith('project:')) {
      const id = val.slice('project:'.length);
      const proj = projects.find((p) => p.id === id);
      if (proj) loadProjectIntoStudio(proj, null);
      return;
    }
    if (val.startsWith('pattern:')) {
      const id = val.slice('pattern:'.length);
      const pat = savedPatterns.find((p) => p.id === id);
      if (pat) loadSavedPatternIntoStudio(pat, null);
    }
  };

  const handleSaveSync = async () => {
    const ok = await saveActiveProjectChanges();
    if (ok) {
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
    }
  };

  return (
    <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-teal-600 dark:text-teal-400">
          <FolderKanban className="w-3.5 h-3.5 shrink-0" />
          <span>Active Pattern:</span>
        </div>

        {(projects.length > 0 || savedPatterns.length > 0) && (
          <select
            aria-label="Filter projects and saved patterns by category"
            value={sourceCategoryFilter}
            onChange={(e) => setSourceCategoryFilter(e.target.value as 'all' | GarmentCategory)}
            className="px-2 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-200 max-w-[165px]"
          >
            <option value="all">All Categories</option>
            {availableFilterCategories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {formatCategoryLabel(cat.id, { plural: true, language })}
              </option>
            ))}
          </select>
        )}

        <select
          aria-label="Switch active project or saved pattern"
          value={currentSelectValue}
          onChange={(e) => handleSelectSource(e.target.value)}
          className="px-2.5 py-1.5 text-xs font-medium rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 max-w-[235px]"
        >
          {!activeProjectId && (
            <option value="active:current">{activeProjectName} (Current Draft)</option>
          )}
          {filteredProjects.length > 0 && (
            <optgroup label="Projects">
              {filteredProjects.map((p) => (
                <option key={p.id} value={`project:${p.id}`}>
                  {p.name} ({getCategoryMeta(p.garmentType).shortLabel})
                </option>
              ))}
            </optgroup>
          )}
          {filteredSavedPatterns.length > 0 && (
            <optgroup label="Saved Pattern Blocks">
              {filteredSavedPatterns.map((pat) => (
                <option key={pat.id} value={`pattern:${pat.id}`}>
                  {pat.name} ({getCategoryMeta(pat.garmentType).shortLabel} · {pat.baseSize})
                </option>
              ))}
            </optgroup>
          )}
        </select>

        {showCategorySwitcher && (
          <select
            aria-label="Switch garment type"
            value={activeParams.garmentCategory}
            onChange={(e) => selectGarmentCategory(e.target.value as GarmentCategory)}
            className="px-2.5 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
          >
            {GARMENT_CATEGORIES.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {formatCategoryLabel(opt.id, { language })}
              </option>
            ))}
          </select>
        )}

        <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
          {activePieces.length} pcs · Size {activeParams.baseSize} · {totalAreaM2} m²
        </span>

        {user && (
          <button
            type="button"
            onClick={() => void handleSaveSync()}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-zinc-300 dark:border-zinc-700 hover:border-teal-500 text-zinc-700 dark:text-zinc-200 cursor-pointer"
          >
            {savedNotice ? (
              <>
                <Check className="w-3 h-3 text-emerald-400" /> Saved
              </>
            ) : (
              <>
                <Save className="w-3 h-3" /> {activeProjectId ? 'Sync Project' : 'Save as Project'}
              </>
            )}
          </button>
        )}
      </div>

      {showQuickNav && (
        <div className="flex flex-wrap items-center gap-1 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded">
          {QUICK_WORKFLOW_TABS.map((tab) => {
            const isCurrent = activeModule === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveModule(tab.id)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                  isCurrent
                    ? 'bg-teal-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
