export type AppLanguage = 'en' | 'am' | 'om' | 'ar' | 'fr' | 'es' | 'zh';
export type ThemeMode = 'dark' | 'light';
export type MeasurementUnit = 'cm' | 'mm' | 'in';
export type AppCurrency = 'ETB' | 'USD' | 'EUR' | 'GBP';
export type UserRole = 'tailor' | 'designer' | 'workshop_owner' | 'factory' | 'admin';

export type ModuleId =
  | 'dashboard'
  | 'new-design'
  | 'measurements'
  | 'photo-to-pattern'
  | 'pattern-2d'
  | 'studio-3d'
  | 'fabric-library'
  | 'customers'
  | 'size-grading'
  | 'pattern-collection'
  | 'projects'
  | 'fabric-calculator'
  | 'ai-guide'
  | 'production'
  | 'cost-estimator'
  | 'orders'
  | 'team'
  | 'settings'
  | 'admin';

export type GarmentCategory =
  | 'dress'
  | 'shirt'
  | 'skirt'
  | 'trousers'
  | 'jacket'
  | 'suit'
  | 'coat'
  | 'abaya'
  | 'wedding_dress'
  | 'traditional'
  | 'childrens'
  | 'uniform'
  | 'custom';

export type SizeCode = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL' | 'CUSTOM';

export interface BodyMeasurements {
  height: number;
  neck: number;
  shoulderWidth: number;
  bustChest: number;
  underbust: number;
  waist: number;
  hip: number;
  backWidth: number;
  frontLength: number;
  backLength: number;
  shoulderLength: number;
  armholeDepth: number;
  sleeveLength: number;
  upperArm: number;
  elbow: number;
  wrist: number;
  thigh: number;
  knee: number;
  calf: number;
  ankle: number;
  inseam: number;
  outseam: number;
  [customKey: string]: number;
}

export interface MeasurementRecord {
  id: string;
  ownerId: string;
  customerId: string;
  label: string;
  unit: MeasurementUnit;
  source: 'manual' | 'ai_estimated_unconfirmed' | 'ai_confirmed';
  values: BodyMeasurements;
  notes?: string;
  createdAt?: unknown;
}

export interface CustomerProfile {
  id: string;
  ownerId: string;
  name: string;
  phone?: string;
  email?: string;
  preferences?: string;
  notes?: string;
  consentGiven: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type Point2D = {
  x: number;
  y: number;
  cx1?: number;
  cy1?: number;
  cx2?: number;
  cy2?: number;
  notch?: boolean;
  label?: string;
};

export interface Dart2D {
  id: string;
  apex: Point2D;
  legLeft: Point2D;
  legRight: Point2D;
  label: string;
}

export interface ConstructionLine2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label?: string;
  dashed?: boolean;
}

export interface DiamondDart2D {
  id: string;
  label: string;
  top: Point2D;
  left: Point2D;
  bottom: Point2D;
  right: Point2D;
}

export interface PatternPiece2D {
  id: string;
  name: string;
  code: string;
  cutQty: number;
  onFold: boolean;
  unfolded?: boolean;
  mirrorPair: boolean;
  seamAllowanceCm: number;
  grainline: { start: Point2D; end: Point2D };
  points: Point2D[];
  darts: Dart2D[];
  diamondDarts?: DiamondDart2D[];
  constructionLines?: ConstructionLine2D[];
  pleatsCount?: number;
  notes?: string;
  rotationDeg?: number;
  offsetX?: number;
  offsetY?: number;
  scale?: number;
}

export interface MasterSloperBreakdown {
  shirtLengthCm: number;
  bustChestCm: number;
  waistCm: number;
  acrossShoulderCm: number;
  chestLineDropCm: number; // ሀ-ሐ, ነ-ዘ = ደረት/4
  neckWidthCm: number; // ሀ-ሰ, ነ-ኘ = ደረት/12
  frontNeckDepthCm: number; // ሀ-ረ = ደረት/12
  backNeckRiseCm: number; // ኘ-አ = 3 cm
  acrossFrameCm: number; // ሀ-ሠ, ሐ-ሸ, ነ-ወ, ዘ-ደ = ደረት/5
  shoulderLengthCm: number; // ሰ-ቸ, አ-ከ
  frontChestWidthCm: number; // ሐ-ቀ, ለ-ተ = ደረት/4 + 2 + 1
  backChestWidthCm: number; // ዘ-ጀ, የ-ጨ = ደረት/4 + 2
  waistWidthCm: number; // መ-በ, ዠ-ጠ = ወገብ/4 + 2
  dartCenterOffsetCm: number; // ሐ-ሸ/2, ዘ-ደ/2 = ደረት/10
  neckToWaistCm: number; // ሀ-መ, ነ-ዠ
}

export interface SkirtSloperBreakdown {
  skirtLengthCm: number; // ሀ-ለ = የጉርድ ቁመት
  hipCm: number; // ዳሌ ዙሪያ
  waistCm: number; // ወገብ ዙሪያ
  waistToHipCm: number; // ሐ-ሠ፣ መ-ቀ = ከወገብ እስከ ዳሌ
  hipPanelWidthCm: number; // ሀ-ሐ፣ ሀ-መ፣ ለ-ሰ፣ ለ-ረ = ዳሌ/4 + 3
  waistPanelWidthCm: number; // ሐ-ተ፣ መ-በ = ወገብ/4 + 3
  waistSideRiseCm: number; // ከ በ እና ተ ወደ ላይ = 3 cm
  hipSideRiseCm: number; // ቸ ወደ ላይ = 5 cm
  frontDartLengthCm: number; // የፊት ዳርት ርዝመት = 9 cm
  backDartLengthCm: number; // የኋላ ዳርት ርዝመት = 11 cm
  dartWidthCm: number; // ዳርት ስፋት = 3 cm
  zipperLenCm: number; // ዚፕ = 15 cm
  middleGapCm: number; // 5 cm
  slitLenCm: number; // ስሊት = 17 cm
}

export interface TrouserSloperBreakdown {
  trouserLengthCm: number; // A-E, B-F = የሱሪ ቁመት
  waistCm: number; // ወገብ ዙሪያ
  hipCm: number; // ዳሌ ዙሪያ
  legOpeningCm: number; // የእግር ማስገብያ / ቁርጭምጭሚት ዙሪያ
  frameWidthCm: number; // A-B, C-D = ዳሌ / 4
  crotchDepthCm: number; // A-C, B-D = ዳሌ / 4
  waistToHipCm: number; // X1-Y = ከወገብ እስከ ዳሌ
  kneeDropCm: number; // A-M, B-N = ከወገብ እስከ ጉልበት
  waistQuarterCm: number; // A-X, B-X = ወገብ / 4
  kneeQuarterCm: number; // S-S1, S-S2 = ጉልበት / 4
  legOpeningQuarterCm: number; // V-V1, V-V2 = ቁርጭምጭሚት / 4
  frontDartLenCm: number; // Front K-O = 9 cm
  backDartLenCm: number; // Back K-O = 11 cm
  dartHalfWidthCm: number; // K-I, K-J = 1.5 cm
  frontCrotchForkCm: number; // A2-A / C-C2 = 7 cm
  backCrotchForkCm: number; // E1-E + 3cm = 10 cm
  backWaistRiseCm: number; // Back X-X1 = 3 cm
}

export interface PatternParameters {
  garmentCategory: GarmentCategory;
  baseSize: SizeCode;
  fitEase: 'tailored' | 'regular' | 'relaxed';
  bustEaseCm: number;
  waistEaseCm: number;
  hipEaseCm: number;
  seamAllowanceCm: number;
  necklineStyle: 'crew' | 'v_neck' | 'boat' | 'collar' | 'sweetheart' | 'mandarin';
  necklineDepthCm: number;
  sleeveType: 'none' | 'short' | 'three_quarter' | 'long' | 'bell' | 'raglan';
  sleeveLengthCm: number;
  hemLengthCm: number;
  skirtFlareCm: number;
  waistSuppressionCm: number;
  dartIntakeCm: number;
  pleatsCount: number;
  pocketStyle: 'none' | 'patch' | 'welt' | 'side_seam';
  closureType: 'none' | 'buttons' | 'zipper_back' | 'zipper_side' | 'wrap';
  buttonCount: number;
  unfoldOnFold?: boolean;
}

export interface FabricItem {
  id: string;
  ownerId: string;
  name: string;
  category: string;
  color: string;
  texture?: string;
  weightGsm: number;
  thicknessMm?: number;
  stretchPct?: number;
  transparency?: number;
  drape?: number;
  pricePerMeter: number;
  widthCm: number;
  supplier?: string;
  availableMeters: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GarmentProject {
  id: string;
  ownerId: string;
  name: string;
  customerId?: string;
  customerName?: string;
  garmentType: GarmentCategory;
  category?: string;
  status: 'draft' | 'pattern_ready' | 'fitting' | 'production' | 'completed';
  fabricId?: string;
  fabricName?: string;
  fabricColor?: string;
  measurementId?: string;
  measurements?: BodyMeasurements;
  patternParams?: Partial<PatternParameters>;
  patternPieces?: PatternPiece2D[];
  unitMaterialCost?: number;
  unitLaborCost?: number;
  unitCost?: number;
  costCurrency?: AppCurrency | string;
  notes?: string;
  version: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SavedPattern {
  id: string;
  ownerId: string;
  name: string;
  garmentType: GarmentCategory;
  category?: string;
  baseSize: SizeCode;
  seamAllowanceCm: number;
  parameters?: Partial<PatternParameters>;
  measurements?: BodyMeasurements;
  patternPieces?: PatternPiece2D[];
  pieceCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderRecord {
  id: string;
  ownerId: string;
  orderNumber: string;
  customerId?: string;
  customerName: string;
  projectName: string;
  status: 'pending' | 'cutting' | 'sewing' | 'finishing' | 'delivered' | 'cancelled';
  quantity?: number;
  unitCost?: number;
  materialCost: number;
  laborCost: number;
  totalAmount: number;
  currency: string;
  dueDate?: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamMember {
  id: string;
  ownerId: string;
  name: string;
  role: string;
  specialty?: string;
  status: 'active' | 'on_leave';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkshopTask {
  id: string;
  ownerId: string;
  title: string;
  projectName?: string;
  assigneeName?: string;
  stage: string;
  status: 'todo' | 'in_progress' | 'done';
  dueDate?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkshopStage {
  id: string;
  ownerId: string;
  key: string;
  label: string;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SubscriptionPlan = 'trial' | 'free' | 'pro';
export type BillingCycle = 'monthly' | 'yearly';
export type SubscriptionStatus = 'trialing' | 'active' | 'expired' | 'pending';

export interface UserProfile {
  uid: string;
  email?: string;
  displayName: string;
  role: UserRole;
  workshopName?: string;
  language: AppLanguage;
  theme: ThemeMode;
  unitPreference: MeasurementUnit;
  currencyPreference?: AppCurrency;
  stagesInitialized?: boolean;
  plan?: SubscriptionPlan;
  billingCycle?: BillingCycle | null;
  trialStartDate?: unknown;
  trialEndDate?: unknown;
  aiCredits?: number;
  subscriptionStatus?: SubscriptionStatus;
  subscriptionEndDate?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRequestRecord {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  plan: 'pro';
  billingCycle: BillingCycle;
  amount: number;
  currency: 'ETB' | 'USD';
  paymentMethod: 'Telebirr' | 'CBE' | 'International';
  transactionId: string;
  receiptImage?: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BillingSettings {
  telebirrNumber: string;
  cbeAccountNumber: string;
  cbeAccountName: string;
  intlContactEmail: string;
  intlPaymentInstructions: string;
  proMonthlyUsd: number;
  proYearlyUsd: number;
  proMonthlyEtb: number;
  proYearlyEtb: number;
  updatedAt?: unknown;
}

export interface GarmentAnalysisResult {
  garmentType: GarmentCategory;
  silhouette: string;
  neckline: string;
  collar: string;
  sleeveType: string;
  waistline: string;
  hemline: string;
  darts: string;
  pleats: string;
  pockets: string;
  seams: string;
  panels: string;
  closures: string;
  fabricAppearance: string;
  fitStyle: string;
  detectedDetails: Array<{
    label: string;
    value: string;
    confidence: 'high' | 'medium' | 'low';
    source: 'detected' | 'estimated';
  }>;
  uncertainOrHiddenDetails: Array<{
    field: string;
    question: string;
    reason: string;
    options: string[];
    defaultOption: string;
  }>;
  recommendedEaseCm: {
    bustEase: number;
    waistEase: number;
    hipEase: number;
  };
  recommendedPatternParams: {
    garmentCategory: GarmentCategory;
    necklineStyle: PatternParameters['necklineStyle'];
    necklineDepthCm: number;
    sleeveType: PatternParameters['sleeveType'];
    sleeveLengthCm: number;
    hemLengthCm: number;
    skirtFlareCm: number;
    dartIntakeCm: number;
    waistSuppressionCm: number;
    pleatsCount: number;
    pocketStyle: PatternParameters['pocketStyle'];
    closureType: PatternParameters['closureType'];
    buttonCount: number;
  };
  accuracyDisclaimer: string;
}

export interface SewingGuideResult {
  patternPieceChecklist: string[];
  fabricPreparation: string[];
  cuttingInstructions: string[];
  sewingSequence: Array<{
    stepNumber: number;
    title: string;
    instruction: string;
    seamAllowanceCm: number;
    stitchType: string;
    tip: string;
  }>;
  finishingInstructions: string[];
  requiredTools: string[];
  estimatedTimeMinutes: number;
}
