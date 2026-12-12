import { NextResponse } from 'next/server';
import { checkOpenMeteoHealth } from '@/lib/integrations/weather/openMeteo';
import { checkOpenRouteServiceHealth } from '@/lib/integrations/routing/openRouteService';
import { checkDataGovInHealth } from '@/lib/integrations/hospital/dataGovIn';
import { checkAbdmSandboxHealth } from '@/lib/integrations/abdm/client';
import { listStoredReferrals } from '@/lib/referralStore';

export const dynamic = 'force-dynamic';

export async function GET() {
    const [openMeteo, openRouteService, dataGovIn, abdmSandbox, storage] = await Promise.all([
        checkOpenMeteoHealth(),
        checkOpenRouteServiceHealth(),
        checkDataGovInHealth(),
        checkAbdmSandboxHealth(),
        listStoredReferrals(1),
    ]);

    return NextResponse.json({
        checkedAt: new Date().toISOString(),
        storageMode: storage.storageMode,
        providers: [
            openMeteo,
            openRouteService,
            dataGovIn,
            abdmSandbox,
            {
                providerId: 'openstreetmap',
                name: 'OpenStreetMap Tile Layer',
                category: 'maps',
                configured: true,
                status: 'connected',
                latencyMs: null,
                lastCheckedAt: new Date().toISOString(),
                message: 'Configurable tile URL (OSM attribution policy enforced).',
            },
        ],
    });
}
