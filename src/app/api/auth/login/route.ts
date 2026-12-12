import { NextRequest, NextResponse } from 'next/server';
import {
    authenticateCredentials,
    createSessionToken,
    SESSION_COOKIE_NAME,
} from '@/lib/auth';
import { recordAuditEvent } from '@/lib/audit';

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const hospitalId = String(body.hospitalId || '').trim();
        const passcode = String(body.passcode || '');

        const account = authenticateCredentials(hospitalId, passcode);
        if (!account) {
            recordAuditEvent({
                actorHospitalId: hospitalId || 'unknown',
                actorHospitalName: 'Unauthenticated',
                actorRole: 'anonymous',
                action: 'AUTH_DENIED',
                resourceId: 'auth/login',
                outcome: 'denied',
                details: `Invalid credentials for facility ID "${hospitalId}".`,
            });
            return NextResponse.json(
                { error: 'Invalid hospital ID or passcode.' },
                { status: 401 }
            );
        }

        const token = createSessionToken(account);
        recordAuditEvent({
            actorHospitalId: account.hospitalId,
            actorHospitalName: account.hospitalName,
            actorRole: account.role,
            action: 'AUTH_LOGIN',
            resourceId: account.hospitalId,
            outcome: 'success',
            details: `Authenticated as ${account.role} for ${account.hospitalName}.`,
        });

        const response = NextResponse.json({
            authenticated: true,
            session: {
                hospitalId: account.hospitalId,
                hospitalName: account.hospitalName,
                role: account.role,
                unitLabel: account.unitLabel,
            },
        });

        response.cookies.set(SESSION_COOKIE_NAME, token, {
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            path: '/',
            maxAge: 8 * 3600,
        });

        return response;
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Invalid request';
        return NextResponse.json({ error: message }, { status: 400 });
    }
}
