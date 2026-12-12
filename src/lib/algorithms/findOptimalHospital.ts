// VitalSync - Two-Stage Hospital Discovery Engine
// Stage 1: Hard Clinical & Operational Eligibility Gate
// Stage 2: Golden-Hour Multi-Factor Ranking (for eligible hospitals only)
//
// Assistive Clinical Decision Support only — licensed clinician sign-off required.

export type VerificationStatus = 'verified' | 'self-reported' | 'stale';

export interface Hospital {
    id: string;
    name: string;
    lat: number;
    lng: number;
    specializations: string[];
    availableBeds: number;
    totalBeds: number;
    specialistsOnDuty: string[];
    icuBeds: number;
    availableIcuBeds: number;
    traumaCenter: boolean;
    helipadsAvailable: boolean;
    avgResponseTime: number; // minutes
    successRate: number; // 0-100
    acceptingTransfers?: boolean;
    capacityUpdatedAt?: string; // ISO timestamp
    verificationStatus?: VerificationStatus;
    isDemo?: boolean;
    distanceKm?: number;
    travelTimeMin?: number;
}

export interface PatientCase {
    condition: string; // 'trauma' | 'cardiac' | 'stroke' | 'burn' | 'pediatric' | string
    severity: 'critical' | 'high' | 'moderate';
    requiredSpecialists: string[];
    currentLat: number;
    currentLng: number;
    needsIcu: boolean;
    needsHeli: boolean;
    excludeHospitalName?: string;
}

export interface HospitalScore {
    hospital: Hospital;
    eligible: boolean;
    ineligibilityReasons: string[];
    freshnessMinutes: number;
    freshnessLabel: 'Fresh' | 'Aging' | 'Stale';
    verificationStatus: VerificationStatus;
    totalScore: number;
    breakdown: {
        specializationScore: number;
        distanceScore: number;
        resourceScore: number;
        traumaBonus: number;
        successRateScore: number;
    };
    recommendation: string;
    clinicalNote: string;
    eta: number;
}

export interface DiscoveryResult {
    eligible: HospitalScore[];
    ineligible: HospitalScore[];
    evaluatedAt: string;
    algorithmVersion: string;
    clinicalDisclaimer: string;
}

export const STALE_THRESHOLD_MINUTES = 120;
export const AGING_THRESHOLD_MINUTES = 30;

export function haversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const SPECIALIZATION_MAP: Record<string, string[]> = {
    trauma: ['Neurosurgery', 'Orthopedics', 'General Surgery', 'Trauma Surgery', 'Vascular Surgery'],
    cardiac: ['Cardiology', 'Cardiac Surgery', 'Interventional Cardiology', 'Critical Care'],
    stroke: ['Neurology', 'Neurosurgery', 'Interventional Radiology', 'Critical Care'],
    neuro: ['Neurology', 'Neurosurgery', 'Interventional Radiology', 'Critical Care'],
    burn: ['Plastic Surgery', 'Burn Unit', 'Critical Care', 'Dermatology'],
    pediatric: ['Pediatrics', 'Pediatric Surgery', 'PICU', 'Neonatology'],
};

export function computeFreshnessMinutes(updatedAt?: string, nowMs = Date.now()): {
    minutes: number;
    label: 'Fresh' | 'Aging' | 'Stale';
} {
    if (!updatedAt) {
        return { minutes: 999, label: 'Stale' };
    }
    const parsed = new Date(updatedAt).getTime();
    if (Number.isNaN(parsed)) {
        return { minutes: 999, label: 'Stale' };
    }
    const minutes = Math.max(0, Math.round((nowMs - parsed) / 60000));
    if (minutes > STALE_THRESHOLD_MINUTES) return { minutes, label: 'Stale' };
    if (minutes > AGING_THRESHOLD_MINUTES) return { minutes, label: 'Aging' };
    return { minutes, label: 'Fresh' };
}

export function evaluateHospitalEligibility(
    patient: PatientCase,
    hospital: Hospital,
    prioritySpecs: string[],
    nowMs = Date.now()
): {
    eligible: boolean;
    reasons: string[];
    freshnessMinutes: number;
    freshnessLabel: 'Fresh' | 'Aging' | 'Stale';
    verificationStatus: VerificationStatus;
    matchedSpecs: string[];
    specialistMatch: string[];
} {
    const reasons: string[] = [];
    const { minutes: freshnessMinutes, label: freshnessLabel } = computeFreshnessMinutes(
        hospital.capacityUpdatedAt,
        nowMs
    );
    const verificationStatus: VerificationStatus =
        freshnessLabel === 'Stale' ? 'stale' : hospital.verificationStatus ?? 'self-reported';

    if (
        patient.excludeHospitalName &&
        hospital.name.toLowerCase() === patient.excludeHospitalName.toLowerCase()
    ) {
        reasons.push('Current sending facility');
    }

    if (hospital.acceptingTransfers === false) {
        reasons.push('Hospital is currently on transfer diversion');
    }

    if (hospital.availableBeds <= 0) {
        reasons.push('0 general beds available');
    }

    if (patient.needsIcu && hospital.availableIcuBeds <= 0) {
        reasons.push('ICU bed required, 0 ICU beds available');
    }

    if (patient.needsHeli && !hospital.helipadsAvailable) {
        reasons.push('Helipad required for air transport');
    }

    if (freshnessLabel === 'Stale') {
        reasons.push(`Capacity feed stale (${freshnessMinutes}m old > ${STALE_THRESHOLD_MINUTES}m limit)`);
    }

    const matchedSpecs = hospital.specializations.filter((s) =>
        prioritySpecs.some((p) => s.toLowerCase().includes(p.toLowerCase()))
    );
    const specialistMatch = hospital.specialistsOnDuty.filter((s) =>
        prioritySpecs.some((p) => s.toLowerCase().includes(p.toLowerCase()))
    );

    if (prioritySpecs.length > 0 && matchedSpecs.length === 0 && specialistMatch.length === 0) {
        reasons.push(`No matching department or on-duty specialist for "${patient.condition}"`);
    }

    if (patient.severity === 'critical' && prioritySpecs.length > 0 && specialistMatch.length === 0) {
        reasons.push('Critical case requires matching specialist currently on duty');
    }

    return {
        eligible: reasons.length === 0,
        reasons,
        freshnessMinutes,
        freshnessLabel,
        verificationStatus,
        matchedSpecs,
        specialistMatch,
    };
}

export function evaluateHospitals(
    patient: PatientCase,
    hospitals: Hospital[],
    nowMs = Date.now()
): DiscoveryResult {
    const normalizedCondition = patient.condition.toLowerCase().trim();
    const mappedSpecs = Object.entries(SPECIALIZATION_MAP).find(([key]) =>
        normalizedCondition.includes(key)
    )?.[1];
    const prioritySpecs =
        mappedSpecs ||
        (patient.requiredSpecialists.length > 0 ? patient.requiredSpecialists : []);

    const scored: HospitalScore[] = hospitals.map((hospital) => {
        const gate = evaluateHospitalEligibility(patient, hospital, prioritySpecs, nowMs);
        const distKm = haversineDistance(
            patient.currentLat,
            patient.currentLng,
            hospital.lat,
            hospital.lng
        );
        const travelTime = Math.max(2, Math.round(distKm * 1.8));

        if (!gate.eligible) {
            return {
                hospital: {
                    ...hospital,
                    distanceKm: Math.round(distKm * 10) / 10,
                    travelTimeMin: travelTime,
                },
                eligible: false,
                ineligibilityReasons: gate.reasons,
                freshnessMinutes: gate.freshnessMinutes,
                freshnessLabel: gate.freshnessLabel,
                verificationStatus: gate.verificationStatus,
                totalScore: 0,
                breakdown: {
                    specializationScore: 0,
                    distanceScore: 0,
                    resourceScore: 0,
                    traumaBonus: 0,
                    successRateScore: 0,
                },
                recommendation: `INELIGIBLE — ${gate.reasons[0]}`,
                clinicalNote: 'Excluded in Stage-1 eligibility gate. Clinician override requires documented rationale.',
                eta: travelTime,
            };
        }

        // Stage 2: Weighted 0-100 Golden-Hour Ranking
        const specializationScore = Math.min(
            40,
            gate.matchedSpecs.length * 7 + gate.specialistMatch.length * 8
        );
        const distanceScore = Math.max(0, 30 - distKm * 1.2);
        const bedFreeRatio = hospital.totalBeds > 0 ? hospital.availableBeds / hospital.totalBeds : 0;
        const icuHeadroom = hospital.icuBeds > 0 ? hospital.availableIcuBeds / hospital.icuBeds : 0;
        let resourceScore = bedFreeRatio * 10 + Math.min(1, icuHeadroom * 2) * 10;
        if (gate.freshnessLabel === 'Aging') {
            resourceScore = Math.max(0, resourceScore - 3);
        }

        let traumaBonus = 0;
        if (normalizedCondition.includes('trauma') && hospital.traumaCenter) traumaBonus += 4;
        if (patient.needsHeli && hospital.helipadsAvailable) traumaBonus += 1;

        const freshnessBonus = gate.verificationStatus === 'verified' ? 1 : 0;
        const successRateScore = Math.min(5, (hospital.successRate / 100) * 4 + freshnessBonus);

        const totalScore = Math.min(
            100,
            specializationScore + distanceScore + resourceScore + traumaBonus + successRateScore
        );

        let recommendation = '';
        if (totalScore >= 75) recommendation = 'STRONG MATCH — Verify receiving bed & initiate handshake';
        else if (totalScore >= 55) recommendation = 'VIABLE MATCH — Confirm specialist readiness before dispatch';
        else recommendation = 'MARGINAL MATCH — Consider alternatives if patient is stable';

        return {
            hospital: {
                ...hospital,
                distanceKm: Math.round(distKm * 10) / 10,
                travelTimeMin: travelTime,
            },
            eligible: true,
            ineligibilityReasons: [],
            freshnessMinutes: gate.freshnessMinutes,
            freshnessLabel: gate.freshnessLabel,
            verificationStatus: gate.verificationStatus,
            totalScore: Math.round(totalScore * 10) / 10,
            breakdown: {
                specializationScore: Math.round(specializationScore * 10) / 10,
                distanceScore: Math.round(distanceScore * 10) / 10,
                resourceScore: Math.round(resourceScore * 10) / 10,
                traumaBonus,
                successRateScore: Math.round(successRateScore * 10) / 10,
            },
            recommendation,
            clinicalNote:
                gate.freshnessLabel === 'Aging'
                    ? `Capacity feed is ${gate.freshnessMinutes}m old — confirm live bed availability by phone/handshake.`
                    : 'Assistive ranking only; sending clinician retains transfer authority.',
            eta: travelTime,
        };
    });

    const eligible = scored
        .filter((s) => s.eligible)
        .sort((a, b) => b.totalScore - a.totalScore || a.eta - b.eta);
    const ineligible = scored
        .filter((s) => !s.eligible)
        .sort((a, b) => (a.hospital.distanceKm ?? 999) - (b.hospital.distanceKm ?? 999));

    return {
        eligible,
        ineligible,
        evaluatedAt: new Date(nowMs).toISOString(),
        algorithmVersion: '2.0-two-stage',
        clinicalDisclaimer:
            'VitalSync is a clinical coordination and decision-support tool, not an autonomous medical device. Licensed clinicians must confirm clinical suitability and receiving acceptance.',
    };
}

// Backwards-compatible helper returning sorted list (eligible first, then ineligible)
export function findOptimalHospital(patient: PatientCase, hospitals: Hospital[]): HospitalScore[] {
    const result = evaluateHospitals(patient, hospitals);
    return [...result.eligible, ...result.ineligible];
}
