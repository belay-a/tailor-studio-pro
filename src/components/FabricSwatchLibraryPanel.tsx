import { useState } from 'react';
import { Check, Plus, Palette, Search, Sparkles, Trash2 } from 'lucide-react';
import { BUILTIN_FABRIC_CATALOG, useTailor } from '../context/TailorContext';
import type { FabricItem } from '../types/tailor';

interface FabricSwatchLibraryPanelProps {
  onClose?: () => void;
  compact?: boolean;
}

export function FabricSwatchLibraryPanel({ onClose, compact = false }: FabricSwatchLibraryPanelProps) {
  const { user, fabrics, activeFabric, setActiveFabric, activeFabricColor, setActiveFabricColor, createFabric, deleteFabric } = useTailor();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState('All');
  const [showAddForm, setShowAddForm] = useState(false);

  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Cotton');
  const [newColor, setNewColor] = useState('#0f766e');
  const [newWeight, setNewWeight] = useState(160);
  const [newWidth, setNewWidth] = useState(150);
  const [newPrice, setNewPrice] = useState(24);

  const allFabrics: FabricItem[] = [
    ...fabrics,
    ...BUILTIN_FABRIC_CATALOG.map((f, idx) => ({
      ...f,
      id: `builtin-${idx}`,
      ownerId: 'catalog',
    })),
  ];

  const categories = ['All', ...Array.from(new Set(allFabrics.map((f) => f.category)))];

  const filtered = allFabrics.filter((f) => {
    const matchCat = selectedCat === 'All' || f.category === selectedCat;
    const matchQ =
      !searchQuery.trim() ||
      f.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      f.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (f.supplier || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchQ;
  });

  const handleCreateFabric = async () => {
    if (!user || !newName.trim()) return;
    await createFabric({
      name: newName.trim(),
      category: newCategory,
      color: newColor,
      texture: 'Plain Weave',
      weightGsm: newWeight,
      thicknessMm: 0.35,
      stretchPct: 2,
      transparency: newCategory === 'Chiffon' || newCategory === 'Organza' ? 0.45 : 0,
      drape: 0.6,
      pricePerMeter: newPrice,
      widthCm: newWidth,
      supplier: 'Atelier Workshop',
      availableMeters: 50,
    });
    setNewName('');
    setShowAddForm(false);
  };

  return (
    <div className={`rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/95 p-4 space-y-3 shadow-xl ${compact ? '' : 'max-w-4xl mx-auto'}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-teal-500" />
          <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            Interactive Fabric Swatch Library
          </h2>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-teal-500/10 text-teal-600 dark:text-teal-400">
            {allFabrics.length} Materials
          </span>
        </div>

        <div className="flex items-center gap-2">
          {user && (
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Fabric
            </button>
          )}

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search fabric..."
              className="pl-8 pr-3 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 w-36"
            />
          </div>

          <label className="flex items-center gap-1 text-xs text-zinc-600 dark:text-zinc-300">
            <Palette className="w-3.5 h-3.5 text-teal-500" />
            <input
              type="color"
              value={activeFabricColor}
              onChange={(e) => setActiveFabricColor(e.target.value)}
              className="w-6 h-6 rounded border border-zinc-700 bg-transparent cursor-pointer"
            />
          </label>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {showAddForm && (
        <div className="rounded-md border border-teal-500/40 bg-teal-500/5 p-3 space-y-3">
          <h3 className="text-xs font-semibold text-teal-500">Register New Custom Fabric</h3>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
            <input
              type="text"
              placeholder="Fabric name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="px-2 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 col-span-2"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="px-2 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
            >
              {['Cotton', 'Silk', 'Linen', 'Denim', 'Wool', 'Satin', 'Chiffon', 'Velvet', 'Polyester', 'Jersey', 'Leather', 'Lace', 'Organza'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input
              type="number"
              placeholder="Weight GSM"
              value={newWeight}
              onChange={(e) => setNewWeight(Number(e.target.value))}
              className="px-2 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono"
            />
            <input
              type="number"
              placeholder="Width cm"
              value={newWidth}
              onChange={(e) => setNewWidth(Number(e.target.value))}
              className="px-2 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono"
            />
            <input
              type="number"
              placeholder="Price $/m"
              value={newPrice}
              onChange={(e) => setNewPrice(Number(e.target.value))}
              className="px-2 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono"
            />
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs">
              <span>Color:</span>
              <input
                type="color"
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                className="w-8 h-6 rounded border border-zinc-700 bg-transparent cursor-pointer"
              />
            </div>
            <button
              type="button"
              disabled={!newName.trim()}
              onClick={() => void handleCreateFabric()}
              className="px-3 py-1.5 text-xs font-medium rounded bg-teal-600 text-white disabled:opacity-40 cursor-pointer"
            >
              Save Fabric
            </button>
          </div>
        </div>
      )}

      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCat(cat)}
            className={`px-2.5 py-1 text-[11px] font-medium rounded border cursor-pointer transition-colors ${
              selectedCat === cat
                ? 'bg-teal-600 text-white border-teal-500'
                : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-teal-500/60'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Swatch Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-[300px] overflow-y-auto pr-1">
        {filtered.map((fab) => {
          const isSelected = activeFabric?.id === fab.id;
          const isCustomUserFabric = fab.ownerId && fab.ownerId !== 'catalog';
          return (
            <div
              key={fab.id}
              onClick={() => {
                setActiveFabric(fab);
                setActiveFabricColor(fab.color);
              }}
              className={`group relative rounded-md border p-2.5 flex flex-col justify-between cursor-pointer transition-all ${
                isSelected
                  ? 'border-teal-500 bg-teal-500/10 shadow-sm ring-1 ring-teal-500'
                  : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/80 hover:border-teal-500/60'
              }`}
            >
              <div className="flex items-start justify-between gap-1.5">
                <div>
                  <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-1">
                    {fab.name}
                  </h3>
                  <span className="text-[10px] text-zinc-500 uppercase tracking-wide">
                    {fab.category} · {fab.weightGsm} gsm
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {isCustomUserFabric && (
                    <button
                      type="button"
                      title="Delete custom fabric"
                      onClick={(e) => {
                        e.stopPropagation();
                        void deleteFabric(fab.id);
                      }}
                      className="p-1 rounded text-zinc-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                  {isSelected && (
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-teal-600 text-white shrink-0">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 mt-2 border-t border-zinc-200 dark:border-zinc-800/80">
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-5 h-5 rounded-full border border-black/20 shadow-inner"
                    style={{ backgroundColor: fab.color }}
                  />
                  <span className="text-[10px] font-mono text-zinc-400">
                    {fab.widthCm}cm · ${fab.pricePerMeter}/m
                  </span>
                </div>
                <span className="text-[10px] font-medium text-teal-600 dark:text-teal-400 opacity-0 group-hover:opacity-100 transition-opacity">
                  {isSelected ? 'Active' : 'Apply'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
