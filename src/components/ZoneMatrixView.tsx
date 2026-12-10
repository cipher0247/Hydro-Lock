import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { EmitterType, IrrigationZone, SoilType, ZoneEvaluation } from '../types/irrigation';

interface ZoneMatrixViewProps {
  evaluations: ZoneEvaluation[];
  onUpdateZone: (zoneId: string, patch: Partial<IrrigationZone>) => void;
  onAddZone: (zone: IrrigationZone) => void;
  onRemoveZone: (zoneId: string) => void;
  onResetZones: () => void;
}

const SOIL_PRESETS: Record<SoilType, { fc: number; wp: number }> = {
  'Sandy Loam': { fc: 26, wp: 10 },
  Loam: { fc: 34, wp: 14 },
  'Silty Loam': { fc: 32, wp: 13 },
  'Clay Loam': { fc: 38, wp: 18 },
};

const EMITTER_TYPES: EmitterType[] = ['Drip', 'Micro-Spray', 'Bubbler', 'Rotor'];

export function ZoneMatrixView({
  evaluations,
  onUpdateZone,
  onAddZone,
  onRemoveZone,
  onResetZones,
}: ZoneMatrixViewProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCrop, setNewCrop] = useState('');
  const [newSoil, setNewSoil] = useState<SoilType>('Loam');
  const [newEmitter, setNewEmitter] = useState<EmitterType>('Drip');
  const [newArea, setNewArea] = useState(350);
  const [newFlow, setNewFlow] = useState(24);
  const [newKc, setNewKc] = useState(0.85);
  const [newVwc, setNewVwc] = useState(21);

  const handleCreateZone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const preset = SOIL_PRESETS[newSoil];
    const zone: IrrigationZone = {
      id: `zone-${Date.now()}`,
      name: newName.trim(),
      crop: newCrop.trim() || 'Mixed Row Crop',
      soilType: newSoil,
      emitterType: newEmitter,
      areaM2: Math.max(20, newArea),
      flowRateLpm: Math.max(5, newFlow),
      cropCoefficientKc: Math.min(1.4, Math.max(0.3, newKc)),
      rootDepthMm: 450,
      fieldCapacityPct: preset.fc,
      wiltingPointPct: preset.wp,
      madPct: 0.5,
      initialVwcPct: Math.min(preset.fc, Math.max(preset.wp, newVwc)),
      fixedDailyMinutes: 35,
      fixedStartHour: 6,
      manualOverrideActive: false,
    };
    onAddZone(zone);
    setNewName('');
    setNewCrop('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Agronomic Zone Matrix &amp; Soil Physics
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Configure root-zone depth, FAO-56 crop coefficient (K<sub>c</sub>), emitter delivery rate, and starting soil volumetric water content. Changes immediately recalculate the 48-hour water balance.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onResetZones}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-400 rounded-md transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Zones</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-[#1D4ED8] rounded-md transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showAddForm ? 'Cancel' : 'Add Zone'}</span>
          </button>
        </div>
      </div>

      {/* Add Custom Zone Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateZone}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-slate-900">Register New Irrigation Zone</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="new-zone-name" className="block text-xs font-medium text-slate-600 mb-1">
                Zone Name
              </label>
              <input
                id="new-zone-name"
                type="text"
                required
                placeholder="e.g., Zone 5 — Berry Tunnel"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full h-10 px-3 text-xs border border-slate-200 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
              />
            </div>
            <div>
              <label htmlFor="new-zone-crop" className="block text-xs font-medium text-slate-600 mb-1">
                Crop / Vegetation
              </label>
              <input
                id="new-zone-crop"
                type="text"
                placeholder="e.g., Strawberries"
                value={newCrop}
                onChange={(e) => setNewCrop(e.target.value)}
                className="w-full h-10 px-3 text-xs border border-slate-200 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
              />
            </div>
            <div>
              <label htmlFor="new-zone-soil" className="block text-xs font-medium text-slate-600 mb-1">
                Soil Texture
              </label>
              <select
                id="new-zone-soil"
                value={newSoil}
                onChange={(e) => setNewSoil(e.target.value as SoilType)}
                className="w-full h-10 px-3 text-xs bg-white border border-slate-200 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
              >
                {(Object.keys(SOIL_PRESETS) as SoilType[]).map((s) => (
                  <option key={s} value={s}>
                    {s} (FC {SOIL_PRESETS[s].fc}%)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="new-zone-emitter" className="block text-xs font-medium text-slate-600 mb-1">
                Emitter Hardware
              </label>
              <select
                id="new-zone-emitter"
                value={newEmitter}
                onChange={(e) => setNewEmitter(e.target.value as EmitterType)}
                className="w-full h-10 px-3 text-xs bg-white border border-slate-200 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
              >
                {EMITTER_TYPES.map((em) => (
                  <option key={em} value={em}>
                    {em}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="new-zone-area" className="block text-xs font-medium text-slate-600 mb-1">
                Irrigated Area (m²)
              </label>
              <input
                id="new-zone-area"
                type="number"
                min={20}
                max={5000}
                value={newArea}
                onChange={(e) => setNewArea(Number(e.target.value))}
                className="w-full h-10 px-3 text-xs font-mono tabular-nums border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="new-zone-flow" className="block text-xs font-medium text-slate-600 mb-1">
                Manifold Flow (L/min)
              </label>
              <input
                id="new-zone-flow"
                type="number"
                min={5}
                max={200}
                value={newFlow}
                onChange={(e) => setNewFlow(Number(e.target.value))}
                className="w-full h-10 px-3 text-xs font-mono tabular-nums border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="new-zone-kc" className="block text-xs font-medium text-slate-600 mb-1">
                Crop Coefficient (K<sub>c</sub>)
              </label>
              <input
                id="new-zone-kc"
                type="number"
                step="0.05"
                min={0.3}
                max={1.35}
                value={newKc}
                onChange={(e) => setNewKc(Number(e.target.value))}
                className="w-full h-10 px-3 text-xs font-mono tabular-nums border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="new-zone-vwc" className="block text-xs font-medium text-slate-600 mb-1">
                Starting Soil VWC (%)
              </label>
              <input
                id="new-zone-vwc"
                type="number"
                step="0.5"
                min={10}
                max={38}
                value={newVwc}
                onChange={(e) => setNewVwc(Number(e.target.value))}
                className="w-full h-10 px-3 text-xs font-mono tabular-nums border border-slate-200 rounded-md"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors"
            >
              Save Zone to Controller
            </button>
          </div>
        </form>
      )}

      {/* Editable Zone Cards Grid (flat single-elevation 2-column grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {evaluations.map((ev) => {
          const { zone } = ev;
          return (
            <div
              key={zone.id}
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-5"
            >
              <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">{zone.name}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {zone.crop} · {zone.areaM2} m² · {zone.flowRateLpm} L/min · {ev.verdictLabel}
                  </p>
                </div>
                {evaluations.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onRemoveZone(zone.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-700 rounded transition-colors"
                    aria-label={`Remove ${zone.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Soil & Emitter Selectors */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Soil Texture Class
                  </label>
                  <select
                    value={zone.soilType}
                    onChange={(e) => {
                      const nextSoil = e.target.value as SoilType;
                      const preset = SOIL_PRESETS[nextSoil];
                      onUpdateZone(zone.id, {
                        soilType: nextSoil,
                        fieldCapacityPct: preset.fc,
                        wiltingPointPct: preset.wp,
                        initialVwcPct: Math.min(preset.fc - 1, Math.max(preset.wp + 1, zone.initialVwcPct)),
                      });
                    }}
                    className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-md"
                  >
                    {(Object.keys(SOIL_PRESETS) as SoilType[]).map((soil) => (
                      <option key={soil} value={soil}>
                        {soil} (FC {SOIL_PRESETS[soil].fc}% / WP {SOIL_PRESETS[soil].wp}%)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Emitter Hardware
                  </label>
                  <select
                    value={zone.emitterType}
                    onChange={(e) =>
                      onUpdateZone(zone.id, { emitterType: e.target.value as EmitterType })
                    }
                    className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-md"
                  >
                    {EMITTER_TYPES.map((em) => (
                      <option key={em} value={em}>
                        {em} {em === 'Micro-Spray' || em === 'Rotor' ? '(Wind Sensitive)' : '(Sub-canopy)'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Interactive Hydrological Sliders */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-600">Starting Soil VWC</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {zone.initialVwcPct.toFixed(1)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={zone.wiltingPointPct}
                    max={zone.fieldCapacityPct}
                    step={0.5}
                    value={zone.initialVwcPct}
                    onChange={(e) =>
                      onUpdateZone(zone.id, { initialVwcPct: parseFloat(e.target.value) })
                    }
                    className="w-full hydro-slider"
                  />
                  <div className="flex justify-between text-[10px] font-mono tabular-nums text-slate-400">
                    <span>WP {zone.wiltingPointPct}%</span>
                    <span>MAD {ev.madTriggerVwcPct}%</span>
                    <span>FC {zone.fieldCapacityPct}%</span>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-600">Crop Coefficient (K<sub>c</sub>)</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {zone.cropCoefficientKc.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.35}
                    max={1.3}
                    step={0.05}
                    value={zone.cropCoefficientKc}
                    onChange={(e) =>
                      onUpdateZone(zone.id, { cropCoefficientKc: parseFloat(e.target.value) })
                    }
                    className="w-full hydro-slider"
                  />
                  <div className="flex justify-between text-[10px] font-mono tabular-nums text-slate-400">
                    <span>0.35 (Dormant)</span>
                    <span>1.30 (Peak)</span>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-600">Root Zone Depth</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {zone.rootDepthMm} mm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={150}
                    max={900}
                    step={50}
                    value={zone.rootDepthMm}
                    onChange={(e) =>
                      onUpdateZone(zone.id, { rootDepthMm: parseInt(e.target.value, 10) })
                    }
                    className="w-full hydro-slider"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-600">Fixed-Timer Schedule</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {zone.fixedDailyMinutes} min/day
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={90}
                    step={5}
                    value={zone.fixedDailyMinutes}
                    onChange={(e) =>
                      onUpdateZone(zone.id, { fixedDailyMinutes: parseInt(e.target.value, 10) })
                    }
                    className="w-full hydro-slider"
                  />
                </div>
              </div>

              {/* Calculated Soil Balance Summary Footer */}
              <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-3 text-xs font-mono tabular-nums">
                <div>
                  <span className="text-[11px] font-sans text-slate-400 block">Available Water</span>
                  <span className="font-semibold text-slate-900">{ev.availableWaterMm.toFixed(1)} mm</span>
                </div>
                <div>
                  <span className="text-[11px] font-sans text-slate-400 block">Current Deficit</span>
                  <span className="font-semibold text-slate-900">{ev.depletionMm.toFixed(1)} mm</span>
                </div>
                <div>
                  <span className="text-[11px] font-sans text-slate-400 block">48h Water Saved</span>
                  <span className="font-semibold text-emerald-700">{ev.waterSavedLiters.toLocaleString()} L</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
