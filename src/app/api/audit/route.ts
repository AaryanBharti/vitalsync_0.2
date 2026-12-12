import { NextRequest, NextResponse } from 'next/server';
import { getAuditEvents } from '@/lib/audit';
import { canPerformReferralAction, getSessionFromRequest } from '@/lib/auth';

export async function GET(request: NextRequest) {
    const session = getSessionFromRequest(request);
    const check = canPerformReferralAction(session, 'read_audit');
    if (!check.allowed) {
        return NextResponse.json({ error: check.reason }, { status: 401 });
    }

    const events = getAuditEvents(50);
    return NextResponse.json({ events, count: events.length });
}
