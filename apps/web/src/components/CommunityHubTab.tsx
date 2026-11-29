import { useState } from "react";
import {
  Building2,
  Check,
  Copy,
  Loader2,
  Megaphone,
  Printer,
  Send,
  Users,
} from "lucide-react";
import {
  COMMUNITY_PLEDGE_CATALOG,
  type PledgeType,
  type TelemetryPayload,
  type WhatIfImpactResult,
} from "@vayushield/shared";
import {
  generateRwaBulletin,
  submitCommunityPledge,
  type BulletinResponseData,
  type ClientProfileState,
  type CommunityPledgesData,
} from "../lib/api";

interface CommunityHubTabProps {
  profile: ClientProfileState;
  telemetry: TelemetryPayload | null;
  impact: WhatIfImpactResult | null;
  pledgesData: CommunityPledgesData | null;
  isLoadingPledges: boolean;
  onRefreshPledges: (cityFilter?: string) => Promise<void>;
}

export function CommunityHubTab({
  profile,
  telemetry,
  impact,
  pledgesData,
  isLoadingPledges,
  onRefreshPledges,
}: CommunityHubTabProps) {
  const [cityName, setCityName] = useState(profile.city_name);
  const [societyName, setSocietyName] = useState("");
  const [pledgeType, setPledgeType] = useState<PledgeType>("gate_anti_idling");
  const [householdsCount, setHouseholdsCount] = useState(50);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formMsg, setFormMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [scaleFlats, setScaleFlats] = useState(120);
  const [bulletinSociety, setBulletinSociety] = useState("Sector 62 RWA");
  const [bulletinData, setBulletinData] = useState<BulletinResponseData | null>(null);
  const [isGeneratingBulletin, setIsGeneratingBulletin] = useState(false);
  const [copiedWhatsapp, setCopiedWhatsapp] = useState(false);

  const perHouseholdCo2 = impact?.monthlyCo2SavedKg ?? 18;
  const perHouseholdPm = impact?.monthlyTailpipePmSavedG ?? 42;
  const scaledCo2Kg = Math.round(perHouseholdCo2 * scaleFlats);
  const scaledPmKg = Number(((perHouseholdPm * scaleFlats) / 1000).toFixed(2));
  const equivalentTrees = Math.max(1, Math.round(scaledCo2Kg / 21));

  async function handleSubmitPledge(e: React.FormEvent) {
    e.preventDefault();
    setFormMsg(null);
    setIsSubmitting(true);

    try {
      await submitCommunityPledge({
        city_name: cityName.trim() || profile.city_name,
        society_name: societyName.trim(),
        pledge_type: pledgeType,
        households_count: householdsCount,
      });
      setFormMsg({
        type: "ok",
        text: "Pledge persisted to Cloudflare D1 neighborhood board!",
      });
      setSocietyName("");
      await onRefreshPledges();
    } catch (err) {
      setFormMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to save pledge",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleGenerateBulletin() {
    setIsGeneratingBulletin(true);
    try {
      const res = await generateRwaBulletin({
        city_name: profile.city_name,
        society_name: bulletinSociety.trim() || `${profile.city_name} RWA`,
        lat: profile.lat,
        lon: profile.lon,
        preferred_lang: profile.preferred_lang,
        active_pledge_count: pledgesData?.totals.pledgeCount ?? 0,
        households_participating: scaleFlats,
      });
      setBulletinData(res);
    } finally {
      setIsGeneratingBulletin(false);
    }
  }

  async function handleCopyBulletin() {
    if (!bulletinData) return;
    await navigator.clipboard.writeText(bulletinData.bulletin.whatsapp_text);
    setCopiedWhatsapp(true);
    window.setTimeout(() => setCopiedWhatsapp(false), 2500);
  }

  return (
    <div className="space-y-6">
      {/* Top Collective Totals Bar */}
      <section className="no-print grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Neighborhood Impact Totals">
        <div className="min-w-0 rounded-2xl border border-line bg-surface p-3.5 sm:p-4">
          <div className="text-xs font-medium text-ink-muted">Logged RWA Pledges</div>
          <div className="tabular-data mt-1 text-xl font-extrabold text-ink sm:text-2xl">
            {pledgesData?.totals.pledgeCount ?? 0}
          </div>
        </div>
        <div className="min-w-0 rounded-2xl border border-line bg-surface p-3.5 sm:p-4">
          <div className="text-xs font-medium text-ink-muted">Participating Flats</div>
          <div className="tabular-data mt-1 text-xl font-extrabold text-ink sm:text-2xl">
            {(pledgesData?.totals.totalHouseholds ?? 0).toLocaleString("en-IN")}
          </div>
        </div>
        <div className="min-w-0 rounded-2xl border border-line bg-surface p-3.5 sm:p-4">
          <div className="text-xs font-medium text-ink-muted">Monthly CO₂ Cut</div>
          <div className="tabular-data mt-1 text-xl font-extrabold text-accent sm:text-2xl">
            {(pledgesData?.totals.totalCo2KgMonth ?? 0).toLocaleString("en-IN")} kg
          </div>
        </div>
        <div className="min-w-0 rounded-2xl border border-line bg-surface p-3.5 sm:p-4">
          <div className="text-xs font-medium text-ink-muted">Monthly PM2.5 Prevented</div>
          <div className="tabular-data mt-1 text-xl font-extrabold text-ink sm:text-2xl">
            {(pledgesData?.totals.totalPmGMonth ?? 0).toLocaleString("en-IN")} g
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Log RWA Pledge Form */}
        <section className="no-print rounded-2xl border border-line bg-surface p-5 lg:col-span-5">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-accent" aria-hidden="true" />
            <h2 className="text-lg font-bold text-ink">Log Neighborhood / RWA Pledge</h2>
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            Persisted to Cloudflare D1. Monthly CO₂ and PM savings are computed server-side from verified factors.
          </p>

          <form onSubmit={handleSubmitPledge} className="mt-4 space-y-3.5">
            <label className="block text-xs font-semibold text-ink-muted">
              City
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={cityName}
                onChange={(e) => setCityName(e.target.value)}
                className="mt-1 h-11 w-full rounded-xl border border-line bg-canvas px-3 text-sm text-ink"
              />
            </label>

            <label className="block text-xs font-semibold text-ink-muted">
              Society / Neighborhood / RWA Name
              <input
                type="text"
                required
                minLength={3}
                maxLength={100}
                placeholder="e.g., Sector 62 RWA, Noida"
                value={societyName}
                onChange={(e) => setSocietyName(e.target.value)}
                className="mt-1 h-11 w-full rounded-xl border border-line bg-canvas px-3 text-sm text-ink"
              />
            </label>

            <label className="block text-xs font-semibold text-ink-muted">
              Collective Policy / Action
              <select
                value={pledgeType}
                onChange={(e) => setPledgeType(e.target.value as PledgeType)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm leading-snug text-ink"
              >
                {Object.values(COMMUNITY_PLEDGE_CATALOG).map((item) => (
                  <option key={item.type} value={item.type}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-ink-muted">
              Participating Flats / Households
              <input
                type="number"
                min={1}
                max={2000}
                value={householdsCount}
                onChange={(e) =>
                  setHouseholdsCount(Math.max(1, Math.min(2000, Number(e.target.value) || 1)))
                }
                className="tabular-data mt-1 h-11 w-full rounded-xl border border-line bg-canvas px-3 text-sm text-ink"
              />
            </label>

            {formMsg && (
              <p
                role="status"
                className={`text-xs font-semibold ${
                  formMsg.type === "ok"
                    ? "text-accent"
                    : "text-red-700 dark:text-red-300"
                }`}
              >
                {formMsg.text}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting || societyName.trim().length < 3}
              className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink hover:opacity-95 disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              Commit Collective Pledge
            </button>
          </form>
        </section>

        {/* Right: Society Scale Multiplier & 1-Click WhatsApp Bulletin Generator */}
        <section className="space-y-5 lg:col-span-7">
          {/* Society Scale Multiplier */}
          <div className="no-print rounded-2xl border border-line bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-accent" aria-hidden="true" />
                <h2 className="text-lg font-bold text-ink">Society Scale Multiplier</h2>
              </div>
              <span className="tabular-data rounded-lg bg-accent-soft px-2.5 py-1 text-sm font-bold text-ink">
                {scaleFlats} Flats
              </span>
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              If {scaleFlats} households in your housing society adopt your active Lab toggles every month:
            </p>
            <input
              type="range"
              aria-label="Number of participating flats"
              min={10}
              max={500}
              step={10}
              value={scaleFlats}
              onChange={(e) => setScaleFlats(Number(e.target.value))}
              className="mt-3 h-2 w-full cursor-pointer accent-emerald-700"
            />
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3 sm:text-center">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3.5 py-2.5 sm:block sm:p-3">
                <div className="text-xs text-ink-muted sm:order-2 sm:mt-0.5 sm:text-[11px]">CO₂ avoided / mo</div>
                <div className="tabular-data text-lg font-extrabold text-accent sm:text-xl">
                  {scaledCo2Kg.toLocaleString("en-IN")} kg
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3.5 py-2.5 sm:block sm:p-3">
                <div className="text-xs text-ink-muted sm:order-2 sm:mt-0.5 sm:text-[11px]">Particulate PM cut / mo</div>
                <div className="tabular-data text-lg font-extrabold text-ink sm:text-xl">
                  {scaledPmKg} kg
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3.5 py-2.5 sm:block sm:p-3">
                <div className="text-xs text-ink-muted sm:order-2 sm:mt-0.5 sm:text-[11px]">Mature urban trees eq.</div>
                <div className="tabular-data text-lg font-extrabold text-ink sm:text-xl">
                  {equivalentTrees}
                </div>
              </div>
            </div>
          </div>

          {/* 1-Click RWA WhatsApp Advisory & Printable Notice */}
          <div className="print-only-card rounded-2xl border border-line bg-surface p-5">
            <div className="no-print flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Megaphone className="h-5 w-5 text-accent" aria-hidden="true" />
                <h2 className="text-lg font-bold text-ink">1-Click RWA WhatsApp Advisory</h2>
              </div>
              <span className="text-xs text-ink-muted">
                Live NAQI {telemetry?.current.cpcb.displayNaqi ?? "—"} · Clean Window{" "}
                {telemetry?.diurnal.cleanDispersion.startLabel ?? "—"}
              </span>
            </div>

            <div className="no-print mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                aria-label="Society name for bulletin"
                value={bulletinSociety}
                onChange={(e) => setBulletinSociety(e.target.value)}
                placeholder="Society / Apartment Name"
                className="h-11 w-full min-w-0 flex-1 rounded-xl border border-line bg-canvas px-3 text-sm text-ink"
              />
              <button
                type="button"
                onClick={handleGenerateBulletin}
                disabled={isGeneratingBulletin}
                className="inline-flex h-11 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink hover:opacity-95 disabled:opacity-50 sm:w-auto"
              >
                {isGeneratingBulletin && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                Generate Advisory
              </button>
            </div>

            {bulletinData && (
              <div className="mt-4 space-y-3 rounded-xl border border-line bg-canvas p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-ink">
                    {bulletinData.bulletin.subject_title}
                  </h3>
                  <div className="no-print flex gap-2">
                    <button
                      type="button"
                      onClick={handleCopyBulletin}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-subtle"
                    >
                      {copiedWhatsapp ? (
                        <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {copiedWhatsapp ? "Copied" : "Copy WhatsApp Text"}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-subtle"
                    >
                      <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                      Print Notice
                    </button>
                  </div>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-ink">
                  {bulletinData.bulletin.whatsapp_text}
                </pre>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Live D1 Pledge Board Feed */}
      <section className="no-print rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-ink">Live D1 Neighborhood Pledge Board</h2>
          <button
            type="button"
            onClick={() => void onRefreshPledges()}
            disabled={isLoadingPledges}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-canvas px-3 text-xs font-semibold text-ink hover:bg-surface-subtle"
          >
            {isLoadingPledges && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            Refresh Board
          </button>
        </div>

        {!pledgesData || pledgesData.pledges.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-line bg-canvas p-6 text-center">
            <p className="text-sm font-semibold text-ink">No neighborhood pledges logged yet</p>
            <p className="mt-1 text-xs text-ink-muted">
              Be the first apartment or street in {profile.city_name} to log a real D1-persisted clean-air pact above.
            </p>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {pledgesData.pledges.map((row) => (
              <div key={row.id} className="rounded-xl border border-line bg-canvas p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-ink">{row.society_name}</div>
                    <div className="text-xs text-ink-muted">{row.city_name}</div>
                  </div>
                  <span className="tabular-data rounded-md bg-surface px-2 py-0.5 text-xs font-bold text-accent">
                    {row.households_count} flats
                  </span>
                </div>
                <div className="mt-2 text-xs font-medium text-ink">
                  {COMMUNITY_PLEDGE_CATALOG[row.pledge_type]?.label ?? row.pledge_type}
                </div>
                <div className="tabular-data mt-2 flex items-center justify-between border-t border-line pt-2 text-xs text-ink-muted">
                  <span>{row.est_co2_saved_kg_month} kg CO₂/mo</span>
                  <span>{row.est_pm_saved_g_month} g PM/mo</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
