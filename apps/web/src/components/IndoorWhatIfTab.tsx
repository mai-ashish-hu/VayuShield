import {
  Activity,
  Calculator,
  Check,
  Cigarette,
  CloudOff,
  Home,
  IndianRupee,
  ShieldCheck,
  Sliders,
} from "lucide-react";
import {
  calculateIndoorAirQuality,
  calculateRequiredCadr,
  IAQ_HACK_CATALOG,
  type TelemetryPayload,
  type WhatIfImpactResult,
  type WhatIfSimState,
} from "@vayushield/shared";
import type { ClientProfileState } from "../lib/api";

interface IndoorWhatIfTabProps {
  profile: ClientProfileState;
  telemetry: TelemetryPayload | null;
  activeActionCodes: string[];
  simState: WhatIfSimState;
  impact: WhatIfImpactResult | null;
  onToggleAction: (code: string) => void;
  onUpdateDimensions: (dims: { length: number; width: number; height: number }) => void;
  onChangeSim: (next: WhatIfSimState) => void;
}

export function IndoorWhatIfTab({
  profile,
  telemetry,
  activeActionCodes,
  simState,
  impact,
  onToggleAction,
  onUpdateDimensions,
  onChangeSim,
}: IndoorWhatIfTabProps) {
  const outdoorPm25 = telemetry?.current.pm2_5 ?? 120;
  const iaq = calculateIndoorAirQuality(outdoorPm25, profile.home_env, activeActionCodes);
  const cadr = calculateRequiredCadr(
    profile.home_env.room_length_ft,
    profile.home_env.room_width_ft,
    profile.home_env.room_height_ft
  );

  const freeHacks = IAQ_HACK_CATALOG.filter((h) => h.category === "iaq_free");
  const diyHacks = IAQ_HACK_CATALOG.filter((h) => h.category === "iaq_diy");

  const outdoorPct = Math.min(100, Math.round((outdoorPm25 / 300) * 100));
  const indoorPct = Math.min(100, Math.round((iaq.currentIndoorPm25 / 300) * 100));

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* LEFT: Room-by-Room IAQ Audit & CADR Sizing */}
      <section className="space-y-5 lg:col-span-6" aria-label="Indoor Air Quality Audit and Hacks">
        {/* Live Indoor vs Outdoor Gauge */}
        <div className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Home className="h-5 w-5 text-accent" aria-hidden="true" />
              <h2 className="text-lg font-bold text-ink">Live Indoor vs. Outdoor PM2.5 Audit</h2>
            </div>
            <span className="tabular-data rounded-lg bg-accent-soft px-2.5 py-1 text-xs font-bold text-ink">
              -{iaq.reductionPct}% Indoor Load
            </span>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs font-medium text-ink-muted">
                <span className="min-w-0">Outdoor Ambient ({profile.city_name})</span>
                <span className="tabular-data shrink-0 font-bold text-ink">{outdoorPm25} µg/m³</span>
              </div>
              <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-surface-subtle">
                <div
                  className="h-full rounded-full bg-red-600 transition-all duration-200"
                  style={{ width: `${Math.max(4, outdoorPct)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs font-medium text-ink-muted">
                <span className="min-w-0">
                  Estimated Living Room (Infiltration {iaq.infiltrationFactor} · Filter{" "}
                  {Math.round(iaq.filtrationEfficiency * 100)}%)
                </span>
                <span className="tabular-data shrink-0 font-bold text-accent">
                  {iaq.currentIndoorPm25} µg/m³ ({iaq.whoMultiple}× WHO)
                </span>
              </div>
              <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-surface-subtle">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-200"
                  style={{ width: `${Math.max(3, indoorPct)}%` }}
                />
              </div>
            </div>
          </div>

          <p className="mt-3 text-xs text-ink-muted">
            Baseline unmitigated indoor estimate: <strong className="tabular-data text-ink">{iaq.baselineIndoorPm25} µg/m³</strong>. Check hacks below for instant 0ms updates.
          </p>
        </div>

        {/* Budget-Tiered Action Checklists */}
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
          <h3 className="text-base font-bold text-ink">₹0 Zero-Cost Behavioral Hacks</h3>
          <div className="space-y-2">
            {freeHacks.map((hack) => {
              const checked = activeActionCodes.includes(hack.code);
              return (
                <button
                  key={hack.code}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => onToggleAction(hack.code)}
                  className={`flex w-full cursor-pointer items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                    checked
                      ? "border-accent bg-accent-soft/50"
                      : "border-line bg-canvas hover:bg-surface-subtle"
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                      checked
                        ? "border-accent bg-accent text-accent-ink"
                        : "border-line bg-surface"
                    }`}
                  >
                    {checked && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  </span>
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="text-sm font-semibold text-ink">{hack.title}</span>
                      <span className="rounded bg-surface px-1.5 py-0.5 text-[11px] font-semibold text-accent">
                        {hack.costLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-muted">{hack.mechanism}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <h3 className="pt-2 text-base font-bold text-ink">Low-Cost DIY Hacks (₹150–₹2,200)</h3>
          <div className="space-y-2">
            {diyHacks.map((hack) => {
              const checked = activeActionCodes.includes(hack.code);
              return (
                <button
                  key={hack.code}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => onToggleAction(hack.code)}
                  className={`flex w-full cursor-pointer items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                    checked
                      ? "border-accent bg-accent-soft/50"
                      : "border-line bg-canvas hover:bg-surface-subtle"
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                      checked
                        ? "border-accent bg-accent text-accent-ink"
                        : "border-line bg-surface"
                    }`}
                  >
                    {checked && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  </span>
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="text-sm font-semibold text-ink">{hack.title}</span>
                      <span className="rounded bg-surface px-1.5 py-0.5 text-[11px] font-semibold text-ink-muted">
                        {hack.costLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-muted">{hack.howTo}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Room CADR Sizing Optimizer */}
        <div className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-accent" aria-hidden="true" />
            <h3 className="text-base font-bold text-ink">Room Purifier CADR Sizing Calculator (4.8 ACH)</h3>
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            Avoid buying underpowered purifiers. Calculate minimum Clean Air Delivery Rate for 4.8 air changes/hour.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-3 sm:gap-3">
            <label className="min-w-0 text-xs font-medium text-ink-muted">
              Length (ft)
              <input
                type="number"
                min={4}
                max={100}
                value={profile.home_env.room_length_ft}
                onChange={(e) =>
                  onUpdateDimensions({
                    length: Number(e.target.value) || 10,
                    width: profile.home_env.room_width_ft,
                    height: profile.home_env.room_height_ft,
                  })
                }
                className="tabular-data mt-1 h-11 w-full rounded-xl border border-line bg-canvas px-3 text-sm text-ink"
              />
            </label>
            <label className="min-w-0 text-xs font-medium text-ink-muted">
              Width (ft)
              <input
                type="number"
                min={4}
                max={100}
                value={profile.home_env.room_width_ft}
                onChange={(e) =>
                  onUpdateDimensions({
                    length: profile.home_env.room_length_ft,
                    width: Number(e.target.value) || 10,
                    height: profile.home_env.room_height_ft,
                  })
                }
                className="tabular-data mt-1 h-11 w-full rounded-xl border border-line bg-canvas px-3 text-sm text-ink"
              />
            </label>
            <label className="min-w-0 text-xs font-medium text-ink-muted">
              Height (ft)
              <input
                type="number"
                min={6}
                max={30}
                value={profile.home_env.room_height_ft}
                onChange={(e) =>
                  onUpdateDimensions({
                    length: profile.home_env.room_length_ft,
                    width: profile.home_env.room_width_ft,
                    height: Number(e.target.value) || 10,
                  })
                }
                className="tabular-data mt-1 h-11 w-full rounded-xl border border-line bg-canvas px-3 text-sm text-ink"
              />
            </label>
          </div>

          <div className="mt-4 flex flex-col gap-2 rounded-xl border border-line bg-canvas p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <div className="min-w-0">
              <div className="text-xs text-ink-muted">Room Volume: {cadr.volumeM3} m³ ({cadr.volumeFt3} ft³)</div>
              <div className="text-xs font-medium text-ink">{cadr.recommendedTier}</div>
            </div>
            <div className="shrink-0 sm:text-right">
              <div className="text-xs text-ink-muted">Minimum CADR</div>
              <div className="tabular-data text-2xl font-extrabold text-accent">
                {cadr.requiredCadrM3Hr} m³/hr
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* RIGHT: Interactive "What-If" Sustainable Alternatives Simulator */}
      <section className="space-y-5 lg:col-span-6" aria-label="What-If Sustainable Alternatives Simulator">
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-5">
          <div className="flex items-center gap-2">
            <Sliders className="h-5 w-5 text-accent" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold text-ink">&ldquo;What-If&rdquo; Sustainable Choice Simulator</h2>
              <p className="text-xs text-ink-muted">
                Test realistic commute, timing, and home shifts with instant verified atmospheric math.
              </p>
            </div>
          </div>

          {/* Commute Swap Controls */}
          <div className="rounded-xl border border-line bg-canvas p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="commute-swap-days" className="min-w-0 text-sm font-semibold text-ink">
                Shift Commute Days / Week ({profile.commute_km_daily} km/day)
              </label>
              <span className="tabular-data shrink-0 rounded-md bg-surface px-2 py-0.5 text-sm font-bold text-accent">
                {simState.commuteSwapDays} days/wk
              </span>
            </div>
            <input
              id="commute-swap-days"
              type="range"
              min={0}
              max={7}
              value={simState.commuteSwapDays}
              onChange={(e) =>
                onChangeSim({ ...simState, commuteSwapDays: Number(e.target.value) })
              }
              className="h-2 w-full cursor-pointer accent-emerald-700"
            />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  { id: "transit", label: "Metro / E-Bus" },
                  { id: "carpool", label: "3x Carpool" },
                  { id: "ev", label: "EV Ride" },
                  { id: "walk", label: "Walk / Cycle" },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  aria-pressed={simState.commuteTargetMode === mode.id}
                  onClick={() => onChangeSim({ ...simState, commuteTargetMode: mode.id })}
                  className={`min-h-[40px] cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    simState.commuteTargetMode === mode.id
                      ? "border-accent bg-accent-soft text-ink"
                      : "border-line bg-surface text-ink-muted hover:text-ink"
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          {/* Routine Timing, Mask & Cooking Swaps */}
          <div className="space-y-2.5">
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-canvas p-3.5">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-ink">
                  Shift outdoor walk/errands to Midday Clean Window
                </div>
                <div className="text-xs text-ink-muted">
                  Moves 1 hr/day active breathing from{" "}
                  {telemetry?.diurnal.peakInversion.avgPm25 ?? "peak"} to{" "}
                  {telemetry?.diurnal.cleanDispersion.avgPm25 ?? "clean"} µg/m³
                </div>
              </div>
              <input
                type="checkbox"
                checked={simState.shiftRoutineToCleanWindow}
                onChange={(e) =>
                  onChangeSim({ ...simState, shiftRoutineToCleanWindow: e.target.checked })
                }
                className="h-5 w-5 shrink-0 accent-emerald-700"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-canvas p-3.5">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-ink">
                  Wear fitted N95 / FFP2 mask during traffic commute
                </div>
                <div className="text-xs text-ink-muted">
                  Applies 85% real-world inhalation filtration (η = 0.85)
                </div>
              </div>
              <input
                type="checkbox"
                checked={simState.wearN95Mask}
                onChange={(e) =>
                  onChangeSim({ ...simState, wearN95Mask: e.target.checked })
                }
                className="h-5 w-5 shrink-0 accent-emerald-700"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-canvas p-3.5">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-ink">
                  Halt indoor incense/coils &amp; switch to wet pocha
                </div>
                <div className="text-xs text-ink-muted">
                  Removes indoor smoke &amp; resuspended dust penalties
                </div>
              </div>
              <input
                type="checkbox"
                checked={simState.eliminateIndoorSmoke}
                onChange={(e) =>
                  onChangeSim({ ...simState, eliminateIndoorSmoke: e.target.checked })
                }
                className="h-5 w-5 shrink-0 accent-emerald-700"
              />
            </label>

            <div className="rounded-xl border border-line bg-canvas p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="induction-meals" className="min-w-0 text-sm font-semibold text-ink">
                  Induction / Pressure Cooker Meals Per Day
                </label>
                <span className="tabular-data shrink-0 text-sm font-bold text-accent">
                  {simState.inductionSwapMealsPerDay} meal/day
                </span>
              </div>
              <input
                id="induction-meals"
                type="range"
                min={0}
                max={3}
                value={simState.inductionSwapMealsPerDay}
                onChange={(e) =>
                  onChangeSim({ ...simState, inductionSwapMealsPerDay: Number(e.target.value) })
                }
                className="mt-2 h-2 w-full cursor-pointer accent-emerald-700"
              />
            </div>
          </div>
        </div>

        {/* 4 Quantified Direct Impact Cards */}
        {impact && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" aria-live="polite">
            <div className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
                <Activity className="h-4 w-4 text-accent" aria-hidden="true" />
                Personal Inhaled PM2.5 Saved
              </div>
              <div className="tabular-data mt-2 text-2xl font-extrabold text-ink">
                {impact.inhaledPm25SavedUg} µg/day
              </div>
              <div className="mt-1 text-xs font-semibold text-accent">
                {impact.exposureReductionPct}% lower daily lung dosage
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
                <Cigarette className="h-4 w-4 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                Health Equivalence Avoided
              </div>
              <div className="tabular-data mt-2 text-2xl font-extrabold text-ink">
                {impact.cigarettesAvoidedPerWeek} cigs/wk
              </div>
              <div className="mt-1 text-xs text-ink-muted">
                Berkeley Earth 22 µg/m³ standard
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
                <CloudOff className="h-4 w-4 text-accent" aria-hidden="true" />
                Monthly Emissions Prevented
              </div>
              <div className="tabular-data mt-2 text-2xl font-extrabold text-ink">
                {impact.monthlyCo2SavedKg} kg CO₂
              </div>
              <div className="tabular-data mt-1 text-xs text-ink-muted">
                +{impact.monthlyTailpipePmSavedG} g tailpipe PM avoided/mo
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
                <IndianRupee className="h-4 w-4 text-accent" aria-hidden="true" />
                Estimated Monthly Savings
              </div>
              <div className="tabular-data mt-2 text-2xl font-extrabold text-ink">
                ₹{impact.monthlyRupeesSaved.toLocaleString("en-IN")}/mo
              </div>
              <div className="mt-1 text-xs text-ink-muted">
                Fuel + cooking energy optimization
              </div>
            </div>
          </div>
        )}

        {/* Deterministic Causal Explanation */}
        {impact && (
          <div className="rounded-2xl border border-line bg-surface-subtle p-4 text-xs leading-relaxed text-ink">
            <div className="flex items-center gap-2 font-bold text-ink">
              <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
              Why This Choice Matters (Verified Physics Summary)
            </div>
            <p className="mt-1.5 text-ink-muted">
              Moving 1 active hour out of peak inversion plus keeping indoor smoke at zero lowers your estimated 24-hour inhaled dose from{" "}
              <strong className="tabular-data text-ink">{impact.baselineDailyInhaledUg} µg</strong> down to{" "}
              <strong className="tabular-data text-ink">{impact.improvedDailyInhaledUg} µg</strong>.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
