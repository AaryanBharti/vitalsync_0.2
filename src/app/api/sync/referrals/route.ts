import { NextRequest, NextResponse } from 'next/server';
import { canPerformReferralAction, getSessionFromRequest } from '@/lib/auth';
import { recordAuditEvent } from '@/lib/audit';
import { encryptPayload, sha256Hex } from '@/lib/crypto';
import { buildFhirBundle, validateFhirBundle } from '@/lib/fhir/validator';
import { createStoredReferral, listStoredReferrals } from '@/lib/referralStore';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    const session = getSessionFromRequest(request);
    if (!session) {
        return NextResponse.json(
            { error: 'Authentication required to access referral records.' },
            { status: 401 }
        );
    }

    try {
        const { referrals, storageMode } = await listStoredReferrals(50);
        const scoped = referrals.filter((r) => {
            if (session.role === 'admin') return true;
            if (session.role === 'sender') {
                return r.fromHospital.toLowerCase() === session.hospitalName.toLowerCase();
            }
            return (
                r.toHospital.toLowerCase() === session.hospitalName.toLowerCase() ||
                r.toHospital.startsWith('ALL')
            );
        });

        return NextResponse.json({
            referrals: scoped,
            storageMode,
            count: scoped.length,
            facility: session.hospitalName,
            serverTime: new Date().toISOString(),
        });
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to list referrals';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

export async function POST(request: NextRequest) {
    const session = getSessionFromRequest(request);

    try {
        const body = await request.json();
        const fromHospital = String(body.fromHospital || '').trim();
        const toHospital = String(body.toHospital || '').trim();
        const patientId = String(body.patientId || '').trim();
        const patientName = String(body.patientName || body.fullPatientData?.name || patientId || '').trim();
        const condition = String(body.condition || 'Emergency Transfer').trim();
        const urgency = (body.urgency || 'high') as 'critical' | 'high' | 'moderate';
        const referralId = String(body.id || `ref_${Date.now()}`);

        const authCheck = canPerformReferralAction(session, 'create_referral', {
            fromHospital: fromHospital || session?.hospitalName,
        });
        if (!authCheck.allowed) {
            recordAuditEvent({
                actorHospitalId: session?.hospitalId || 'anonymous',
                actorHospitalName: session?.hospitalName || 'Unauthenticated',
                actorRole: session?.role || 'anonymous',
                action: 'AUTH_DENIED',
                resourceId: referralId,
                outcome: 'denied',
                details: authCheck.reason || 'Unauthorized referral creation attempt.',
            });
            return NextResponse.json(
                { error: authCheck.reason },
                { status: session ? 403 : 401 }
            );
        }

        if (!patientId || !fromHospital || !toHospital) {
            return NextResponse.json(
                { error: 'patientId, fromHospital, and toHospital are required.' },
                { status: 400 }
            );
        }

        // Duplicate referral protection
        const { referrals: existingReferrals } = await listStoredReferrals(50);
        const duplicate = existingReferrals.find(
            (r) =>
                r.patientId === patientId &&
                r.toHospital.toLowerCase() === toHospital.toLowerCase() &&
                (r.status === 'pending' || r.status === 'accepted' || r.status === 'en-route')
        );
        if (duplicate) {
            return NextResponse.json(
                {
                    error: `Duplicate referral blocked: active referral "${duplicate.referralId}" (${duplicate.status}) already exists for ${patientId} -> ${toHospital}.`,
                    existingReferralId: duplicate.referralId,
                },
                { status: 409 }
            );
        }

        const fullData = (body.fullPatientData || {}) as Record<string, unknown>;
        const vitals = (fullData.vitals || body.vitals || {}) as {
            hr?: number;
            bp?: string;
            spo2?: number;
            temp?: number;
            rr?: number;
            gcs?: number;
        };

        const fhirBundle =
            body.fhirBundle ||
            buildFhirBundle({
                referralId,
                patientId,
                patientName,
                mrn: String(fullData.mrn || patientId),
                bloodType: fullData.bloodType ? String(fullData.bloodType) : undefined,
                fromHospital,
                toHospital,
                urgency,
                condition,
                vitals,
                allergies: Array.isArray(fullData.allergies)
                    ? (fullData.allergies as string[])
                    : undefined,
            });

        const fhirValidation = validateFhirBundle(fhirBundle);
        if (!fhirValidation.valid) {
            recordAuditEvent({
                actorHospitalId: session!.hospitalId,
                actorHospitalName: session!.hospitalName,
                actorRole: session!.role,
                action: 'FHIR_VALIDATION_FAILED',
                resourceId: referralId,
                outcome: 'error',
                details: fhirValidation.errors.join('; '),
            });
            return NextResponse.json(
                {
                    error: 'FHIR R4 Bundle validation failed.',
                    errors: fhirValidation.errors,
                    operationOutcome: fhirValidation.operationOutcome,
                },
                { status: 422 }
            );
        }

        const packetPlaintext = JSON.stringify({
            referralId,
            patientId,
            patientName,
            condition,
            vitals,
            allergies: fullData.allergies || [],
            fhirBundle,
        });
        const encryptedPacket = encryptPayload(packetPlaintext);
        const payloadHash = sha256Hex(fhirBundle);

        const { referral, storageMode } = await createStoredReferral({
            id: referralId,
            referralId,
            patientId,
            patientName,
            fromHospital,
            toHospital,
            status: 'pending',
            urgency,
            initiatedAt: new Date().toISOString(),
            eta: typeof body.eta === 'number' ? body.eta : Number(body.eta) || 15,
            condition,
            fhirValidated: true,
            payloadHash,
            encryptedPacket,
            fhirBundle,
            fullPatientData: {
                ...fullData,
                id: patientId,
                name: patientName,
                condition,
                severity: urgency,
                currentHospital: fromHospital,
            },
        });

        recordAuditEvent({
            actorHospitalId: session!.hospitalId,
            actorHospitalName: session!.hospitalName,
            actorRole: session!.role,
            action: 'REFERRAL_CREATED',
            resourceId: referral.referralId,
            payloadHash,
            outcome: 'success',
            details: `Referral ${referral.referralId} (${patientName}) sent from ${fromHospital} to ${toHospital} [storage=${storageMode}].`,
        });

        return NextResponse.json(
            {
                referral,
                storageMode,
                fhirValidation,
                payloadHash,
            },
            { status: 201 }
        );
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to create referral';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
