import { fetchWithTimeout, IntegrationHealth } from '@/lib/integrations/core/adapter';

export interface RoadRouteResult {
    distanceKm: number;
    durationMinutes: number;
    provider: 'openrouteservice';
    cached: boolean;
}

const routeCache = new Map<string, { result: RoadRouteResult; expiresAt: number }>();

export async function checkOpenRouteServiceHealth(): Promise<IntegrationHealth> {
    const apiKey = process.env.OPENROUTESERVICE_API_KEY || '';
    if (!apiKey) {
        return {
            providerId: 'openrouteservice',
            name: 'OpenRouteService Directions',
            category: 'routing',
            configured: false,
            status: 'unconfigured',
            latencyMs: null,
            lastCheckedAt: new Date().toISOString(),
            message: 'OPENROUTESERVICE_API_KEY not set; using Haversine fallback estimates.',
        };
    }

    const baseUrl = (process.env.OPENROUTESERVICE_BASE_URL || 'https://api.openrouteservice.org').replace(/\/$/, '');
    try {
        const { response, latencyMs } = await fetchWithTimeout(
            `${baseUrl}/v2/directions/driving-car?start=77.1900,28.6200&end=77.2100,28.5672`,
            { headers: { Authorization: apiKey } },
            6000
        );
        return {
            providerId: 'openrouteservice',
            name: 'OpenRouteService Directions',
            category: 'routing',
            configured: true,
            status: response.ok ? 'connected' : 'error',
            latencyMs,
            lastCheckedAt: new Date().toISOString(),
            message: response.ok ? 'Live road routing API reachable.' : `HTTP ${response.status}`,
        };
    } catch (err) {
        return {
            providerId: 'openrouteservice',
            name: 'OpenRouteService Directions',
            category: 'routing',
            configured: true,
            status: 'error',
            latencyMs: null,
            lastCheckedAt: new Date().toISOString(),
            message: err instanceof Error ? err.message : 'Request failed',
        };
    }
}

export async function getRoadRoute(
    fromLat: number,
    fromLng: number,
    toLat: number,
    toLng: number
): Promise<RoadRouteResult | null> {
    const apiKey = process.env.OPENROUTESERVICE_API_KEY || '';
    if (!apiKey) return null;

    const key = `${fromLat.toFixed(4)},${fromLng.toFixed(4)}->${toLat.toFixed(4)},${toLng.toFixed(4)}`;
    const cached = routeCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
        return { ...cached.result, cached: true };
    }

    const baseUrl = (process.env.OPENROUTESERVICE_BASE_URL || 'https://api.openrouteservice.org').replace(/\/$/, '');
    try {
        const { response } = await fetchWithTimeout(
            `${baseUrl}/v2/directions/driving-car?start=${fromLng},${fromLat}&end=${toLng},${toLat}`,
            { headers: { Authorization: apiKey } },
            6000
        );
        if (!response.ok) return null;
        const data = await response.json();
        const summary = data?.features?.[0]?.properties?.summary;
        if (!summary) return null;
        const result: RoadRouteResult = {
            distanceKm: Math.round((Number(summary.distance) / 1000) * 10) / 10,
            durationMinutes: Math.max(1, Math.round(Number(summary.duration) / 60)),
            provider: 'openrouteservice',
            cached: false,
        };
        routeCache.set(key, { result, expiresAt: Date.now() + 5 * 60000 });
        return result;
    } catch {
        return null;
    }
}
