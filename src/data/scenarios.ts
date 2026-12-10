import { HourlyWeatherPoint, IrrigationZone, LockoutPolicy, StationPreset, WeatherDataset } from '../types/irrigation';

export const DEFAULT_POLICY: LockoutPolicy = {
  lookaheadHours: 24,
  rainDepthThresholdMm: 5.0,
  rainProbabilityGatePct: 60,
  past24hCarryoverMm: 8.0,
  maxWindSpeedKmh: 28,
  criticalWiltingOverrideEnabled: true,
  criticalVwcFloorPct: 15,
  hardwareRainSensorTripped: false,
  effectiveRainFactor: 0.8,
  waterCostPerM3: 1.45,
};

export const DEFAULT_ZONES: IrrigationZone[] = [
  {
    id: 'zone-1',
    name: 'Zone 1 — Vineyard Block A',
    crop: 'Pinot Noir Wine Grapes',
    soilType: 'Loam',
    emitterType: 'Drip',
    areaM2: 420,
    flowRateLpm: 22,
    cropCoefficientKc: 0.75,
    rootDepthMm: 600,
    fieldCapacityPct: 34,
    wiltingPointPct: 14,
    madPct: 0.5,
    initialVwcPct: 22.8,
    fixedDailyMinutes: 45,
    fixedStartHour: 6,
    manualOverrideActive: false,
  },
  {
    id: 'zone-2',
    name: 'Zone 2 — Brassica Row Beds',
    crop: 'Organic Broccoli & Kale',
    soilType: 'Sandy Loam',
    emitterType: 'Micro-Spray',
    areaM2: 310,
    flowRateLpm: 34,
    cropCoefficientKc: 1.05,
    rootDepthMm: 350,
    fieldCapacityPct: 26,
    wiltingPointPct: 10,
    madPct: 0.45,
    initialVwcPct: 15.2,
    fixedDailyMinutes: 35,
    fixedStartHour: 5,
    manualOverrideActive: false,
  },
  {
    id: 'zone-3',
    name: 'Zone 3 — Citrus Orchard South',
    crop: 'Meyer Lemon & Valencia',
    soilType: 'Clay Loam',
    emitterType: 'Bubbler',
    areaM2: 680,
    flowRateLpm: 40,
    cropCoefficientKc: 0.85,
    rootDepthMm: 750,
    fieldCapacityPct: 38,
    wiltingPointPct: 18,
    madPct: 0.5,
    initialVwcPct: 26.5,
    fixedDailyMinutes: 50,
    fixedStartHour: 7,
    manualOverrideActive: false,
  },
  {
    id: 'zone-4',
    name: 'Zone 4 — Turfgrass Commons',
    crop: 'Perennial Ryegrass',
    soilType: 'Silty Loam',
    emitterType: 'Rotor',
    areaM2: 540,
    flowRateLpm: 48,
    cropCoefficientKc: 0.9,
    rootDepthMm: 250,
    fieldCapacityPct: 32,
    wiltingPointPct: 13,
    madPct: 0.45,
    initialVwcPct: 21.4,
    fixedDailyMinutes: 30,
    fixedStartHour: 4,
    manualOverrideActive: false,
  },
];

export const STATION_PRESETS: StationPreset[] = [
  { id: 'salinas', name: 'Salinas Valley', region: 'California, US', lat: 36.6777, lon: -121.6555 },
  { id: 'willamette', name: 'Willamette Valley', region: 'Oregon, US', lat: 44.9429, lon: -123.0351 },
  { id: 'fresno', name: 'San Joaquin Station', region: 'California, US', lat: 36.7378, lon: -119.7871 },
  { id: 'yakima', name: 'Yakima Basin', region: 'Washington, US', lat: 46.6021, lon: -120.5059 },
  { id: 'wageningen', name: 'Wageningen Field Lab', region: 'Netherlands', lat: 51.9692, lon: 5.6654 },
  { id: 'almeria', name: 'Almería Basin', region: 'Spain', lat: 36.834, lon: -2.4637 },
];

function buildDiurnalHourly(
  rainCurve: (h: number) => { mm: number; pop: number },
  tempBase: number,
  tempAmp: number,
  humidityBase: number,
  windCurve: (h: number) => number,
  et0Peak: number
): HourlyWeatherPoint[] {
  const points: HourlyWeatherPoint[] = [];
  for (let h = 0; h < 48; h++) {
    const hourOfDay = h % 24;
    const dayIdx = Math.floor(h / 24) + 1;
    // Solar diurnal curve peaks at 14:00
    const solarWave = Math.max(0, Math.sin(((hourOfDay - 6) / 14) * Math.PI));
    const temp = Number((tempBase + tempAmp * Math.sin(((hourOfDay - 9) / 24) * 2 * Math.PI)).toFixed(1));
    const { mm, pop } = rainCurve(h);
    const humidity = Math.min(98, Math.max(22, Math.round(humidityBase - solarWave * 22 + (mm > 0 ? 18 : 0))));
    const wind = Number(windCurve(h).toFixed(1));
    // Cloud attenuation lowers ET0 during rain
    const cloudFactor = mm > 0.2 ? 0.35 : pop > 55 ? 0.65 : 1.0;
    const et0 = Number((solarWave * et0Peak * cloudFactor + 0.02).toFixed(3));

    points.push({
      hourIndex: h,
      timestampLabel: `${String(hourOfDay).padStart(2, '0')}:00`,
      dayLabel: `Day ${dayIdx}`,
      precipitationMm: Number(mm.toFixed(2)),
      rainProbabilityPct: Math.round(pop),
      temperatureC: temp,
      humidityPct: humidity,
      windSpeedKmh: wind,
      et0MmHr: et0,
    });
  }
  return points;
}

export const CASE_STUDY_SCENARIOS: WeatherDataset[] = [
  {
    id: 'pacific-front',
    name: 'Incoming Pacific Front',
    locationLabel: 'Salinas Valley, CA (Case Trial A)',
    coordinates: { lat: 36.6777, lon: -121.6555 },
    description:
      'Frontal rain band arrives at T+10h delivering 14.8 mm over 9 hours (peak 86% PoP). Demonstrates predictive pre-rain suppression before morning valve dispatch.',
    past24hRainMm: 1.2,
    source: 'scenario',
    hourly: buildDiurnalHourly(
      (h) => {
        if (h >= 10 && h <= 18) {
          const shape = Math.sin(((h - 9.5) / 9.5) * Math.PI);
          return { mm: Math.max(0.3, shape * 2.6), pop: Math.min(92, 62 + shape * 26) };
        }
        if (h >= 8 && h < 10) return { mm: 0.2, pop: 48 };
        if (h > 18 && h <= 21) return { mm: 0.3, pop: 44 };
        if (h >= 34 && h <= 37) return { mm: 0.4, pop: 32 };
        return { mm: 0, pop: 12 };
      },
      16.5,
      4.5,
      74,
      (h) => (h >= 9 && h <= 18 ? 19 + Math.sin(h) * 4 : 11 + Math.cos(h / 3) * 2),
      0.34
    ),
  },
  {
    id: 'light-drizzle',
    name: 'Light Drizzle False-Alarm',
    locationLabel: 'Willamette Valley, OR (Case Trial B)',
    coordinates: { lat: 44.9429, lon: -123.0351 },
    description:
      'Coastal marine mist produces 2.1 mm total rainfall across 24 hours at 42% PoP. Stays below the 5.0 mm lock-out gate so irrigation proceeds with ET-trimmed runtime.',
    past24hRainMm: 0.5,
    source: 'scenario',
    hourly: buildDiurnalHourly(
      (h) => {
        if (h >= 12 && h <= 17) return { mm: 0.35, pop: 42 };
        if (h >= 30 && h <= 33) return { mm: 0.2, pop: 28 };
        return { mm: 0, pop: 15 };
      },
      19.0,
      5.2,
      68,
      (h) => 12 + Math.sin(h / 4) * 3,
      0.46
    ),
  },
  {
    id: 'heatwave-deficit',
    name: 'Dry Heatwave Deficit',
    locationLabel: 'San Joaquin Station, CA (Case Trial C)',
    coordinates: { lat: 36.7378, lon: -119.7871 },
    description:
      'Clear skies with 36.4°C peak temperature and high vapor pressure deficit (ET₀ = 7.1 mm/day). Zero rain lock-out; valves dispatch calibrated precision irrigation.',
    past24hRainMm: 0.0,
    source: 'scenario',
    hourly: buildDiurnalHourly(
      () => ({ mm: 0, pop: 4 }),
      27.8,
      8.6,
      36,
      (h) => 10 + Math.sin(h / 5) * 4,
      0.78
    ),
  },
  {
    id: 'post-storm-carryover',
    name: 'Post-Storm Saturation Carryover',
    locationLabel: 'Wageningen Field Lab, NL (Case Trial D)',
    coordinates: { lat: 51.9692, lon: 5.6654 },
    description:
      '18.4 mm fell over the past 24 hours with 2.4 mm trailing showers ahead. Demonstrates historical rainfall carryover lock-out preventing over-saturation and nitrate leaching.',
    past24hRainMm: 18.4,
    source: 'scenario',
    hourly: buildDiurnalHourly(
      (h) => {
        if (h >= 2 && h <= 6) return { mm: 0.48, pop: 55 };
        if (h >= 24 && h <= 27) return { mm: 0.3, pop: 38 };
        return { mm: 0, pop: 18 };
      },
      14.2,
      3.4,
      84,
      (h) => 17 + Math.cos(h / 2) * 5,
      0.26
    ),
  },
  {
    id: 'wind-drift-event',
    name: 'High-Wind Drift Interlock',
    locationLabel: 'Yakima Basin, WA (Case Trial E)',
    coordinates: { lat: 46.6021, lon: -120.5059 },
    description:
      'Dry afternoon gusts reach 35 km/h during peak evaporative demand. Overhead micro-spray and rotor zones engage wind lock-out while sub-canopy drip lines continue.',
    past24hRainMm: 0.0,
    source: 'scenario',
    hourly: buildDiurnalHourly(
      (h) => (h >= 19 && h <= 21 ? { mm: 0.3, pop: 25 } : { mm: 0, pop: 8 }),
      23.5,
      6.4,
      44,
      (h) => (h >= 4 && h <= 16 ? 31 + Math.sin(h / 2) * 5.2 : 16 + Math.cos(h / 3) * 3),
      0.62
    ),
  },
];
