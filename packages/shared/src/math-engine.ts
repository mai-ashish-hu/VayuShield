import type {
  AiBulletinContent,
  AiChatContent,
  AiPlanContent,
  CommuteMode,
  CpcbBandName,
  CpcbNaqiResult,
  DiurnalWindow,
  HomeEnv,
  HourlyPoint,
  HouseholdMembers,
  PledgeType,
  PollutantReadings,
  SupportedLang,
  TelemetryPayload,
  WhatIfSimState,
} from "./schemas";
import { COMMUNITY_PLEDGE_CATALOG } from "./iaq-catalog";
import { sanitizeUserText } from "./security";

type PollutantKey = "PM2.5" | "PM10" | "NO2" | "SO2" | "CO" | "O3";

interface BreakpointRow {
  bpLo: number;
  bpHi: number;
  iLo: number;
  iHi: number;
  band: CpcbBandName;
}

const CPCB_BREAKPOINTS: Record<PollutantKey, readonly BreakpointRow[]> = {
  "PM2.5": [
    { bpLo: 0, bpHi: 30, iLo: 0, iHi: 50, band: "Good" },
    { bpLo: 30, bpHi: 60, iLo: 50, iHi: 100, band: "Satisfactory" },
    { bpLo: 60, bpHi: 90, iLo: 100, iHi: 200, band: "Moderate" },
    { bpLo: 90, bpHi: 120, iLo: 200, iHi: 300, band: "Poor" },
    { bpLo: 120, bpHi: 250, iLo: 300, iHi: 400, band: "Very Poor" },
    { bpLo: 250, bpHi: 380, iLo: 400, iHi: 500, band: "Severe" },
  ],
  PM10: [
    { bpLo: 0, bpHi: 50, iLo: 0, iHi: 50, band: "Good" },
    { bpLo: 50, bpHi: 100, iLo: 50, iHi: 100, band: "Satisfactory" },
    { bpLo: 100, bpHi: 250, iLo: 100, iHi: 200, band: "Moderate" },
    { bpLo: 250, bpHi: 350, iLo: 200, iHi: 300, band: "Poor" },
    { bpLo: 350, bpHi: 430, iLo: 300, iHi: 400, band: "Very Poor" },
    { bpLo: 430, bpHi: 510, iLo: 400, iHi: 500, band: "Severe" },
  ],
  NO2: [
    { bpLo: 0, bpHi: 40, iLo: 0, iHi: 50, band: "Good" },
    { bpLo: 40, bpHi: 80, iLo: 50, iHi: 100, band: "Satisfactory" },
    { bpLo: 80, bpHi: 180, iLo: 100, iHi: 200, band: "Moderate" },
    { bpLo: 180, bpHi: 280, iLo: 200, iHi: 300, band: "Poor" },
    { bpLo: 280, bpHi: 400, iLo: 300, iHi: 400, band: "Very Poor" },
    { bpLo: 400, bpHi: 520, iLo: 400, iHi: 500, band: "Severe" },
  ],
  SO2: [
    { bpLo: 0, bpHi: 40, iLo: 0, iHi: 50, band: "Good" },
    { bpLo: 40, bpHi: 80, iLo: 50, iHi: 100, band: "Satisfactory" },
    { bpLo: 80, bpHi: 380, iLo: 100, iHi: 200, band: "Moderate" },
    { bpLo: 380, bpHi: 800, iLo: 200, iHi: 300, band: "Poor" },
    { bpLo: 800, bpHi: 1600, iLo: 300, iHi: 400, band: "Very Poor" },
    { bpLo: 1600, bpHi: 2100, iLo: 400, iHi: 500, band: "Severe" },
  ],
  // CPCB CO is measured in mg/m3 (Open-Meteo gives ug/m3 -> divide by 1000)
  CO: [
    { bpLo: 0, bpHi: 1.0, iLo: 0, iHi: 50, band: "Good" },
    { bpLo: 1.0, bpHi: 2.0, iLo: 50, iHi: 100, band: "Satisfactory" },
    { bpLo: 2.0, bpHi: 10.0, iLo: 100, iHi: 200, band: "Moderate" },
    { bpLo: 10.0, bpHi: 17.0, iLo: 200, iHi: 300, band: "Poor" },
    { bpLo: 17.0, bpHi: 34.0, iLo: 300, iHi: 400, band: "Very Poor" },
    { bpLo: 34.0, bpHi: 45.0, iLo: 400, iHi: 500, band: "Severe" },
  ],
  O3: [
    { bpLo: 0, bpHi: 50, iLo: 0, iHi: 50, band: "Good" },
    { bpLo: 50, bpHi: 100, iLo: 50, iHi: 100, band: "Satisfactory" },
    { bpLo: 100, bpHi: 168, iLo: 100, iHi: 200, band: "Moderate" },
    { bpLo: 168, bpHi: 208, iLo: 200, iHi: 300, band: "Poor" },
    { bpLo: 208, bpHi: 748, iLo: 300, iHi: 400, band: "Very Poor" },
    { bpLo: 748, bpHi: 900, iLo: 400, iHi: 500, band: "Severe" },
  ],
};

function safeNonNegative(val: number | null | undefined): number {
  if (typeof val !== "number" || !Number.isFinite(val) || val < 0) {
    return 0;
  }
  return val;
}

export function bandFromNaqi(naqi: number): CpcbBandName {
  if (naqi <= 50) return "Good";
  if (naqi <= 100) return "Satisfactory";
  if (naqi <= 200) return "Moderate";
  if (naqi <= 300) return "Poor";
  if (naqi <= 400) return "Very Poor";
  return "Severe";
}

export function calculateSubIndex(pollutant: PollutantKey, concentration: number): number {
  const c = safeNonNegative(concentration);
  const table = CPCB_BREAKPOINTS[pollutant];

  for (const row of table) {
    if (c <= row.bpHi) {
      const ratio = (row.iHi - row.iLo) / (row.bpHi - row.bpLo);
      return Math.round(ratio * (c - row.bpLo) + row.iLo);
    }
  }

  // Above Severe upper bound: continue linear slope past 500 internally; cap display at 500+
  const severeRow = table[table.length - 1]!;
  const ratio = (severeRow.iHi - severeRow.iLo) / (severeRow.bpHi - severeRow.bpLo);
  return Math.round(ratio * (c - severeRow.bpLo) + severeRow.iLo);
}

export function calculateCpcbNaqi(readings: PollutantReadings): CpcbNaqiResult {
  const pm25 = safeNonNegative(readings.pm2_5);
  const pm10 = safeNonNegative(readings.pm10);
  const no2 = safeNonNegative(readings.nitrogen_dioxide);
  const so2 = safeNonNegative(readings.sulphur_dioxide);
  const coMg = safeNonNegative(readings.carbon_monoxide) / 1000;
  const o3 = safeNonNegative(readings.ozone);

  const subIndices: Record<PollutantKey, number> = {
    "PM2.5": calculateSubIndex("PM2.5", pm25),
    PM10: calculateSubIndex("PM10", pm10),
    NO2: calculateSubIndex("NO2", no2),
    SO2: calculateSubIndex("SO2", so2),
    CO: calculateSubIndex("CO", coMg),
    O3: calculateSubIndex("O3", o3),
  };

  let prominentPollutant: PollutantKey = "PM2.5";
  let rawMax = -1;
  for (const key of Object.keys(subIndices) as PollutantKey[]) {
    if (subIndices[key] > rawMax) {
      rawMax = subIndices[key];
      prominentPollutant = key;
    }
  }

  const isCapped = rawMax > 500;
  const naqi = Math.min(500, Math.max(0, rawMax));

  return {
    naqi,
    displayNaqi: isCapped ? "500+" : String(naqi),
    isCapped,
    band: bandFromNaqi(naqi),
    prominentPollutant,
    subIndices,
    whoPm25Multiple: Number((pm25 / 15).toFixed(1)),
    whoPm10Multiple: Number((pm10 / 45).toFixed(1)),
    whoNo2Multiple: Number((no2 / 25).toFixed(1)),
  };
}

export function formatHourLabel(isoTime: string): string {
  const match = isoTime.match(/T(\d{2}):(\d{2})/);
  if (!match) return isoTime;
  const hour24 = Number(match[1]);
  const ampm = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:00 ${ampm}`;
}

export function parseLocalHour(isoTime: string): number {
  const match = isoTime.match(/T(\d{2}):/);
  return match ? Number(match[1]) : 12;
}

export function detectDiurnalWindows(hourly24: readonly HourlyPoint[]): {
  peakInversion: DiurnalWindow;
  cleanDispersion: DiurnalWindow;
  inversionDeltaPct: number;
} {
  const windowSource = hourly24.slice(0, 24);
  if (windowSource.length < 4) {
    const fallbackPoint = windowSource[0];
    const pm = fallbackPoint?.pm2_5 ?? 60;
    const naqi = fallbackPoint?.naqi ?? 100;
    const label = fallbackPoint?.hourLabel ?? "12:00 PM";
    const time = fallbackPoint?.time ?? "2026-01-01T12:00";
    const fallbackWin: DiurnalWindow = {
      startTime: time,
      endTime: time,
      startLabel: label,
      endLabel: label,
      avgPm25: Math.round(pm),
      avgNaqi: Math.round(naqi),
      band: bandFromNaqi(naqi),
    };
    return {
      peakInversion: fallbackWin,
      cleanDispersion: fallbackWin,
      inversionDeltaPct: 0,
    };
  }

  // 1. Peak Inversion / Danger Window: highest average 4-hour consecutive PM2.5 block
  let bestPeakStart = 0;
  let maxPeakAvg = -1;
  for (let i = 0; i <= windowSource.length - 4; i++) {
    const slice = windowSource.slice(i, i + 4);
    const avg = slice.reduce((acc, p) => acc + p.pm2_5, 0) / 4;
    if (avg > maxPeakAvg) {
      maxPeakAvg = avg;
      bestPeakStart = i;
    }
  }
  const peakSlice = windowSource.slice(bestPeakStart, bestPeakStart + 4);
  const peakAvgPm = peakSlice.reduce((a, p) => a + p.pm2_5, 0) / peakSlice.length;
  const peakAvgNaqi = Math.round(peakSlice.reduce((a, p) => a + p.naqi, 0) / peakSlice.length);

  // 2. Best Clean Dispersion Window: lowest 3-hour block during daytime (09:00-17:00 inclusive)
  let bestCleanStart = -1;
  let minCleanAvg = Number.POSITIVE_INFINITY;
  for (let i = 0; i <= windowSource.length - 3; i++) {
    const slice = windowSource.slice(i, i + 3);
    const allDaytime = slice.every((p) => p.localHour >= 9 && p.localHour <= 17);
    if (!allDaytime) continue;
    const avg = slice.reduce((acc, p) => acc + p.pm2_5, 0) / 3;
    if (avg < minCleanAvg) {
      minCleanAvg = avg;
      bestCleanStart = i;
    }
  }

  // Fallback if fewer than 3 daytime hours exist in slice
  if (bestCleanStart === -1) {
    for (let i = 0; i <= windowSource.length - 3; i++) {
      const slice = windowSource.slice(i, i + 3);
      const avg = slice.reduce((acc, p) => acc + p.pm2_5, 0) / 3;
      if (avg < minCleanAvg) {
        minCleanAvg = avg;
        bestCleanStart = i;
      }
    }
  }

  const cleanSlice = windowSource.slice(bestCleanStart, bestCleanStart + 3);
  const cleanAvgPm = cleanSlice.reduce((a, p) => a + p.pm2_5, 0) / cleanSlice.length;
  const cleanAvgNaqi = Math.round(cleanSlice.reduce((a, p) => a + p.naqi, 0) / cleanSlice.length);

  const inversionDeltaPct =
    peakAvgPm > 0 ? Math.max(0, Math.round(((peakAvgPm - cleanAvgPm) / peakAvgPm) * 100)) : 0;

  return {
    peakInversion: {
      startTime: peakSlice[0]!.time,
      endTime: peakSlice[peakSlice.length - 1]!.time,
      startLabel: peakSlice[0]!.hourLabel,
      endLabel: peakSlice[peakSlice.length - 1]!.hourLabel,
      avgPm25: Number(peakAvgPm.toFixed(1)),
      avgNaqi: peakAvgNaqi,
      band: bandFromNaqi(peakAvgNaqi),
    },
    cleanDispersion: {
      startTime: cleanSlice[0]!.time,
      endTime: cleanSlice[cleanSlice.length - 1]!.time,
      startLabel: cleanSlice[0]!.hourLabel,
      endLabel: cleanSlice[cleanSlice.length - 1]!.hourLabel,
      avgPm25: Number(cleanAvgPm.toFixed(1)),
      avgNaqi: cleanAvgNaqi,
      band: bandFromNaqi(cleanAvgNaqi),
    },
    inversionDeltaPct,
  };
}

export interface CadrSizingResult {
  volumeFt3: number;
  volumeM3: number;
  requiredCadrM3Hr: number;
  recommendedTier: string;
}

export function calculateRequiredCadr(
  lengthFt: number,
  widthFt: number,
  heightFt: number,
  ach = 4.8
): CadrSizingResult {
  const l = Math.max(4, Math.min(100, safeNonNegative(lengthFt) || 12));
  const w = Math.max(4, Math.min(100, safeNonNegative(widthFt) || 10));
  const h = Math.max(6, Math.min(30, safeNonNegative(heightFt) || 10));
  const volumeFt3 = l * w * h;
  const volumeM3 = volumeFt3 * 0.0283168466;
  const requiredCadrM3Hr = Math.round(volumeM3 * ach);

  let recommendedTier = "Compact bedroom purifier (250–320 m³/hr)";
  if (requiredCadrM3Hr > 500) {
    recommendedTier = "Large living-room purifier or 2× dual units (500+ m³/hr)";
  } else if (requiredCadrM3Hr > 320) {
    recommendedTier = "Mid-to-large room HEPA purifier (350–480 m³/hr)";
  }

  return {
    volumeFt3: Math.round(volumeFt3),
    volumeM3: Number(volumeM3.toFixed(1)),
    requiredCadrM3Hr,
    recommendedTier,
  };
}

export interface IndoorAirQualityResult {
  baselineIndoorPm25: number;
  currentIndoorPm25: number;
  infiltrationFactor: number;
  baselineSourcePenaltyUg: number;
  currentSourcePenaltyUg: number;
  filtrationEfficiency: number;
  reductionPct: number;
  whoMultiple: number;
}

export function calculateIndoorAirQuality(
  outdoorPm25: number,
  homeEnv: HomeEnv,
  activeActionCodes: readonly string[]
): IndoorAirQualityResult {
  const cOut = safeNonNegative(outdoorPm25);
  const actions = new Set(activeActionCodes);

  const baseInf =
    homeEnv.sealing === "drafty" ? 0.8 : homeEnv.sealing === "sealed" ? 0.45 : 0.65;

  let effectiveInf = baseInf;
  if (actions.has("damp_towel_seal")) {
    effectiveInf = homeEnv.sealing === "drafty" ? 0.6 : homeEnv.sealing === "sealed" ? 0.38 : 0.45;
  }
  if (actions.has("balcony_weatherstrip")) {
    effectiveInf = Math.max(0.32, effectiveInf - 0.1);
  }
  if (actions.has("midday_ventilation")) {
    effectiveInf = Math.max(0.3, effectiveInf - 0.04);
  }

  // Baseline indoor sources from profile
  const baseCooking =
    homeEnv.cooking === "biomass"
      ? 65
      : homeEnv.cooking === "lpg_no_chimney"
        ? 40
        : homeEnv.cooking === "lpg_chimney"
          ? 12
          : 4;
  const baseIncense = homeEnv.incense ? 35 : 0;
  const baseCoils = homeEnv.coils ? 45 : 0;
  const baseCandles = homeEnv.candles ? 15 : 0;
  const baseSweep = 25; // dry sweeping baseline unless wet_mop checked

  const baselineSourcePenaltyUg =
    baseCooking + baseIncense + baseCoils + baseCandles + baseSweep;

  // Current active hack sources
  const currCooking = actions.has("exhaust_lid_tadka")
    ? Math.min(baseCooking, 10)
    : baseCooking;
  const currIncense = actions.has("stop_incense") ? 0 : baseIncense;
  const currCoils = actions.has("stop_coils") ? 0 : baseCoils;
  const currCandles = actions.has("stop_incense") ? 0 : baseCandles;
  const currSweep = actions.has("wet_mop") ? 0 : baseSweep;

  const currentSourcePenaltyUg =
    currCooking + currIncense + currCoils + currCandles + currSweep;

  const baseFilter =
    homeEnv.purifier === "multi_room" || homeEnv.purifier === "single_room" ? 0.75 : 0;

  let effectiveFilter = baseFilter;
  if (effectiveFilter === 0 && actions.has("diy_box_fan")) {
    effectiveFilter = 0.45;
  }
  if (actions.has("wet_cloth_screen")) {
    effectiveFilter = Math.min(0.82, effectiveFilter + 0.08);
  }

  const floorScale =
    homeEnv.floor_level === "ground_low" ? 1.05 : homeEnv.floor_level === "high_rise" ? 0.94 : 1.0;

  const baselineRaw =
    Math.max(5, cOut * floorScale * baseInf + baselineSourcePenaltyUg) * (1 - baseFilter);
  const currentRaw =
    Math.max(5, cOut * floorScale * effectiveInf + currentSourcePenaltyUg) * (1 - effectiveFilter);

  const baselineIndoorPm25 = Number(Math.max(1, baselineRaw).toFixed(1));
  const currentIndoorPm25 = Number(Math.max(1, currentRaw).toFixed(1));
  const reductionPct =
    baselineIndoorPm25 > 0
      ? Math.max(
          0,
          Math.round(((baselineIndoorPm25 - currentIndoorPm25) / baselineIndoorPm25) * 100)
        )
      : 0;

  return {
    baselineIndoorPm25,
    currentIndoorPm25,
    infiltrationFactor: Number(effectiveInf.toFixed(2)),
    baselineSourcePenaltyUg,
    currentSourcePenaltyUg,
    filtrationEfficiency: Number(effectiveFilter.toFixed(2)),
    reductionPct,
    whoMultiple: Number((currentIndoorPm25 / 15).toFixed(1)),
  };
}

const COMMUTE_FACTORS: Record<
  CommuteMode | "ev",
  { co2GPerKm: number; pmGPerKm: number; rupeePerKm: number; trafficExposureMult: number; commuteHours: number }
> = {
  car: { co2GPerKm: 170, pmGPerKm: 0.045, rupeePerKm: 9.5, trafficExposureMult: 0.85, commuteHours: 1.0 },
  two_wheeler: { co2GPerKm: 55, pmGPerKm: 0.025, rupeePerKm: 3.0, trafficExposureMult: 1.3, commuteHours: 1.0 },
  cab: { co2GPerKm: 145, pmGPerKm: 0.04, rupeePerKm: 16.0, trafficExposureMult: 0.95, commuteHours: 1.0 },
  transit: { co2GPerKm: 25, pmGPerKm: 0.002, rupeePerKm: 2.5, trafficExposureMult: 0.65, commuteHours: 1.0 },
  walk: { co2GPerKm: 0, pmGPerKm: 0, rupeePerKm: 0, trafficExposureMult: 1.15, commuteHours: 0.8 },
  wfh: { co2GPerKm: 0, pmGPerKm: 0, rupeePerKm: 0, trafficExposureMult: 0.5, commuteHours: 0 },
  ev: { co2GPerKm: 18, pmGPerKm: 0.001, rupeePerKm: 1.4, trafficExposureMult: 0.8, commuteHours: 1.0 },
};

export interface WhatIfImpactResult {
  baselineDailyInhaledUg: number;
  improvedDailyInhaledUg: number;
  inhaledPm25SavedUg: number;
  exposureReductionPct: number;
  cigarettesAvoidedPerWeek: number;
  monthlyCo2SavedKg: number;
  monthlyTailpipePmSavedG: number;
  monthlyRupeesSaved: number;
  indoorBaselineUg: number;
  indoorImprovedUg: number;
}

export function calculateWhatIfImpact(params: {
  outdoorPm25: number;
  peakWindowPm25: number;
  cleanWindowPm25: number;
  commuteMode: CommuteMode;
  commuteKmDaily: number;
  homeEnv: HomeEnv;
  activeActionCodes: readonly string[];
  simState: WhatIfSimState;
}): WhatIfImpactResult {
  const {
    outdoorPm25,
    peakWindowPm25,
    cleanWindowPm25,
    commuteMode,
    commuteKmDaily,
    homeEnv,
    activeActionCodes,
    simState,
  } = params;

  const effectiveActions = new Set(activeActionCodes);
  if (simState.eliminateIndoorSmoke) {
    effectiveActions.add("stop_incense");
    effectiveActions.add("stop_coils");
    effectiveActions.add("wet_mop");
    effectiveActions.add("exhaust_lid_tadka");
  }

  const simulatedEnv: HomeEnv =
    simState.inductionSwapMealsPerDay >= 2 ? { ...homeEnv, cooking: "induction" } : homeEnv;

  const iaq = calculateIndoorAirQuality(outdoorPm25, simulatedEnv, [...effectiveActions]);
  const iaqBaseline = calculateIndoorAirQuality(outdoorPm25, homeEnv, []);

  const V_REST = 0.5; // m3/hr
  const V_ACTIVE = 1.5; // m3/hr

  const baseModeMeta = COMMUTE_FACTORS[commuteMode];
  const targetModeKey =
    simState.commuteTargetMode === "carpool" ? "transit" : simState.commuteTargetMode;
  const swapFraction = Math.min(1, Math.max(0, simState.commuteSwapDays / 7));
  const maskRetention = simState.wearN95Mask ? 0.15 : 1.0; // N95 cuts 85%

  // Daily outdoor exercise / errands = 1 hr; commute = baseModeMeta.commuteHours
  const outdoorActivityHrs = 1.0;
  const commuteHrs = baseModeMeta.commuteHours;
  const indoorHrs = Math.max(18, 24 - outdoorActivityHrs - commuteHrs);

  const cPeak = Math.max(1, safeNonNegative(peakWindowPm25) || safeNonNegative(outdoorPm25));
  const cClean = Math.max(1, safeNonNegative(cleanWindowPm25) || cPeak * 0.65);

  const baselineDailyInhaledUg =
    iaqBaseline.baselineIndoorPm25 * V_REST * indoorHrs +
    cPeak * V_ACTIVE * outdoorActivityHrs +
    safeNonNegative(outdoorPm25) * baseModeMeta.trafficExposureMult * V_ACTIVE * commuteHrs;

  const targetTrafficMult =
    simState.commuteTargetMode === "carpool"
      ? 0.82
      : COMMUTE_FACTORS[targetModeKey].trafficExposureMult;

  const blendedTrafficMult =
    baseModeMeta.trafficExposureMult * (1 - swapFraction) + targetTrafficMult * swapFraction;

  const outdoorConcentr = simState.shiftRoutineToCleanWindow ? cClean : cPeak;
  const improvedDailyInhaledUg =
    iaq.currentIndoorPm25 * V_REST * indoorHrs +
    outdoorConcentr * V_ACTIVE * outdoorActivityHrs * (simState.wearN95Mask ? 0.55 : 1.0) +
    safeNonNegative(outdoorPm25) * blendedTrafficMult * V_ACTIVE * commuteHrs * maskRetention;

  const inhaledPm25SavedUg = Math.max(0, baselineDailyInhaledUg - improvedDailyInhaledUg);
  const exposureReductionPct =
    baselineDailyInhaledUg > 0
      ? Math.min(95, Math.max(0, Math.round((inhaledPm25SavedUg / baselineDailyInhaledUg) * 100)))
      : 0;

  // Equivalent daily inhaled volume ~ (indoorHrs*0.5 + (outdoor+commute)*1.5) m3/day
  const totalDailyAirM3 = indoorHrs * V_REST + (outdoorActivityHrs + commuteHrs) * V_ACTIVE;
  const avgDeltaConc24h = inhaledPm25SavedUg / Math.max(1, totalDailyAirM3);
  const cigarettesAvoidedPerWeek = Number(((avgDeltaConc24h / 22) * 7).toFixed(1));

  // Monthly CO2, tailpipe PM, and INR savings across 4.33 weeks (~22 commute days/month -> swapDays/7 * 30)
  const km = safeNonNegative(commuteKmDaily);
  const swapDaysPerMonth = (simState.commuteSwapDays / 7) * 30;
  const targetCo2G =
    simState.commuteTargetMode === "carpool"
      ? 170 / 3
      : COMMUTE_FACTORS[targetModeKey].co2GPerKm;
  const targetPmG =
    simState.commuteTargetMode === "carpool"
      ? 0.045 / 3
      : COMMUTE_FACTORS[targetModeKey].pmGPerKm;
  const targetRupee =
    simState.commuteTargetMode === "carpool"
      ? 3.2
      : COMMUTE_FACTORS[targetModeKey].rupeePerKm;

  const deltaCo2KgCommute =
    Math.max(0, baseModeMeta.co2GPerKm - targetCo2G) * km * swapDaysPerMonth * 0.001;
  const deltaPmGCommute = Math.max(0, baseModeMeta.pmGPerKm - targetPmG) * km * swapDaysPerMonth;
  const deltaRupeesCommute =
    Math.max(0, baseModeMeta.rupeePerKm - targetRupee) * km * swapDaysPerMonth;

  // Cooking swap: 0.45 kg CO2/day per meal shifted to induction/pressure cooker
  const deltaCo2KgCooking = simState.inductionSwapMealsPerDay * 0.45 * 30;
  const deltaRupeesCooking = simState.inductionSwapMealsPerDay * 8 * 30;

  return {
    baselineDailyInhaledUg: Math.round(baselineDailyInhaledUg),
    improvedDailyInhaledUg: Math.round(improvedDailyInhaledUg),
    inhaledPm25SavedUg: Math.round(inhaledPm25SavedUg),
    exposureReductionPct,
    cigarettesAvoidedPerWeek,
    monthlyCo2SavedKg: Number((deltaCo2KgCommute + deltaCo2KgCooking).toFixed(1)),
    monthlyTailpipePmSavedG: Number(deltaPmGCommute.toFixed(1)),
    monthlyRupeesSaved: Math.round(deltaRupeesCommute + deltaRupeesCooking),
    indoorBaselineUg: iaqBaseline.baselineIndoorPm25,
    indoorImprovedUg: iaq.currentIndoorPm25,
  };
}

export function calculatePledgeMonthlySavings(pledgeType: PledgeType, householdsCount: number): {
  co2KgMonth: number;
  pmGMonth: number;
} {
  const count = Math.max(1, Math.min(2000, Math.round(householdsCount)));
  const meta = COMMUNITY_PLEDGE_CATALOG[pledgeType];
  return {
    co2KgMonth: Number((meta.co2KgPerHouseholdMonth * count).toFixed(1)),
    pmGMonth: Number((meta.pmGramsPerHouseholdMonth * count).toFixed(1)),
  };
}

export function buildDeterministicFallbackPlan(params: {
  cityName: string;
  telemetry: TelemetryPayload;
  members: HouseholdMembers;
  commuteMode: CommuteMode;
  homeEnv: HomeEnv;
  lang: SupportedLang;
  impact: WhatIfImpactResult;
}): AiPlanContent {
  const { cityName, telemetry, members, commuteMode, homeEnv, lang, impact } = params;
  const cpcb = telemetry.current.cpcb;
  const peak = telemetry.diurnal.peakInversion;
  const clean = telemetry.diurnal.cleanDispersion;
  const safeCity = sanitizeUserText(cityName, 60);

  const hasVulnerable =
    members.toddlers > 0 ||
    members.seniors > 0 ||
    members.pregnant ||
    members.sensitive_conditions.length > 0;

  const isHi = lang === "hi";
  const isMr = lang === "mr";
  const isHinglish = lang === "hinglish";

  const headline_brief = isHi
    ? `${safeCity} में अभी CPCB NAQI ${cpcb.displayNaqi} (${cpcb.band}) है और मुख्य प्रदूषक ${cpcb.prominentPollutant} है। सुबह ${peak.startLabel}–${peak.endLabel} की तुलना में दोपहर ${clean.startLabel}–${clean.endLabel} में हवा ${telemetry.diurnal.inversionDeltaPct}% अधिक साफ रहेगी।`
    : isMr
      ? `${safeCity} मध्ये सध्या CPCB NAQI ${cpcb.displayNaqi} (${cpcb.band}) आहे. ${peak.startLabel}–${peak.endLabel} या स्मॉग शिखरापेक्षा ${clean.startLabel}–${clean.endLabel} दरम्यान बाहेरची हवा ${telemetry.diurnal.inversionDeltaPct}% अधिक स्वच्छ असेल.`
      : isHinglish
        ? `${safeCity} mein abhi CPCB NAQI ${cpcb.displayNaqi} (${cpcb.band}) hai (${cpcb.whoPm25Multiple}x WHO limit). Morning smog peak (${peak.startLabel}–${peak.endLabel}) ke mukable ${clean.startLabel}–${clean.endLabel} clean window mein hawa ${telemetry.diurnal.inversionDeltaPct}% behtar rahegi.`
        : `${safeCity} is at CPCB NAQI ${cpcb.displayNaqi} (${cpcb.band}) driven by ${cpcb.prominentPollutant} (${cpcb.whoPm25Multiple}× WHO limit). Air clears by ${telemetry.diurnal.inversionDeltaPct}% during the ${clean.startLabel}–${clean.endLabel} dispersion window compared to the ${peak.startLabel}–${peak.endLabel} peak.`;

  const risk_summary_by_member: AiPlanContent["risk_summary_by_member"] = [];
  if (members.toddlers > 0) {
    risk_summary_by_member.push({
      member_type: isHi ? "बच्चे (12 वर्ष से कम)" : isMr ? "लहान मुले (12 खालील)" : "Toddlers & Children (<12)",
      risk_level: cpcb.naqi > 250 ? "Critical" : cpcb.naqi > 150 ? "High" : "Moderate",
      key_precaution: isHi
        ? `सुबह ${peak.startLabel}–${peak.endLabel} के बाहर खेलने से बचें; खेलकूद को ${clean.startLabel}–${clean.endLabel} में शिफ्ट करें।`
        : `Keep outdoor play strictly inside ${clean.startLabel}–${clean.endLabel}; avoid unmasked morning school-gate wait.`,
    });
  }
  if (members.seniors > 0 || members.sensitive_conditions.length > 0) {
    risk_summary_by_member.push({
      member_type: isHi ? "वरिष्ठ व संवेदनशील सदस्य" : isMr ? "ज्येष्ठ व संवेदनशील सदस्य" : "Seniors & Sensitive Airways",
      risk_level: cpcb.naqi > 200 ? "Critical" : cpcb.naqi > 100 ? "High" : "Moderate",
      key_precaution: isHi
        ? "बेडरूम के दरवाज़े सील रखें और घर के अंदर अगरबत्ती/कॉइल बंद रखें; सांस की तकलीफ होने पर तुरंत डॉक्टर से सलाह लें।"
        : "Stay indoors during peak inversion with wet-mopped floors and zero indoor smoke; consult a physician for any acute symptoms.",
    });
  }
  risk_summary_by_member.push({
    member_type: isHi ? "दैनिक यात्री (कम्यूटर)" : isMr ? "दररोज प्रवास करणारे" : `Daily Commuter (${commuteMode.replace("_", " ")})`,
    risk_level: cpcb.naqi > 300 ? "High" : cpcb.naqi > 150 ? "Moderate" : "Low",
    key_precaution:
      commuteMode === "two_wheeler" || commuteMode === "walk"
        ? "Wear a snug N95/FFP2 mask on arterial roads and swap 2+ days/week to Metro or carpool."
        : "Keep cabin recirculation mode ON in traffic jams; shift errands to the midday clean window.",
  });

  const swapNote = `Saves ${impact.inhaledPm25SavedUg} µg/day inhaled PM2.5 (${impact.exposureReductionPct}% cut) & ${impact.monthlyCo2SavedKg} kg CO2/mo.`;

  const diurnal_schedule: AiPlanContent["diurnal_schedule"] = [
    {
      time_window: "Early Morning (6:00–9:00 AM)",
      air_status: `Peak Inversion (${peak.avgPm25} µg/m³)`,
      do_this: isHi
        ? "खिड़कियां बंद रखें, गीला पोंछा लगाएं और बच्चों को स्कूल वैन तक N95 पहनाएं।"
        : "Keep windows closed, wet-mop floors instead of dry sweeping, and pack fitted N95 masks for school runs.",
      avoid_this: "Avoid brisk morning walks, jogging, or opening balcony doors before 9:30 AM.",
      low_emission_swap: "Share school/office carpool or walk only after dispersion begins.",
      target_member: hasVulnerable ? "Children & Seniors" : "All Household Members",
      impact_why: `Peak boundary-layer trapping reaches ~${peak.avgPm25} µg/m³; staying indoors cuts active inhalation dose.`,
    },
    {
      time_window: "Late Morning (9:00–11:30 AM)",
      air_status: "Transition & Kitchen Prep",
      do_this: "Run kitchen exhaust + lid pots while cooking breakfast/lunch; let solar warming lift inversion.",
      avoid_this: "Do not light agarbatti, dhoop, or leave unvented oil tadka smoking.",
      low_emission_swap:
        homeEnv.cooking === "induction"
          ? "Continue induction cooking with lid covered."
          : "Shift 1+ daily meal to pressure cooker / induction to cut indoor NO2 & 0.45 kg CO2/day.",
      target_member: "Home & Kitchen",
      impact_why: "Halting indoor combustion prevents a +35 to +45 µg/m³ indoor PM2.5 spike.",
    },
    {
      time_window: `Midday Clean Window (${clean.startLabel}–${clean.endLabel})`,
      air_status: `Cleanest Hours (~${clean.avgPm25} µg/m³)`,
      do_this: isHi
        ? "केवल इसी समय 20 मिनट के लिए क्रॉस-वेंटिलेशन करें, बाज़ार के काम निपटाएं और हल्की सैर करें।"
        : `Open opposite windows for 20-minute cross-ventilation, complete errands, and schedule outdoor walks now.`,
      avoid_this: "Avoid leaving windows open past late afternoon when cooling resumes.",
      low_emission_swap: "Batch errands into one walking or Metro trip.",
      target_member: "Whole Family",
      impact_why: `Air is ${telemetry.diurnal.inversionDeltaPct}% cleaner (~${clean.avgPm25} µg/m³) than morning peak.`,
    },
    {
      time_window: "Evening Rush (4:00–8:00 PM)",
      air_status: "Traffic & Cooling Buildup",
      do_this: "Close balcony doors before 5:00 PM; use damp towel under drafty doors and turn on HEPA/DIY fan.",
      avoid_this: "Avoid open-air playground or roadside tea/commute exposure without N95.",
      low_emission_swap: "Switch cab/car trips to Metro or 3-person carpool; ask society gate traffic to turn off engines.",
      target_member: "Commuters & Kids",
      impact_why: swapNote,
    },
    {
      time_window: "Night (8:00 PM–6:00 AM)",
      air_status: "Nocturnal Inversion Lock",
      do_this: "Run bedroom purifier or DIY MERV-13 box fan; use mosquito nets instead of coils.",
      avoid_this: "Never burn mosquito coils, candles, or biomass near sleeping rooms.",
      low_emission_swap: "Enable Society Night Anti-Idling & zero leaf-burning watch.",
      target_member: "Sleeping Bedrooms",
      impact_why: `Estimated indoor PM2.5 drops from ${impact.indoorBaselineUg} to ${impact.indoorImprovedUg} µg/m³ with clean indoor habits.`,
    },
  ];

  return {
    headline_brief,
    risk_summary_by_member,
    diurnal_schedule,
    top_indoor_hacks: [
      {
        tier: "₹0 Free",
        title: "Wet pocha mopping + damp door gap seal",
        how_to: "Replace dry broom sweeping with damp mopping and seal balcony door bottoms during peak hours.",
        direct_impact: "Stops +25 µg/m³ dust resuspension and trims indoor infiltration.",
      },
      {
        tier: "DIY ₹500–₹2,500",
        title: "Box-fan MERV-13 / HEPA room scrubber",
        how_to: "Tape a MERV-13 or HEPA cartridge snugly onto the back of a standard table/box fan.",
        direct_impact: "Cuts bedroom PM2.5 by ~45% without expensive hardware.",
      },
      {
        tier: "Device / CADR",
        title: "Right-size HEPA CADR to 4.8 ACH",
        how_to: "Match purifier CADR to Room Volume (m³) × 4.8 so bedroom air turns over ~5 times/hour.",
        direct_impact: `Targets indoor PM2.5 near ${impact.indoorImprovedUg} µg/m³.`,
      },
    ],
    sustainable_swaps: [
      {
        swap_title: "Commute shift to Metro / Carpool + N95",
        personal_benefit: `Avoids ${impact.inhaledPm25SavedUg} µg/day PM2.5 (${impact.cigarettesAvoidedPerWeek} cig-eq/week) & saves ₹${impact.monthlyRupeesSaved}/mo.`,
        community_benefit: `Removes ${impact.monthlyCo2SavedKg} kg CO2 and ${impact.monthlyTailpipePmSavedG} g tailpipe PM per month.`,
      },
      {
        swap_title: "Clean cooking + zero indoor incense/coils",
        personal_benefit: `Drops indoor PM2.5 from ${impact.indoorBaselineUg} to ${impact.indoorImprovedUg} µg/m³ inside living rooms.`,
        community_benefit: "Eliminates household indoor-to-outdoor NO2 & smoke bleed across apartment shafts.",
      },
    ],
  };
}

export function buildDeterministicChatFallback(params: {
  question: string;
  telemetry: TelemetryPayload;
  impact: WhatIfImpactResult;
}): AiChatContent {
  const { telemetry, impact } = params;
  const clean = telemetry.diurnal.cleanDispersion;
  const peak = telemetry.diurnal.peakInversion;
  return {
    answer: `Based on live telemetry (${telemetry.current.cpcb.displayNaqi} CPCB NAQI — ${telemetry.current.cpcb.band}, PM2.5 ${telemetry.current.pm2_5} µg/m³), schedule outdoor movement inside the ${clean.startLabel}–${clean.endLabel} dispersion window (~${clean.avgPm25} µg/m³) rather than the ${peak.startLabel}–${peak.endLabel} peak (~${peak.avgPm25} µg/m³). With your active home & commute toggles, your indoor PM2.5 sits around ${impact.indoorImprovedUg} µg/m³ and daily inhaled PM2.5 drops by ${impact.exposureReductionPct}%.`,
    action_steps: [
      `Time outdoor activity & 20-minute cross-ventilation to ${clean.startLabel}–${clean.endLabel}.`,
      `Keep doors sealed with wet mopped floors during ${peak.startLabel}–${peak.endLabel}.`,
      "Use a fitted N95/FFP2 mask on main roads and consult a doctor for any breathing discomfort.",
    ],
    grounded_numbers_used: [
      `CPCB NAQI ${telemetry.current.cpcb.displayNaqi} (${telemetry.current.cpcb.band})`,
      `Clean Window ${clean.startLabel}–${clean.endLabel} (~${clean.avgPm25} µg/m³)`,
      `Exposure reduction ${impact.exposureReductionPct}% (${impact.inhaledPm25SavedUg} µg/day saved)`,
    ],
    medical_notice:
      "VayuShield provides environmental exposure guidance only; seek medical care for wheezing or acute respiratory distress.",
  };
}

export function buildDeterministicBulletinFallback(params: {
  cityName: string;
  societyName: string;
  telemetry: TelemetryPayload;
  lang: SupportedLang;
  activePledgeCount: number;
  householdsParticipating: number;
}): AiBulletinContent {
  const { cityName, societyName, telemetry, lang, activePledgeCount, householdsParticipating } = params;
  const clean = telemetry.diurnal.cleanDispersion;
  const peak = telemetry.diurnal.peakInversion;
  const cpcb = telemetry.current.cpcb;

  if (lang === "hi") {
    return {
      subject_title: `${societyName} — दैनिक वायु गुणवत्ता व स्वच्छ कदम बुलेटिन`,
      whatsapp_text: `*${societyName} (${cityName}) — आज का एयर एक्शन अलर्ट*\n• लाइव CPCB NAQI: *${cpcb.displayNaqi} (${cpcb.band})* | मुख्य प्रदूषक: ${cpcb.prominentPollutant}\n• सुरक्षित वेंटिलेशन समय: *${clean.startLabel} – ${clean.endLabel}* (~${clean.avgPm25} µg/m³)\n• सावधानी समय: *${peak.startLabel} – ${peak.endLabel}* (दरवाज़े बंद रखें)\n\n*सोसायटी के 3 सरल कदम (${householdsParticipating} परिवार / ${activePledgeCount} सक्रिय संकल्प):*\n1. मुख्य गेट पर पिकअप/कैब का इंजन बंद रखें।\n2. कॉरिडोर में सूखी झाड़ू की जगह गीला पोंछा या पानी का छिड़काव करें।\n3. सूखे पत्ते व कचरा बिल्कुल न जलाएं।`,
      notice_bullets: [
        `आज का CPCB NAQI: ${cpcb.displayNaqi} (${cpcb.band}) — वेंटिलेशन समय: ${clean.startLabel}–${clean.endLabel}`,
        "प्रवेश द्वार पर नो-आइडलिंग नियम व गीली सफाई अनिवार्य",
        `अब तक ${activePledgeCount} सामुदायिक संकल्प (${householdsParticipating} फ्लैट्स) सक्रिय`,
      ],
    };
  }

  return {
    subject_title: `${societyName} — Daily Air Action & RWA Advisory`,
    whatsapp_text: `*${societyName} (${cityName}) — Today's Smog Action Bulletin*\n• Live CPCB NAQI: *${cpcb.displayNaqi} (${cpcb.band})* | Prominent: ${cpcb.prominentPollutant} (${cpcb.whoPm25Multiple}× WHO)\n• Best Cross-Ventilation & Walk Window: *${clean.startLabel} – ${clean.endLabel}* (~${clean.avgPm25} µg/m³)\n• Peak Smog Lock Hours: *${peak.startLabel} – ${peak.endLabel}* (~${peak.avgPm25} µg/m³)\n\n*Collective RWA Protocol (${householdsParticipating} flats | ${activePledgeCount} active pledges):*\n1. Gate Anti-Idling: Switch off engines during cab/delivery waits.\n2. Wet-Only Sweeping: Sprinkle water or damp-mop corridors (no dry broom dust).\n3. Zero Leaf/Waste Burning: Compost garden waste strictly.`,
    notice_bullets: [
      `Live CPCB NAQI ${cpcb.displayNaqi} (${cpcb.band}) — open windows only ${clean.startLabel}–${clean.endLabel}`,
      "Enforce zero gate idling & wet-only corridor sweeping across towers",
      `${activePledgeCount} neighborhood pledges logged (${householdsParticipating} participating flats)`,
    ],
  };
}
