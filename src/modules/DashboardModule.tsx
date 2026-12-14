import {
  ArrowRight,
  Camera,
  FolderKanban,
  Layers,
  Plus,
  Ruler,
  Scissors,
  Users,
} from 'lucide-react';
import { useTailor } from '../context/TailorContext';
import { TRANSLATIONS } from '../lib/i18n';

export function DashboardModule() {
  const {
    user,
    language,
    customers,
    projects,
    savedPatterns,
    orders,
    fabrics,
    workshopTasks,
    setActiveModule,
    loadProjectIntoStudio,
    seedStarterWorkspace,
    signInGoogle,
  } = useTailor();

  const t = TRANSLATIONS[language];
  const activeProjectsCount = projects.filter((p) => p.status !== 'completed').length;
  const pendingOrdersCount = orders.filter(
    (o) => o.status !== 'delivered' && o.status !== 'cancelled'
  ).length;
  const totalFabricMeters = fabrics.reduce((sum, f) => sum + (f.availableMeters || 0), 0);
  const doneTasks = workshopTasks.filter((tk) => tk.status === 'done').length;
  const progressPct =
    workshopTasks.length > 0 ? Math.round((doneTasks / workshopTasks.length) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Editorial Studio Hero Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <p className="text-xs font-medium text-teal-600 dark:text-teal-400">
              {t.dashboard.heroEyebrow}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 text-balance">
              {t.dashboard.heroTitle}
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-2xl leading-relaxed">
              {t.bodyVsFinishedNotice}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setActiveModule('new-design')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md bg-teal-600 text-white hover:bg-teal-500 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {t.modules['new-design']}
            </button>
            <button
              type="button"
              onClick={() => setActiveModule('photo-to-pattern')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              {t.modules['photo-to-pattern']}
            </button>
            {user && customers.length === 0 && projects.length === 0 && (
              <button
                type="button"
                onClick={() => void seedStarterWorkspace()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-teal-500 transition-colors cursor-pointer whitespace-nowrap"
              >
                {t.dashboard.loadStarterData}
              </button>
            )}
            {!user && (
              <button
                type="button"
                onClick={() => void signInGoogle()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md border border-teal-600/50 text-teal-600 dark:text-teal-400 hover:bg-teal-500/10 transition-colors cursor-pointer whitespace-nowrap"
              >
                {t.signInGoogle}
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 relative rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-900 min-h-[220px]">
          <img
            src="/src/assets/images/atelier_studio_banner_1796610152015.jpg"
            alt="Tailor Studio Pro Fashion Atelier Workbench"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex flex-col justify-end p-5">
            <span className="text-xs text-teal-300 font-medium">
              {t.dashboard.pipelineEyebrow}
            </span>
            <p className="text-sm font-medium text-white mt-0.5">
              {t.dashboard.pipelineSteps}
            </p>
          </div>
        </div>
      </div>

      {/* Live KPI Metrics Grid (Derived Strictly from Firestore Data) */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {[
          { label: t.dashboard.customers, value: customers.length, target: 'customers' as const },
          { label: t.dashboard.activeProjects, value: activeProjectsCount, target: 'projects' as const },
          { label: t.dashboard.savedPatterns, value: savedPatterns.length, target: 'pattern-collection' as const },
          { label: t.dashboard.pendingOrders, value: pendingOrdersCount, target: 'orders' as const },
          { label: t.dashboard.fabricStock, value: `${totalFabricMeters.toFixed(0)} m`, target: 'fabric-library' as const },
          { label: t.dashboard.productionProgress, value: `${progressPct}%`, target: 'production' as const },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => setActiveModule(kpi.target)}
            className="text-left rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 hover:border-teal-500/60 transition-colors cursor-pointer"
          >
            <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">{kpi.label}</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 mt-1">
              {kpi.value}
            </div>
          </button>
        ))}
      </div>

      {/* Quick Actions & Recent Projects */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {t.dashboard.quickActions}
          </h2>
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {[
              { icon: Ruler, label: t.modules.measurements, mod: 'measurements' as const },
              { icon: Scissors, label: t.modules['pattern-2d'], mod: 'pattern-2d' as const },
              { icon: Layers, label: t.modules['studio-3d'], mod: 'studio-3d' as const },
              { icon: Users, label: t.modules.customers, mod: 'customers' as const },
              { icon: FolderKanban, label: t.modules['fabric-calculator'], mod: 'fabric-calculator' as const },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.mod}
                  type="button"
                  onClick={() => setActiveModule(item.mod)}
                  className="w-full py-3 flex items-center justify-between text-sm text-zinc-700 dark:text-zinc-300 hover:text-teal-500 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="w-4 h-4 text-teal-500" />
                    {item.label}
                  </span>
                  <ArrowRight className="w-4 h-4 text-zinc-400" />
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {t.dashboard.recentProjects}
            </h2>
            <button
              type="button"
              onClick={() => setActiveModule('projects')}
              className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
            >
              {t.dashboard.viewAll}
            </button>
          </div>

          {projects.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {user ? t.dashboard.noCloudProjects : t.dashboard.signInToSync}
              </p>
              <button
                type="button"
                onClick={() => setActiveModule('new-design')}
                className="px-4 py-2 text-xs font-medium rounded-md bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
              >
                {t.dashboard.createFirstProject}
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 text-left">
                    <th className="py-2 pr-4 font-medium">{t.dashboard.tableProject}</th>
                    <th className="py-2 pr-4 font-medium">{t.dashboard.tableCustomer}</th>
                    <th className="py-2 pr-4 font-medium">{t.dashboard.tableGarment}</th>
                    <th className="py-2 pr-4 font-medium">{t.dashboard.tableStatus}</th>
                    <th className="py-2 text-right font-medium">{t.dashboard.tableAction}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {projects.slice(0, 6).map((p) => (
                    <tr key={p.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                      <td className="py-2.5 pr-4 font-medium text-zinc-900 dark:text-zinc-100">
                        {p.name}
                      </td>
                      <td className="py-2.5 pr-4 text-zinc-600 dark:text-zinc-400">
                        {p.customerName || t.dashboard.standardBlock}
                      </td>
                      <td className="py-2.5 pr-4 capitalize text-zinc-600 dark:text-zinc-400">
                        {p.garmentType.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-zinc-600 dark:text-zinc-300 capitalize">
                        {p.status.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 text-right space-x-3">
                        <button
                          type="button"
                          onClick={() => loadProjectIntoStudio(p, 'pattern-2d')}
                          className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                        >
                          {t.dashboard.open2dCad}
                        </button>
                        <button
                          type="button"
                          onClick={() => loadProjectIntoStudio(p, 'studio-3d')}
                          className="text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-teal-400 hover:underline cursor-pointer"
                        >
                          {t.dashboard.open3dStudio}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
