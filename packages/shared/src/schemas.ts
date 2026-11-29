import { z } from "zod";

export const SupportedLangSchema = z.enum(["en", "hi", "mr", "hinglish"]);
export type SupportedLang = z.infer<typeof SupportedLangSchema>;

export const CommuteModeSchema = z.enum([
  "car",
  "two_wheeler",
  "cab",
  "transit",
  "walk",
  "wfh",
]);
export type CommuteMode = z.infer<typeof CommuteModeSchema>;

export const FloorLevelSchema = z.enum(["ground_low", "mid_rise", "high_rise"]);
export type FloorLevel = z.infer<typeof FloorLevelSchema>;

export const SealingQualitySchema = z.enum(["drafty", "standard", "sealed"]);
export type SealingQuality = z.infer<typeof SealingQualitySchema>;

export const CookingSetupSchema = z.enum([
  "lpg_no_chimney",
  "lpg_chimney",
  "induction",
  "biomass",
]);
export type CookingSetup = z.infer<typeof CookingSetupSchema>;

export const PurifierOwnedSchema = z.enum(["none", "single_room", "multi_room"]);
export type PurifierOwned = z.infer<typeof PurifierOwnedSchema>;

export const SensitiveConditionSchema = z.enum([
  "asthma",
  "copd",
  "cardiac",
  "allergy",
]);
export type SensitiveCondition = z.infer<typeof SensitiveConditionSchema>;

export const HouseholdMembersSchema = z
  .object({
    toddlers: z.number().int().min(0).max(10).default(0),
    adults: z.number().int().min(1).max(15).default(2),
    seniors: z.number().int().min(0).max(10).default(0),
    pregnant: z.boolean().default(false),
    sensitive_conditions: z.array(SensitiveConditionSchema).max(4).default([]),
  })
  .strict();
export type HouseholdMembers = z.infer<typeof HouseholdMembersSchema>;

export const HomeEnvSchema = z
  .object({
    floor_level: FloorLevelSchema.default("mid_rise"),
    sealing: SealingQualitySchema.default("standard"),
    cooking: CookingSetupSchema.default("lpg_no_chimney"),
    purifier: PurifierOwnedSchema.default("none"),
    incense: z.boolean().default(true),
    coils: z.boolean().default(false),
    candles: z.boolean().default(false),
    room_length_ft: z.number().finite().min(4).max(100).default(14),
    room_width_ft: z.number().finite().min(4).max(100).default(12),
    room_height_ft: z.number().finite().min(6).max(30).default(10),
  })
  .strict();
export type HomeEnv = z.infer<typeof HomeEnvSchema>;

export const HouseholdActionInputSchema = z
  .object({
    action_code: z
      .string()
      .trim()
      .min(2)
      .max(64)
      .regex(/^[a-z0-9_]+$/),
    category: z.enum(["iaq_free", "iaq_diy", "commute", "cooking", "mask"]),
    is_active: z.boolean(),
    est_pm25_saved_ug: z.number().finite().min(0).max(50000).default(0),
    est_co2_saved_kg_week: z.number().finite().min(0).max(5000).default(0),
  })
  .strict();
export type HouseholdActionInput = z.infer<typeof HouseholdActionInputSchema>;

export const HouseholdProfileInputSchema = z
  .object({
    id: z.string().uuid().optional(),
    city_name: z.string().trim().min(1).max(80),
    locality: z.string().trim().max(120).optional().default(""),
    lat: z.number().finite().min(-90).max(90),
    lon: z.number().finite().min(-180).max(180),
    members: HouseholdMembersSchema,
    commute_mode: CommuteModeSchema,
    commute_km_daily: z.number().finite().min(0).max(200),
    home_env: HomeEnvSchema,
    preferred_lang: SupportedLangSchema.default("en"),
    actions: z.array(HouseholdActionInputSchema).max(32).optional(),
  })
  .strict();
export type HouseholdProfileInput = z.infer<typeof HouseholdProfileInputSchema>;

export const WhatIfSimStateSchema = z
  .object({
    commuteSwapDays: z.number().int().min(0).max(7).default(3),
    commuteTargetMode: z.enum(["transit", "carpool", "ev", "walk"]).default("transit"),
    shiftRoutineToCleanWindow: z.boolean().default(true),
    eliminateIndoorSmoke: z.boolean().default(true),
    inductionSwapMealsPerDay: z.number().int().min(0).max(3).default(1),
    wearN95Mask: z.boolean().default(true),
  })
  .strict();
export type WhatIfSimState = z.infer<typeof WhatIfSimStateSchema>;

export const CpcbBandNameSchema = z.enum([
  "Good",
  "Satisfactory",
  "Moderate",
  "Poor",
  "Very Poor",
  "Severe",
]);
export type CpcbBandName = z.infer<typeof CpcbBandNameSchema>;

export interface PollutantReadings {
  pm2_5: number;
  pm10: number;
  nitrogen_dioxide: number;
  sulphur_dioxide: number;
  carbon_monoxide: number; // Open-Meteo ug/m3
  ozone: number;
  dust?: number;
  us_aqi?: number;
}

export interface HourlyPoint {
  time: string;
  hourLabel: string;
  localHour: number;
  pm2_5: number;
  pm10: number;
  nitrogen_dioxide: number;
  sulphur_dioxide: number;
  carbon_monoxide: number;
  ozone: number;
  dust: number;
  us_aqi: number;
  naqi: number;
  band: CpcbBandName;
}

export interface DiurnalWindow {
  startTime: string;
  endTime: string;
  startLabel: string;
  endLabel: string;
  avgPm25: number;
  avgNaqi: number;
  band: CpcbBandName;
}

export interface CpcbNaqiResult {
  naqi: number;
  displayNaqi: string;
  isCapped: boolean;
  band: CpcbBandName;
  prominentPollutant: "PM2.5" | "PM10" | "NO2" | "SO2" | "CO" | "O3";
  subIndices: Record<"PM2.5" | "PM10" | "NO2" | "SO2" | "CO" | "O3", number>;
  whoPm25Multiple: number;
  whoPm10Multiple: number;
  whoNo2Multiple: number;
}

export interface TelemetryPayload {
  gridKey: string;
  locationLabel: string;
  timezone: string;
  fetchedAt: string;
  cacheHit: boolean;
  current: PollutantReadings & {
    time: string;
    cpcb: CpcbNaqiResult;
  };
  diurnal: {
    peakInversion: DiurnalWindow;
    cleanDispersion: DiurnalWindow;
    inversionDeltaPct: number;
  };
  hourly: HourlyPoint[];
}

export const AiPlanResponseSchema = z
  .object({
    headline_brief: z.string().min(10).max(500),
    risk_summary_by_member: z
      .array(
        z.object({
          member_type: z.string().min(2).max(80),
          risk_level: z.enum(["Low", "Moderate", "High", "Critical"]),
          key_precaution: z.string().min(8).max(320),
        })
      )
      .min(1)
      .max(6),
    diurnal_schedule: z
      .array(
        z.object({
          time_window: z.string().min(3).max(80),
          air_status: z.string().min(2).max(80),
          do_this: z.string().min(8).max(320),
          avoid_this: z.string().min(8).max(320),
          low_emission_swap: z.string().min(6).max(240),
          target_member: z.string().min(2).max(80),
          impact_why: z.string().min(8).max(360),
        })
      )
      .length(5),
    top_indoor_hacks: z
      .array(
        z.object({
          tier: z.enum(["₹0 Free", "DIY ₹500–₹2,500", "Device / CADR"]),
          title: z.string().min(4).max(120),
          how_to: z.string().min(8).max(300),
          direct_impact: z.string().min(6).max(200),
        })
      )
      .min(2)
      .max(5),
    sustainable_swaps: z
      .array(
        z.object({
          swap_title: z.string().min(4).max(120),
          personal_benefit: z.string().min(6).max(240),
          community_benefit: z.string().min(6).max(240),
        })
      )
      .min(2)
      .max(4),
  })
  .strict();
export type AiPlanContent = z.infer<typeof AiPlanResponseSchema>;

export const PlanGenerateRequestSchema = z
  .object({
    lat: z.number().finite().min(-90).max(90),
    lon: z.number().finite().min(-180).max(180),
    city_name: z.string().trim().min(1).max(80),
    locality: z.string().trim().max(120).optional().default(""),
    members: HouseholdMembersSchema,
    commute_mode: CommuteModeSchema,
    commute_km_daily: z.number().finite().min(0).max(200),
    home_env: HomeEnvSchema,
    preferred_lang: SupportedLangSchema.default("en"),
    active_action_codes: z.array(z.string().max(64)).max(32).default([]),
    sim_state: WhatIfSimStateSchema.optional(),
    force_refresh: z.boolean().optional().default(false),
  })
  .strict();
export type PlanGenerateRequest = z.infer<typeof PlanGenerateRequestSchema>;

export const ChatRequestSchema = z
  .object({
    question: z.string().trim().min(3).max(500),
    lat: z.number().finite().min(-90).max(90),
    lon: z.number().finite().min(-180).max(180),
    city_name: z.string().trim().min(1).max(80),
    preferred_lang: SupportedLangSchema.default("en"),
    members: HouseholdMembersSchema,
    commute_mode: CommuteModeSchema,
    commute_km_daily: z.number().finite().min(0).max(200),
    home_env: HomeEnvSchema,
    active_action_codes: z.array(z.string().max(64)).max(32).default([]),
    sim_state: WhatIfSimStateSchema.optional(),
  })
  .strict();
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export const AiChatResponseSchema = z
  .object({
    answer: z.string().min(10).max(1200),
    action_steps: z.array(z.string().min(4).max(240)).min(1).max(4),
    grounded_numbers_used: z.array(z.string().max(120)).max(6),
    medical_notice: z.string().max(260).optional(),
  })
  .strict();
export type AiChatContent = z.infer<typeof AiChatResponseSchema>;

export const PledgeTypeSchema = z.enum([
  "no_leaf_burn",
  "gate_anti_idling",
  "carpool",
  "wet_sweep",
  "clean_festival",
]);
export type PledgeType = z.infer<typeof PledgeTypeSchema>;

export const CommunityPledgeCreateSchema = z
  .object({
    city_name: z.string().trim().min(2).max(80),
    society_name: z.string().trim().min(3).max(100),
    pledge_type: PledgeTypeSchema,
    households_count: z.number().int().min(1).max(2000).default(1),
  })
  .strict();
export type CommunityPledgeCreate = z.infer<typeof CommunityPledgeCreateSchema>;

export const CommunityBulletinRequestSchema = z
  .object({
    city_name: z.string().trim().min(2).max(80),
    society_name: z.string().trim().min(2).max(100),
    lat: z.number().finite().min(-90).max(90),
    lon: z.number().finite().min(-180).max(180),
    preferred_lang: SupportedLangSchema.default("en"),
    active_pledge_count: z.number().int().min(0).max(100000).default(0),
    households_participating: z.number().int().min(1).max(50000).default(50),
  })
  .strict();
export type CommunityBulletinRequest = z.infer<typeof CommunityBulletinRequestSchema>;

export const AiBulletinResponseSchema = z
  .object({
    subject_title: z.string().min(6).max(140),
    whatsapp_text: z.string().min(40).max(1500),
    notice_bullets: z.array(z.string().min(6).max(220)).min(3).max(5),
  })
  .strict();
export type AiBulletinContent = z.infer<typeof AiBulletinResponseSchema>;
