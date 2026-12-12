import crypto from 'crypto';
import { NextRequest } from 'next/server';

export type HospitalRole = 'sender' | 'receiver' | 'admin';

export interface FacilityAccount {
    hospitalId: string;
    hospitalName: string;
    role: HospitalRole;
    passcode: string;
    unitLabel: string;
}

export interface SessionPayload {
    hospitalId: string;
    hospitalName: string;
    role: HospitalRole;
    unitLabel: string;
    issuedAt: number;
    expiresAt: number;
}

export const SESSION_COOKIE_NAME = 'vitalsync_session';

// Facility credentials for demo & RBAC testing (override via env in production)
export const FACILITY_ACCOUNTS: FacilityAccount[] = [
    {
        hospitalId: 'h6',
        hospitalName: 'Sir Ganga Ram Hospital',
        role: 'sender',
        passcode: process.env.SENDER_PASSCODE || 'sender-alpha-2026',
        unitLabel: 'EMERGENCY ALPHA (SENDER)',
    },
    {
        hospitalId: 'h1',
        hospitalName: 'Apollo Advanced Trauma Center',
        role: 'sender',
        passcode: process.env.APOLLO_PASSCODE || 'apollo-sender-2026',
        unitLabel: 'APOLLO ER (SENDER)',
    },
    {
        hospitalId: 'h3',
        hospitalName: 'AIIMS Neuro Excellence Center',
        role: 'receiver',
        passcode: process.env.RECEIVER_PASSCODE || 'receiver-trauma-2026',
        unitLabel: 'AIIMS TRAUMA NODE (RECEIVER)',
    },
    {
        hospitalId: 'h2',
        hospitalName: 'Fortis Heart Institute',
        role: 'receiver',
        passcode: process.env.FORTIS_PASSCODE || 'fortis-cardiac-2026',
        unitLabel: 'FORTIS CARDIAC (RECEIVER)',
    },
    {
        hospitalId: 'h4',
        hospitalName: "Rainbow Children's Hospital",
        role: 'receiver',
        passcode: process.env.RAINBOW_PASSCODE || 'rainbow-picu-2026',
        unitLabel: 'RAINBOW PICU (RECEIVER)',
    },
    {
        hospitalId: 'cmd',
        hospitalName: 'Central EMS Command',
        role: 'admin',
        passcode: process.env.ADMIN_PASSCODE || 'ems-command-2026',
        unitLabel: 'CENTRAL COMMAND (ADMIN)',
    },
];

function getAuthSecret(): string {
    const secret = process.env.AUTH_SECRET;
    if (!secret && process.env.NODE_ENV === 'production') {
        throw new Error('AUTH_SECRET environment variable must be set in production.');
    }
    return secret || 'vitalsync-dev-hmac-secret-change-in-prod';
}

export function authenticateCredentials(
    hospitalId: string,
    passcode: string
): FacilityAccount | null {
    const account = FACILITY_ACCOUNTS.find((a) => a.hospitalId === hospitalId);
    if (!account) return null;
    if (account.passcode !== passcode) return null;
    return account;
}

export function createSessionToken(account: FacilityAccount, ttlMs = 8 * 3600 * 1000): string {
    const now = Date.now();
    const payload: SessionPayload = {
        hospitalId: account.hospitalId,
        hospitalName: account.hospitalName,
        role: account.role,
        unitLabel: account.unitLabel,
        issuedAt: now,
        expiresAt: now + ttlMs,
    };
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
        .createHmac('sha256', getAuthSecret())
        .update(encoded)
        .digest('base64url');
    return `${encoded}.${sig}`;
}

export function verifySessionToken(token?: string | null): SessionPayload | null {
    if (!token || !token.includes('.')) return null;
    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) return null;

    const expectedSig = crypto
        .createHmac('sha256', getAuthSecret())
        .update(encoded)
        .digest('base64url');

    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
        return null;
    }

    try {
        const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
        if (typeof parsed.expiresAt !== 'number' || Date.now() > parsed.expiresAt) {
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

export function getSessionFromRequest(request: NextRequest): SessionPayload | null {
    const cookieToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (cookieToken) {
        const verified = verifySessionToken(cookieToken);
        if (verified) return verified;
    }

    const authHeader = request.headers.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
        return verifySessionToken(authHeader.slice(7).trim());
    }

    return null;
}

export function canPerformReferralAction(
    session: SessionPayload | null,
    action: 'create_referral' | 'respond_referral' | 'read_audit',
    context?: { fromHospital?: string; toHospital?: string }
): { allowed: boolean; reason?: string } {
    if (!session) {
        return { allowed: false, reason: 'Authentication required. Sign in at /login.' };
    }

    if (session.role === 'admin') {
        return { allowed: true };
    }

    if (action === 'create_referral') {
        if (session.role !== 'sender') {
            return {
                allowed: false,
                reason: `Role "${session.role}" cannot initiate outgoing referrals. Sender role required.`,
            };
        }
        if (
            context?.fromHospital &&
            context.fromHospital.toLowerCase() !== session.hospitalName.toLowerCase()
        ) {
            return {
                allowed: false,
                reason: `Authenticated facility "${session.hospitalName}" cannot send referrals on behalf of "${context.fromHospital}".`,
            };
        }
        return { allowed: true };
    }

    if (action === 'respond_referral') {
        if (session.role !== 'receiver') {
            return {
                allowed: false,
                reason: `Role "${session.role}" cannot accept or reject incoming referrals. Receiver role required.`,
            };
        }
        const target = context?.toHospital || '';
        const isBroadcastIntake = target.startsWith('ALL');
        if (
            target &&
            !isBroadcastIntake &&
            target.toLowerCase() !== session.hospitalName.toLowerCase()
        ) {
            return {
                allowed: false,
                reason: `Referral is addressed to "${target}", not "${session.hospitalName}".`,
            };
        }
        return { allowed: true };
    }

    if (action === 'read_audit') {
        return { allowed: true };
    }

    return { allowed: false, reason: 'Forbidden' };
}
