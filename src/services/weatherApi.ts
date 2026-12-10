import { HourlyWeatherPoint, StationPreset, WeatherDataset } from '../types/irrigation';

interface OpenMeteoResponse {
  hourly?: {
    time: string[];
    temperature_2m: number[];
    relative_humidity_2m: number[];
    precipitation_probability: number[];
    precipitation: number[];
    wind_speed_10m: number[];
    et0_fao_evapotranspiration: number[];
  };
}

export async function fetchOpenMeteoForecast(station: StationPreset): Promise<WeatherDataset> {
  const params = new URLSearchParams({
    latitude: station.lat.toFixed(4),
    longitude: station.lon.toFixed(4),
    hourly: [
      'temperature_2m',
      'relative_humidity_2m',
      'precipitation_probability',
      'precipitation',
      'wind_speed_10m',
      'et0_fao_evapotranspiration',
    ].join(','),
    past_days: '1',
    forecast_days: '3',
    timezone: 'auto',
  });

  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Weather service returned HTTP ${response.status}`);
  }

  const data: OpenMeteoResponse = await response.json();
  if (!data.hourly || !data.hourly.time || data.hourly.time.length < 48) {
    throw new Error('Incomplete hourly forecast payload received.');
  }

  // First 24 entries correspond to past_days=1
  const past24hRainMm = Number(
    data.hourly.precipitation
      .slice(0, 24)
      .reduce((sum, val) => sum + (Number.isFinite(val) ? val : 0), 0)
      .toFixed(2)
  );

  // Next 48 entries correspond to the upcoming 48-hour forecast horizon
  const startIdx = 24;
  const hourly: HourlyWeatherPoint[] = [];

  for (let i = 0; i < 48; i++) {
    const idx = startIdx + i;
    const rawTime = data.hourly.time[idx] || '';
    const dateObj = new Date(rawTime);
    const validDate = !Number.isNaN(dateObj.getTime());
    const timestampLabel = validDate
      ? `${String(dateObj.getHours()).padStart(2, '0')}:00`
      : `${String(i % 24).padStart(2, '0')}:00`;
    const dayLabel = validDate
      ? dateObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
      : `Day ${Math.floor(i / 24) + 1}`;

    hourly.push({
      hourIndex: i,
      timestampLabel,
      dayLabel,
      precipitationMm: Number((data.hourly.precipitation[idx] ?? 0).toFixed(2)),
      rainProbabilityPct: Math.round(data.hourly.precipitation_probability[idx] ?? 0),
      temperatureC: Number((data.hourly.temperature_2m[idx] ?? 18).toFixed(1)),
      humidityPct: Math.round(data.hourly.relative_humidity_2m[idx] ?? 60),
      windSpeedKmh: Number((data.hourly.wind_speed_10m[idx] ?? 10).toFixed(1)),
      et0MmHr: Number((data.hourly.et0_fao_evapotranspiration[idx] ?? 0.12).toFixed(3)),
    });
  }

  const total48hRain = hourly.reduce((acc, h) => acc + h.precipitationMm, 0);

  return {
    id: `live-${station.id}`,
    name: `Live Feed — ${station.name}`,
    locationLabel: `${station.name}, ${station.region}`,
    coordinates: { lat: station.lat, lon: station.lon },
    description: `Live Open-Meteo FAO-56 forecast telemetry (${total48hRain.toFixed(1)} mm projected over 48h, ${past24hRainMm.toFixed(1)} mm recorded over past 24h).`,
    past24hRainMm,
    source: 'open-meteo',
    fetchedAt: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
    hourly,
  };
}
