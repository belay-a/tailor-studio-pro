import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, ChevronRight, FileText, FolderKanban, Pencil, Plus, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { ActivePatternBar } from '../components/ActivePatternBar';
import { BUILTIN_FABRIC_CATALOG, useTailor } from '../context/TailorContext';
import { APP_CURRENCIES } from '../engines/authOnboarding';
import {
  calculateOrderTotalsFromUnitCost,
  calculateSingleGarmentUnitCost,
  deriveLockedOrderUnitRates,
  deriveOrderDraftFromProject,
  isProjectPatternComplete,
} from '../engines/collectionAndOrderUtils';
import { exportInvoicePDF, exportTechPackPDF } from '../engines/exportEngine';
import { calculateMarkerLayout } from '../engines/fabricCalculator';
import {
  formatCategoryLabel,
  GARMENT_CATEGORIES,
  getCategoryMeta,
} from '../lib/categories';
import { LANGUAGES, TRANSLATIONS } from '../lib/i18n';
import type {
  AppCurrency,
  AppLanguage,
  GarmentCategory,
  GarmentProject,
  MeasurementUnit,
  OrderRecord,
  UserRole,
  WorkshopTask,
} from '../types/tailor';

export function CustomersModule() {
  const {
    user,
    language,
    customers,
    createCustomer,
    deleteCustomer,
    setActiveCustomerId,
    setActiveModule,
  } = useTailor();
  const t = TRANSLATIONS[language];

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [preferences, setPreferences] = useState('');
  const [notes, setNotes] = useState('');
  const [consentGiven, setConsentGiven] = useState(true);

  const handleAdd = async () => {
    if (!user || !name.trim()) return;
    await createCustomer({
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim(),
      preferences: preferences.trim(),
      notes: notes.trim(),
      consentGiven,
    });
    setName('');
    setPhone('');
    setEmail('');
    setPreferences('');
    setNotes('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
          {t.modules.customers}
        </h1>
        <p className="text-xs text-zinc-500 mt-1">
          Client profiles, fit preferences, measurement consent, and linked tailoring records.
        </p>
      </div>

      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
        <h2 className="text-sm font-semibold">Add Customer Profile</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <input type="text" placeholder="Full name *" value={name} onChange={(e) => setName(e.target.value)} className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950" />
          <input type="text" placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950" />
          <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950" />
          <input type="text" placeholder="Fit preferences" value={preferences} onChange={(e) => setPreferences(e.target.value)} className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 sm:col-span-2" />
          <input type="text" placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-zinc-400 cursor-pointer">
            <input type="checkbox" checked={consentGiven} onChange={(e) => setConsentGiven(e.target.checked)} className="w-4 h-4 accent-teal-500" />
            Customer measurement &amp; photo storage consent confirmed
          </label>
          <button
            type="button"
            disabled={!user || !name.trim()}
            onClick={() => void handleAdd()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded bg-teal-600 text-white disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Save Customer
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {customers.map((c) => (
          <div key={c.id} className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2.5">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-semibold">{c.name}</h3>
                <p className="text-xs text-zinc-500">{c.phone || 'No phone'} · {c.email || 'No email'}</p>
              </div>
              <button type="button" onClick={() => void deleteCustomer(c.id)} className="text-zinc-500 hover:text-rose-400 cursor-pointer" aria-label="Delete customer">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            {c.preferences && <p className="text-xs text-zinc-400">{c.preferences}</p>}
            <button
              type="button"
              onClick={() => {
                setActiveCustomerId(c.id);
                setActiveModule('measurements');
              }}
              className="w-full py-1.5 text-xs font-medium rounded bg-zinc-800 text-zinc-100 hover:bg-teal-600 transition-colors cursor-pointer"
            >
              Open Measurement History
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProjectsModule() {
  const {
    user,
    language,
    currency,
    projects,
    savedPatterns,
    activeProjectId,
    updateProject,
    assignPatternToProject,
    deleteProject,
    loadProjectIntoStudio,
    setActiveModule,
  } = useTailor();
  const t = TRANSLATIONS[language];

  const [selectedCategory, setSelectedCategory] = useState<'all' | GarmentCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grouped' | 'grid'>('grouped');
  const [patternByProject, setPatternByProject] = useState<Record<string, string>>({});
  const [assignedFeedback, setAssignedFeedback] = useState<Record<string, string>>({});

  const isAdminUser = user?.email === 'belayalemayehu68@gmail.com';

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<GarmentCategory, number>> = {};
    for (const p of projects) {
      counts[p.garmentType] = (counts[p.garmentType] || 0) + 1;
    }
    return counts;
  }, [projects]);

  const filterCategories = useMemo(() => {
    const keySpotlight: GarmentCategory[] = ['dress', 'jacket', 'trousers', 'traditional'];
    return GARMENT_CATEGORIES.filter(
      (cat) => (categoryCounts[cat.id] || 0) > 0 || keySpotlight.includes(cat.id)
    );
  }, [categoryCounts]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (selectedCategory !== 'all' && p.garmentType !== selectedCategory) return false;
      if (!q) return true;
      const meta = getCategoryMeta(p.garmentType);
      return (
        p.name.toLowerCase().includes(q) ||
        (p.customerName || '').toLowerCase().includes(q) ||
        meta.label.toLowerCase().includes(q) ||
        meta.pluralLabel.toLowerCase().includes(q)
      );
    });
  }, [projects, selectedCategory, searchQuery]);

  const groupedProjects = useMemo(() => {
    const byCat = new Map<GarmentCategory, GarmentProject[]>();
    for (const p of filteredProjects) {
      const list = byCat.get(p.garmentType) || [];
      list.push(p);
      byCat.set(p.garmentType, list);
    }
    const ordered: Array<{ category: GarmentCategory; items: GarmentProject[] }> = [];
    for (const cat of GARMENT_CATEGORIES) {
      const list = byCat.get(cat.id);
      if (list && list.length > 0) {
        ordered.push({ category: cat.id, items: list });
        byCat.delete(cat.id);
      }
    }
    for (const [cat, list] of byCat.entries()) {
      ordered.push({ category: cat, items: list });
    }
    return ordered;
  }, [filteredProjects]);

  const getSelectedPatternId = (proj: GarmentProject) => {
    const chosen = patternByProject[proj.id];
    if (chosen && savedPatterns.some((sp) => sp.id === chosen)) return chosen;
    const sameCategory = savedPatterns.find((sp) => sp.garmentType === proj.garmentType);
    return sameCategory?.id || savedPatterns[0]?.id || '';
  };

  const handleAssignPattern = async (proj: GarmentProject) => {
    const patId = getSelectedPatternId(proj);
    const pat = savedPatterns.find((sp) => sp.id === patId);
    if (!pat) return;
    const ok = await assignPatternToProject(pat, proj.id);
    if (ok) {
      setAssignedFeedback((prev) => ({ ...prev, [proj.id]: `Pattern "${pat.name}" applied` }));
      setTimeout(() => {
        setAssignedFeedback((prev) => {
          const next = { ...prev };
          delete next[proj.id];
          return next;
        });
      }, 2500);
    }
  };

  const renderProjectCard = (p: GarmentProject) => {
    const isActive = activeProjectId === p.id;
    const canEdit = p.status !== 'completed' || isAdminUser;
    const selectedPatId = getSelectedPatternId(p);
    return (
      <div
        key={p.id}
        className={`rounded-lg border p-4 space-y-3 bg-white dark:bg-zinc-900 flex flex-col justify-between ${
          isActive
            ? 'border-teal-500 ring-1 ring-teal-500/30'
            : 'border-zinc-200 dark:border-zinc-800'
        }`}
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold truncate">{p.name}</h3>
                {isActive && (
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-teal-500 shrink-0">
                    Active
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-500 mt-0.5">
                {p.customerName || 'Standard Block'} ·{' '}
                {formatCategoryLabel(p.garmentType, { language })} · v{p.version}
                {p.patternPieces ? ` · ${p.patternPieces.length} pcs` : ''}
              </p>
              {typeof p.unitCost === 'number' && p.unitCost > 0 && (
                <p className="text-[11px] font-mono tabular-nums text-teal-600 dark:text-teal-400 mt-1">
                  1-Garment Cost: {p.unitCost.toFixed(2)} {p.costCurrency || currency}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => void deleteProject(p.id)}
              className="text-zinc-500 hover:text-rose-400 cursor-pointer shrink-0"
              aria-label={`Delete ${p.name}`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <select
              value={p.status}
              onChange={(e) =>
                void updateProject(p.id, { status: e.target.value as GarmentProject['status'] })
              }
              className="px-2 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
            >
              <option value="draft">Draft</option>
              <option value="pattern_ready">Pattern Ready</option>
              <option value="fitting">Fitting</option>
              <option value="production">Production</option>
              <option value="completed">Completed</option>
            </select>
            <button
              type="button"
              onClick={() => loadProjectIntoStudio(p, 'studio-3d')}
              className="px-3 py-1.5 text-xs font-medium rounded bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
            >
              3D Studio
            </button>
          </div>

          {savedPatterns.length > 0 && canEdit && (
            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-1">
              <span className="block text-[11px] font-medium text-zinc-500">
                Assign Saved Pattern Block
              </span>
              <div className="flex items-center gap-1.5">
                <select
                  aria-label={`Assign saved pattern to ${p.name}`}
                  value={selectedPatId}
                  onChange={(e) =>
                    setPatternByProject((prev) => ({ ...prev, [p.id]: e.target.value }))
                  }
                  className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                >
                  {savedPatterns.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name} ({getCategoryMeta(sp.garmentType).shortLabel})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void handleAssignPattern(p)}
                  className="px-2.5 py-1 text-xs font-medium rounded border border-teal-500/60 text-teal-600 dark:text-teal-300 hover:bg-teal-500/10 cursor-pointer shrink-0"
                >
                  Apply
                </button>
              </div>
              {assignedFeedback[p.id] && (
                <p className="flex items-center gap-1 text-[11px] text-emerald-500">
                  <Check className="w-3 h-3 shrink-0" /> {assignedFeedback[p.id]}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => loadProjectIntoStudio(p, 'pattern-2d')}
            className="py-1 text-[11px] font-medium rounded bg-zinc-100 dark:bg-zinc-800 hover:text-teal-500 cursor-pointer"
          >
            2D CAD
          </button>
          <button
            type="button"
            onClick={() => loadProjectIntoStudio(p, 'size-grading')}
            className="py-1 text-[11px] font-medium rounded bg-zinc-100 dark:bg-zinc-800 hover:text-teal-500 cursor-pointer"
          >
            Grading
          </button>
          <button
            type="button"
            onClick={() => loadProjectIntoStudio(p, 'fabric-calculator')}
            className="py-1 text-[11px] font-medium rounded bg-zinc-100 dark:bg-zinc-800 hover:text-teal-500 cursor-pointer"
          >
            Fabric
          </button>
          <button
            type="button"
            onClick={() => loadProjectIntoStudio(p, 'cost-estimator')}
            className="py-1 text-[11px] font-medium rounded bg-zinc-100 dark:bg-zinc-800 hover:text-teal-500 cursor-pointer"
          >
            Cost
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            {t.modules.projects}
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Organize projects by garment category, apply saved pattern blocks, or launch into 2D CAD, 3D Studio, Grading, Fabric Calc, and Cost Estimator.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects or clients..."
              className="pl-8 pr-3 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 w-52"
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
          <button
            type="button"
            onClick={() => setActiveModule('new-design')}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded bg-teal-600 text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" /> New Project
          </button>
        </div>
      </div>

      {user && projects.length > 0 && (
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
            All ({projects.length})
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

      {!user || projects.length === 0 ? (
        <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-8 text-center text-sm text-zinc-400">
          {user ? 'No saved projects yet.' : 'Sign in with Google to synchronize your projects across devices.'}
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center space-y-3">
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            No projects match the current category or search filter.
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
          {groupedProjects.map((section) => (
            <section key={section.category} className="space-y-3">
              <div className="flex items-baseline justify-between border-b border-zinc-200 dark:border-zinc-800 pb-1.5">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {formatCategoryLabel(section.category, { plural: true, language })}
                </h2>
                <span className="text-xs font-mono tabular-nums text-zinc-500">
                  {section.items.length} {section.items.length === 1 ? 'project' : 'projects'}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {section.items.map((p) => renderProjectCard(p))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProjects.map((p) => renderProjectCard(p))}
        </div>
      )}
    </div>
  );
}

function StageManagerPanel({
  onCreated,
}: {
  onCreated?: (stageKey: string) => void;
}) {
  const {
    user,
    workshopStages,
    createWorkshopStage,
    updateWorkshopStage,
    deleteWorkshopStage,
  } = useTailor();

  const [newLabel, setNewLabel] = useState('');
  const [editingStageId, setEditingStageId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');

  const handleCreate = async () => {
    if (!user || !newLabel.trim()) return;
    const created = await createWorkshopStage(newLabel);
    setNewLabel('');
    if (created && onCreated) {
      onCreated(created.key);
    }
  };

  const handleSave = async (id: string) => {
    if (!user || !editLabel.trim()) return;
    await updateWorkshopStage(id, { label: editLabel });
    setEditingStageId(null);
  };

  return (
    <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/70 p-3.5 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
          Production Stages ({workshopStages.length})
        </span>
        <div className="flex items-center gap-2">
          <input
            type="text"
            placeholder="New stage (e.g. Embroidery)"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleCreate();
              }
            }}
            className="px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 w-48"
          />
          <button
            type="button"
            disabled={!user || !newLabel.trim()}
            onClick={() => void handleCreate()}
            className="inline-flex items-center gap-1 px-3 py-1.5 font-medium rounded bg-teal-600 text-white hover:bg-teal-500 disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Stage
          </button>
        </div>
      </div>

      {workshopStages.length === 0 ? (
        <p className="text-[11px] text-zinc-500">
          No stages configured. Add a stage above to organize workflow tasks.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {workshopStages.map((st) => {
            const isEditing = editingStageId === st.id;
            if (isEditing) {
              return (
                <div
                  key={st.id}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-teal-500 bg-white dark:bg-zinc-900"
                >
                  <input
                    type="text"
                    value={editLabel}
                    onChange={(e) => setEditLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleSave(st.id);
                      } else if (e.key === 'Escape') {
                        setEditingStageId(null);
                      }
                    }}
                    className="px-1.5 py-0.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 w-32"
                    autoFocus
                  />
                  <button
                    type="button"
                    disabled={!editLabel.trim()}
                    onClick={() => void handleSave(st.id)}
                    className="p-1 text-teal-500 hover:text-teal-400 disabled:opacity-40 cursor-pointer"
                    aria-label={`Save ${st.label}`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingStageId(null)}
                    className="p-1 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                    aria-label="Cancel stage edit"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            }

            return (
              <div
                key={st.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200"
              >
                <span className="font-medium">{st.label}</span>
                <button
                  type="button"
                  disabled={!user}
                  onClick={() => {
                    setEditingStageId(st.id);
                    setEditLabel(st.label);
                  }}
                  className="p-0.5 text-zinc-400 hover:text-teal-500 disabled:opacity-40 cursor-pointer"
                  aria-label={`Edit stage ${st.label}`}
                >
                  <Pencil className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={!user}
                  onClick={() => void deleteWorkshopStage(st.id)}
                  className="p-0.5 text-zinc-400 hover:text-rose-400 disabled:opacity-40 cursor-pointer"
                  aria-label={`Delete stage ${st.label}`}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ProductionStudioModule() {
  const {
    user,
    language,
    workshopTasks,
    workshopStages,
    teamMembers,
    projects,
    createWorkshopTask,
    updateWorkshopTask,
    updateWorkshopTaskStatus,
    deleteWorkshopTask,
    updateWorkshopStage,
    deleteWorkshopStage,
    loadProjectIntoStudio,
  } = useTailor();
  const t = TRANSLATIONS[language];

  const defaultDueDate = () => new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);

  const [selectedProjectFilter, setSelectedProjectFilter] = useState<string>('all');
  const [title, setTitle] = useState('');
  const [stage, setStage] = useState<string>('cutting');
  const [assignee, setAssignee] = useState('');
  const [customAssignee, setCustomAssignee] = useState('');
  const [projectChoice, setProjectChoice] = useState('');
  const [customProjectName, setCustomProjectName] = useState('');
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [showStageManager, setShowStageManager] = useState(true);
  const [editingColumnId, setEditingColumnId] = useState<string | null>(null);
  const [editColumnLabel, setEditColumnLabel] = useState('');

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editStage, setEditStage] = useState<string>('cutting');
  const [editAssignee, setEditAssignee] = useState('');
  const [editCustomAssignee, setEditCustomAssignee] = useState('');
  const [editProjectChoice, setEditProjectChoice] = useState('');
  const [editCustomProject, setEditCustomProject] = useState('');
  const [editStatus, setEditStatus] = useState<WorkshopTask['status']>('todo');
  const [editDueDate, setEditDueDate] = useState('');

  const [inlineAssignTaskId, setInlineAssignTaskId] = useState<string | null>(null);
  const [inlineAssignValue, setInlineAssignValue] = useState('');

  const effectiveStage = useMemo(() => {
    if (workshopStages.some((st) => st.key === stage)) return stage;
    return workshopStages[0]?.key || '';
  }, [workshopStages, stage]);

  const knownMemberNames = useMemo(
    () => new Set(teamMembers.map((m) => m.name)),
    [teamMembers]
  );

  const resolvedAssigneeName =
    assignee === '__custom__'
      ? customAssignee.trim() || 'Unassigned'
      : assignee || 'Unassigned';

  const resolvedProjectName =
    projectChoice === '__custom__'
      ? customProjectName.trim() || 'Atelier Order'
      : projectChoice ||
        (selectedProjectFilter !== 'all' ? selectedProjectFilter : '') ||
        projects[0]?.name ||
        'Atelier Order';

  const handleSelectProject = (name: string) => {
    setSelectedProjectFilter((prev) => {
      const next = prev === name ? 'all' : name;
      if (next !== 'all') {
        setProjectChoice(next);
      }
      return next;
    });
  };

  const handleAddTask = async () => {
    if (!user || !title.trim() || !effectiveStage) return;
    await createWorkshopTask({
      title: title.trim().slice(0, 160),
      stage: effectiveStage,
      assigneeName: resolvedAssigneeName.slice(0, 140),
      projectName: resolvedProjectName.slice(0, 160),
      status: 'todo',
      dueDate: (dueDate || defaultDueDate()).slice(0, 32),
    });
    setTitle('');
    setCustomProjectName('');
    if (assignee === '__custom__') {
      setCustomAssignee('');
      setAssignee('');
    }
  };

  const startEditTask = (tk: WorkshopTask) => {
    setEditingTaskId(tk.id);
    setEditTitle(tk.title);
    setEditStage(tk.stage);
    const currentAssignee = tk.assigneeName && tk.assigneeName !== 'Unassigned' ? tk.assigneeName : '';
    if (!currentAssignee) {
      setEditAssignee('');
      setEditCustomAssignee('');
    } else if (knownMemberNames.has(currentAssignee)) {
      setEditAssignee(currentAssignee);
      setEditCustomAssignee('');
    } else {
      setEditAssignee('__custom__');
      setEditCustomAssignee(currentAssignee);
    }
    const tkProject = tk.projectName || '';
    const matchesExisting = projects.some((p) => p.name === tkProject);
    if (matchesExisting) {
      setEditProjectChoice(tkProject);
      setEditCustomProject('');
    } else if (projects.length > 0 && tkProject) {
      setEditProjectChoice('__custom__');
      setEditCustomProject(tkProject);
    } else {
      setEditProjectChoice(projects[0]?.name || '__custom__');
      setEditCustomProject(tkProject);
    }
    setEditStatus(tk.status);
    setEditDueDate(tk.dueDate || '');
  };

  const cancelEditTask = () => {
    setEditingTaskId(null);
  };

  const handleSaveEditTask = async (taskId: string) => {
    if (!user || !editTitle.trim()) return;
    const nextProject =
      editProjectChoice === '__custom__'
        ? editCustomProject.trim() || 'Atelier Order'
        : editProjectChoice || editCustomProject.trim() || 'Atelier Order';
    const nextAssignee =
      editAssignee === '__custom__'
        ? editCustomAssignee.trim() || 'Unassigned'
        : editAssignee || 'Unassigned';
    await updateWorkshopTask(taskId, {
      title: editTitle.trim().slice(0, 160),
      stage: editStage,
      assigneeName: nextAssignee.slice(0, 140),
      projectName: nextProject.slice(0, 160),
      status: editStatus,
      dueDate: editDueDate.trim().slice(0, 32),
    });
    setEditingTaskId(null);
  };

  const visibleTasks = useMemo(() => {
    if (selectedProjectFilter === 'all') return workshopTasks;
    return workshopTasks.filter((tk) => tk.projectName === selectedProjectFilter);
  }, [workshopTasks, selectedProjectFilter]);

  const activeStageKeys = useMemo(
    () => new Set(workshopStages.map((s) => s.key)),
    [workshopStages]
  );

  const orphanStageTasks = useMemo(
    () => visibleTasks.filter((tk) => !activeStageKeys.has(tk.stage)),
    [visibleTasks, activeStageKeys]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
          {t.modules.production}
        </h1>
        <p className="text-xs text-zinc-500 mt-1">
          Track worked garment projects across cutting, assembly, pressing, and quality control with full task editing and team assignment.
        </p>
      </div>

      {/* Worked Projects Strip */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-teal-500" />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Worked Projects ({projects.length})
            </h2>
          </div>
          {selectedProjectFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedProjectFilter('all')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-zinc-300 dark:border-zinc-700 hover:border-teal-500 text-zinc-700 dark:text-zinc-300 cursor-pointer"
            >
              Show All Projects ({workshopTasks.length} tasks)
            </button>
          )}
        </div>

        {projects.length === 0 ? (
          <p className="text-xs text-zinc-500">
            No saved projects yet. Create or save a garment project in 2D CAD, Photo AI, or Projects to assign production tasks.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {projects.map((p) => {
              const projTasks = workshopTasks.filter((tk) => tk.projectName === p.name);
              const doneTasks = projTasks.filter((tk) => tk.status === 'done').length;
              const isSelected = selectedProjectFilter === p.name;
              return (
                <div
                  key={p.id}
                  className={`rounded-lg border p-3 space-y-2.5 transition-colors ${
                    isSelected
                      ? 'border-teal-500 bg-teal-500/5 ring-1 ring-teal-500/30'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectProject(p.name)}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {p.name}
                      </div>
                      <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                        {p.customerName || 'Standard Block'} ·{' '}
                        {formatCategoryLabel(p.garmentType, { language })}
                      </div>
                    </button>
                    <span className="px-2 py-0.5 text-[10px] font-medium rounded bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 shrink-0">
                      {p.status.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-200 dark:border-zinc-800/80 text-[11px]">
                    <span className="font-mono text-zinc-500">
                      {projTasks.length} {projTasks.length === 1 ? 'task' : 'tasks'} ({doneTasks} done)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedProjectFilter(p.name);
                          setProjectChoice(p.name);
                        }}
                        className="px-2 py-0.5 rounded border border-teal-500/50 text-teal-600 dark:text-teal-400 hover:bg-teal-500/10 cursor-pointer"
                      >
                        {isSelected ? 'Selected' : 'Organize'}
                      </button>
                      <button
                        type="button"
                        onClick={() => loadProjectIntoStudio(p, 'pattern-2d')}
                        className="px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-teal-500 cursor-pointer"
                      >
                        2D
                      </button>
                      <button
                        type="button"
                        onClick={() => loadProjectIntoStudio(p, 'studio-3d')}
                        className="px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-teal-500 cursor-pointer"
                      >
                        3D
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Task & Stage Management Bar */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Add Production Task
          </h2>
          <div className="flex items-center gap-3">
            {selectedProjectFilter !== 'all' && (
              <span className="text-[11px] text-teal-500 font-medium">
                Viewing tasks for: {selectedProjectFilter}
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowStageManager((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded border border-zinc-300 dark:border-zinc-700 hover:border-teal-500 text-zinc-700 dark:text-zinc-300 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {showStageManager ? 'Hide Stage Manager' : 'Manage Stages'}
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            placeholder="Task title (e.g. Overlock side seams)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="flex-1 min-w-[200px] px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
          />
          <select
            value={effectiveStage}
            onChange={(e) => setStage(e.target.value)}
            className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
          >
            {workshopStages.length === 0 ? (
              <option value="">No stages available</option>
            ) : (
              workshopStages.map((st) => (
                <option key={st.id} value={st.key}>
                  {st.label}
                </option>
              ))
            )}
          </select>
          <select
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
            className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
          >
            <option value="">Assign specialist...</option>
            {teamMembers.map((m) => (
              <option key={m.id} value={m.name}>
                {m.name} ({m.role}{m.specialty ? ` · ${m.specialty}` : ''})
              </option>
            ))}
            <option value="__custom__">+ Type specialist / specialty...</option>
          </select>
          {assignee === '__custom__' && (
            <input
              type="text"
              placeholder="Specialist name or specialty"
              value={customAssignee}
              onChange={(e) => setCustomAssignee(e.target.value)}
              className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 w-48"
            />
          )}
          {projects.length > 0 ? (
            <select
              value={projectChoice || (selectedProjectFilter !== 'all' ? selectedProjectFilter : projects[0]?.name || '')}
              onChange={(e) => setProjectChoice(e.target.value)}
              className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 max-w-[220px]"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name}
                </option>
              ))}
              <option value="__custom__">Custom project name...</option>
            </select>
          ) : null}
          {(projects.length === 0 || projectChoice === '__custom__') && (
            <input
              type="text"
              placeholder="Project name"
              value={customProjectName}
              onChange={(e) => setCustomProjectName(e.target.value)}
              className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 w-44"
            />
          )}
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
          />
          <button
            type="button"
            disabled={!user || !title.trim() || !effectiveStage}
            onClick={() => void handleAddTask()}
            className="inline-flex items-center gap-1.5 px-4 py-2 font-medium rounded bg-teal-600 text-white hover:bg-teal-500 disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Task
          </button>
        </div>

        {showStageManager && (
          <StageManagerPanel onCreated={(createdKey) => setStage(createdKey)} />
        )}
      </div>

      {/* Dynamic Stage Kanban */}
      {workshopStages.length === 0 ? (
        <div className="rounded-lg border border-dashed border-zinc-300 dark:border-zinc-800 p-6 text-center text-xs text-zinc-500">
          All stages were removed. Add a stage in the Stage Manager above to organize production columns.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {workshopStages.map((st) => {
            const items = visibleTasks.filter((tk) => tk.stage === st.key);
            const isEditingCol = editingColumnId === st.id;
            return (
              <div
                key={st.id}
                className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  {isEditingCol ? (
                    <div className="flex items-center gap-1 flex-1 min-w-0">
                      <input
                        type="text"
                        value={editColumnLabel}
                        onChange={(e) => setEditColumnLabel(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && editColumnLabel.trim()) {
                            e.preventDefault();
                            void updateWorkshopStage(st.id, { label: editColumnLabel }).then(() =>
                              setEditingColumnId(null)
                            );
                          } else if (e.key === 'Escape') {
                            setEditingColumnId(null);
                          }
                        }}
                        className="flex-1 min-w-0 px-2 py-0.5 text-xs normal-case font-medium rounded border border-teal-500 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                        autoFocus
                      />
                      <button
                        type="button"
                        disabled={!editColumnLabel.trim()}
                        onClick={() => {
                          void updateWorkshopStage(st.id, { label: editColumnLabel }).then(() =>
                            setEditingColumnId(null)
                          );
                        }}
                        className="p-1 text-teal-500 hover:text-teal-400 cursor-pointer"
                        aria-label={`Save stage ${st.label}`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingColumnId(null)}
                        className="p-1 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                        aria-label="Cancel stage rename"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className="truncate">{st.label}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono">{items.length}</span>
                        <button
                          type="button"
                          disabled={!user}
                          onClick={() => {
                            setEditingColumnId(st.id);
                            setEditColumnLabel(st.label);
                          }}
                          className="p-0.5 text-zinc-400 hover:text-teal-500 disabled:opacity-40 cursor-pointer"
                          aria-label={`Edit ${st.label}`}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={!user}
                          onClick={() => void deleteWorkshopStage(st.id)}
                          className="p-0.5 text-zinc-400 hover:text-rose-400 disabled:opacity-40 cursor-pointer"
                          aria-label={`Delete ${st.label}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
                <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-0.5">
                  {items.length === 0 && (
                    <div className="rounded border border-dashed border-zinc-300 dark:border-zinc-800 p-3 text-[11px] text-zinc-500 text-center">
                      No tasks in {st.label}
                    </div>
                  )}
                  {items.map((tk) => {
                    const isEditing = editingTaskId === tk.id;
                    if (isEditing) {
                      return (
                        <div
                          key={tk.id}
                          className="rounded border border-teal-500/70 bg-white dark:bg-zinc-950 p-3 space-y-2 text-xs"
                        >
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            placeholder="Task title"
                            className="w-full px-2 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                          />
                          <div className="grid grid-cols-2 gap-1.5">
                            <select
                              value={editStage}
                              onChange={(e) => setEditStage(e.target.value)}
                              className="px-2 py-1 text-[11px] rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                            >
                              {workshopStages.map((opt) => (
                                <option key={opt.id} value={opt.key}>
                                  {opt.label}
                                </option>
                              ))}
                              {!activeStageKeys.has(editStage) && (
                                <option value={editStage}>{editStage} (Archived)</option>
                              )}
                            </select>
                            <select
                              value={editStatus}
                              onChange={(e) => setEditStatus(e.target.value as WorkshopTask['status'])}
                              className="px-2 py-1 text-[11px] rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                            >
                              <option value="todo">To Do</option>
                              <option value="in_progress">In Progress</option>
                              <option value="done">Done</option>
                            </select>
                          </div>
                          <select
                            value={editAssignee}
                            onChange={(e) => setEditAssignee(e.target.value)}
                            className="w-full px-2 py-1 text-[11px] rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                          >
                            <option value="">Unassigned</option>
                            {teamMembers.map((m) => (
                              <option key={m.id} value={m.name}>
                                {m.name} ({m.role}{m.specialty ? ` · ${m.specialty}` : ''})
                              </option>
                            ))}
                            <option value="__custom__">+ Type specialist / specialty...</option>
                          </select>
                          {editAssignee === '__custom__' && (
                            <input
                              type="text"
                              value={editCustomAssignee}
                              onChange={(e) => setEditCustomAssignee(e.target.value)}
                              placeholder="Specialist name or specialty"
                              className="w-full px-2 py-1 text-[11px] rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                            />
                          )}
                          {projects.length > 0 ? (
                            <select
                              value={editProjectChoice}
                              onChange={(e) => setEditProjectChoice(e.target.value)}
                              className="w-full px-2 py-1 text-[11px] rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                            >
                              {projects.map((p) => (
                                <option key={p.id} value={p.name}>
                                  {p.name}
                                </option>
                              ))}
                              <option value="__custom__">Custom project...</option>
                            </select>
                          ) : null}
                          {(projects.length === 0 || editProjectChoice === '__custom__') && (
                            <input
                              type="text"
                              value={editCustomProject}
                              onChange={(e) => setEditCustomProject(e.target.value)}
                              placeholder="Project name"
                              className="w-full px-2 py-1 text-[11px] rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                            />
                          )}
                          <input
                            type="date"
                            value={editDueDate}
                            onChange={(e) => setEditDueDate(e.target.value)}
                            className="w-full px-2 py-1 text-[11px] rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                          />
                          <div className="flex items-center justify-end gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={cancelEditTask}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                            >
                              <X className="w-3 h-3" /> Cancel
                            </button>
                            <button
                              type="button"
                              disabled={!editTitle.trim()}
                              onClick={() => void handleSaveEditTask(tk.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded bg-teal-600 text-white hover:bg-teal-500 disabled:opacity-40 cursor-pointer"
                            >
                              <Check className="w-3 h-3" /> Save
                            </button>
                          </div>
                        </div>
                      );
                    }

                    const currentAssignee = tk.assigneeName && tk.assigneeName !== 'Unassigned' ? tk.assigneeName : '';
                    const isUnlistedAssignee = Boolean(currentAssignee && !knownMemberNames.has(currentAssignee));
                    const isInlineCustom = inlineAssignTaskId === tk.id;

                    return (
                      <div
                        key={tk.id}
                        className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3 space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-medium text-zinc-900 dark:text-zinc-100 leading-snug">
                            {tk.title}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditTask(tk)}
                              className="p-1 rounded text-zinc-400 hover:text-teal-500 cursor-pointer"
                              aria-label={`Edit ${tk.title}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteWorkshopTask(tk.id)}
                              className="p-1 rounded text-zinc-400 hover:text-rose-400 cursor-pointer"
                              aria-label={`Delete ${tk.title}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="text-[11px] text-zinc-500 flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-teal-600 dark:text-teal-400">
                            {tk.projectName || 'Atelier Order'}
                          </span>
                          {tk.dueDate && <span className="font-mono text-[10px] shrink-0">{tk.dueDate}</span>}
                        </div>
                        {isInlineCustom ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={inlineAssignValue}
                              onChange={(e) => setInlineAssignValue(e.target.value)}
                              placeholder="Specialist / specialty"
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void updateWorkshopTask(tk.id, {
                                    assigneeName: (inlineAssignValue.trim() || 'Unassigned').slice(0, 140),
                                  }).then(() => setInlineAssignTaskId(null));
                                } else if (e.key === 'Escape') {
                                  setInlineAssignTaskId(null);
                                }
                              }}
                              className="flex-1 min-w-0 px-2 py-1 text-[11px] rounded border border-teal-500 bg-zinc-50 dark:bg-zinc-900"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => {
                                void updateWorkshopTask(tk.id, {
                                  assigneeName: (inlineAssignValue.trim() || 'Unassigned').slice(0, 140),
                                }).then(() => setInlineAssignTaskId(null));
                              }}
                              className="p-1 text-teal-500 hover:text-teal-400 cursor-pointer"
                              aria-label="Save specialist"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setInlineAssignTaskId(null)}
                              className="p-1 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                              aria-label="Cancel specialist edit"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <select
                            value={currentAssignee}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '__custom__') {
                                setInlineAssignTaskId(tk.id);
                                setInlineAssignValue(currentAssignee);
                              } else {
                                void updateWorkshopTask(tk.id, {
                                  assigneeName: (val || 'Unassigned').slice(0, 140),
                                });
                              }
                            }}
                            aria-label={`Assign specialist for ${tk.title}`}
                            className="w-full px-2 py-1 text-[11px] rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                          >
                            <option value="">Assign specialist...</option>
                            {isUnlistedAssignee && (
                              <option value={currentAssignee}>{currentAssignee}</option>
                            )}
                            {teamMembers.map((m) => (
                              <option key={m.id} value={m.name}>
                                {m.name} ({m.role}{m.specialty ? ` · ${m.specialty}` : ''})
                              </option>
                            ))}
                            <option value="__custom__">+ Type specialist / specialty...</option>
                          </select>
                        )}
                        <select
                          value={tk.status}
                          onChange={(e) =>
                            void updateWorkshopTaskStatus(tk.id, e.target.value as WorkshopTask['status'])
                          }
                          className="w-full px-2 py-1 text-[11px] rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                        >
                          <option value="todo">To Do</option>
                          <option value="in_progress">In Progress</option>
                          <option value="done">Done</option>
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {orphanStageTasks.length > 0 && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-amber-500">
                <span>Unassigned Stage</span>
                <span className="font-mono">{orphanStageTasks.length}</span>
              </div>
              <div className="space-y-2.5">
                {orphanStageTasks.map((tk) => (
                  <div
                    key={tk.id}
                    className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-medium text-zinc-900 dark:text-zinc-100 leading-snug">
                        {tk.title}
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteWorkshopTask(tk.id)}
                        className="p-1 rounded text-zinc-400 hover:text-rose-400 cursor-pointer shrink-0"
                        aria-label={`Delete ${tk.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {tk.projectName || 'Atelier Order'} · {tk.assigneeName || 'Unassigned'}
                    </div>
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) {
                          void updateWorkshopTask(tk.id, { stage: e.target.value });
                        }
                      }}
                      className="w-full px-2 py-1 text-[11px] rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                    >
                      <option value="">Move to stage...</option>
                      {workshopStages.map((opt) => (
                        <option key={opt.id} value={opt.key}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function CostEstimatorModule() {
  const {
    user,
    language,
    currency,
    projects,
    fabrics,
    activeProjectId,
    activePieces,
    activeFabric,
    activeFabricColor,
    activeMeasurements,
    activeParams,
    activeProjectName,
    updateProject,
    loadProjectIntoStudio,
    setActiveModule,
    userProfile,
  } = useTailor();
  const t = TRANSLATIONS[language];

  const allFabrics = useMemo(
    () => [
      ...fabrics,
      ...BUILTIN_FABRIC_CATALOG.map((f, idx) => ({
        ...f,
        id: `builtin-${idx}`,
        ownerId: 'catalog',
      })),
    ],
    [fabrics]
  );

  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    () => activeProjectId || projects[0]?.id || ''
  );
  const [pricePerMeter, setPricePerMeter] = useState<number>(activeFabric?.pricePerMeter || 28);
  const [trimsCost, setTrimsCost] = useState<number>(18);
  const [laborHours, setLaborHours] = useState<number>(6.5);
  const [hourlyRate, setHourlyRate] = useState<number>(25);
  const [marginPct, setMarginPct] = useState<number>(30);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [savingCost, setSavingCost] = useState(false);

  useEffect(() => {
    if (activeProjectId && projects.some((p) => p.id === activeProjectId)) {
      setSelectedProjectId(activeProjectId);
    } else if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].id);
    } else if (selectedProjectId && projects.length > 0 && !projects.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(projects[0].id);
    }
  }, [activeProjectId, projects, selectedProjectId]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  const matchedProjectFabric = useMemo(() => {
    if (!selectedProject) return activeFabric;
    if (selectedProject.fabricId) {
      const byId = allFabrics.find((f) => f.id === selectedProject.fabricId);
      if (byId) return byId;
    }
    if (selectedProject.fabricName) {
      const byName = allFabrics.find(
        (f) => f.name.toLowerCase() === selectedProject.fabricName?.toLowerCase()
      );
      if (byName) return byName;
    }
    return activeFabric;
  }, [selectedProject, allFabrics, activeFabric]);

  useEffect(() => {
    if (matchedProjectFabric?.pricePerMeter !== undefined) {
      setPricePerMeter(matchedProjectFabric.pricePerMeter);
    }
  }, [matchedProjectFabric?.id, matchedProjectFabric?.pricePerMeter]);

  const targetPieces = selectedProject ? selectedProject.patternPieces || [] : activePieces;
  const targetMeasurements = {
    ...activeMeasurements,
    ...(selectedProject?.measurements || {}),
  };
  const targetParams = {
    ...activeParams,
    ...(selectedProject?.patternParams || {}),
    garmentCategory: selectedProject?.garmentType || selectedProject?.patternParams?.garmentCategory || activeParams.garmentCategory,
  };
  const targetProjectName = selectedProject?.name || activeProjectName;
  const targetFabricColor = selectedProject?.fabricColor || activeFabricColor;
  const patternReady = selectedProject
    ? isProjectPatternComplete(selectedProject)
    : activePieces.length > 0;

  const calc = calculateMarkerLayout({
    fabricWidthCm: matchedProjectFabric?.widthCm || 150,
    pricePerMeter: Math.max(0, Number(pricePerMeter) || 0),
    napDirectional: false,
    printRepeatCm: 0,
    shrinkageAllowancePct: 2,
    sizeMultipliers: [
      {
        sizeLabel: targetParams.baseSize === 'CUSTOM' ? 'M' : targetParams.baseSize,
        pieces: targetPieces,
        garmentsCount: 1,
      },
    ],
  });

  const costBreakdown = calculateSingleGarmentUnitCost({
    fabricCost: calc.estimatedFabricCost,
    trimsCost,
    laborHours,
    hourlyRate,
    marginPct,
  });

  const handleSaveUnitCostToProject = async (goToOrders = false) => {
    if (!user || !selectedProject || !patternReady) return;
    setSavingCost(true);
    try {
      await updateProject(selectedProject.id, {
        unitMaterialCost: costBreakdown.unitMaterialCost,
        unitLaborCost: costBreakdown.unitLaborCost,
        unitCost: costBreakdown.unitCost,
        costCurrency: currency,
      });
      setSavedNotice(
        `Saved 1-garment cost (${costBreakdown.unitCost.toFixed(2)} ${currency}) to "${selectedProject.name}".`
      );
      if (goToOrders) {
        setActiveModule('orders');
      }
    } finally {
      setSavingCost(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            {t.modules['cost-estimator']}
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Calculate the unit cost of 1 completed garment pattern in your studio currency ({currency}) and save it for client orders &amp; invoices.
          </p>
        </div>
        <div className="px-3 py-1.5 rounded border border-teal-500/30 bg-teal-500/10 text-xs font-mono font-semibold text-teal-600 dark:text-teal-400">
          Studio Currency: {currency}
        </div>
      </div>

      <ActivePatternBar />

      {selectedProject && !patternReady && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5 text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
            <div>
              <div className="font-semibold">
                Pattern not completed for &ldquo;{selectedProject.name}&rdquo;
              </div>
              <p className="text-amber-700 dark:text-amber-300/90 mt-0.5">
                Complete or generate the 2D pattern pieces first, then calculate and save the 1-garment cost.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadProjectIntoStudio(selectedProject, 'pattern-2d')}
            className="px-3 py-1.5 rounded bg-amber-600 text-white font-medium hover:bg-amber-500 cursor-pointer shrink-0"
          >
            Open 2D Pattern Studio
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">1-Garment Cost Inputs</h2>
            <span className="text-[11px] font-mono text-zinc-500">Unit: 1 Garment</span>
          </div>

          {projects.length > 0 && (
            <label className="block space-y-1">
              <span className="text-zinc-500 block">Worked Project (with finished pattern)</span>
              <select
                aria-label="Worked Project for Unit Cost"
                value={selectedProjectId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedProjectId(nextId);
                  setSavedNotice(null);
                  const proj = projects.find((p) => p.id === nextId);
                  if (proj) loadProjectIntoStudio(proj, null);
                }}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.patternPieces?.length || 0} pcs
                    {typeof p.unitCost === 'number' && p.unitCost > 0
                      ? ` · Saved ${p.unitCost.toFixed(2)} ${p.costCurrency || currency}`
                      : ''}
                    )
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-zinc-500 block">Fabric Price / Meter ({currency})</span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={pricePerMeter}
                onChange={(e) => setPricePerMeter(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500 block">Notions &amp; Trims / 1 Garment ({currency})</span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={trimsCost}
                onChange={(e) => setTrimsCost(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500 block">Labor Hours / 1 Garment</span>
              <input
                type="number"
                min={0}
                step="0.5"
                value={laborHours}
                onChange={(e) => setLaborHours(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500 block">Hourly Rate ({currency})</span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={hourlyRate}
                onChange={(e) => setHourlyRate(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500 block">Atelier Margin (%)</span>
              <input
                type="number"
                min={0}
                step="1"
                value={marginPct}
                onChange={(e) => setMarginPct(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums"
              />
            </label>
            <div className="space-y-1">
              <span className="text-zinc-500 block">Account Currency</span>
              <div className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-950/60 text-zinc-700 dark:text-zinc-300 font-mono font-semibold">
                {currency} (Account Default)
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">
              1-Garment Cost Summary — {targetProjectName}
            </h2>
            <span className="text-[11px] font-mono text-zinc-500">
              {targetPieces.length} pieces · {matchedProjectFabric?.name || 'Shell'}
            </span>
          </div>

          <div className="space-y-2 text-xs font-mono tabular-nums">
            <div className="flex justify-between">
              <span className="text-zinc-500 font-sans">
                Fabric ({calc.requiredLengthMeters} m · Waste {calc.wastePct}%)
              </span>
              <span>{calc.estimatedFabricCost.toFixed(2)} {currency}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500 font-sans">Trims &amp; Interfacing (1 garment)</span>
              <span>{trimsCost.toFixed(2)} {currency}</span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span className="font-sans">Total Material / 1 Garment</span>
              <span>{costBreakdown.unitMaterialCost.toFixed(2)} {currency}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500 font-sans">
                Tailoring Labor ({laborHours.toFixed(1)} hrs × {hourlyRate} {currency})
              </span>
              <span>{costBreakdown.unitLaborCost.toFixed(2)} {currency}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500 font-sans">Atelier Margin ({marginPct}%)</span>
              <span>+{costBreakdown.unitMarginAmount.toFixed(2)} {currency}</span>
            </div>
            <div className="flex justify-between border-t border-zinc-200 dark:border-zinc-800 pt-2 text-base font-bold text-teal-600 dark:text-teal-400">
              <span className="font-sans">1-Garment Unit Cost</span>
              <span>{costBreakdown.unitCost.toFixed(2)} {currency}</span>
            </div>
          </div>

          {selectedProject?.unitCost !== undefined && selectedProject.unitCost > 0 && (
            <div className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-[11px] text-zinc-500 flex items-center justify-between gap-2">
              <span>Currently saved on project:</span>
              <span className="font-mono tabular-nums font-semibold text-zinc-800 dark:text-zinc-200">
                {selectedProject.unitCost.toFixed(2)} {selectedProject.costCurrency || currency} / garment
              </span>
            </div>
          )}

          {savedNotice && (
            <div className="rounded border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              disabled={!user || !selectedProject || !patternReady || savingCost}
              onClick={() => void handleSaveUnitCostToProject(false)}
              className="w-full py-2 px-3 text-xs font-medium rounded border border-teal-500 text-teal-600 dark:text-teal-300 hover:bg-teal-500/10 disabled:opacity-40 cursor-pointer"
            >
              {savingCost ? 'Saving...' : 'Save 1-Garment Cost'}
            </button>
            <button
              type="button"
              disabled={!user || !selectedProject || !patternReady || savingCost}
              onClick={() => void handleSaveUnitCostToProject(true)}
              className="w-full py-2 px-3 text-xs font-medium rounded bg-teal-600 text-white hover:bg-teal-500 disabled:opacity-40 cursor-pointer"
            >
              Save &amp; Create Order
            </button>
            <button
              type="button"
              onClick={() =>
                exportTechPackPDF({
                  projectName: targetProjectName,
                  workshopName: userProfile?.workshopName,
                  measurements: targetMeasurements,
                  pieces: targetPieces,
                  params: targetParams,
                  fabric: matchedProjectFabric,
                  fabricColor: targetFabricColor,
                  pricePerMeter,
                  trimsCostOverride: trimsCost,
                  currency,
                })
              }
              className="w-full flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Tech Pack PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function OrdersInvoicesModule() {
  const {
    user,
    language,
    currency,
    orders,
    projects,
    customers,
    activeProjectId,
    userProfile,
    createOrder,
    updateOrder,
    updateOrderStatus,
    deleteOrder,
    loadProjectIntoStudio,
    setActiveModule,
  } = useTailor();
  const t = TRANSLATIONS[language];

  const defaultDueDate = () => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  // Add Order state (only project selection, quantity, due date, and invoice notes are user-editable)
  const [selectedProjectId, setSelectedProjectId] = useState<string>(() =>
    activeProjectId && projects.some((p) => p.id === activeProjectId) ? activeProjectId : ''
  );
  const [quantityInput, setQuantityInput] = useState('1');
  const [customerNameInput, setCustomerNameInput] = useState('');
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [notes, setNotes] = useState('');

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  const selectedProjectDraft = useMemo(
    () => (selectedProject ? deriveOrderDraftFromProject(selectedProject, customers, currency) : null),
    [selectedProject, customers, currency]
  );

  useEffect(() => {
    if (selectedProjectDraft?.customerName) {
      setCustomerNameInput(selectedProjectDraft.customerName);
    }
  }, [selectedProjectDraft?.customerName]);

  // Edit Order state (only quantity, due date, and invoice notes are user-editable)
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [editQuantityInput, setEditQuantityInput] = useState('1');
  const [editDueDate, setEditDueDate] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const createTotals = useMemo(
    () =>
      calculateOrderTotalsFromUnitCost({
        quantity: Number(quantityInput) || 1,
        unitMaterialCost: selectedProjectDraft?.hasSavedUnitCost
          ? selectedProjectDraft.unitMaterialCost
          : 0,
        unitLaborCost: selectedProjectDraft?.hasSavedUnitCost
          ? selectedProjectDraft.unitLaborCost
          : 0,
        unitCost: selectedProjectDraft?.hasSavedUnitCost
          ? selectedProjectDraft.unitCost
          : 0,
      }),
    [quantityInput, selectedProjectDraft]
  );

  const handleCreate = async () => {
    if (!user || !selectedProject || !selectedProjectDraft?.hasSavedUnitCost) return;
    const finalCustomer = customerNameInput.trim() || selectedProjectDraft.customerName.trim() || 'Walk-in Client';
    await createOrder({
      orderNumber: `ATP-${Math.floor(1000 + Math.random() * 9000)}`,
      customerId: selectedProjectDraft.customerId || undefined,
      customerName: finalCustomer,
      projectName: selectedProjectDraft.projectName,
      status: 'pending',
      quantity: createTotals.quantity,
      unitCost: createTotals.unitCost,
      materialCost: createTotals.materialCost,
      laborCost: createTotals.laborCost,
      totalAmount: createTotals.totalAmount,
      currency,
      dueDate,
      notes: notes.trim() || undefined,
    });
    setSelectedProjectId('');
    setQuantityInput('1');
    setCustomerNameInput('');
    setNotes('');
  };

  const startEditOrder = (ord: OrderRecord) => {
    const locked = deriveLockedOrderUnitRates(ord);
    setEditingOrderId(ord.id);
    setEditQuantityInput(String(locked.quantity));
    setEditDueDate(ord.dueDate || '');
    setEditNotes(ord.notes || '');
  };

  const handleSaveEditOrder = async (ord: OrderRecord) => {
    if (!user) return;
    const locked = deriveLockedOrderUnitRates(ord);
    const totals = calculateOrderTotalsFromUnitCost({
      quantity: Number(editQuantityInput) || 1,
      unitMaterialCost: locked.unitMaterialCost,
      unitLaborCost: locked.unitLaborCost,
      unitCost: locked.unitCost,
    });

    await updateOrder(ord.id, {
      quantity: totals.quantity,
      unitCost: totals.unitCost,
      materialCost: totals.materialCost,
      laborCost: totals.laborCost,
      totalAmount: totals.totalAmount,
      dueDate: editDueDate,
      notes: editNotes.trim(),
    });
    setEditingOrderId(null);
  };

  const passiveFieldClass =
    'w-full px-3 py-2 rounded border border-zinc-200 dark:border-zinc-800/80 bg-zinc-100/80 dark:bg-zinc-950/45 text-zinc-500 dark:text-zinc-400 select-none cursor-default truncate';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            {t.modules.orders}
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Select a worked project to automatically load its estimated 1-garment cost and customer, then set quantity, due date, and invoice notes in {currency}.
          </p>
        </div>
        <div className="px-3 py-1.5 rounded border border-teal-500/30 bg-teal-500/10 text-xs font-mono font-semibold text-teal-600 dark:text-teal-400">
          Studio Currency: {currency}
        </div>
      </div>

      {/* Add Order & Invoice Form */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Create Order &amp; Invoice
          </h2>
          <div
            data-testid="order-total-passive"
            className="text-xs font-mono tabular-nums text-teal-600 dark:text-teal-400 font-semibold"
          >
            {createTotals.quantity} pcs × {createTotals.unitCost.toFixed(2)} {currency} = {createTotals.totalAmount.toFixed(2)} {currency}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs items-end">
          <div className="sm:col-span-2 space-y-1">
            <label htmlFor="order-project-select" className="block text-[11px] text-zinc-500">
              Worked Project (auto-fills cost)
            </label>
            {projects.length > 0 ? (
              <select
                id="order-project-select"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              >
                <option value="">Select worked project...</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatCategoryLabel(p.garmentType, { language })}
                    {typeof p.unitCost === 'number' && p.unitCost > 0
                      ? ` · 1 pc = ${p.unitCost.toFixed(2)} ${p.costCurrency || currency}`
                      : ' · Needs cost estimate'}
                    )
                  </option>
                ))}
              </select>
            ) : (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-950/45 text-zinc-500">
                <span className="truncate">No worked projects yet</span>
                <button
                  type="button"
                  onClick={() => setActiveModule('cost-estimator')}
                  className="text-teal-600 dark:text-teal-400 font-medium hover:underline shrink-0 cursor-pointer"
                >
                  Open Cost Estimator
                </button>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="order-customer" className="block text-[11px] text-zinc-700 dark:text-zinc-300 font-medium">
              Customer Name
            </label>
            <input
              id="order-customer"
              type="text"
              value={customerNameInput}
              onChange={(e) => setCustomerNameInput(e.target.value)}
              placeholder="Enter customer name..."
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="order-quantity" className="block text-[11px] text-zinc-700 dark:text-zinc-300 font-medium">
              Quantity (pcs)
            </label>
            <input
              id="order-quantity"
              type="number"
              min={1}
              max={10000}
              step="1"
              value={quantityInput}
              onChange={(e) => setQuantityInput(e.target.value)}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums"
            />
          </div>

          <div className="space-y-1">
            <span className="block text-[11px] text-zinc-500">
              1-Garment Cost ({currency})
            </span>
            <div
              data-testid="order-unit-cost-passive"
              className={`${passiveFieldClass} font-mono tabular-nums`}
            >
              {selectedProjectDraft?.hasSavedUnitCost
                ? selectedProjectDraft.unitCost.toFixed(2)
                : '—'}
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="order-due-date" className="block text-[11px] text-zinc-700 dark:text-zinc-300 font-medium">
              Due Date
            </label>
            <input
              id="order-due-date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="space-y-1">
            <span className="block text-[11px] text-zinc-500">
              Material / 1 Garment ({currency})
            </span>
            <div
              data-testid="order-unit-material-passive"
              className={`${passiveFieldClass} font-mono tabular-nums`}
            >
              {selectedProjectDraft?.hasSavedUnitCost
                ? selectedProjectDraft.unitMaterialCost.toFixed(2)
                : '—'}
            </div>
          </div>

          <div className="space-y-1">
            <span className="block text-[11px] text-zinc-500">
              Labor / 1 Garment ({currency})
            </span>
            <div
              data-testid="order-unit-labor-passive"
              className={`${passiveFieldClass} font-mono tabular-nums`}
            >
              {selectedProjectDraft?.hasSavedUnitCost
                ? selectedProjectDraft.unitLaborCost.toFixed(2)
                : '—'}
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-3 space-y-1">
            <label htmlFor="order-notes" className="block text-[11px] text-zinc-700 dark:text-zinc-300 font-medium">
              Invoice Notes (optional)
            </label>
            <input
              id="order-notes"
              type="text"
              placeholder="Deposit, fitting schedule, trim details..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-1">
            <button
              type="button"
              disabled={!user || !selectedProject || !selectedProjectDraft?.hasSavedUnitCost}
              onClick={() => void handleCreate()}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 font-medium rounded bg-teal-600 text-white hover:bg-teal-500 disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Order</span>
            </button>
          </div>
        </div>

        {selectedProject && selectedProjectDraft && (
          <div className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3">
            {selectedProjectDraft.hasSavedUnitCost ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                  Estimated 1-Garment Cost: <span className="font-mono tabular-nums text-teal-600 dark:text-teal-400">{selectedProjectDraft.unitCost.toFixed(2)} {currency}</span>
                </span>
                <span className="text-zinc-500 font-mono tabular-nums">
                  Mat {selectedProjectDraft.unitMaterialCost.toFixed(2)} · Lab {selectedProjectDraft.unitLaborCost.toFixed(2)} {currency}/pc
                </span>
                {selectedProject.costCurrency && selectedProject.costCurrency !== currency && (
                  <span className="text-amber-500">
                    (Estimated in {selectedProject.costCurrency} — recalculate in Cost Estimator if needed)
                  </span>
                )}
              </div>
            ) : (
              <span className="text-amber-600 dark:text-amber-300">
                Cost estimation is not completed on &ldquo;{selectedProject.name}&rdquo; yet. Calculate its 1-garment cost first to populate this order automatically.
              </span>
            )}
            <button
              type="button"
              onClick={() => loadProjectIntoStudio(selectedProject, 'cost-estimator')}
              className="px-2.5 py-1 rounded border border-teal-500/40 text-teal-600 dark:text-teal-300 hover:bg-teal-500/10 cursor-pointer shrink-0"
            >
              {selectedProjectDraft.hasSavedUnitCost ? 'Adjust in Cost Estimator' : 'Calculate 1-Garment Cost'}
            </button>
          </div>
        )}
      </div>

      {/* Orders & Invoices Table */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 overflow-x-auto">
        {orders.length === 0 ? (
          <div className="py-8 text-center text-xs text-zinc-500">
            No orders yet. Select a worked project above, set garment quantity, due date, and notes, and click Add Order.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 text-left">
                <th className="py-2 pr-4">Order #</th>
                <th className="py-2 pr-4">Customer</th>
                <th className="py-2 pr-4">Project</th>
                <th className="py-2 pr-4">Due Date</th>
                <th className="py-2 pr-4">Total</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {orders.map((ord) => {
                const isEditing = editingOrderId === ord.id;
                if (isEditing) {
                  const lockedRates = deriveLockedOrderUnitRates(ord);
                  const editPreview = calculateOrderTotalsFromUnitCost({
                    quantity: Number(editQuantityInput) || 1,
                    unitMaterialCost: lockedRates.unitMaterialCost,
                    unitLaborCost: lockedRates.unitLaborCost,
                    unitCost: lockedRates.unitCost,
                  });
                  return (
                    <tr key={ord.id} className="bg-teal-500/5">
                      <td colSpan={7} className="py-3 px-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs items-end">
                          <div className="sm:col-span-2 space-y-1">
                            <span className="block text-[11px] text-zinc-500">
                              Project ({ord.orderNumber})
                            </span>
                            <div
                              data-testid="edit-order-project-passive"
                              className="w-full px-2.5 py-1.5 rounded border border-zinc-200 dark:border-zinc-800/80 bg-zinc-100/80 dark:bg-zinc-950/45 text-zinc-500 dark:text-zinc-400 select-none cursor-default truncate"
                            >
                              {ord.projectName}
                            </div>
                          </div>

                          <div className="space-y-1">
                            <span className="block text-[11px] text-zinc-500">Customer</span>
                            <div
                              data-testid="edit-order-customer-passive"
                              className="w-full px-2.5 py-1.5 rounded border border-zinc-200 dark:border-zinc-800/80 bg-zinc-100/80 dark:bg-zinc-950/45 text-zinc-500 dark:text-zinc-400 select-none cursor-default truncate"
                            >
                              {ord.customerName}
                            </div>
                          </div>

                          <div className="space-y-1">
                            <label htmlFor={`edit-order-qty-${ord.id}`} className="block text-[11px] text-zinc-700 dark:text-zinc-300 font-medium">
                              Quantity (pcs)
                            </label>
                            <input
                              id={`edit-order-qty-${ord.id}`}
                              type="number"
                              min={1}
                              max={10000}
                              step="1"
                              value={editQuantityInput}
                              onChange={(e) => setEditQuantityInput(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono tabular-nums"
                            />
                          </div>

                          <div className="space-y-1">
                            <span className="block text-[11px] text-zinc-500">
                              1-Garment Cost ({ord.currency || currency})
                            </span>
                            <div
                              data-testid="edit-order-unit-cost-passive"
                              className="w-full px-2.5 py-1.5 rounded border border-zinc-200 dark:border-zinc-800/80 bg-zinc-100/80 dark:bg-zinc-950/45 text-zinc-500 dark:text-zinc-400 font-mono tabular-nums select-none cursor-default"
                            >
                              {lockedRates.unitCost.toFixed(2)}
                            </div>
                          </div>

                          <div className="space-y-1">
                            <span className="block text-[11px] text-zinc-500">
                              Material / 1 pc ({ord.currency || currency})
                            </span>
                            <div
                              data-testid="edit-order-unit-material-passive"
                              className="w-full px-2.5 py-1.5 rounded border border-zinc-200 dark:border-zinc-800/80 bg-zinc-100/80 dark:bg-zinc-950/45 text-zinc-500 dark:text-zinc-400 font-mono tabular-nums select-none cursor-default"
                            >
                              {lockedRates.unitMaterialCost.toFixed(2)}
                            </div>
                          </div>

                          <div className="space-y-1">
                            <span className="block text-[11px] text-zinc-500">
                              Labor / 1 pc ({ord.currency || currency})
                            </span>
                            <div
                              data-testid="edit-order-unit-labor-passive"
                              className="w-full px-2.5 py-1.5 rounded border border-zinc-200 dark:border-zinc-800/80 bg-zinc-100/80 dark:bg-zinc-950/45 text-zinc-500 dark:text-zinc-400 font-mono tabular-nums select-none cursor-default"
                            >
                              {lockedRates.unitLaborCost.toFixed(2)}
                            </div>
                          </div>

                          <div className="space-y-1">
                            <label htmlFor={`edit-order-due-${ord.id}`} className="block text-[11px] text-zinc-700 dark:text-zinc-300 font-medium">
                              Due Date
                            </label>
                            <input
                              id={`edit-order-due-${ord.id}`}
                              type="date"
                              value={editDueDate}
                              onChange={(e) => setEditDueDate(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                            />
                          </div>

                          <div className="space-y-1">
                            <span className="block text-[11px] text-zinc-500">Status</span>
                            <div
                              data-testid="edit-order-status-passive"
                              className="w-full px-2.5 py-1.5 rounded border border-zinc-200 dark:border-zinc-800/80 bg-zinc-100/80 dark:bg-zinc-950/45 text-zinc-500 dark:text-zinc-400 capitalize select-none cursor-default"
                            >
                              {ord.status}
                            </div>
                          </div>

                          <div className="sm:col-span-2 space-y-1">
                            <label htmlFor={`edit-order-notes-${ord.id}`} className="block text-[11px] text-zinc-700 dark:text-zinc-300 font-medium">
                              Invoice Notes
                            </label>
                            <input
                              id={`edit-order-notes-${ord.id}`}
                              type="text"
                              value={editNotes}
                              onChange={(e) => setEditNotes(e.target.value)}
                              placeholder="Invoice notes"
                              className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                            />
                          </div>

                          <div className="sm:col-span-2 flex items-center justify-between gap-2 pt-1">
                            <span className="font-mono tabular-nums text-teal-500 font-semibold">
                              {editPreview.quantity} pcs × {editPreview.unitCost.toFixed(2)} = {editPreview.totalAmount.toFixed(2)} {ord.currency || currency}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingOrderId(null)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" /> Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSaveEditOrder(ord)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 font-medium rounded bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" /> Save
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr key={ord.id}>
                    <td className="py-2.5 pr-4 font-mono text-xs">{ord.orderNumber}</td>
                    <td className="py-2.5 pr-4">{ord.customerName}</td>
                    <td className="py-2.5 pr-4">
                      <div className="font-medium text-zinc-900 dark:text-zinc-100">
                        {ord.projectName}
                      </div>
                      {ord.notes && (
                        <div className="text-[11px] text-zinc-500 truncate max-w-[220px]">
                          {ord.notes}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs tabular-nums">
                      {ord.dueDate || '—'}
                    </td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums">
                      <div>
                        {ord.totalAmount.toFixed(2)} {ord.currency}
                      </div>
                      <div className="text-[10px] text-zinc-500">
                        {ord.quantity && ord.unitCost
                          ? `${ord.quantity} pcs × ${ord.unitCost.toFixed(2)} · `
                          : ''}
                        Mat {ord.materialCost.toFixed(0)} · Lab {ord.laborCost.toFixed(0)}
                      </div>
                    </td>
                    <td className="py-2.5 pr-4">
                      <select
                        aria-label={`Status for ${ord.orderNumber}`}
                        value={ord.status}
                        onChange={(e) =>
                          void updateOrderStatus(ord.id, e.target.value as OrderRecord['status'])
                        }
                        className="px-2 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                      >
                        <option value="pending">Pending</option>
                        <option value="cutting">Cutting</option>
                        <option value="sewing">Sewing</option>
                        <option value="finishing">Finishing</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => exportInvoicePDF(ord, userProfile?.workshopName)}
                          aria-label={`Export PDF invoice for ${ord.orderNumber}`}
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border border-zinc-300 dark:border-zinc-700 text-teal-600 dark:text-teal-400 hover:border-teal-500 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" /> PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditOrder(ord)}
                          aria-label={`Edit ${ord.orderNumber}`}
                          className="p-1.5 rounded text-zinc-400 hover:text-teal-500 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteOrder(ord.id)}
                          aria-label={`Delete ${ord.orderNumber}`}
                          className="p-1.5 rounded text-zinc-400 hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export function TeamWorkshopModule() {
  const {
    user,
    language,
    teamMembers,
    projects,
    workshopTasks,
    workshopStages,
    createTeamMember,
    updateTeamMember,
    deleteTeamMember,
    createWorkshopTask,
    updateWorkshopTask,
    deleteWorkshopTask,
    loadProjectIntoStudio,
  } = useTailor();
  const t = TRANSLATIONS[language];

  const defaultDueDate = () => new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);

  // Team member Add / Edit state
  const [name, setName] = useState('');
  const [role, setRole] = useState('Pattern Maker');
  const [specialty, setSpecialty] = useState('');
  const [status, setStatus] = useState<'active' | 'on_leave'>('active');

  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editMemberName, setEditMemberName] = useState('');
  const [editMemberRole, setEditMemberRole] = useState('Pattern Maker');
  const [editMemberSpecialty, setEditMemberSpecialty] = useState('');
  const [editMemberStatus, setEditMemberStatus] = useState<'active' | 'on_leave'>('active');

  const taskFormRef = useRef<HTMLDivElement | null>(null);
  const taskTitleInputRef = useRef<HTMLInputElement | null>(null);

  // Project-based Task Organizer state
  const [selectedProjectName, setSelectedProjectName] = useState<string>('all');
  const [selectedAssigneeFilter, setSelectedAssigneeFilter] = useState<string>('all');
  const [showStageManager, setShowStageManager] = useState(false);
  const [stageExpandOverrides, setStageExpandOverrides] = useState<Record<string, boolean>>({});

  const [taskTitle, setTaskTitle] = useState('');
  const [taskStage, setTaskStage] = useState<string>('cutting');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [taskCustomAssignee, setTaskCustomAssignee] = useState('');
  const [taskProjectChoice, setTaskProjectChoice] = useState('');
  const [taskCustomProject, setTaskCustomProject] = useState('');
  const [taskDueDate, setTaskDueDate] = useState(defaultDueDate);

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTaskTitle, setEditTaskTitle] = useState('');
  const [editTaskStage, setEditTaskStage] = useState<string>('cutting');
  const [editTaskAssignee, setEditTaskAssignee] = useState('');
  const [editTaskCustomAssignee, setEditTaskCustomAssignee] = useState('');
  const [editTaskProjectChoice, setEditTaskProjectChoice] = useState('');
  const [editTaskCustomProject, setEditTaskCustomProject] = useState('');
  const [editTaskStatus, setEditTaskStatus] = useState<WorkshopTask['status']>('todo');
  const [editTaskDueDate, setEditTaskDueDate] = useState('');

  const [inlineAssignTaskId, setInlineAssignTaskId] = useState<string | null>(null);
  const [inlineAssignValue, setInlineAssignValue] = useState('');

  const effectiveTaskStage = useMemo(() => {
    if (workshopStages.some((st) => st.key === taskStage)) return taskStage;
    return workshopStages[0]?.key || '';
  }, [workshopStages, taskStage]);

  const stageLabelByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const st of workshopStages) {
      map.set(st.key, st.label);
    }
    return map;
  }, [workshopStages]);

  const knownMemberNames = useMemo(
    () => new Set(teamMembers.map((m) => m.name)),
    [teamMembers]
  );

  const focusTaskComposer = (opts?: { stageKey?: string; assigneeName?: string }) => {
    if (opts?.stageKey) {
      setTaskStage(opts.stageKey);
      setStageExpandOverrides((prev) => ({ ...prev, [opts.stageKey!]: true }));
    }
    if (opts?.assigneeName !== undefined) {
      setTaskAssignee(opts.assigneeName);
      setTaskCustomAssignee('');
      if (selectedAssigneeFilter !== 'all' && selectedAssigneeFilter !== opts.assigneeName) {
        setSelectedAssigneeFilter('all');
      }
    }
    taskFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      taskTitleInputRef.current?.focus();
    }, 120);
  };

  const handleAddMember = async () => {
    if (!user || !name.trim()) return;
    await createTeamMember({
      name: name.trim().slice(0, 140),
      role: (role || 'Pattern Maker').slice(0, 80),
      specialty: (specialty.trim() || 'General Tailoring').slice(0, 120),
      status,
    });
    setName('');
    setSpecialty('');
    setStatus('active');
  };

  const startEditMember = (m: (typeof teamMembers)[number]) => {
    setEditingMemberId(m.id);
    setEditMemberName(m.name);
    setEditMemberRole(m.role);
    setEditMemberSpecialty(m.specialty || '');
    setEditMemberStatus(m.status);
  };

  const handleSaveMember = async (memberId: string) => {
    if (!user || !editMemberName.trim()) return;
    await updateTeamMember(memberId, {
      name: editMemberName.trim().slice(0, 140),
      role: (editMemberRole || 'Pattern Maker').slice(0, 80),
      specialty: (editMemberSpecialty.trim() || 'General Tailoring').slice(0, 120),
      status: editMemberStatus,
    });
    setEditingMemberId(null);
  };

  const resolvedTaskAssignee =
    taskAssignee === '__custom__'
      ? taskCustomAssignee.trim() || 'Unassigned'
      : taskAssignee || 'Unassigned';

  const resolvedTaskProject =
    taskProjectChoice === '__custom__'
      ? taskCustomProject.trim() || 'Atelier Order'
      : taskProjectChoice ||
        (selectedProjectName !== 'all' ? selectedProjectName : '') ||
        projects[0]?.name ||
        'Atelier Order';

  const handleAddTask = async () => {
    if (!user || !taskTitle.trim() || !effectiveTaskStage) return;
    await createWorkshopTask({
      title: taskTitle.trim().slice(0, 160),
      stage: effectiveTaskStage,
      assigneeName: resolvedTaskAssignee.slice(0, 140),
      projectName: resolvedTaskProject.slice(0, 160),
      status: 'todo',
      dueDate: (taskDueDate || defaultDueDate()).slice(0, 32),
    });
    setTaskTitle('');
    setTaskCustomProject('');
    if (taskAssignee === '__custom__') {
      setTaskCustomAssignee('');
      setTaskAssignee('');
    }
    setStageExpandOverrides((prev) => ({ ...prev, [effectiveTaskStage]: true }));
  };

  const startEditTask = (tk: WorkshopTask) => {
    setEditingTaskId(tk.id);
    setEditTaskTitle(tk.title);
    setEditTaskStage(tk.stage);
    const currentAssignee = tk.assigneeName && tk.assigneeName !== 'Unassigned' ? tk.assigneeName : '';
    if (!currentAssignee) {
      setEditTaskAssignee('');
      setEditTaskCustomAssignee('');
    } else if (knownMemberNames.has(currentAssignee)) {
      setEditTaskAssignee(currentAssignee);
      setEditTaskCustomAssignee('');
    } else {
      setEditTaskAssignee('__custom__');
      setEditTaskCustomAssignee(currentAssignee);
    }
    const tkProj = tk.projectName || '';
    const matchesExisting = projects.some((p) => p.name === tkProj);
    if (matchesExisting) {
      setEditTaskProjectChoice(tkProj);
      setEditTaskCustomProject('');
    } else if (projects.length > 0 && tkProj) {
      setEditTaskProjectChoice('__custom__');
      setEditTaskCustomProject(tkProj);
    } else {
      setEditTaskProjectChoice(projects[0]?.name || '__custom__');
      setEditTaskCustomProject(tkProj);
    }
    setEditTaskStatus(tk.status);
    setEditTaskDueDate(tk.dueDate || '');
  };

  const handleSaveTask = async (taskId: string) => {
    if (!user || !editTaskTitle.trim()) return;
    const nextProject =
      editTaskProjectChoice === '__custom__'
        ? editTaskCustomProject.trim() || 'Atelier Order'
        : editTaskProjectChoice || editTaskCustomProject.trim() || 'Atelier Order';
    const nextAssignee =
      editTaskAssignee === '__custom__'
        ? editTaskCustomAssignee.trim() || 'Unassigned'
        : editTaskAssignee || 'Unassigned';
    await updateWorkshopTask(taskId, {
      title: editTaskTitle.trim().slice(0, 160),
      stage: editTaskStage,
      assigneeName: nextAssignee.slice(0, 140),
      projectName: nextProject.slice(0, 160),
      status: editTaskStatus,
      dueDate: editTaskDueDate.trim().slice(0, 32),
    });
    setEditingTaskId(null);
  };

  const filteredTasks = useMemo(() => {
    return workshopTasks.filter((tk) => {
      if (selectedProjectName !== 'all' && tk.projectName !== selectedProjectName) return false;
      if (selectedAssigneeFilter !== 'all' && tk.assigneeName !== selectedAssigneeFilter) return false;
      return true;
    });
  }, [workshopTasks, selectedProjectName, selectedAssigneeFilter]);

  const tasksByStage = useMemo(() => {
    const grouped = new Map<string, WorkshopTask[]>();
    for (const st of workshopStages) {
      grouped.set(st.key, []);
    }
    const orphan: WorkshopTask[] = [];
    for (const tk of filteredTasks) {
      const list = grouped.get(tk.stage);
      if (list) {
        list.push(tk);
      } else {
        orphan.push(tk);
      }
    }
    return { grouped, orphan };
  }, [filteredTasks, workshopStages]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
          {t.modules.team}
        </h1>
        <p className="text-xs text-zinc-500 mt-1">
          Manage tailors and workshop specialists, view worked projects, and organize team tasks across every garment order.
        </p>
      </div>

      {/* Add Team Specialist Form */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3 text-xs">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Add Team Specialist
        </h2>
        <div className="flex flex-wrap gap-3">
          <input
            type="text"
            placeholder="Specialist name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="flex-1 min-w-[180px] px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
          >
            <option value="Master Tailor">Master Tailor</option>
            <option value="Pattern Maker">Pattern Maker</option>
            <option value="Cutter">Cutter</option>
            <option value="Seamstress">Seamstress</option>
            <option value="Finisher">Finisher</option>
            <option value="QC Inspector">QC Inspector</option>
          </select>
          <input
            type="text"
            placeholder="Specialty (e.g. Bridal & Silk)"
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
            className="flex-1 min-w-[180px] px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
          />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'active' | 'on_leave')}
            className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
          >
            <option value="active">Active</option>
            <option value="on_leave">On Leave</option>
          </select>
          <button
            type="button"
            disabled={!user || !name.trim()}
            onClick={() => void handleAddMember()}
            className="inline-flex items-center gap-1.5 px-4 py-2 font-medium rounded bg-teal-600 text-white hover:bg-teal-500 disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Member
          </button>
        </div>
      </div>

      {/* Team Members Grid with Edit & Delete */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {teamMembers.map((m) => {
          const memberTasks = workshopTasks.filter((tk) => tk.assigneeName === m.name);
          const openCount = memberTasks.filter((tk) => tk.status !== 'done').length;
          const memberProjects = Array.from(
            new Set(memberTasks.map((tk) => tk.projectName).filter(Boolean))
          ) as string[];
          const isEditing = editingMemberId === m.id;

          if (isEditing) {
            return (
              <div
                key={m.id}
                className="rounded-lg border border-teal-500/70 bg-white dark:bg-zinc-900 p-4 space-y-2.5 text-xs"
              >
                <input
                  type="text"
                  value={editMemberName}
                  onChange={(e) => setEditMemberName(e.target.value)}
                  placeholder="Specialist name"
                  className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={editMemberRole}
                    onChange={(e) => setEditMemberRole(e.target.value)}
                    className="px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  >
                    <option value="Master Tailor">Master Tailor</option>
                    <option value="Pattern Maker">Pattern Maker</option>
                    <option value="Cutter">Cutter</option>
                    <option value="Seamstress">Seamstress</option>
                    <option value="Finisher">Finisher</option>
                    <option value="QC Inspector">QC Inspector</option>
                  </select>
                  <select
                    value={editMemberStatus}
                    onChange={(e) => setEditMemberStatus(e.target.value as 'active' | 'on_leave')}
                    className="px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  >
                    <option value="active">Active</option>
                    <option value="on_leave">On Leave</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={editMemberSpecialty}
                  onChange={(e) => setEditMemberSpecialty(e.target.value)}
                  placeholder="Specialty"
                  className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingMemberId(null)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    <X className="w-3 h-3" /> Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!editMemberName.trim()}
                    onClick={() => void handleSaveMember(m.id)}
                    className="inline-flex items-center gap-1 px-3 py-1 font-medium rounded bg-teal-600 text-white hover:bg-teal-500 disabled:opacity-40 cursor-pointer"
                  >
                    <Check className="w-3 h-3" /> Save
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={m.id}
              className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {m.name}
                  </div>
                  <div className="text-xs text-teal-500 font-medium">{m.role}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditMember(m)}
                    className="p-1 rounded text-zinc-400 hover:text-teal-500 cursor-pointer"
                    aria-label={`Edit ${m.name}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteTeamMember(m.id)}
                    className="p-1 rounded text-zinc-400 hover:text-rose-400 cursor-pointer"
                    aria-label={`Delete ${m.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="text-xs text-zinc-500 flex items-center justify-between gap-2">
                <span className="truncate">{m.specialty || 'General Tailoring'}</span>
                <span
                  className={`px-2 py-0.5 text-[10px] font-medium rounded shrink-0 ${
                    m.status === 'active'
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : 'bg-amber-500/15 text-amber-500'
                  }`}
                >
                  {m.status === 'active' ? 'Active' : 'On Leave'}
                </span>
              </div>

              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between text-zinc-500">
                  <span>
                    {memberTasks.length} {memberTasks.length === 1 ? 'task' : 'tasks'} ({openCount} open)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedAssigneeFilter((prev) => (prev === m.name ? 'all' : m.name))
                      }
                      className="text-zinc-500 hover:text-teal-500 cursor-pointer"
                    >
                      {selectedAssigneeFilter === m.name ? 'Filtered' : 'View Tasks'}
                    </button>
                    <button
                      type="button"
                      onClick={() => focusTaskComposer({ assigneeName: m.name })}
                      className="px-2 py-0.5 rounded border border-teal-500/50 text-teal-600 dark:text-teal-400 hover:bg-teal-500/10 cursor-pointer"
                    >
                      + Task
                    </button>
                  </div>
                </div>
                {memberProjects.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {memberProjects.map((projName) => (
                      <button
                        key={projName}
                        type="button"
                        onClick={() => setSelectedProjectName(projName)}
                        className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-teal-500 cursor-pointer truncate max-w-[180px]"
                      >
                        {projName}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Worked Projects & Team Task Organizer */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-teal-500" />
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Worked Projects &amp; Team Task Organizer ({projects.length})
              </h2>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Select a worked project to organize your workshop team and assign, edit, or remove tasks.
            </p>
          </div>
          {(selectedProjectName !== 'all' || selectedAssigneeFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSelectedProjectName('all');
                setSelectedAssigneeFilter('all');
              }}
              className="px-3 py-1 text-xs font-medium rounded border border-zinc-300 dark:border-zinc-700 hover:border-teal-500 cursor-pointer"
            >
              Show All Projects &amp; Team ({workshopTasks.length})
            </button>
          )}
        </div>

        {/* Worked Projects Grid */}
        {projects.length === 0 ? (
          <div className="rounded border border-dashed border-zinc-300 dark:border-zinc-800 p-4 text-xs text-zinc-500 text-center">
            No worked projects saved yet. Projects saved from 2D CAD, Photo AI, or Projects appear here automatically.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {projects.map((p) => {
              const projTasks = workshopTasks.filter((tk) => tk.projectName === p.name);
              const doneTasks = projTasks.filter((tk) => tk.status === 'done').length;
              const assignedPeople = Array.from(
                new Set(
                  projTasks
                    .map((tk) => tk.assigneeName)
                    .filter((a): a is string => Boolean(a && a !== 'Unassigned'))
                )
              );
              const isSelected = selectedProjectName === p.name;

              return (
                <div
                  key={p.id}
                  className={`rounded-lg border p-3.5 space-y-2.5 transition-colors ${
                    isSelected
                      ? 'border-teal-500 bg-teal-500/5 ring-1 ring-teal-500/30'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProjectName((prev) => (prev === p.name ? 'all' : p.name));
                        setTaskProjectChoice(p.name);
                      }}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {p.name}
                      </div>
                      <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                        {p.customerName || 'Standard Block'} ·{' '}
                        {formatCategoryLabel(p.garmentType, { language })}
                      </div>
                    </button>
                    <span className="px-2 py-0.5 text-[10px] font-medium rounded bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 shrink-0">
                      {p.status.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                    <span className="font-mono">
                      {projTasks.length} {projTasks.length === 1 ? 'task' : 'tasks'} · {doneTasks} done
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedProjectName(p.name);
                          setTaskProjectChoice(p.name);
                        }}
                        className="px-2 py-0.5 rounded border border-teal-500/50 text-teal-600 dark:text-teal-400 hover:bg-teal-500/10 cursor-pointer"
                      >
                        {isSelected ? 'Selected' : 'Assign Tasks'}
                      </button>
                      <button
                        type="button"
                        onClick={() => loadProjectIntoStudio(p, 'pattern-2d')}
                        className="px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-teal-500 cursor-pointer"
                      >
                        2D
                      </button>
                      <button
                        type="button"
                        onClick={() => loadProjectIntoStudio(p, 'studio-3d')}
                        className="px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-teal-500 cursor-pointer"
                      >
                        3D
                      </button>
                    </div>
                  </div>

                  {assignedPeople.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1 border-t border-zinc-200 dark:border-zinc-800/80">
                      {assignedPeople.map((person) => (
                        <span
                          key={person}
                          className="px-1.5 py-0.5 text-[10px] rounded bg-teal-500/10 text-teal-600 dark:text-teal-400"
                        >
                          {person}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Add Task under Worked Project */}
        <div
          ref={taskFormRef}
          className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3.5 space-y-2.5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold text-zinc-900 dark:text-zinc-100">
              Assign Team Task to Project
            </div>
            <button
              type="button"
              onClick={() => setShowStageManager((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded border border-zinc-300 dark:border-zinc-700 hover:border-teal-500 text-zinc-700 dark:text-zinc-300 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {showStageManager ? 'Hide Stages' : 'Edit Stages'}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={taskTitleInputRef}
              type="text"
              placeholder="Task description (e.g. Cut bodice & collar facing)"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              className="flex-1 min-w-[200px] px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
            />
            <select
              value={effectiveTaskStage}
              onChange={(e) => setTaskStage(e.target.value)}
              className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
            >
              {workshopStages.length === 0 ? (
                <option value="">No stages available</option>
              ) : (
                workshopStages.map((st) => (
                  <option key={st.id} value={st.key}>
                    {st.label}
                  </option>
                ))
              )}
            </select>
            <select
              value={taskAssignee}
              onChange={(e) => setTaskAssignee(e.target.value)}
              className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
            >
              <option value="">Assign specialist...</option>
              {teamMembers.map((m) => (
                <option key={m.id} value={m.name}>
                  {m.name} ({m.role}{m.specialty ? ` · ${m.specialty}` : ''})
                </option>
              ))}
              <option value="__custom__">+ Type specialist / specialty...</option>
            </select>
            {taskAssignee === '__custom__' && (
              <input
                type="text"
                placeholder="Specialist name or specialty"
                value={taskCustomAssignee}
                onChange={(e) => setTaskCustomAssignee(e.target.value)}
                className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 w-48"
              />
            )}
            {projects.length > 0 ? (
              <select
                value={taskProjectChoice || (selectedProjectName !== 'all' ? selectedProjectName : projects[0]?.name || '')}
                onChange={(e) => setTaskProjectChoice(e.target.value)}
                className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 max-w-[220px]"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
                <option value="__custom__">Custom project name...</option>
              </select>
            ) : null}
            {(projects.length === 0 || taskProjectChoice === '__custom__') && (
              <input
                type="text"
                placeholder="Project name"
                value={taskCustomProject}
                onChange={(e) => setTaskCustomProject(e.target.value)}
                className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 w-44"
              />
            )}
            <input
              type="date"
              value={taskDueDate}
              onChange={(e) => setTaskDueDate(e.target.value)}
              className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
            />
            <button
              type="button"
              disabled={!user || !taskTitle.trim() || !effectiveTaskStage}
              onClick={() => void handleAddTask()}
              className="inline-flex items-center gap-1.5 px-4 py-2 font-medium rounded bg-teal-600 text-white hover:bg-teal-500 disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Task
            </button>
          </div>

          {showStageManager && (
            <StageManagerPanel onCreated={(createdKey) => setTaskStage(createdKey)} />
          )}
        </div>

        {/* Stage-Grouped Team Tasks List with Add / Edit / Delete & Inline Specialist Assignment */}
        <div className="space-y-3">
          {filteredTasks.length === 0 ? (
            <div className="rounded border border-dashed border-zinc-300 dark:border-zinc-800 p-4 text-xs text-zinc-500 text-center">
              No workshop tasks match the current selection. Add a task above to assign team members.
            </div>
          ) : (
            <div className="space-y-3">
              {workshopStages.map((st) => {
                const stageTasks = tasksByStage.grouped.get(st.key) || [];
                const doneCount = stageTasks.filter((tk) => tk.status === 'done').length;
                const isExpanded =
                  stageExpandOverrides[st.key] !== undefined
                    ? stageExpandOverrides[st.key]
                    : stageTasks.length > 0;

                return (
                  <div
                    key={st.id}
                    className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 overflow-hidden"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-zinc-100/80 dark:bg-zinc-900/90 border-b border-zinc-200/80 dark:border-zinc-800/80">
                      <button
                        type="button"
                        onClick={() =>
                          setStageExpandOverrides((prev) => ({
                            ...prev,
                            [st.key]: !isExpanded,
                          }))
                        }
                        className="flex items-center gap-2 text-left cursor-pointer min-w-0"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-zinc-500 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
                        )}
                        <span className="text-xs font-semibold uppercase tracking-wide text-zinc-800 dark:text-zinc-100">
                          {st.label}
                        </span>
                        <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded bg-teal-500/15 text-teal-600 dark:text-teal-400">
                          {stageTasks.length}
                        </span>
                        {stageTasks.length > 0 && (
                          <span className="text-[11px] text-zinc-500 font-mono">
                            ({doneCount}/{stageTasks.length} done)
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => focusTaskComposer({ stageKey: st.key })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-teal-500/40 text-teal-600 dark:text-teal-400 hover:bg-teal-500/10 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> Add to {st.label}
                      </button>
                    </div>

                    {isExpanded && (
                      stageTasks.length === 0 ? (
                        <div className="px-3.5 py-3 text-[11px] text-zinc-500">
                          No tasks in {st.label}.
                        </div>
                      ) : (
                        <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80 max-h-[460px] overflow-y-auto">
                          {stageTasks.map((tk, index) => {
                            const isEditing = editingTaskId === tk.id;
                            if (isEditing) {
                              return (
                                <div
                                  key={tk.id}
                                  className="p-3.5 bg-white dark:bg-zinc-900/70 space-y-2 text-xs"
                                >
                                  <input
                                    type="text"
                                    value={editTaskTitle}
                                    onChange={(e) => setEditTaskTitle(e.target.value)}
                                    placeholder="Task title"
                                    className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                                  />
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <select
                                      value={editTaskStage}
                                      onChange={(e) => setEditTaskStage(e.target.value)}
                                      className="px-2 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                                    >
                                      {workshopStages.map((opt) => (
                                        <option key={opt.id} value={opt.key}>
                                          {opt.label}
                                        </option>
                                      ))}
                                      {!stageLabelByKey.has(editTaskStage) && (
                                        <option value={editTaskStage}>{editTaskStage} (Archived)</option>
                                      )}
                                    </select>
                                    <select
                                      value={editTaskStatus}
                                      onChange={(e) => setEditTaskStatus(e.target.value as WorkshopTask['status'])}
                                      className="px-2 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                                    >
                                      <option value="todo">To Do</option>
                                      <option value="in_progress">In Progress</option>
                                      <option value="done">Done</option>
                                    </select>
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <select
                                      value={editTaskAssignee}
                                      onChange={(e) => setEditTaskAssignee(e.target.value)}
                                      className="px-2 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                                    >
                                      <option value="">Unassigned</option>
                                      {teamMembers.map((m) => (
                                        <option key={m.id} value={m.name}>
                                          {m.name} ({m.role}{m.specialty ? ` · ${m.specialty}` : ''})
                                        </option>
                                      ))}
                                      <option value="__custom__">+ Type specialist / specialty...</option>
                                    </select>
                                    <input
                                      type="date"
                                      value={editTaskDueDate}
                                      onChange={(e) => setEditTaskDueDate(e.target.value)}
                                      className="px-2 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                                    />
                                  </div>
                                  {editTaskAssignee === '__custom__' && (
                                    <input
                                      type="text"
                                      value={editTaskCustomAssignee}
                                      onChange={(e) => setEditTaskCustomAssignee(e.target.value)}
                                      placeholder="Specialist name or specialty"
                                      className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                                    />
                                  )}
                                  {projects.length > 0 ? (
                                    <select
                                      value={editTaskProjectChoice}
                                      onChange={(e) => setEditTaskProjectChoice(e.target.value)}
                                      className="w-full px-2 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                                    >
                                      {projects.map((p) => (
                                        <option key={p.id} value={p.name}>
                                          {p.name}
                                        </option>
                                      ))}
                                      <option value="__custom__">Custom project...</option>
                                    </select>
                                  ) : null}
                                  {(projects.length === 0 || editTaskProjectChoice === '__custom__') && (
                                    <input
                                      type="text"
                                      value={editTaskCustomProject}
                                      onChange={(e) => setEditTaskCustomProject(e.target.value)}
                                      placeholder="Project name"
                                      className="w-full px-2 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                                    />
                                  )}
                                  <div className="flex items-center justify-end gap-2 pt-1">
                                    <button
                                      type="button"
                                      onClick={() => setEditingTaskId(null)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                                    >
                                      <X className="w-3 h-3" /> Cancel
                                    </button>
                                    <button
                                      type="button"
                                      disabled={!editTaskTitle.trim()}
                                      onClick={() => void handleSaveTask(tk.id)}
                                      className="inline-flex items-center gap-1 px-3 py-1 font-medium rounded bg-teal-600 text-white hover:bg-teal-500 disabled:opacity-40 cursor-pointer"
                                    >
                                      <Check className="w-3 h-3" /> Save
                                    </button>
                                  </div>
                                </div>
                              );
                            }

                            const currentAssignee =
                              tk.assigneeName && tk.assigneeName !== 'Unassigned' ? tk.assigneeName : '';
                            const isUnlistedAssignee = Boolean(
                              currentAssignee && !knownMemberNames.has(currentAssignee)
                            );
                            const isInlineCustom = inlineAssignTaskId === tk.id;

                            return (
                              <div
                                key={tk.id}
                                className="px-3.5 py-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 text-xs hover:bg-zinc-100/50 dark:hover:bg-zinc-900/40"
                              >
                                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                  <span className="font-mono text-[11px] text-zinc-400 pt-0.5 shrink-0 w-5">
                                    {index + 1}.
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                      {tk.title}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500 mt-0.5">
                                      <span className="text-teal-600 dark:text-teal-400 font-medium truncate">
                                        {tk.projectName || 'Atelier Order'}
                                      </span>
                                      {tk.dueDate && (
                                        <span className="font-mono text-[10px]">{tk.dueDate}</span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 shrink-0 pl-7 lg:pl-0">
                                  {isInlineCustom ? (
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="text"
                                        value={inlineAssignValue}
                                        onChange={(e) => setInlineAssignValue(e.target.value)}
                                        placeholder="Specialist / specialty"
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            e.preventDefault();
                                            void updateWorkshopTask(tk.id, {
                                              assigneeName: (inlineAssignValue.trim() || 'Unassigned').slice(0, 140),
                                            }).then(() => setInlineAssignTaskId(null));
                                          } else if (e.key === 'Escape') {
                                            setInlineAssignTaskId(null);
                                          }
                                        }}
                                        className="px-2 py-1 text-[11px] rounded border border-teal-500 bg-white dark:bg-zinc-900 w-40"
                                        autoFocus
                                      />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          void updateWorkshopTask(tk.id, {
                                            assigneeName: (inlineAssignValue.trim() || 'Unassigned').slice(0, 140),
                                          }).then(() => setInlineAssignTaskId(null));
                                        }}
                                        className="p-1 text-teal-500 hover:text-teal-400 cursor-pointer"
                                        aria-label="Save specialist"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setInlineAssignTaskId(null)}
                                        className="p-1 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                                        aria-label="Cancel specialist edit"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  ) : (
                                    <select
                                      value={currentAssignee}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        if (val === '__custom__') {
                                          setInlineAssignTaskId(tk.id);
                                          setInlineAssignValue(currentAssignee);
                                        } else {
                                          void updateWorkshopTask(tk.id, {
                                            assigneeName: (val || 'Unassigned').slice(0, 140),
                                          });
                                        }
                                      }}
                                      aria-label={`Assign specialist for ${tk.title}`}
                                      className="px-2 py-1 text-[11px] rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 max-w-[200px]"
                                    >
                                      <option value="">Assign specialist...</option>
                                      {isUnlistedAssignee && (
                                        <option value={currentAssignee}>{currentAssignee}</option>
                                      )}
                                      {teamMembers.map((m) => (
                                        <option key={m.id} value={m.name}>
                                          {m.name} ({m.role}{m.specialty ? ` · ${m.specialty}` : ''})
                                        </option>
                                      ))}
                                      <option value="__custom__">+ Type specialist / specialty...</option>
                                    </select>
                                  )}

                                  <select
                                    value={tk.status}
                                    onChange={(e) =>
                                      void updateWorkshopTask(tk.id, {
                                        status: e.target.value as WorkshopTask['status'],
                                      })
                                    }
                                    className="px-2 py-1 text-[11px] rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                                  >
                                    <option value="todo">To Do</option>
                                    <option value="in_progress">In Progress</option>
                                    <option value="done">Done</option>
                                  </select>

                                  <button
                                    type="button"
                                    onClick={() => startEditTask(tk)}
                                    className="p-1 rounded text-zinc-400 hover:text-teal-500 cursor-pointer"
                                    aria-label={`Edit ${tk.title}`}
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void deleteWorkshopTask(tk.id)}
                                    className="p-1 rounded text-zinc-400 hover:text-rose-400 cursor-pointer"
                                    aria-label={`Delete ${tk.title}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )
                    )}
                  </div>
                );
              })}

              {tasksByStage.orphan.length > 0 && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 overflow-hidden">
                  <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-amber-500/20 text-xs font-semibold uppercase tracking-wide text-amber-500">
                    <span>Unassigned Stage</span>
                    <span className="font-mono">{tasksByStage.orphan.length}</span>
                  </div>
                  <div className="divide-y divide-amber-500/20">
                    {tasksByStage.orphan.map((tk, index) => (
                      <div
                        key={tk.id}
                        className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-mono text-[11px] text-amber-500 mr-2">
                            {index + 1}.
                          </span>
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {tk.title}
                          </span>
                          <span className="text-[11px] text-zinc-500 ml-2">
                            {tk.projectName || 'Atelier Order'} · {tk.assigneeName || 'Unassigned'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value=""
                            onChange={(e) => {
                              if (e.target.value) {
                                void updateWorkshopTask(tk.id, { stage: e.target.value });
                              }
                            }}
                            className="px-2 py-1 text-[11px] rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                          >
                            <option value="">Move to stage...</option>
                            {workshopStages.map((opt) => (
                              <option key={opt.id} value={opt.key}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => void deleteWorkshopTask(tk.id)}
                            className="p-1 rounded text-zinc-400 hover:text-rose-400 cursor-pointer"
                            aria-label={`Delete ${tk.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function SettingsModule() {
  const {
    user,
    language,
    setLanguage,
    theme,
    setTheme,
    unit,
    setUnit,
    currency,
    setCurrency,
    role,
    setRole,
    signInGoogle,
    signOutUser,
    exportBackupJson,
    importBackupJson,
  } = useTailor();
  const t = TRANSLATIONS[language];

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
          {t.modules.settings}
        </h1>
        <p className="text-xs text-zinc-500 mt-1">
          Configure workspace role, multilingual localization (including Arabic RTL), theme, measurement units, and studio currency.
        </p>
      </div>

      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-5 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-semibold">Language &amp; Script Direction</div>
            <div className="text-xs text-zinc-500">All 18 modules translate dynamically; Arabic enables RTL layout.</div>
          </div>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as AppLanguage)}
            className="px-3 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {t.languages[l.code]} ({l.native})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 dark:border-zinc-800 pt-4">
          <div>
            <div className="font-semibold">Appearance Theme</div>
            <div className="text-xs text-zinc-500">Switch between Dark Atelier Charcoal and Light Drafting Paper.</div>
          </div>
          <div className="flex items-center p-1 rounded bg-zinc-200 dark:bg-zinc-800">
            <button type="button" onClick={() => setTheme('dark')} className={`px-3 py-1 text-xs rounded cursor-pointer ${theme === 'dark' ? 'bg-zinc-950 text-teal-400' : 'text-zinc-500'}`}>
              {t.darkTheme}
            </button>
            <button type="button" onClick={() => setTheme('light')} className={`px-3 py-1 text-xs rounded cursor-pointer ${theme === 'light' ? 'bg-white text-teal-600' : 'text-zinc-500'}`}>
              {t.lightTheme}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 dark:border-zinc-800 pt-4">
          <div>
            <div className="font-semibold">Default Measurement Unit</div>
            <div className="text-xs text-zinc-500">All values convert automatically from canonical centimeters.</div>
          </div>
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value as MeasurementUnit)}
            className="px-3 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
          >
            <option value="cm">Centimeters (cm)</option>
            <option value="mm">Millimeters (mm)</option>
            <option value="in">Inches (in)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 dark:border-zinc-800 pt-4">
          <div>
            <div className="font-semibold">Studio Currency</div>
            <div className="text-xs text-zinc-500">All garment costing, fabric prices, orders, and invoices calculate in this currency.</div>
          </div>
          <select
            aria-label="Studio Currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value as AppCurrency)}
            className="px-3 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
          >
            {APP_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 dark:border-zinc-800 pt-4">
          <div>
            <div className="font-semibold">Workspace Role</div>
            <div className="text-xs text-zinc-500">Tailors production and studio workflow defaults.</div>
          </div>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="px-3 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
          >
            <option value="tailor">Individual Tailor</option>
            <option value="designer">Fashion Designer</option>
            <option value="workshop_owner">Workshop Owner</option>
            <option value="factory">Clothing Factory</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 dark:border-zinc-800 pt-4">
          <div>
            <div className="font-semibold">Data Backup &amp; Restore (JSON)</div>
            <div className="text-xs text-zinc-500">Export or import all your projects, customers, fabrics, and patterns anytime.</div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportBackupJson}
              className="px-3 py-2 text-xs font-medium rounded border border-zinc-300 dark:border-zinc-700 hover:border-teal-500 cursor-pointer"
            >
              Export Backup (JSON)
            </button>
            <label className="px-3 py-2 text-xs font-medium rounded bg-teal-600 text-white cursor-pointer hover:bg-teal-700">
              Import Backup (JSON)
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const text = await file.text();
                    await importBackupJson(text);
                    alert('Backup restored successfully!');
                  } catch (err: any) {
                    alert(`Failed to restore backup: ${err.message || err}`);
                  } finally {
                    e.target.value = '';
                  }
                }}
              />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 dark:border-zinc-800 pt-4">
          <div>
            <div className="font-semibold">Cloud Synchronization Account</div>
            <div className="text-xs text-zinc-500">
              {user ? `Signed in as ${user.email}` : 'Not signed in'}
            </div>
          </div>
          {user ? (
            <button type="button" onClick={() => void signOutUser()} className="px-4 py-2 text-xs font-medium rounded border border-zinc-700 hover:border-rose-500 cursor-pointer">
              {t.signOut}
            </button>
          ) : (
            <button type="button" onClick={() => void signInGoogle()} className="px-4 py-2 text-xs font-medium rounded bg-teal-600 text-white cursor-pointer">
              {t.signInGoogle}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
