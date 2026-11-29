PRAGMA foreign_keys = ON;

-- 1. Household Profiles (Anonymous token-based, zero-friction onboarding + SHA-256 write-token ownership)
CREATE TABLE IF NOT EXISTS households (
  id TEXT PRIMARY KEY,                         -- UUID v4 generated via Web Crypto
  token_hash TEXT NOT NULL,                    -- SHA-256 hex digest of write capability token
  city_name TEXT NOT NULL,
  locality TEXT,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  members_json TEXT NOT NULL,                  -- JSON: { toddlers, adults, seniors, pregnant, sensitive_conditions: [] }
  commute_mode TEXT NOT NULL,                  -- 'car' | 'two_wheeler' | 'cab' | 'transit' | 'walk' | 'wfh'
  commute_km_daily REAL NOT NULL DEFAULT 10,
  home_env_json TEXT NOT NULL,                 -- JSON: { floor_level, sealing, cooking, purifier, incense, coils, room_dimensions }
  preferred_lang TEXT NOT NULL DEFAULT 'en',   -- 'en' | 'hi' | 'mr' | 'hinglish'
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- 2. Live Air Quality Telemetry Cache (30-min TTL per ~1.1km rounded grid cell)
CREATE TABLE IF NOT EXISTS aqi_cache (
  grid_key TEXT PRIMARY KEY,                   -- Format: "28.61_77.21"
  city_label TEXT,
  payload_json TEXT NOT NULL,                  -- Normalized 48h telemetry + CPCB NAQI + clean windows
  fetched_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_aqi_cache_expires ON aqi_cache(expires_at);

-- 3. AI Plan Cache (Prevents redundant Gemini calls & stays fast under judge traffic)
CREATE TABLE IF NOT EXISTS ai_plan_cache (
  cache_key TEXT PRIMARY KEY,                  -- SHA-256 of (grid_key + 2hr_bucket + profile_hash + lang)
  model_used TEXT NOT NULL,
  plan_json TEXT NOT NULL,                     -- Validated Gemini structured JSON response
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_plan_expires ON ai_plan_cache(expires_at);

-- 4. Indoor Hack & Simulator State (Persisted user checkboxes & impact tracking)
CREATE TABLE IF NOT EXISTS household_actions (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  action_code TEXT NOT NULL,                   -- e.g., 'wet_mop', 'stop_incense', 'metro_swap_3d'
  category TEXT NOT NULL,                      -- 'iaq_free' | 'iaq_diy' | 'commute' | 'cooking' | 'mask'
  is_active INTEGER NOT NULL DEFAULT 1,
  est_pm25_saved_ug REAL NOT NULL DEFAULT 0,
  est_co2_saved_kg_week REAL NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE,
  UNIQUE(household_id, action_code)
);
CREATE INDEX IF NOT EXISTS idx_household_actions_hh ON household_actions(household_id);

-- 5. Community / RWA Pledges (Powers live neighborhood impact board)
CREATE TABLE IF NOT EXISTS community_pledges (
  id TEXT PRIMARY KEY,
  city_name TEXT NOT NULL,
  society_name TEXT NOT NULL,                  -- e.g., "Sector 62 RWA, Noida"
  pledge_type TEXT NOT NULL,                   -- 'no_leaf_burn' | 'gate_anti_idling' | 'carpool' | 'wet_sweep' | 'clean_festival'
  households_count INTEGER NOT NULL DEFAULT 1,
  est_co2_saved_kg_month REAL NOT NULL,
  est_pm_saved_g_month REAL NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pledges_city ON community_pledges(city_name, created_at DESC);

-- 6. Lightweight IP Rate Limiting Window (Protects Gemini quota & D1 writes across all isolates)
CREATE TABLE IF NOT EXISTS rate_limits (
  rate_key TEXT PRIMARY KEY,                   -- Format: "<bucket>:<ip_hash>:<minute_bucket>"
  hit_count INTEGER NOT NULL DEFAULT 1,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rate_limits_expires ON rate_limits(expires_at);
