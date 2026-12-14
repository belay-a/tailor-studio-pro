import { useState } from 'react';
import {
  BookOpen,
  Boxes,
  Calculator,
  Camera,
  ChevronLeft,
  ChevronRight,
  Crown,
  DollarSign,
  Factory,
  FolderKanban,
  Grid2x2,
  Headset,
  Layers,
  LayoutDashboard,
  Lock,
  Menu,
  Moon,
  PlusCircle,
  Receipt,
  Ruler,
  Scissors,
  Settings,
  ShieldCheck,
  Sun,
  SwatchBook,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import { AuthLandingPage } from './components/AuthLandingPage';
import { ContactSupportModal } from './components/ContactSupportModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { UpgradePlanModal } from './components/UpgradePlanModal';
import { TailorProvider, useTailor } from './context/TailorContext';
import { canUseFeature, getModuleFeatureGate } from './engines/subscriptionEngine';
import { TRANSLATIONS } from './lib/i18n';
import { AdminDashboardModule } from './modules/AdminDashboardModule';
import { AiAssistantAndGuideModule } from './modules/AiAssistantAndGuideModule';
import {
  CostEstimatorModule,
  CustomersModule,
  OrdersInvoicesModule,
  ProductionStudioModule,
  ProjectsModule,
  SettingsModule,
  TeamWorkshopModule,
} from './modules/BusinessAndWorkspaceModules';
import { DashboardModule } from './modules/DashboardModule';
import { FabricCalculatorModule, FabricLibraryModule } from './modules/FabricAndCalcModules';
import { MeasurementStudioModule } from './modules/MeasurementStudioModule';
import { NewDesignModule } from './modules/NewDesignModule';
import {
  Pattern2DStudioModule,
  PatternCollectionModule,
  SizeGradingModule,
  Studio3DModule,
} from './modules/PatternAnd3DModules';
import { PhotoToPatternModule } from './modules/PhotoToPatternModule';
import type { ModuleId } from './types/tailor';

const NAV_ITEMS: Array<{ id: ModuleId; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', icon: LayoutDashboard },
  { id: 'new-design', icon: PlusCircle },
  { id: 'measurements', icon: Ruler },
  { id: 'photo-to-pattern', icon: Camera },
  { id: 'pattern-2d', icon: Scissors },
  { id: 'studio-3d', icon: Layers },
  { id: 'fabric-library', icon: SwatchBook },
  { id: 'customers', icon: Users },
  { id: 'size-grading', icon: Grid2x2 },
  { id: 'pattern-collection', icon: Boxes },
  { id: 'projects', icon: FolderKanban },
  { id: 'fabric-calculator', icon: Calculator },
  { id: 'ai-guide', icon: BookOpen },
  { id: 'production', icon: Factory },
  { id: 'cost-estimator', icon: DollarSign },
  { id: 'orders', icon: Receipt },
  { id: 'team', icon: UsersRound },
  { id: 'settings', icon: Settings },
];

function WorkspaceShell() {
  const {
    user,
    authReady,
    language,
    theme,
    setTheme,
    activeModule,
    setActiveModule,
    activeProjectName,
    signInGoogle,
    signOutUser,
    subscription,
    isAdmin,
    openUpgradeModal,
  } = useTailor();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const t = TRANSLATIONS[language];

  const isLocalAutostartPreview =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-zinc-50 text-zinc-900 dark:bg-[#0B0D0F] dark:text-zinc-100">
        <span className="text-lg font-bold tracking-tight">{t.brandName}</span>
        <span className="text-xs text-zinc-500 dark:text-zinc-400">Loading studio workspace...</span>
      </div>
    );
  }

  if (!user && !isLocalAutostartPreview) {
    return <AuthLandingPage />;
  }

  const visibleNavItems = isAdmin
    ? [...NAV_ITEMS, { id: 'admin' as ModuleId, icon: ShieldCheck }]
    : NAV_ITEMS;

  const badgeToneClass =
    subscription.statusTone === 'emerald'
      ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
      : subscription.statusTone === 'amber'
      ? 'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300'
      : subscription.statusTone === 'rose'
      ? 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300'
      : 'border-teal-500/35 bg-teal-500/12 text-teal-700 dark:text-teal-300';

  const renderActiveModule = () => {
    switch (activeModule) {
      case 'dashboard':
        return <DashboardModule />;
      case 'new-design':
        return <NewDesignModule />;
      case 'measurements':
        return <MeasurementStudioModule />;
      case 'photo-to-pattern':
        return <PhotoToPatternModule />;
      case 'pattern-2d':
        return <Pattern2DStudioModule />;
      case 'studio-3d':
        return <Studio3DModule />;
      case 'fabric-library':
        return <FabricLibraryModule />;
      case 'customers':
        return <CustomersModule />;
      case 'size-grading':
        return <SizeGradingModule />;
      case 'pattern-collection':
        return <PatternCollectionModule />;
      case 'projects':
        return <ProjectsModule />;
      case 'fabric-calculator':
        return <FabricCalculatorModule />;
      case 'ai-guide':
        return <AiAssistantAndGuideModule />;
      case 'production':
        return <ProductionStudioModule />;
      case 'cost-estimator':
        return <CostEstimatorModule />;
      case 'orders':
        return <OrdersInvoicesModule />;
      case 'team':
        return <TeamWorkshopModule />;
      case 'settings':
        return <SettingsModule />;
      case 'admin':
        return <AdminDashboardModule />;
    }
  };

  return (
    <div className="min-h-screen flex bg-zinc-50 text-zinc-900 dark:bg-[#0B0D0F] dark:text-zinc-100">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 h-screen sticky top-0 border-e border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#101317] transition-[width] duration-150 ${
          sidebarCollapsed ? 'w-[70px]' : 'w-[256px]'
        }`}
      >
        <div className="h-14 px-4 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800/80 shrink-0">
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setActiveModule('dashboard')}
              className="text-base font-bold tracking-tight text-zinc-900 dark:text-zinc-100 whitespace-nowrap cursor-pointer"
            >
              {t.brandName}
            </button>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 cursor-pointer"
            aria-label="Toggle navigation sidebar"
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.id;
            const gate = getModuleFeatureGate(item.id);
            const isLocked = Boolean(gate && user && !canUseFeature(subscription, gate, true).allowed);
            return (
              <button
                key={item.id}
                type="button"
                title={t.modules[item.id]}
                onClick={() => setActiveModule(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-teal-600/15 text-teal-600 dark:text-teal-400'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && (
                  <span className="flex-1 truncate text-left">{t.modules[item.id]}</span>
                )}
                {!sidebarCollapsed && isLocked && (
                  <Lock className="w-3 h-3 shrink-0 text-amber-500" aria-label="Pro required" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto shrink-0 border-t border-zinc-200 dark:border-zinc-800/80 p-3 flex flex-col gap-2">
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => openUpgradeModal()}
              className={`w-full flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-semibold transition hover:opacity-90 cursor-pointer ${badgeToneClass}`}
            >
              <span className="flex items-center gap-1.5 truncate">
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{subscription.statusBadgeText}</span>
              </span>
              {!subscription.isPaidActive && (
                <span className="shrink-0 underline">{t.dashboard.upgradeCta}</span>
              )}
            </button>
          )}

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="p-1.5 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setActiveModule('settings')}
                className="text-xs text-zinc-500 hover:text-teal-500 truncate cursor-pointer"
              >
                {t.modules.settings}
              </button>
            )}
          </div>

          {/* Bottom Section: Contact Support */}
          <div
            data-testid="sidebar-bottom-stack"
            className="pt-2 border-t border-zinc-200 dark:border-zinc-800/80"
          >
            <button
              type="button"
              onClick={() => setSupportModalOpen(true)}
              title={t.support.buttonLabel}
              aria-label={t.support.buttonLabel}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-[#10B981] border border-[#10B981]/40 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Headset className="w-4 h-4 shrink-0 text-[#10B981]" />
              {!sidebarCollapsed && <span className="truncate">{t.support.buttonLabel}</span>}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[82vw] h-full bg-white dark:bg-[#101317] border-e border-zinc-200 dark:border-zinc-800 flex flex-col">
            <div className="h-14 px-4 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 shrink-0">
              <span className="text-base font-bold">{t.brandName}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-zinc-400 cursor-pointer"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveModule(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium cursor-pointer ${
                      active
                        ? 'bg-teal-600/15 text-teal-500 dark:text-teal-400'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate text-left">{t.modules[item.id]}</span>
                  </button>
                );
              })}
            </nav>

            {/* Bottom Section for Mobile Sidebar: Contact Support */}
            <div
              data-testid="mobile-sidebar-bottom-stack"
              className="mt-auto shrink-0 border-t border-zinc-200 dark:border-zinc-800 p-3"
            >
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setSupportModalOpen(true);
                }}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-[#10B981] border border-[#10B981]/40 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Headset className="w-4 h-4 shrink-0 text-[#10B981]" />
                <span>{t.support.buttonLabel}</span>
              </button>
            </div>
          </div>
          <div
            className="flex-1 bg-black/60"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col pb-16 lg:pb-0">
        {/* Clean Top Header */}
        <header className="h-14 px-4 sm:px-6 border-b border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#0F1216] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded text-zinc-500 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm truncate">
              <span className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {t.modules[activeModule]}
              </span>
              <span className="text-zinc-400 hidden sm:inline" aria-hidden="true">·</span>
              <span className="text-zinc-500 hidden sm:inline truncate">{activeProjectName}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden xl:flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium px-2 py-1 rounded bg-emerald-500/10 border border-emerald-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>{t.dashboard.savedToCloud}</span>
            </div>

            <button
              type="button"
              onClick={() => openUpgradeModal()}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition hover:opacity-90 cursor-pointer whitespace-nowrap ${badgeToneClass}`}
            >
              <Crown className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{subscription.statusBadgeText}</span>
              <span className="sm:hidden">
                {subscription.isPaidActive ? 'Pro' : t.dashboard.upgradeCta}
              </span>
            </button>

            {user ? (
              <div className="flex items-center gap-3">
                <span className="hidden md:inline text-xs text-zinc-500 truncate max-w-[160px]">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="px-3 py-1.5 text-xs font-medium rounded-md border border-zinc-300 dark:border-zinc-700 hover:border-zinc-500 cursor-pointer whitespace-nowrap"
                >
                  {t.signOut}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void signInGoogle()}
                className="px-4 py-1.5 text-xs font-medium rounded-md bg-teal-600 text-white hover:bg-teal-500 cursor-pointer whitespace-nowrap"
              >
                {t.signInGoogle}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {renderActiveModule()}
        </main>
      </div>

      {/* Mobile Bottom Quick Navigation (<= 15% height) */}
      <nav className="fixed bottom-0 inset-x-0 z-40 lg:hidden h-14 bg-white dark:bg-[#101317] border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-5">
        {(
          [
            { id: 'dashboard', icon: LayoutDashboard, label: t.dashboard.mobileHome },
            { id: 'measurements', icon: Ruler, label: t.dashboard.mobileMeasure },
            { id: 'photo-to-pattern', icon: Camera, label: t.dashboard.mobilePhotoAi },
            { id: 'pattern-2d', icon: Scissors, label: t.dashboard.mobile2dCad },
            { id: 'studio-3d', icon: Layers, label: t.dashboard.mobile3dFit },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeModule === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveModule(tab.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                active ? 'text-teal-500' : 'text-zinc-500'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <UpgradePlanModal />
      <ContactSupportModal
        open={supportModalOpen}
        onClose={() => setSupportModalOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TailorProvider>
        <WorkspaceShell />
      </TailorProvider>
    </ErrorBoundary>
  );
}
