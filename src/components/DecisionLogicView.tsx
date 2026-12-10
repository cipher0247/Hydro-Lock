import { AlertTriangle, CheckCircle2, CloudRain, Filter, ShieldAlert, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  AuditLogEntry,
  LockoutPolicy,
  SystemSimulationSummary,
  WeatherDataset,
} from '../types/irrigation';

interface DecisionLogicViewProps {
  summary: SystemSimulationSummary;
  dataset: WeatherDataset;
  policy: LockoutPolicy;
  selectedZoneId: string;
  onSelectZoneId: (zoneId: string) => void;
  onApplyThresholdPair: (rainMm: number, popPct: number) => void;
  auditLog: AuditLogEntry[];
  onClearAuditLog: () => void;
}

const SENSITIVITY_RAIN_MM = [2, 4, 6, 8, 10, 12, 15];
const SENSITIVITY_POP_PCT = [30, 45, 60, 75, 85];

export function DecisionLogicView({
  summary,
  dataset,
  policy,
  selectedZoneId,
  onSelectZoneId,
  onApplyThresholdPair,
  auditLog,
  onClearAuditLog,
}: DecisionLogicViewProps) {
  const [logFilter, setLogFilter] = useState<'ALL' | AuditLogEntry['category']>('ALL');

  const activeEval =
    summary.zoneEvaluations.find((e) => e.zone.id === selectedZoneId) ??
    summary.zoneEvaluations[0];

  const filteredLogs = useMemo(() => {
    if (logFilter === 'ALL') return auditLog;
    return auditLog.filter((item) => item.category === logFilter);
  }, [auditLog, logFilter]);

  return (
    <div className="space-y-6">
      {/* Header & Zone Selector */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Rain Lock-out Decision Pipeline
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Real-time deterministic evaluation trace across all five control gates. Hardware interlocks take strict precedence over forecast suppression and root-zone rescue rules.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto">
          {summary.zoneEvaluations.map((ev, idx) => (
            <button
              key={ev.zone.id}
              type="button"
              onClick={() => onSelectZoneId(ev.zone.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                ev.zone.id === activeEval.zone.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Zone {idx + 1}: {ev.zone.emitterType}
            </button>
          ))}
        </div>
      </div>

      {/* 5-Gate Sequential Evaluation Table / Pipeline */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {activeEval.zone.name} — Active Gate Evaluation
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Dataset: {dataset.name} · Lookahead: {policy.lookaheadHours}h · Final Verdict:{' '}
              <span className="font-semibold text-slate-900">{activeEval.verdictLabel}</span>
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-600">
            Smart Runtime: {activeEval.smart48hMinutes} min · Fixed Baseline: {activeEval.fixed48hMinutes} min
          </div>
        </div>

        <div className="divide-y divide-slate-200">
          {activeEval.gates.map((gate) => {
            const outcomePresentation =
              gate.outcome === 'BLOCK'
                ? { label: 'LOCK-OUT ENGAGED', cls: 'text-amber-700', Icon: CloudRain }
                : gate.outcome === 'OVERRIDE'
                  ? { label: 'RESCUE OVERRIDE', cls: 'text-rose-700', Icon: AlertTriangle }
                  : gate.outcome === 'TRIM'
                    ? { label: 'RUNTIME TRIMMED', cls: 'text-[#1D4ED8]', Icon: ShieldAlert }
                    : { label: 'GATE CLEAR', cls: 'text-emerald-700', Icon: CheckCircle2 };

            const OutcomeIcon = outcomePresentation.Icon;

            return (
              <div
                key={gate.gateNumber}
                className={`px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center ${
                  gate.triggered ? 'bg-amber-50/40' : 'bg-white'
                }`}
              >
                <div className="lg:col-span-4">
                  <div className="text-xs font-mono text-slate-400">
                    0{gate.gateNumber}. Control Gate
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 mt-0.5">
                    {gate.name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">{gate.conditionSummary}</p>
                </div>

                <div className="lg:col-span-3 grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
                  <div>
                    <div className="text-[11px] text-slate-400 font-sans">Measured</div>
                    <div className="font-semibold text-slate-900 mt-0.5">{gate.measuredValue}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400 font-sans">Threshold</div>
                    <div className="text-slate-700 mt-0.5">{gate.thresholdValue}</div>
                  </div>
                </div>

                <div className="lg:col-span-2">
                  <div className={`inline-flex items-center gap-1.5 text-xs font-semibold ${outcomePresentation.cls}`}>
                    <OutcomeIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="whitespace-nowrap">{outcomePresentation.label}</span>
                  </div>
                </div>

                <div className="lg:col-span-3 text-xs text-slate-600 leading-relaxed">
                  {gate.explanation}
                </div>
              </div>
            );
          })}
        </div>

        {/* Boolean Expression Summary Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="text-xs font-mono text-slate-700 overflow-x-auto">
            LOCKOUT = HW_RAIN ∨ (P<sub>24h</sub> ≥ {policy.past24hCarryoverMm.toFixed(1)}) ∨ (P<sub>{policy.lookaheadHours}h</sub> ≥ {policy.rainDepthThresholdMm.toFixed(1)} ∧ PoP ≥ {policy.rainProbabilityGatePct}%) ∨ (Wind<sub>overhead</sub> ≥ {policy.maxWindSpeedKmh})
          </div>
          <div className="text-xs font-semibold text-slate-900 shrink-0">
            Result: {activeEval.verdictLabel}
          </div>
        </div>
      </section>

      {/* Bottom 2-Column Split: Threshold Sensitivity Matrix + Controller Audit Log */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Interactive Sensitivity Heatmap */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Forecast Gate Sensitivity Matrix
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Click any cell to apply that Rain Depth (mm) and Probability (PoP %) pair to the live controller. Current forecast in {policy.lookaheadHours}h window:{' '}
              <span className="font-mono tabular-nums font-semibold text-slate-800">
                {summary.forecastRainInWindowMm.toFixed(1)} mm @ {summary.peakPopInWindowPct}% PoP
              </span>
              .
            </p>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr>
                    <th className="p-2 text-left text-[11px] font-sans font-semibold text-slate-500 border-b border-slate-200">
                      PoP \ Depth
                    </th>
                    {SENSITIVITY_RAIN_MM.map((mm) => (
                      <th
                        key={mm}
                        className="p-2 text-center text-[11px] font-semibold text-slate-600 border-b border-slate-200"
                      >
                        {mm} mm
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {SENSITIVITY_POP_PCT.map((pop) => (
                    <tr key={pop}>
                      <td className="p-2 font-semibold text-slate-600 border-r border-slate-200">
                        ≥ {pop}%
                      </td>
                      {SENSITIVITY_RAIN_MM.map((mm) => {
                        const triggersLockout =
                          summary.forecastRainInWindowMm >= mm &&
                          summary.peakPopInWindowPct >= pop;
                        const isNearActive =
                          Math.abs(policy.rainDepthThresholdMm - mm) <= 0.75 &&
                          Math.abs(policy.rainProbabilityGatePct - pop) <= 5;
                        return (
                          <td key={`${pop}-${mm}`} className="p-1">
                            <button
                              type="button"
                              onClick={() => onApplyThresholdPair(mm, pop)}
                              className={`w-full py-2.5 px-1.5 text-[11px] font-medium rounded border transition-colors ${
                                triggersLockout
                                  ? 'bg-[#1D4ED8]/12 text-[#1D4ED8] border-[#1D4ED8]/30 hover:bg-[#1D4ED8]/20'
                                  : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                              } ${
                                isNearActive
                                  ? 'ring-2 ring-slate-900 ring-offset-1 font-bold'
                                  : ''
                              }`}
                              title={`Set lock-out threshold to ${mm} mm and ${pop}% PoP`}
                            >
                              {triggersLockout ? 'LOCK' : 'OPEN'}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>LOCK = Forecast triggers predictive rain suppression</span>
            <span className="font-mono tabular-nums">
              Active Policy: ≥ {policy.rainDepthThresholdMm.toFixed(1)} mm &amp; ≥ {policy.rainProbabilityGatePct}% PoP
            </span>
          </div>
        </section>

        {/* Controller Audit Log */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">Controller Audit Log</h2>
            </div>
            <button
              type="button"
              onClick={onClearAuditLog}
              disabled={auditLog.length === 0}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-rose-700 disabled:opacity-40 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>

          {/* Filter Bar */}
          <div className="px-5 py-2.5 border-b border-slate-100 flex items-center gap-1 overflow-x-auto bg-slate-50/50">
            {(['ALL', 'LOCKOUT', 'POLICY', 'OVERRIDE', 'TELEMETRY', 'ZONE'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setLogFilter(cat)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  logFilter === cat
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {cat === 'ALL' ? 'All Events' : cat.charAt(0) + cat.slice(1).toLowerCase()}
              </button>
            ))}
          </div>

          <div className="flex-1 max-h-[340px] overflow-y-auto divide-y divide-slate-100">
            {filteredLogs.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-slate-700">No matching audit entries</p>
                <p className="text-xs text-slate-500 mt-1">
                  Adjust lock-out thresholds, switch weather scenarios, or toggle manual zone overrides to log controller events.
                </p>
              </div>
            ) : (
              filteredLogs.map((entry) => (
                <div key={entry.id} className="px-5 py-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900">{entry.title}</span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                      {entry.timestamp}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{entry.detail}</p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
