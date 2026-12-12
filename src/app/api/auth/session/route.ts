import { NextRequest, NextResponse } from 'next/server';
import { FACILITY_ACCOUNTS, getSessionFromRequest } from '@/lib/auth';

export async function GET(request: NextRequest) {
    const session = getSessionFromRequest(request);
    return NextResponse.json({
        authenticated: Boolean(session),
        session: session
            ? {
                  hospitalId: session.hospitalId,
                  hospitalName: session.hospitalName,
                  role: session.role,
                  unitLabel: session.unitLabel,
              }
            : null,
        facilities: FACILITY_ACCOUNTS.map((f) => ({
            hospitalId: f.hospitalId,
            hospitalName: f.hospitalName,
            role: f.role,
            unitLabel: f.unitLabel,
        })),
    });
}
