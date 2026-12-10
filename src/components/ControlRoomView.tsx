import { AlertTriangle, CheckCircle2, CloudRain, Droplets, ShieldAlert, Wrench } from 'lucide-react';
import {
  DataSourceMode,
  LockoutPolicy,
  StationPreset,
  SystemSimulationSummary,
  WeatherDataset,
  ZoneVerdict,
} from '../types/irrigation';
import { HydrologyTimelineChart } from './HydrologyTimelineChart';
import { PolicySidebar } from './PolicySidebar';

interface ControlRoomViewProps {
  dataSourceMode: DataSourceMode;
  onChangeDataSourceMode: (mode: DataSourceMode) => void;
  activeScenarioId: string;
  onSelectScenario: (id: string) => void;
  selectedStation: StationPreset;
  onSelectStation: (station: StationPreset) => void;
  onFetchLiveWeather: (station: StationPreset) => void;
  isFetchingLive: boolean;
  liveError: string | null;
  activeDataset: WeatherDataset;
  policy: LockoutPolicy;
  onUpdatePolicy: (patch: Partial<LockoutPolicy>, auditNote?: string) => void;
  onResetPolicy: () => void;
  summary: SystemSimulationSummary;
  selectedZoneId: string;
  onSelectZoneId: (zoneId: string) => void;
  onToggleManualOverride: (zoneId: string) => void;
  activeHour: number;
  onChangeActiveHour: (hour: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onNavigateDecisionLogic: (zoneId: string) => void;
}

function getVerdictPresentation(verdict: ZoneVerdict) {
  switch (verdict) {
    case 'LOCKED_OUT':
      return { colorClass: 'text-amber-700', Icon: CloudRain };
    case 'CRITICAL_PULSE':
      return { colorClass: 'text-rose-700', Icon: AlertTriangle };
    case 'MANUAL_OVERRIDE':
      return { colorClass: 'text-[#1D4ED8]', Icon: Wrench };
    case 'TRIMMED':
      return { colorClass: 'text-sky-700', Icon: Droplets };
    case 'SATURATED':
      return { colorClass: 'text-slate-600', Icon: CheckCircle2 };
    default:
      return { colorClass: 'text-emerald-700', Icon: CheckCircle2 };
  }
}

export function ControlRoomView({
  dataSourceMode,
  onChangeDataSourceMode,
  activeScenarioId,
  onSelectScenario,
  selectedStation,
  onSelectStation,
  onFetchLiveWeather,
  isFetchingLive,
  liveError,
  activeDataset,
  policy,
  onUpdatePolicy,
  onResetPolicy,
  summary,
  selectedZoneId,
  onSelectZoneId,
  onToggleManualOverride,
  activeHour,
  onChangeActiveHour,
  isPlaying,
  onTogglePlay,
  onNavigateDecisionLogic,
}: ControlRoomViewProps) {
  const activeEval =
    summary.zoneEvaluations.find((e) => e.zone.id === selectedZoneId) ??
    summary.zoneEvaluations[0];

  const postureTone =
    summary.posture === 'HARDWARE_LOCKOUT' || summary.posture === 'CRITICAL_OVERRIDE'
      ? { icon: ShieldAlert, text: 'text-amber-800', surface: 'bg-amber-50/70 border-amber-200' }
      : summary.posture === 'LOCKOUT_ACTIVE'
        ? { icon: CloudRain, text: 'text-[#1D4ED8]', surface: 'bg-blue-50/60 border-blue-200' }
        : summary.posture === 'TRIMMED_SCHEDULE'
          ? { icon: Droplets, text: 'text-sky-800', surface: 'bg-sky-50/60 border-sky-200' }
          : { icon: CheckCircle2, text: 'text-emerald-800', surface: 'bg-emerald-50/60 border-emerald-200' };

  const PostureIcon = postureTone.icon;

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-start">
      {/* Left Calibration & Weather Feed Column */}
      <PolicySidebar
        dataSourceMode={dataSourceMode}
        onChangeDataSourceMode={onChangeDataSourceMode}
        activeScenarioId={activeScenarioId}
        onSelectScenario={onSelectScenario}
        selectedStation={selectedStation}
        onSelectStation={onSelectStation}
        onFetchLiveWeather={onFetchLiveWeather}
        isFetchingLive={isFetchingLive}
        liveError={liveError}
        activeDataset={activeDataset}
        policy={policy}
        onUpdatePolicy={onUpdatePolicy}
        onResetPolicy={onResetPolicy}
      />

      {/* Right Main Operational Stage */}
      <div className="flex-1 min-w-0 space-y-6 w-full">
        {/* Controller Posture Banner (single hairline border, explicit icon + text) */}
        <section
          aria-label="Controller state summary"
          className={`rounded-lg border px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${postureTone.surface}`}
        >
          <div className="flex items-start gap-3.5">
            <PostureIcon className={`w-5 h-5 mt-0.5 shrink-0 ${postureTone.text}`} aria-hidden="true" />
            <div>
              <h1 className="text-base font-bold text-slate-900 tracking-tight">
                {summary.postureLabel}
              </h1>
              <p className="text-sm text-slate-700 mt-0.5 leading-relaxed">
                {summary.postureDetail}
              </p>
            </div>
          </div>
          <div className="flex flex-col sm:items-end text-xs text-slate-600 shrink-0 font-mono tabular-nums">
            <span>{activeDataset.locationLabel}</span>
            <span className="text-slate-500 mt-0.5">
              Past 24h: {activeDataset.past24hRainMm.toFixed(1)} mm · Gate: {policy.rainDepthThresholdMm.toFixed(1)} mm
            </span>
          </div>
        </section>

        {/* 4-Column Quantitative KPI Strip (flat single elevation, subtle dividers) */}
        <section
          aria-label="Hydrological performance metrics"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200"
        >
          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500">
              Forecast Rain ({policy.lookaheadHours}h Window)
            </p>
            <div className="mt-2 flex items-baseline">
              <span className="text-2xl font-mono tabular-nums font-semibold text-slate-900">
                {summary.forecastRainInWindowMm.toFixed(1)}
              </span>
              <span className="text-xs font-mono text-slate-400 ml-1.5">mm</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
              Peak {summary.peakPopInWindowPct}% PoP · Wind {summary.peakWindInWindowKmh.toFixed(0)} km/h
            </p>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500">
              48h Water Conserved
            </p>
            <div className="mt-2 flex items-baseline">
              <span className="text-2xl font-mono tabular-nums font-semibold text-emerald-700">
                {summary.totalWaterSavedLiters48h.toLocaleString()}
              </span>
              <span className="text-xs font-mono text-slate-400 ml-1.5">L</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
              {summary.totalWaterSavedPct.toFixed(1)}% vs. fixed timer ({summary.totalFixedLiters48h.toLocaleString()} L)
            </p>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500">
              Zones Under Lock-out
            </p>
            <div className="mt-2 flex items-baseline">
              <span className="text-2xl font-mono tabular-nums font-semibold text-slate-900">
                {summary.lockedZoneCount} / {summary.totalZoneCount}
              </span>
              <span className="text-xs font-mono text-slate-400 ml-1.5">zones</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
              Runoff avoided: {summary.totalRunoffPreventedLiters48h.toLocaleString()} L
            </p>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500">
              Reference Evapotranspiration
            </p>
            <div className="mt-2 flex items-baseline">
              <span className="text-2xl font-mono tabular-nums font-semibold text-slate-900">
                {summary.avgDailyEt0Mm.toFixed(2)}
              </span>
              <span className="text-xs font-mono text-slate-400 ml-1.5">mm/day</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
              Energy saved: {summary.pumpEnergySavedKwh48h.toFixed(2)} kWh (${summary.costSavedUsd48h.toFixed(2)})
            </p>
          </div>
        </section>

        {/* Primary Focal Anchor: 48-Hour Hydrology & Lock-out Timeline */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                48-Hour Root-Zone Moisture &amp; Precipitation Trajectory
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Comparing HydroLock forecast suppression against an unconditional fixed-schedule timer for the selected zone.
              </p>
            </div>

            {/* Zone Selector Segmented Control */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto">
              {summary.zoneEvaluations.map((ev, idx) => {
                const isSelected = ev.zone.id === activeEval.zone.id;
                return (
                  <button
                    key={ev.zone.id}
                    type="button"
                    onClick={() => onSelectZoneId(ev.zone.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Z{idx + 1} · {ev.zone.emitterType}
                  </button>
                );
              })}
            </div>
          </div>

          <HydrologyTimelineChart
            evaluation={activeEval}
            hourlyWeather={activeDataset.hourly}
            policy={policy}
            activeHour={activeHour}
            onChangeActiveHour={onChangeActiveHour}
            isPlaying={isPlaying}
            onTogglePlay={onTogglePlay}
          />
        </section>

        {/* Operational Zone Valve Dispatch Table */}
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Zone Valve Dispatch &amp; Lock-out Status
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select any row to plot its trajectory above or inspect its 5-gate evaluation trace.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              Smart dispatch: {summary.totalSmartLiters48h.toLocaleString()} L / 48h
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-5">Zone &amp; Crop</th>
                  <th className="py-2.5 px-3 text-right">Start VWC</th>
                  <th className="py-2.5 px-3 text-right">ET<sub>c</sub> / Day</th>
                  <th className="py-2.5 px-3 text-right">Fixed vs. Smart (48h)</th>
                  <th className="py-2.5 px-3">Controller Verdict</th>
                  <th className="py-2.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {summary.zoneEvaluations.map((ev) => {
                  const isSelected = ev.zone.id === activeEval.zone.id;
                  const { colorClass, Icon } = getVerdictPresentation(ev.verdict);
                  return (
                    <tr
                      key={ev.zone.id}
                      onClick={() => onSelectZoneId(ev.zone.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-blue-50/40' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3.5 px-5">
                        <div className="font-semibold text-slate-900">{ev.zone.name}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {ev.zone.crop} · {ev.zone.soilType} · {ev.zone.emitterType}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                        <div className="font-semibold text-slate-900">{ev.currentVwcPct.toFixed(1)}%</div>
                        <div className="text-[11px] text-slate-400">FC {ev.zone.fieldCapacityPct}%</div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {ev.dailyEtcMm.toFixed(2)} mm
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                        <div className="text-slate-900 font-semibold">
                          {ev.smart48hMinutes} min{' '}
                          <span className="text-slate-400 font-normal">/ {ev.fixed48hMinutes} min</span>
                        </div>
                        <div className="text-[11px] text-emerald-700">
                          {ev.waterSavedLiters > 0 ? `-${ev.waterSavedLiters.toLocaleString()} L saved` : '0 L delta'}
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className={`inline-flex items-center gap-1.5 font-semibold ${colorClass}`}>
                          <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span className="whitespace-nowrap">{ev.verdictLabel}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 max-w-[260px] truncate" title={ev.primaryReason}>
                          {ev.primaryReason}
                        </p>
                      </td>
                      <td
                        className="py-3.5 px-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onToggleManualOverride(ev.zone.id)}
                            className={`px-2.5 py-1.5 text-[11px] font-semibold rounded border transition-colors ${
                              ev.zone.manualOverrideActive
                                ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                            }`}
                          >
                            {ev.zone.manualOverrideActive ? 'Release Override' : 'Force Run'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigateDecisionLogic(ev.zone.id)}
                            className="px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2"
                          >
                            Trace
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
