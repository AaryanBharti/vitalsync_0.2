import { NextResponse } from 'next/server';
import { listStoredReferrals } from '@/lib/referralStore';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const { storageMode } = await listStoredReferrals(1);
        return NextResponse.json({
            status: 'ok',
            timestamp: new Date().toISOString(),
            storageMode,
            syncTransport: 'http-polling+broadcast-channel',
            capabilities: {
                fhirR4Validation: true,
                aes256GcmPayloadEncryption: true,
                rbacFacilityAuth: true,
                dicomPart10HeaderParser: true,
                twoStageHospitalEligibility: true,
            },
        });
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Health check error';
        return NextResponse.json({ status: 'degraded', error: message }, { status: 500 });
    }
}
