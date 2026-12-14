import type { AppLanguage, ModuleId } from '../types/tailor';

export const LANGUAGES: Array<{ code: AppLanguage; label: string; native: string; rtl?: boolean }> = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'am', label: 'Amharic', native: 'አማርኛ' },
  { code: 'om', label: 'Afaan Oromo', native: 'Afaan Oromo' },
  { code: 'ar', label: 'Arabic', native: 'العربية', rtl: true },
  { code: 'fr', label: 'French', native: 'Français' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'zh', label: 'Chinese', native: '中文' },
];

type TranslationKeys = {
  brandName: string;
  signInGoogle: string;
  signOut: string;
  save: string;
  cancel: string;
  delete: string;
  exportLabel: string;
  generatePattern: string;
  sendTo3D: string;
  darkTheme: string;
  lightTheme: string;
  bodyVsFinishedNotice: string;
  aiEstimateWarning: string;
  modules: Record<ModuleId, string>;
  languages: Record<AppLanguage, string>;
  dashboard: {
    customers: string;
    activeProjects: string;
    savedPatterns: string;
    pendingOrders: string;
    fabricStock: string;
    workshopTasks: string;
    quickActions: string;
    recentProjects: string;
    productionProgress: string;
    heroEyebrow: string;
    heroTitle: string;
    loadStarterData: string;
    pipelineEyebrow: string;
    pipelineSteps: string;
    viewAll: string;
    noCloudProjects: string;
    signInToSync: string;
    createFirstProject: string;
    tableProject: string;
    tableCustomer: string;
    tableGarment: string;
    tableStatus: string;
    tableAction: string;
    standardBlock: string;
    open2dCad: string;
    open3dStudio: string;
    upgradeCta: string;
    savedToCloud: string;
    mobileHome: string;
    mobileMeasure: string;
    mobilePhotoAi: string;
    mobile2dCad: string;
    mobile3dFit: string;
  };
  support: {
    buttonLabel: string;
    languageLabel: string;
    modalTitle: string;
    modalSubtitle: string;
    directChannelsTitle: string;
    telegramLabel: string;
    whatsappLabel: string;
    callLabel: string;
    emailLabel: string;
    quickFormTitle: string;
    nameLabel: string;
    namePlaceholder: string;
    contactLabel: string;
    contactPlaceholder: string;
    messageLabel: string;
    messagePlaceholder: string;
    sendTelegram: string;
    sendWhatsApp: string;
    errorMissingName: string;
    errorMissingContact: string;
    errorMissingMessage: string;
    readyHint: string;
    closeLabel: string;
  };
};

const EN_DASHBOARD_EXTRA = {
  heroEyebrow: 'Unified Pattern, 3D Draping & Production Ecosystem',
  heroTitle: 'Precision Garment Engineering from Measurement to Manufacturing',
  loadStarterData: 'Load Starter Atelier Data',
  pipelineEyebrow: 'Connected Pipeline',
  pipelineSteps: 'Measurements → 2D CAD → 3D Fit → Grading → Marker Plan',
  viewAll: 'View all',
  noCloudProjects: 'No saved cloud projects yet. Start a design or load the starter workspace.',
  signInToSync: 'Sign in with Google to synchronize projects, customer measurements, and orders across devices.',
  createFirstProject: 'Create First Garment Project',
  tableProject: 'Project',
  tableCustomer: 'Customer',
  tableGarment: 'Garment',
  tableStatus: 'Status',
  tableAction: 'Action',
  standardBlock: 'Standard Block',
  open2dCad: '2D CAD',
  open3dStudio: '3D Studio',
  upgradeCta: 'Upgrade',
  savedToCloud: 'Saved to cloud',
  mobileHome: 'Home',
  mobileMeasure: 'Measure',
  mobilePhotoAi: 'Photo AI',
  mobile2dCad: '2D CAD',
  mobile3dFit: '3D Fit',
};

const EN_SUPPORT: TranslationKeys['support'] = {
  buttonLabel: 'Contact Support',
  languageLabel: 'Language',
  modalTitle: 'Contact Support',
  modalSubtitle: 'Need help with patterns, measurements, or billing? Connect with Tailor Studio Pro support directly or send a quick message.',
  directChannelsTitle: 'Direct Contact Channels',
  telegramLabel: 'Chat on Telegram',
  whatsappLabel: 'Message on WhatsApp',
  callLabel: 'Call: +251 989272770',
  emailLabel: 'Email Support',
  quickFormTitle: 'Quick Message Form',
  nameLabel: 'Name',
  namePlaceholder: 'Your full name',
  contactLabel: 'Phone / Email',
  contactPlaceholder: '+251 9... or email@example.com',
  messageLabel: 'Message',
  messagePlaceholder: 'How can we help you today?',
  sendTelegram: 'Send via Telegram',
  sendWhatsApp: 'Send via WhatsApp',
  errorMissingName: 'Please enter your name.',
  errorMissingContact: 'Please enter your phone number or email.',
  errorMissingMessage: 'Please enter your message.',
  readyHint: 'Your pre-filled message is ready to send.',
  closeLabel: 'Close support modal',
};

const EN: TranslationKeys = {
  brandName: 'Tailor Studio Pro',
  signInGoogle: 'Sign in with Google',
  signOut: 'Sign out',
  save: 'Save',
  cancel: 'Cancel',
  delete: 'Delete',
  exportLabel: 'Export',
  generatePattern: 'Generate 2D Pattern',
  sendTo3D: 'Open in 3D Studio',
  darkTheme: 'Dark Mode',
  lightTheme: 'Light Mode',
  bodyVsFinishedNotice: 'Body measurements, wearing ease, finished garment specs, and seam allowances are tracked independently.',
  aiEstimateWarning: 'AI photo estimates are approximations only and must be manually confirmed before cutting.',
  modules: {
    dashboard: 'Dashboard',
    'new-design': 'New Design',
    measurements: 'Measurement Studio',
    'photo-to-pattern': 'AI Photo-to-Pattern',
    'pattern-2d': '2D Pattern Studio',
    'studio-3d': '3D Garment Studio',
    'fabric-library': 'Fabric Library',
    customers: 'Customer Profiles',
    'size-grading': 'Size Grading',
    'pattern-collection': 'Pattern Collection',
    projects: 'Projects',
    'fabric-calculator': 'Fabric Calculator',
    'ai-guide': 'AI Design & Sewing Guide',
    production: 'Garment Production Studio',
    'cost-estimator': 'Cost Estimator',
    orders: 'Orders & Invoices',
    team: 'Team & Workshop',
    settings: 'Settings & Language',
    admin: 'Admin Panel',
  },
  dashboard: {
    customers: 'Total Customers',
    activeProjects: 'Active Projects',
    savedPatterns: 'Saved Patterns',
    pendingOrders: 'Pending Orders',
    fabricStock: 'Fabric Inventory',
    workshopTasks: 'Production Tasks',
    quickActions: 'Quick Actions',
    recentProjects: 'Recent Projects',
    productionProgress: 'Production Progress',
    ...EN_DASHBOARD_EXTRA,
  },
  languages: {
    en: 'English',
    am: 'Amharic',
    om: 'Afaan Oromo',
    ar: 'Arabic',
    fr: 'French',
    es: 'Spanish',
    zh: 'Chinese',
  },
  support: EN_SUPPORT,
};

const AM: TranslationKeys = {
  brandName: 'Tailor Studio Pro',
  signInGoogle: 'በGoogle ይግቡ',
  signOut: 'ውጣ',
  save: 'አስቀምጥ',
  cancel: 'ሰርዝ',
  delete: 'አጥፋ',
  exportLabel: 'ላክ / አውርድ',
  generatePattern: '2D ፓተርን ፍጠር',
  sendTo3D: 'በ3D ስቱዲዮ እይ',
  darkTheme: 'ጨለማ ገጽታ',
  lightTheme: 'ብሩህ ገጽታ',
  bodyVsFinishedNotice: 'የሰውነት መለኪያ፣ የምቾት ክፍተት (Ease)፣ የልብስ መጠን እና የስፌት ህዳግ በተናጠል ይሰላሉ።',
  aiEstimateWarning: 'በፎቶ የሚገመት የAI መለኪያ ትክክለኛ ስላልሆነ ጨርቅ ከመቁረጥዎ በፊት በእጅ ማረጋገጥ አለብዎት።',
  modules: {
    dashboard: 'ዳሽቦርድ',
    'new-design': 'አዲስ ዲዛይን',
    measurements: 'የመለኪያ ስቱዲዮ',
    'photo-to-pattern': 'ፎቶ ወደ ፓተርን (AI)',
    'pattern-2d': '2D ፓተርን ስቱዲዮ',
    'studio-3d': '3D የልብስ ስቱዲዮ',
    'fabric-library': 'የጨርቅ ቤተ-መጻሕፍት',
    customers: 'የደንበኞች መዝገብ',
    'size-grading': 'የመጠን ደረጃ (Grading)',
    'pattern-collection': 'የፓተርን ስብስብ',
    projects: 'ፕሮጀክቶች',
    'fabric-calculator': 'የጨርቅ ስሌት',
    'ai-guide': 'AI ዲዛይን እና ስፌት መመሪያ',
    production: 'የምርት ስቱዲዮ',
    'cost-estimator': 'የወጪ ግምት',
    orders: 'ትዕዛዞች እና ደረሰኞች',
    team: 'ቡድን እና ወርክሾፕ',
    settings: 'ቅንብሮች እና ቋንቋ',
    admin: 'Admin Panel',
  },
  dashboard: {
    customers: 'ጠቅላላ ደንበኞች',
    activeProjects: 'ንቁ ፕሮጀክቶች',
    savedPatterns: 'የተቀመጡ ፓተርኖች',
    pendingOrders: 'በመጠባበቅ ላይ ያሉ ትዕዛዞች',
    fabricStock: 'የጨርቅ ክምችት',
    workshopTasks: 'የምርት ስራዎች',
    quickActions: 'ፈጣን እርምጃዎች',
    recentProjects: 'የቅርብ ጊዜ ፕሮጀክቶች',
    productionProgress: 'የምርት ሂደት',
    heroEyebrow: 'የተቀናጀ ፓተርን፣ 3D ልብስ ሙከራ እና የምርት ስርዓት',
    heroTitle: 'ከመለኪያ እስከ ምርት ድረስ ትክክለኛ የልብስ ዲዛይን እና ፓተርን ምህንድስና',
    loadStarterData: 'መነሻ መረጃ አስገባ',
    pipelineEyebrow: 'የተያያዘ የስራ ሂደት',
    pipelineSteps: 'መለኪያ → 2D ፓተርን → 3D ሙከራ → የመጠን ደረጃ → የጨርቅ ስሌት',
    viewAll: 'ሁሉንም እይ',
    noCloudProjects: 'እስካሁን የተቀመጠ ፕሮጀክት የለም። አዲስ ዲዛይን ይጀምሩ ወይም መነሻ መረጃ ያስገቡ።',
    signInToSync: 'ፕሮጀክቶችዎን፣ የደንበኞች መለኪያን እና ትዕዛዞችን በደመና ለማስቀመጥ በGoogle ይግቡ።',
    createFirstProject: 'የመጀመሪያውን የልብስ ፕሮጀክት ፍጠር',
    tableProject: 'ፕሮጀክት',
    tableCustomer: 'ደንበኛ',
    tableGarment: 'የልብስ አይነት',
    tableStatus: 'ሁኔታ',
    tableAction: 'እርምጃ',
    standardBlock: 'መደበኛ ፓተርን',
    open2dCad: '2D ፓተርን',
    open3dStudio: '3D ስቱዲዮ',
    upgradeCta: 'አሻሽል',
    savedToCloud: 'በደመና ተቀምጧል',
    mobileHome: 'መነሻ',
    mobileMeasure: 'መለኪያ',
    mobilePhotoAi: 'ፎቶ AI',
    mobile2dCad: '2D CAD',
    mobile3dFit: '3D ሙከራ',
  },
  languages: {
    en: 'እንግሊዝኛ',
    am: 'አማርኛ',
    om: 'ኦሮምኛ',
    ar: 'ዓረብኛ',
    fr: 'ፈረንሳይኛ',
    es: 'ስፓንኛ',
    zh: 'ቻይንኛ',
  },
  support: {
    buttonLabel: 'ድጋፍ ያግኙ',
    languageLabel: 'ቋንቋ',
    modalTitle: 'ድጋፍ እና እርዳታ ያግኙ',
    modalSubtitle: 'ስለ ፓተርን፣ መለኪያ ወይም ክፍያ እርዳታ ይፈልጋሉ? የTailor Studio Pro ድጋፍ ቡድንን በቀጥታ ያግኙ ወይም አጭር መልዕክት ይላኩ።',
    directChannelsTitle: 'ቀጥታ የመገናኛ አማራጮች',
    telegramLabel: 'በቴሌግራም ያናግሩን',
    whatsappLabel: 'በዋትስአፕ ይጻፉልን',
    callLabel: 'በቀጥታ ይደውሉ: +251 989272770',
    emailLabel: 'በኢሜይል ይጻፉ',
    quickFormTitle: 'ፈጣን መልዕክት ይላኩ',
    nameLabel: 'ስም',
    namePlaceholder: 'ሙሉ ስምዎን ያስገቡ',
    contactLabel: 'ስልክ ቁጥር / ኢሜይል',
    contactPlaceholder: '+251 9... ወይም email@example.com',
    messageLabel: 'መልዕክት',
    messagePlaceholder: 'ጥያቄዎን ወይም ያጋጠመዎትን ጉዳይ እዚህ ይጻፉ...',
    sendTelegram: 'በቴሌግራም ላክ',
    sendWhatsApp: 'በዋትስአፕ ላክ',
    errorMissingName: 'እባክዎ ስምዎን ያስገቡ።',
    errorMissingContact: 'እባክዎ ስልክ ቁጥርዎን ወይም ኢሜይልዎን ያስገቡ።',
    errorMissingMessage: 'እባክዎ መልዕክትዎን ይጻፉ።',
    readyHint: 'መልዕክትዎ በቀጥታ ለመላክ ዝግጁ ነው።',
    closeLabel: 'የድጋፍ መስኮቱን ዝጋ',
  },
};

const OM: TranslationKeys = {
  brandName: 'Tailor Studio Pro',
  signInGoogle: 'Google tiin seeni',
  signOut: 'Ba’i',
  save: 'Olkaa’i',
  cancel: 'Haqi',
  delete: 'Balleessi',
  exportLabel: 'Baasi',
  generatePattern: 'Pilaanii 2D Uumi',
  sendTo3D: 'Istuudiyoo 3D keessatti ilaali',
  darkTheme: 'Bifa Dukkanaa',
  lightTheme: 'Bifa Ifaa',
  bodyVsFinishedNotice: 'Safarri qaamaa, bal’inni mijaa’inaa, safarri uffataa fi daangaan hodhaa adda addatti shallagamu.',
  aiEstimateWarning: 'Tilmaamni safara suuraa AI tilmaama qofa waan ta’eef osoo hin murin harkaan mirkaneessi.',
  modules: {
    dashboard: 'Daashboordii',
    'new-design': 'Dizaayinii Haaraa',
    measurements: 'Istuudiyoo Safaraa',
    'photo-to-pattern': 'Suuraa gara Pilaanii (AI)',
    'pattern-2d': 'Istuudiyoo Pilaanii 2D',
    'studio-3d': 'Istuudiyoo Uffataa 3D',
    'fabric-library': 'Kuusaa Huccuu',
    customers: 'Piroofaayilii Maamiltootaa',
    'size-grading': 'Sadarkaa Hammaa',
    'pattern-collection': 'Kuusaa Pilaanii',
    projects: 'Pirojektoota',
    'fabric-calculator': 'Herrega Huccuu',
    'ai-guide': 'Qajeelfama Dizaayinii fi Hodhaa AI',
    production: 'Istuudiyoo Oomishaa',
    'cost-estimator': 'Tilmaama Baasii',
    orders: 'Ajaja fi Nagahee',
    team: 'Garee fi Warkishooppii',
    settings: 'Qindaa’ina fi Afaan',
    admin: 'Admin Panel',
  },
  dashboard: {
    customers: 'Maamiltoota Waliigalaa',
    activeProjects: 'Pirojektoota Hojii Irra Jiran',
    savedPatterns: 'Pilaanota Olkaa’aman',
    pendingOrders: 'Ajaja Eeggataa Jiran',
    fabricStock: 'Kuusaa Huccuu',
    workshopTasks: 'Hojiiwwan Oomishaa',
    quickActions: 'Tarkaanfii Ariifataa',
    recentProjects: 'Pirojektoota Dhihoo',
    productionProgress: 'Adeemsa Oomishaa',
    ...EN_DASHBOARD_EXTRA,
  },
  languages: {
    en: 'Ingiliffaa',
    am: 'Amaariffaa',
    om: 'Afaan Oromoo',
    ar: 'Araabiffaa',
    fr: 'Afaan Faransaayii',
    es: 'Afaan Ispeen',
    zh: 'Chaayinaaffaa',
  },
  support: EN_SUPPORT,
};

const AR: TranslationKeys = {
  brandName: 'Tailor Studio Pro',
  signInGoogle: 'تسجيل الدخول عبر Google',
  signOut: 'تسجيل الخروج',
  save: 'حفظ',
  cancel: 'إلغاء',
  delete: 'حذف',
  exportLabel: 'تصدير',
  generatePattern: 'توليد الباترون ثنائي الأبعاد',
  sendTo3D: 'فتح في استوديو ثلاثي الأبعاد',
  darkTheme: 'الوضع الداكن',
  lightTheme: 'الوضع الفاتح',
  bodyVsFinishedNotice: 'يتم فصل قياسات الجسم، وسماح الراحة، والقياسات النهائية، وسماح الخياطة بدقة.',
  aiEstimateWarning: 'تقديرات الذكاء الاصطناعي من الصور تقريبية ويجب تأكيدها يدوياً قبل القص.',
  modules: {
    dashboard: 'لوحة التحكم',
    'new-design': 'تصميم جديد',
    measurements: 'استوديو القياسات',
    'photo-to-pattern': 'تحويل الصورة إلى باترون',
    'pattern-2d': 'استوديو الباترون 2D',
    'studio-3d': 'استوديو الملابس 3D',
    'fabric-library': 'مكتبة الأقمشة',
    customers: 'ملفات العملاء',
    'size-grading': 'تدريج المقاسات',
    'pattern-collection': 'مجموعة الباترونات',
    projects: 'المشاريع',
    'fabric-calculator': 'حاسبة القماش',
    'ai-guide': 'مساعد التصميم والخياطة الذكي',
    production: 'استوديو الإنتاج',
    'cost-estimator': 'تقدير التكلفة',
    orders: 'الطلبات والفواتير',
    team: 'الفريق والورشة',
    settings: 'الإعدادات واللغة',
    admin: 'Admin Panel',
  },
  dashboard: {
    customers: 'إجمالي العملاء',
    activeProjects: 'المشاريع النشطة',
    savedPatterns: 'الباترونات المحفوظة',
    pendingOrders: 'الطلبات المعلقة',
    fabricStock: 'مخزون الأقمشة',
    workshopTasks: 'مهام الإنتاج',
    quickActions: 'إجراءات سريعة',
    recentProjects: 'أحدث المشاريع',
    productionProgress: 'تقدم الإنتاج',
    ...EN_DASHBOARD_EXTRA,
  },
  languages: {
    en: 'الإنجليزية',
    am: 'الأمهرية',
    om: 'الأورومية',
    ar: 'العربية',
    fr: 'الفرنسية',
    es: 'الإسبانية',
    zh: 'الصينية',
  },
  support: EN_SUPPORT,
};

const FR: TranslationKeys = {
  brandName: 'Tailor Studio Pro',
  signInGoogle: 'Se connecter avec Google',
  signOut: 'Déconnexion',
  save: 'Enregistrer',
  cancel: 'Annuler',
  delete: 'Supprimer',
  exportLabel: 'Exporter',
  generatePattern: 'Générer le patron 2D',
  sendTo3D: 'Ouvrir en Studio 3D',
  darkTheme: 'Mode sombre',
  lightTheme: 'Mode clair',
  bodyVsFinishedNotice: 'Les mensurations, l’aisance, les côtes finies et les marges de couture sont séparées.',
  aiEstimateWarning: 'Les estimations photo IA sont approximatives et doivent être confirmées manuellement.',
  modules: {
    dashboard: 'Tableau de bord',
    'new-design': 'Nouveau design',
    measurements: 'Studio Mesures',
    'photo-to-pattern': 'Photo vers Patron IA',
    'pattern-2d': 'Studio Patron 2D',
    'studio-3d': 'Studio Vêtement 3D',
    'fabric-library': 'Tissuthèque',
    customers: 'Profils Clients',
    'size-grading': 'Gradation des tailles',
    'pattern-collection': 'Collection de patrons',
    projects: 'Projets',
    'fabric-calculator': 'Calculateur de tissu',
    'ai-guide': 'Assistant Design & Couture IA',
    production: 'Studio Production',
    'cost-estimator': 'Estimateur de coûts',
    orders: 'Commandes & Factures',
    team: 'Équipe & Atelier',
    settings: 'Paramètres & Langue',
    admin: 'Admin Panel',
  },
  dashboard: {
    customers: 'Total Clients',
    activeProjects: 'Projets Actifs',
    savedPatterns: 'Patrons Enregistrés',
    pendingOrders: 'Commandes en attente',
    fabricStock: 'Stock de tissus',
    workshopTasks: 'Tâches d’atelier',
    quickActions: 'Actions Rapides',
    recentProjects: 'Projets Récents',
    productionProgress: 'Suivi de production',
    ...EN_DASHBOARD_EXTRA,
  },
  languages: {
    en: 'Anglais',
    am: 'Amharique',
    om: 'Oromo',
    ar: 'Arabe',
    fr: 'Français',
    es: 'Espagnol',
    zh: 'Chinois',
  },
  support: EN_SUPPORT,
};

const ES: TranslationKeys = {
  brandName: 'Tailor Studio Pro',
  signInGoogle: 'Iniciar sesión con Google',
  signOut: 'Cerrar sesión',
  save: 'Guardar',
  cancel: 'Cancelar',
  delete: 'Eliminar',
  exportLabel: 'Exportar',
  generatePattern: 'Generar patrón 2D',
  sendTo3D: 'Abrir en Estudio 3D',
  darkTheme: 'Modo oscuro',
  lightTheme: 'Modo claro',
  bodyVsFinishedNotice: 'Medidas corporales, holgura, prenda terminada y márgenes de costura se calculan por separado.',
  aiEstimateWarning: 'Las estimaciones de foto con IA son aproximadas y requieren confirmación manual.',
  modules: {
    dashboard: 'Panel Principal',
    'new-design': 'Nuevo Diseño',
    measurements: 'Estudio de Medidas',
    'photo-to-pattern': 'Foto a Patrón IA',
    'pattern-2d': 'Estudio Patrón 2D',
    'studio-3d': 'Estudio Prenda 3D',
    'fabric-library': 'Biblioteca de Telas',
    customers: 'Perfiles de Clientes',
    'size-grading': 'Escalado de Tallas',
    'pattern-collection': 'Colección de Patrones',
    projects: 'Proyectos',
    'fabric-calculator': 'Calculadora de Tela',
    'ai-guide': 'Asistente Diseño y Costura IA',
    production: 'Estudio de Producción',
    'cost-estimator': 'Estimador de Costos',
    orders: 'Pedidos y Facturas',
    team: 'Equipo y Taller',
    settings: 'Ajustes e Idioma',
    admin: 'Admin Panel',
  },
  dashboard: {
    customers: 'Clientes Totales',
    activeProjects: 'Proyectos Activos',
    savedPatterns: 'Patrones Guardados',
    pendingOrders: 'Pedidos Pendientes',
    fabricStock: 'Inventario de Telas',
    workshopTasks: 'Tareas de Producción',
    quickActions: 'Acciones Rápidas',
    recentProjects: 'Proyectos Recientes',
    productionProgress: 'Progreso de Producción',
    ...EN_DASHBOARD_EXTRA,
  },
  languages: {
    en: 'Inglés',
    am: 'Amárico',
    om: 'Oromo',
    ar: 'Árabe',
    fr: 'Francés',
    es: 'Español',
    zh: 'Chino',
  },
  support: EN_SUPPORT,
};

const ZH: TranslationKeys = {
  brandName: 'Tailor Studio Pro',
  signInGoogle: '使用 Google 登录',
  signOut: '退出登录',
  save: '保存',
  cancel: '取消',
  delete: '删除',
  exportLabel: '导出',
  generatePattern: '生成 2D 纸样',
  sendTo3D: '在 3D 工作室打开',
  darkTheme: '深色模式',
  lightTheme: '浅色模式',
  bodyVsFinishedNotice: '人体净尺寸、放松量、成衣规格与缝份均独立计算，互不混淆。',
  aiEstimateWarning: 'AI 照片估算仅供参考，裁剪前必须人工测量确认。',
  modules: {
    dashboard: '仪表盘',
    'new-design': '新建设计',
    measurements: '量体工作室',
    'photo-to-pattern': 'AI 照片转纸样',
    'pattern-2d': '2D 纸样 CAD',
    'studio-3d': '3D 成衣模拟',
    'fabric-library': '面料库',
    customers: '客户档案',
    'size-grading': '自动推码',
    'pattern-collection': '纸样库',
    projects: '项目管理',
    'fabric-calculator': '算料与排料',
    'ai-guide': 'AI 设计与缝制指南',
    production: '成衣生产车间',
    'cost-estimator': '成本核算',
    orders: '订单与发票',
    team: '团队与工坊',
    settings: '设置与语言',
    admin: 'Admin Panel',
  },
  dashboard: {
    customers: '客户总数',
    activeProjects: '进行中项目',
    savedPatterns: '已存纸样',
    pendingOrders: '待处理订单',
    fabricStock: '面料库存',
    workshopTasks: '生产任务',
    quickActions: '快捷操作',
    recentProjects: '近期项目',
    productionProgress: '生产进度',
    ...EN_DASHBOARD_EXTRA,
  },
  languages: {
    en: '英语',
    am: '阿姆哈拉语',
    om: '奥罗莫语',
    ar: '阿拉伯语',
    fr: '法语',
    es: '西班牙语',
    zh: '中文',
  },
  support: EN_SUPPORT,
};

export const TRANSLATIONS: Record<AppLanguage, TranslationKeys> = {
  en: EN,
  am: AM,
  om: OM,
  ar: AR,
  fr: FR,
  es: ES,
  zh: ZH,
};

export function isRtlLanguage(lang: AppLanguage): boolean {
  return lang === 'ar';
}
