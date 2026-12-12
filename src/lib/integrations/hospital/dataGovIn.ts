import { fetchWithTimeout, IntegrationHealth } from '@/lib/integrations/core/adapter';

export async function checkDataGovInHealth(): Promise<IntegrationHealth> {
    const apiKey = process.env.DATA_GOV_API_KEY || '';
    const datasetId = process.env.DATA_GOV_DATASET_ID || '';

    if (!apiKey || !datasetId) {
        return {
            providerId: 'data-gov-in',
            name: 'data.gov.in Hospital Directory',
            category: 'hospital-directory',
            configured: false,
            status: 'unconfigured',
            latencyMs: null,
            lastCheckedAt: new Date().toISOString(),
            message: 'DATA_GOV_API_KEY or DATA_GOV_DATASET_ID not set.',
        };
    }

    try {
        const url = `https://api.data.gov.in/resource/${encodeURIComponent(datasetId)}?api-key=${encodeURIComponent(apiKey)}&format=json&limit=1`;
        const { response, latencyMs } = await fetchWithTimeout(url, {}, 6000);
        return {
            providerId: 'data-gov-in',
            name: 'data.gov.in Hospital Directory',
            category: 'hospital-directory',
            configured: true,
            status: response.ok ? 'connected' : 'error',
            latencyMs,
            lastCheckedAt: new Date().toISOString(),
            message: response.ok ? 'Dataset endpoint reachable.' : `HTTP ${response.status}`,
        };
    } catch (err) {
        return {
            providerId: 'data-gov-in',
            name: 'data.gov.in Hospital Directory',
            category: 'hospital-directory',
            configured: true,
            status: 'error',
            latencyMs: null,
            lastCheckedAt: new Date().toISOString(),
            message: err instanceof Error ? err.message : 'Request failed',
        };
    }
}
