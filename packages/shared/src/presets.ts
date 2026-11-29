import type { SupportedLang } from "./schemas";

export interface CityHotspot {
  id: string;
  cityName: string;
  locality: string;
  stateLabel: string;
  lat: number;
  lon: number;
  smogContext: string;
}

export const CITY_HOTSPOTS: readonly CityHotspot[] = [
  {
    id: "delhi-ncr",
    cityName: "Delhi NCR",
    locality: "Connaught Place / Central Delhi",
    stateLabel: "Delhi",
    lat: 28.6139,
    lon: 77.209,
    smogContext: "Winter thermal inversion + regional biomass & arterial traffic",
  },
  {
    id: "lucknow",
    cityName: "Lucknow",
    locality: "Gomti Nagar",
    stateLabel: "Uttar Pradesh",
    lat: 26.8467,
    lon: 80.9462,
    smogContext: "Indo-Gangetic plain boundary-layer trapping & urban dust",
  },
  {
    id: "patna",
    cityName: "Patna",
    locality: "Boring Road",
    stateLabel: "Bihar",
    lat: 25.5941,
    lon: 85.1376,
    smogContext: "River-basin winter haze, road dust & solid-fuel emissions",
  },
  {
    id: "mumbai",
    cityName: "Mumbai",
    locality: "Bandra Kurla Complex",
    stateLabel: "Maharashtra",
    lat: 19.076,
    lon: 72.8777,
    smogContext: "Coastal sea-breeze inversion & construction corridor particulates",
  },
  {
    id: "bengaluru",
    cityName: "Bengaluru",
    locality: "Indiranagar",
    stateLabel: "Karnataka",
    lat: 12.9716,
    lon: 77.5946,
    smogContext: "Plateau dispersion baseline with corridor rush-hour NO2",
  },
  {
    id: "kolkata",
    cityName: "Kolkata",
    locality: "Salt Lake / Park Street",
    stateLabel: "West Bengal",
    lat: 22.5726,
    lon: 88.3639,
    smogContext: "Deltaic evening calm trapping vehicular & winter heating smoke",
  },
] as const;

export const LANG_META: Record<
  SupportedLang,
  { code: SupportedLang; label: string; nativeLabel: string; speechLocale: string }
> = {
  en: { code: "en", label: "English", nativeLabel: "English", speechLocale: "en-IN" },
  hi: { code: "hi", label: "Hindi", nativeLabel: "हिन्दी", speechLocale: "hi-IN" },
  mr: { code: "mr", label: "Marathi", nativeLabel: "मराठी", speechLocale: "mr-IN" },
  hinglish: { code: "hinglish", label: "Hinglish", nativeLabel: "Hinglish", speechLocale: "en-IN" },
};
