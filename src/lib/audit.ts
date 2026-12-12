import fs from 'fs';
import path from 'path';

export interface AuditEvent {
    id: string;
    timestamp: string;
    actorHospitalId: string;
    actorHospitalName: string;
    actorRole: string;
    action:
        | 'AUTH_LOGIN'
        | 'AUTH_LOGOUT'
        | 'AUTH_DENIED'
        | 'REFERRAL_CREATED'
        | 'REFERRAL_ACCEPTED'
        | 'REFERRAL_REJECTED'
        | 'REFERRAL_STATUS_UPDATED'
        | 'FHIR_VALIDATION_FAILED'
        | 'FHIR_EXPORTED';
    resourceId: string;
    payloadHash?: string;
    outcome: 'success' | 'denied' | 'error';
    details: string;
}

const DATA_DIR = path.join(process.cwd(), '.vitalsync-data');
const AUDIT_FILE = path.join(DATA_DIR, 'audit-log.json');

const globalAudit = global as typeof globalThis & { __vitalSyncAudit?: AuditEvent[] };

function loadAuditFromDisk(): AuditEvent[] {
    if (globalAudit.__vitalSyncAudit) {
        return globalAudit.__vitalSyncAudit;
    }
    try {
        if (fs.existsSync(AUDIT_FILE)) {
            const raw = fs.readFileSync(AUDIT_FILE, 'utf8');
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                globalAudit.__vitalSyncAudit = parsed;
                return parsed;
            }
        }
    } catch {
        // Ignore read failure in read-only serverless fs
    }
    globalAudit.__vitalSyncAudit = [];
    return globalAudit.__vitalSyncAudit;
}

function saveAuditToDisk(events: AuditEvent[]) {
    try {
        fs.mkdirSync(DATA_DIR, { recursive: true });
        fs.writeFileSync(AUDIT_FILE, JSON.stringify(events.slice(0, 200), null, 2), 'utf8');
    } catch {
        // Serverless read-only fs: keep in-memory cache
    }
}

export function recordAuditEvent(event: Omit<AuditEvent, 'id' | 'timestamp'>): AuditEvent {
    const events = loadAuditFromDisk();
    const entry: AuditEvent = {
        ...event,
        id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toISOString(),
    };
    events.unshift(entry);
    if (events.length > 200) events.length = 200;
    globalAudit.__vitalSyncAudit = events;
    saveAuditToDisk(events);
    return entry;
}

export function getAuditEvents(limit = 50): AuditEvent[] {
    return loadAuditFromDisk().slice(0, limit);
}
