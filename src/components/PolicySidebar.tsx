import { CloudRain, RefreshCw, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { CASE_STUDY_SCENARIOS, STATION_PRESETS } from '../data/scenarios';
import { DataSourceMode, LockoutPolicy, StationPreset, WeatherDataset } from '../types/irrigation';

interface PolicySidebarProps {
  dataSourceMode: DataSourceMode;
  onChangeDataSourceMode: (mode: DataSourceMode) => void;
  activeScenarioId: string;
  onSelectScenario: (scenarioId: string) => void;
  selectedStation: StationPreset;
  onSelectStation: (station: StationPreset) => void;
  onFetchLiveWeather: (station: StationPreset) => void;
  isFetchingLive: boolean;
  liveError: string | null;
  activeDataset: WeatherDataset;
  policy: LockoutPolicy;
  onUpdatePolicy: (patch: Partial<LockoutPolicy>, auditNote?: string) => void;
  onResetPolicy: () => void;
}

const LOOKAHEAD_OPTIONS = [6, 12, 24, 36, 48];

export function PolicySidebar({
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
}: PolicySidebarProps) {
  return (
    <aside className="w-full lg:w-[340px] shrink-0 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
      {/* Section 1: Telemetry & Forecast Source */}
      <div className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Weather Input Feed</h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {activeDataset.coordinates.lat.toFixed(2)}°N, {Math.abs(activeDataset.coordinates.lon).toFixed(2)}°
            {activeDataset.coordinates.lon < 0 ? 'W' : 'E'}
          </span>
        </div>

        {/* Interactive segmented control */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md" role="tablist" aria-label="Weather source mode">
          <button
            type="button"
            role="tab"
            aria-selected={dataSourceMode === 'scenario'}
            onClick={() => onChangeDataSourceMode('scenario')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              dataSourceMode === 'scenario'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Case Scenarios
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={dataSourceMode === 'live'}
            onClick={() => onChangeDataSourceMode('live')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              dataSourceMode === 'live'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Live Open-Meteo
          </button>
        </div>

        {dataSourceMode === 'scenario' ? (
          <div className="space-y-1.5">
            {CASE_STUDY_SCENARIOS.map((sc) => {
              const selected = sc.id === activeScenarioId;
              const rain24 = sc.hourly.slice(0, 24).reduce((sum, h) => sum + h.precipitationMm, 0);
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onSelectScenario(sc.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-md border transition-colors ${
                    selected
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-800 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">{sc.name}</span>
                    <span
                      className={`text-xs font-mono tabular-nums shrink-0 ${
                        selected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {rain24.toFixed(1)} mm/24h
                    </span>
                  </div>
                  <p
                    className={`mt-0.5 text-[11px] truncate ${
                      selected ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {sc.locationLabel}
                  </p>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label htmlFor="station-select" className="block text-xs font-medium text-slate-600 mb-1.5">
                Agricultural Weather Station
              </label>
              <select
                id="station-select"
                value={selectedStation.id}
                onChange={(e) => {
                  const found = STATION_PRESETS.find((s) => s.id === e.target.value);
                  if (found) onSelectStation(found);
                }}
                className="w-full h-10 px-3 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
              >
                {STATION_PRESETS.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} — {st.region}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={isFetchingLive}
              onClick={() => onFetchLiveWeather(selectedStation)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetchingLive ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{isFetchingLive ? 'Fetching Open-Meteo...' : 'Sync 48h Forecast'}</span>
            </button>

            {liveError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-3 py-2">
                {liveError}
              </p>
            )}

            {activeDataset.source === 'open-meteo' && activeDataset.fetchedAt && !liveError && (
              <p className="text-xs text-slate-500">
                Synced at <span className="font-mono tabular-nums text-slate-700">{activeDataset.fetchedAt}</span> · Past 24h rain{' '}
                <span className="font-mono tabular-nums text-slate-700">{activeDataset.past24hRainMm.toFixed(1)} mm</span>
              </p>
            )}
          </div>
        )}

        <p className="text-xs leading-relaxed text-slate-600 pt-1">
          {activeDataset.description}
        </p>
      </div>

      {/* Section 2: Rain Lock-out Policy Calibration */}
      <div className="p-5 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-slate-500" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900">Rain Lock-out Thresholds</h2>
          </div>
          <button
            type="button"
            onClick={onResetPolicy}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors"
            title="Reset calibration to baseline defaults"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        {/* Lookahead Horizon Selector */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-700">Forecast Lookahead Horizon</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {policy.lookaheadHours} h
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1 p-1 bg-slate-100 rounded-md">
            {LOOKAHEAD_OPTIONS.map((hrs) => (
              <button
                key={hrs}
                type="button"
                onClick={() =>
                  onUpdatePolicy(
                    { lookaheadHours: hrs },
                    `Lookahead window set to ${hrs} hours`
                  )
                }
                className={`py-1.5 text-xs font-mono tabular-nums font-medium rounded transition-colors ${
                  policy.lookaheadHours === hrs
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {hrs}h
              </button>
            ))}
          </div>
        </div>

        {/* Rain Depth Threshold */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="slider-rain-depth" className="font-medium text-slate-700">
              Rain Depth Lock-out Gate
            </label>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {policy.rainDepthThresholdMm.toFixed(1)} mm
            </span>
          </div>
          <input
            id="slider-rain-depth"
            type="range"
            min={1}
            max={20}
            step={0.5}
            value={policy.rainDepthThresholdMm}
            onChange={(e) =>
              onUpdatePolicy({ rainDepthThresholdMm: parseFloat(e.target.value) })
            }
            className="w-full hydro-slider"
          />
          <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400">
            <span>1.0 mm</span>
            <span>20.0 mm</span>
          </div>
        </div>

        {/* Rain Probability Gate */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="slider-pop" className="font-medium text-slate-700">
              Probability of Precipitation (PoP)
            </label>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {policy.rainProbabilityGatePct}%
            </span>
          </div>
          <input
            id="slider-pop"
            type="range"
            min={20}
            max={90}
            step={5}
            value={policy.rainProbabilityGatePct}
            onChange={(e) =>
              onUpdatePolicy({ rainProbabilityGatePct: parseInt(e.target.value, 10) })
            }
            className="w-full hydro-slider"
          />
          <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400">
            <span>20%</span>
            <span>90%</span>
          </div>
        </div>

        {/* Past-24h Saturation Carryover */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="slider-carryover" className="font-medium text-slate-700">
              Past-24h Carryover Lock-out
            </label>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {policy.past24hCarryoverMm.toFixed(1)} mm
            </span>
          </div>
          <input
            id="slider-carryover"
            type="range"
            min={2}
            max={25}
            step={0.5}
            value={policy.past24hCarryoverMm}
            onChange={(e) =>
              onUpdatePolicy({ past24hCarryoverMm: parseFloat(e.target.value) })
            }
            className="w-full hydro-slider"
          />
          <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400">
            <span>2.0 mm</span>
            <span>25.0 mm</span>
          </div>
        </div>

        {/* Wind Speed Drift Lock-out */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="slider-wind" className="font-medium text-slate-700">
              Wind Drift Interlock (Overhead)
            </label>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {policy.maxWindSpeedKmh} km/h
            </span>
          </div>
          <input
            id="slider-wind"
            type="range"
            min={15}
            max={45}
            step={1}
            value={policy.maxWindSpeedKmh}
            onChange={(e) =>
              onUpdatePolicy({ maxWindSpeedKmh: parseInt(e.target.value, 10) })
            }
            className="w-full hydro-slider"
          />
          <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400">
            <span>15 km/h</span>
            <span>45 km/h</span>
          </div>
        </div>
      </div>

      {/* Section 3: Fail-Safe Interlocks */}
      <div className="p-5 space-y-4">
        <div className="flex items-center gap-2">
          <CloudRain className="w-4 h-4 text-slate-500" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900">Fail-Safe Interlocks</h2>
        </div>

        {/* Physical Tipping Bucket Rain Sensor Toggle */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-800">Hardware Rain-Cup Sensor</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Simulate tripped physical switch overriding all software schedules.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={policy.hardwareRainSensorTripped}
            onClick={() =>
              onUpdatePolicy(
                { hardwareRainSensorTripped: !policy.hardwareRainSensorTripped },
                `Hardware rain-cup switch ${!policy.hardwareRainSensorTripped ? 'TRIPPED (wet)' : 'RESET (dry)'}`
              )
            }
            className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 ${
              policy.hardwareRainSensorTripped ? 'bg-amber-600' : 'bg-slate-200'
            }`}
          >
            <span className="sr-only">Toggle physical hardware rain sensor</span>
            <span
              className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-xs transform transition-transform ${
                policy.hardwareRainSensorTripped ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Critical Wilting Safety Floor Toggle */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-800">Critical Wilting Rescue Floor</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Allow 25% micro-pulse if root-zone VWC drops to permanent wilting margin.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={policy.criticalWiltingOverrideEnabled}
              onClick={() =>
                onUpdatePolicy(
                  { criticalWiltingOverrideEnabled: !policy.criticalWiltingOverrideEnabled },
                  `Critical wilting rescue ${!policy.criticalWiltingOverrideEnabled ? 'enabled' : 'disabled'}`
                )
              }
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 ${
                policy.criticalWiltingOverrideEnabled ? 'bg-[#1D4ED8]' : 'bg-slate-200'
              }`}
            >
              <span className="sr-only">Toggle critical wilting rescue override</span>
              <span
                className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-xs transform transition-transform ${
                  policy.criticalWiltingOverrideEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {policy.criticalWiltingOverrideEnabled && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="slider-wilting-floor" className="text-slate-600">
                  Emergency VWC Floor
                </label>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {policy.criticalVwcFloorPct.toFixed(1)}%
                </span>
              </div>
              <input
                id="slider-wilting-floor"
                type="range"
                min={10}
                max={24}
                step={0.5}
                value={policy.criticalVwcFloorPct}
                onChange={(e) =>
                  onUpdatePolicy({ criticalVwcFloorPct: parseFloat(e.target.value) })
                }
                className="w-full hydro-slider"
              />
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
