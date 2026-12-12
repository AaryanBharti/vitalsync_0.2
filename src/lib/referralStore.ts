import fs from 'fs';
import path from 'path';
import dbConnect from '@/lib/db';
import { ReferralHandshake, ReferralStatus } from '@/models/PatientRecord';

export type StorageMode = 'mongodb' | 'local-fallback';

export interface StoredReferral {
    id: string;
    referralId: string;
    patientId: string;
    patientName: string;
    fromHospital: string;
    toHospital: string;
    status: ReferralStatus;
    urgency: 'critical' | 'high' | 'moderate';
    initiatedAt: string;
    acceptedAt?: string;
    rejectedAt?: string;
    rejectionReason?: string;
    enRouteAt?: string;
    arrivedAt?: string;
    cancelledAt?: string;
    eta: number;
    condition: string;
    fhirValidated: boolean;
    caseGroupId?: string;
    handover?: {
        acknowledgedBy: string;
        acknowledgedAt: string;
        receivingClinicianNotes?: string;
        consentVerified: boolean;
    };
    payloadHash?: string;
    encryptedPacket?: {
        algorithm: string;
        ciphertext: string;
        sha256: string;
    };
    fhirBundle?: Record<string, unknown>;
    fullPatientData?: Record<string, unknown>;
    isDemo: false;
    dataSource: StorageMode;
}

const DATA_DIR = path.join(process.cwd(), '.vitalsync-data');
const REFERRALS_FILE = path.join(DATA_DIR, 'referrals.json');

const globalStore = global as typeof globalThis & { __vitalSyncReferrals?: StoredReferral[] };

function loadFallbackFromDisk(): StoredReferral[] {
    if (globalStore.__vitalSyncReferrals) {
        return globalStore.__vitalSyncReferrals;
    }
    try {
        if (fs.existsSync(REFERRALS_FILE)) {
            const raw = fs.readFileSync(REFERRALS_FILE, 'utf8');
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                globalStore.__vitalSyncReferrals = parsed;
                return parsed;
            }
        }
    } catch {
        // Ignore read failure
    }
    globalStore.__vitalSyncReferrals = [];
    return globalStore.__vitalSyncReferrals;
}

function saveFallbackToDisk(items: StoredReferral[]) {
    try {
        fs.mkdirSync(DATA_DIR, { recursive: true });
        fs.writeFileSync(REFERRALS_FILE, JSON.stringify(items.slice(0, 100), null, 2), 'utf8');
    } catch {
        // Read-only serverless fs: keep in-memory cache
    }
}

function mapMongoDoc(doc: Record<string, unknown>): StoredReferral {
    const fromObj = (doc.fromHospital as { name?: string } | undefined)?.name || 'Unknown';
    const toObj = (doc.toHospital as { name?: string } | undefined)?.name || 'Unknown';
    const fullData = (doc.fullPatientData as Record<string, unknown> | undefined) || {};
    return {
        id: String(doc.referralId || doc._id),
        referralId: String(doc.referralId || doc._id),
        patientId: String(doc.patientId || ''),
        patientName: String(doc.patientName || fullData.name || doc.patientId || 'Unknown Patient'),
        fromHospital: fromObj,
        toHospital: toObj,
        status: (doc.status as ReferralStatus) || 'pending',
        urgency: (doc.urgencyLevel as 'critical' | 'high' | 'moderate') || 'high',
        initiatedAt: doc.initiatedAt ? new Date(doc.initiatedAt as string).toISOString() : new Date().toISOString(),
        acceptedAt: doc.acceptedAt ? new Date(doc.acceptedAt as string).toISOString() : undefined,
        rejectedAt: doc.rejectedAt ? new Date(doc.rejectedAt as string).toISOString() : undefined,
        rejectionReason: doc.rejectionReason as string | undefined,
        enRouteAt: doc.enRouteAt ? new Date(doc.enRouteAt as string).toISOString() : undefined,
        arrivedAt: doc.arrivedAt ? new Date(doc.arrivedAt as string).toISOString() : undefined,
        cancelledAt: doc.cancelledAt ? new Date(doc.cancelledAt as string).toISOString() : undefined,
        eta: typeof doc.eta === 'number' ? doc.eta : 15,
        condition: String(doc.condition || doc.notes || 'Emergency Transfer'),
        fhirValidated: Boolean(doc.fhirValidated),
        payloadHash: doc.payloadHash as string | undefined,
        encryptedPacket: doc.encryptedPacket as StoredReferral['encryptedPacket'],
        fhirBundle: doc.fhirBundle as Record<string, unknown> | undefined,
        fullPatientData: fullData,
        isDemo: false,
        dataSource: 'mongodb',
    };
}

export async function listStoredReferrals(limit = 25): Promise<{
    referrals: StoredReferral[];
    storageMode: StorageMode;
}> {
    if (process.env.MONGODB_URI) {
        try {
            await dbConnect();
            const docs = await ReferralHandshake.find({}).sort({ initiatedAt: -1 }).limit(limit).lean();
            return {
                referrals: docs.map((d) => mapMongoDoc(d as unknown as Record<string, unknown>)),
                storageMode: 'mongodb',
            };
        } catch {
            // Fall through to local fallback
        }
    }

    const items = loadFallbackFromDisk();
    return {
        referrals: items.slice(0, limit),
        storageMode: 'local-fallback',
    };
}

export async function getStoredReferralById(id: string): Promise<{
    referral: StoredReferral | null;
    storageMode: StorageMode;
}> {
    if (process.env.MONGODB_URI) {
        try {
            await dbConnect();
            const doc = await ReferralHandshake.findOne({ referralId: id }).lean();
            return {
                referral: doc ? mapMongoDoc(doc as unknown as Record<string, unknown>) : null,
                storageMode: 'mongodb',
            };
        } catch {
            // Fall through
        }
    }

    const items = loadFallbackFromDisk();
    return {
        referral: items.find((r) => r.referralId === id || r.id === id) || null,
        storageMode: 'local-fallback',
    };
}

export async function createStoredReferral(
    input: Omit<StoredReferral, 'isDemo' | 'dataSource'>
): Promise<{ referral: StoredReferral; storageMode: StorageMode }> {
    if (process.env.MONGODB_URI) {
        try {
            await dbConnect();
            const doc = await ReferralHandshake.create({
                referralId: input.referralId,
                patientId: input.patientId,
                patientName: input.patientName,
                fromHospital: { name: input.fromHospital },
                toHospital: { name: input.toHospital },
                status: input.status,
                urgencyLevel: input.urgency,
                initiatedAt: new Date(input.initiatedAt),
                eta: input.eta,
                condition: input.condition,
                notes: input.condition,
                preArrivalPacketSent: true,
                fhirValidated: input.fhirValidated,
                payloadHash: input.payloadHash,
                encryptedPacket: input.encryptedPacket,
                fhirBundle: input.fhirBundle,
                fullPatientData: input.fullPatientData,
            });
            return {
                referral: mapMongoDoc(doc.toObject() as unknown as Record<string, unknown>),
                storageMode: 'mongodb',
            };
        } catch {
            // Fall through
        }
    }

    const items = loadFallbackFromDisk();
    const record: StoredReferral = {
        ...input,
        isDemo: false,
        dataSource: 'local-fallback',
    };
    items.unshift(record);
    globalStore.__vitalSyncReferrals = items;
    saveFallbackToDisk(items);
    return { referral: record, storageMode: 'local-fallback' };
}

export async function updateStoredReferralStatus(
    id: string,
    patch: {
        status: ReferralStatus;
        rejectionReason?: string;
        cancelReason?: string;
        toHospital?: string;
        handover?: StoredReferral['handover'];
    }
): Promise<{ referral: StoredReferral | null; storageMode: StorageMode }> {
    const nowIso = new Date().toISOString();

    if (process.env.MONGODB_URI) {
        try {
            await dbConnect();
            const updateObj: Record<string, unknown> = { status: patch.status };
            if (patch.status === 'accepted') updateObj.acceptedAt = new Date(nowIso);
            if (patch.status === 'rejected') {
                updateObj.rejectedAt = new Date(nowIso);
                updateObj.rejectionReason = patch.rejectionReason || 'Capacity or clinical constraint';
            }
            if (patch.status === 'en-route') updateObj.enRouteAt = new Date(nowIso);
            if (patch.status === 'arrived') updateObj.arrivedAt = new Date(nowIso);
            if (patch.status === 'cancelled') {
                updateObj.cancelledAt = new Date(nowIso);
                updateObj.cancelReason = patch.cancelReason;
            }
            if (patch.toHospital) {
                updateObj['toHospital.name'] = patch.toHospital;
            }

            const updated = await ReferralHandshake.findOneAndUpdate(
                { referralId: id },
                { $set: updateObj },
                { new: true }
            ).lean();

            return {
                referral: updated ? mapMongoDoc(updated as unknown as Record<string, unknown>) : null,
                storageMode: 'mongodb',
            };
        } catch {
            // Fall through
        }
    }

    const items = loadFallbackFromDisk();
    const idx = items.findIndex((r) => r.referralId === id || r.id === id);
    if (idx === -1) {
        return { referral: null, storageMode: 'local-fallback' };
    }

    const current = items[idx];
    const next: StoredReferral = {
        ...current,
        status: patch.status,
        ...(patch.toHospital ? { toHospital: patch.toHospital } : {}),
        ...(patch.status === 'accepted' ? { acceptedAt: nowIso } : {}),
        ...(patch.status === 'rejected'
            ? {
                  rejectedAt: nowIso,
                  rejectionReason: patch.rejectionReason || 'Capacity or clinical constraint',
              }
            : {}),
        ...(patch.status === 'en-route' ? { enRouteAt: nowIso } : {}),
        ...(patch.status === 'arrived' ? { arrivedAt: nowIso, ...(patch.handover ? { handover: patch.handover } : {}) } : {}),
        ...(patch.status === 'cancelled' ? { cancelledAt: nowIso } : {}),
    };
    items[idx] = next;
    globalStore.__vitalSyncReferrals = items;
    saveFallbackToDisk(items);

    return { referral: next, storageMode: 'local-fallback' };
}
