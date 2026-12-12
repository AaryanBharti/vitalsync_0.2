import { NextRequest, NextResponse } from 'next/server';
import { canPerformReferralAction, getSessionFromRequest } from '@/lib/auth';
import { recordAuditEvent } from '@/lib/audit';
import { sha256Hex } from '@/lib/crypto';
import {
    getStoredReferralById,
    listStoredReferrals,
    updateStoredReferralStatus,
} from '@/lib/referralStore';
import { ReferralStatus } from '@/models/PatientRecord';

const VALID_STATUSES: ReferralStatus[] = [
    'pending',
    'accepted',
    'rejected',
    'en-route',
    'arrived',
    'cancelled',
];

export async function PATCH(
    request: NextRequest,
    context: { params: { id: string } }
) {
    const session = getSessionFromRequest(request);
    const referralId = context.params.id;

    try {
        const { referral: existing } = await getStoredReferralById(referralId);
        if (!existing) {
            return NextResponse.json({ error: `Referral "${referralId}" not found.` }, { status: 404 });
        }

        const body = await request.json();
        const nextStatus = body.status as ReferralStatus;
        const rejectionReason = body.rejectionReason ? String(body.rejectionReason).trim() : undefined;
        const toHospitalOverride = body.toHospital ? String(body.toHospital).trim() : undefined;

        if (!VALID_STATUSES.includes(nextStatus)) {
            return NextResponse.json(
                { error: `Invalid status "${String(nextStatus)}".` },
                { status: 400 }
            );
        }

        if (nextStatus === 'rejected' && !rejectionReason) {
            return NextResponse.json(
                { error: 'rejectionReason is required when rejecting a referral.' },
                { status: 400 }
            );
        }

        // Enforce hospital-level RBAC
        const actionType =
            nextStatus === 'accepted' || nextStatus === 'rejected' || nextStatus === 'arrived'
                ? 'respond_referral'
                : 'create_referral';
        const authCheck = canPerformReferralAction(session, actionType, {
            fromHospital: existing.fromHospital,
            toHospital: existing.toHospital,
        });

        if (!authCheck.allowed) {
            recordAuditEvent({
                actorHospitalId: session?.hospitalId || 'anonymous',
                actorHospitalName: session?.hospitalName || 'Unauthenticated',
                actorRole: session?.role || 'anonymous',
                action: 'AUTH_DENIED',
                resourceId: referralId,
                outcome: 'denied',
                details: authCheck.reason || 'Forbidden referral status update.',
            });
            return NextResponse.json(
                { error: authCheck.reason },
                { status: session ? 403 : 401 }
            );
        }

        // Multi-hospital first-accept lock
        if (nextStatus === 'accepted' && existing.caseGroupId) {
            const { referrals: all } = await listStoredReferrals(50);
            const alreadyAccepted = all.find(
                (r) =>
                    r.caseGroupId === existing.caseGroupId &&
                    r.referralId !== existing.referralId &&
                    (r.status === 'accepted' || r.status === 'en-route' || r.status === 'arrived')
            );
            if (alreadyAccepted) {
                return NextResponse.json(
                    {
                        error: `Case already accepted by "${alreadyAccepted.toHospital}" (${alreadyAccepted.referralId}). Duplicate acceptance blocked.`,
                    },
                    { status: 409 }
                );
            }
        }

        const handover =
            nextStatus === 'arrived'
                ? {
                      acknowledgedBy: session!.hospitalName,
                      acknowledgedAt: new Date().toISOString(),
                      receivingClinicianNotes: body.receivingClinicianNotes
                          ? String(body.receivingClinicianNotes)
                          : undefined,
                      consentVerified: body.consentVerified !== false,
                  }
                : undefined;

        const { referral: updated, storageMode } = await updateStoredReferralStatus(referralId, {
            status: nextStatus,
            rejectionReason,
            toHospital: toHospitalOverride,
            handover,
        });

        const auditAction =
            nextStatus === 'accepted'
                ? 'REFERRAL_ACCEPTED'
                : nextStatus === 'rejected'
                ? 'REFERRAL_REJECTED'
                : 'REFERRAL_STATUS_UPDATED';

        recordAuditEvent({
            actorHospitalId: session!.hospitalId,
            actorHospitalName: session!.hospitalName,
            actorRole: session!.role,
            action: auditAction,
            resourceId: referralId,
            payloadHash: sha256Hex({ referralId, nextStatus, rejectionReason }),
            outcome: 'success',
            details:
                nextStatus === 'rejected'
                    ? `Referral ${referralId} rejected by ${session!.hospitalName}: ${rejectionReason}`
                    : `Referral ${referralId} transitioned to "${nextStatus}" by ${session!.hospitalName}.`,
        });

        return NextResponse.json({ referral: updated, storageMode });
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to update referral';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
