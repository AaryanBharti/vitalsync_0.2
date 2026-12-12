// HL7 FHIR R4 Structural & Clinical Range Validator + Bundle Builder

export interface FhirOperationIssue {
    severity: 'error' | 'warning' | 'information';
    code: 'invalid' | 'required' | 'value' | 'informational';
    diagnostics: string;
    expression?: string[];
}

export interface FhirOperationOutcome {
    resourceType: 'OperationOutcome';
    issue: FhirOperationIssue[];
}

export interface FhirValidationResult {
    valid: boolean;
    errors: string[];
    warnings: string[];
    operationOutcome: FhirOperationOutcome;
}

export interface ReferralFhirInput {
    referralId: string;
    patientId: string;
    patientName: string;
    mrn?: string;
    gender?: string;
    birthDate?: string;
    bloodType?: string;
    fromHospital: string;
    toHospital: string;
    urgency: 'critical' | 'high' | 'moderate';
    condition: string;
    vitals?: {
        hr?: number;
        bp?: string;
        spo2?: number;
        temp?: number;
        rr?: number;
        gcs?: number;
    };
    allergies?: string[];
}

export function buildFhirBundle(input: ReferralFhirInput): Record<string, unknown> {
    const now = new Date().toISOString();
    const parts = (input.patientName || 'Unknown Patient').trim().split(/\s+/);
    const family = parts.length > 1 ? parts[parts.length - 1] : parts[0];
    const given = parts.length > 1 ? parts.slice(0, -1) : [parts[0]];

    const patientResource = {
        resourceType: 'Patient',
        id: input.patientId,
        identifier: [
            {
                system: 'urn:vitalsync:mrn',
                value: input.mrn || input.patientId,
            },
        ],
        name: [{ use: 'official', family, given }],
        gender: input.gender || 'unknown',
        ...(input.birthDate ? { birthDate: input.birthDate } : {}),
        extension: input.bloodType
            ? [{ url: 'http://vitalsync.local/fhir/StructureDefinition/blood-type', valueString: input.bloodType }]
            : [],
    };

    const observations: Record<string, unknown>[] = [];
    const v = input.vitals || {};
    if (typeof v.hr === 'number' && !Number.isNaN(v.hr)) {
        observations.push({
            resourceType: 'Observation',
            id: `${input.patientId}-hr`,
            status: 'final',
            code: { coding: [{ system: 'http://loinc.org', code: '8867-4', display: 'Heart rate' }] },
            subject: { reference: `Patient/${input.patientId}` },
            effectiveDateTime: now,
            valueQuantity: { value: v.hr, unit: 'beats/min', system: 'http://unitsofmeasure.org', code: '/min' },
        });
    }
    if (typeof v.spo2 === 'number' && !Number.isNaN(v.spo2)) {
        observations.push({
            resourceType: 'Observation',
            id: `${input.patientId}-spo2`,
            status: 'final',
            code: { coding: [{ system: 'http://loinc.org', code: '2708-6', display: 'Oxygen saturation in Arterial blood' }] },
            subject: { reference: `Patient/${input.patientId}` },
            effectiveDateTime: now,
            valueQuantity: { value: v.spo2, unit: '%', system: 'http://unitsofmeasure.org', code: '%' },
        });
    }
    if (typeof v.gcs === 'number' && !Number.isNaN(v.gcs)) {
        observations.push({
            resourceType: 'Observation',
            id: `${input.patientId}-gcs`,
            status: 'final',
            code: { coding: [{ system: 'http://loinc.org', code: '9269-2', display: 'Glasgow coma score total' }] },
            subject: { reference: `Patient/${input.patientId}` },
            effectiveDateTime: now,
            valueQuantity: { value: v.gcs, unit: '{score}', system: 'http://unitsofmeasure.org', code: '{score}' },
        });
    }
    if (typeof v.bp === 'string' && v.bp.includes('/')) {
        const [sysRaw, diaRaw] = v.bp.split('/');
        const sys = Number(sysRaw);
        const dia = Number(diaRaw);
        if (!Number.isNaN(sys) && !Number.isNaN(dia)) {
            observations.push({
                resourceType: 'Observation',
                id: `${input.patientId}-bp`,
                status: 'final',
                code: { coding: [{ system: 'http://loinc.org', code: '85354-9', display: 'Blood pressure panel' }] },
                subject: { reference: `Patient/${input.patientId}` },
                effectiveDateTime: now,
                component: [
                    {
                        code: { coding: [{ system: 'http://loinc.org', code: '8480-6', display: 'Systolic blood pressure' }] },
                        valueQuantity: { value: sys, unit: 'mmHg', system: 'http://unitsofmeasure.org', code: 'mm[Hg]' },
                    },
                    {
                        code: { coding: [{ system: 'http://loinc.org', code: '8462-4', display: 'Diastolic blood pressure' }] },
                        valueQuantity: { value: dia, unit: 'mmHg', system: 'http://unitsofmeasure.org', code: 'mm[Hg]' },
                    },
                ],
            });
        }
    }

    const serviceRequest = {
        resourceType: 'ServiceRequest',
        id: input.referralId,
        status: 'active',
        intent: 'order',
        priority: input.urgency === 'critical' ? 'stat' : input.urgency === 'high' ? 'urgent' : 'routine',
        code: { text: `Emergency Inter-Facility Transfer: ${input.condition}` },
        subject: { reference: `Patient/${input.patientId}` },
        authoredOn: now,
        requester: { display: input.fromHospital },
        performer: [{ display: input.toHospital }],
    };

    return {
        resourceType: 'Bundle',
        id: `bundle-${input.referralId}`,
        type: 'collection',
        timestamp: now,
        entry: [
            { fullUrl: `urn:uuid:${input.patientId}`, resource: patientResource },
            ...observations.map((obs) => ({
                fullUrl: `urn:uuid:${obs.id}`,
                resource: obs,
            })),
            { fullUrl: `urn:uuid:${input.referralId}`, resource: serviceRequest },
        ],
    };
}

export function validateFhirBundle(bundle: unknown): FhirValidationResult {
    const issues: FhirOperationIssue[] = [];

    if (!bundle || typeof bundle !== 'object') {
        issues.push({
            severity: 'error',
            code: 'invalid',
            diagnostics: 'Payload must be a JSON object representing an HL7 FHIR R4 Bundle.',
        });
        return {
            valid: false,
            errors: issues.map((i) => i.diagnostics),
            warnings: [],
            operationOutcome: { resourceType: 'OperationOutcome', issue: issues },
        };
    }

    const b = bundle as Record<string, unknown>;
    if (b.resourceType !== 'Bundle') {
        issues.push({
            severity: 'error',
            code: 'value',
            diagnostics: `Expected resourceType "Bundle", got "${String(b.resourceType)}".`,
            expression: ['Bundle.resourceType'],
        });
    }

    if (!Array.isArray(b.entry) || b.entry.length === 0) {
        issues.push({
            severity: 'error',
            code: 'required',
            diagnostics: 'Bundle.entry must be a non-empty array.',
            expression: ['Bundle.entry'],
        });
        return {
            valid: false,
            errors: issues.map((i) => i.diagnostics),
            warnings: [],
            operationOutcome: { resourceType: 'OperationOutcome', issue: issues },
        };
    }

    const resources = b.entry
        .map((e) => (e && typeof e === 'object' ? (e as Record<string, unknown>).resource : null))
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'));

    const patient = resources.find((r) => r.resourceType === 'Patient');
    if (!patient) {
        issues.push({
            severity: 'error',
            code: 'required',
            diagnostics: 'Bundle must contain a FHIR Patient resource.',
            expression: ['Bundle.entry'],
        });
    } else {
        if (!Array.isArray(patient.identifier) || patient.identifier.length === 0) {
            issues.push({
                severity: 'error',
                code: 'required',
                diagnostics: 'Patient.identifier (MRN) is required.',
                expression: ['Patient.identifier'],
            });
        }
        if (!Array.isArray(patient.name) || patient.name.length === 0) {
            issues.push({
                severity: 'error',
                code: 'required',
                diagnostics: 'Patient.name is required.',
                expression: ['Patient.name'],
            });
        }
    }

    const serviceRequest = resources.find((r) => r.resourceType === 'ServiceRequest');
    if (!serviceRequest) {
        issues.push({
            severity: 'error',
            code: 'required',
            diagnostics: 'Bundle must contain a FHIR ServiceRequest resource for the referral handshake.',
            expression: ['Bundle.entry'],
        });
    } else {
        if (!serviceRequest.status || !serviceRequest.intent) {
            issues.push({
                severity: 'error',
                code: 'required',
                diagnostics: 'ServiceRequest.status and ServiceRequest.intent are required.',
                expression: ['ServiceRequest'],
            });
        }
        if (!serviceRequest.requester || !Array.isArray(serviceRequest.performer) || serviceRequest.performer.length === 0) {
            issues.push({
                severity: 'error',
                code: 'required',
                diagnostics: 'ServiceRequest.requester and ServiceRequest.performer are required.',
                expression: ['ServiceRequest'],
            });
        }
    }

    // Validate Observation ranges
    for (const obs of resources.filter((r) => r.resourceType === 'Observation')) {
        const codeObj = obs.code as { coding?: Array<{ code?: string }> } | undefined;
        const loinc = codeObj?.coding?.[0]?.code;
        const valObj = obs.valueQuantity as { value?: unknown } | undefined;
        const val = typeof valObj?.value === 'number' ? valObj.value : undefined;

        if (loinc === '8867-4' && val !== undefined && (val < 20 || val > 300)) {
            issues.push({
                severity: 'error',
                code: 'value',
                diagnostics: `Heart rate Observation (${val} bpm) is outside physiological bounds (20-300).`,
                expression: ['Observation.valueQuantity.value'],
            });
        }
        if (loinc === '2708-6' && val !== undefined && (val < 30 || val > 100)) {
            issues.push({
                severity: 'error',
                code: 'value',
                diagnostics: `SpO2 Observation (${val}%) is outside valid bounds (30-100%).`,
                expression: ['Observation.valueQuantity.value'],
            });
        }
        if (loinc === '9269-2' && val !== undefined && (val < 3 || val > 15)) {
            issues.push({
                severity: 'error',
                code: 'value',
                diagnostics: `GCS Observation (${val}) is outside valid bounds (3-15).`,
                expression: ['Observation.valueQuantity.value'],
            });
        }
    }

    const errors = issues.filter((i) => i.severity === 'error').map((i) => i.diagnostics);
    const warnings = issues.filter((i) => i.severity === 'warning').map((i) => i.diagnostics);

    return {
        valid: errors.length === 0,
        errors,
        warnings,
        operationOutcome: {
            resourceType: 'OperationOutcome',
            issue:
                issues.length > 0
                    ? issues
                    : [{ severity: 'information', code: 'informational', diagnostics: 'FHIR R4 Bundle validated.' }],
        },
    };
}
