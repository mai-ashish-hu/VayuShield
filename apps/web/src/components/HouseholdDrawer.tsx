import { useEffect, useRef, useState } from "react";
import { Check, Copy, Loader2, ShieldCheck, Trash2, X } from "lucide-react";
import type {
  CommuteMode,
  CookingSetup,
  FloorLevel,
  PurifierOwned,
  SealingQuality,
  SensitiveCondition,
} from "@vayushield/shared";
import type { ClientProfileState } from "../lib/api";

interface HouseholdDrawerProps {
  open: boolean;
  profile: ClientProfileState;
  savedId?: string;
  writeToken?: string;
  isSaving: boolean;
  onClose: () => void;
  onSave: (nextProfile: ClientProfileState) => Promise<void>;
  onDeleteAccount: () => Promise<void>;
}

const SENSITIVE_OPTIONS: { id: SensitiveCondition; label: string }[] = [
  { id: "asthma", label: "Asthma" },
  { id: "copd", label: "COPD" },
  { id: "cardiac", label: "Cardiac" },
  { id: "allergy", label: "Dust / Sinus Allergy" },
];

export function HouseholdDrawer({
  open,
  profile,
  savedId,
  writeToken,
  isSaving,
  onClose,
  onSave,
  onDeleteAccount,
}: HouseholdDrawerProps) {
  const [draft, setDraft] = useState<ClientProfileState>(profile);
  const [copiedLink, setCopiedLink] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) {
      setDraft(profile);
      setStatusMessage(null);
      window.setTimeout(() => closeBtnRef.current?.focus(), 40);
    }
    // Only reset draft & feedback when opening the drawer, not when parent saves profile
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function toggleCondition(cond: SensitiveCondition) {
    setDraft((prev) => {
      const exists = prev.members.sensitive_conditions.includes(cond);
      return {
        ...prev,
        members: {
          ...prev.members,
          sensitive_conditions: exists
            ? prev.members.sensitive_conditions.filter((c) => c !== cond)
            : [...prev.members.sensitive_conditions, cond],
        },
      };
    });
  }

  async function handleCopySyncLink() {
    if (!savedId) return;
    // Use URL fragment (#sync=...) so tokens are never sent to server access logs or Referer headers
    const hashPayload = writeToken ? `${savedId}:${writeToken}` : savedId;
    const syncUrl = `${window.location.origin}/#sync=${encodeURIComponent(hashPayload)}`;
    await navigator.clipboard.writeText(syncUrl);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2500);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);
    try {
      await onSave(draft);
      setStatusMessage("Saved to Cloudflare D1 & synced to routine planner.");
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Could not save profile.");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby="household-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-lg flex-col border-l border-line bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 id="household-drawer-title" className="text-lg font-bold text-ink">
              Household &amp; Home Profile
            </h2>
            <p className="text-xs text-ink-muted">
              Zero-signup anonymous D1 sync · {draft.city_name} ({draft.locality || "Center"})
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close household profile drawer"
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-line bg-canvas text-ink hover:bg-surface-subtle"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* Family Composition */}
          <fieldset className="space-y-3 rounded-xl border border-line bg-canvas p-4">
            <legend className="px-1 text-sm font-semibold text-ink">Family Composition</legend>
            <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-3">
              <label className="flex flex-col justify-between text-xs font-medium text-ink-muted">
                <span>Children (&lt;12)</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={draft.members.toddlers}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      members: { ...p.members, toddlers: Math.max(0, Math.min(10, Number(e.target.value) || 0)) },
                    }))
                  }
                  className="tabular-data mt-1 h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"
                />
              </label>
              <label className="flex flex-col justify-between text-xs font-medium text-ink-muted">
                <span>Adults (12–59)</span>
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={draft.members.adults}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      members: { ...p.members, adults: Math.max(1, Math.min(15, Number(e.target.value) || 1)) },
                    }))
                  }
                  className="tabular-data mt-1 h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"
                />
              </label>
              <label className="flex flex-col justify-between text-xs font-medium text-ink-muted">
                <span>Seniors (60+)</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={draft.members.seniors}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      members: { ...p.members, seniors: Math.max(0, Math.min(10, Number(e.target.value) || 0)) },
                    }))
                  }
                  className="tabular-data mt-1 h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  checked={draft.members.pregnant}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      members: { ...p.members, pregnant: e.target.checked },
                    }))
                  }
                  className="h-4 w-4 accent-emerald-700"
                />
                Pregnant member
              </label>
              {SENSITIVE_OPTIONS.map((opt) => {
                const active = draft.members.sensitive_conditions.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleCondition(opt.id)}
                    aria-pressed={active}
                    className={`min-h-[40px] cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? "border-accent bg-accent-soft text-ink"
                        : "border-line bg-surface text-ink-muted hover:text-ink"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Daily Mobility */}
          <fieldset className="space-y-3 rounded-xl border border-line bg-canvas p-4">
            <legend className="px-1 text-sm font-semibold text-ink">Daily Mobility &amp; Commute</legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-ink-muted">
                Primary Commute Mode
                <select
                  value={draft.commute_mode}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, commute_mode: e.target.value as CommuteMode }))
                  }
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm leading-snug text-ink"
                >
                  <option value="two_wheeler">2-Wheeler (Scooter / Bike)</option>
                  <option value="car">Solo Petrol / Diesel Car</option>
                  <option value="cab">Auto-Rickshaw / Cab</option>
                  <option value="transit">Metro / Electric Bus</option>
                  <option value="walk">Walk / Bicycle</option>
                  <option value="wfh">Work From Home</option>
                </select>
              </label>

              <label className="block text-xs font-medium text-ink-muted">
                Round-Trip Daily Distance (km)
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={draft.commute_km_daily}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      commute_km_daily: Math.max(0, Math.min(200, Number(e.target.value) || 0)),
                    }))
                  }
                  className="tabular-data mt-1 h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"
                />
              </label>
            </div>
          </fieldset>

          {/* Home Environment */}
          <fieldset className="space-y-3 rounded-xl border border-line bg-canvas p-4">
            <legend className="px-1 text-sm font-semibold text-ink">Home &amp; Indoor Sources</legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-ink-muted">
                Floor Level
                <select
                  value={draft.home_env.floor_level}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      home_env: { ...p.home_env, floor_level: e.target.value as FloorLevel },
                    }))
                  }
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm leading-snug text-ink"
                >
                  <option value="ground_low">Ground / 1st–2nd Floor</option>
                  <option value="mid_rise">Mid-Rise (3rd–8th Floor)</option>
                  <option value="high_rise">High-Rise (9th Floor+)</option>
                </select>
              </label>

              <label className="block text-xs font-medium text-ink-muted">
                Window Sealing Quality
                <select
                  value={draft.home_env.sealing}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      home_env: { ...p.home_env, sealing: e.target.value as SealingQuality },
                    }))
                  }
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm leading-snug text-ink"
                >
                  <option value="drafty">Drafty (Gaps / Louvers)</option>
                  <option value="standard">Standard Aluminum / Wood</option>
                  <option value="sealed">Well-Sealed uPVC</option>
                </select>
              </label>

              <label className="block text-xs font-medium text-ink-muted">
                Kitchen Cooking Setup
                <select
                  value={draft.home_env.cooking}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      home_env: { ...p.home_env, cooking: e.target.value as CookingSetup },
                    }))
                  }
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm leading-snug text-ink"
                >
                  <option value="lpg_no_chimney">LPG without Chimney</option>
                  <option value="lpg_chimney">LPG with Exhaust / Chimney</option>
                  <option value="induction">Induction / Electric</option>
                  <option value="biomass">Biomass / Wood Chulha</option>
                </select>
              </label>

              <label className="block text-xs font-medium text-ink-muted">
                Air Purifier Owned
                <select
                  value={draft.home_env.purifier}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      home_env: { ...p.home_env, purifier: e.target.value as PurifierOwned },
                    }))
                  }
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm leading-snug text-ink"
                >
                  <option value="none">None</option>
                  <option value="single_room">1 Room HEPA Purifier</option>
                  <option value="multi_room">Multi-Room Purifiers</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  checked={draft.home_env.incense}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      home_env: { ...p.home_env, incense: e.target.checked },
                    }))
                  }
                  className="h-4 w-4 accent-emerald-700"
                />
                Daily Agarbatti / Dhoop
              </label>
              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  checked={draft.home_env.coils}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      home_env: { ...p.home_env, coils: e.target.checked },
                    }))
                  }
                  className="h-4 w-4 accent-emerald-700"
                />
                Mosquito Coils
              </label>
              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  checked={draft.home_env.candles}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      home_env: { ...p.home_env, candles: e.target.checked },
                    }))
                  }
                  className="h-4 w-4 accent-emerald-700"
                />
                Scented Candles
              </label>
            </div>
          </fieldset>

          {/* Sync & Privacy Controls */}
          {savedId && (
            <div className="rounded-xl border border-line bg-surface-subtle p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
                <span>Anonymous Cryptographic Sync &amp; Privacy Control</span>
              </div>
              <p className="text-xs text-ink-muted">
                Your profile uses a 128-bit UUID + SHA-256 hashed write token with zero email or phone collection.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopySyncLink}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-ink hover:bg-canvas"
                >
                  {copiedLink ? (
                    <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {copiedLink ? "Sync Link Copied" : "Copy Sync Link"}
                </button>
                {writeToken && (
                  <button
                    type="button"
                    onClick={onDeleteAccount}
                    className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-red-300 bg-surface px-3 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Erase Profile from D1
                  </button>
                )}
              </div>
            </div>
          )}

          {statusMessage && (
            <p role="status" className="text-xs font-medium text-accent">
              {statusMessage}
            </p>
          )}

          <div className="sticky bottom-0 grid grid-cols-2 gap-2 border-t border-line bg-surface pt-3 pb-1 sm:flex sm:items-center sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="h-11 cursor-pointer rounded-xl border border-line bg-canvas px-4 text-sm font-medium text-ink hover:bg-surface-subtle"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink hover:opacity-95 disabled:opacity-60 sm:px-5"
            >
              {isSaving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Save &amp; Sync Profile
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
