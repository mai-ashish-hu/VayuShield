import { Hono } from "hono";
import { z } from "zod";
import {
  calculatePledgeMonthlySavings,
  calculateWhatIfImpact,
  ChatRequestSchema,
  CommunityBulletinRequestSchema,
  CommunityPledgeCreateSchema,
  detectPromptInjection,
  HouseholdProfileInputSchema,
  PlanGenerateRequestSchema,
  sanitizeUserText,
  WhatIfSimStateSchema,
} from "@vayushield/shared";
import type { WorkerEnv } from "./types";
import { generateSecureToken, sha256Hex, timingSafeEqualStrings, withD1Retry } from "./lib/d1";
import { enforceRateLimit } from "./lib/rate-limit";
import { fetchTelemetryWithCache, geocodeLocation } from "./lib/open-meteo";
import {
  answerGroundedChat,
  generateCommunityBulletin,
  generateStructuredPlan,
} from "./lib/gemini";
import {
  parseSafeJsonBody,
  securityHeadersMiddleware,
  strictCorsMiddleware,
} from "./middleware/security";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const LatLonQuerySchema = z.object({
  lat: z.coerce.number().finite().min(-90).max(90),
  lon: z.coerce.number().finite().min(-180).max(180),
  label: z.string().max(100).optional(),
});

interface HouseholdRow {
  id: string;
  token_hash: string;
  city_name: string;
  locality: string | null;
  lat: number;
  lon: number;
  members_json: string;
  commute_mode: string;
  commute_km_daily: number;
  home_env_json: string;
  preferred_lang: string;
  created_at: number;
  updated_at: number;
}

interface HouseholdActionRow {
  action_code: string;
  category: string;
  is_active: number;
  est_pm25_saved_ug: number;
  est_co2_saved_kg_week: number;
  updated_at: number;
}

function serializeHousehold(row: HouseholdRow, actions: HouseholdActionRow[]) {
  return {
    id: row.id,
    city_name: row.city_name,
    locality: row.locality ?? "",
    lat: row.lat,
    lon: row.lon,
    members: JSON.parse(row.members_json),
    commute_mode: row.commute_mode,
    commute_km_daily: row.commute_km_daily,
    home_env: JSON.parse(row.home_env_json),
    preferred_lang: row.preferred_lang,
    created_at: row.created_at,
    updated_at: row.updated_at,
    actions: actions.map((a) => ({
      action_code: a.action_code,
      category: a.category,
      is_active: a.is_active === 1,
      est_pm25_saved_ug: a.est_pm25_saved_ug,
      est_co2_saved_kg_week: a.est_co2_saved_kg_week,
    })),
  };
}

function safeWaitUntil(
  c: { executionCtx: { waitUntil(promise: Promise<unknown>): void } },
  promise: Promise<unknown>
): void {
  try {
    c.executionCtx.waitUntil(promise);
  } catch {
    void promise.catch((err) => {
      console.error(
        JSON.stringify({
          event: "background_task_error",
          error: err instanceof Error ? err.message : "unknown",
        })
      );
    });
  }
}

export function createApp(deps?: { fetchImpl?: typeof fetch }) {
  const app = new Hono<{ Bindings: WorkerEnv }>();

  app.use("*", securityHeadersMiddleware);
  app.use("/api/*", strictCorsMiddleware);

  // Explicit 404 & global error handler (never leaks stack traces or secrets)
  app.onError((error, c) => {
    console.error(
      JSON.stringify({
        event: "unhandled_worker_error",
        path: c.req.path,
        error: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return c.json({ ok: false, error: "Internal server error" }, 500);
  });

  app.notFound((c) => c.json({ ok: false, error: "Endpoint not found" }, 404));

  // 1. Health probe + D1 connectivity
  app.get("/api/v1/health", async (c) => {
    try {
      const probe = await c.env.DB.prepare("SELECT 1 AS alive").first<{ alive: number }>();
      return c.json({
        ok: true,
        data: {
          status: probe?.alive === 1 ? "healthy" : "degraded",
          database: "connected",
          models: {
            primary: c.env.GEMINI_MODEL_PRIMARY || "gemini-4-hydrogen",
            fallback: c.env.GEMINI_MODEL_FALLBACK || "gemini-3.5-flash-lite",
          },
          aiConfigured: Boolean(
            c.env.GEMINI_API_KEY && !c.env.GEMINI_API_KEY.startsWith("replace-with")
          ),
          timestamp: new Date().toISOString(),
        },
      });
    } catch {
      return c.json({ ok: false, error: "Database connectivity check failed" }, 503);
    }
  });

  // 2. Geocoding proxy (24h Workers Cache API + 30/min IP rate limit)
  app.get("/api/v1/geocode", async (c) => {
    const rl = await enforceRateLimit(c, { bucket: "geocode", limit: 30, windowSeconds: 60 });
    if (!rl.allowed) {
      return c.json({ ok: false, error: "Geocoding rate limit exceeded (30/min)" }, 429);
    }
    const q = sanitizeUserText(c.req.query("q") ?? "", 64);
    if (q.length < 2) {
      return c.json({ ok: false, error: "Query 'q' must be at least 2 characters" }, 400);
    }

    const cacheStorage = typeof caches !== "undefined" ? (caches as unknown as { default?: Cache }).default : undefined;
    const cacheKey = new Request(`https://cache.vayushield.internal/geocode?q=${encodeURIComponent(q.toLowerCase())}`);

    if (cacheStorage) {
      const hit = await cacheStorage.match(cacheKey);
      if (hit) {
        const body = await hit.json();
        return c.json(body);
      }
    }

    try {
      const results = await geocodeLocation(q);
      const payload = { ok: true, data: results };
      if (cacheStorage) {
        safeWaitUntil(
          c,
          cacheStorage.put(
            cacheKey,
            new Response(JSON.stringify(payload), {
              headers: {
                "Content-Type": "application/json",
                "Cache-Control": "public, max-age=86400",
              },
            })
          )
        );
      }
      return c.json(payload);
    } catch {
      return c.json({ ok: false, error: "Geocoding lookup temporarily unavailable" }, 502);
    }
  });

  // 3. Live 48h Telemetry + CPCB NAQI + Diurnal Window Engine (60/min IP rate limit)
  app.get("/api/v1/telemetry", async (c) => {
    const rl = await enforceRateLimit(c, { bucket: "telemetry", limit: 60, windowSeconds: 60 });
    if (!rl.allowed) {
      return c.json({ ok: false, error: "Telemetry rate limit exceeded (60/min)" }, 429);
    }
    const parsedQuery = LatLonQuerySchema.safeParse({
      lat: c.req.query("lat"),
      lon: c.req.query("lon"),
      label: c.req.query("label"),
    });
    if (!parsedQuery.success) {
      return c.json({ ok: false, error: "Valid lat and lon query parameters are required" }, 400);
    }

    try {
      const telemetry = await fetchTelemetryWithCache({
        lat: parsedQuery.data.lat,
        lon: parsedQuery.data.lon,
        locationLabel: parsedQuery.data.label,
        db: c.env.DB,
        waitUntil: (p) => safeWaitUntil(c, p),
      });
      return c.json({ ok: true, data: telemetry });
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "telemetry_upstream_error",
          error: error instanceof Error ? error.message : "unknown",
        })
      );
      return c.json({ ok: false, error: "Live telemetry upstream unavailable" }, 502);
    }
  });

  // 4. Create or Update Household Profile (with cryptographic write-token protection)
  app.put("/api/v1/profile", async (c) => {
    const rl = await enforceRateLimit(c, { bucket: "profile", limit: 20, windowSeconds: 60 });
    if (!rl.allowed) {
      return c.json({ ok: false, error: "Rate limit exceeded. Try again shortly." }, 429);
    }

    const bodyResult = await parseSafeJsonBody(c.req.raw);
    if (!bodyResult.ok) {
      return c.json({ ok: false, error: bodyResult.error }, bodyResult.status);
    }

    const parsed = HouseholdProfileInputSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return c.json({ ok: false, error: "Invalid household profile payload" }, 422);
    }

    const input = parsed.data;
    const safeCity = sanitizeUserText(input.city_name, 80);
    const safeLocality = sanitizeUserText(input.locality ?? "", 120);
    const householdId = input.id ?? crypto.randomUUID();
    const nowSec = Math.floor(Date.now() / 1000);

    const existing = await c.env.DB.prepare("SELECT id, token_hash, created_at FROM households WHERE id = ?")
      .bind(householdId)
      .first<{ id: string; token_hash: string; created_at: number }>();

    let issuedWriteToken: string | undefined;
    let tokenHashToStore: string;

    if (existing) {
      const providedToken = c.req.header("X-Profile-Token") ?? "";
      const valid = await timingSafeEqualStrings(providedToken, existing.token_hash);
      if (!valid) {
        return c.json(
          { ok: false, error: "Forbidden: valid X-Profile-Token required to update this profile" },
          403
        );
      }
      tokenHashToStore = existing.token_hash;
    } else {
      const clientProvidedToken = c.req.header("X-Profile-Token")?.trim();
      const rawToken =
        clientProvidedToken && clientProvidedToken.length >= 24
          ? clientProvidedToken
          : generateSecureToken(32);
      issuedWriteToken = rawToken;
      tokenHashToStore = await sha256Hex(rawToken);
    }

    const statements: D1PreparedStatement[] = [
      c.env.DB.prepare(
        `INSERT INTO households (
          id, token_hash, city_name, locality, lat, lon, members_json,
          commute_mode, commute_km_daily, home_env_json, preferred_lang, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          city_name = excluded.city_name,
          locality = excluded.locality,
          lat = excluded.lat,
          lon = excluded.lon,
          members_json = excluded.members_json,
          commute_mode = excluded.commute_mode,
          commute_km_daily = excluded.commute_km_daily,
          home_env_json = excluded.home_env_json,
          preferred_lang = excluded.preferred_lang,
          updated_at = excluded.updated_at`
      ).bind(
        householdId,
        tokenHashToStore,
        safeCity,
        safeLocality,
        input.lat,
        input.lon,
        JSON.stringify(input.members),
        input.commute_mode,
        input.commute_km_daily,
        JSON.stringify(input.home_env),
        input.preferred_lang,
        existing?.created_at ?? nowSec,
        nowSec
      ),
    ];

    if (input.actions && input.actions.length > 0) {
      for (const action of input.actions) {
        statements.push(
          c.env.DB.prepare(
            `INSERT INTO household_actions (
              id, household_id, action_code, category, is_active,
              est_pm25_saved_ug, est_co2_saved_kg_week, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(household_id, action_code) DO UPDATE SET
              category = excluded.category,
              is_active = excluded.is_active,
              est_pm25_saved_ug = excluded.est_pm25_saved_ug,
              est_co2_saved_kg_week = excluded.est_co2_saved_kg_week,
              updated_at = excluded.updated_at`
          ).bind(
            crypto.randomUUID(),
            householdId,
            action.action_code,
            action.category,
            action.is_active ? 1 : 0,
            action.est_pm25_saved_ug,
            action.est_co2_saved_kg_week,
            nowSec
          )
        );
      }
    }

    await withD1Retry(() => c.env.DB.batch(statements));

    const savedRow = await c.env.DB.prepare("SELECT * FROM households WHERE id = ?")
      .bind(householdId)
      .first<HouseholdRow>();
    const savedActions = await c.env.DB.prepare(
      "SELECT action_code, category, is_active, est_pm25_saved_ug, est_co2_saved_kg_week, updated_at FROM household_actions WHERE household_id = ?"
    )
      .bind(householdId)
      .all<HouseholdActionRow>();

    if (!savedRow) {
      return c.json({ ok: false, error: "Profile persistence verification failed" }, 500);
    }

    return c.json(
      {
        ok: true,
        data: {
          profile: serializeHousehold(savedRow, savedActions.results ?? []),
          ...(issuedWriteToken ? { writeToken: issuedWriteToken } : {}),
        },
      },
      existing ? 200 : 201
    );
  });

  // 5. Hydrate Saved Household Profile + Active Hacks
  app.get("/api/v1/profile/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_REGEX.test(id)) {
      return c.json({ ok: false, error: "Invalid profile id format" }, 400);
    }

    const row = await c.env.DB.prepare("SELECT * FROM households WHERE id = ?")
      .bind(id)
      .first<HouseholdRow>();
    if (!row) {
      return c.json({ ok: false, error: "Household profile not found" }, 404);
    }

    const actions = await c.env.DB.prepare(
      "SELECT action_code, category, is_active, est_pm25_saved_ug, est_co2_saved_kg_week, updated_at FROM household_actions WHERE household_id = ?"
    )
      .bind(id)
      .all<HouseholdActionRow>();

    return c.json({
      ok: true,
      data: {
        profile: serializeHousehold(row, actions.results ?? []),
      },
    });
  });

  // 5b. Export & Delete Household Data (Right to Erasure / Privacy Compliance)
  app.delete("/api/v1/profile/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_REGEX.test(id)) {
      return c.json({ ok: false, error: "Invalid profile id format" }, 400);
    }

    const row = await c.env.DB.prepare("SELECT id, token_hash FROM households WHERE id = ?")
      .bind(id)
      .first<{ id: string; token_hash: string }>();
    if (!row) {
      return c.json({ ok: false, error: "Household profile not found" }, 404);
    }

    const providedToken = c.req.header("X-Profile-Token") ?? "";
    if (!(await timingSafeEqualStrings(providedToken, row.token_hash))) {
      return c.json({ ok: false, error: "Forbidden: valid X-Profile-Token required" }, 403);
    }

    await withD1Retry(() =>
      c.env.DB.prepare("DELETE FROM households WHERE id = ?").bind(id).run()
    );

    return c.json({ ok: true, data: { deleted: true, id } });
  });

  // 6. Generate Structured Family Routine Plan (Deterministic Math + Gemini Cascade)
  app.post("/api/v1/plan/generate", async (c) => {
    const rl = await enforceRateLimit(c, { bucket: "plan", limit: 10, windowSeconds: 60 });
    if (!rl.allowed) {
      return c.json({ ok: false, error: "Plan generation rate limit exceeded (10/min)" }, 429);
    }

    const bodyResult = await parseSafeJsonBody(c.req.raw);
    if (!bodyResult.ok) {
      return c.json({ ok: false, error: bodyResult.error }, bodyResult.status);
    }

    const parsed = PlanGenerateRequestSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return c.json({ ok: false, error: "Invalid plan generation payload" }, 422);
    }

    const input = parsed.data;
    const safeCity = sanitizeUserText(input.city_name, 80);
    const safeLocality = sanitizeUserText(input.locality ?? "", 120);

    if (detectPromptInjection(safeCity).flagged || detectPromptInjection(safeLocality).flagged) {
      return c.json({ ok: false, error: "Rejected disallowed input pattern" }, 400);
    }

    const telemetry = await fetchTelemetryWithCache({
      lat: input.lat,
      lon: input.lon,
      locationLabel: safeCity,
      db: c.env.DB,
      waitUntil: (p) => safeWaitUntil(c, p),
    });

    const simState = WhatIfSimStateSchema.parse(input.sim_state ?? {});
    const impact = calculateWhatIfImpact({
      outdoorPm25: telemetry.current.pm2_5,
      peakWindowPm25: telemetry.diurnal.peakInversion.avgPm25,
      cleanWindowPm25: telemetry.diurnal.cleanDispersion.avgPm25,
      commuteMode: input.commute_mode,
      commuteKmDaily: input.commute_km_daily,
      homeEnv: input.home_env,
      activeActionCodes: input.active_action_codes,
      simState,
    });

    const generated = await generateStructuredPlan({
      env: c.env,
      waitUntil: (p) => safeWaitUntil(c, p),
      telemetry,
      cityName: safeCity,
      locality: safeLocality,
      members: input.members,
      commuteMode: input.commute_mode,
      commuteKmDaily: input.commute_km_daily,
      homeEnv: input.home_env,
      lang: input.preferred_lang,
      impact,
      forceRefresh: input.force_refresh,
      fetchImpl: deps?.fetchImpl,
    });

    return c.json({
      ok: true,
      data: {
        ...generated,
        telemetrySummary: {
          naqi: telemetry.current.cpcb.displayNaqi,
          band: telemetry.current.cpcb.band,
          cleanWindow: telemetry.diurnal.cleanDispersion,
          peakWindow: telemetry.diurnal.peakInversion,
        },
        impact,
      },
    });
  });

  // 7. Contextual Grounded Q&A Drawer ("Ask VayuShield")
  app.post("/api/v1/chat", async (c) => {
    const rl = await enforceRateLimit(c, { bucket: "chat", limit: 15, windowSeconds: 60 });
    if (!rl.allowed) {
      return c.json({ ok: false, error: "Chat rate limit exceeded (15/min)" }, 429);
    }

    const bodyResult = await parseSafeJsonBody(c.req.raw);
    if (!bodyResult.ok) {
      return c.json({ ok: false, error: bodyResult.error }, bodyResult.status);
    }

    const parsed = ChatRequestSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return c.json({ ok: false, error: "Invalid chat request payload" }, 422);
    }

    const input = parsed.data;
    const safeQuestion = sanitizeUserText(input.question, 500);
    const injectionCheck = detectPromptInjection(safeQuestion);
    if (injectionCheck.flagged) {
      console.warn(
        JSON.stringify({
          event: "prompt_injection_blocked",
          route: "/api/v1/chat",
          reason: injectionCheck.reason,
        })
      );
      return c.json(
        {
          ok: false,
          error:
            "Question blocked by safety filter. Please ask specifically about local air quality, routines, or indoor protection.",
        },
        400
      );
    }

    const telemetry = await fetchTelemetryWithCache({
      lat: input.lat,
      lon: input.lon,
      locationLabel: sanitizeUserText(input.city_name, 80),
      db: c.env.DB,
      waitUntil: (p) => safeWaitUntil(c, p),
    });

    const simState = WhatIfSimStateSchema.parse(input.sim_state ?? {});
    const impact = calculateWhatIfImpact({
      outdoorPm25: telemetry.current.pm2_5,
      peakWindowPm25: telemetry.diurnal.peakInversion.avgPm25,
      cleanWindowPm25: telemetry.diurnal.cleanDispersion.avgPm25,
      commuteMode: input.commute_mode,
      commuteKmDaily: input.commute_km_daily,
      homeEnv: input.home_env,
      activeActionCodes: input.active_action_codes,
      simState,
    });

    const chatResult = await answerGroundedChat({
      env: c.env,
      question: safeQuestion,
      telemetry,
      cityName: sanitizeUserText(input.city_name, 80),
      members: input.members,
      commuteMode: input.commute_mode,
      homeEnv: input.home_env,
      lang: input.preferred_lang,
      impact,
      fetchImpl: deps?.fetchImpl,
    });

    return c.json({ ok: true, data: chatResult });
  });

  // 8. List Community / RWA Pledges & City Aggregates (1-min Workers Cache API)
  app.get("/api/v1/community/pledges", async (c) => {
    const rawCity = sanitizeUserText(c.req.query("city") ?? "", 80);
    const cacheStorage =
      typeof caches !== "undefined" ? (caches as unknown as { default?: Cache }).default : undefined;
    const cacheKey = new Request(
      `https://cache.vayushield.internal/pledges?city=${encodeURIComponent(rawCity.toLowerCase())}`
    );

    if (cacheStorage) {
      const hit = await cacheStorage.match(cacheKey);
      if (hit) {
        return c.json(await hit.json());
      }
    }

    const pledgesQuery = rawCity
      ? c.env.DB.prepare(
          "SELECT id, city_name, society_name, pledge_type, households_count, est_co2_saved_kg_month, est_pm_saved_g_month, created_at FROM community_pledges WHERE lower(city_name) = lower(?) ORDER BY created_at DESC LIMIT 25"
        ).bind(rawCity)
      : c.env.DB.prepare(
          "SELECT id, city_name, society_name, pledge_type, households_count, est_co2_saved_kg_month, est_pm_saved_g_month, created_at FROM community_pledges ORDER BY created_at DESC LIMIT 25"
        );

    const aggQuery = rawCity
      ? c.env.DB.prepare(
          "SELECT COUNT(*) AS pledge_count, COALESCE(SUM(households_count), 0) AS total_households, COALESCE(SUM(est_co2_saved_kg_month), 0) AS total_co2_kg_month, COALESCE(SUM(est_pm_saved_g_month), 0) AS total_pm_g_month FROM community_pledges WHERE lower(city_name) = lower(?)"
        ).bind(rawCity)
      : c.env.DB.prepare(
          "SELECT COUNT(*) AS pledge_count, COALESCE(SUM(households_count), 0) AS total_households, COALESCE(SUM(est_co2_saved_kg_month), 0) AS total_co2_kg_month, COALESCE(SUM(est_pm_saved_g_month), 0) AS total_pm_g_month FROM community_pledges"
        );

    const [pledgesRes, aggRes] = await Promise.all([
      pledgesQuery.all(),
      aggQuery.first<{
        pledge_count: number;
        total_households: number;
        total_co2_kg_month: number;
        total_pm_g_month: number;
      }>(),
    ]);

    const responseBody = {
      ok: true,
      data: {
        cityFilter: rawCity || "All Cities",
        totals: {
          pledgeCount: aggRes?.pledge_count ?? 0,
          totalHouseholds: aggRes?.total_households ?? 0,
          totalCo2KgMonth: Number((aggRes?.total_co2_kg_month ?? 0).toFixed(1)),
          totalPmGMonth: Number((aggRes?.total_pm_g_month ?? 0).toFixed(1)),
        },
        pledges: pledgesRes.results ?? [],
      },
    };

    if (cacheStorage) {
      safeWaitUntil(
        c,
        cacheStorage.put(
          cacheKey,
          new Response(JSON.stringify(responseBody), {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "public, max-age=60",
            },
          })
        )
      );
    }

    return c.json(responseBody);
  });

  // 9. Submit New Community / RWA Pledge
  app.post("/api/v1/community/pledges", async (c) => {
    const rl = await enforceRateLimit(c, { bucket: "pledge_write", limit: 5, windowSeconds: 60 });
    if (!rl.allowed) {
      return c.json({ ok: false, error: "Pledge submission rate limit exceeded (5/min)" }, 429);
    }

    const bodyResult = await parseSafeJsonBody(c.req.raw);
    if (!bodyResult.ok) {
      return c.json({ ok: false, error: bodyResult.error }, bodyResult.status);
    }

    const parsed = CommunityPledgeCreateSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return c.json({ ok: false, error: "Invalid pledge payload" }, 422);
    }

    const safeCity = sanitizeUserText(parsed.data.city_name, 80);
    const safeSociety = sanitizeUserText(parsed.data.society_name, 100);

    if (
      safeCity.length < 2 ||
      safeSociety.length < 3 ||
      detectPromptInjection(safeCity).flagged ||
      detectPromptInjection(safeSociety).flagged
    ) {
      return c.json({ ok: false, error: "Invalid or disallowed city/society name" }, 400);
    }

    // Always compute environmental savings server-side from verified catalog factors
    const savings = calculatePledgeMonthlySavings(
      parsed.data.pledge_type,
      parsed.data.households_count
    );
    const pledgeId = crypto.randomUUID();
    const nowSec = Math.floor(Date.now() / 1000);

    await withD1Retry(() =>
      c.env.DB.prepare(
        `INSERT INTO community_pledges (
          id, city_name, society_name, pledge_type, households_count,
          est_co2_saved_kg_month, est_pm_saved_g_month, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          pledgeId,
          safeCity,
          safeSociety,
          parsed.data.pledge_type,
          parsed.data.households_count,
          savings.co2KgMonth,
          savings.pmGMonth,
          nowSec
        )
        .run()
    );

    const cacheStorage =
      typeof caches !== "undefined" ? (caches as unknown as { default?: Cache }).default : undefined;
    if (cacheStorage) {
      safeWaitUntil(
        c,
        Promise.all([
          cacheStorage.delete(
            new Request(
              `https://cache.vayushield.internal/pledges?city=${encodeURIComponent(safeCity.toLowerCase())}`
            )
          ),
          cacheStorage.delete(new Request("https://cache.vayushield.internal/pledges?city=")),
        ])
      );
    }

    return c.json(
      {
        ok: true,
        data: {
          id: pledgeId,
          city_name: safeCity,
          society_name: safeSociety,
          pledge_type: parsed.data.pledge_type,
          households_count: parsed.data.households_count,
          est_co2_saved_kg_month: savings.co2KgMonth,
          est_pm_saved_g_month: savings.pmGMonth,
          created_at: nowSec,
        },
      },
      201
    );
  });

  // 10. Generate Localized WhatsApp / RWA Advisory Bulletin
  app.post("/api/v1/community/bulletin", async (c) => {
    const rl = await enforceRateLimit(c, { bucket: "bulletin", limit: 10, windowSeconds: 60 });
    if (!rl.allowed) {
      return c.json({ ok: false, error: "Bulletin rate limit exceeded (10/min)" }, 429);
    }

    const bodyResult = await parseSafeJsonBody(c.req.raw);
    if (!bodyResult.ok) {
      return c.json({ ok: false, error: bodyResult.error }, bodyResult.status);
    }

    const parsed = CommunityBulletinRequestSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return c.json({ ok: false, error: "Invalid bulletin payload" }, 422);
    }

    const safeCity = sanitizeUserText(parsed.data.city_name, 80);
    const safeSociety = sanitizeUserText(parsed.data.society_name, 100);

    if (detectPromptInjection(safeCity).flagged || detectPromptInjection(safeSociety).flagged) {
      return c.json({ ok: false, error: "Disallowed text detected in city or society name" }, 400);
    }

    const telemetry = await fetchTelemetryWithCache({
      lat: parsed.data.lat,
      lon: parsed.data.lon,
      locationLabel: safeCity,
      db: c.env.DB,
      waitUntil: (p) => safeWaitUntil(c, p),
    });

    const generated = await generateCommunityBulletin({
      env: c.env,
      cityName: safeCity,
      societyName: safeSociety,
      telemetry,
      lang: parsed.data.preferred_lang,
      activePledgeCount: parsed.data.active_pledge_count,
      householdsParticipating: parsed.data.households_participating,
      fetchImpl: deps?.fetchImpl,
    });

    return c.json({ ok: true, data: generated });
  });

  return app;
}

const app = createApp();
export type AppType = typeof app;

export default {
  fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext) {
    return app.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<WorkerEnv>;
