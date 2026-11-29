import type {
  AiBulletinContent,
  AiChatContent,
  AiPlanContent,
  CommuteMode,
  HomeEnv,
  HouseholdActionInput,
  HouseholdMembers,
  PledgeType,
  SupportedLang,
  TelemetryPayload,
  WhatIfImpactResult,
  WhatIfSimState,
} from "@vayushield/shared";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, "") || "";

export interface ClientProfileState {
  id?: string;
  city_name: string;
  locality: string;
  lat: number;
  lon: number;
  members: HouseholdMembers;
  commute_mode: CommuteMode;
  commute_km_daily: number;
  home_env: HomeEnv;
  preferred_lang: SupportedLang;
}

export interface GeocodeSuggestion {
  id: number;
  name: string;
  label: string;
  lat: number;
  lon: number;
  countryCode: string;
  state: string;
}

export interface PlanResponseData {
  plan: AiPlanContent;
  source: "gemini" | "cache" | "deterministic_fallback";
  modelUsed: string;
  impact: WhatIfImpactResult;
}

export interface ChatResponseData {
  reply: AiChatContent;
  source: "gemini" | "deterministic_fallback";
  modelUsed: string;
}

export interface CommunityPledgeRow {
  id: string;
  city_name: string;
  society_name: string;
  pledge_type: PledgeType;
  households_count: number;
  est_co2_saved_kg_month: number;
  est_pm_saved_g_month: number;
  created_at: number;
}

export interface CommunityPledgesData {
  cityFilter: string;
  totals: {
    pledgeCount: number;
    totalHouseholds: number;
    totalCo2KgMonth: number;
    totalPmGMonth: number;
  };
  pledges: CommunityPledgeRow[];
}

export interface BulletinResponseData {
  bulletin: AiBulletinContent;
  source: "gemini" | "deterministic_fallback";
  modelUsed: string;
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });

  const json = (await res.json()) as { ok: boolean; data?: T; error?: string };
  if (!res.ok || !json.ok || json.data === undefined) {
    throw new Error(json.error || `Request failed (${res.status})`);
  }
  return json.data;
}

export function fetchGeocode(query: string): Promise<GeocodeSuggestion[]> {
  return apiRequest<GeocodeSuggestion[]>(`/api/v1/geocode?q=${encodeURIComponent(query)}`);
}

export function fetchTelemetry(lat: number, lon: number, label: string): Promise<TelemetryPayload> {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    label,
  });
  return apiRequest<TelemetryPayload>(`/api/v1/telemetry?${params.toString()}`);
}

export function saveHouseholdProfile(params: {
  profile: ClientProfileState;
  actions: HouseholdActionInput[];
  writeToken?: string;
}): Promise<{ profile: ClientProfileState & { id: string; actions: HouseholdActionInput[] }; writeToken?: string }> {
  return apiRequest("/api/v1/profile", {
    method: "PUT",
    headers: params.writeToken ? { "X-Profile-Token": params.writeToken } : undefined,
    body: JSON.stringify({
      ...(params.profile.id ? { id: params.profile.id } : {}),
      city_name: params.profile.city_name,
      locality: params.profile.locality,
      lat: params.profile.lat,
      lon: params.profile.lon,
      members: params.profile.members,
      commute_mode: params.profile.commute_mode,
      commute_km_daily: params.profile.commute_km_daily,
      home_env: params.profile.home_env,
      preferred_lang: params.profile.preferred_lang,
      actions: params.actions,
    }),
  });
}

export function fetchHouseholdProfile(
  id: string
): Promise<{ profile: ClientProfileState & { id: string; actions: HouseholdActionInput[] } }> {
  return apiRequest(`/api/v1/profile/${encodeURIComponent(id)}`);
}

export function deleteHouseholdProfile(id: string, writeToken: string): Promise<{ deleted: boolean }> {
  return apiRequest(`/api/v1/profile/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "X-Profile-Token": writeToken },
  });
}

export function generateRoutinePlan(params: {
  profile: ClientProfileState;
  activeActionCodes: string[];
  simState: WhatIfSimState;
  forceRefresh?: boolean;
}): Promise<PlanResponseData> {
  return apiRequest<PlanResponseData>("/api/v1/plan/generate", {
    method: "POST",
    body: JSON.stringify({
      lat: params.profile.lat,
      lon: params.profile.lon,
      city_name: params.profile.city_name,
      locality: params.profile.locality,
      members: params.profile.members,
      commute_mode: params.profile.commute_mode,
      commute_km_daily: params.profile.commute_km_daily,
      home_env: params.profile.home_env,
      preferred_lang: params.profile.preferred_lang,
      active_action_codes: params.activeActionCodes,
      sim_state: params.simState,
      force_refresh: Boolean(params.forceRefresh),
    }),
  });
}

export function askVayuShieldChat(params: {
  question: string;
  profile: ClientProfileState;
  activeActionCodes: string[];
  simState: WhatIfSimState;
}): Promise<ChatResponseData> {
  return apiRequest<ChatResponseData>("/api/v1/chat", {
    method: "POST",
    body: JSON.stringify({
      question: params.question,
      lat: params.profile.lat,
      lon: params.profile.lon,
      city_name: params.profile.city_name,
      preferred_lang: params.profile.preferred_lang,
      members: params.profile.members,
      commute_mode: params.profile.commute_mode,
      commute_km_daily: params.profile.commute_km_daily,
      home_env: params.profile.home_env,
      active_action_codes: params.activeActionCodes,
      sim_state: params.simState,
    }),
  });
}

export function fetchCommunityPledges(city?: string): Promise<CommunityPledgesData> {
  const qs = city ? `?city=${encodeURIComponent(city)}` : "";
  return apiRequest<CommunityPledgesData>(`/api/v1/community/pledges${qs}`);
}

export function submitCommunityPledge(params: {
  city_name: string;
  society_name: string;
  pledge_type: PledgeType;
  households_count: number;
}): Promise<CommunityPledgeRow> {
  return apiRequest<CommunityPledgeRow>("/api/v1/community/pledges", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export function generateRwaBulletin(params: {
  city_name: string;
  society_name: string;
  lat: number;
  lon: number;
  preferred_lang: SupportedLang;
  active_pledge_count: number;
  households_participating: number;
}): Promise<BulletinResponseData> {
  return apiRequest<BulletinResponseData>("/api/v1/community/bulletin", {
    method: "POST",
    body: JSON.stringify(params),
  });
}
