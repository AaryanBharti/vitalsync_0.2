export type AdapterStatus = 'connected' | 'degraded' | 'unconfigured' | 'error';

export interface IntegrationHealth {
    providerId: string;
    name: string;
    category: 'routing' | 'weather' | 'hospital-directory' | 'abdm-fhir' | 'maps';
    configured: boolean;
    status: AdapterStatus;
    latencyMs: number | null;
    lastCheckedAt: string;
    message: string;
    requiresApproval?: boolean;
}

export async function fetchWithTimeout(
    url: string,
    init: RequestInit = {},
    timeoutMs = 5000
): Promise<{ response: Response; latencyMs: number }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const start = Date.now();
    try {
        const response = await fetch(url, { ...init, signal: controller.signal });
        return { response, latencyMs: Date.now() - start };
    } finally {
        clearTimeout(timer);
    }
}
