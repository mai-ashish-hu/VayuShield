# VayuShield

**Urban Air Action & Winter Smog Assistant** — turning live hyper-local pollutant forecasts into deterministic personal exposure math, diurnal clean-window family routines, budget-tiered indoor air quality (IAQ) actions, and community Resident Welfare Association (RWA) pacts.

- **Live Web App:** [https://vayushield.pages.dev/](https://vayushield.pages.dev/)
- **API Edge Worker:** `https://vayushield-api.vayushield-api.workers.dev`

---

## Key Features

- **Smog Pulse & Diurnal Window Engine:** Live 48-hour air quality telemetry (via Open-Meteo) converted into CPCB National Air Quality Index (NAQI) bands, WHO PM2.5 multiples, peak inversion hours, and clean dispersion ventilation windows.
- **Deterministic Exposure Math:** TypeScript physics engine calculating baseline vs. improved indoor PM2.5, daily inhaled PM2.5 saved (µg/day), cigarette-equivalent reduction, and monthly CO2 & rupee savings before any LLM call.
- **Grounded AI Family Routines & Q&A:** Structured 5-block daily plans, contextual "Ask VayuShield" chat, and localized RWA WhatsApp bulletins via the Gemini Interactions API (`gemini-4-hydrogen` primary with `gemini-3.5-flash-lite` fallback) and deterministic fallback when offline/rate-limited.
- **Multilingual Support:** English, Hindi (Devanagari), Marathi (Devanagari), and Hinglish.
- **Budget-Tiered Indoor Hacks:** Actionable IAQ interventions across `₹0 Free`, `DIY ₹500–₹2,500`, and `Device / CADR` tiers with interactive what-if simulation.
- **Community Hub & RWA Pledges:** City-filtered RWA pledges persisted in Cloudflare D1 with server-calculated monthly PM and CO2 savings.
- **Cross-Device Sync Without Accounts:** Zero-friction onboarding using UUID v4 + URL fragment sync (`#sync=<id>:<token>`) so tokens never touch server logs or `Referer` headers.

---

## Architecture

```text
Browser (React 19 + Vite + Tailwind CSS v4 on Cloudflare Pages)
   │
   ├── GET  /api/v1/geocode            ──▶ Cloudflare Worker (Hono + Zod)
   ├── GET  /api/v1/telemetry          ──▶ D1 aqi_cache (30m TTL) + Open-Meteo
   ├── PUT/GET/DELETE /api/v1/profile  ──▶ D1 households + household_actions
   ├── POST /api/v1/plan/generate      ──▶ Layer 1 Math Engine + D1 ai_plan_cache (2h TTL)
   │                                       └─▶ Gemini Interactions API / Deterministic Fallback
   ├── POST /api/v1/chat               ──▶ Grounded Q&A (Prompt Injection + Output Guardrails)
   └── GET/POST /api/v1/community/*    ──▶ D1 community_pledges + RWA WhatsApp Bulletins
```

---

## Monorepo Structure

```text
.
├── apps/
│   ├── api/                 # Hono Cloudflare Worker + D1 SQLite migrations & Worker tests
│   └── web/                 # React 19 + Vite + Tailwind v4 frontend (Cloudflare Pages)
├── packages/
│   └── shared/              # CPCB NAQI math engine, IAQ catalog, Zod schemas & security guardrails
├── tests/
│   ├── unit/                # Vitest unit tests for math engine & security sanitization
│   └── e2e/                 # Playwright E2E, responsive viewport & Axe WCAG 2.2 AA tests
├── playwright.config.ts
├── pnpm-workspace.yaml
└── vitest.unit.config.ts
```

---

## Security & Privacy Highlights

- **Zero Client Secrets:** `GEMINI_API_KEY` and `RATE_LIMIT_SALT` are stored strictly in Cloudflare Worker Secrets (`wrangler secret put`) and local `.dev.vars` (gitignored, never bundled into the client).
- **Cryptographic Profile Ownership:** Household updates (`PUT`) and erasure (`DELETE`) require an `X-Profile-Token` verified against a SHA-256 `token_hash` using `crypto.subtle.timingSafeEqual`.
- **Strict CORS & Security Headers:** Production CORS is locked to `https://vayushield.pages.dev` with cross-origin mutation blocking (`403`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Cross-Origin-Opener-Policy: same-origin`, and strict CSP (`default-src 'self'`, `script-src 'self'`, `font-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`).
- **OWASP LLM Top 10 Defense-in-Depth:**
  - **Prompt Injection Defense:** Strips invisible/bidi Unicode controls, detects override/obfuscated/base64/token-amplification attempts, and isolates untrusted input in escaped XML boundaries.
  - **Output & Medical Guardrails:** Strict JSON Schema + Zod validation, prototype-pollution key stripping (`__proto__`, `constructor`, `prototype`), API key/URL redaction, HTML tag stripping, and medical-diagnosis blocking.
  - **Abuse & DoS Controls:** D1-backed IP rate limiting across endpoints (`429 Retry-After`), 64 KB streaming JSON body cap, `8s` upstream timeouts, and strict Cloudflare AI Gateway URL allowlisting.
- **Parameterized SQL:** All D1 queries use prepared statements with `.bind(...)`.

---

## Local Development

### Prerequisites

- Node.js 20+
- `pnpm` (`12.x`)
- A Google Gemini API key (optional — deterministic fallbacks work without a key)

### Setup & Run

```bash
# 1. Install dependencies
pnpm install

# 2. Configure local Worker secrets in apps/api/.dev.vars (never commit this file)
cat <<'EOF' > apps/api/.dev.vars
GEMINI_API_KEY=your-gemini-api-key
RATE_LIMIT_SALT=replace-with-a-random-32-char-string
ENVIRONMENT=development
EOF
chmod 600 apps/api/.dev.vars

# 3. Apply local D1 SQLite migrations
pnpm --filter @vayushield/api db:migrate:local

# 4. Start both the Worker API (port 8787) and Vite frontend (port 5173)
pnpm dev
```

---

## Testing & Verification

```bash
# Typecheck all packages
pnpm typecheck

# Run unit + Worker/D1 integration tests
pnpm test

# Run Playwright E2E + Axe accessibility + responsive checks
pnpm test:e2e

# Production build
pnpm build
```

---

## License

Built for hackathon & educational demonstration purposes.
