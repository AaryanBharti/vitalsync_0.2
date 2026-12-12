import { fetchWithTimeout, IntegrationHealth } from '@/lib/integrations/core/adapter';

export interface WeatherSnapshot {
    lat: number;
    lng: number;
    temperatureC: number;
    precipitationMm: number;
    visibilityMeters?: number;
    windSpeedKmh: number;
    observedAt: string;
    sourceProvider: 'open-meteo';
}

export async function checkOpenMeteoHealth(): Promise<IntegrationHealth> {
    try {
        const { response, latencyMs } = await fetchWithTimeout(
            'https://api.open-meteo.com/v1/forecast?latitude=28.6139&longitude=77.2090&current=temperature_2m,precipitation,wind_speed_10m',
            {},
            5000
        );
        if (!response.ok) {
            return {
                providerId: 'open-meteo',
                name: 'Open-Meteo Weather',
                category: 'weather',
                configured: true,
                status: 'error',
                latencyMs,
                lastCheckedAt: new Date().toISOString(),
                message: `HTTP ${response.status} from Open-Meteo`,
            };
        }
        return {
            providerId: 'open-meteo',
            name: 'Open-Meteo Weather',
            category: 'weather',
            configured: true,
            status: 'connected',
            latencyMs,
            lastCheckedAt: new Date().toISOString(),
            message: 'Live weather telemetry reachable (no API key required).',
        };
    } catch (err) {
        return {
            providerId: 'open-meteo',
            name: 'Open-Meteo Weather',
            category: 'weather',
            configured: true,
            status: 'error',
            latencyMs: null,
            lastCheckedAt: new Date().toISOString(),
            message: err instanceof Error ? err.message : 'Network error',
        };
    }
}

export async function getRouteWeather(lat: number, lng: number): Promise<WeatherSnapshot | null> {
    try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,precipitation,wind_speed_10m`;
        const { response } = await fetchWithTimeout(url, {}, 5000);
        if (!response.ok) return null;
        const data = await response.json();
        const cur = data.current || {};
        return {
            lat,
            lng,
            temperatureC: Number(cur.temperature_2m ?? 0),
            precipitationMm: Number(cur.precipitation ?? 0),
            windSpeedKmh: Number(cur.wind_speed_10m ?? 0),
            observedAt: String(cur.time || new Date().toISOString()),
            sourceProvider: 'open-meteo',
        };
    } catch {
        return null;
    }
}
