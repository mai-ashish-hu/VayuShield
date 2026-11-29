import type { CpcbBandName, SupportedLang } from "@vayushield/shared";

export interface BandVisualMeta {
  label: string;
  shortGuidance: string;
  strokeHex: string;
  badgeClass: string;
  ringBgClass: string;
  barClass: string;
}

export const CPCB_BAND_VISUALS: Record<CpcbBandName, BandVisualMeta> = {
  Good: {
    label: "Good",
    shortGuidance: "Ideal window for cross-ventilation & outdoor activity.",
    strokeHex: "#047857",
    badgeClass: "bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-200 dark:border-emerald-800",
    ringBgClass: "text-emerald-700 dark:text-emerald-300",
    barClass: "bg-emerald-600",
  },
  Satisfactory: {
    label: "Satisfactory",
    shortGuidance: "Minor discomfort for sensitive airways; midday outdoor movement is safe.",
    strokeHex: "#0f766e",
    badgeClass: "bg-teal-100 text-teal-900 border-teal-300 dark:bg-teal-950 dark:text-teal-200 dark:border-teal-800",
    ringBgClass: "text-teal-700 dark:text-teal-300",
    barClass: "bg-teal-600",
  },
  Moderate: {
    label: "Moderate",
    shortGuidance: "Sensitive groups should avoid morning peak traffic corridors.",
    strokeHex: "#b45309",
    badgeClass: "bg-amber-100 text-amber-950 border-amber-300 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-800",
    ringBgClass: "text-amber-700 dark:text-amber-300",
    barClass: "bg-amber-600",
  },
  Poor: {
    label: "Poor",
    shortGuidance: "Keep windows closed outside Clean Window; wear N95 on 2-wheelers.",
    strokeHex: "#c2410c",
    badgeClass: "bg-orange-100 text-orange-950 border-orange-300 dark:bg-orange-950 dark:text-orange-200 dark:border-orange-800",
    ringBgClass: "text-orange-700 dark:text-orange-300",
    barClass: "bg-orange-600",
  },
  "Very Poor": {
    label: "Very Poor",
    shortGuidance: "Respiratory illness risk on prolonged exposure. Run filtration indoors.",
    strokeHex: "#b91c1c",
    badgeClass: "bg-red-100 text-red-950 border-red-300 dark:bg-red-950 dark:text-red-200 dark:border-red-800",
    ringBgClass: "text-red-700 dark:text-red-300",
    barClass: "bg-red-600",
  },
  Severe: {
    label: "Severe",
    shortGuidance: "Emergency haze. Avoid outdoor exertion; seal rooms & stop indoor smoke.",
    strokeHex: "#881337",
    badgeClass: "bg-rose-100 text-rose-950 border-rose-400 dark:bg-rose-950 dark:text-rose-200 dark:border-rose-800",
    ringBgClass: "text-rose-800 dark:text-rose-300",
    barClass: "bg-rose-700",
  },
};

export interface UiCopyStrings {
  tabs: {
    pulse: string;
    routine: string;
    lab: string;
    community: string;
  };
  profileBtn: string;
  useGps: string;
  searchPlaceholder: string;
  listeningLabel: string;
  listenBrief: string;
  stopBrief: string;
}

export const UI_COPY: Record<SupportedLang, UiCopyStrings> = {
  en: {
    tabs: {
      pulse: "Smog Pulse",
      routine: "Family Routine",
      lab: "Indoor & What-If Lab",
      community: "Community & RWA",
    },
    profileBtn: "Household Profile",
    useGps: "Use GPS",
    searchPlaceholder: "Search Indian city or locality...",
    listeningLabel: "Speaking...",
    listenBrief: "Listen to Brief",
    stopBrief: "Stop Audio",
  },
  hi: {
    tabs: {
      pulse: "स्मॉग पल्स",
      routine: "परिवार की दिनचर्या",
      lab: "इनडोर व विकल्प लैब",
      community: "सोसायटी व RWA हब",
    },
    profileBtn: "परिवार प्रोफ़ाइल",
    useGps: "मेरा स्थान",
    searchPlaceholder: "शहर या इलाका खोजें...",
    listeningLabel: "सुनाया जा रहा है...",
    listenBrief: "सलाह सुनें",
    stopBrief: "ऑडियो रोकें",
  },
  mr: {
    tabs: {
      pulse: "स्मॉग पल्स",
      routine: "कुटुंब दिनचर्या",
      lab: "इनडोअर व पर्याय लॅब",
      community: "सोसायटी व RWA हब",
    },
    profileBtn: "कुटुंब प्रोफाइल",
    useGps: "माझे ठिकाण",
    searchPlaceholder: "शहर किंवा परिसर शोधा...",
    listeningLabel: "वाचत आहे...",
    listenBrief: "माहिती ऐका",
    stopBrief: "ऑडिओ थांबवा",
  },
  hinglish: {
    tabs: {
      pulse: "Smog Pulse",
      routine: "Family Routine",
      lab: "Indoor & What-If Lab",
      community: "Community & RWA",
    },
    profileBtn: "Household Profile",
    useGps: "Use GPS",
    searchPlaceholder: "City ya locality search karein...",
    listeningLabel: "Audio chal raha hai...",
    listenBrief: "Sunke Samjhein",
    stopBrief: "Audio Rokein",
  },
};
