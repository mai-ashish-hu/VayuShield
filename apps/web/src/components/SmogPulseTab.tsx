import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Flame,
  Leaf,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Wind,
} from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { CpcbBandName, TelemetryPayload, WhatIfImpactResult } from "@vayushield/shared";
import { CPCB_BAND_VISUALS } from "../lib/aqi-theme";

interface SmogPulseTabProps {
  telemetry: TelemetryPayload | null;
  impact: WhatIfImpactResult | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onGoToRoutine: () => void;
  onGoToLab: () => void;
}

type ChartMetric = "pm2_5" | "naqi" | "pm10" | "nitrogen_dioxide";

function BandIcon({ band, className }: { band: CpcbBandName; className?: string }) {
  switch (band) {
    case "Good":
      return <ShieldCheck className={className} aria-hidden="true" />;
    case "Satisfactory":
      return <Leaf className={className} aria-hidden="true" />;
    case "Moderate":
      return <Wind className={className} aria-hidden="true" />;
    case "Poor":
      return <AlertTriangle className={className} aria-hidden="true" />;
    case "Very Poor":
      return <ShieldAlert className={className} aria-hidden="true" />;
    case "Severe":
      return <Flame className={className} aria-hidden="true" />;
  }
}

export function SmogPulseTab({
  telemetry,
  impact,
  isLoading,
  error,
  onRetry,
  onGoToRoutine,
  onGoToLab,
}: SmogPulseTabProps) {
  const [chartMetric, setChartMetric] = useState<ChartMetric>("pm2_5");

  if (error && !telemetry) {
    return (
      <section className="rounded-2xl border border-red-300 bg-surface p-6 dark:border-red-900">
        <h2 className="text-lg font-bold text-ink">Unable to load live telemetry</h2>
        <p className="mt-1 text-sm text-ink-muted">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink"
        >
          Retry Open-Meteo Telemetry
        </button>
      </section>
    );
  }

  if (isLoading && !telemetry) {
    return (
      <section aria-busy="true" className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="h-80 animate-pulse rounded-2xl border border-line bg-surface lg:col-span-4" />
        <div className="h-80 animate-pulse rounded-2xl border border-line bg-surface lg:col-span-8" />
        <div className="h-28 animate-pulse rounded-2xl border border-line bg-surface lg:col-span-12" />
      </section>
    );
  }

  if (!telemetry) return null;

  const cpcb = telemetry.current.cpcb;
  const bandMeta = CPCB_BAND_VISUALS[cpcb.band];
  const progressRatio = Math.min(1, cpcb.naqi / 500);
  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = ringCircumference * (1 - progressRatio);

  const chartData = telemetry.hourly.slice(0, 24).map((pt) => ({
    ...pt,
    shortTime: pt.hourLabel.replace(":00 ", ""),
  }));

  const metricMeta: Record<ChartMetric, { label: string; unit: string; color: string }> = {
    pm2_5: { label: "PM2.5", unit: "µg/m³", color: bandMeta.strokeHex },
    naqi: { label: "CPCB NAQI", unit: "Index", color: "#0f766e" },
    pm10: { label: "PM10", unit: "µg/m³", color: "#b45309" },
    nitrogen_dioxide: { label: "NO₂", unit: "µg/m³", color: "#0369a1" },
  };

  const pollutantCards = [
    {
      name: "PM2.5",
      value: telemetry.current.pm2_5,
      unit: "µg/m³",
      subIndex: cpcb.subIndices["PM2.5"],
      whoRatio: `${cpcb.whoPm25Multiple}× WHO 24h`,
      isProminent: cpcb.prominentPollutant === "PM2.5",
    },
    {
      name: "PM10",
      value: telemetry.current.pm10,
      unit: "µg/m³",
      subIndex: cpcb.subIndices.PM10,
      whoRatio: `${cpcb.whoPm10Multiple}× WHO 24h`,
      isProminent: cpcb.prominentPollutant === "PM10",
    },
    {
      name: "NO₂",
      value: telemetry.current.nitrogen_dioxide,
      unit: "µg/m³",
      subIndex: cpcb.subIndices.NO2,
      whoRatio: `${cpcb.whoNo2Multiple}× WHO 24h`,
      isProminent: cpcb.prominentPollutant === "NO2",
    },
    {
      name: "SO₂",
      value: telemetry.current.sulphur_dioxide,
      unit: "µg/m³",
      subIndex: cpcb.subIndices.SO2,
      whoRatio: "CPCB Safe ≤40",
      isProminent: cpcb.prominentPollutant === "SO2",
    },
    {
      name: "CO",
      value: Number((telemetry.current.carbon_monoxide / 1000).toFixed(2)),
      unit: "mg/m³",
      subIndex: cpcb.subIndices.CO,
      whoRatio: "CPCB Safe ≤1.0",
      isProminent: cpcb.prominentPollutant === "CO",
    },
    {
      name: "O₃",
      value: telemetry.current.ozone,
      unit: "µg/m³",
      subIndex: cpcb.subIndices.O3,
      whoRatio: "8-hr Surface Ozone",
      isProminent: cpcb.prominentPollutant === "O3",
    },
  ];

  const peakStartShort = telemetry.diurnal.peakInversion.startLabel.replace(":00 ", "");
  const peakEndShort = telemetry.diurnal.peakInversion.endLabel.replace(":00 ", "");
  const cleanStartShort = telemetry.diurnal.cleanDispersion.startLabel.replace(":00 ", "");
  const cleanEndShort = telemetry.diurnal.cleanDispersion.endLabel.replace(":00 ", "");

  return (
    <div className="space-y-6">
      {/* Primary Asymmetric Telemetry Band */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12" aria-label="Live Air Quality Telemetry">
        {/* Left: Live CPCB NAQI Gauge & Action Verdict */}
        <div className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 lg:col-span-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-ink">
                {telemetry.locationLabel}
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Live Open-Meteo ({telemetry.timezone}) · {telemetry.cacheHit ? "Edge cached" : "Fresh fetch"}
              </p>
            </div>
            <span
              className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${bandMeta.badgeClass}`}
            >
              <BandIcon band={cpcb.band} className="h-3.5 w-3.5" />
              {bandMeta.label}
            </span>
          </div>

          {/* Radial CPCB NAQI Instrument */}
          <div className="my-5 flex flex-col items-center gap-4 text-center min-[400px]:flex-row min-[400px]:gap-5 min-[400px]:text-left">
            <div className="relative flex h-32 w-32 shrink-0 items-center justify-center">
              <svg
                className="h-32 w-32 -rotate-90"
                viewBox="0 0 132 132"
                role="img"
                aria-label={`CPCB NAQI ${cpcb.displayNaqi}, band ${cpcb.band}`}
              >
                <circle
                  cx="66"
                  cy="66"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--vs-line)"
                  strokeWidth="10"
                />
                <circle
                  cx="66"
                  cy="66"
                  r={ringRadius}
                  fill="none"
                  stroke={bandMeta.strokeHex}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={strokeDashoffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="tabular-data text-3xl font-extrabold tracking-tight text-ink">
                  {cpcb.displayNaqi}
                </span>
                <span className="text-[11px] font-semibold text-ink-muted">CPCB NAQI</span>
              </div>
            </div>

            <div className="min-w-0 space-y-2 text-sm">
              <div>
                <div className="text-xs text-ink-muted">WHO Guideline Exposure</div>
                <div className="tabular-data text-lg font-bold text-ink">
                  {cpcb.whoPm25Multiple}× WHO 24h
                </div>
              </div>
              <div>
                <div className="text-xs text-ink-muted">Prominent Pollutant</div>
                <div className="tabular-data font-semibold text-ink">
                  {cpcb.prominentPollutant} · US AQI {telemetry.current.us_aqi ?? "—"}
                </div>
              </div>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-ink">{bandMeta.shortGuidance}</p>

          <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-line pt-4">
            <button
              type="button"
              onClick={onGoToRoutine}
              className="inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-accent px-3 text-xs font-semibold text-accent-ink hover:opacity-95"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Family Plan
            </button>
            <button
              type="button"
              onClick={onGoToLab}
              className="inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas px-3 text-xs font-semibold text-ink hover:bg-surface-subtle"
            >
              Indoor Lab
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Right: 24-Hour Diurnal Inversion & Dispersion Curve */}
        <div className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-ink">
                24-Hour Diurnal Inversion &amp; Clean Dispersion Curve
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Air improves by{" "}
                <strong className="tabular-data text-ink">
                  {telemetry.diurnal.inversionDeltaPct}%
                </strong>{" "}
                between peak trapping and midday dispersion.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Select pollutant chart series">
              {(Object.keys(metricMeta) as ChartMetric[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setChartMetric(m)}
                  aria-pressed={chartMetric === m}
                  className={`min-h-[36px] cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    chartMetric === m
                      ? "border-accent bg-accent-soft text-ink"
                      : "border-line bg-canvas text-ink-muted hover:text-ink"
                  }`}
                >
                  {metricMeta[m].label}
                </button>
              ))}
            </div>
          </div>

          {/* Window Summary Badges */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2.5 dark:border-red-900/70 dark:bg-red-950/30">
              <div className="flex min-w-0 items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-700 dark:text-red-300" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-red-900 dark:text-red-200">
                    Peak Inversion Danger Window
                  </div>
                  <div className="tabular-data text-sm font-bold text-ink">
                    {telemetry.diurnal.peakInversion.startLabel} –{" "}
                    {telemetry.diurnal.peakInversion.endLabel}
                  </div>
                </div>
              </div>
              <span className="tabular-data shrink-0 whitespace-nowrap rounded-md bg-surface px-2 py-1 text-xs font-bold text-red-800 dark:text-red-300">
                {telemetry.diurnal.peakInversion.avgPm25} µg/m³
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 dark:border-emerald-900/70 dark:bg-emerald-950/30">
              <div className="flex min-w-0 items-center gap-2.5">
                <Sun className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                    Best Clean Dispersion Window
                  </div>
                  <div className="tabular-data text-sm font-bold text-ink">
                    {telemetry.diurnal.cleanDispersion.startLabel} –{" "}
                    {telemetry.diurnal.cleanDispersion.endLabel}
                  </div>
                </div>
              </div>
              <span className="tabular-data shrink-0 whitespace-nowrap rounded-md bg-surface px-2 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                {telemetry.diurnal.cleanDispersion.avgPm25} µg/m³
              </span>
            </div>
          </div>

          {/* Interactive Recharts Curve */}
          <div className="mt-4 h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 8, left: -4, bottom: 0 }}>
                <defs>
                  <linearGradient id="vsMetricGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={metricMeta[chartMetric].color} stopOpacity={0.32} />
                    <stop offset="95%" stopColor={metricMeta[chartMetric].color} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--vs-line)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="shortTime"
                  tick={{ fontSize: 11, fill: "var(--vs-ink-muted)" }}
                  interval={2}
                  stroke="var(--vs-line)"
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "var(--vs-ink-muted)" }}
                  stroke="var(--vs-line)"
                  width={44}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--vs-surface)",
                    borderColor: "var(--vs-line)",
                    borderRadius: "12px",
                    color: "var(--vs-ink)",
                    fontSize: "12px",
                  }}
                  formatter={(val) => [
                    `${val} ${metricMeta[chartMetric].unit}`,
                    metricMeta[chartMetric].label,
                  ]}
                  labelFormatter={(label, payload) => {
                    const row = payload?.[0]?.payload as { hourLabel?: string; band?: string } | undefined;
                    return row ? `${row.hourLabel} (${row.band})` : String(label);
                  }}
                />
                {peakStartShort && peakEndShort && (
                  <ReferenceArea
                    x1={peakStartShort}
                    x2={peakEndShort}
                    fill="#dc2626"
                    fillOpacity={0.09}
                  />
                )}
                {cleanStartShort && cleanEndShort && (
                  <ReferenceArea
                    x1={cleanStartShort}
                    x2={cleanEndShort}
                    fill="#047857"
                    fillOpacity={0.12}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey={chartMetric}
                  stroke={metricMeta[chartMetric].color}
                  strokeWidth={2.5}
                  fill="url(#vsMetricGradient)"
                  isAnimationActive={false}
                  activeDot={{ r: 5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* 6-Pollutant CPCB Breakdown + Active Savings Snapshot */}
      <section className="space-y-3" aria-label="CPCB Pollutant Breakdown">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-ink">Live Pollutant Sub-Indices &amp; WHO Ratios</h2>
          {impact && (
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <Clock className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>
                Active routine cuts personal inhaled PM2.5 by{" "}
                <strong className="tabular-data text-accent">{impact.exposureReductionPct}%</strong> (
                <strong className="tabular-data text-ink">{impact.inhaledPm25SavedUg} µg/day</strong>)
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {pollutantCards.map((item) => {
            const pct = Math.min(100, Math.round((item.subIndex / 500) * 100));
            return (
              <div
                key={item.name}
                className={`rounded-xl border p-3.5 ${
                  item.isProminent
                    ? "border-accent bg-surface"
                    : "border-line bg-surface"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-ink">{item.name}</span>
                  {item.isProminent && (
                    <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-bold text-ink">
                      Dominant
                    </span>
                  )}
                </div>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="tabular-data text-xl font-bold text-ink">{item.value}</span>
                  <span className="text-xs text-ink-muted">{item.unit}</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                  <div
                    className={`h-full rounded-full ${
                      item.subIndex > 300
                        ? "bg-red-600"
                        : item.subIndex > 200
                          ? "bg-orange-500"
                          : item.subIndex > 100
                            ? "bg-amber-500"
                            : "bg-emerald-600"
                    }`}
                    style={{ width: `${Math.max(4, pct)}%` }}
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-ink-muted">
                  <span className="tabular-data whitespace-nowrap">NAQI {item.subIndex}</span>
                  <span className="whitespace-nowrap">{item.whoRatio}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
