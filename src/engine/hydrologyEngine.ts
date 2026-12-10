import {
  GateCheckResult,
  HourlyZoneTrace,
  IrrigationZone,
  LockoutPolicy,
  SystemSimulationSummary,
  WeatherDataset,
  ZoneEvaluation,
  ZoneVerdict,
} from '../types/irrigation';

/**
 * Converts a depth of water (mm) over an area (m^2) into Liters.
 * 1 mm over 1 m^2 = 1 Liter.
 */
export function mmToLiters(mm: number, areaM2: number): number {
  return Math.max(0, mm * areaM2);
}

/**
 * Converts runtime minutes at a given flow rate (L/min) over area (m^2) to depth (mm).
 */
export function minutesToMm(minutes: number, flowRateLpm: number, areaM2: number): number {
  if (areaM2 <= 0) return 0;
  return (minutes * flowRateLpm) / areaM2;
}

/**
 * Converts required depth (mm) into runtime minutes.
 */
export function mmToMinutes(mm: number, flowRateLpm: number, areaM2: number): number {
  if (flowRateLpm <= 0 || mm <= 0) return 0;
  return (mm * areaM2) / flowRateLpm;
}

/**
 * Evaluates a single irrigation zone over the 48-hour forecast window using
 * FAO-56 crop evapotranspiration (ETc = ET0 * Kc), root-zone soil moisture water balance,
 * and multi-gate rain lock-out control logic.
 */
export function evaluateZone(
  zone: IrrigationZone,
  dataset: WeatherDataset,
  policy: LockoutPolicy
): ZoneEvaluation {
  const windowHours = Math.min(48, Math.max(1, policy.lookaheadHours));
  const lookaheadSlice = dataset.hourly.slice(0, windowHours);

  const forecastRainInWindowMm = Number(
    lookaheadSlice.reduce((sum, h) => sum + h.precipitationMm, 0).toFixed(2)
  );
  const effectiveRainMm = Number((forecastRainInWindowMm * policy.effectiveRainFactor).toFixed(2));
  const peakPopInWindowPct = lookaheadSlice.reduce((max, h) => Math.max(max, h.rainProbabilityPct), 0);
  const peakWindInWindowKmh = Number(
    lookaheadSlice.reduce((max, h) => Math.max(max, h.windSpeedKmh), 0).toFixed(1)
  );

  // Total 48-hour reference ET0 and daily crop ETc
  const totalEt048h = dataset.hourly.reduce((sum, h) => sum + h.et0MmHr, 0);
  const dailyEtcMm = Number(((totalEt048h / 2) * zone.cropCoefficientKc).toFixed(2));

  // Soil hydrology metrics
  const availableWaterPct = Math.max(1, zone.fieldCapacityPct - zone.wiltingPointPct);
  const availableWaterMm = Number(((availableWaterPct / 100) * zone.rootDepthMm).toFixed(1));
  const madTriggerVwcPct = Number(
    (zone.fieldCapacityPct - availableWaterPct * zone.madPct).toFixed(1)
  );
  const depletionPct = Math.max(0, zone.fieldCapacityPct - zone.initialVwcPct);
  const depletionMm = Number(((depletionPct / 100) * zone.rootDepthMm).toFixed(1));

  // Gate evaluations
  const gate1HardwareTripped = policy.hardwareRainSensorTripped;
  const gate2CarryoverTripped = dataset.past24hRainMm >= policy.past24hCarryoverMm;
  const gate3ForecastTripped =
    forecastRainInWindowMm >= policy.rainDepthThresholdMm &&
    peakPopInWindowPct >= policy.rainProbabilityGatePct;
  // Wind drift applies to overhead emitters (Micro-Spray & Rotor), not sub-canopy Drip/Bubbler
  const windSensitive = zone.emitterType === 'Micro-Spray' || zone.emitterType === 'Rotor';
  const gate4WindTripped = windSensitive && peakWindInWindowKmh >= policy.maxWindSpeedKmh;

  const isCriticallyDry = zone.initialVwcPct <= policy.criticalVwcFloorPct;
  const gate5CriticalRescue =
    policy.criticalWiltingOverrideEnabled && isCriticallyDry && !gate1HardwareTripped;

  const isAlreadySaturated = zone.initialVwcPct >= zone.fieldCapacityPct - 1.0;

  const gates: GateCheckResult[] = [
    {
      gateNumber: 1,
      name: 'Hardware Rain-Cup Interlock',
      conditionSummary: 'Tipping-bucket / hygroscopic switch fail-safe',
      measuredValue: gate1HardwareTripped ? 'CLOSED (WET)' : 'OPEN (DRY)',
      thresholdValue: 'Dry Contact',
      triggered: gate1HardwareTripped,
      outcome: gate1HardwareTripped ? 'BLOCK' : 'PASS',
      explanation: gate1HardwareTripped
        ? 'Physical rain sensor is tripped. Solenoid common wire isolated regardless of forecast.'
        : 'Hardware rain switch reads dry; control authority passed to forecast engine.',
    },
    {
      gateNumber: 2,
      name: 'Past-24h Saturation Carryover',
      conditionSummary: 'Recent recorded rainfall prevents post-storm over-watering',
      measuredValue: `${dataset.past24hRainMm.toFixed(1)} mm`,
      thresholdValue: `≥ ${policy.past24hCarryoverMm.toFixed(1)} mm`,
      triggered: gate2CarryoverTripped,
      outcome: gate2CarryoverTripped ? 'BLOCK' : 'PASS',
      explanation: gate2CarryoverTripped
        ? `Past 24h precipitation (${dataset.past24hRainMm.toFixed(1)} mm) exceeds carryover threshold, holding valves closed during root-zone drainage.`
        : `Past 24h precipitation (${dataset.past24hRainMm.toFixed(1)} mm) is below carryover limit.`,
    },
    {
      gateNumber: 3,
      name: `Forecast Rain Lock-out (${windowHours}h Window)`,
      conditionSummary: 'Projected precipitation depth AND probability must both exceed gates',
      measuredValue: `${forecastRainInWindowMm.toFixed(1)} mm @ ${peakPopInWindowPct}% PoP`,
      thresholdValue: `≥ ${policy.rainDepthThresholdMm.toFixed(1)} mm & ≥ ${policy.rainProbabilityGatePct}%`,
      triggered: gate3ForecastTripped,
      outcome: gate3ForecastTripped ? 'BLOCK' : effectiveRainMm > 0.5 ? 'TRIM' : 'PASS',
      explanation: gate3ForecastTripped
        ? `Predictive lock-out engaged: ${forecastRainInWindowMm.toFixed(1)} mm expected at ${peakPopInWindowPct}% probability within ${windowHours}h.`
        : effectiveRainMm > 0.5
          ? `Below lock-out threshold; ${effectiveRainMm.toFixed(1)} mm effective rain will be deducted from runtime.`
          : 'No qualifying precipitation event forecast inside lookahead horizon.',
    },
    {
      gateNumber: 4,
      name: 'Wind Drift Velocity Gate',
      conditionSummary: 'Blocks overhead spray/rotor zones during high evaporative wind drift',
      measuredValue: `${peakWindInWindowKmh.toFixed(1)} km/h (${zone.emitterType})`,
      thresholdValue: windSensitive ? `≥ ${policy.maxWindSpeedKmh} km/h` : 'Exempt (Sub-canopy)',
      triggered: gate4WindTripped,
      outcome: gate4WindTripped ? 'BLOCK' : 'PASS',
      explanation: gate4WindTripped
        ? `Forecast winds (${peakWindInWindowKmh.toFixed(1)} km/h) exceed overhead spray drift threshold for ${zone.emitterType} emitters.`
        : windSensitive
          ? 'Wind speed remains within acceptable distribution uniformity envelope.'
          : `${zone.emitterType} delivery operates at soil surface and is exempt from wind drift lock-out.`,
    },
    {
      gateNumber: 5,
      name: 'Critical Wilting Safety Floor',
      conditionSummary: 'Optional emergency micro-pulse if root-zone VWC hits permanent wilting margin',
      measuredValue: `${zone.initialVwcPct.toFixed(1)}% VWC`,
      thresholdValue: policy.criticalWiltingOverrideEnabled
        ? `≤ ${policy.criticalVwcFloorPct.toFixed(1)}% VWC`
        : 'Disabled',
      triggered: gate5CriticalRescue && (gate2CarryoverTripped || gate3ForecastTripped || gate4WindTripped),
      outcome:
        gate5CriticalRescue && (gate2CarryoverTripped || gate3ForecastTripped || gate4WindTripped)
          ? 'OVERRIDE'
          : 'PASS',
      explanation:
        gate5CriticalRescue && (gate2CarryoverTripped || gate3ForecastTripped || gate4WindTripped)
          ? `Soil VWC (${zone.initialVwcPct.toFixed(1)}%) is at/below critical floor (${policy.criticalVwcFloorPct}%). Permitting 25% survival micro-pulse.`
          : policy.criticalWiltingOverrideEnabled
            ? 'Root-zone moisture remains safely above permanent wilting safety floor.'
            : 'Critical wilting override is disabled; strict lock-out enforcement active.',
    },
  ];

  // Determine overall zone verdict & smart irrigation target depth
  let verdict: ZoneVerdict = 'SCHEDULED';
  let verdictLabel = 'Scheduled (ET Calibrated)';
  let primaryReason = `Dispatches ET-balanced cycle to replenish ${depletionMm.toFixed(1)} mm soil deficit.`;

  const anyLockoutTriggered = gate1HardwareTripped || gate2CarryoverTripped || gate3ForecastTripped || gate4WindTripped;

  if (zone.manualOverrideActive) {
    verdict = 'MANUAL_OVERRIDE';
    verdictLabel = 'Manual Override';
    primaryReason = 'Operator forced manual valve execution bypassing automated lock-out rules.';
  } else if (gate1HardwareTripped) {
    verdict = 'LOCKED_OUT';
    verdictLabel = 'Locked Out (Hardware)';
    primaryReason = 'Physical tipping-bucket rain sensor tripped; all automated valves isolated.';
  } else if (anyLockoutTriggered && gate5CriticalRescue) {
    verdict = 'CRITICAL_PULSE';
    verdictLabel = 'Critical Rescue Pulse';
    primaryReason = `VWC (${zone.initialVwcPct.toFixed(1)}%) breached ${policy.criticalVwcFloorPct}% floor; issuing 25% protective micro-pulse during lock-out.`;
  } else if (gate2CarryoverTripped) {
    verdict = 'LOCKED_OUT';
    verdictLabel = 'Locked Out (Carryover)';
    primaryReason = `Past 24h rain (${dataset.past24hRainMm.toFixed(1)} mm) exceeded ${policy.past24hCarryoverMm.toFixed(1)} mm saturation carryover gate.`;
  } else if (gate3ForecastTripped) {
    verdict = 'LOCKED_OUT';
    verdictLabel = 'Rain Lock-out Active';
    primaryReason = `${forecastRainInWindowMm.toFixed(1)} mm rain (${peakPopInWindowPct}% PoP) forecast within ${windowHours}h lookahead.`;
  } else if (gate4WindTripped) {
    verdict = 'LOCKED_OUT';
    verdictLabel = 'Wind Drift Lock-out';
    primaryReason = `Peak wind ${peakWindInWindowKmh.toFixed(1)} km/h exceeds ${policy.maxWindSpeedKmh} km/h cap for ${zone.emitterType}.`;
  } else if (isAlreadySaturated) {
    verdict = 'SATURATED';
    verdictLabel = 'Deferred (Field Capacity)';
    primaryReason = `Soil moisture (${zone.initialVwcPct.toFixed(1)}%) is already near field capacity (${zone.fieldCapacityPct}%).`;
  } else if (effectiveRainMm > 0.5) {
    verdict = 'TRIMMED';
    verdictLabel = 'Forecast-Trimmed';
    primaryReason = `Light rain (${forecastRainInWindowMm.toFixed(1)} mm) below lock-out gate; runtime trimmed by ${effectiveRainMm.toFixed(1)} mm effective credit.`;
  }

  // Simulate 48-hour soil moisture balance for BOTH Fixed-Timer Baseline and Smart Controller
  const timeline: HourlyZoneTrace[] = [];
  let smartVwc = zone.initialVwcPct;
  let fixedVwc = zone.initialVwcPct;

  let fixed48hMinutes = 0;
  let smart48hMinutes = 0;
  let fixedRunoffTotalMm = 0;
  let smartRunoffTotalMm = 0;

  const fixedDailyDepthMm = minutesToMm(zone.fixedDailyMinutes, zone.flowRateLpm, zone.areaM2);

  for (let h = 0; h < 48; h++) {
    const wx = dataset.hourly[h];
    const hourOfDay = h % 24;
    const etCropMm = wx.et0MmHr * zone.cropCoefficientKc;
    const effectiveHourlyRainMm = wx.precipitationMm * policy.effectiveRainFactor;

    let fixedIrrigationMm = 0;
    let smartIrrigationMm = 0;
    let event: HourlyZoneTrace['event'] = 'NONE';

    // Fixed-timer controller fires unconditionally at fixedStartHour each day
    if (hourOfDay === zone.fixedStartHour) {
      fixedIrrigationMm = fixedDailyDepthMm;
      fixed48hMinutes += zone.fixedDailyMinutes;

      // Evaluate rolling lookahead from hour h for the smart controller
      const rollingSlice = dataset.hourly.slice(h, Math.min(48, h + windowHours));
      const rollingRainMm = rollingSlice.reduce((s, p) => s + p.precipitationMm, 0);
      const rollingMaxPop = rollingSlice.reduce((m, p) => Math.max(m, p.rainProbabilityPct), 0);
      const rollingMaxWind = rollingSlice.reduce((m, p) => Math.max(m, p.windSpeedKmh), 0);
      const rollingEffRainMm = rollingRainMm * policy.effectiveRainFactor;

      // Also track rain accumulated inside the simulation prior to hour h (for Day 2 carryover)
      const simPrior24Rain =
        h === 0
          ? dataset.past24hRainMm
          : dataset.hourly
              .slice(Math.max(0, h - 24), h)
              .reduce((s, p) => s + p.precipitationMm, 0) + (h < 24 ? dataset.past24hRainMm * ((24 - h) / 24) : 0);

      const stepHardwareBlock = policy.hardwareRainSensorTripped;
      const stepCarryoverBlock = simPrior24Rain >= policy.past24hCarryoverMm;
      const stepForecastBlock =
        rollingRainMm >= policy.rainDepthThresholdMm && rollingMaxPop >= policy.rainProbabilityGatePct;
      const stepWindBlock = windSensitive && rollingMaxWind >= policy.maxWindSpeedKmh;
      const stepCritRescue =
        policy.criticalWiltingOverrideEnabled && smartVwc <= policy.criticalVwcFloorPct && !stepHardwareBlock;

      if (zone.manualOverrideActive) {
        smartIrrigationMm = fixedDailyDepthMm;
        smart48hMinutes += zone.fixedDailyMinutes;
        event = 'MANUAL_RUN';
      } else if (stepHardwareBlock || stepCarryoverBlock || stepForecastBlock || stepWindBlock) {
        if (stepCritRescue) {
          smartIrrigationMm = fixedDailyDepthMm * 0.25;
          smart48hMinutes += zone.fixedDailyMinutes * 0.25;
          event = 'CRITICAL_PULSE';
        } else {
          smartIrrigationMm = 0;
          event = 'LOCKED_OUT';
        }
      } else {
        // Calculate ET-driven net depth needed to return toward field capacity minus effective forecast rain
        const currentDepletionMm = Math.max(0, ((zone.fieldCapacityPct - smartVwc) / 100) * zone.rootDepthMm);
        const upcoming24hEtcMm =
          dataset.hourly
            .slice(h, Math.min(48, h + 24))
            .reduce((s, p) => s + p.et0MmHr * zone.cropCoefficientKc, 0);

        const targetRefillMm = Math.max(0, Math.min(fixedDailyDepthMm * 1.15, currentDepletionMm * 0.55 + upcoming24hEtcMm - rollingEffRainMm));

        if (smartVwc >= zone.fieldCapacityPct - 1.2 || targetRefillMm < 0.4) {
          smartIrrigationMm = 0;
          event = 'LOCKED_OUT';
        } else {
          smartIrrigationMm = targetRefillMm;
          smart48hMinutes += mmToMinutes(targetRefillMm, zone.flowRateLpm, zone.areaM2);
          event = rollingEffRainMm > 0.5 ? 'TRIMMED' : 'IRRIGATED';
        }
      }
    }

    // Update soil moisture balances (VWC % = VWC + (deltaMm / rootDepthMm) * 100)
    const fixedDeltaMm = effectiveHourlyRainMm + fixedIrrigationMm - etCropMm;
    const smartDeltaMm = effectiveHourlyRainMm + smartIrrigationMm - etCropMm;

    let nextFixedVwc = fixedVwc + (fixedDeltaMm / zone.rootDepthMm) * 100;
    let nextSmartVwc = smartVwc + (smartDeltaMm / zone.rootDepthMm) * 100;

    // Excess above Field Capacity + 2% saturation buffer drains as deep percolation / surface runoff
    const saturationCeiling = zone.fieldCapacityPct + 1.5;
    let fixedRunoffMm = 0;
    let smartRunoffMm = 0;

    if (nextFixedVwc > saturationCeiling) {
      fixedRunoffMm = ((nextFixedVwc - saturationCeiling) / 100) * zone.rootDepthMm;
      fixedRunoffTotalMm += fixedRunoffMm;
      nextFixedVwc = saturationCeiling;
    }
    if (nextSmartVwc > saturationCeiling) {
      smartRunoffMm = ((nextSmartVwc - saturationCeiling) / 100) * zone.rootDepthMm;
      smartRunoffTotalMm += smartRunoffMm;
      nextSmartVwc = saturationCeiling;
    }

    // Clamp lower bound at permanent wilting point - 2%
    fixedVwc = Math.max(zone.wiltingPointPct - 2, nextFixedVwc);
    smartVwc = Math.max(zone.wiltingPointPct - 2, nextSmartVwc);

    timeline.push({
      hourIndex: h,
      timestampLabel: wx.timestampLabel,
      dayLabel: wx.dayLabel,
      smartVwcPct: Number(smartVwc.toFixed(2)),
      fixedVwcPct: Number(fixedVwc.toFixed(2)),
      smartIrrigationMm: Number(smartIrrigationMm.toFixed(2)),
      fixedIrrigationMm: Number(fixedIrrigationMm.toFixed(2)),
      smartRunoffMm: Number(smartRunoffMm.toFixed(2)),
      fixedRunoffMm: Number(fixedRunoffMm.toFixed(2)),
      precipitationMm: wx.precipitationMm,
      rainProbabilityPct: wx.rainProbabilityPct,
      etCropMm: Number(etCropMm.toFixed(3)),
      event,
    });
  }

  const fixed48hLiters = Math.round(fixed48hMinutes * zone.flowRateLpm);
  const smart48hLiters = Math.round(smart48hMinutes * zone.flowRateLpm);
  const waterSavedLiters = Math.max(0, fixed48hLiters - smart48hLiters);
  const waterSavedPct = fixed48hLiters > 0 ? Number(((waterSavedLiters / fixed48hLiters) * 100).toFixed(1)) : 0;
  const runoffPreventedLiters = Math.round(
    mmToLiters(Math.max(0, fixedRunoffTotalMm - smartRunoffTotalMm), zone.areaM2)
  );

  return {
    zone,
    verdict,
    verdictLabel,
    primaryReason,
    currentVwcPct: zone.initialVwcPct,
    projectedVwc48hSmartPct: timeline[timeline.length - 1]?.smartVwcPct ?? zone.initialVwcPct,
    projectedVwc48hFixedPct: timeline[timeline.length - 1]?.fixedVwcPct ?? zone.initialVwcPct,
    madTriggerVwcPct,
    availableWaterMm,
    depletionMm,
    dailyEtcMm,
    forecastRainInWindowMm,
    effectiveRainMm,
    peakPopInWindowPct,
    peakWindInWindowKmh,
    fixed48hMinutes: Math.round(fixed48hMinutes),
    smart48hMinutes: Math.round(smart48hMinutes),
    fixed48hLiters,
    smart48hLiters,
    waterSavedLiters,
    waterSavedPct,
    runoffPreventedLiters,
    gates,
    timeline,
  };
}

/**
 * Evaluates all zones and produces the system-wide summary, energy/cost savings,
 * and 30-day comparative seasonal projection.
 */
export function evaluateSystem(
  zones: IrrigationZone[],
  dataset: WeatherDataset,
  policy: LockoutPolicy
): SystemSimulationSummary {
  const zoneEvaluations = zones.map((z) => evaluateZone(z, dataset, policy));
  const windowHours = Math.min(48, Math.max(1, policy.lookaheadHours));
  const lookaheadSlice = dataset.hourly.slice(0, windowHours);

  const forecastRainInWindowMm = Number(
    lookaheadSlice.reduce((s, h) => s + h.precipitationMm, 0).toFixed(1)
  );
  const peakPopInWindowPct = lookaheadSlice.reduce((m, h) => Math.max(m, h.rainProbabilityPct), 0);
  const peakWindInWindowKmh = Number(
    lookaheadSlice.reduce((m, h) => Math.max(m, h.windSpeedKmh), 0).toFixed(1)
  );
  const avgDailyEt0Mm = Number(
    (dataset.hourly.reduce((s, h) => s + h.et0MmHr, 0) / 2).toFixed(2)
  );

  const lockedZoneCount = zoneEvaluations.filter(
    (e) => e.verdict === 'LOCKED_OUT' || e.verdict === 'SATURATED'
  ).length;
  const criticalCount = zoneEvaluations.filter((e) => e.verdict === 'CRITICAL_PULSE').length;
  const trimmedCount = zoneEvaluations.filter((e) => e.verdict === 'TRIMMED').length;

  let posture: SystemSimulationSummary['posture'] = 'NOMINAL_IRRIGATION';
  let postureLabel = 'Nominal ET-Calibrated Irrigation';
  let postureDetail = `Forecast precipitation (${forecastRainInWindowMm.toFixed(1)} mm) is below the ${policy.rainDepthThresholdMm.toFixed(1)} mm lock-out gate. Valves operate on soil-moisture deficit schedule.`;

  if (policy.hardwareRainSensorTripped) {
    posture = 'HARDWARE_LOCKOUT';
    postureLabel = 'Hardware Rain Interlock Tripped';
    postureDetail = 'Tipping-bucket rain switch is closed. All automated solenoid valves are isolated until physical dry-out reset.';
  } else if (lockedZoneCount > 0 && criticalCount > 0) {
    posture = 'CRITICAL_OVERRIDE';
    postureLabel = 'Rain Lock-out Active with Wilting Rescue';
    postureDetail = `${lockedZoneCount} of ${zones.length} zones locked out; ${criticalCount} zone below ${policy.criticalVwcFloorPct}% VWC permitted a 25% survival pulse.`;
  } else if (lockedZoneCount > 0) {
    posture = 'LOCKOUT_ACTIVE';
    postureLabel = 'Predictive Rain Lock-out Active';
    if (dataset.past24hRainMm >= policy.past24hCarryoverMm) {
      postureDetail = `Past-24h rain carryover (${dataset.past24hRainMm.toFixed(1)} mm ≥ ${policy.past24hCarryoverMm.toFixed(1)} mm) suppresses ${lockedZoneCount} of ${zones.length} zones to prevent deep percolation loss.`;
    } else if (forecastRainInWindowMm >= policy.rainDepthThresholdMm && peakPopInWindowPct >= policy.rainProbabilityGatePct) {
      postureDetail = `${forecastRainInWindowMm.toFixed(1)} mm rainfall (${peakPopInWindowPct}% PoP) detected in ${windowHours}h lookahead. Suppressing scheduled cycles across ${lockedZoneCount} of ${zones.length} zones.`;
    } else {
      postureDetail = `Atmospheric wind or field-capacity gates active across ${lockedZoneCount} of ${zones.length} zones.`;
    }
  } else if (trimmedCount > 0) {
    posture = 'TRIMMED_SCHEDULE';
    postureLabel = 'Forecast-Trimmed Schedule';
    postureDetail = `Light forecast rain (${forecastRainInWindowMm.toFixed(1)} mm) remains below the ${policy.rainDepthThresholdMm.toFixed(1)} mm lock-out gate. Runtime reduced by effective rainfall credit.`;
  }

  const totalFixedLiters48h = zoneEvaluations.reduce((s, e) => s + e.fixed48hLiters, 0);
  const totalSmartLiters48h = zoneEvaluations.reduce((s, e) => s + e.smart48hLiters, 0);
  const totalWaterSavedLiters48h = Math.max(0, totalFixedLiters48h - totalSmartLiters48h);
  const totalWaterSavedPct =
    totalFixedLiters48h > 0
      ? Number(((totalWaterSavedLiters48h / totalFixedLiters48h) * 100).toFixed(1))
      : 0;
  const totalRunoffPreventedLiters48h = zoneEvaluations.reduce(
    (s, e) => s + e.runoffPreventedLiters,
    0
  );

  // Typical 1.1 kW irrigation booster pump delivers ~2,200 L/kWh at 3.2 bar head
  const pumpEnergySavedKwh48h = Number((totalWaterSavedLiters48h / 2200).toFixed(2));
  const costSavedUsd48h = Number(
    ((totalWaterSavedLiters48h / 1000) * policy.waterCostPerM3 + pumpEnergySavedKwh48h * 0.22).toFixed(2)
  );

  // 30-day seasonal projection blending 8 rain-lockout days, 6 light-shower days, 16 clear ET days
  const dailyFixedM3 = (totalFixedLiters48h / 2) / 1000;
  const projected30DayFixedM3 = Number((dailyFixedM3 * 30).toFixed(1));
  // Effective smart savings ratio scales conservatively with threshold strictness
  const thresholdStrictness = Math.max(0.55, Math.min(1.25, 6.0 / Math.max(2, policy.rainDepthThresholdMm)));
  const seasonalSmartFactor = Math.max(0.42, Math.min(0.84, 0.64 / thresholdStrictness));
  const projected30DaySmartM3 = Number((projected30DayFixedM3 * seasonalSmartFactor).toFixed(1));
  const projected30DaySavedM3 = Number((projected30DayFixedM3 - projected30DaySmartM3).toFixed(1));

  return {
    posture,
    postureLabel,
    postureDetail,
    forecastRainInWindowMm,
    peakPopInWindowPct,
    peakWindInWindowKmh,
    avgDailyEt0Mm,
    lockedZoneCount,
    totalZoneCount: zones.length,
    totalFixedLiters48h,
    totalSmartLiters48h,
    totalWaterSavedLiters48h,
    totalWaterSavedPct,
    totalRunoffPreventedLiters48h,
    pumpEnergySavedKwh48h,
    costSavedUsd48h,
    projected30DayFixedM3,
    projected30DaySmartM3,
    projected30DaySavedM3,
    zoneEvaluations,
  };
}
