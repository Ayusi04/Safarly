import type {
  Coordinates,
  LiveWeatherSummary,
  WeatherForecastDay,
} from '../../../shared/types/index.js';
import { isValidIndiaCoordinates } from '../utils/geo.js';

interface CachedWeather {
  value: LiveWeatherSummary;
  expiresAt: number;
}

const weatherCache = new Map<string, CachedWeather>();
const WEATHER_TTL_MS = 1000 * 60 * 20; // 20 minutes

function mapWmoWeatherCode(code: number | undefined): string {
  if (code === undefined || !Number.isFinite(code)) return 'Variable conditions';
  if (code === 0) return 'Clear sky';
  if (code === 1) return 'Mainly clear';
  if (code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Fog or mist';
  if (code >= 51 && code <= 57) return 'Light drizzle';
  if (code >= 61 && code <= 67) return 'Rain showers';
  if (code >= 71 && code <= 77) return 'Snowfall';
  if (code >= 80 && code <= 82) return 'Passing rain showers';
  if (code >= 85 && code <= 86) return 'Snow showers';
  if (code >= 95) return 'Thunderstorm risk';
  return 'Mixed local weather';
}

function buildClothingAdvice(
  tempC: number | undefined,
  maxRainProb: number,
  windKmh: number | undefined,
): string {
  const parts: string[] = [];
  if (typeof tempC === 'number') {
    if (tempC <= 10) {
      parts.push('Pack warm woollens, thermal base layers, and a windproof jacket for chilly mornings and nights.');
    } else if (tempC <= 18) {
      parts.push('Carry a light fleece or layered jacket, especially for sunrise viewpoints and evening strolls.');
    } else if (tempC <= 28) {
      parts.push('Breathable cotton layers work well during the day, with a light scarf or shirt for evenings.');
    } else {
      parts.push('Wear loose light-cotton clothing, sunglasses, sunscreen, and carry a refillable water bottle.');
    }
  }
  if (maxRainProb >= 40) {
    parts.push('Keep a compact umbrella or rain poncho and quick-dry footwear handy.');
  }
  if (typeof windKmh === 'number' && windKmh >= 22) {
    parts.push('Expect breezy ridge/coastal winds.');
  }
  return parts.join(' ') || 'Dress in comfortable weather-appropriate layers.';
}

export async function getLiveWeather(coords: Coordinates): Promise<LiveWeatherSummary> {
  const nowIso = new Date().toISOString();
  if (!isValidIndiaCoordinates(coords)) {
    return {
      status: 'unavailable',
      source: 'unavailable',
      fetchedAt: nowIso,
      unavailableReason: 'Valid India coordinates are required for live weather lookup.',
    };
  }

  const cacheKey = `${coords.lat.toFixed(2)},${coords.lng.toFixed(2)}`;
  const cached = weatherCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2600);

  try {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.searchParams.set('latitude', String(coords.lat));
    url.searchParams.set('longitude', String(coords.lng));
    url.searchParams.set(
      'current',
      'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m',
    );
    url.searchParams.set(
      'daily',
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    );
    url.searchParams.set('timezone', 'Asia/Kolkata');
    url.searchParams.set('forecast_days', '5');

    const res = await fetch(url.toString(), {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'SafarlyTravelApp/1.0',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      return {
        status: 'unavailable',
        source: 'unavailable',
        fetchedAt: nowIso,
        unavailableReason: `Weather service returned HTTP ${res.status}.`,
      };
    }

    const payload = (await res.json()) as {
      current?: {
        temperature_2m?: number;
        apparent_temperature?: number;
        relative_humidity_2m?: number;
        precipitation?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
      daily?: {
        time?: string[];
        weather_code?: number[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: (number | null)[];
      };
    };

    const current = payload.current;
    const daily = payload.daily;
    const forecastDays: WeatherForecastDay[] = (daily?.time ?? []).slice(0, 5).map((date, idx) => ({
      date,
      tempMinC: Math.round((daily?.temperature_2m_min?.[idx] ?? 0) * 10) / 10,
      tempMaxC: Math.round((daily?.temperature_2m_max?.[idx] ?? 0) * 10) / 10,
      conditionText: mapWmoWeatherCode(daily?.weather_code?.[idx]),
      precipitationProbPct: daily?.precipitation_probability_max?.[idx] ?? null,
    }));

    const maxRainProb = forecastDays.reduce(
      (max, d) => Math.max(max, d.precipitationProbPct ?? 0),
      0,
    );

    const summary: LiveWeatherSummary = {
      status: 'live',
      source: 'open-meteo',
      currentTempC:
        typeof current?.temperature_2m === 'number'
          ? Math.round(current.temperature_2m * 10) / 10
          : undefined,
      apparentTempC:
        typeof current?.apparent_temperature === 'number'
          ? Math.round(current.apparent_temperature * 10) / 10
          : undefined,
      conditionText: mapWmoWeatherCode(current?.weather_code),
      windKmh:
        typeof current?.wind_speed_10m === 'number'
          ? Math.round(current.wind_speed_10m)
          : undefined,
      humidityPct:
        typeof current?.relative_humidity_2m === 'number'
          ? Math.round(current.relative_humidity_2m)
          : undefined,
      precipitationMm:
        typeof current?.precipitation === 'number' ? current.precipitation : undefined,
      clothingAdvice: buildClothingAdvice(
        current?.temperature_2m,
        maxRainProb,
        current?.wind_speed_10m,
      ),
      forecastDays,
      fetchedAt: nowIso,
    };

    weatherCache.set(cacheKey, { value: summary, expiresAt: Date.now() + WEATHER_TTL_MS });
    return summary;
  } catch (err) {
    return {
      status: 'unavailable',
      source: 'unavailable',
      fetchedAt: nowIso,
      unavailableReason:
        err instanceof Error && err.name === 'AbortError'
          ? 'Live weather request timed out.'
          : 'Live weather data is temporarily unavailable.',
    };
  } finally {
    clearTimeout(timer);
  }
}
