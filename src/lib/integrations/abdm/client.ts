import { fetchWithTimeout, IntegrationHealth } from '@/lib/integrations/core/adapter';

export async function checkAbdmSandboxHealth(): Promise<IntegrationHealth> {
    const clientId = process.env.ABDM_CLIENT_ID || '';
    const clientSecret = process.env.ABDM_CLIENT_SECRET || '';
    const baseUrl = (process.env.ABDM_BASE_URL || 'https://dev.abdm.gov.in').replace(/\/$/, '');

    if (!clientId || !clientSecret) {
        return {
            providerId: 'abdm-sandbox',
            name: 'ABDM Sandbox (HFR / Consent / FHIR)',
            category: 'abdm-fhir',
            configured: false,
            status: 'unconfigured',
            latencyMs: null,
            lastCheckedAt: new Date().toISOString(),
            message: 'ABDM_CLIENT_ID / ABDM_CLIENT_SECRET not set (requires ABDM sandbox onboarding).',
            requiresApproval: true,
        };
    }

    try {
        const { response, latencyMs } = await fetchWithTimeout(
            `${baseUrl}/gateway/v0.5/sessions`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ clientId, clientSecret }),
            },
            6000
        );
        return {
            providerId: 'abdm-sandbox',
            name: 'ABDM Sandbox (HFR / Consent / FHIR)',
            category: 'abdm-fhir',
            configured: true,
            status: response.ok ? 'connected' : 'error',
            latencyMs,
            lastCheckedAt: new Date().toISOString(),
            message: response.ok ? 'ABDM Sandbox session token issued.' : `HTTP ${response.status} from ABDM`,
            requiresApproval: true,
        };
    } catch (err) {
        return {
            providerId: 'abdm-sandbox',
            name: 'ABDM Sandbox (HFR / Consent / FHIR)',
            category: 'abdm-fhir',
            configured: true,
            status: 'error',
            latencyMs: null,
            lastCheckedAt: new Date().toISOString(),
            message: err instanceof Error ? err.message : 'ABDM unreachable',
            requiresApproval: true,
        };
    }
}
