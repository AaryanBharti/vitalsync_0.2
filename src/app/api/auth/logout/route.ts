import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest, SESSION_COOKIE_NAME } from '@/lib/auth';
import { recordAuditEvent } from '@/lib/audit';

export async function POST(request: NextRequest) {
    const session = getSessionFromRequest(request);
    if (session) {
        recordAuditEvent({
            actorHospitalId: session.hospitalId,
            actorHospitalName: session.hospitalName,
            actorRole: session.role,
            action: 'AUTH_LOGOUT',
            resourceId: session.hospitalId,
            outcome: 'success',
            details: `Signed out from ${session.hospitalName}.`,
        });
    }

    const response = NextResponse.json({ authenticated: false });
    response.cookies.delete(SESSION_COOKIE_NAME);
    return response;
}
