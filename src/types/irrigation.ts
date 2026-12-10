export type SoilType = 'Sandy Loam' | 'Loam' | 'Silty Loam' | 'Clay Loam';

export type EmitterType = 'Drip' | 'Micro-Spray' | 'Bubbler' | 'Rotor';

export type ZoneVerdict =
  | 'LOCKED_OUT'
  | 'TRIMMED'
  | 'SCHEDULED'
  | 'CRITICAL_PULSE'
  | 'MANUAL_OVERRIDE'
  | 'SATURATED';

export type DataSourceMode = 'scenario' | 'live';

export interface HourlyWeatherPoint {
  hourIndex: number; // 0..47
  timestampLabel: string; // e.g., "06:00"
  dayLabel: string; // e.g., "Day 1" or "Tue"
  precipitationMm: number; // mm in this hour
  rainProbabilityPct: number; // 0..100
  temperatureC: number;
  humidityPct: number;
  windSpeedKmh: number;
  et0MmHr: number; // FAO-56 hourly reference evapotranspiration (mm/hr)
}

export interface WeatherDataset {
  id: string;
  name: string;
  locationLabel: string;
  coordinates: { lat: number; lon: number };
  description: string;
  past24hRainMm: number;
  source: 'scenario' | 'open-meteo';
  fetchedAt?: string;
  hourly: HourlyWeatherPoint[]; // 48 hours
}

export interface LockoutPolicy {
  lookaheadHours: number; // 6, 12, 24, 36, 48
  rainDepthThresholdMm: number; // e.g., 5.0 mm
  rainProbabilityGatePct: number; // e.g., 60 %
  past24hCarryoverMm: number; // e.g., 8.0 mm
  maxWindSpeedKmh: number; // e.g., 28 km/h
  criticalWiltingOverrideEnabled: boolean;
  criticalVwcFloorPct: number; // e.g., 18 %
  hardwareRainSensorTripped: boolean;
  effectiveRainFactor: number; // 0.80 default (runoff/canopy loss)
  waterCostPerM3: number; // USD per 1,000 L
}

export interface IrrigationZone {
  id: string;
  name: string;
  crop: string;
  soilType: SoilType;
  emitterType: EmitterType;
  areaM2: number;
  flowRateLpm: number; // Liters per minute
  cropCoefficientKc: number; // FAO-56 Kc
  rootDepthMm: number;
  fieldCapacityPct: number; // VWC %
  wiltingPointPct: number; // VWC %
  madPct: number; // Management Allowed Depletion (0..1 of available water)
  initialVwcPct: number; // Starting volumetric water content %
  fixedDailyMinutes: number; // Traditional fixed-timer runtime per day
  fixedStartHour: number; // e.g., 6 (06:00)
  manualOverrideActive: boolean;
}

export interface GateCheckResult {
  gateNumber: number;
  name: string;
  conditionSummary: string;
  measuredValue: string;
  thresholdValue: string;
  triggered: boolean;
  outcome: 'BLOCK' | 'PASS' | 'OVERRIDE' | 'TRIM';
  explanation: string;
}

export interface HourlyZoneTrace {
  hourIndex: number;
  timestampLabel: string;
  dayLabel: string;
  smartVwcPct: number;
  fixedVwcPct: number;
  smartIrrigationMm: number;
  fixedIrrigationMm: number;
  smartRunoffMm: number;
  fixedRunoffMm: number;
  precipitationMm: number;
  rainProbabilityPct: number;
  etCropMm: number;
  event: 'NONE' | 'LOCKED_OUT' | 'IRRIGATED' | 'TRIMMED' | 'CRITICAL_PULSE' | 'MANUAL_RUN';
}

export interface ZoneEvaluation {
  zone: IrrigationZone;
  verdict: ZoneVerdict;
  verdictLabel: string;
  primaryReason: string;
  currentVwcPct: number;
  projectedVwc48hSmartPct: number;
  projectedVwc48hFixedPct: number;
  madTriggerVwcPct: number;
  availableWaterMm: number;
  depletionMm: number;
  dailyEtcMm: number;
  forecastRainInWindowMm: number;
  effectiveRainMm: number;
  peakPopInWindowPct: number;
  peakWindInWindowKmh: number;
  fixed48hMinutes: number;
  smart48hMinutes: number;
  fixed48hLiters: number;
  smart48hLiters: number;
  waterSavedLiters: number;
  waterSavedPct: number;
  runoffPreventedLiters: number;
  gates: GateCheckResult[];
  timeline: HourlyZoneTrace[];
}

export interface SystemSimulationSummary {
  posture: 'LOCKOUT_ACTIVE' | 'HARDWARE_LOCKOUT' | 'TRIMMED_SCHEDULE' | 'NOMINAL_IRRIGATION' | 'CRITICAL_OVERRIDE';
  postureLabel: string;
  postureDetail: string;
  forecastRainInWindowMm: number;
  peakPopInWindowPct: number;
  peakWindInWindowKmh: number;
  avgDailyEt0Mm: number;
  lockedZoneCount: number;
  totalZoneCount: number;
  totalFixedLiters48h: number;
  totalSmartLiters48h: number;
  totalWaterSavedLiters48h: number;
  totalWaterSavedPct: number;
  totalRunoffPreventedLiters48h: number;
  pumpEnergySavedKwh48h: number;
  costSavedUsd48h: number;
  projected30DayFixedM3: number;
  projected30DaySmartM3: number;
  projected30DaySavedM3: number;
  zoneEvaluations: ZoneEvaluation[];
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  category: 'LOCKOUT' | 'POLICY' | 'OVERRIDE' | 'TELEMETRY' | 'ZONE';
  title: string;
  detail: string;
}

export interface StationPreset {
  id: string;
  name: string;
  region: string;
  lat: number;
  lon: number;
}
