import type { BodyMeasurements, MeasurementUnit } from '../types/tailor';
import { fromCm } from '../lib/units';

interface MeasurementDiagramProps {
  values: BodyMeasurements;
  unit: MeasurementUnit;
  activeField?: keyof BodyMeasurements | null;
}

export function MeasurementDiagram({ values, unit, activeField }: MeasurementDiagramProps) {
  const fmt = (cm: number) => `${fromCm(cm, unit)} ${unit}`;
  const hi = (key: keyof BodyMeasurements) =>
    activeField === key ? 'stroke-teal-400 stroke-[2.5]' : 'stroke-teal-500/50 stroke-[1.2]';

  return (
    <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-4 flex flex-col items-center">
      <div className="w-full flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          Anatomical Guide
        </span>
        <span className="text-xs font-mono tabular-nums text-teal-600 dark:text-teal-400">
          {fmt(values.height)}
        </span>
      </div>
      <svg viewBox="0 0 240 420" className="w-full max-w-[230px] h-auto select-none">
        {/* Silhouette Body Form */}
        <circle cx="120" cy="36" r="20" className="fill-zinc-200 dark:fill-zinc-800 stroke-zinc-400 dark:stroke-zinc-600" strokeWidth="1.5" />
        <path
          d="M108 56 L108 68 L74 82 L54 195 L66 198 L82 115 L86 155 L92 192 L78 242 L84 395 L106 395 L118 258 L122 258 L134 395 L156 395 L162 242 L148 192 L154 155 L158 115 L174 198 L186 195 L166 82 L132 68 L132 56 Z"
          className="fill-zinc-200/80 dark:fill-zinc-800/80 stroke-zinc-400 dark:stroke-zinc-600"
          strokeWidth="1.5"
        />

        {/* Measurement Guide Lines */}
        <line x1="74" y1="82" x2="166" y2="82" className={hi('shoulderWidth')} strokeDasharray="3,2" />
        <ellipse cx="120" cy="128" rx="34" ry="8" fill="none" className={hi('bustChest')} />
        <ellipse cx="120" cy="145" rx="30" ry="6" fill="none" className={hi('underbust')} strokeDasharray="2,2" />
        <ellipse cx="120" cy="182" rx="28" ry="7" fill="none" className={hi('waist')} />
        <ellipse cx="120" cy="228" rx="40" ry="9" fill="none" className={hi('hip')} />
        <line x1="166" y1="84" x2="184" y2="195" className={hi('sleeveLength')} />
        <line x1="120" y1="258" x2="108" y2="392" className={hi('inseam')} />
        <line x1="76" y1="184" x2="82" y2="392" className={hi('outseam')} strokeDasharray="3,2" />

        {/* Labels */}
        <text x="120" y="77" textAnchor="middle" className="fill-zinc-600 dark:fill-zinc-300 text-[9px] font-mono">
          Shoulder {fmt(values.shoulderWidth)}
        </text>
        <text x="120" y="123" textAnchor="middle" className="fill-teal-600 dark:fill-teal-300 text-[9px] font-mono">
          Bust {fmt(values.bustChest)}
        </text>
        <text x="120" y="177" textAnchor="middle" className="fill-teal-600 dark:fill-teal-300 text-[9px] font-mono">
          Waist {fmt(values.waist)}
        </text>
        <text x="120" y="223" textAnchor="middle" className="fill-teal-600 dark:fill-teal-300 text-[9px] font-mono">
          Hip {fmt(values.hip)}
        </text>
      </svg>
    </div>
  );
}
