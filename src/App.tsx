import { useCallback, useEffect, useMemo, useState } from 'react';
import { CaseStudyView } from './components/CaseStudyView';
import { ControlRoomView } from './components/ControlRoomView';
import { DecisionLogicView } from './components/DecisionLogicView';
import { ActiveTab, TopNav } from './components/TopNav';
import { ZoneMatrixView } from './components/ZoneMatrixView';
import {
  CASE_STUDY_SCENARIOS,
  DEFAULT_POLICY,
  DEFAULT_ZONES,
  STATION_PRESETS,
} from './data/scenarios';
import { evaluateSystem } from './engine/hydrologyEngine';
import { fetchOpenMeteoForecast } from './services/weatherApi';
import {
  AuditLogEntry,
  DataSourceMode,
  IrrigationZone,
  LockoutPolicy,
  StationPreset,
  WeatherDataset,
} from './types/irrigation';

const STORAGE_KEY_POLICY = 'hydrolock_policy_v1';
const STORAGE_KEY_ZONES = 'hydrolock_zones_v1';

function nowTimestamp(): string {
  return new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function loadSavedPolicy(): LockoutPolicy {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_POLICY);
    if (!raw) return DEFAULT_POLICY;
    return { ...DEFAULT_POLICY, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_POLICY;
  }
}

function loadSavedZones(): IrrigationZone[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ZONES);
    if (!raw) return DEFAULT_ZONES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_ZONES;
  } catch {
    return DEFAULT_ZONES;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('control-room');
  const [dataSourceMode, setDataSourceMode] = useState<DataSourceMode>('scenario');
  const [activeScenarioId, setActiveScenarioId] = useState<string>(CASE_STUDY_SCENARIOS[0].id);
  const [selectedStation, setSelectedStation] = useState<StationPreset>(STATION_PRESETS[0]);
  const [liveDataset, setLiveDataset] = useState<WeatherDataset | null>(null);
  const [isFetchingLive, setIsFetchingLive] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  const [policy, setPolicy] = useState<LockoutPolicy>(loadSavedPolicy);
  const [zones, setZones] = useState<IrrigationZone[]>(loadSavedZones);
  const [selectedZoneId, setSelectedZoneId] = useState<string>(() => loadSavedZones()[0]?.id ?? 'zone-1');

  const [activeHour, setActiveHour] = useState<number>(6);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([
    {
      id: 'init-1',
      timestamp: nowTimestamp(),
      category: 'LOCKOUT',
      title: 'Controller Initialized — Incoming Pacific Front',
      detail: 'Evaluated 48h forecast horizon across 4 zones with 5.0 mm / 60% PoP rain lock-out gate.',
    },
  ]);

  const appendLog = useCallback(
    (category: AuditLogEntry['category'], title: string, detail: string) => {
      setAuditLog((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: nowTimestamp(),
          category,
          title,
          detail,
        },
        ...prev.slice(0, 49),
      ]);
    },
    []
  );

  // Persist policy & zones to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_POLICY, JSON.stringify(policy));
    } catch {
      // Ignore storage quota errors
    }
  }, [policy]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_ZONES, JSON.stringify(zones));
    } catch {
      // Ignore storage quota errors
    }
  }, [zones]);

  // 48-hour playback timer
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setActiveHour((prev) => (prev >= 47 ? 0 : prev + 1));
    }, 320);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const activeDataset: WeatherDataset = useMemo(() => {
    if (dataSourceMode === 'live' && liveDataset) {
      return liveDataset;
    }
    return (
      CASE_STUDY_SCENARIOS.find((s) => s.id === activeScenarioId) ?? CASE_STUDY_SCENARIOS[0]
    );
  }, [dataSourceMode, liveDataset, activeScenarioId]);

  const summary = useMemo(
    () => evaluateSystem(zones, activeDataset, policy),
    [zones, activeDataset, policy]
  );

  // Ensure selectedZoneId stays valid if a zone is deleted
  useEffect(() => {
    if (!zones.some((z) => z.id === selectedZoneId) && zones.length > 0) {
      setSelectedZoneId(zones[0].id);
    }
  }, [zones, selectedZoneId]);

  const handleFetchLiveWeather = useCallback(
    async (station: StationPreset) => {
      setIsFetchingLive(true);
      setLiveError(null);
      try {
        const fetched = await fetchOpenMeteoForecast(station);
        setLiveDataset(fetched);
        setDataSourceMode('live');
        appendLog(
          'TELEMETRY',
          `Live Forecast Synced — ${station.name}`,
          `Open-Meteo returned 48h FAO-56 ET0 & precipitation (${fetched.past24hRainMm.toFixed(1)} mm past 24h).`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to reach Open-Meteo forecast API.';
        setLiveError(msg);
      } finally {
        setIsFetchingLive(false);
      }
    },
    [appendLog]
  );

  const handleChangeDataSourceMode = useCallback(
    (mode: DataSourceMode) => {
      setDataSourceMode(mode);
      if (mode === 'live' && !liveDataset && !isFetchingLive) {
        void handleFetchLiveWeather(selectedStation);
      }
    },
    [liveDataset, isFetchingLive, handleFetchLiveWeather, selectedStation]
  );

  const handleSelectScenario = useCallback(
    (scenarioId: string) => {
      setActiveScenarioId(scenarioId);
      setDataSourceMode('scenario');
      const sc = CASE_STUDY_SCENARIOS.find((s) => s.id === scenarioId);
      if (sc) {
        appendLog('TELEMETRY', `Scenario Loaded — ${sc.name}`, sc.description);
      }
    },
    [appendLog]
  );

  const handleSelectStation = useCallback(
    (station: StationPreset) => {
      setSelectedStation(station);
      if (dataSourceMode === 'live') {
        void handleFetchLiveWeather(station);
      }
    },
    [dataSourceMode, handleFetchLiveWeather]
  );

  const handleUpdatePolicy = useCallback(
    (patch: Partial<LockoutPolicy>, auditNote?: string) => {
      setPolicy((prev) => ({ ...prev, ...patch }));
      if (auditNote) {
        appendLog('POLICY', 'Lock-out Policy Updated', auditNote);
      }
    },
    [appendLog]
  );

  const handleResetPolicy = useCallback(() => {
    setPolicy(DEFAULT_POLICY);
    appendLog('POLICY', 'Calibration Reset', 'Restored default rain lock-out thresholds (5.0 mm / 60% PoP / 24h).');
  }, [appendLog]);

  const handleToggleManualOverride = useCallback(
    (zoneId: string) => {
      setZones((prev) =>
        prev.map((z) => {
          if (z.id !== zoneId) return z;
          const nextState = !z.manualOverrideActive;
          appendLog(
            'OVERRIDE',
            `${nextState ? 'Manual Override Engaged' : 'Manual Override Released'} — ${z.name}`,
            nextState
              ? 'Operator forced solenoid execution bypassing automated rain lock-out.'
              : 'Returned valve scheduling authority to automated forecast controller.'
          );
          return { ...z, manualOverrideActive: nextState };
        })
      );
    },
    [appendLog]
  );

  const handleUpdateZone = useCallback((zoneId: string, patch: Partial<IrrigationZone>) => {
    setZones((prev) => prev.map((z) => (z.id === zoneId ? { ...z, ...patch } : z)));
  }, []);

  const handleAddZone = useCallback(
    (zone: IrrigationZone) => {
      setZones((prev) => [...prev, zone]);
      setSelectedZoneId(zone.id);
      appendLog('ZONE', `Zone Added — ${zone.name}`, `${zone.crop} (${zone.soilType}, ${zone.emitterType}, ${zone.areaM2} m²).`);
    },
    [appendLog]
  );

  const handleRemoveZone = useCallback(
    (zoneId: string) => {
      const target = zones.find((z) => z.id === zoneId);
      setZones((prev) => prev.filter((z) => z.id !== zoneId));
      if (target) {
        appendLog('ZONE', `Zone Removed — ${target.name}`, 'Removed hydraulic block from controller schedule.');
      }
    },
    [zones, appendLog]
  );

  const handleResetZones = useCallback(() => {
    setZones(DEFAULT_ZONES);
    setSelectedZoneId(DEFAULT_ZONES[0].id);
    appendLog('ZONE', 'Zones Reset', 'Restored 4 baseline case-study zones.');
  }, [appendLog]);

  const handleApplyThresholdPair = useCallback(
    (rainMm: number, popPct: number) => {
      setPolicy((prev) => ({
        ...prev,
        rainDepthThresholdMm: rainMm,
        rainProbabilityGatePct: popPct,
      }));
      appendLog(
        'POLICY',
        'Sensitivity Gate Applied',
        `Updated rain lock-out threshold to ≥ ${rainMm.toFixed(1)} mm and ≥ ${popPct}% PoP.`
      );
    },
    [appendLog]
  );

  const triggerDownload = (filename: string, content: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = useCallback(() => {
    const headers = [
      'Zone',
      'Crop',
      'Soil',
      'Emitter',
      'Start_VWC_%',
      'Daily_ETc_mm',
      'Verdict',
      'Fixed_48h_Liters',
      'Smart_48h_Liters',
      'Water_Saved_Liters',
      'Runoff_Prevented_Liters',
    ];
    const rows = summary.zoneEvaluations.map((ev) =>
      [
        `"${ev.zone.name}"`,
        `"${ev.zone.crop}"`,
        `"${ev.zone.soilType}"`,
        `"${ev.zone.emitterType}"`,
        ev.currentVwcPct.toFixed(1),
        ev.dailyEtcMm.toFixed(2),
        `"${ev.verdictLabel}"`,
        ev.fixed48hLiters,
        ev.smart48hLiters,
        ev.waterSavedLiters,
        ev.runoffPreventedLiters,
      ].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    triggerDownload(`hydrolock-case-study-${activeDataset.id}.csv`, csv, 'text/csv;charset=utf-8;');
    appendLog('TELEMETRY', 'CSV Report Exported', `Exported 48h zone balance table for ${activeDataset.name}.`);
  }, [summary, activeDataset, appendLog]);

  const handleExportJson = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      dataset: {
        id: activeDataset.id,
        name: activeDataset.name,
        location: activeDataset.locationLabel,
        past24hRainMm: activeDataset.past24hRainMm,
      },
      policy,
      systemSummary: {
        posture: summary.postureLabel,
        forecastRainInWindowMm: summary.forecastRainInWindowMm,
        peakPopInWindowPct: summary.peakPopInWindowPct,
        totalFixedLiters48h: summary.totalFixedLiters48h,
        totalSmartLiters48h: summary.totalSmartLiters48h,
        totalWaterSavedLiters48h: summary.totalWaterSavedLiters48h,
        totalWaterSavedPct: summary.totalWaterSavedPct,
        projected30DaySavedM3: summary.projected30DaySavedM3,
      },
      zones: summary.zoneEvaluations.map((ev) => ({
        name: ev.zone.name,
        verdict: ev.verdictLabel,
        reason: ev.primaryReason,
        fixed48hLiters: ev.fixed48hLiters,
        smart48hLiters: ev.smart48hLiters,
        waterSavedLiters: ev.waterSavedLiters,
      })),
    };
    triggerDownload(
      `hydrolock-snapshot-${activeDataset.id}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
    appendLog('TELEMETRY', 'JSON Snapshot Exported', `Saved controller configuration & telemetry snapshot.`);
  }, [activeDataset, policy, summary, appendLog]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onExportReport={handleExportCsv}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {activeTab === 'control-room' && (
          <ControlRoomView
            dataSourceMode={dataSourceMode}
            onChangeDataSourceMode={handleChangeDataSourceMode}
            activeScenarioId={activeScenarioId}
            onSelectScenario={handleSelectScenario}
            selectedStation={selectedStation}
            onSelectStation={handleSelectStation}
            onFetchLiveWeather={handleFetchLiveWeather}
            isFetchingLive={isFetchingLive}
            liveError={liveError}
            activeDataset={activeDataset}
            policy={policy}
            onUpdatePolicy={handleUpdatePolicy}
            onResetPolicy={handleResetPolicy}
            summary={summary}
            selectedZoneId={selectedZoneId}
            onSelectZoneId={setSelectedZoneId}
            onToggleManualOverride={handleToggleManualOverride}
            activeHour={activeHour}
            onChangeActiveHour={(h) => {
              setIsPlaying(false);
              setActiveHour(h);
            }}
            isPlaying={isPlaying}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onNavigateDecisionLogic={(zoneId) => {
              setSelectedZoneId(zoneId);
              setActiveTab('decision-logic');
            }}
          />
        )}

        {activeTab === 'decision-logic' && (
          <DecisionLogicView
            summary={summary}
            dataset={activeDataset}
            policy={policy}
            selectedZoneId={selectedZoneId}
            onSelectZoneId={setSelectedZoneId}
            onApplyThresholdPair={handleApplyThresholdPair}
            auditLog={auditLog}
            onClearAuditLog={() => setAuditLog([])}
          />
        )}

        {activeTab === 'zone-matrix' && (
          <ZoneMatrixView
            evaluations={summary.zoneEvaluations}
            onUpdateZone={handleUpdateZone}
            onAddZone={handleAddZone}
            onRemoveZone={handleRemoveZone}
            onResetZones={handleResetZones}
          />
        )}

        {activeTab === 'case-study' && (
          <CaseStudyView
            summary={summary}
            dataset={activeDataset}
            policy={policy}
            onExportCsv={handleExportCsv}
            onExportJson={handleExportJson}
            onOpenControlRoom={() => setActiveTab('control-room')}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>HydroLock · Forecast-Based Smart Irrigation &amp; Rain Lock-out Case Study</span>
          <span>FAO-56 Water-Balance Model · Live Open-Meteo Telemetry Support</span>
        </div>
      </footer>
    </div>
  );
}
