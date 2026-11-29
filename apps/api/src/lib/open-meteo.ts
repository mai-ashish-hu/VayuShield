import { z } from "zod";
import {
  calculateCpcbNaqi,
  detectDiurnalWindows,
  formatHourLabel,
  parseLocalHour,
  sanitizeUserText,
  type HourlyPoint,
  type TelemetryPayload,
} from "@vayushield/shared";
import { cleanupExpiredD1Rows, withD1Retry } from "./d1";

const OpenMeteoAirQualitySchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  timezone: z.string(),
  current: z.object({
    time: z.string(),
    pm10: z.number().nullable().optional(),
    pm2_5: z.number().nullable().optional(),
    nitrogen_dioxide: z.number().nullable().optional(),
    sulphur_dioxide: z.number().nullable().optional(),
    carbon_monoxide: z.number().nullable().optional(),
    ozone: z.number().nullable().optional(),
    dust: z.number().nullable().optional(),
    us_aqi: z.number().nullable().optional(),
  }),
  hourly: z.object({
    time: z.array(z.string()),
    pm10: z.array(z.number().nullable()),
    pm2_5: z.array(z.number().nullable()),
    nitrogen_dioxide: z.array(z.number().nullable()),
    sulphur_dioxide: z.array(z.number().nullable()),
    carbon_monoxide: z.array(z.number().nullable()),
    ozone: z.array(z.number().nullable()),
    dust: z.array(z.number().nullable()),
    us_aqi: z.array(z.number().nullable()),
  }),
});

const OpenMeteoGeocodeSchema = z.object({
  results: z
    .array(
      z.object({
        id: z.number(),
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        country_code: z.string().optional(),
        country: z.string().optional(),
        admin1: z.string().optional(),
        admin2: z.string().optional(),
        population: z.number().optional(),
      })
    )
    .optional(),
});

export interface GeocodeResultItem {
  id: number;
  name: string;
  label: string;
  lat: number;
  lon: number;
  countryCode: string;
  state: string;
}

function numOrZero(v: number | null | undefined): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0;
}

export async function geocodeLocation(query: string): Promise<GeocodeResultItem[]> {
  const safeQuery = sanitizeUserText(query, 64);
  if (safeQuery.length < 2) return [];

  const target = new URL("https://geocoding-api.open-meteo.com/v1/search");
  target.searchParams.set("name", safeQuery);
  target.searchParams.set("count", "10");
  target.searchParams.set("language", "en");
  target.searchParams.set("format", "json");

  const res = await fetch(target.toString(), {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) {
    throw new Error(`Open-Meteo Geocoding returned HTTP ${res.status}`);
  }

  const parsed = OpenMeteoGeocodeSchema.parse(await res.json());
  const rawResults = parsed.results ?? [];

  // Prioritize Indian cities/localities first for India urban air context
  const sorted = [...rawResults].sort((a, b) => {
    const aIn = a.country_code === "IN" ? 1 : 0;
    const bIn = b.country_code === "IN" ? 1 : 0;
    if (aIn !== bIn) return bIn - aIn;
    return (b.population ?? 0) - (a.population ?? 0);
  });

  return sorted.slice(0, 6).map((item) => {
    const region = [item.admin2, item.admin1, item.country].filter(Boolean).join(", ");
    return {
      id: item.id,
      name: item.name,
      label: region ? `${item.name} (${region})` : item.name,
      lat: Number(item.latitude.toFixed(4)),
      lon: Number(item.longitude.toFixed(4)),
      countryCode: item.country_code ?? "",
      state: item.admin1 ?? "",
    };
  });
}

export function buildGridKey(lat: number, lon: number): string {
  return `${lat.toFixed(2)}_${lon.toFixed(2)}`;
}

export async function fetchTelemetryWithCache(params: {
  lat: number;
  lon: number;
  locationLabel?: string;
  db: D1Database;
  waitUntil: (promise: Promise<unknown>) => void;
}): Promise<TelemetryPayload> {
  const { lat, lon, locationLabel, db, waitUntil } = params;
  const gridKey = buildGridKey(lat, lon);
  const nowSec = Math.floor(Date.now() / 1000);

  const cached = await db
    .prepare("SELECT payload_json, city_label FROM aqi_cache WHERE grid_key = ? AND expires_at > ?")
    .bind(gridKey, nowSec)
    .first<{ payload_json: string; city_label: string | null }>();

  if (cached?.payload_json) {
    try {
      const payload = JSON.parse(cached.payload_json) as TelemetryPayload;
      return {
        ...payload,
        locationLabel: locationLabel || cached.city_label || payload.locationLabel,
        cacheHit: true,
      };
    } catch {
      // Corrupt cache entry -> fall through and refresh
    }
  }

  const target = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
  target.searchParams.set("latitude", lat.toFixed(4));
  target.searchParams.set("longitude", lon.toFixed(4));
  target.searchParams.set(
    "current",
    "pm10,pm2_5,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,ozone,dust,us_aqi"
  );
  target.searchParams.set(
    "hourly",
    "pm10,pm2_5,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,ozone,dust,us_aqi"
  );
  target.searchParams.set("forecast_days", "2");
  target.searchParams.set("timezone", "auto");

  const res = await fetch(target.toString(), {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) {
    throw new Error(`Open-Meteo Air Quality returned HTTP ${res.status}`);
  }

  const raw = OpenMeteoAirQualitySchema.parse(await res.json());

  const currentReadings = {
    pm2_5: Number(numOrZero(raw.current.pm2_5).toFixed(1)),
    pm10: Number(numOrZero(raw.current.pm10).toFixed(1)),
    nitrogen_dioxide: Number(numOrZero(raw.current.nitrogen_dioxide).toFixed(1)),
    sulphur_dioxide: Number(numOrZero(raw.current.sulphur_dioxide).toFixed(1)),
    carbon_monoxide: Number(numOrZero(raw.current.carbon_monoxide).toFixed(1)),
    ozone: Number(numOrZero(raw.current.ozone).toFixed(1)),
    dust: Number(numOrZero(raw.current.dust).toFixed(1)),
    us_aqi: Math.round(numOrZero(raw.current.us_aqi)),
  };

  const currentCpcb = calculateCpcbNaqi(currentReadings);

  const hourlyAll: HourlyPoint[] = raw.hourly.time.map((time, idx) => {
    const pm2_5 = Number(numOrZero(raw.hourly.pm2_5[idx]).toFixed(1));
    const pm10 = Number(numOrZero(raw.hourly.pm10[idx]).toFixed(1));
    const nitrogen_dioxide = Number(numOrZero(raw.hourly.nitrogen_dioxide[idx]).toFixed(1));
    const sulphur_dioxide = Number(numOrZero(raw.hourly.sulphur_dioxide[idx]).toFixed(1));
    const carbon_monoxide = Number(numOrZero(raw.hourly.carbon_monoxide[idx]).toFixed(1));
    const ozone = Number(numOrZero(raw.hourly.ozone[idx]).toFixed(1));
    const dust = Number(numOrZero(raw.hourly.dust[idx]).toFixed(1));
    const us_aqi = Math.round(numOrZero(raw.hourly.us_aqi[idx]));

    const cpcb = calculateCpcbNaqi({
      pm2_5,
      pm10,
      nitrogen_dioxide,
      sulphur_dioxide,
      carbon_monoxide,
      ozone,
    });

    return {
      time,
      hourLabel: formatHourLabel(time),
      localHour: parseLocalHour(time),
      pm2_5,
      pm10,
      nitrogen_dioxide,
      sulphur_dioxide,
      carbon_monoxide,
      ozone,
      dust,
      us_aqi,
      naqi: cpcb.naqi,
      band: cpcb.band,
    };
  });

  // Start diurnal scan from current local hour forward (24h window)
  const currentHourPrefix = raw.current.time.slice(0, 13);
  const startIdx = Math.max(
    0,
    hourlyAll.findIndex((pt) => pt.time.slice(0, 13) >= currentHourPrefix)
  );
  const next24 = hourlyAll.slice(startIdx, startIdx + 24);
  const diurnal = detectDiurnalWindows(next24.length >= 4 ? next24 : hourlyAll.slice(0, 24));

  const label = sanitizeUserText(locationLabel || `${lat.toFixed(2)}, ${lon.toFixed(2)}`, 100);

  const payload: TelemetryPayload = {
    gridKey,
    locationLabel: label,
    timezone: raw.timezone,
    fetchedAt: new Date().toISOString(),
    cacheHit: false,
    current: {
      ...currentReadings,
      time: raw.current.time,
      cpcb: currentCpcb,
    },
    diurnal,
    hourly: hourlyAll.slice(startIdx, startIdx + 36),
  };

  const expiresAt = nowSec + 1800; // 30 minutes TTL
  waitUntil(
    withD1Retry(() =>
      db
        .prepare(
          `INSERT INTO aqi_cache (grid_key, city_label, payload_json, fetched_at, expires_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(grid_key) DO UPDATE SET
             city_label = excluded.city_label,
             payload_json = excluded.payload_json,
             fetched_at = excluded.fetched_at,
             expires_at = excluded.expires_at`
        )
        .bind(gridKey, label, JSON.stringify(payload), nowSec, expiresAt)
        .run()
    ).then(() => {
      if (nowSec % 7 === 0) {
        return cleanupExpiredD1Rows(db, nowSec);
      }
      return undefined;
    })
  );

  return payload;
}
