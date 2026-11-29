import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, CalendarClock, FlaskConical, Users } from "lucide-react";
import {
  calculateWhatIfImpact,
  CITY_HOTSPOTS,
  IAQ_HACK_CATALOG,
  type HouseholdActionInput,
  type SupportedLang,
  type TelemetryPayload,
  type WhatIfSimState,
} from "@vayushield/shared";
import {
  deleteHouseholdProfile,
  fetchCommunityPledges,
  fetchHouseholdProfile,
  fetchTelemetry,
  generateRoutinePlan,
  saveHouseholdProfile,
  type ClientProfileState,
  type CommunityPledgesData,
  type PlanResponseData,
} from "./lib/api";
import { UI_COPY } from "./lib/aqi-theme";
import { TopBar } from "./components/TopBar";
import { HouseholdDrawer } from "./components/HouseholdDrawer";
import { SmogPulseTab } from "./components/SmogPulseTab";
import { FamilyRoutineTab } from "./components/FamilyRoutineTab";
import { IndoorWhatIfTab } from "./components/IndoorWhatIfTab";
import { CommunityHubTab } from "./components/CommunityHubTab";

type ActiveTab = "pulse" | "routine" | "lab" | "community";

const STORAGE_KEYS = {
  profile: "vayushield:profile:v1",
  actions: "vayushield:actions:v1",
  sim: "vayushield:sim:v1",
  writeToken: "vayushield:writeToken:v1",
  theme: "vayushield:theme:v1",
};

const DEFAULT_PROFILE: ClientProfileState = {
  city_name: CITY_HOTSPOTS[0]!.cityName,
  locality: CITY_HOTSPOTS[0]!.locality,
  lat: CITY_HOTSPOTS[0]!.lat,
  lon: CITY_HOTSPOTS[0]!.lon,
  members: {
    toddlers: 1,
    adults: 2,
    seniors: 1,
    pregnant: false,
    sensitive_conditions: ["asthma"],
  },
  commute_mode: "two_wheeler",
  commute_km_daily: 16,
  home_env: {
    floor_level: "mid_rise",
    sealing: "standard",
    cooking: "lpg_no_chimney",
    purifier: "none",
    incense: true,
    coils: false,
    candles: false,
    room_length_ft: 14,
    room_width_ft: 12,
    room_height_ft: 10,
  },
  preferred_lang: "en",
};

const DEFAULT_SIM: WhatIfSimState = {
  commuteSwapDays: 3,
  commuteTargetMode: "transit",
  shiftRoutineToCleanWindow: true,
  eliminateIndoorSmoke: true,
  inductionSwapMealsPerDay: 1,
  wearN95Mask: true,
};

function readStorageJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("pulse");
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    localStorage.getItem(STORAGE_KEYS.theme) === "dark" ? "dark" : "light"
  );
  const [profile, setProfile] = useState<ClientProfileState>(() =>
    readStorageJson<ClientProfileState>(STORAGE_KEYS.profile, DEFAULT_PROFILE)
  );
  const [writeToken, setWriteToken] = useState<string | undefined>(
    () => localStorage.getItem(STORAGE_KEYS.writeToken) || undefined
  );
  const [activeActions, setActiveActions] = useState<string[]>(() =>
    readStorageJson<string[]>(STORAGE_KEYS.actions, ["wet_mop", "exhaust_lid_tadka"])
  );
  const [simState, setSimState] = useState<WhatIfSimState>(() =>
    readStorageJson<WhatIfSimState>(STORAGE_KEYS.sim, DEFAULT_SIM)
  );

  const [telemetry, setTelemetry] = useState<TelemetryPayload | null>(null);
  const [telemetryLoading, setTelemetryLoading] = useState(true);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);

  const [planData, setPlanData] = useState<PlanResponseData | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  const [pledgesData, setPledgesData] = useState<CommunityPledgesData | null>(null);
  const [pledgesLoading, setPledgesLoading] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Sync theme & document language to <html>
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(STORAGE_KEYS.theme, theme);
  }, [theme]);

  useEffect(() => {
    const htmlLang =
      profile.preferred_lang === "hinglish" ? "en-IN" : profile.preferred_lang;
    document.documentElement.setAttribute("lang", htmlLang);
  }, [profile.preferred_lang]);

  // Persist local preferences safely
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
  }, [profile]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.actions, JSON.stringify(activeActions));
  }, [activeActions]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.sim, JSON.stringify(simState));
  }, [simState]);

  // Hydrate from URL fragment #sync=<id>:<token> (never sent in HTTP logs)
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith("#sync=")) return;
    const rawSync = decodeURIComponent(hash.slice("#sync=".length));
    const [syncId, syncToken] = rawSync.split(":");
    if (!syncId) return;

    fetchHouseholdProfile(syncId)
      .then((res) => {
        setProfile(res.profile);
        setActiveActions(
          res.profile.actions.filter((a) => a.is_active).map((a) => a.action_code)
        );
        if (syncToken) {
          setWriteToken(syncToken);
          localStorage.setItem(STORAGE_KEYS.writeToken, syncToken);
        }
        window.history.replaceState(null, "", window.location.pathname);
      })
      .catch(() => {
        // Ignore stale sync links gracefully
      });
  }, []);

  const loadTelemetry = useCallback(async () => {
    setTelemetryLoading(true);
    setTelemetryError(null);
    try {
      const data = await fetchTelemetry(profile.lat, profile.lon, profile.city_name);
      setTelemetry(data);
    } catch (err) {
      setTelemetryError(err instanceof Error ? err.message : "Failed to fetch live telemetry");
    } finally {
      setTelemetryLoading(false);
    }
  }, [profile.lat, profile.lon, profile.city_name]);

  useEffect(() => {
    void loadTelemetry();
  }, [loadTelemetry]);

  const loadPlan = useCallback(
    async (forceRefresh = false) => {
      setPlanLoading(true);
      setPlanError(null);
      try {
        const res = await generateRoutinePlan({
          profile,
          activeActionCodes: activeActions,
          simState,
          forceRefresh,
        });
        setPlanData(res);
      } catch (err) {
        setPlanError(err instanceof Error ? err.message : "Could not generate plan");
      } finally {
        setPlanLoading(false);
      }
    },
    [profile, activeActions, simState]
  );

  // Automatically fetch routine plan when telemetry updates or user opens Routine tab
  useEffect(() => {
    if (activeTab === "routine" && !planData && !planLoading) {
      void loadPlan(false);
    }
  }, [activeTab, planData, planLoading, loadPlan]);

  const loadPledges = useCallback(async (cityFilter?: string) => {
    setPledgesLoading(true);
    try {
      const res = await fetchCommunityPledges(cityFilter);
      setPledgesData(res);
    } catch {
      // Non-blocking error; board shows retry button
    } finally {
      setPledgesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "community" && !pledgesData) {
      void loadPledges();
    }
  }, [activeTab, pledgesData, loadPledges]);

  // 0ms client-side deterministic physics calculation synced with server rules
  const impact = useMemo(() => {
    if (!telemetry) return null;
    return calculateWhatIfImpact({
      outdoorPm25: telemetry.current.pm2_5,
      peakWindowPm25: telemetry.diurnal.peakInversion.avgPm25,
      cleanWindowPm25: telemetry.diurnal.cleanDispersion.avgPm25,
      commuteMode: profile.commute_mode,
      commuteKmDaily: profile.commute_km_daily,
      homeEnv: profile.home_env,
      activeActionCodes: activeActions,
      simState,
    });
  }, [telemetry, profile.commute_mode, profile.commute_km_daily, profile.home_env, activeActions, simState]);

  function buildActionsPayload(codes: string[]): HouseholdActionInput[] {
    return IAQ_HACK_CATALOG.map((item) => ({
      action_code: item.code,
      category: item.category,
      is_active: codes.includes(item.code),
      est_pm25_saved_ug: codes.includes(item.code) ? 25 : 0,
      est_co2_saved_kg_week: 0,
    }));
  }

  async function handleSaveProfile(nextProfile: ClientProfileState) {
    setIsSavingProfile(true);
    try {
      const saved = await saveHouseholdProfile({
        profile: nextProfile,
        actions: buildActionsPayload(activeActions),
        writeToken,
      });
      setProfile(saved.profile);
      if (saved.writeToken) {
        setWriteToken(saved.writeToken);
        localStorage.setItem(STORAGE_KEYS.writeToken, saved.writeToken);
      }
      setPlanData(null); // Trigger fresh plan on next routine view
      if (activeTab === "routine") {
        void loadPlan(true);
      }
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handleDeleteProfile() {
    if (!profile.id || !writeToken) return;
    await deleteHouseholdProfile(profile.id, writeToken);
    localStorage.removeItem(STORAGE_KEYS.writeToken);
    setWriteToken(undefined);
    setProfile((prev) => ({ ...prev, id: undefined }));
    setDrawerOpen(false);
  }

  function handleToggleAction(code: string) {
    setActiveActions((prev) => {
      const next = prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code];
      if (profile.id && writeToken) {
        void saveHouseholdProfile({
          profile,
          actions: buildActionsPayload(next),
          writeToken,
        }).catch(() => {});
      }
      return next;
    });
  }

  const copy = UI_COPY[profile.preferred_lang];

  const tabs: { id: ActiveTab; label: string; icon: typeof Activity }[] = [
    { id: "pulse", label: copy.tabs.pulse, icon: Activity },
    { id: "routine", label: copy.tabs.routine, icon: CalendarClock },
    { id: "lab", label: copy.tabs.lab, icon: FlaskConical },
    { id: "community", label: copy.tabs.community, icon: Users },
  ];

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <TopBar
        profile={profile}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
        onChangeLang={(lang: SupportedLang) => {
          setProfile((prev) => ({ ...prev, preferred_lang: lang }));
          setPlanData(null);
        }}
        onSelectLocation={(loc) => {
          setProfile((prev) => ({
            ...prev,
            city_name: loc.city_name,
            locality: loc.locality,
            lat: loc.lat,
            lon: loc.lon,
          }));
          setPlanData(null);
        }}
        onOpenProfileDrawer={() => setDrawerOpen(true)}
        isLoadingTelemetry={telemetryLoading}
      />

      {/* Primary 4-Tab Navigation */}
      <nav
        aria-label="Primary sections"
        className="no-print border-b border-line bg-rail"
      >
        <div
          className="mx-auto grid max-w-7xl grid-cols-2 gap-1.5 px-4 py-2 sm:flex sm:flex-wrap sm:gap-1.5 sm:px-6"
          role="tablist"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors sm:justify-start sm:px-4 sm:text-sm ${
                  selected
                    ? "bg-surface text-ink shadow-xs border border-line"
                    : "text-ink-muted hover:bg-surface/60 hover:text-ink"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${selected ? "text-accent" : ""}`}
                  aria-hidden="true"
                />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <main id="main-content" className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === "pulse" && (
          <SmogPulseTab
            telemetry={telemetry}
            impact={impact}
            isLoading={telemetryLoading}
            error={telemetryError}
            onRetry={() => void loadTelemetry()}
            onGoToRoutine={() => setActiveTab("routine")}
            onGoToLab={() => setActiveTab("lab")}
          />
        )}

        {activeTab === "routine" && (
          <FamilyRoutineTab
            profile={profile}
            telemetry={telemetry}
            planData={planData}
            isGenerating={planLoading}
            error={planError}
            activeActionCodes={activeActions}
            simState={simState}
            onRegenerate={() => void loadPlan(true)}
          />
        )}

        {activeTab === "lab" && (
          <IndoorWhatIfTab
            profile={profile}
            telemetry={telemetry}
            activeActionCodes={activeActions}
            simState={simState}
            impact={impact}
            onToggleAction={handleToggleAction}
            onUpdateDimensions={({ length, width, height }) =>
              setProfile((prev) => ({
                ...prev,
                home_env: {
                  ...prev.home_env,
                  room_length_ft: Math.max(4, Math.min(100, length)),
                  room_width_ft: Math.max(4, Math.min(100, width)),
                  room_height_ft: Math.max(6, Math.min(30, height)),
                },
              }))
            }
            onChangeSim={setSimState}
          />
        )}

        {activeTab === "community" && (
          <CommunityHubTab
            profile={profile}
            telemetry={telemetry}
            impact={impact}
            pledgesData={pledgesData}
            isLoadingPledges={pledgesLoading}
            onRefreshPledges={loadPledges}
          />
        )}
      </main>

      <footer className="no-print border-t border-line bg-surface py-5 text-xs text-ink-muted">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6">
          <p>
            VayuShield · Live atmospheric telemetry from Open-Meteo · Official CPCB Indian NAQI &amp; WHO 24h benchmarks.
          </p>
          <p>
            Environmental mitigation guidance only; consult a physician for acute respiratory distress.
          </p>
        </div>
      </footer>

      <HouseholdDrawer
        open={drawerOpen}
        profile={profile}
        savedId={profile.id}
        writeToken={writeToken}
        isSaving={isSavingProfile}
        onClose={() => setDrawerOpen(false)}
        onSave={handleSaveProfile}
        onDeleteAccount={handleDeleteProfile}
      />
    </div>
  );
}
