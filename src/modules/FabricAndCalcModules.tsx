import { useEffect, useMemo, useState } from 'react';
import { FileText, Plus, Search, Trash2 } from 'lucide-react';
import { ActivePatternBar } from '../components/ActivePatternBar';
import { FabricNestingDiagram } from '../components/FabricNestingDiagram';
import { FreeNumberInput } from '../components/FreeNumberInput';
import { BUILTIN_FABRIC_CATALOG, useTailor } from '../context/TailorContext';
import {
  calculateMarkerLayout,
  compareFabricWidths,
  type NestingOrientation,
  type NestingStrategy,
} from '../engines/fabricCalculator';
import { gradePatternPieces, STANDARD_GRADING_TABLE } from '../engines/gradingEngine';
import { exportTechPackPDF } from '../engines/techPackEngine';
import { TRANSLATIONS } from '../lib/i18n';
import type { FabricItem, SizeCode } from '../types/tailor';

export function FabricLibraryModule() {
  const {
    user,
    language,
    currency,
    fabrics,
    activeFabric,
    setActiveFabric,
    setActiveFabricColor,
    createFabric,
    deleteFabric,
    setActiveModule,
  } = useTailor();

  const t = TRANSLATIONS[language];
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Cotton');
  const [color, setColor] = useState('#0f766e');
  const [texture, setTexture] = useState('Plain weave');
  const [weightGsm, setWeightGsm] = useState(160);
  const [stretchPct, setStretchPct] = useState(2);
  const [drape, setDrape] = useState(0.6);
  const [pricePerMeter, setPricePerMeter] = useState(24);
  const [widthCm, setWidthCm] = useState(150);
  const [supplier, setSupplier] = useState('');
  const [availableMeters, setAvailableMeters] = useState(30);

  const combined: FabricItem[] = [
    ...fabrics,
    ...BUILTIN_FABRIC_CATALOG.map((item, idx) => ({
      ...item,
      id: `catalog-${idx}`,
      ownerId: 'catalog',
    })),
  ];

  const categories = ['All', ...Array.from(new Set(combined.map((f) => f.category)))];

  const filtered = combined.filter((f) => {
    const matchCat = catFilter === 'All' || f.category === catFilter;
    const matchQ =
      !search.trim() ||
      f.name.toLowerCase().includes(search.toLowerCase()) ||
      f.category.toLowerCase().includes(search.toLowerCase()) ||
      (f.supplier || '').toLowerCase().includes(search.toLowerCase());
    return matchCat && matchQ;
  });

  const handleAddFabric = async () => {
    if (!user || !name.trim()) return;
    await createFabric({
      name: name.trim(),
      category,
      color,
      texture,
      weightGsm,
      thicknessMm: 0.35,
      stretchPct,
      transparency: category === 'Chiffon' || category === 'Organza' ? 0.45 : 0,
      drape,
      pricePerMeter,
      widthCm,
      supplier: supplier.trim() || 'Atelier Stock',
      availableMeters,
    });
    setName('');
    setShowAdd(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            {t.modules['fabric-library']}
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Physical textile database linked directly to 3D garment draping and Marker Planning.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Add Custom Fabric
        </button>
      </div>

      {showAdd && (
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
          <h2 className="text-sm font-semibold">Register Custom Fabric</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <input
              type="text"
              placeholder="Fabric name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
            >
              {['Cotton', 'Silk', 'Linen', 'Denim', 'Wool', 'Satin', 'Chiffon', 'Velvet', 'Polyester', 'Jersey', 'Leather', 'Lace', 'Organza'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Texture"
              value={texture}
              onChange={(e) => setTexture(e.target.value)}
              className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
            />
            <div className="flex items-center gap-2">
              <span className="text-zinc-500">Color</span>
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-10 h-8 rounded border border-zinc-700 cursor-pointer"
              />
            </div>
            <label className="space-y-1">
              <span className="text-zinc-500 block">Weight (GSM)</span>
              <input type="number" value={weightGsm} onChange={(e) => setWeightGsm(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded border border-zinc-700 bg-zinc-950 font-mono" />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500 block">Width (cm)</span>
              <input type="number" value={widthCm} onChange={(e) => setWidthCm(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded border border-zinc-700 bg-zinc-950 font-mono" />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500 block">Price / meter ({currency})</span>
              <input type="number" value={pricePerMeter} onChange={(e) => setPricePerMeter(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded border border-zinc-700 bg-zinc-950 font-mono" />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500 block">Stock (meters)</span>
              <input type="number" value={availableMeters} onChange={(e) => setAvailableMeters(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded border border-zinc-700 bg-zinc-950 font-mono" />
            </label>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="text"
              placeholder="Supplier name"
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              className="px-3 py-2 text-xs rounded border border-zinc-700 bg-zinc-950 w-60"
            />
            <label className="text-xs text-zinc-400 flex items-center gap-2">
              Stretch %
              <input type="number" value={stretchPct} onChange={(e) => setStretchPct(Number(e.target.value))} className="w-16 px-2 py-1.5 rounded border border-zinc-700 bg-zinc-950 font-mono" />
            </label>
            <label className="text-xs text-zinc-400 flex items-center gap-2">
              Drape (0–1)
              <input type="number" step="0.05" min="0" max="1" value={drape} onChange={(e) => setDrape(Number(e.target.value))} className="w-16 px-2 py-1.5 rounded border border-zinc-700 bg-zinc-950 font-mono" />
            </label>
            <button
              type="button"
              disabled={!user || !name.trim()}
              onClick={() => void handleAddFabric()}
              className="px-4 py-2 text-xs font-medium rounded bg-teal-600 text-white disabled:opacity-40 cursor-pointer"
            >
              {user ? 'Save Fabric' : 'Sign in to Save'}
            </button>
          </div>
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search fabric, weave, supplier..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`px-2.5 py-1 text-xs rounded cursor-pointer ${
                catFilter === cat
                  ? 'bg-teal-600 text-white'
                  : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((f) => {
          const isSelected = activeFabric?.id === f.id;
          return (
            <div
              key={f.id}
              className={`rounded-lg border p-4 space-y-3 bg-white dark:bg-zinc-900 ${
                isSelected ? 'border-teal-500' : 'border-zinc-200 dark:border-zinc-800'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded border border-zinc-700 shrink-0"
                    style={{ backgroundColor: f.color }}
                  />
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {f.name}
                    </h3>
                    <p className="text-xs text-zinc-500">
                      {f.category} · {f.texture || 'Woven'} · {f.supplier || 'Catalog'}
                    </p>
                  </div>
                </div>
                {f.ownerId !== 'catalog' && (
                  <button
                    type="button"
                    onClick={() => void deleteFabric(f.id)}
                    className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                    aria-label="Delete fabric"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums text-zinc-400 border-t border-zinc-200 dark:border-zinc-800 pt-3">
                <div>{f.weightGsm} gsm</div>
                <div>{f.widthCm} cm wide</div>
                <div>{f.pricePerMeter} {currency}/m</div>
                <div>Drape {Math.round((f.drape ?? 0.5) * 100)}%</div>
                <div>Stretch {f.stretchPct ?? 0}%</div>
                <div>{f.availableMeters} m stock</div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveFabric(f);
                    setActiveFabricColor(f.color);
                    setActiveModule('studio-3d');
                  }}
                  className="flex-1 py-1.5 text-xs font-medium rounded bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
                >
                  Apply to 3D Garment
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveFabric(f);
                    setActiveModule('fabric-calculator');
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded bg-zinc-800 text-zinc-200 hover:bg-zinc-700 cursor-pointer"
                >
                  Calculate
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function FabricCalculatorModule() {
  const {
    language,
    currency,
    fabrics,
    activePieces,
    activeFabric,
    setActiveFabric,
    setActiveFabricColor,
    activeMeasurements,
    activeParams,
    activeFabricColor,
    activeProjectName,
    userProfile,
  } = useTailor();
  const t = TRANSLATIONS[language];

  const allFabrics = [
    ...fabrics,
    ...BUILTIN_FABRIC_CATALOG.map((f, idx) => ({ ...f, id: `builtin-${idx}`, ownerId: 'catalog' })),
  ];

  const [fabricWidthCm, setFabricWidthCm] = useState(activeFabric?.widthCm || 150);
  const [pricePerMeter, setPricePerMeter] = useState(activeFabric?.pricePerMeter || 28);
  const [napDirectional, setNapDirectional] = useState(false);
  const [printRepeatCm, setPrintRepeatCm] = useState(0);
  const [shrinkagePct, setShrinkagePct] = useState(2);
  const [cuttingGapCm, setCuttingGapCm] = useState(1.2);
  const [selvedgeCm, setSelvedgeCm] = useState(1.5);
  const [strategy, setStrategy] = useState<NestingStrategy>('auto');
  const [allowCrossGrain, setAllowCrossGrain] = useState(false);
  const [pieceRotations, setPieceRotations] = useState<Record<string, NestingOrientation>>({});
  const [selectedPlacementId, setSelectedPlacementId] = useState<string | null>(null);

  const [sizeQty, setSizeQty] = useState<Record<Exclude<SizeCode, 'CUSTOM'>, number>>(() => {
    const base = activeParams.baseSize === 'CUSTOM' ? 'M' : activeParams.baseSize;
    return {
      XS: base === 'XS' ? 1 : 0,
      S: base === 'S' ? 1 : 0,
      M: base === 'M' ? 1 : 0,
      L: base === 'L' ? 1 : 0,
      XL: base === 'XL' ? 1 : 0,
      XXL: base === 'XXL' ? 1 : 0,
    };
  });

  useEffect(() => {
    if (activeFabric) {
      setFabricWidthCm(activeFabric.widthCm || 150);
      setPricePerMeter(activeFabric.pricePerMeter || 28);
    }
  }, [activeFabric]);

  const markerOptions = useMemo(() => {
    const batches = STANDARD_GRADING_TABLE.filter((s) => (sizeQty[s.size] || 0) > 0).map((s) => {
      const graded = gradePatternPieces(activePieces, s.bustDeltaCm, s.lengthDeltaCm, s.size);
      return {
        sizeLabel: s.size,
        pieces: graded.pieces,
        garmentsCount: sizeQty[s.size] || 0,
      };
    });

    return {
      fabricWidthCm,
      pricePerMeter,
      napDirectional,
      printRepeatCm,
      shrinkageAllowancePct: shrinkagePct,
      sizeMultipliers: batches,
      strategy,
      allowCrossGrain: allowCrossGrain && !napDirectional,
      cuttingGapCm,
      selvedgeCm,
      pieceRotations: napDirectional ? {} : pieceRotations,
    };
  }, [
    activePieces,
    fabricWidthCm,
    pricePerMeter,
    napDirectional,
    printRepeatCm,
    shrinkagePct,
    sizeQty,
    strategy,
    allowCrossGrain,
    cuttingGapCm,
    selvedgeCm,
    pieceRotations,
  ]);

  const result = useMemo(() => calculateMarkerLayout(markerOptions), [markerOptions]);
  const widthComparisons = useMemo(
    () => compareFabricWidths(markerOptions, [115, 135, 145, 150, 160]),
    [markerOptions]
  );

  useEffect(() => {
    if (selectedPlacementId && !result.placements.some((pl) => pl.id === selectedPlacementId)) {
      setSelectedPlacementId(null);
    }
  }, [result.placements, selectedPlacementId]);

  const activeFabricStock = activeFabric?.availableMeters;
  const selectedFabricOptionId =
    allFabrics.find((f) => f.id === activeFabric?.id || f.name === activeFabric?.name)?.id || '';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            {t.modules['fabric-calculator']}
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Contoured 2D marker nesting optimizer, yield breakdown, remnant analysis, and yardage/meterage estimation.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            exportTechPackPDF({
              projectName: activeProjectName,
              workshopName: userProfile?.workshopName,
              measurements: activeMeasurements,
              pieces: activePieces,
              params: activeParams,
              fabric: activeFabric,
              fabricColor: activeFabricColor,
              fabricWidthCm,
              pricePerMeter,
              napDirectional,
              printRepeatCm,
              shrinkageAllowancePct: shrinkagePct,
              sizeQuantities: sizeQty,
              currency,
            })
          }
          className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded bg-teal-600 text-white hover:bg-teal-500 cursor-pointer whitespace-nowrap shrink-0"
        >
          <FileText className="w-3.5 h-3.5" />
          Export Tech Pack PDF
        </button>
      </div>

      <ActivePatternBar />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Marker &amp; Order Batch Settings
            </h2>
            <span className="text-[11px] font-mono tabular-nums text-teal-600 dark:text-teal-400">
              {activePieces.length} active pieces
            </span>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-zinc-500 block">Selected Fabric Roll</span>
            <select
              value={selectedFabricOptionId}
              onChange={(e) => {
                const found = allFabrics.find((f) => f.id === e.target.value) || null;
                setActiveFabric(found);
                if (found) setActiveFabricColor(found.color);
              }}
              className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
            >
              {allFabrics.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.widthCm} cm · {f.pricePerMeter} {currency}/m)
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-zinc-500 block">Fabric Width (cm)</span>
              <FreeNumberInput
                value={fabricWidthCm}
                onChangeNumber={(n) => setFabricWidthCm(Math.max(40, n))}
                className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500 block">Price / Meter ({currency})</span>
              <FreeNumberInput
                value={pricePerMeter}
                allowZero
                onChangeNumber={(n) => setPricePerMeter(Math.max(0, n))}
                className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500 block">Print Repeat (cm)</span>
              <FreeNumberInput
                value={printRepeatCm}
                allowZero
                onChangeNumber={(n) => setPrintRepeatCm(Math.max(0, n))}
                className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500 block">Shrinkage (%)</span>
              <FreeNumberInput
                value={shrinkagePct}
                allowZero
                step="0.5"
                onChangeNumber={(n) => setShrinkagePct(Math.max(0, n))}
                className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500 block">Cutting Gap (cm)</span>
              <FreeNumberInput
                value={cuttingGapCm}
                allowZero
                step="0.2"
                onChangeNumber={(n) => setCuttingGapCm(Math.max(0, Math.min(5, n)))}
                className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500 block">Selvedge (cm)</span>
              <FreeNumberInput
                value={selvedgeCm}
                allowZero
                step="0.5"
                onChangeNumber={(n) => setSelvedgeCm(Math.max(0, Math.min(6, n)))}
                className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums"
              />
            </label>
          </div>

          <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={napDirectional}
              onChange={(e) => {
                const checked = e.target.checked;
                setNapDirectional(checked);
                if (checked) {
                  setPieceRotations({});
                }
              }}
              className="w-4 h-4 accent-teal-600"
            />
            Enforce One-Way Nap / Pile Direction
          </label>

          <div className="space-y-2 border-t border-zinc-200 dark:border-zinc-800 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-400">
                Garment Quantities by Size
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const base = activeParams.baseSize === 'CUSTOM' ? 'M' : activeParams.baseSize;
                    setSizeQty({
                      XS: base === 'XS' ? 1 : 0,
                      S: base === 'S' ? 1 : 0,
                      M: base === 'M' ? 1 : 0,
                      L: base === 'L' ? 1 : 0,
                      XL: base === 'XL' ? 1 : 0,
                      XXL: base === 'XXL' ? 1 : 0,
                    });
                  }}
                  className="px-2 py-0.5 text-[10px] rounded border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-teal-500 cursor-pointer whitespace-nowrap"
                >
                  1x Base ({activeParams.baseSize})
                </button>
                <button
                  type="button"
                  onClick={() => setSizeQty({ XS: 0, S: 1, M: 2, L: 1, XL: 0, XXL: 0 })}
                  className="px-2 py-0.5 text-[10px] rounded border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-teal-500 cursor-pointer whitespace-nowrap"
                >
                  Run S/M/L
                </button>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const).map((sz) => (
                <label key={sz} className="space-y-1 text-xs">
                  <span className="text-zinc-500 block">{sz}</span>
                  <FreeNumberInput
                    allowZero
                    value={sizeQty[sz]}
                    onChangeNumber={(n) =>
                      setSizeQty((prev) => ({ ...prev, [sz]: Math.max(0, Math.round(n)) }))
                    }
                    className="w-full px-2 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 space-y-1">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-400 block">
              Transparent Assumptions
            </span>
            {result.assumptions.map((a, idx) => (
              <p key={idx} className="text-[11px] text-zinc-500">
                · {a}
              </p>
            ))}
          </div>
        </div>

        <div className="lg:col-span-8 space-y-4">
          {/* Consumption Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
              <div className="text-xs text-zinc-500">Required Length</div>
              <div className="text-xl font-bold font-mono tabular-nums text-teal-600 dark:text-teal-400 mt-1">
                {result.requiredLengthMeters} m
              </div>
              <div className="text-[11px] text-zinc-500 font-mono tabular-nums truncate">
                {result.requiredLengthYards} yds
                {result.savedLengthCm > 0.4 ? ` · -${result.savedLengthCm} cm` : ''}
              </div>
            </div>
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
              <div className="text-xs text-zinc-500">Marker Efficiency</div>
              <div className="text-xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 mt-1">
                {result.efficiencyPct}%
              </div>
              <div className="text-[11px] text-zinc-500 font-mono tabular-nums truncate">
                Waste {result.wastePct}%
                {result.savedLengthPct > 0.2
                  ? ` · +${(result.efficiencyPct - result.baselineEfficiencyPct).toFixed(1)}%`
                  : ''}
              </div>
            </div>
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
              <div className="text-xs text-zinc-500">Pattern Net Area</div>
              <div className="text-xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 mt-1">
                {(result.totalPatternAreaCm2 / 10000).toFixed(2)} m²
              </div>
              <div className="text-[11px] text-zinc-500 font-mono tabular-nums truncate">
                {result.placements.length} pcs · {result.usableWidthCm} cm usable
              </div>
            </div>
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
              <div className="text-xs text-zinc-500">Fabric Material Cost</div>
              <div className="text-xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 mt-1">
                {result.estimatedFabricCost.toFixed(2)} {currency}
              </div>
              <div className="text-[11px] text-zinc-500 font-mono tabular-nums truncate">
                @{pricePerMeter} {currency}/m
                {result.savedCost > 0.05 ? ` · -${result.savedCost.toFixed(2)} ${currency}` : ''}
              </div>
            </div>
          </div>

          <FabricNestingDiagram
            result={result}
            widthComparisons={widthComparisons}
            fabricName={activeFabric?.name || 'Custom Fabric'}
            fabricColor={activeFabricColor}
            availableStockMeters={activeFabricStock}
            strategy={strategy}
            onStrategyChange={setStrategy}
            allowCrossGrain={allowCrossGrain}
            onToggleCrossGrain={setAllowCrossGrain}
            napDirectional={napDirectional}
            printRepeatCm={printRepeatCm}
            pieceRotations={pieceRotations}
            onRotatePiece={(placementId, nextRot) =>
              setPieceRotations((prev) => ({ ...prev, [placementId]: nextRot }))
            }
            onResetRotations={() => setPieceRotations({})}
            onSelectWidthCm={(w) => setFabricWidthCm(w)}
            selectedId={selectedPlacementId}
            onSelectPiece={setSelectedPlacementId}
            currency={currency}
          />
        </div>
      </div>
    </div>
  );
}
