import { Pause, Play } from 'lucide-react';
import { useMemo, useState } from 'react';
import { HourlyWeatherPoint, LockoutPolicy, ZoneEvaluation } from '../types/irrigation';

interface HydrologyTimelineChartProps {
  evaluation: ZoneEvaluation;
  hourlyWeather: HourlyWeatherPoint[];
  policy: LockoutPolicy;
  activeHour: number;
  onChangeActiveHour: (hour: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
}

export function HydrologyTimelineChart({
  evaluation,
  hourlyWeather,
  policy,
  activeHour,
  onChangeActiveHour,
  isPlaying,
  onTogglePlay,
}: HydrologyTimelineChartProps) {
  const [hoverHour, setHoverHour] = useState<number | null>(null);
  const { zone, timeline } = evaluation;

  const inspectHour = hoverHour !== null ? hoverHour : activeHour;
  const inspectedPoint = timeline[inspectHour] ?? timeline[0];
  const inspectedWx = hourlyWeather[inspectHour] ?? hourlyWeather[0];

  // SVG coordinate math
  const width = 880;
  const height = 290;
  const pad = { top: 24, right: 54, bottom: 40, left: 52 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const { minVwc, maxVwc, maxRain } = useMemo(() => {
    const allVwc = timeline.flatMap((t) => [t.smartVwcPct, t.fixedVwcPct]);
    const minV = Math.floor(Math.min(zone.wiltingPointPct - 2, ...allVwc) / 2) * 2;
    const maxV = Math.ceil(Math.max(zone.fieldCapacityPct + 4, ...allVwc) / 2) * 2;
    const maxR = Math.max(3, ...timeline.map((t) => t.precipitationMm)) * 1.15;
    return { minVwc: minV, maxVwc: maxV, maxRain: maxR };
  }, [timeline, zone.fieldCapacityPct, zone.wiltingPointPct]);

  const xForHour = (h: number) => pad.left + (h / 47) * plotW;
  const yForVwc = (vwc: number) =>
    pad.top + plotH - ((vwc - minVwc) / Math.max(1, maxVwc - minVwc)) * plotH;
  const yForRain = (mm: number) => pad.top + plotH - (mm / maxRain) * (plotH * 0.52);

  const smartPath = useMemo(() => {
    return timeline
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${xForHour(pt.hourIndex).toFixed(1)} ${yForVwc(pt.smartVwcPct).toFixed(1)}`)
      .join(' ');
  }, [timeline, minVwc, maxVwc]);

  const fixedPath = useMemo(() => {
    return timeline
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${xForHour(pt.hourIndex).toFixed(1)} ${yForVwc(pt.fixedVwcPct).toFixed(1)}`)
      .join(' ');
  }, [timeline, minVwc, maxVwc]);

  const lookaheadEndHour = Math.min(47, policy.lookaheadHours);
  const lookaheadXEnd = xForHour(lookaheadEndHour);

  const vwcTicks = useMemo(() => {
    const step = Math.max(4, Math.round((maxVwc - minVwc) / 4));
    const arr: number[] = [];
    for (let v = minVwc; v <= maxVwc; v += step) {
      arr.push(v);
    }
    return arr;
  }, [minVwc, maxVwc]);

  const barWidth = Math.max(6, plotW / 48 - 3);

  return (
    <div className="space-y-4">
      {/* Precision Telemetry Readout Bar for Inspected Hour */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-100">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
          <div className="font-mono tabular-nums font-semibold text-slate-900">
            T+{String(inspectedPoint.hourIndex).padStart(2, '0')}h · {inspectedPoint.dayLabel} {inspectedPoint.timestampLabel}
          </div>
          <div className="text-slate-500">
            Smart VWC{' '}
            <span className="font-mono tabular-nums font-semibold text-[#1D4ED8]">
              {inspectedPoint.smartVwcPct.toFixed(1)}%
            </span>
          </div>
          <div className="text-slate-500">
            Fixed-Timer VWC{' '}
            <span className="font-mono tabular-nums font-semibold text-slate-700">
              {inspectedPoint.fixedVwcPct.toFixed(1)}%
            </span>
          </div>
          <div className="text-slate-500">
            Rain{' '}
            <span className="font-mono tabular-nums font-semibold text-sky-700">
              {inspectedPoint.precipitationMm.toFixed(2)} mm
            </span>
            <span className="font-mono tabular-nums text-slate-400 ml-1">
              ({inspectedPoint.rainProbabilityPct}% PoP)
            </span>
          </div>
          <div className="text-slate-500">
            ET<sub>c</sub>{' '}
            <span className="font-mono tabular-nums font-semibold text-slate-800">
              {inspectedPoint.etCropMm.toFixed(2)} mm/h
            </span>
          </div>
          <div className="text-slate-500">
            Wind{' '}
            <span className="font-mono tabular-nums font-semibold text-slate-800">
              {inspectedWx.windSpeedKmh.toFixed(0)} km/h
            </span>
          </div>
        </div>

        {/* Legend (clean inline typographic markers, zero pills) */}
        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-[#1D4ED8] inline-block" />
            Smart VWC
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 border-t-2 border-dashed border-slate-500 inline-block" />
            Fixed Timer
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-sky-500/45 inline-block rounded-[1px]" />
            Hourly Rain
          </span>
        </div>
      </div>

      {/* SVG Dual-Axis Precision Chart */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[640px] h-auto select-none cursor-crosshair"
          role="img"
          aria-label={`48-hour soil moisture and precipitation forecast chart for ${zone.name}`}
          onMouseLeave={() => setHoverHour(null)}
        >
          {/* Lookahead Window Shading */}
          <rect
            x={pad.left}
            y={pad.top}
            width={Math.max(0, lookaheadXEnd - pad.left)}
            height={plotH}
            fill="#EFF6FF"
            opacity="0.65"
          />
          <line
            x1={lookaheadXEnd}
            x2={lookaheadXEnd}
            y1={pad.top}
            y2={pad.top + plotH}
            stroke="#93C5FD"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <text
            x={Math.min(lookaheadXEnd - 6, pad.left + 128)}
            y={pad.top + 13}
            textAnchor={lookaheadXEnd - pad.left < 135 ? 'start' : 'end'}
            className="fill-[#1D4ED8] text-[10px] font-mono"
          >
            {policy.lookaheadHours}h Lookahead Gate
          </text>

          {/* Horizontal VWC Gridlines */}
          {vwcTicks.map((tick) => {
            const y = yForVwc(tick);
            return (
              <g key={tick}>
                <line
                  x1={pad.left}
                  x2={width - pad.right}
                  y1={y}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeWidth="1"
                />
                <text
                  x={pad.left - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-500 text-[10px] font-mono"
                >
                  {tick}%
                </text>
              </g>
            );
          })}

          {/* Field Capacity Reference Line */}
          <line
            x1={pad.left}
            x2={width - pad.right}
            y1={yForVwc(zone.fieldCapacityPct)}
            y2={yForVwc(zone.fieldCapacityPct)}
            stroke="#15803D"
            strokeWidth="1"
            strokeDasharray="4 4"
            opacity="0.7"
          />
          <text
            x={width - pad.right - 4}
            y={yForVwc(zone.fieldCapacityPct) - 4}
            textAnchor="end"
            className="fill-[#15803D] text-[9.5px] font-mono"
          >
            Field Capacity ({zone.fieldCapacityPct}%)
          </text>

          {/* MAD Trigger Reference Line */}
          <line
            x1={pad.left}
            x2={width - pad.right}
            y1={yForVwc(evaluation.madTriggerVwcPct)}
            y2={yForVwc(evaluation.madTriggerVwcPct)}
            stroke="#B45309"
            strokeWidth="1"
            strokeDasharray="2 4"
            opacity="0.7"
          />
          <text
            x={width - pad.right - 4}
            y={yForVwc(evaluation.madTriggerVwcPct) - 4}
            textAnchor="end"
            className="fill-[#B45309] text-[9.5px] font-mono"
          >
            MAD Floor ({evaluation.madTriggerVwcPct}%)
          </text>

          {/* Hourly Precipitation Bars (Right Axis) */}
          {timeline.map((pt) => {
            if (pt.precipitationMm <= 0) return null;
            const cx = xForHour(pt.hourIndex);
            const barTop = yForRain(pt.precipitationMm);
            const barH = Math.max(2, pad.top + plotH - barTop);
            return (
              <rect
                key={`rain-${pt.hourIndex}`}
                x={cx - barWidth / 2}
                y={barTop}
                width={barWidth}
                height={barH}
                rx="1"
                fill="#0284C7"
                opacity={pt.hourIndex <= lookaheadEndHour ? 0.45 : 0.25}
              />
            );
          })}

          {/* Right Axis Labels (Rain mm/h) */}
          {[0, maxRain / 2, maxRain].map((val, idx) => {
            const y = yForRain(val);
            return (
              <text
                key={`rain-tick-${idx}`}
                x={width - pad.right + 8}
                y={y + 3}
                textAnchor="start"
                className="fill-sky-700 text-[10px] font-mono"
              >
                {val.toFixed(1)}
              </text>
            );
          })}
          <text
            x={width - pad.right + 8}
            y={pad.top + 10}
            textAnchor="start"
            className="fill-sky-700 text-[9.5px] font-mono"
          >
            mm/h
          </text>

          {/* Left Axis Title */}
          <text
            x={pad.left - 8}
            y={pad.top - 9}
            textAnchor="end"
            className="fill-slate-500 text-[9.5px] font-mono"
          >
            VWC %
          </text>

          {/* Fixed-Timer Soil Moisture Curve (Dashed) */}
          <path
            d={fixedPath}
            fill="none"
            stroke="#64748B"
            strokeWidth="1.75"
            strokeDasharray="5 4"
          />

          {/* Smart Forecast Soil Moisture Curve (Solid) */}
          <path
            d={smartPath}
            fill="none"
            stroke="#1D4ED8"
            strokeWidth="2.4"
          />

          {/* Valve Dispatch / Lock-out Event Markers */}
          {timeline.map((pt) => {
            if (pt.event === 'NONE') return null;
            const cx = xForHour(pt.hourIndex);
            const cy = yForVwc(pt.smartVwcPct);
            const isLocked = pt.event === 'LOCKED_OUT';
            const isCritical = pt.event === 'CRITICAL_PULSE';
            const fill = isLocked ? '#B45309' : isCritical ? '#DC2626' : '#15803D';
            const label =
              pt.event === 'LOCKED_OUT'
                ? 'LOCKED'
                : pt.event === 'TRIMMED'
                  ? 'TRIMMED'
                  : pt.event === 'CRITICAL_PULSE'
                    ? 'RESCUE'
                    : pt.event === 'MANUAL_RUN'
                      ? 'MANUAL'
                      : 'RUN';

            return (
              <g key={`evt-${pt.hourIndex}`}>
                <line
                  x1={cx}
                  x2={cx}
                  y1={cy}
                  y2={pad.top + plotH}
                  stroke={fill}
                  strokeWidth="1"
                  opacity="0.35"
                />
                <circle cx={cx} cy={cy} r="4.5" fill="#FFFFFF" stroke={fill} strokeWidth="2" />
                <text
                  x={cx}
                  y={pad.top + plotH + 14}
                  textAnchor="middle"
                  fill={fill}
                  className="text-[9px] font-mono font-semibold"
                >
                  {label}
                </text>
              </g>
            );
          })}

          {/* Active Crosshair Line */}
          <line
            x1={xForHour(inspectHour)}
            x2={xForHour(inspectHour)}
            y1={pad.top}
            y2={pad.top + plotH}
            stroke="#0F172A"
            strokeWidth="1"
            opacity="0.45"
          />
          <circle
            cx={xForHour(inspectHour)}
            cy={yForVwc(inspectedPoint.smartVwcPct)}
            r="4"
            fill="#1D4ED8"
          />
          <circle
            cx={xForHour(inspectHour)}
            cy={yForVwc(inspectedPoint.fixedVwcPct)}
            r="3"
            fill="#64748B"
          />

          {/* X-Axis Time Ticks (Every 6 hours) */}
          {[0, 6, 12, 18, 24, 30, 36, 42, 47].map((h) => (
            <text
              key={`x-${h}`}
              x={xForHour(h)}
              y={height - 6}
              textAnchor="middle"
              className="fill-slate-500 text-[10px] font-mono"
            >
              +{h}h ({timeline[h]?.timestampLabel})
            </text>
          ))}

          {/* Interactive Invisible Hit Columns */}
          {timeline.map((pt) => {
            const cx = xForHour(pt.hourIndex);
            const colW = plotW / 47;
            return (
              <rect
                key={`hit-${pt.hourIndex}`}
                x={cx - colW / 2}
                y={pad.top}
                width={colW}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverHour(pt.hourIndex)}
                onClick={() => onChangeActiveHour(pt.hourIndex)}
              />
            );
          })}
        </svg>
      </div>

      {/* Interactive 48h Time-Horizon Playback Scrubber */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2 border-t border-slate-100">
        <button
          type="button"
          onClick={onTogglePlay}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          {isPlaying ? (
            <>
              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Pause Playback</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Play 48h Simulation</span>
            </>
          )}
        </button>

        <div className="flex-1 flex items-center gap-3">
          <label htmlFor="timeline-scrubber" className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Horizon Scrubber
          </label>
          <input
            id="timeline-scrubber"
            type="range"
            min={0}
            max={47}
            step={1}
            value={activeHour}
            onChange={(e) => onChangeActiveHour(parseInt(e.target.value, 10))}
            className="w-full hydro-slider"
          />
          <span className="text-xs font-mono tabular-nums font-semibold text-slate-900 w-16 text-right shrink-0">
            T+{String(activeHour).padStart(2, '0')}h
          </span>
        </div>
      </div>
    </div>
  );
}
