import { env } from '../config/env';
import { AppSetting, AuditLog } from '../models';
import { decryptSecret, encryptSecret, maskSecret } from '../utils/crypto';
import { AppError } from '../utils/errors';

export type WeatherProvider = 'open-meteo' | 'openweathermap' | 'weatherapi' | 'custom';

export interface WeatherConfigStored {
  provider: WeatherProvider;
  apiUrl: string;
  apiKeyEncrypted?: string;
  defaultLat: number;
  defaultLon: number;
  locationName: string;
}

export interface NormalizedWeather {
  locationName: string;
  latitude: number;
  longitude: number;
  temperatureC: number;
  humidity: number;
  windKmh: number;
  precipitationMm: number;
  condition: string;
  pondAdvisoryKey: 'clear' | 'rain_watch' | 'heat_watch' | 'wind_watch';
  provider: WeatherProvider;
  fetchedAt: string;
}

const WEATHER_CACHE_TTL_MS = 15 * 60 * 1000;
const weatherCache = new Map<string, { data: NormalizedWeather; expiresAt: number }>();

async function getRawWeatherConfig(): Promise<WeatherConfigStored> {
  const doc = await AppSetting.findOne({ key: 'weather_config' }).lean();
  if (!doc || !doc.value) {
    return {
      provider: env.DEFAULT_WEATHER_PROVIDER,
      apiUrl: env.DEFAULT_WEATHER_API_URL,
      defaultLat: env.DEFAULT_WEATHER_LAT,
      defaultLon: env.DEFAULT_WEATHER_LON,
      locationName: env.DEFAULT_WEATHER_LOCATION_NAME,
    };
  }
  const val = doc.value as Partial<WeatherConfigStored>;
  return {
    provider: val.provider ?? env.DEFAULT_WEATHER_PROVIDER,
    apiUrl: val.apiUrl ?? env.DEFAULT_WEATHER_API_URL,
    apiKeyEncrypted: val.apiKeyEncrypted,
    defaultLat: typeof val.defaultLat === 'number' ? val.defaultLat : env.DEFAULT_WEATHER_LAT,
    defaultLon: typeof val.defaultLon === 'number' ? val.defaultLon : env.DEFAULT_WEATHER_LON,
    locationName: val.locationName ?? env.DEFAULT_WEATHER_LOCATION_NAME,
  };
}

export async function getAdminWeatherConfig() {
  const cfg = await getRawWeatherConfig();
  const plainKey = cfg.apiKeyEncrypted ? decryptSecret(cfg.apiKeyEncrypted) : '';
  return {
    provider: cfg.provider,
    apiUrl: cfg.apiUrl,
    hasApiKey: Boolean(plainKey),
    maskedApiKey: maskSecret(plainKey),
    defaultLat: cfg.defaultLat,
    defaultLon: cfg.defaultLon,
    locationName: cfg.locationName,
  };
}

export async function updateAdminWeatherConfig(
  adminId: string,
  input: {
    provider: WeatherProvider;
    apiUrl: string;
    apiKey?: string;
    defaultLat: number;
    defaultLon: number;
    locationName: string;
  }
) {
  const existing = await getRawWeatherConfig();
  const encryptedKey =
    input.apiKey !== undefined
      ? input.apiKey.trim()
        ? encryptSecret(input.apiKey.trim())
        : ''
      : existing.apiKeyEncrypted ?? '';

  const nextValue: WeatherConfigStored = {
    provider: input.provider,
    apiUrl: input.apiUrl.trim(),
    apiKeyEncrypted: encryptedKey,
    defaultLat: input.defaultLat,
    defaultLon: input.defaultLon,
    locationName: input.locationName.trim(),
  };

  await AppSetting.findOneAndUpdate(
    { key: 'weather_config' },
    { $set: { value: nextValue, updatedBy: adminId } },
    { upsert: true, new: true }
  );

  await AuditLog.create({
    adminId,
    entityType: 'weather_config',
    entityId: 'weather_config',
    action: 'UPDATE_WEATHER_CONFIG',
    summary: `Updated weather API provider to ${input.provider} (${input.locationName})`,
    diff: {
      provider: input.provider,
      apiUrl: input.apiUrl,
      locationName: input.locationName,
      defaultLat: input.defaultLat,
      defaultLon: input.defaultLon,
      apiKeyUpdated: input.apiKey !== undefined,
    },
  });

  // Invalidate cached weather responses immediately when admin updates config
  weatherCache.clear();

  return getAdminWeatherConfig();
}

function derivePondAdvisory(
  tempC: number,
  precipitationMm: number,
  windKmh: number
): NormalizedWeather['pondAdvisoryKey'] {
  if (precipitationMm >= 1) return 'rain_watch';
  if (tempC >= 35) return 'heat_watch';
  if (windKmh >= 25) return 'wind_watch';
  return 'clear';
}

function mapWmoCode(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code <= 3) return 'Partly cloudy';
  if (code <= 48) return 'Foggy';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Light precipitation';
  if (code <= 82) return 'Rain showers';
  return 'Thunderstorm';
}

function buildProviderUrl(cfg: WeatherConfigStored, lat: number, lon: number, apiKey: string): string {
  const base = cfg.apiUrl.replace(/\/+$/, '');
  if (cfg.provider === 'open-meteo') {
    const url = new URL(base);
    url.searchParams.set('latitude', String(lat));
    url.searchParams.set('longitude', String(lon));
    url.searchParams.set('current', 'temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code');
    url.searchParams.set('timezone', 'auto');
    return url.toString();
  }
  if (cfg.provider === 'openweathermap') {
    const url = new URL(base);
    url.searchParams.set('lat', String(lat));
    url.searchParams.set('lon', String(lon));
    url.searchParams.set('units', 'metric');
    if (apiKey) url.searchParams.set('appid', apiKey);
    return url.toString();
  }
  if (cfg.provider === 'weatherapi') {
    const url = new URL(base);
    url.searchParams.set('q', `${lat},${lon}`);
    if (apiKey) url.searchParams.set('key', apiKey);
    return url.toString();
  }
  // Custom endpoint: append lat, lon, and optional key
  const url = new URL(base);
  url.searchParams.set('lat', String(lat));
  url.searchParams.set('lon', String(lon));
  if (apiKey && !url.searchParams.has('apiKey')) {
    url.searchParams.set('apiKey', apiKey);
  }
  return url.toString();
}

export async function getWeatherForecast(latInput?: number, lonInput?: number): Promise<NormalizedWeather> {
  const cfg = await getRawWeatherConfig();
  const lat = Number.isFinite(latInput) ? Number(latInput) : cfg.defaultLat;
  const lon = Number.isFinite(lonInput) ? Number(lonInput) : cfg.defaultLon;
  const cacheKey = `${cfg.provider}:${lat.toFixed(2)}:${lon.toFixed(2)}`;

  const cached = weatherCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const apiKey = cfg.apiKeyEncrypted ? decryptSecret(cfg.apiKeyEncrypted) : '';
  const targetUrl = buildProviderUrl(cfg, lat, lon, apiKey);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(targetUrl, { signal: controller.signal });
    if (!response.ok) {
      throw new AppError(502, `Weather upstream failed (${response.status})`, 'WEATHER_UPSTREAM_ERROR');
    }
    const raw = (await response.json()) as Record<string, unknown>;
    const normalized = normalizeProviderPayload(cfg, raw, lat, lon);
    weatherCache.set(cacheKey, {
      data: normalized,
      expiresAt: Date.now() + WEATHER_CACHE_TTL_MS,
    });
    return normalized;
  } catch (err) {
    if (cached) return cached.data;
    if (err instanceof AppError) throw err;
    throw new AppError(502, 'Unable to fetch weather forecast right now', 'WEATHER_FETCH_FAILED');
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeProviderPayload(
  cfg: WeatherConfigStored,
  raw: Record<string, unknown>,
  lat: number,
  lon: number
): NormalizedWeather {
  if (cfg.provider === 'open-meteo' && raw.current && typeof raw.current === 'object') {
    const cur = raw.current as Record<string, number>;
    const temp = Number(cur.temperature_2m ?? 0);
    const humidity = Number(cur.relative_humidity_2m ?? 0);
    const wind = Number(cur.wind_speed_10m ?? 0);
    const precip = Number(cur.precipitation ?? 0);
    const code = Number(cur.weather_code ?? 0);
    return {
      locationName: cfg.locationName,
      latitude: lat,
      longitude: lon,
      temperatureC: Math.round(temp * 10) / 10,
      humidity: Math.round(humidity),
      windKmh: Math.round(wind * 10) / 10,
      precipitationMm: precip,
      condition: mapWmoCode(code),
      pondAdvisoryKey: derivePondAdvisory(temp, precip, wind),
      provider: cfg.provider,
      fetchedAt: new Date().toISOString(),
    };
  }

  if (cfg.provider === 'openweathermap' && raw.main && typeof raw.main === 'object') {
    const main = raw.main as Record<string, number>;
    const wind = (raw.wind as Record<string, number> | undefined)?.speed ?? 0;
    const weatherArr = raw.weather as Array<{ main?: string; description?: string }> | undefined;
    const rainObj = raw.rain as Record<string, number> | undefined;
    const precip = Number(rainObj?.['1h'] ?? 0);
    const temp = Number(main.temp ?? 0);
    const windKmh = Math.round(Number(wind) * 3.6 * 10) / 10;
    return {
      locationName: typeof raw.name === 'string' && raw.name ? raw.name : cfg.locationName,
      latitude: lat,
      longitude: lon,
      temperatureC: Math.round(temp * 10) / 10,
      humidity: Math.round(Number(main.humidity ?? 0)),
      windKmh,
      precipitationMm: precip,
      condition: weatherArr?.[0]?.description ?? weatherArr?.[0]?.main ?? 'Clear',
      pondAdvisoryKey: derivePondAdvisory(temp, precip, windKmh),
      provider: cfg.provider,
      fetchedAt: new Date().toISOString(),
    };
  }

  if (cfg.provider === 'weatherapi' && raw.current && typeof raw.current === 'object') {
    const cur = raw.current as Record<string, unknown>;
    const loc = raw.location as Record<string, string> | undefined;
    const cond = cur.condition as Record<string, string> | undefined;
    const temp = Number(cur.temp_c ?? 0);
    const humidity = Number(cur.humidity ?? 0);
    const windKmh = Number(cur.wind_kph ?? 0);
    const precip = Number(cur.precip_mm ?? 0);
    return {
      locationName: loc?.name ?? cfg.locationName,
      latitude: lat,
      longitude: lon,
      temperatureC: Math.round(temp * 10) / 10,
      humidity: Math.round(humidity),
      windKmh,
      precipitationMm: precip,
      condition: cond?.text ?? 'Clear',
      pondAdvisoryKey: derivePondAdvisory(temp, precip, windKmh),
      provider: cfg.provider,
      fetchedAt: new Date().toISOString(),
    };
  }

  // Generic custom API fallback parser
  const temp = Number((raw.temperatureC ?? raw.temp ?? 28) as number);
  const humidity = Number((raw.humidity ?? 70) as number);
  const windKmh = Number((raw.windKmh ?? raw.wind ?? 10) as number);
  const precip = Number((raw.precipitationMm ?? raw.rain ?? 0) as number);
  return {
    locationName: String(raw.locationName ?? cfg.locationName),
    latitude: lat,
    longitude: lon,
    temperatureC: Math.round(temp * 10) / 10,
    humidity: Math.round(humidity),
    windKmh,
    precipitationMm: precip,
    condition: String(raw.condition ?? 'Available'),
    pondAdvisoryKey: derivePondAdvisory(temp, precip, windKmh),
    provider: cfg.provider,
    fetchedAt: new Date().toISOString(),
  };
}
