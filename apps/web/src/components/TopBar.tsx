import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Compass,
  Globe,
  Loader2,
  MapPin,
  Moon,
  Search,
  Shield,
  SlidersHorizontal,
  Sun,
} from "lucide-react";
import { CITY_HOTSPOTS, LANG_META, type SupportedLang } from "@vayushield/shared";
import { fetchGeocode, type ClientProfileState, type GeocodeSuggestion } from "../lib/api";
import { UI_COPY } from "../lib/aqi-theme";

interface TopBarProps {
  profile: ClientProfileState;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onChangeLang: (lang: SupportedLang) => void;
  onSelectLocation: (loc: { city_name: string; locality: string; lat: number; lon: number }) => void;
  onOpenProfileDrawer: () => void;
  isLoadingTelemetry: boolean;
}

export function TopBar({
  profile,
  theme,
  onToggleTheme,
  onChangeLang,
  onSelectLocation,
  onOpenProfileDrawer,
  isLoadingTelemetry,
}: TopBarProps) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<GeocodeSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const copy = UI_COPY[profile.preferred_lang];

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setShowDropdown(false);
      return;
    }

    const handle = window.setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetchGeocode(trimmed);
        setSuggestions(res);
        setShowDropdown(true);
      } catch {
        setSuggestions([]);
      } finally {
        setIsSearching(false);
      }
    }, 280);

    return () => window.clearTimeout(handle);
  }, [query]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  function handleUseGps() {
    if (!("geolocation" in navigator)) {
      setGpsStatus("Geolocation unavailable in this browser.");
      return;
    }
    setGpsStatus("Locating...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsStatus(null);
        onSelectLocation({
          city_name: "My Location",
          locality: `${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)}`,
          lat: Number(pos.coords.latitude.toFixed(4)),
          lon: Number(pos.coords.longitude.toFixed(4)),
        });
      },
      () => {
        setGpsStatus("Location permission declined. Pick a city pill below.");
        window.setTimeout(() => setGpsStatus(null), 4000);
      },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 300000 }
    );
  }

  const totalMembers =
    profile.members.toddlers + profile.members.adults + profile.members.seniors;

  return (
    <header className="no-print border-b border-line bg-surface">
      <div className="mx-auto max-w-7xl px-3 py-3 sm:px-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Top Mobile/Tablet Row: Brand Lockup + Right Utilities */}
          <div className="flex items-center justify-between gap-2 lg:contents">
            {/* Brand Lockup */}
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-3 lg:order-1">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-ink sm:h-10 sm:w-10">
                <Shield className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="whitespace-nowrap text-[15px] font-bold tracking-tight text-ink sm:text-lg">
                    VayuShield
                  </span>
                  <span className="hidden shrink-0 whitespace-nowrap rounded-md border border-line bg-surface-subtle px-2 py-0.5 text-xs font-medium text-ink-muted sm:inline-flex">
                    CPCB + WHO
                  </span>
                </div>
                <p className="hidden truncate text-xs text-ink-muted sm:block">
                  Physics-grounded winter smog &amp; indoor air strategist
                </p>
              </div>
            </div>

            {/* Right Utility Strip: Language, Theme, Profile Drawer Trigger */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2 lg:order-3">
              <label className="sr-only" htmlFor="lang-select">
                Preferred output language
              </label>
              <div className="relative inline-flex items-center">
                <Globe
                  className="pointer-events-none absolute left-2.5 top-1/2 hidden h-4 w-4 -translate-y-1/2 text-ink-muted min-[420px]:block"
                  aria-hidden="true"
                />
                <select
                  id="lang-select"
                  value={profile.preferred_lang}
                  onChange={(e) => onChangeLang(e.target.value as SupportedLang)}
                  className="vs-select min-h-[40px] cursor-pointer rounded-xl border border-line bg-surface py-2 pl-2.5 pr-6 text-xs font-medium leading-tight text-ink transition-colors hover:bg-surface-subtle min-[420px]:pl-8 min-[420px]:pr-7 sm:min-h-[44px] sm:py-2.5 sm:pr-8 sm:text-sm"
                >
                  {Object.values(LANG_META).map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.nativeLabel}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted sm:right-2.5"
                  aria-hidden="true"
                />
              </div>

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={
                  theme === "light"
                    ? "Switch to dark observatory theme"
                    : "Switch to daylight theme"
                }
                className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface text-ink transition-colors hover:bg-surface-subtle sm:h-11 sm:w-11"
              >
                {theme === "light" ? (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={onOpenProfileDrawer}
                aria-label={`${copy.profileBtn} (${totalMembers} members)`}
                className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-2.5 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-95 sm:h-11 sm:gap-2 sm:px-3.5"
              >
                <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden md:inline">{copy.profileBtn}</span>
                <span className="tabular-data rounded-md bg-black/15 px-1.5 py-0.5 text-xs">
                  {totalMembers}
                </span>
              </button>
            </div>
          </div>

          {/* Search & Location Controls (Full width on mobile/tablet, centered flex-1 on lg+) */}
          <div
            ref={containerRef}
            className="relative flex w-full min-w-0 items-center gap-2 lg:order-2 lg:max-w-md lg:flex-1"
          >
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label={copy.searchPlaceholder}
                placeholder={copy.searchPlaceholder}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => suggestions.length > 0 && setShowDropdown(true)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setShowDropdown(false);
                  }
                }}
                className="h-11 w-full min-w-0 rounded-xl border border-line bg-canvas pl-9 pr-9 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
              />
              {isSearching && (
                <Loader2
                  className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-ink-muted"
                  aria-hidden="true"
                />
              )}

              {showDropdown && suggestions.length > 0 && (
                <ul
                  role="listbox"
                  aria-label="City suggestions"
                  className="absolute left-0 right-0 top-12 z-40 max-h-72 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-lg"
                >
                  {suggestions.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectLocation({
                            city_name: item.name,
                            locality: item.state || item.countryCode,
                            lat: item.lat,
                            lon: item.lon,
                          });
                          setQuery("");
                          setShowDropdown(false);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-ink hover:bg-surface-subtle"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <MapPin className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                          <span className="truncate font-medium">{item.label}</span>
                        </span>
                        <span className="tabular-data shrink-0 text-xs text-ink-muted">
                          {item.lat.toFixed(2)}, {item.lon.toFixed(2)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button
              type="button"
              onClick={handleUseGps}
              aria-label={copy.useGps}
              className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle"
              title="Use browser geolocation"
            >
              <Compass className="h-4 w-4 text-accent" aria-hidden="true" />
              <span className="hidden min-[400px]:inline whitespace-nowrap">{copy.useGps}</span>
            </button>
          </div>
        </div>

        {/* Preset Hotspot Strip */}
        <div className="mt-3 flex flex-col gap-2 border-t border-line/70 pt-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div
            className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
            role="group"
            aria-label="Indian city hotspots"
          >
            {CITY_HOTSPOTS.map((hotspot) => {
              const isSelected =
                Math.abs(profile.lat - hotspot.lat) < 0.05 &&
                Math.abs(profile.lon - hotspot.lon) < 0.05;
              return (
                <button
                  key={hotspot.id}
                  type="button"
                  onClick={() =>
                    onSelectLocation({
                      city_name: hotspot.cityName,
                      locality: hotspot.locality,
                      lat: hotspot.lat,
                      lon: hotspot.lon,
                    })
                  }
                  aria-pressed={isSelected}
                  className={`inline-flex min-h-[38px] shrink-0 whitespace-nowrap cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    isSelected
                      ? "border-accent bg-accent-soft text-ink"
                      : "border-line bg-canvas text-ink-muted hover:bg-surface-subtle hover:text-ink"
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{hotspot.cityName}</span>
                </button>
              );
            })}
          </div>

          {(gpsStatus || isLoadingTelemetry) && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-ink-muted">
              {gpsStatus && (
                <span className="font-medium text-amber-700 dark:text-amber-300">{gpsStatus}</span>
              )}
              {isLoadingTelemetry && (
                <span className="inline-flex items-center gap-1.5 font-medium text-accent">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Updating Open-Meteo telemetry...
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
