import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isOfflineFirestoreError,
  OperationType,
  testConnection,
} from '../lib/firebase';
import { DEFAULT_MEASUREMENTS_CM, deriveMeasurementsFromFourTrouserCore } from '../lib/units';
import {
  DEFAULT_PATTERN_PARAMS,
  generatePatternPieces,
} from '../engines/patternEngine';
import {
  formatAuthErrorMessage,
  normalizeAppCurrency,
  normalizeOnboardingPrefs,
  type SignupOnboardingInput,
} from '../engines/authOnboarding';
import {
  canUseFeature,
  DEFAULT_BILLING_SETTINGS,
  DEFAULT_TRIAL_AI_CREDITS,
  evaluateSubscriptionState,
  getModuleFeatureGate,
  isAdminEmail,
  TRIAL_DURATION_MS,
  type EvaluatedSubscription,
  type GatedFeature,
} from '../engines/subscriptionEngine';
import { sanitizeOrderPatch } from '../engines/collectionAndOrderUtils';
import type {
  AppCurrency,
  AppLanguage,
  BillingCycle,
  BillingSettings,
  BodyMeasurements,
  CustomerProfile,
  FabricItem,
  GarmentCategory,
  GarmentProject,
  MeasurementUnit,
  ModuleId,
  OrderRecord,
  PatternParameters,
  PatternPiece2D,
  PaymentRequestRecord,
  SavedPattern,
  TeamMember,
  ThemeMode,
  UserProfile,
  UserRole,
  WorkshopStage,
  WorkshopTask,
} from '../types/tailor';

export const DEFAULT_WORKSHOP_STAGES: Array<Pick<WorkshopStage, 'key' | 'label' | 'sortOrder'>> = [
  { key: 'cutting', label: 'Cutting', sortOrder: 0 },
  { key: 'assembly', label: 'Assembly', sortOrder: 1 },
  { key: 'pressing', label: 'Pressing', sortOrder: 2 },
  { key: 'qc', label: 'Quality Control', sortOrder: 3 },
];

const ACTIVE_WORKSPACE_KEY = 'ai_tailor_pro_active_workspace_v1';

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

interface WorkspaceSnapshot {
  projectId: string | null;
  projectName: string;
  customerId: string | null;
  measurements: BodyMeasurements;
  params: PatternParameters;
  pieces: PatternPiece2D[];
  fabricColor: string;
  fabricName?: string;
}

function readWorkspaceSnapshot(): WorkspaceSnapshot | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(ACTIVE_WORKSPACE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WorkspaceSnapshot>;
    if (!parsed || !parsed.params || !Array.isArray(parsed.pieces) || parsed.pieces.length === 0) {
      return null;
    }
    return {
      projectId: parsed.projectId ?? null,
      projectName: parsed.projectName || 'Atelier Midi Dress',
      customerId: parsed.customerId ?? null,
      measurements: { ...DEFAULT_MEASUREMENTS_CM, ...(parsed.measurements || {}) },
      params: { ...DEFAULT_PATTERN_PARAMS, ...parsed.params },
      pieces: parsed.pieces,
      fabricColor: parsed.fabricColor || '#0f766e',
      fabricName: parsed.fabricName,
    };
  } catch {
    return null;
  }
}

export const BUILTIN_FABRIC_CATALOG: Array<Omit<FabricItem, 'id' | 'ownerId'>> = [
  { name: 'Egyptian Combed Cotton', category: 'Cotton', color: '#e2e8f0', texture: 'Crisp plain weave', weightGsm: 145, thicknessMm: 0.35, stretchPct: 2, transparency: 0, drape: 0.55, pricePerMeter: 18, widthCm: 150, supplier: 'Nile Looms', availableMeters: 65 },
  { name: 'Mulberry Habotai Silk', category: 'Silk', color: '#0f766e', texture: 'Lustrous smooth weave', weightGsm: 85, thicknessMm: 0.18, stretchPct: 1, transparency: 0.12, drape: 0.92, pricePerMeter: 54, widthCm: 138, supplier: 'Como Silk House', availableMeters: 28 },
  { name: 'Belgian Washed Linen', category: 'Linen', color: '#d6cbb9', texture: 'Natural slub weave', weightGsm: 195, thicknessMm: 0.48, stretchPct: 1, transparency: 0, drape: 0.62, pricePerMeter: 29, widthCm: 148, supplier: 'Flanders Flax', availableMeters: 42 },
  { name: 'Kurabo Selvedge Denim', category: 'Denim', color: '#1e3a5f', texture: '3x1 right-hand twill', weightGsm: 390, thicknessMm: 0.85, stretchPct: 2, transparency: 0, drape: 0.28, pricePerMeter: 26, widthCm: 152, supplier: 'Okayama Mill', availableMeters: 80 },
  { name: 'Super 120s Merino Wool', category: 'Wool', color: '#27272a', texture: 'Worsted suiting twill', weightGsm: 260, thicknessMm: 0.55, stretchPct: 3, transparency: 0, drape: 0.58, pricePerMeter: 68, widthCm: 150, supplier: 'Biella Wool Co.', availableMeters: 34 },
  { name: 'Duchess Bridal Satin', category: 'Satin', color: '#f8fafc', texture: 'High-density satin', weightGsm: 210, thicknessMm: 0.42, stretchPct: 2, transparency: 0, drape: 0.72, pricePerMeter: 46, widthCm: 145, supplier: 'Lyon Couture', availableMeters: 24 },
  { name: 'Georgette Chiffon', category: 'Chiffon', color: '#99f6e4', texture: 'Sheer crepe twist', weightGsm: 60, thicknessMm: 0.12, stretchPct: 3, transparency: 0.48, drape: 0.96, pricePerMeter: 22, widthCm: 148, supplier: 'Como Silk House', availableMeters: 50 },
  { name: 'Silk-Rayon Velvet', category: 'Velvet', color: '#4c1d95', texture: 'Plush directional pile', weightGsm: 310, thicknessMm: 0.95, stretchPct: 4, transparency: 0, drape: 0.78, pricePerMeter: 58, widthCm: 140, supplier: 'Krefeld Velvet', availableMeters: 19 },
  { name: 'Technical Crepe Polyester', category: 'Polyester', color: '#334155', texture: 'Matte crepe', weightGsm: 175, thicknessMm: 0.38, stretchPct: 6, transparency: 0, drape: 0.82, pricePerMeter: 14, widthCm: 150, supplier: 'Seoul Synthetics', availableMeters: 120 },
  { name: 'Heavy Cotton Interlock Jersey', category: 'Jersey', color: '#0f172a', texture: 'Double knit', weightGsm: 240, thicknessMm: 0.62, stretchPct: 35, transparency: 0, drape: 0.84, pricePerMeter: 19, widthCm: 160, supplier: 'Porto Knits', availableMeters: 74 },
  { name: 'Full-Grain Lambskin Leather', category: 'Leather', color: '#451a03', texture: 'Supple pebble grain', weightGsm: 520, thicknessMm: 1.1, stretchPct: 4, transparency: 0, drape: 0.25, pricePerMeter: 115, widthCm: 110, supplier: 'Florence Tannery', availableMeters: 14 },
  { name: 'Chantilly Floral Lace', category: 'Lace', color: '#e5e7eb', texture: 'Open floral motif', weightGsm: 95, thicknessMm: 0.3, stretchPct: 5, transparency: 0.55, drape: 0.8, pricePerMeter: 64, widthCm: 135, supplier: 'Calais Dentelle', availableMeters: 16 },
  { name: 'Crisp Silk Organza', category: 'Organza', color: '#f1f5f9', texture: 'Sheer structured plain', weightGsm: 45, thicknessMm: 0.1, stretchPct: 0, transparency: 0.6, drape: 0.35, pricePerMeter: 38, widthCm: 142, supplier: 'Lyon Couture', availableMeters: 30 },
];

interface TailorContextValue {
  user: User | null;
  authReady: boolean;
  userProfile: UserProfile | null;
  activeModule: ModuleId;
  setActiveModule: (m: ModuleId) => void;
  language: AppLanguage;
  setLanguage: (l: AppLanguage) => void;
  theme: ThemeMode;
  setTheme: (t: ThemeMode) => void;
  unit: MeasurementUnit;
  setUnit: (u: MeasurementUnit) => void;
  currency: AppCurrency;
  setCurrency: (c: AppCurrency) => void;
  role: UserRole;
  setRole: (r: UserRole) => void;
  signInGoogle: (onboarding?: SignupOnboardingInput) => Promise<void>;
  signOutUser: () => Promise<void>;
  getAuthToken: () => Promise<string>;
  refreshUserProfile: () => Promise<void>;

  // Subscription, Trial & Billing
  subscription: EvaluatedSubscription;
  isAdmin: boolean;
  billingSettings: BillingSettings;
  myPaymentRequests: PaymentRequestRecord[];
  upgradeModalOpen: boolean;
  upgradeReason: string | null;
  openUpgradeModal: (reason?: string) => void;
  closeUpgradeModal: () => void;
  requireFeatureAccess: (feature: GatedFeature) => boolean;
  consumeAiCredit: () => Promise<void>;
  submitPaymentRequest: (input: {
    plan: 'pro' | 'enterprise';
    billingCycle: BillingCycle;
    amount: number;
    currency: 'ETB' | 'USD';
    paymentMethod: 'Telebirr' | 'CBE' | 'International';
    transactionId: string;
    receiptImage?: string;
    notes?: string;
  }) => Promise<void>;

  // Domain Collections
  customers: CustomerProfile[];
  projects: GarmentProject[];
  fabrics: FabricItem[];
  savedPatterns: SavedPattern[];
  orders: OrderRecord[];
  teamMembers: TeamMember[];
  workshopTasks: WorkshopTask[];
  workshopStages: WorkshopStage[];

  // Active Unified Garment Studio State
  activeProjectId: string | null;
  activeProjectName: string;
  setActiveProjectName: (name: string) => void;
  activeCustomerId: string | null;
  setActiveCustomerId: (id: string | null) => void;
  activeMeasurements: BodyMeasurements;
  setActiveMeasurements: (m: BodyMeasurements) => void;
  measurementConfirmed: boolean;
  setMeasurementConfirmed: (v: boolean) => void;
  activeParams: PatternParameters;
  setActiveParams: (p: PatternParameters, recordHistory?: boolean) => void;
  activePieces: PatternPiece2D[];
  setActivePieces: (pieces: PatternPiece2D[], recordHistory?: boolean) => void;
  undoDesign: () => void;
  redoDesign: () => void;
  canUndo: boolean;
  canRedo: boolean;
  activeFabric: FabricItem | null;
  setActiveFabric: (f: FabricItem | null) => void;
  activeFabricColor: string;
  setActiveFabricColor: (hex: string) => void;

  // CRUD Actions
  createCustomer: (data: Omit<CustomerProfile, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string | null>;
  deleteCustomer: (id: string) => Promise<void>;
  createProject: (data: Partial<GarmentProject>) => Promise<string | null>;
  updateProject: (id: string, patch: Partial<GarmentProject>) => Promise<void>;
  saveActiveProjectChanges: () => Promise<boolean>;
  deleteProject: (id: string) => Promise<void>;
  loadProjectIntoStudio: (project: GarmentProject, targetModule?: ModuleId | null) => void;
  loadSavedPatternIntoStudio: (pattern: SavedPattern, targetModule?: ModuleId | null) => void;
  selectGarmentCategory: (category: GarmentCategory) => void;
  createFabric: (data: Omit<FabricItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  deleteFabric: (id: string) => Promise<void>;
  savePatternToCollection: (name: string, categoryOverride?: GarmentCategory) => Promise<void>;
  updateSavedPatternCategory: (id: string, garmentType: GarmentCategory) => Promise<void>;
  assignPatternToProject: (pattern: SavedPattern, projectId: string) => Promise<boolean>;
  assignCurrentPatternToProject: (projectId: string) => Promise<boolean>;
  deleteSavedPattern: (id: string) => Promise<void>;
  createOrder: (data: Omit<OrderRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateOrder: (
    id: string,
    patch: Partial<Omit<OrderRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  updateOrderStatus: (id: string, status: OrderRecord['status']) => Promise<void>;
  deleteOrder: (id: string) => Promise<void>;
  createTeamMember: (data: Omit<TeamMember, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateTeamMember: (id: string, patch: Partial<Pick<TeamMember, 'name' | 'role' | 'specialty' | 'status'>>) => Promise<void>;
  deleteTeamMember: (id: string) => Promise<void>;
  createWorkshopTask: (data: Omit<WorkshopTask, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateWorkshopTask: (id: string, patch: Partial<Pick<WorkshopTask, 'title' | 'projectName' | 'assigneeName' | 'stage' | 'status' | 'dueDate'>>) => Promise<void>;
  updateWorkshopTaskStatus: (id: string, status: WorkshopTask['status']) => Promise<void>;
  deleteWorkshopTask: (id: string) => Promise<void>;
  createWorkshopStage: (label: string) => Promise<WorkshopStage | null>;
  updateWorkshopStage: (id: string, patch: Partial<Pick<WorkshopStage, 'label' | 'sortOrder'>>) => Promise<void>;
  deleteWorkshopStage: (id: string) => Promise<void>;
  seedStarterWorkspace: () => Promise<void>;
  exportBackupJson: () => void;
  importBackupJson: (jsonString: string) => Promise<void>;
}

const TailorContext = createContext<TailorContextValue | null>(null);

export function TailorProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  const [activeModule, setActiveModuleState] = useState<ModuleId>('dashboard');
  const [language, setLanguageState] = useState<AppLanguage>('en');
  const [theme, setThemeState] = useState<ThemeMode>('dark');
  const [unit, setUnitState] = useState<MeasurementUnit>('cm');
  const [currency, setCurrencyState] = useState<AppCurrency>(() => {
    try {
      if (typeof window !== 'undefined') {
        return normalizeAppCurrency(window.localStorage.getItem('ai_tailor_pro_currency_pref'), 'ETB');
      }
    } catch {}
    return 'ETB';
  });
  const [role, setRoleState] = useState<UserRole>('designer');

  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [projects, setProjects] = useState<GarmentProject[]>([]);
  const [fabrics, setFabrics] = useState<FabricItem[]>([]);
  const [savedPatterns, setSavedPatterns] = useState<SavedPattern[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [workshopTasks, setWorkshopTasks] = useState<WorkshopTask[]>([]);
  const [rawWorkshopStages, setRawWorkshopStages] = useState<WorkshopStage[]>([]);
  const [stagesLoaded, setStagesLoaded] = useState(false);
  const seedingStagesRef = useRef(false);

  const [billingSettings, setBillingSettings] = useState<BillingSettings>(DEFAULT_BILLING_SETTINGS);
  const [myPaymentRequests, setMyPaymentRequests] = useState<PaymentRequestRecord[]>([]);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<string | null>(null);
  const expiryPromptedRef = useRef(false);
  const pendingOnboardingRef = useRef<SignupOnboardingInput | null>(null);
  const latestPrefsRef = useRef({
    language,
    theme,
    unitPreference: unit,
    currencyPreference: currency,
    role,
  });
  latestPrefsRef.current = { language, theme, unitPreference: unit, currencyPreference: currency, role };

  const initialSnapshot = useMemo(() => readWorkspaceSnapshot(), []);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(initialSnapshot?.projectId ?? null);
  const [activeProjectName, setActiveProjectName] = useState(
    initialSnapshot?.projectName ?? 'Atelier Midi Dress'
  );
  const [activeCustomerId, setActiveCustomerId] = useState<string | null>(
    initialSnapshot?.customerId ?? null
  );
  const [activeMeasurements, setActiveMeasurements] = useState<BodyMeasurements>(
    initialSnapshot?.measurements ?? DEFAULT_MEASUREMENTS_CM
  );
  const [measurementConfirmed, setMeasurementConfirmed] = useState(true);
  const [activeParams, setActiveParamsState] = useState<PatternParameters>(
    initialSnapshot?.params ?? DEFAULT_PATTERN_PARAMS
  );
  const [activePieces, setActivePiecesState] = useState<PatternPiece2D[]>(
    () =>
      initialSnapshot?.pieces ??
      generatePatternPieces(DEFAULT_MEASUREMENTS_CM, DEFAULT_PATTERN_PARAMS)
  );
  const [activeFabric, setActiveFabric] = useState<FabricItem | null>(() => {
    if (initialSnapshot?.fabricName) {
      const matched = BUILTIN_FABRIC_CATALOG.findIndex((f) => f.name === initialSnapshot.fabricName);
      if (matched >= 0) {
        return { id: `builtin-${matched}`, ownerId: 'catalog', ...BUILTIN_FABRIC_CATALOG[matched] };
      }
    }
    return {
      id: 'builtin-silk',
      ownerId: 'local',
      ...BUILTIN_FABRIC_CATALOG[1],
    };
  });
  const [activeFabricColor, setActiveFabricColor] = useState(
    initialSnapshot?.fabricColor ?? '#0f766e'
  );

  const [history, setHistory] = useState<Array<{ params: PatternParameters; pieces: PatternPiece2D[] }>>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);

  useEffect(() => {
    try {
      if (typeof window === 'undefined') return;
      const snap: WorkspaceSnapshot = {
        projectId: activeProjectId,
        projectName: activeProjectName,
        customerId: activeCustomerId,
        measurements: activeMeasurements,
        params: activeParams,
        pieces: activePieces,
        fabricColor: activeFabricColor,
        fabricName: activeFabric?.name,
      };
      window.localStorage.setItem(ACTIVE_WORKSPACE_KEY, JSON.stringify(snap));
    } catch {
      // Ignore quota errors
    }
  }, [
    activeProjectId,
    activeProjectName,
    activeCustomerId,
    activeMeasurements,
    activeParams,
    activePieces,
    activeFabricColor,
    activeFabric?.name,
  ]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
  }, [language]);

  const profileSyncedRef = useRef(false);

  const syncUserProfile = useCallback(async (u: User, attempt = 0): Promise<void> => {
    const ref = doc(db, 'users', u.uid);
    const nowMs = Date.now();
    const trialEndTs = Timestamp.fromMillis(nowMs + TRIAL_DURATION_MS);
    const normalizedPrefs = normalizeOnboardingPrefs(pendingOnboardingRef.current, latestPrefsRef.current);
    const buildInitialProfile = (localOnly = false): UserProfile => ({
      uid: u.uid,
      email: (u.email || '').trim().slice(0, 160),
      displayName: (u.displayName || 'Master Tailor').trim().slice(0, 120) || 'Master Tailor',
      role: normalizedPrefs.role,
      workshopName: normalizedPrefs.workshopName,
      language: normalizedPrefs.language,
      theme: normalizedPrefs.theme,
      unitPreference: normalizedPrefs.unitPreference,
      currencyPreference: normalizedPrefs.currencyPreference,
      plan: 'trial',
      billingCycle: null,
      trialStartDate: localOnly ? Timestamp.fromMillis(nowMs) : serverTimestamp(),
      trialEndDate: trialEndTs,
      aiCredits: DEFAULT_TRIAL_AI_CREDITS,
      subscriptionStatus: 'trialing',
      subscriptionEndDate: null,
      createdAt: localOnly ? Timestamp.fromMillis(nowMs) : serverTimestamp(),
      updatedAt: localOnly ? Timestamp.fromMillis(nowMs) : serverTimestamp(),
    });

    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        let prof = snap.data() as UserProfile;
        if (!prof.plan) {
          const backfillPatch = {
            email: (u.email || prof.email || '').trim().slice(0, 160),
            plan: 'trial' as const,
            billingCycle: null,
            trialStartDate: serverTimestamp(),
            trialEndDate: trialEndTs,
            aiCredits: DEFAULT_TRIAL_AI_CREDITS,
            subscriptionStatus: 'trialing' as const,
            subscriptionEndDate: null,
            updatedAt: serverTimestamp(),
          };
          await updateDoc(ref, backfillPatch);
          prof = {
            ...prof,
            ...backfillPatch,
            trialStartDate: Timestamp.fromMillis(nowMs),
          };
        }

        if (!prof.currencyPreference && pendingOnboardingRef.current?.currencyPreference) {
          const chosenCurrency = normalizeAppCurrency(pendingOnboardingRef.current.currencyPreference, 'ETB');
          await updateDoc(ref, {
            currencyPreference: chosenCurrency,
            updatedAt: serverTimestamp(),
          });
          prof = { ...prof, currencyPreference: chosenCurrency };
        }

        const evaluated = evaluateSubscriptionState(prof, u.email, nowMs);
        if (evaluated.needsExpirySync) {
          await updateDoc(ref, {
            subscriptionStatus: 'expired',
            updatedAt: serverTimestamp(),
          });
          prof = { ...prof, subscriptionStatus: 'expired' };
        }

        if ((evaluated.isExpired || prof.subscriptionStatus === 'expired') && !expiryPromptedRef.current) {
          expiryPromptedRef.current = true;
          setUpgradeReason(
            'Your 7-day free trial or subscription has ended. Upgrade to Pro to unlock AI Photo-to-Pattern and AI Design & Sewing Guide.'
          );
          setUpgradeModalOpen(true);
        }

        const resolvedCurr = normalizeAppCurrency(
          prof.currencyPreference,
          latestPrefsRef.current.currencyPreference
        );
        setUserProfile(prof);
        setLanguageState(prof.language);
        setThemeState(prof.theme);
        setUnitState(prof.unitPreference);
        setCurrencyState(resolvedCurr);
        try {
          window.localStorage.setItem('ai_tailor_pro_currency_pref', resolvedCurr);
        } catch {}
        setRoleState(prof.role);
        pendingOnboardingRef.current = null;
      } else {
        await setDoc(ref, buildInitialProfile(false));
        const createdProf = buildInitialProfile(true);
        setUserProfile(createdProf);
        setCurrencyState(normalizedPrefs.currencyPreference);
        try {
          window.localStorage.setItem('ai_tailor_pro_currency_pref', normalizedPrefs.currencyPreference);
        } catch {}
        pendingOnboardingRef.current = null;
      }
      profileSyncedRef.current = true;
    } catch (err) {
      if (isOfflineFirestoreError(err)) {
        if (attempt < 2) {
          const delayMs = attempt === 0 ? 1500 : 3500;
          await new Promise((r) => setTimeout(r, delayMs));
          if (auth.currentUser?.uid === u.uid) {
            return syncUserProfile(u, attempt + 1);
          }
          return;
        }
        setUserProfile((prev) => prev ?? buildInitialProfile(true));
        return;
      }
      console.error('Profile sync failed:', err);
    }
  }, []);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAuthReady(true);
      profileSyncedRef.current = false;
      if (u) {
        await syncUserProfile(u);
      } else {
        setUserProfile(null);
        setCustomers([]);
        setProjects([]);
        setFabrics([]);
        setSavedPatterns([]);
        setOrders([]);
        setTeamMembers([]);
        setWorkshopTasks([]);
        setRawWorkshopStages([]);
        setMyPaymentRequests([]);
        setStagesLoaded(false);
        seedingStagesRef.current = false;
        expiryPromptedRef.current = false;
      }
    });

    const handleOnline = () => {
      const current = auth.currentUser;
      if (current && !profileSyncedRef.current) {
        void testConnection();
        void syncUserProfile(current);
      }
    };
    window.addEventListener('online', handleOnline);

    return () => {
      unsub();
      window.removeEventListener('online', handleOnline);
    };
  }, [syncUserProfile]);

  // Global billing settings listener (public read on settings/billing)
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'settings', 'billing'),
      (snap) => {
        if (snap.exists()) {
          setBillingSettings({
            ...DEFAULT_BILLING_SETTINGS,
            ...(snap.data() as Partial<BillingSettings>),
          });
        }
      },
      (error) => {
        if (isOfflineFirestoreError(error)) return;
        console.warn('Billing settings sync skipped:', error.message);
      }
    );
    return () => unsub();
  }, []);

  // Firestore real-time subscriptions & local cache fallback (gated on authReady && uid)
  const uid = user?.uid;
  useEffect(() => {
    if (!uid) return;
    try {
      const c = window.localStorage.getItem(`ai_tailor_pro_${uid}_customers`);
      if (c) setCustomers(JSON.parse(c));
      const p = window.localStorage.getItem(`ai_tailor_pro_${uid}_projects`);
      if (p) setProjects(JSON.parse(p));
      const f = window.localStorage.getItem(`ai_tailor_pro_${uid}_fabrics`);
      if (f) setFabrics(JSON.parse(f));
      const sp = window.localStorage.getItem(`ai_tailor_pro_${uid}_savedPatterns`);
      if (sp) setSavedPatterns(JSON.parse(sp));
      const o = window.localStorage.getItem(`ai_tailor_pro_${uid}_orders`);
      if (o) setOrders(JSON.parse(o));
      const tm = window.localStorage.getItem(`ai_tailor_pro_${uid}_teamMembers`);
      if (tm) setTeamMembers(JSON.parse(tm));
      const wt = window.localStorage.getItem(`ai_tailor_pro_${uid}_workshopTasks`);
      if (wt) setWorkshopTasks(JSON.parse(wt));
      const ws = window.localStorage.getItem(`ai_tailor_pro_${uid}_workshopStages`);
      if (ws) {
        setRawWorkshopStages(JSON.parse(ws));
        setStagesLoaded(true);
      }
    } catch {}
  }, [uid]);

  useEffect(() => {
    if (!authReady || !uid) return;

    const subscribeSubCol = <T extends { id: string }>(
      subColName: string,
      setter: (items: T[]) => void
    ) => {
      const colRef = collection(db, 'users', uid, subColName);
      return onSnapshot(
        colRef,
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) } as T));
          setter(items);
          try {
            window.localStorage.setItem(`ai_tailor_pro_${uid}_${subColName}`, JSON.stringify(items));
          } catch {}
        },
        (error) => {
          if (isOfflineFirestoreError(error)) {
            return;
          }
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/${subColName}`);
        }
      );
    };

    const unsubs = [
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (snap.exists()) {
            const prof = snap.data() as UserProfile;
            setUserProfile(prof);
            if (prof.currencyPreference) {
              const nextCurr = normalizeAppCurrency(prof.currencyPreference, 'ETB');
              setCurrencyState(nextCurr);
              try {
                window.localStorage.setItem('ai_tailor_pro_currency_pref', nextCurr);
              } catch {}
            }
          }
        },
        (error) => {
          if (isOfflineFirestoreError(error)) return;
          handleFirestoreError(error, OperationType.GET, `users/${uid}`);
        }
      ),
      onSnapshot(
        query(collection(db, 'payment_requests'), where('userId', '==', uid), limit(25)),
        (snap) => {
          setMyPaymentRequests(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRequestRecord, 'id'>) }))
          );
        },
        (error) => {
          if (isOfflineFirestoreError(error)) return;
          handleFirestoreError(error, OperationType.LIST, 'payment_requests');
        }
      ),
      subscribeSubCol<CustomerProfile>('customers', setCustomers),
      subscribeSubCol<GarmentProject>('projects', setProjects),
      subscribeSubCol<FabricItem>('fabrics', setFabrics),
      subscribeSubCol<SavedPattern>('savedPatterns', setSavedPatterns),
      subscribeSubCol<OrderRecord>('orders', setOrders),
      subscribeSubCol<TeamMember>('teamMembers', setTeamMembers),
      subscribeSubCol<WorkshopTask>('workshopTasks', setWorkshopTasks),
      onSnapshot(
        collection(db, 'users', uid, 'workshopStages'),
        (snap) => {
          const stages = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkshopStage, 'id'>) } as WorkshopStage));
          setRawWorkshopStages(stages);
          setStagesLoaded(true);
          try {
            window.localStorage.setItem(`ai_tailor_pro_${uid}_workshopStages`, JSON.stringify(stages));
          } catch {}
        },
        (error) => {
          if (isOfflineFirestoreError(error)) {
            return;
          }
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/workshopStages`);
        }
      ),
    ];

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, uid]);

  useEffect(() => {
    if (!authReady || !uid || !userProfile || !stagesLoaded) return;
    if (userProfile.stagesInitialized || seedingStagesRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    seedingStagesRef.current = true;
    const initStages = async () => {
      try {
        if (rawWorkshopStages.length === 0) {
          await Promise.all(
            DEFAULT_WORKSHOP_STAGES.map((st) =>
              setDoc(doc(db, 'users', uid, 'workshopStages', `${uid}_${st.key}`), {
                ownerId: uid,
                key: st.key,
                label: st.label,
                sortOrder: st.sortOrder,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              })
            )
          );
        }
        await updateDoc(doc(db, 'users', uid), {
          stagesInitialized: true,
          updatedAt: serverTimestamp(),
        });
        setUserProfile((prev) => (prev ? { ...prev, stagesInitialized: true } : prev));
      } catch (err) {
        seedingStagesRef.current = false;
        if (!isOfflineFirestoreError(err)) {
          console.error('Failed to initialize default workshop stages:', err);
        }
      }
    };
    void initStages();
  }, [authReady, uid, userProfile, stagesLoaded, rawWorkshopStages.length]);

  const workshopStages = useMemo<WorkshopStage[]>(() => {
    if (uid && stagesLoaded && (userProfile?.stagesInitialized || rawWorkshopStages.length > 0)) {
      return [...rawWorkshopStages].sort(
        (a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label)
      );
    }
    return DEFAULT_WORKSHOP_STAGES.map((st) => ({
      id: `default_${st.key}`,
      ownerId: uid || '',
      key: st.key,
      label: st.label,
      sortOrder: st.sortOrder,
    }));
  }, [uid, stagesLoaded, userProfile?.stagesInitialized, rawWorkshopStages]);

  const syncPref = async (patch: Partial<UserProfile>) => {
    if (!uid || !profileSyncedRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    try {
      await updateDoc(doc(db, 'users', uid), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      if (isOfflineFirestoreError(err)) return;
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const setLanguage = (l: AppLanguage) => {
    setLanguageState(l);
    void syncPref({ language: l });
  };
  const setTheme = (t: ThemeMode) => {
    setThemeState(t);
    void syncPref({ theme: t });
  };
  const setUnit = (u: MeasurementUnit) => {
    setUnitState(u);
    void syncPref({ unitPreference: u });
  };
  const setCurrency = (c: AppCurrency) => {
    const safeCurrency = normalizeAppCurrency(c, 'ETB');
    setCurrencyState(safeCurrency);
    try {
      window.localStorage.setItem('ai_tailor_pro_currency_pref', safeCurrency);
    } catch {}
    void syncPref({ currencyPreference: safeCurrency });
  };
  const setRole = (r: UserRole) => {
    setRoleState(r);
    void syncPref({ role: r });
  };

  const pushHistory = useCallback((params: PatternParameters, pieces: PatternPiece2D[]) => {
    setHistory((prev) => [...prev.slice(Math.max(0, prev.length - 19), historyIdx + 1), { params, pieces }]);
    setHistoryIdx((idx) => Math.min(19, idx + 1));
  }, [historyIdx]);

  const setActiveParams = (nextParams: PatternParameters, recordHistory = true) => {
    const generated = generatePatternPieces(activeMeasurements, nextParams);
    if (recordHistory) pushHistory(activeParams, activePieces);
    setActiveParamsState(nextParams);
    setActivePiecesState(generated);
  };

  const setActivePieces = (pieces: PatternPiece2D[], recordHistory = true) => {
    if (recordHistory) pushHistory(activeParams, activePieces);
    setActivePiecesState(pieces);
  };

  const undoDesign = () => {
    if (historyIdx < 0 || !history[historyIdx]) return;
    const entry = history[historyIdx];
    setActiveParamsState(entry.params);
    setActivePiecesState(entry.pieces);
    setHistoryIdx((i) => i - 1);
  };

  const redoDesign = () => {
    if (historyIdx + 1 >= history.length) return;
    const entry = history[historyIdx + 1];
    setActiveParamsState(entry.params);
    setActivePiecesState(entry.pieces);
    setHistoryIdx((i) => i + 1);
  };

  const signInGoogle = async (onboarding?: SignupOnboardingInput) => {
    pendingOnboardingRef.current = onboarding || null;
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      pendingOnboardingRef.current = null;
      throw new Error(formatAuthErrorMessage(err));
    }
  };

  const signOutUser = async () => {
    pendingOnboardingRef.current = null;
    await signOut(auth);
  };

  const getAuthToken = async () => {
    if (!auth.currentUser) throw new Error('Please sign in with Google to use AI features.');
    return auth.currentUser.getIdToken();
  };

  const refreshUserProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    await syncUserProfile(auth.currentUser);
  }, [syncUserProfile]);

  const subscription = useMemo(
    () => evaluateSubscriptionState(userProfile, user?.email),
    [userProfile, user?.email]
  );

  const isAdmin = useMemo(
    () => isAdminEmail(user?.email || userProfile?.email),
    [user?.email, userProfile?.email]
  );

  const openUpgradeModal = useCallback((reason?: string) => {
    setUpgradeReason(reason || null);
    setUpgradeModalOpen(true);
  }, []);

  const closeUpgradeModal = useCallback(() => {
    setUpgradeModalOpen(false);
    setUpgradeReason(null);
  }, []);

  const requireFeatureAccess = useCallback(
    (feature: GatedFeature): boolean => {
      const check = canUseFeature(subscription, feature, Boolean(user));
      if (check.allowed) return true;
      setUpgradeReason(check.message);
      setUpgradeModalOpen(true);
      return false;
    },
    [subscription, user]
  );

  const setActiveModule = useCallback(
    (m: ModuleId) => {
      setActiveModuleState(m);
      const gate = getModuleFeatureGate(m);
      if (gate && user) {
        const check = canUseFeature(subscription, gate, true);
        if (!check.allowed) {
          setUpgradeReason(check.message);
          setUpgradeModalOpen(true);
        }
      }
    },
    [subscription, user]
  );

  const consumeAiCredit = useCallback(async () => {
    if (!uid || !userProfile) return;
    const currentEval = evaluateSubscriptionState(userProfile, user?.email);
    if (currentEval.isPaidActive) return;
    if (userProfile.plan === 'trial' && (userProfile.aiCredits ?? 0) >= 1) {
      const nextCredits = Math.max(0, Math.round(userProfile.aiCredits ?? 0) - 1);
      try {
        await updateDoc(doc(db, 'users', uid), {
          aiCredits: nextCredits,
          updatedAt: serverTimestamp(),
        });
        setUserProfile((prev) => (prev ? { ...prev, aiCredits: nextCredits } : prev));
      } catch (err) {
        if (!isOfflineFirestoreError(err)) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
        }
      }
    }
  }, [uid, userProfile, user?.email]);

  const submitPaymentRequest = useCallback(
    async (input: {
      plan: 'pro' | 'enterprise';
      billingCycle: BillingCycle;
      amount: number;
      currency: 'ETB' | 'USD';
      paymentMethod: 'Telebirr' | 'CBE' | 'International';
      transactionId: string;
      receiptImage?: string;
      notes?: string;
    }) => {
      if (!uid || !user) {
        throw new Error('Please sign in with Google before submitting a payment request.');
      }
      const cleanTxId = input.transactionId.trim().slice(0, 120);
      if (cleanTxId.length < 2) {
        throw new Error('Please enter a valid transaction reference ID.');
      }
      const payload = stripUndefinedDeep({
        userId: uid,
        userEmail: (user.email || userProfile?.email || 'unknown@user.com').trim().slice(0, 160),
        userName: (user.displayName || userProfile?.displayName || 'Atelier User').trim().slice(0, 120),
        plan: input.plan,
        billingCycle: input.billingCycle,
        amount: Number(input.amount),
        currency: input.currency,
        paymentMethod: input.paymentMethod,
        transactionId: cleanTxId,
        ...(input.receiptImage ? { receiptImage: input.receiptImage.slice(0, 640000) } : {}),
        ...(input.notes?.trim() ? { notes: input.notes.trim().slice(0, 500) } : {}),
        status: 'pending' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'payment_requests'), payload);
      if (userProfile?.subscriptionStatus === 'expired') {
        await updateDoc(doc(db, 'users', uid), {
          subscriptionStatus: 'pending',
          updatedAt: serverTimestamp(),
        });
        setUserProfile((prev) => (prev ? { ...prev, subscriptionStatus: 'pending' } : prev));
      }
    },
    [uid, user, userProfile?.email, userProfile?.displayName, userProfile?.subscriptionStatus]
  );

  const createCustomer = async (
    data: Omit<CustomerProfile, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!uid) return null;
    try {
      const payload = stripUndefinedDeep({
        ownerId: uid,
        name: data.name.trim().slice(0, 140) || 'Customer',
        phone: (data.phone || '').trim().slice(0, 40),
        email: (data.email || '').trim().slice(0, 160),
        preferences: (data.preferences || '').trim().slice(0, 500),
        notes: (data.notes || '').trim().slice(0, 1000),
        consentGiven: Boolean(data.consentGiven),
      });
      const ref = await addDoc(collection(db, 'users', uid, 'customers'), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return ref.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}/customers`);
    }
  };

  const deleteCustomer = async (id: string) => {
    if (!uid) return;
    try {
      await deleteDoc(doc(db, 'users', uid, 'customers', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}/customers/${id}`);
    }
  };

  const selectGarmentCategory = (catId: GarmentCategory) => {
    if (catId === 'shirt') {
      setActiveParams(
        {
          ...activeParams,
          garmentCategory: 'shirt',
          closureType: 'buttons',
          buttonCount: Math.max(5, activeParams.buttonCount || 6),
          necklineStyle: 'collar',
          pocketStyle: 'patch',
          sleeveType: activeParams.sleeveType === 'none' ? 'short' : activeParams.sleeveType,
          skirtFlareCm: 2,
          hemLengthCm: activeParams.hemLengthCm > 85 || activeParams.hemLengthCm < 55 ? 70 : activeParams.hemLengthCm,
        },
        true
      );
      return;
    }
    if (catId === 'skirt') {
      setActiveParams(
        {
          ...activeParams,
          garmentCategory: 'skirt',
          closureType: 'zipper_back',
          buttonCount: 0,
          sleeveType: 'none',
          skirtFlareCm: activeParams.skirtFlareCm > 20 ? 10 : Math.max(4, activeParams.skirtFlareCm),
          hemLengthCm:
            activeParams.hemLengthCm > 105 || activeParams.hemLengthCm < 35
              ? 64
              : activeParams.hemLengthCm,
        },
        true
      );
      return;
    }
    if (catId === 'trousers') {
      const nextLen = activeParams.hemLengthCm < 80 || activeParams.hemLengthCm > 125 ? 102 : activeParams.hemLengthCm;
      const nextLeg = activeMeasurements.ankle < 28 ? 38 : activeMeasurements.ankle;
      const nextMeas = deriveMeasurementsFromFourTrouserCore(
        nextLen,
        activeMeasurements.waist,
        activeMeasurements.hip,
        nextLeg,
        activeMeasurements
      );
      const nextParams: PatternParameters = {
        ...activeParams,
        garmentCategory: 'trousers',
        closureType: 'buttons',
        buttonCount: 1,
        sleeveType: 'none',
        pocketStyle: 'side_seam',
        skirtFlareCm: 0,
        hemLengthCm: nextLen,
      };
      const generated = generatePatternPieces(nextMeas, nextParams);
      pushHistory(activeParams, activePieces);
      setActiveMeasurements(nextMeas);
      setActiveParamsState(nextParams);
      setActivePiecesState(generated);
      return;
    }
    if (catId === 'jacket' || catId === 'suit') {
      setActiveParams(
        {
          ...activeParams,
          garmentCategory: catId,
          necklineStyle: 'collar',
          sleeveType: 'long',
          sleeveLengthCm: Math.max(58, activeParams.sleeveLengthCm),
          closureType: 'buttons',
          buttonCount: catId === 'suit' ? 2 : 3,
          pocketStyle: 'welt',
          bustEaseCm: Math.max(8, activeParams.bustEaseCm),
          skirtFlareCm: 2,
          hemLengthCm: activeParams.hemLengthCm > 84 || activeParams.hemLengthCm < 60 ? 73 : activeParams.hemLengthCm,
        },
        true
      );
      return;
    }
    if (catId === 'coat') {
      setActiveParams(
        {
          ...activeParams,
          garmentCategory: 'coat',
          necklineStyle: 'collar',
          sleeveType: 'long',
          sleeveLengthCm: Math.max(60, activeParams.sleeveLengthCm),
          closureType: 'buttons',
          buttonCount: 6,
          pocketStyle: 'welt',
          bustEaseCm: Math.max(10, activeParams.bustEaseCm),
          waistEaseCm: Math.max(8, activeParams.waistEaseCm),
          skirtFlareCm: Math.max(10, activeParams.skirtFlareCm),
          hemLengthCm: Math.max(98, Math.min(122, activeParams.hemLengthCm < 92 ? 104 : activeParams.hemLengthCm)),
        },
        true
      );
      return;
    }
    if (catId === 'abaya') {
      setActiveParams(
        {
          ...activeParams,
          garmentCategory: 'abaya',
          necklineStyle: 'mandarin',
          necklineDepthCm: 5,
          sleeveType: 'long',
          sleeveLengthCm: Math.max(60, activeParams.sleeveLengthCm),
          closureType: 'none',
          buttonCount: 0,
          bustEaseCm: Math.max(10, activeParams.bustEaseCm),
          waistEaseCm: Math.max(12, activeParams.waistEaseCm),
          skirtFlareCm: Math.max(20, activeParams.skirtFlareCm),
          hemLengthCm: Math.max(134, activeParams.hemLengthCm < 120 ? 138 : activeParams.hemLengthCm),
        },
        true
      );
      return;
    }
    if (catId === 'wedding_dress') {
      setActiveParams(
        {
          ...activeParams,
          garmentCategory: 'wedding_dress',
          necklineStyle: 'sweetheart',
          necklineDepthCm: 9,
          sleeveType: 'none',
          closureType: 'zipper_back',
          buttonCount: 0,
          bustEaseCm: 4,
          waistEaseCm: 2,
          skirtFlareCm: Math.max(28, activeParams.skirtFlareCm),
          hemLengthCm: Math.max(136, activeParams.hemLengthCm < 125 ? 142 : activeParams.hemLengthCm),
        },
        true
      );
      return;
    }
    if (catId === 'traditional') {
      setActiveParams(
        {
          ...activeParams,
          garmentCategory: 'traditional',
          necklineStyle: 'boat',
          sleeveType: 'long',
          sleeveLengthCm: 58,
          closureType: 'zipper_back',
          buttonCount: 0,
          skirtFlareCm: Math.max(18, activeParams.skirtFlareCm),
          hemLengthCm: Math.max(122, activeParams.hemLengthCm < 110 ? 128 : activeParams.hemLengthCm),
        },
        true
      );
      return;
    }
    if (catId === 'childrens') {
      setActiveParams(
        {
          ...activeParams,
          garmentCategory: 'childrens',
          necklineStyle: 'crew',
          sleeveType: 'short',
          sleeveLengthCm: 20,
          closureType: 'buttons',
          buttonCount: 3,
          skirtFlareCm: 14,
          hemLengthCm: 72,
        },
        true
      );
      return;
    }
    if (catId === 'uniform') {
      setActiveParams(
        {
          ...activeParams,
          garmentCategory: 'uniform',
          necklineStyle: 'collar',
          sleeveType: 'short',
          sleeveLengthCm: 24,
          closureType: 'buttons',
          buttonCount: 5,
          pocketStyle: 'patch',
          skirtFlareCm: 2,
          hemLengthCm: 72,
        },
        true
      );
      return;
    }
    if (catId === 'dress') {
      setActiveParams(
        {
          ...activeParams,
          garmentCategory: 'dress',
          necklineStyle: 'boat',
          sleeveType: activeParams.sleeveType === 'none' ? 'three_quarter' : activeParams.sleeveType,
          closureType: 'zipper_back',
          buttonCount: 0,
          skirtFlareCm: Math.max(12, activeParams.skirtFlareCm),
          hemLengthCm: activeParams.hemLengthCm < 82 || activeParams.hemLengthCm > 130 ? 104 : activeParams.hemLengthCm,
        },
        true
      );
      return;
    }
    setActiveParams({ ...activeParams, garmentCategory: catId }, true);
  };

  const createProject = async (data: Partial<GarmentProject>) => {
    if (!uid) return null;
    try {
      const safeName =
        (data.name || activeProjectName || 'Atelier Project').trim().slice(0, 160) ||
        'Atelier Project';
      const safeCategory = (data.garmentType || activeParams.garmentCategory || 'dress').slice(0, 64);
      const safePieces = (data.patternPieces || activePieces).slice(0, 40);
      const payload = stripUndefinedDeep({
        ownerId: uid,
        name: safeName,
        customerId: (data.customerId || activeCustomerId || '').slice(0, 128),
        customerName: (data.customerName || 'Walk-in Client').trim().slice(0, 140) || 'Walk-in Client',
        garmentType: safeCategory,
        category: (data.category || safeCategory).slice(0, 64),
        status: data.status || 'draft',
        fabricName: (data.fabricName || activeFabric?.name || 'Studio Muslin').slice(0, 120),
        fabricColor: (data.fabricColor || activeFabricColor || '#0f766e').slice(0, 32),
        measurements: data.measurements || activeMeasurements,
        patternParams: data.patternParams || activeParams,
        patternPieces: safePieces,
        ...(data.unitMaterialCost !== undefined
          ? { unitMaterialCost: Math.max(0, Number(data.unitMaterialCost) || 0) }
          : {}),
        ...(data.unitLaborCost !== undefined
          ? { unitLaborCost: Math.max(0, Number(data.unitLaborCost) || 0) }
          : {}),
        ...(data.unitCost !== undefined
          ? { unitCost: Math.max(0, Number(data.unitCost) || 0) }
          : {}),
        ...(data.costCurrency !== undefined
          ? { costCurrency: data.costCurrency.trim().slice(0, 12) || currency }
          : {}),
        notes: (data.notes || '').slice(0, 2000),
        version: Math.min(10000, Math.max(1, Number(data.version) || 1)),
      });
      const ref = await addDoc(collection(db, 'users', uid, 'projects'), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setActiveProjectId(ref.id);
      return ref.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}/projects`);
    }
  };

  const updateProject = async (id: string, patch: Partial<GarmentProject>) => {
    if (!uid) return;
    try {
      const cleanPatch = stripUndefinedDeep({
        ...patch,
        ...(patch.name !== undefined
          ? { name: patch.name.trim().slice(0, 160) || 'Atelier Project' }
          : {}),
        ...(patch.patternPieces !== undefined
          ? { patternPieces: patch.patternPieces.slice(0, 40) }
          : {}),
        ...(patch.unitMaterialCost !== undefined
          ? { unitMaterialCost: Number(Math.max(0, Number(patch.unitMaterialCost) || 0).toFixed(2)) }
          : {}),
        ...(patch.unitLaborCost !== undefined
          ? { unitLaborCost: Number(Math.max(0, Number(patch.unitLaborCost) || 0).toFixed(2)) }
          : {}),
        ...(patch.unitCost !== undefined
          ? { unitCost: Number(Math.max(0, Number(patch.unitCost) || 0).toFixed(2)) }
          : {}),
        ...(patch.costCurrency !== undefined
          ? { costCurrency: patch.costCurrency.trim().slice(0, 12) || currency }
          : {}),
      });
      await updateDoc(doc(db, 'users', uid, 'projects', id), {
        ...cleanPatch,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/projects/${id}`);
    }
  };

  const saveActiveProjectChanges = async (): Promise<boolean> => {
    if (!uid) return false;
    if (activeProjectId) {
      const existingProj = projects.find((p) => p.id === activeProjectId);
      await updateProject(activeProjectId, {
        name: activeProjectName,
        garmentType: activeParams.garmentCategory,
        category: activeParams.garmentCategory,
        fabricName: activeFabric?.name || 'Studio Muslin',
        fabricColor: activeFabricColor,
        measurements: activeMeasurements,
        patternParams: activeParams,
        patternPieces: activePieces,
        version: (existingProj?.version || 1) + 1,
      });
      return true;
    }
    const createdId = await createProject({
      name: activeProjectName,
      garmentType: activeParams.garmentCategory,
      patternParams: activeParams,
      patternPieces: activePieces,
      measurements: activeMeasurements,
      fabricName: activeFabric?.name,
      fabricColor: activeFabricColor,
      status: 'pattern_ready',
    });
    return Boolean(createdId);
  };

  const deleteProject = async (id: string) => {
    if (!uid) return;
    try {
      await deleteDoc(doc(db, 'users', uid, 'projects', id));
      if (activeProjectId === id) setActiveProjectId(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}/projects/${id}`);
    }
  };

  const matchFabricByName = (fabricName?: string, fabricId?: string) => {
    const combined: FabricItem[] = [
      ...fabrics,
      ...BUILTIN_FABRIC_CATALOG.map((f, idx) => ({
        ...f,
        id: `builtin-${idx}`,
        ownerId: 'catalog',
      })),
    ];
    if (fabricId) {
      const byId = combined.find((f) => f.id === fabricId);
      if (byId) return byId;
    }
    if (fabricName) {
      const byName = combined.find((f) => f.name.toLowerCase() === fabricName.toLowerCase());
      if (byName) return byName;
    }
    return null;
  };

  const loadProjectIntoStudio = (
    project: GarmentProject,
    targetModule: ModuleId | null = 'pattern-2d'
  ) => {
    pushHistory(activeParams, activePieces);
    setActiveProjectId(project.id);
    setActiveProjectName(project.name);
    if (project.customerId) setActiveCustomerId(project.customerId);
    const matchedFab = matchFabricByName(project.fabricName, project.fabricId);
    if (matchedFab) setActiveFabric(matchedFab);
    if (project.fabricColor) setActiveFabricColor(project.fabricColor);

    const nextMeasurements: BodyMeasurements = project.measurements
      ? { ...DEFAULT_MEASUREMENTS_CM, ...project.measurements }
      : activeMeasurements;
    setActiveMeasurements(nextMeasurements);

    const mergedParams: PatternParameters = {
      ...DEFAULT_PATTERN_PARAMS,
      ...(project.patternParams || {}),
      garmentCategory: project.garmentType,
    };
    setActiveParamsState(mergedParams);

    const nextPieces =
      project.patternPieces && project.patternPieces.length > 0
        ? project.patternPieces
        : generatePatternPieces(nextMeasurements, mergedParams);
    setActivePiecesState(nextPieces);

    if (targetModule) {
      setActiveModule(targetModule);
    }
  };

  const loadSavedPatternIntoStudio = (
    pat: SavedPattern,
    targetModule: ModuleId | null = 'pattern-2d'
  ) => {
    pushHistory(activeParams, activePieces);
    setActiveProjectId(null);
    setActiveProjectName(pat.name);
    const nextMeasurements: BodyMeasurements = pat.measurements
      ? { ...DEFAULT_MEASUREMENTS_CM, ...pat.measurements }
      : activeMeasurements;
    setActiveMeasurements(nextMeasurements);

    const mergedParams: PatternParameters = {
      ...DEFAULT_PATTERN_PARAMS,
      ...(pat.parameters || {}),
      garmentCategory: pat.garmentType,
      baseSize: pat.baseSize,
      seamAllowanceCm: pat.seamAllowanceCm,
    };
    setActiveParamsState(mergedParams);

    const nextPieces =
      pat.patternPieces && pat.patternPieces.length > 0
        ? pat.patternPieces
        : generatePatternPieces(nextMeasurements, mergedParams);
    setActivePiecesState(nextPieces);

    if (targetModule) {
      setActiveModule(targetModule);
    }
  };

  const createFabric = async (
    data: Omit<FabricItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!uid) return;
    try {
      const payload = stripUndefinedDeep({
        ownerId: uid,
        name: data.name.trim().slice(0, 140) || 'Custom Fabric',
        category: (data.category || 'Cotton').trim().slice(0, 64) || 'Cotton',
        color: (data.color || '#0f766e').trim().slice(0, 40) || '#0f766e',
        texture: (data.texture || '').trim().slice(0, 80),
        weightGsm: Math.min(2000, Math.max(0, Number(data.weightGsm) || 0)),
        thicknessMm: Math.min(50, Math.max(0, Number(data.thicknessMm) || 0)),
        stretchPct: Math.min(200, Math.max(0, Number(data.stretchPct) || 0)),
        transparency: Math.min(1, Math.max(0, Number(data.transparency) || 0)),
        drape: Math.min(1, Math.max(0, Number(data.drape) || 0)),
        pricePerMeter: Math.min(100000, Math.max(0, Number(data.pricePerMeter) || 0)),
        widthCm: Math.min(500, Math.max(10, Number(data.widthCm) || 150)),
        supplier: (data.supplier || '').trim().slice(0, 140),
        availableMeters: Math.min(1000000, Math.max(0, Number(data.availableMeters) || 0)),
      });
      await addDoc(collection(db, 'users', uid, 'fabrics'), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}/fabrics`);
    }
  };

  const deleteFabric = async (id: string) => {
    if (!uid) return;
    try {
      await deleteDoc(doc(db, 'users', uid, 'fabrics', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}/fabrics/${id}`);
    }
  };

  const savePatternToCollection = async (name: string, categoryOverride?: GarmentCategory) => {
    if (!uid) return;
    try {
      const chosenCategory = categoryOverride || activeParams.garmentCategory;
      const safePieces = activePieces.slice(0, 40);
      const nextParams: PatternParameters = {
        ...activeParams,
        garmentCategory: chosenCategory,
      };
      const payload = stripUndefinedDeep({
        ownerId: uid,
        name: (name.trim() || `${chosenCategory} Pattern`).slice(0, 160),
        garmentType: chosenCategory,
        category: chosenCategory,
        baseSize: nextParams.baseSize,
        seamAllowanceCm: Math.min(10, Math.max(0, Number(nextParams.seamAllowanceCm) || 1.5)),
        parameters: nextParams,
        measurements: activeMeasurements,
        patternPieces: safePieces,
        pieceCount: Math.min(50, Math.max(1, safePieces.length)),
      });
      await addDoc(collection(db, 'users', uid, 'savedPatterns'), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}/savedPatterns`);
    }
  };

  const updateSavedPatternCategory = async (id: string, garmentType: GarmentCategory) => {
    if (!uid) return;
    try {
      const existingPat = savedPatterns.find((p) => p.id === id);
      const nextParams = stripUndefinedDeep({
        ...DEFAULT_PATTERN_PARAMS,
        ...(existingPat?.parameters || {}),
        garmentCategory: garmentType,
      });
      await updateDoc(doc(db, 'users', uid, 'savedPatterns', id), {
        garmentType,
        category: garmentType,
        parameters: nextParams,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/savedPatterns/${id}`);
    }
  };

  const assignPatternToProject = async (
    pat: SavedPattern,
    projectId: string
  ): Promise<boolean> => {
    if (!uid || !projectId) return false;
    const targetProj = projects.find((p) => p.id === projectId);
    if (!targetProj) return false;
    const mergedParams: PatternParameters = {
      ...DEFAULT_PATTERN_PARAMS,
      ...(pat.parameters || {}),
      garmentCategory: pat.garmentType,
      baseSize: pat.baseSize,
      seamAllowanceCm: pat.seamAllowanceCm,
    };
    const nextMeasurements = pat.measurements
      ? { ...DEFAULT_MEASUREMENTS_CM, ...pat.measurements }
      : targetProj.measurements || DEFAULT_MEASUREMENTS_CM;
    const nextPieces =
      pat.patternPieces && pat.patternPieces.length > 0
        ? pat.patternPieces.slice(0, 40)
        : generatePatternPieces(nextMeasurements, mergedParams).slice(0, 40);

    await updateProject(projectId, {
      garmentType: pat.garmentType,
      category: pat.category || pat.garmentType,
      measurements: nextMeasurements,
      patternParams: mergedParams,
      patternPieces: nextPieces,
      version: Math.min(10000, (targetProj.version || 1) + 1),
    });

    if (activeProjectId === projectId) {
      pushHistory(activeParams, activePieces);
      setActiveMeasurements(nextMeasurements);
      setActiveParamsState(mergedParams);
      setActivePiecesState(nextPieces);
    }
    return true;
  };

  const assignCurrentPatternToProject = async (projectId: string): Promise<boolean> => {
    if (!uid || !projectId) return false;
    const targetProj = projects.find((p) => p.id === projectId);
    if (!targetProj) return false;
    await updateProject(projectId, {
      garmentType: activeParams.garmentCategory,
      category: activeParams.garmentCategory,
      fabricName: activeFabric?.name || targetProj.fabricName || 'Studio Muslin',
      fabricColor: activeFabricColor || targetProj.fabricColor || '#0f766e',
      measurements: activeMeasurements,
      patternParams: activeParams,
      patternPieces: activePieces.slice(0, 40),
      version: Math.min(10000, (targetProj.version || 1) + 1),
    });
    setActiveProjectId(projectId);
    setActiveProjectName(targetProj.name);
    if (targetProj.customerId) setActiveCustomerId(targetProj.customerId);
    return true;
  };

  const deleteSavedPattern = async (id: string) => {
    if (!uid) return;
    try {
      await deleteDoc(doc(db, 'users', uid, 'savedPatterns', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}/savedPatterns/${id}`);
    }
  };

  const createOrder = async (
    data: Omit<OrderRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!uid) return;
    try {
      const payload = stripUndefinedDeep({
        ownerId: uid,
        orderNumber: (data.orderNumber || `ATP-${Date.now().toString().slice(-4)}`).trim().slice(0, 40),
        customerId: (data.customerId || '').slice(0, 128),
        customerName: (data.customerName || 'Walk-in Client').trim().slice(0, 140) || 'Walk-in Client',
        projectName: (data.projectName || 'Atelier Garment').trim().slice(0, 160) || 'Atelier Garment',
        status: data.status || 'pending',
        ...(data.quantity !== undefined
          ? { quantity: Math.max(1, Math.min(100000, Math.round(Number(data.quantity) || 1))) }
          : {}),
        ...(data.unitCost !== undefined
          ? { unitCost: Number(Math.max(0, Number(data.unitCost) || 0).toFixed(2)) }
          : {}),
        materialCost: Number(Math.max(0, Number(data.materialCost) || 0).toFixed(2)),
        laborCost: Number(Math.max(0, Number(data.laborCost) || 0).toFixed(2)),
        totalAmount: Number(Math.max(0, Number(data.totalAmount) || 0).toFixed(2)),
        currency: (data.currency || currency).trim().slice(0, 12) || currency,
        dueDate: (data.dueDate || '').trim().slice(0, 32),
        notes: (data.notes || '').trim().slice(0, 800),
      });
      await addDoc(collection(db, 'users', uid, 'orders'), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}/orders`);
    }
  };

  const updateOrder = async (
    id: string,
    patch: Partial<Omit<OrderRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>
  ) => {
    if (!uid) return;
    try {
      const existing = orders.find((o) => o.id === id);
      const cleanPatch = stripUndefinedDeep({
        ...sanitizeOrderPatch(patch, existing),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', uid, 'orders', id), cleanPatch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/orders/${id}`);
    }
  };

  const updateOrderStatus = async (id: string, status: OrderRecord['status']) => {
    await updateOrder(id, { status });
  };

  const deleteOrder = async (id: string) => {
    if (!uid) return;
    try {
      await deleteDoc(doc(db, 'users', uid, 'orders', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}/orders/${id}`);
    }
  };

  const createTeamMember = async (
    data: Omit<TeamMember, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!uid) return;
    try {
      await addDoc(
        collection(db, 'users', uid, 'teamMembers'),
        stripUndefinedDeep({
          ...data,
          name: data.name.trim().slice(0, 140),
          role: data.role.trim().slice(0, 80),
          specialty: (data.specialty || '').trim().slice(0, 120),
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}/teamMembers`);
    }
  };

  const updateTeamMember = async (
    id: string,
    patch: Partial<Pick<TeamMember, 'name' | 'role' | 'specialty' | 'status'>>
  ) => {
    if (!uid) return;
    try {
      const cleanPatch = stripUndefinedDeep({
        ...(patch.name !== undefined ? { name: patch.name.trim().slice(0, 140) || 'Specialist' } : {}),
        ...(patch.role !== undefined ? { role: patch.role.trim().slice(0, 80) || 'Tailor' } : {}),
        ...(patch.specialty !== undefined ? { specialty: patch.specialty.trim().slice(0, 120) } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', uid, 'teamMembers', id), cleanPatch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/teamMembers/${id}`);
    }
  };

  const deleteTeamMember = async (id: string) => {
    if (!uid) return;
    try {
      await deleteDoc(doc(db, 'users', uid, 'teamMembers', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}/teamMembers/${id}`);
    }
  };

  const createWorkshopTask = async (
    data: Omit<WorkshopTask, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!uid) return;
    try {
      await addDoc(
        collection(db, 'users', uid, 'workshopTasks'),
        stripUndefinedDeep({
          ...data,
          title: data.title.trim().slice(0, 160),
          projectName: (data.projectName || '').trim().slice(0, 160),
          assigneeName: (data.assigneeName || '').trim().slice(0, 140),
          stage: (data.stage || 'cutting').trim().slice(0, 80) || 'cutting',
          dueDate: (data.dueDate || '').trim().slice(0, 32),
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}/workshopTasks`);
    }
  };

  const updateWorkshopTask = async (
    id: string,
    patch: Partial<Pick<WorkshopTask, 'title' | 'projectName' | 'assigneeName' | 'stage' | 'status' | 'dueDate'>>
  ) => {
    if (!uid) return;
    try {
      const cleanPatch = stripUndefinedDeep({
        ...(patch.title !== undefined ? { title: patch.title.trim().slice(0, 160) || 'Workshop Task' } : {}),
        ...(patch.projectName !== undefined ? { projectName: patch.projectName.trim().slice(0, 160) } : {}),
        ...(patch.assigneeName !== undefined ? { assigneeName: patch.assigneeName.trim().slice(0, 140) } : {}),
        ...(patch.stage !== undefined ? { stage: patch.stage.trim().slice(0, 80) || 'cutting' } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate.trim().slice(0, 32) } : {}),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', uid, 'workshopTasks', id), cleanPatch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/workshopTasks/${id}`);
    }
  };

  const updateWorkshopTaskStatus = async (id: string, status: WorkshopTask['status']) => {
    await updateWorkshopTask(id, { status });
  };

  const deleteWorkshopTask = async (id: string) => {
    if (!uid) return;
    try {
      await deleteDoc(doc(db, 'users', uid, 'workshopTasks', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}/workshopTasks/${id}`);
    }
  };

  const ensurePersistedStages = async () => {
    if (!uid) return;
    if (userProfile?.stagesInitialized || rawWorkshopStages.length > 0) return;
    await Promise.all(
      DEFAULT_WORKSHOP_STAGES.map((st) =>
        setDoc(doc(db, 'users', uid, 'workshopStages', `${uid}_${st.key}`), {
          ownerId: uid,
          key: st.key,
          label: st.label,
          sortOrder: st.sortOrder,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      )
    );
    await updateDoc(doc(db, 'users', uid), {
      stagesInitialized: true,
      updatedAt: serverTimestamp(),
    });
    setUserProfile((prev) => (prev ? { ...prev, stagesInitialized: true } : prev));
  };

  const createWorkshopStage = async (label: string): Promise<WorkshopStage | null> => {
    if (!uid) return null;
    const cleanLabel = label.trim().slice(0, 80);
    if (!cleanLabel) return null;
    try {
      await ensurePersistedStages();
      const asciiSlug = cleanLabel
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
      const suffix = Date.now().toString(36).slice(-5);
      const key = (asciiSlug ? `${asciiSlug}_${suffix}` : `stage_${suffix}`).slice(0, 80);
      const maxOrder = workshopStages.reduce((mx, s) => Math.max(mx, s.sortOrder), -1);
      const sortOrder = Math.min(1000, maxOrder + 1);
      const ref = await addDoc(collection(db, 'users', uid, 'workshopStages'), {
        ownerId: uid,
        key,
        label: cleanLabel,
        sortOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { id: ref.id, ownerId: uid, key, label: cleanLabel, sortOrder };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}/workshopStages`);
      return null;
    }
  };

  const updateWorkshopStage = async (
    id: string,
    patch: Partial<Pick<WorkshopStage, 'label' | 'sortOrder'>>
  ) => {
    if (!uid) return;
    try {
      let targetId = id;
      if (id.startsWith('default_')) {
        await ensurePersistedStages();
        const key = id.replace(/^default_/, '');
        targetId = `${uid}_${key}`;
      }
      const cleanPatch = stripUndefinedDeep({
        ...(patch.label !== undefined ? { label: patch.label.trim().slice(0, 80) || 'Stage' } : {}),
        ...(patch.sortOrder !== undefined
          ? { sortOrder: Math.max(0, Math.min(1000, Math.round(patch.sortOrder))) }
          : {}),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', uid, 'workshopStages', targetId), cleanPatch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/workshopStages/${id}`);
    }
  };

  const deleteWorkshopStage = async (id: string) => {
    if (!uid) return;
    try {
      let targetId = id;
      if (id.startsWith('default_')) {
        await ensurePersistedStages();
        const key = id.replace(/^default_/, '');
        targetId = `${uid}_${key}`;
      }
      await deleteDoc(doc(db, 'users', uid, 'workshopStages', targetId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}/workshopStages/${id}`);
    }
  };

  const exportBackupJson = () => {
    try {
      const backup = {
        version: 1,
        exportedAt: new Date().toISOString(),
        userProfile,
        customers,
        projects,
        fabrics,
        savedPatterns,
        orders,
        teamMembers,
        workshopTasks,
        workshopStages,
      };
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ai_tailor_pro_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export backup failed:', err);
    }
  };

  const importBackupJson = async (jsonString: string) => {
    if (!uid) {
      throw new Error('Please sign in with Google to restore a backup.');
    }
    const parsed = JSON.parse(jsonString);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Invalid backup file format.');
    }
    if (Array.isArray(parsed.customers)) {
      for (const c of parsed.customers) {
        const { id, ...data } = c;
        if (id) {
          await setDoc(doc(db, 'users', uid, 'customers', id), stripUndefinedDeep({ ...data, ownerId: uid, updatedAt: serverTimestamp() }), { merge: true });
        }
      }
    }
    if (Array.isArray(parsed.projects)) {
      for (const p of parsed.projects) {
        const { id, ...data } = p;
        if (id) {
          await setDoc(doc(db, 'users', uid, 'projects', id), stripUndefinedDeep({ ...data, ownerId: uid, updatedAt: serverTimestamp() }), { merge: true });
        }
      }
    }
    if (Array.isArray(parsed.fabrics)) {
      for (const f of parsed.fabrics) {
        const { id, ...data } = f;
        if (id) {
          await setDoc(doc(db, 'users', uid, 'fabrics', id), stripUndefinedDeep({ ...data, ownerId: uid, updatedAt: serverTimestamp() }), { merge: true });
        }
      }
    }
    if (Array.isArray(parsed.savedPatterns)) {
      for (const s of parsed.savedPatterns) {
        const { id, ...data } = s;
        if (id) {
          await setDoc(doc(db, 'users', uid, 'savedPatterns', id), stripUndefinedDeep({ ...data, ownerId: uid, updatedAt: serverTimestamp() }), { merge: true });
        }
      }
    }
    if (Array.isArray(parsed.orders)) {
      for (const o of parsed.orders) {
        const { id, ...data } = o;
        if (id) {
          await setDoc(doc(db, 'users', uid, 'orders', id), stripUndefinedDeep({ ...data, ownerId: uid, updatedAt: serverTimestamp() }), { merge: true });
        }
      }
    }
    if (Array.isArray(parsed.teamMembers)) {
      for (const t of parsed.teamMembers) {
        const { id, ...data } = t;
        if (id) {
          await setDoc(doc(db, 'users', uid, 'teamMembers', id), stripUndefinedDeep({ ...data, ownerId: uid, updatedAt: serverTimestamp() }), { merge: true });
        }
      }
    }
    if (Array.isArray(parsed.workshopTasks)) {
      for (const wt of parsed.workshopTasks) {
        const { id, ...data } = wt;
        if (id) {
          await setDoc(doc(db, 'users', uid, 'workshopTasks', id), stripUndefinedDeep({ ...data, ownerId: uid, updatedAt: serverTimestamp() }), { merge: true });
        }
      }
    }
    if (Array.isArray(parsed.workshopStages)) {
      for (const ws of parsed.workshopStages) {
        const { id, key, ...data } = ws;
        if (key) {
          await setDoc(doc(db, 'users', uid, 'workshopStages', `${uid}_${key}`), stripUndefinedDeep({ ...data, key, ownerId: uid, updatedAt: serverTimestamp() }), { merge: true });
        }
      }
    }
    await refreshUserProfile();
  };

  const seedStarterWorkspace = async () => {
    if (!uid) return;
    const custId = await createCustomer({
      name: 'Selamawit Bekele',
      phone: '+251 911 24 88 10',
      email: 'selam.atelier@example.com',
      preferences: 'Tailored emerald and earth tones, 1.5 cm seam allowance',
      notes: 'Regular client for bespoke dresses and blazers.',
      consentGiven: true,
    });
    if (custId) {
      await addDoc(collection(db, 'users', uid, 'customers', custId, 'measurements'), {
        ownerId: uid,
        customerId: custId,
        label: 'Initial Fitting Profile',
        unit: 'cm',
        source: 'manual',
        values: DEFAULT_MEASUREMENTS_CM,
        notes: 'Verified in atelier with fiberglass tape.',
        createdAt: serverTimestamp(),
      });
    }
    await createProject({
      name: 'Emerald Princess-Seam Midi Dress',
      customerId: custId || '',
      customerName: 'Selamawit Bekele',
      garmentType: 'dress',
      status: 'pattern_ready',
      fabricName: 'Mulberry Habotai Silk',
      fabricColor: '#0f766e',
      patternParams: DEFAULT_PATTERN_PARAMS,
    });
    await createOrder({
      orderNumber: 'ATP-1042',
      customerId: custId || '',
      customerName: 'Selamawit Bekele',
      projectName: 'Emerald Princess-Seam Midi Dress',
      status: 'sewing',
      materialCost: 145,
      laborCost: 190,
      totalAmount: 335,
      currency,
      dueDate: '2026-12-18',
      notes: 'First muslin toile approved.',
    });
    await createTeamMember({
      name: 'Dawit Tadesse',
      role: 'Master Pattern Cutter',
      specialty: 'Structured Jackets & Bodices',
      status: 'active',
    });
    await createWorkshopTask({
      title: 'Cut Front & Back Bodice Panels',
      projectName: 'Emerald Princess-Seam Midi Dress',
      assigneeName: 'Dawit Tadesse',
      stage: 'cutting',
      status: 'in_progress',
      dueDate: '2026-12-12',
    });
  };

  const value = useMemo<TailorContextValue>(
    () => ({
      user,
      authReady,
      userProfile,
      activeModule,
      setActiveModule,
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
      getAuthToken,
      refreshUserProfile,
      subscription,
      isAdmin,
      billingSettings,
      myPaymentRequests,
      upgradeModalOpen,
      upgradeReason,
      openUpgradeModal,
      closeUpgradeModal,
      requireFeatureAccess,
      consumeAiCredit,
      submitPaymentRequest,
      customers,
      projects,
      fabrics,
      savedPatterns,
      orders,
      teamMembers,
      workshopTasks,
      workshopStages,
      activeProjectId,
      activeProjectName,
      setActiveProjectName,
      activeCustomerId,
      setActiveCustomerId,
      activeMeasurements,
      setActiveMeasurements,
      measurementConfirmed,
      setMeasurementConfirmed,
      activeParams,
      setActiveParams,
      activePieces,
      setActivePieces,
      undoDesign,
      redoDesign,
      canUndo: historyIdx >= 0,
      canRedo: historyIdx + 1 < history.length,
      activeFabric,
      setActiveFabric,
      activeFabricColor,
      setActiveFabricColor,
      createCustomer,
      deleteCustomer,
      createProject,
      updateProject,
      saveActiveProjectChanges,
      deleteProject,
      loadProjectIntoStudio,
      loadSavedPatternIntoStudio,
      selectGarmentCategory,
      createFabric,
      deleteFabric,
      savePatternToCollection,
      updateSavedPatternCategory,
      assignPatternToProject,
      assignCurrentPatternToProject,
      deleteSavedPattern,
      createOrder,
      updateOrder,
      updateOrderStatus,
      deleteOrder,
      createTeamMember,
      updateTeamMember,
      deleteTeamMember,
      createWorkshopTask,
      updateWorkshopTask,
      updateWorkshopTaskStatus,
      deleteWorkshopTask,
      createWorkshopStage,
      updateWorkshopStage,
      deleteWorkshopStage,
      seedStarterWorkspace,
      exportBackupJson,
      importBackupJson,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      user,
      authReady,
      userProfile,
      activeModule,
      language,
      theme,
      unit,
      currency,
      role,
      subscription,
      isAdmin,
      billingSettings,
      myPaymentRequests,
      upgradeModalOpen,
      upgradeReason,
      customers,
      projects,
      fabrics,
      savedPatterns,
      orders,
      teamMembers,
      workshopTasks,
      workshopStages,
      activeProjectId,
      activeProjectName,
      activeCustomerId,
      activeMeasurements,
      measurementConfirmed,
      activeParams,
      activePieces,
      historyIdx,
      history.length,
      activeFabric,
      activeFabricColor,
    ]
  );

  return <TailorContext.Provider value={value}>{children}</TailorContext.Provider>;
}

export function useTailor() {
  const ctx = useContext(TailorContext);
  if (!ctx) throw new Error('useTailor must be used within TailorProvider');
  return ctx;
}
