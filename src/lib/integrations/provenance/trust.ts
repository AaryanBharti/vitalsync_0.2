// Data Trust & Provenance Engine for VitalSync v0.3
// Never treats UNKNOWN or STALE data as available capacity.

export type DataTrustState =
    | 'LIVE_VERIFIED'
    | 'LIVE_SOURCE_REPORTED'
    | 'STALE'
    | 'UNKNOWN'
    | 'SIMULATED_DEMO';

export interface ProvenanceMetadata {
    sourceProvider: string;
    sourceRecordId: string;
    observedAt: string;
    receivedAt: string;
    verifiedAt?: string;
    expiresAt?: string;
    trustState: DataTrustState;
}

export function evaluateTrustState(
    observedAt: string | undefined,
    verifiedAt: string | undefined,
    isDemo = false,
    staleAfterMinutes = 120,
    nowMs = Date.now()
): DataTrustState {
    if (isDemo) return 'SIMULATED_DEMO';
    if (!observedAt) return 'UNKNOWN';
    const obsMs = new Date(observedAt).getTime();
    if (Number.isNaN(obsMs)) return 'UNKNOWN';

    const ageMinutes = (nowMs - obsMs) / 60000;
    if (ageMinutes > staleAfterMinutes) return 'STALE';
    if (verifiedAt) return 'LIVE_VERIFIED';
    return 'LIVE_SOURCE_REPORTED';
}
