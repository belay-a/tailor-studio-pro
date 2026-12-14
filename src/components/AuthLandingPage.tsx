import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Loader2,
  Moon,
  Sun,
} from 'lucide-react';
import { useTailor } from '../context/TailorContext';
import { APP_CURRENCIES, formatAuthErrorMessage } from '../engines/authOnboarding';
import { LANGUAGES, TRANSLATIONS } from '../lib/i18n';
import type { AppCurrency, AppLanguage, MeasurementUnit, UserRole } from '../types/tailor';

type AuthMode = 'signin' | 'signup';

const AUTH_COPY: Record<
  'en' | 'am',
  {
    navWorkflow: string;
    navFreeStudio: string;
    navProSuite: string;
    topCta: string;
    heroKicker: string;
    heroHeadline: string;
    heroSubtitle: string;
    heroFact1Label: string;
    heroFact1Value: string;
    heroFact2Label: string;
    heroFact2Value: string;
    heroFact3Label: string;
    heroFact3Value: string;
    tabSignIn: string;
    tabSignUp: string;
    signInTitle: string;
    signInSubtitle: string;
    signUpTitle: string;
    signUpSubtitle: string;
    studioNameLabel: string;
    studioNamePlaceholder: string;
    roleLabel: string;
    unitLabel: string;
    currencyLabel: string;
    currencyHint: string;
    signInBullet1Title: string;
    signInBullet1Desc: string;
    signInBullet2Title: string;
    signInBullet2Desc: string;
    signInBullet3Title: string;
    signInBullet3Desc: string;
    signInButton: string;
    signUpButton: string;
    connectingButton: string;
    trialFootnote: string;
    switchToSignUpPrompt: string;
    switchToSignUpLink: string;
    switchToSignInPrompt: string;
    switchToSignInLink: string;
    workflowHeading: string;
    workflowSubheading: string;
    plansHeading: string;
    plansSubheading: string;
  }
> = {
  en: {
    navWorkflow: 'Workflow',
    navFreeStudio: 'Free Studio',
    navProSuite: 'Pro AI Suite',
    topCta: 'Get Started',
    heroKicker: 'Precision Garment Engineering · Pattern to Production',
    heroHeadline: 'From Body Measurement to 3D Fit and Production.',
    heroSubtitle:
      'Draft accurate 2D CAD patterns, drape fabrics in real-time 3D, grade across full size runs, and keep every customer order synced to your private studio cloud.',
    heroFact1Label: '2D CAD & 3D Studio',
    heroFact1Value: '100% Free & Unlocked',
    heroFact2Label: '7-Day AI Trial',
    heroFact2Value: '10 Credits on Signup',
    heroFact3Label: 'Private Cloud Sync',
    heroFact3Value: 'Per-User Firestore Storage',
    tabSignIn: 'Sign In',
    tabSignUp: 'Create Account',
    signInTitle: 'Welcome back to your studio',
    signInSubtitle:
      'Sign in with Google to open your saved 2D/3D patterns, customer profiles, fabric inventory, and orders.',
    signUpTitle: 'Create your Tailor Studio Pro account',
    signUpSubtitle:
      'Configure your workspace profile and enter immediately with free 2D/3D CAD tools plus a 7-day AI trial.',
    studioNameLabel: 'Studio or Workshop Name (Optional)',
    studioNamePlaceholder: 'e.g. Addis Bespoke Atelier',
    roleLabel: 'Workspace Role',
    unitLabel: 'Default Measurement Unit',
    currencyLabel: 'Studio Currency',
    currencyHint: 'All garment costs, fabric prices, and invoices calculate in this currency.',
    signInBullet1Title: 'Saved Projects & 2D/3D Patterns',
    signInBullet1Desc: 'Restored directly from your private cloud workspace',
    signInBullet2Title: 'Customer Profiles & Measurements',
    signInBullet2Desc: 'Preserved safely across updates and devices',
    signInBullet3Title: 'Trial & Pro AI Subscription',
    signInBullet3Desc: 'AI Photo-to-Pattern and AI Design & Sewing Guide ready on entry',
    signInButton: 'Sign in with Google',
    signUpButton: 'Create Account with Google',
    connectingButton: 'Connecting to Google...',
    trialFootnote:
      'New accounts start with a 7-day free trial (10 AI credits) for AI Photo-to-Pattern and AI Design & Sewing Guide.',
    switchToSignUpPrompt: 'New to Tailor Studio Pro?',
    switchToSignUpLink: 'Create a free account',
    switchToSignInPrompt: 'Already have an account?',
    switchToSignInLink: 'Sign in here',
    workflowHeading: 'Four integrated stages from first measurement to finished garment',
    workflowSubheading:
      'Every measurement, ease value, pattern block, and workshop order connects cleanly in one place.',
    plansHeading: 'Transparent studio access',
    plansSubheading:
      'Core drafting, 3D fitting, grading, and workshop tools are always free. Upgrade only when you want unlimited AI generation.',
  },
  am: {
    navWorkflow: 'የስራ ሂደት',
    navFreeStudio: 'ነፃ ስቱዲዮ',
    navProSuite: 'Pro AI ጥቅል',
    topCta: 'ይጀምሩ',
    heroKicker: 'ዘመናዊ የልብስ ስፌትና ፓተርን ምህንድስና',
    heroHeadline: 'ከሰውነት መለኪያ እስከ 3D ልብስ ሙከራና ምርት።',
    heroSubtitle:
      'ትክክለኛ 2D ፓተርኖችን ይንደፉ፣ በ3D ይሞክሩ፣ የመጠን ደረጃዎችን ያውጡ፣ እንዲሁም የደንበኞችን መረጃ እና ትዕዛዞች በደህና በደመና ያስቀምጡ።',
    heroFact1Label: '2D ፓተርን እና 3D ስቱዲዮ',
    heroFact1Value: 'ሙሉ በሙሉ በነፃ',
    heroFact2Label: 'የ7 ቀን AI ሙከራ',
    heroFact2Value: '10 ነፃ የAI ክሬዲቶች',
    heroFact3Label: 'የግል ደመና ማስቀመጫ',
    heroFact3Value: 'በየተጠቃሚው የተጠበቀ',
    tabSignIn: 'ይግቡ (Sign In)',
    tabSignUp: 'አካውንት ይፍጠሩ (Sign Up)',
    signInTitle: 'ወደ ስቱዲዮዎ እንኳን በደህና መጡ',
    signInSubtitle:
      'የተቀመጡ ፓተርኖችን፣ የደንበኞች መለኪያዎችን እና የልብስ ትዕዛዞችን ለመክፈት በGoogle ይግቡ።',
    signUpTitle: 'አዲስ Tailor Studio Pro አካውንት ይፍጠሩ',
    signUpSubtitle:
      'የስራ ቦታዎን መረጃ መርጠው በነፃ የ2D/3D ስቱዲዮ እና በ7 ቀን የAI ሙከራ ወዲያውኑ ይጀምሩ።',
    studioNameLabel: 'የስቱዲዮ ወይም የሱቅ ስም (አማራጭ)',
    studioNamePlaceholder: 'ለምሳሌ፡ አዲስ ፋሽን አቴሊየር',
    roleLabel: 'የስራ ድርሻ',
    unitLabel: 'ዋና የመለኪያ አሃድ',
    currencyLabel: 'የገንዘብ አይነት (Currency)',
    currencyHint: 'ሁሉም የልብስ ወጪ ግምት፣ የጨርቅ ዋጋ እና ደረሰኝ በዚህ ገንዘብ ብቻ ይሰላል።',
    signInBullet1Title: 'የተቀመጡ ፕሮጀክቶች እና 2D/3D ፓተርኖች',
    signInBullet1Desc: 'ከግል የደመና መዝገብዎ በቀጥታ ይጫናሉ',
    signInBullet2Title: 'የደንበኞች ፕሮፋይል እና መለኪያዎች',
    signInBullet2Desc: 'መተግበሪያው ቢታደስም ወይም መሳሪያ ቢቀየር አይጠፉም',
    signInBullet3Title: 'የAI ሙከራ እና የPro ዕቅድ',
    signInBullet3Desc: 'ፎቶ ወደ ፓተርን (AI) እና AI ዲዛይን እና ስፌት መመሪያ',
    signInButton: 'በGoogle ይግቡ',
    signUpButton: 'በGoogle አካውንት ይፍጠሩ',
    connectingButton: 'ከGoogle ጋር በመገናኘት ላይ...',
    trialFootnote:
      'አዲስ ተጠቃሚዎች ለፎቶ ወደ ፓተርን እና ለAI ዲዛይን እና ስፌት መመሪያ 10 ነፃ የ7 ቀን AI ክሬዲቶች ያገኛሉ።',
    switchToSignUpPrompt: 'አዲስ ተጠቃሚ ነዎት?',
    switchToSignUpLink: 'አዲስ አካውንት ይፍጠሩ',
    switchToSignInPrompt: 'ቀድሞውኑ አካውንት አለዎት?',
    switchToSignInLink: 'ይግቡ (Sign In)',
    workflowHeading: 'ከመለኪያ እስከ ተጠናቀቀ ልብስ የተቀናጀ የ4 ደረጃ የስራ ሂደት',
    workflowSubheading: 'ሁሉም መለኪያዎች፣ ፓተርኖች እና የወርክሾፕ ትዕዛዞች በአንድ ቦታ ይገናኛሉ።',
    plansHeading: 'ግልጽ የአገልግሎት ዕቅዶች',
    plansSubheading: 'ዋናዎቹ የስቱዲዮ መሳሪያዎች ሁልጊዜ ነፃ ናቸው፤ ያልተገደበ የAI አገልግሎት ሲፈልጉ ብቻ Pro ይምረጡ።',
  },
};

const ROLE_OPTIONS: Array<{ id: UserRole; label: string; amLabel: string }> = [
  { id: 'tailor', label: 'Individual Tailor', amLabel: 'የግል ልብስ ሰፊ' },
  { id: 'designer', label: 'Fashion Designer', amLabel: 'ፋሽን ዲዛይነር' },
  { id: 'workshop_owner', label: 'Workshop Owner', amLabel: 'የወርክሾፕ ባለቤት' },
  { id: 'factory', label: 'Clothing Factory', amLabel: 'የልብስ ፋብሪካ' },
];

const WORKFLOW_STAGES: Record<'en' | 'am', Array<{ num: string; title: string; description: string }>> = {
  en: [
    {
      num: '01',
      title: 'Body Measurements & Wearing Ease',
      description:
        'Record anatomical measurements separately from ease allowances and seam margins so every garment fits predictably.',
    },
    {
      num: '02',
      title: '2D CAD & AI Photo-to-Pattern',
      description:
        'Draft parametric sewing blocks manually or analyze reference garment photos with Gemini AI before exporting SVG or DXF.',
    },
    {
      num: '03',
      title: '3D Draping & Full Size Grading',
      description:
        'Inspect garment silhouette and fabric behavior in 3D, grade across standard sizes, and export production tech packs.',
    },
    {
      num: '04',
      title: 'Production, Customers & Orders',
      description:
        'Track fabric consumption, workshop stages, client invoices, and export full JSON studio backups anytime.',
    },
  ],
  am: [
    {
      num: '01',
      title: 'የሰውነት መለኪያ እና የምቾት ክፍተት',
      description:
        'የሰውነት መለኪያዎችን ከምቾት ክፍተት (Ease) እና ከስፌት ህዳግ ለይተው በመመዝገብ ትክክለኛ ልኬት ያግኙ።',
    },
    {
      num: '02',
      title: '2D ፓተርን እና ፎቶ ወደ ፓተርን (AI)',
      description:
        '2D ፓተርኖችን በእጅ ይንደፉ ወይም የልብስ ፎቶዎችን በAI ተንትነው ወደ SVG እና DXF ያውርዱ።',
    },
    {
      num: '03',
      title: '3D የልብስ ሙከራ እና የመጠን ደረጃ',
      description:
        'የልብሱን ቅርጽ እና የጨርቅ ውበት በ3D ይመልከቱ፣ መጠኖችን ያስፋፉ እና የምርት ሰነድ ያዘጋጁ።',
    },
    {
      num: '04',
      title: 'ምርት፣ ደንበኞች እና ትዕዛዞች',
      description:
        'የጨርቅ ፍጆታን፣ የወርክሾፕ ሂደቶችን እና ደረሰኞችን ይከታተሉ፤ ሙሉ መረጃዎንም በJSON ያስቀምጡ።',
    },
  ],
};

const PLAN_SUMMARY_COPY: Record<
  'en' | 'am',
  {
    freeTitle: string;
    freeSub: string;
    freeItems: string[];
    proTitle: string;
    proSub: string;
    proPriceNote: string;
    proItems: string[];
    footerSub: string;
  }
> = {
  en: {
    freeTitle: 'Standard Studio',
    freeSub: 'For tailors, patternmakers & bespoke workshops',
    freeItems: [
      'Unlimited 2D CAD Pattern Drafting & SVG/DXF Export',
      '3D Garment Simulation, OBJ/GLB Export & Size Grading',
      'Customer Profiles, Fabric Calculator, Orders & JSON Backup',
      '7-Day Trial with 10 AI Credits included on signup',
    ],
    proTitle: 'Pro AI Suite',
    proSub: 'Unlimited AI Photo-to-Pattern & AI Design & Sewing Guide',
    proPriceNote: 'or 14,400 ETB/year',
    proItems: [
      'Unlimited AI Photo-to-Pattern garment extraction',
      'Unlimited AI Design Assistant & Sewing Construction Guide',
      'Flexible monthly or yearly billing via Telebirr, CBE, or USD',
      'Includes everything in Standard Studio',
    ],
    footerSub: 'Pattern Engineering, 3D Draping & Workshop Operations',
  },
  am: {
    freeTitle: 'መደበኛ ስቱዲዮ (ነፃ)',
    freeSub: 'ለልብስ ሰፊዎች፣ ለፓተርን አውጪዎች እና ለአቴሊየሮች',
    freeItems: [
      'ያልተገደበ 2D ፓተርን ንድፍ እና SVG/DXF ማውረድ',
      '3D የልብስ ሙከራ፣ OBJ/GLB መላክ እና የመጠን ደረጃ',
      'የደንበኞች መዝገብ፣ የጨርቅ ስሌት፣ ትዕዛዞች እና JSON ምትኬ',
      'ሲመዘገቡ 10 ነፃ የAI ክሬዲቶች ያለው የ7 ቀን ሙከራ',
    ],
    proTitle: 'Pro AI ጥቅል',
    proSub: 'ያልተገደበ ፎቶ ወደ ፓተርን (AI) እና AI ዲዛይን እና ስፌት መመሪያ',
    proPriceNote: 'ወይም በዓመት 14,400 ብር',
    proItems: [
      'ያልተገደበ ፎቶ ወደ ፓተርን (AI) የልብስ ትንተና',
      'ያልተገደበ AI ዲዛይን እና ስፌት መመሪያ',
      'በቴሌብር፣ በCBE ወይም በUSD በወር ወይም በዓመት ክፍያ',
      'በመደበኛው ስቱዲዮ ውስጥ ያሉትን ሁሉንም መሳሪያዎች ያካትታል',
    ],
    footerSub: 'የፓተርን ምህንድስና፣ 3D ሙከራ እና የወርክሾፕ አስተዳደር',
  },
};

function GoogleMarkIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 5.04c1.94 0 3.51.68 4.6 1.72l3.45-3.45C17.95 1.36 15.23 0 12 0 7.31 0 3.26 2.69 1.29 6.61l4.01 3.12C6.24 6.89 8.88 5.04 12 5.04z"
      />
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.87 3.01c2.26-2.09 3.55-5.17 3.55-8.83z"
      />
      <path
        fill="#FBBC05"
        d="M5.3 14.27c-.24-.72-.38-1.49-.38-2.27s.14-1.55.38-2.27L1.29 6.61C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.39l4.01-3.12z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.94-2.91l-3.87-3.01c-1.08.72-2.45 1.16-4.07 1.16-3.12 0-5.76-1.85-6.7-4.57l-4.01 3.12C3.26 21.31 7.31 24 12 24z"
      />
    </svg>
  );
}

export function AuthLandingPage() {
  const {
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
  } = useTailor();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [studioName, setStudioName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const authCardRef = useRef<HTMLDivElement>(null);

  const t = TRANSLATIONS[language];
  const copy = language === 'am' ? AUTH_COPY.am : AUTH_COPY.en;
  const workflowStages = language === 'am' ? WORKFLOW_STAGES.am : WORKFLOW_STAGES.en;
  const planCopy = language === 'am' ? PLAN_SUMMARY_COPY.am : PLAN_SUMMARY_COPY.en;

  const focusAuthMode = (targetMode: AuthMode) => {
    setMode(targetMode);
    setErrorMsg(null);
    authCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleGoogleContinue = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await signInGoogle(
        mode === 'signup'
          ? {
              workshopName: studioName,
              role,
              language,
              theme,
              unitPreference: unit,
              currencyPreference: currency,
            }
          : {
              language,
              theme,
              unitPreference: unit,
              currencyPreference: currency,
              role,
            }
      );
    } catch (err) {
      setErrorMsg(formatAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 text-zinc-900 dark:bg-[#0B0D0F] dark:text-zinc-100">
      {/* Strict 3-Zone Top Bar */}
      <header className="border-b border-zinc-200 dark:border-zinc-800/80 bg-white/95 dark:bg-[#0E1115]/95">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-100 whitespace-nowrap shrink-0"
          >
            {t.brandName}
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600 dark:text-zinc-300">
            <a
              href="#workflow"
              className="hover:text-zinc-950 dark:hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              {copy.navWorkflow}
            </a>
            <a
              href="#plans"
              className="hover:text-zinc-950 dark:hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              {copy.navFreeStudio}
            </a>
            <a
              href="#plans"
              className="hover:text-zinc-950 dark:hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              {copy.navProSuite}
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => focusAuthMode('signup')}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 text-white hover:bg-teal-500 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {copy.topCta}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero & Interactive Sign In / Sign Up Split Gateway */}
        <section className="max-w-[1360px] mx-auto px-4 sm:px-8 py-8 lg:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left Editorial Atelier Visual */}
            <div className="order-2 lg:order-1 lg:col-span-7 relative rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-[#101419] min-h-[320px] lg:min-h-[600px] flex flex-col justify-end">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/atelier_studio_banner_1796610152015.jpg"
                  alt="Tailor Studio Pro Atelier Workbench"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-br from-[#0F2728] via-[#101820] to-[#0B0D0F]"
                />
              )}

              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#090B0E]/95 via-[#090B0E]/82 to-[#090B0E]/55"
              />

              <div className="relative z-10 p-6 sm:p-10 space-y-6">
                <div className="space-y-3">
                  <p className="text-xs font-medium text-teal-300 tracking-wide">
                    {copy.heroKicker}
                  </p>
                  <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-white leading-[1.12] text-balance max-w-2xl">
                    {copy.heroHeadline}
                  </h1>
                  <p className="text-sm sm:text-[15px] text-zinc-200 max-w-xl leading-relaxed">
                    {copy.heroSubtitle}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-white/15 pt-5">
                  <div>
                    <div className="text-xs text-zinc-400">{copy.heroFact1Label}</div>
                    <div className="text-sm font-semibold text-white mt-0.5">
                      {copy.heroFact1Value}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-zinc-400">{copy.heroFact2Label}</div>
                    <div className="text-sm font-semibold text-white mt-0.5 tabular-nums">
                      {copy.heroFact2Value}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-zinc-400">{copy.heroFact3Label}</div>
                    <div className="text-sm font-semibold text-white mt-0.5">
                      {copy.heroFact3Value}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Sign In & Sign Up Portal */}
            <div
              ref={authCardRef}
              className="order-1 lg:order-2 lg:col-span-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#11151A] p-6 sm:p-8 flex flex-col justify-between gap-6"
            >
              <div className="space-y-5">
                {/* Compact Language & Theme Utility Row */}
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
                  <div className="flex items-center gap-2 min-w-0">
                    <label htmlFor="auth-language-select" className="sr-only">
                      Language
                    </label>
                    <select
                      id="auth-language-select"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as AppLanguage)}
                      className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0B0D0F] text-zinc-800 dark:text-zinc-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-500"
                    >
                      {LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {t.languages[lang.code] === lang.native
                            ? lang.native
                            : `${t.languages[lang.code]} (${lang.native})`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                    aria-label="Toggle color theme"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-teal-500 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {theme === 'dark' ? (
                      <>
                        <Sun className="h-3.5 w-3.5" />
                        <span>{t.lightTheme}</span>
                      </>
                    ) : (
                      <>
                        <Moon className="h-3.5 w-3.5" />
                        <span>{t.darkTheme}</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Interactive Segmented Mode Switcher (Sign In | Create Account) */}
                <div
                  role="tablist"
                  aria-label="Authentication mode"
                  className="grid grid-cols-2 gap-1 p-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-[#0B0D0F]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'signin'}
                    onClick={() => {
                      setMode('signin');
                      setErrorMsg(null);
                    }}
                    className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      mode === 'signin'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    {copy.tabSignIn}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'signup'}
                    onClick={() => {
                      setMode('signup');
                      setErrorMsg(null);
                    }}
                    className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      mode === 'signup'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    {copy.tabSignUp}
                  </button>
                </div>

                {/* Mode Header */}
                <div className="space-y-1.5">
                  <h2 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                    {mode === 'signin' ? copy.signInTitle : copy.signUpTitle}
                  </h2>
                  <p className="text-xs sm:text-[13px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {mode === 'signin' ? copy.signInSubtitle : copy.signUpSubtitle}
                  </p>
                </div>

                {/* Mode Content */}
                {mode === 'signin' ? (
                  <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border-y border-zinc-200 dark:border-zinc-800">
                    <div className="py-3">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {copy.signInBullet1Title}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {copy.signInBullet1Desc}
                      </div>
                    </div>
                    <div className="py-3">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {copy.signInBullet2Title}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {copy.signInBullet2Desc}
                      </div>
                    </div>
                    <div className="py-3">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {copy.signInBullet3Title}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {copy.signInBullet3Desc}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <label
                        htmlFor="signup-studio-name"
                        className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                      >
                        {copy.studioNameLabel}
                      </label>
                      <input
                        id="signup-studio-name"
                        type="text"
                        maxLength={120}
                        value={studioName}
                        onChange={(e) => setStudioName(e.target.value)}
                        placeholder={copy.studioNamePlaceholder}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0B0D0F] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                      />
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                        {copy.roleLabel}
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {ROLE_OPTIONS.map((item) => {
                          const selected = role === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setRole(item.id)}
                              className={`px-3 py-2 text-left text-xs font-medium rounded-lg border transition-colors cursor-pointer truncate ${
                                selected
                                  ? 'border-teal-500 bg-teal-500/10 text-teal-700 dark:text-teal-300'
                                  : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D0F] text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600'
                              }`}
                            >
                              {language === 'am' ? item.amLabel : item.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        {copy.unitLabel}
                      </span>
                      <div className="inline-flex p-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-[#0B0D0F]">
                        {(['cm', 'mm', 'in'] as MeasurementUnit[]).map((u) => (
                          <button
                            key={u}
                            type="button"
                            onClick={() => setUnit(u)}
                            className={`px-3 py-1 text-xs font-mono font-medium rounded-md transition-colors cursor-pointer ${
                              unit === u
                                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                                : 'text-zinc-600 dark:text-zinc-400'
                            }`}
                          >
                            {u}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          {copy.currencyLabel}
                        </span>
                        <div
                          role="group"
                          aria-label={copy.currencyLabel}
                          className="inline-flex p-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-[#0B0D0F]"
                        >
                          {APP_CURRENCIES.map((c) => (
                            <button
                              key={c.code}
                              type="button"
                              aria-pressed={currency === c.code}
                              onClick={() => setCurrency(c.code as AppCurrency)}
                              className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors cursor-pointer ${
                                currency === c.code
                                  ? 'bg-white dark:bg-zinc-800 text-teal-600 dark:text-teal-300 shadow-sm'
                                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                              }`}
                            >
                              {c.code}
                            </button>
                          ))}
                        </div>
                      </div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {copy.currencyHint}
                      </p>
                    </div>
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-200"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-500 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}
              </div>

              {/* Primary CTA & Footer Mode Toggle */}
              <div className="space-y-4 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleGoogleContinue()}
                  className="w-full min-h-[44px] px-4 py-3 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-white">
                      <GoogleMarkIcon />
                    </span>
                  )}
                  <span>
                    {submitting
                      ? copy.connectingButton
                      : mode === 'signin'
                      ? copy.signInButton
                      : copy.signUpButton}
                  </span>
                  {!submitting && <ArrowRight className="h-4 w-4" />}
                </button>

                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed text-center">
                  {copy.trialFootnote}
                </p>

                <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 text-center text-xs text-zinc-600 dark:text-zinc-400">
                  {mode === 'signin' ? (
                    <>
                      <span>{copy.switchToSignUpPrompt} </span>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('signup');
                          setErrorMsg(null);
                        }}
                        className="font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                      >
                        {copy.switchToSignUpLink}
                      </button>
                    </>
                  ) : (
                    <>
                      <span>{copy.switchToSignInPrompt} </span>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('signin');
                          setErrorMsg(null);
                        }}
                        className="font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                      >
                        {copy.switchToSignInLink}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Engineering Workflow Section */}
        <section
          id="workflow"
          className="border-t border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#0E1115]"
        >
          <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-12 space-y-8">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 text-balance">
                {copy.workflowHeading}
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {copy.workflowSubheading}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {workflowStages.map((stage) => (
                <div
                  key={stage.num}
                  className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#11151A] p-5 space-y-2.5"
                >
                  <div className="text-xs font-mono font-semibold text-teal-600 dark:text-teal-400 tabular-nums">
                    {stage.num}
                  </div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {stage.title}
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {stage.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Transparent Plan Summary Section */}
        <section
          id="plans"
          className="border-t border-zinc-200 dark:border-zinc-800/80"
        >
          <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-12 space-y-8">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 text-balance">
                {copy.plansHeading}
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {copy.plansSubheading}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#11151A] p-6 space-y-4">
                <div className="flex items-baseline justify-between gap-4">
                  <div>
                    <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                      {planCopy.freeTitle}
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {planCopy.freeSub}
                    </p>
                  </div>
                  <div className="text-xl font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                    $0
                  </div>
                </div>
                <ul className="space-y-2 text-xs text-zinc-700 dark:text-zinc-300 border-t border-zinc-200 dark:border-zinc-800 pt-4">
                  {planCopy.freeItems.map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-teal-500/40 bg-white dark:bg-[#11151A] p-6 space-y-4">
                <div className="flex items-baseline justify-between gap-4">
                  <div>
                    <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                      {planCopy.proTitle}
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {planCopy.proSub}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-bold font-mono tabular-nums text-teal-600 dark:text-teal-400">
                      $12/mo
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {planCopy.proPriceNote}
                    </div>
                  </div>
                </div>
                <ul className="space-y-2 text-xs text-zinc-700 dark:text-zinc-300 border-t border-zinc-200 dark:border-zinc-800 pt-4">
                  {planCopy.proItems.map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-teal-500 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#0E1115]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">{t.brandName}</span>
            <span aria-hidden="true">·</span>
            <span>{planCopy.footerSub}</span>
          </div>
          <button
            type="button"
            onClick={() => focusAuthMode('signin')}
            className="font-medium text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
          >
            {copy.tabSignIn} / {copy.tabSignUp}
          </button>
        </div>
      </footer>
    </div>
  );
}
