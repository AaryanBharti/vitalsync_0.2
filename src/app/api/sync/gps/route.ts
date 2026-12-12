import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export interface GpsPing {
    referralId: string;
    lat: number;
    lng: number;
    speedKmh?: number;
    source: 'device-gps' | 'simulated';
    reportedBy: string;
    recordedAt: string;
}

const globalGps = global as typeof globalThis & { __vitalSyncGps?: Record<string, GpsPing> };

export async function GET(request: NextRequest) {
    const session = getSessionFromRequest(request);
    if (!session) {
        return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const referralId = request.nextUrl.searchParams.get('referralId') || '';
    const store = globalGps.__vitalSyncGps || {};
    const ping = referralId ? store[referralId] || null : null;

    if (!ping) {
        return NextResponse.json({ ping: null, staleAlert: false });
    }

    const ageSeconds = Math.max(0, Math.round((Date.now() - new Date(ping.recordedAt).getTime()) / 1000));
    return NextResponse.json({
        ping,
        ageSeconds,
        staleAlert: ageSeconds > 60,
    });
}

export async function POST(request: NextRequest) {
    const session = getSessionFromRequest(request);
    if (!session) {
        return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    try {
        const body = await request.json();
        const referralId = String(body.referralId || '').trim();
        const lat = Number(body.lat);
        const lng = Number(body.lng);

        if (!referralId || Number.isNaN(lat) || Number.isNaN(lng)) {
            return NextResponse.json(
                { error: 'referralId, lat, and lng are required numeric fields.' },
                { status: 400 }
            );
        }

        if (!globalGps.__vitalSyncGps) globalGps.__vitalSyncGps = {};
        const ping: GpsPing = {
            referralId,
            lat,
            lng,
            speedKmh: typeof body.speedKmh === 'number' ? body.speedKmh : undefined,
            source: body.source === 'device-gps' ? 'device-gps' : 'simulated',
            reportedBy: session.hospitalName,
            recordedAt: new Date().toISOString(),
        };
        globalGps.__vitalSyncGps[referralId] = ping;

        return NextResponse.json({ ping }, { status: 201 });
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Invalid GPS payload';
        return NextResponse.json({ error: message }, { status: 400 });
    }
}
