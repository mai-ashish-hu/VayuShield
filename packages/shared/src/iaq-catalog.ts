import type { PledgeType } from "./schemas";

export interface IaqHackItem {
  code: string;
  category: "iaq_free" | "iaq_diy";
  costLabel: string;
  title: string;
  howTo: string;
  mechanism: string;
  defaultActive?: boolean;
}

export const IAQ_HACK_CATALOG: readonly IaqHackItem[] = [
  {
    code: "wet_mop",
    category: "iaq_free",
    costLabel: "₹0 Free",
    title: "Wet mop instead of dry jhadu sweeping",
    howTo: "Swap morning dry broom sweeping for damp microfiber or pocha mopping.",
    mechanism: "Prevents settled PM10/PM2.5 road dust from resuspending (+25 µg/m³ indoor spike).",
  },
  {
    code: "damp_towel_seal",
    category: "iaq_free",
    costLabel: "₹0 Free",
    title: "Damp rolled towel under door gaps during peak smog",
    howTo: "Place a damp rolled cotton towel along balcony & main door gaps during peak inversion hours.",
    mechanism: "Cuts outdoor-to-indoor particulate infiltration factor down toward 0.45.",
  },
  {
    code: "stop_incense",
    category: "iaq_free",
    costLabel: "₹0 Free",
    title: "Pause agarbatti, dhoop & scented candles indoors",
    howTo: "Use unlit natural flowers or electric diffusers during winter haze days.",
    mechanism: "Eliminates ~35 µg/m³ indoor ultrafine smoke load in closed winter rooms.",
  },
  {
    code: "stop_coils",
    category: "iaq_free",
    costLabel: "₹0 Free",
    title: "Replace mosquito coils with nets or window mesh",
    howTo: "Use bed nets or door screens instead of smoldering pyrethroid coils overnight.",
    mechanism: "Removes ~45 µg/m³ continuous overnight particulate emission in bedrooms.",
  },
  {
    code: "exhaust_lid_tadka",
    category: "iaq_free",
    costLabel: "₹0 Free",
    title: "Cover pots + run exhaust during tadka & frying",
    howTo: "Switch on kitchen exhaust 2 minutes before heating oil and keep lids half-closed.",
    mechanism: "Captures peak cooking PM2.5 (+40 µg/m³) and NO2 before it spreads to bedrooms.",
  },
  {
    code: "midday_ventilation",
    category: "iaq_free",
    costLabel: "₹0 Free",
    title: "20-min cross-ventilation strictly in Midday Clean Window",
    howTo: "Open opposite windows for 20 minutes during the lowest midday PM2.5 hours, then shut tight.",
    mechanism: "Flushes stale indoor CO2 while avoiding morning/late-night inversion spikes.",
  },
  {
    code: "balcony_weatherstrip",
    category: "iaq_diy",
    costLabel: "₹350–₹600 DIY",
    title: "EPDM foam weather-stripping tape on sliding doors",
    howTo: "Apply self-adhesive V-seal or D-profile EPDM rubber strips along balcony & window channels.",
    mechanism: "Permanently lowers air-leak infiltration factor by ~10 percentage points.",
  },
  {
    code: "diy_box_fan",
    category: "iaq_diy",
    costLabel: "₹1,400–₹2,200 DIY",
    title: "DIY MERV-13 / HEPA box-fan room scrubber",
    howTo: "Seal a MERV-13 or replacement HEPA filter to the intake of a 16-inch table/box fan with duct tape.",
    mechanism: "Provides ~45% effective single-room particulate reduction at 1/5th commercial purifier cost.",
  },
  {
    code: "wet_cloth_screen",
    category: "iaq_diy",
    costLabel: "₹150 DIY",
    title: "Damp cotton khadi curtain over open balcony grill",
    howTo: "Hang a misted light cotton curtain across ventilation grilles during dusty winds.",
    mechanism: "Acts as a coarse pre-filter trapping coarse dust and pollen (+8% capture assist).",
  },
] as const;

export interface CommunityPledgeMeta {
  type: PledgeType;
  label: string;
  description: string;
  co2KgPerHouseholdMonth: number;
  pmGramsPerHouseholdMonth: number;
}

export const COMMUNITY_PLEDGE_CATALOG: Record<PledgeType, CommunityPledgeMeta> = {
  no_leaf_burn: {
    type: "no_leaf_burn",
    label: "Zero Dry Leaf & Waste Burning",
    description: "Compost garden litter instead of open burning near boundary walls.",
    co2KgPerHouseholdMonth: 18.5,
    pmGramsPerHouseholdMonth: 240,
  },
  gate_anti_idling: {
    type: "gate_anti_idling",
    label: "Society Gate Engine-Off Policy",
    description: "Ask cabs, deliveries, and pickups to switch off engines at entry gates.",
    co2KgPerHouseholdMonth: 14.2,
    pmGramsPerHouseholdMonth: 62,
  },
  carpool: {
    type: "carpool",
    label: "2-Day Society Carpool / Metro Pact",
    description: "Share office/school runs twice a week across tower neighbors.",
    co2KgPerHouseholdMonth: 28.0,
    pmGramsPerHouseholdMonth: 85,
  },
  wet_sweep: {
    type: "wet_sweep",
    label: "Wet-Only Corridor & Basement Sweeping",
    description: "Ensure housekeeping sprinkles water or uses damp mops before sweeping.",
    co2KgPerHouseholdMonth: 4.5,
    pmGramsPerHouseholdMonth: 165,
  },
  clean_festival: {
    type: "clean_festival",
    label: "Zero Open Chulha / Clean Event Pact",
    description: "Switch guardroom winter heaters & society events from wood/coal to electric.",
    co2KgPerHouseholdMonth: 24.0,
    pmGramsPerHouseholdMonth: 290,
  },
};
