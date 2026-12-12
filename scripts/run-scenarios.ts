import fs from 'fs';
import path from 'path';
import { evaluateHospitals, Hospital, PatientCase } from '../src/lib/algorithms/findOptimalHospital';
import { buildFhirBundle, validateFhirBundle } from '../src/lib/fhir/validator';
import { decryptPayload, encryptPayload } from '../src/lib/crypto';
import { canPerformReferralAction, SessionPayload } from '../src/lib/auth';
import { createSyntheticSampleDicomBytes, parseDicomBuffer } from '../src/lib/dicom/parser';

const NOW = Date.now();
const minsAgo = (m: number) => new Date(NOW - m * 60000).toISOString();

const BASE_HOSPITALS: Hospital[] = [
    {
        id: 'h1', name: 'Apollo Trauma', lat: 28.5355, lng: 77.3910,
        specializations: ['Trauma Surgery', 'Neurosurgery', 'Critical Care'],
        availableBeds: 12, totalBeds: 80, specialistsOnDuty: ['Neurosurgery', 'Trauma Surgery'],
        icuBeds: 20, availableIcuBeds: 4, traumaCenter: true, helipadsAvailable: true,
        avgResponseTime: 8, successRate: 94, acceptingTransfers: true, capacityUpdatedAt: minsAgo(5), verificationStatus: 'verified',
    },
    {
        id: 'h2', name: 'Fortis Heart', lat: 28.4595, lng: 77.0266,
        specializations: ['Cardiology', 'Interventional Cardiology', 'Cardiac Surgery'],
        availableBeds: 28, totalBeds: 120, specialistsOnDuty: ['Cardiology', 'Interventional Cardiology'],
        icuBeds: 30, availableIcuBeds: 8, traumaCenter: false, helipadsAvailable: true,
        avgResponseTime: 5, successRate: 97, acceptingTransfers: true, capacityUpdatedAt: minsAgo(8), verificationStatus: 'verified',
    },
    {
        id: 'h3', name: 'AIIMS Neuro', lat: 28.5672, lng: 77.2100,
        specializations: ['Neurology', 'Neurosurgery', 'Interventional Radiology'],
        availableBeds: 6, totalBeds: 200, specialistsOnDuty: ['Neurology', 'Neurosurgery'],
        icuBeds: 40, availableIcuBeds: 2, traumaCenter: true, helipadsAvailable: false,
        avgResponseTime: 12, successRate: 96, acceptingTransfers: true, capacityUpdatedAt: minsAgo(10), verificationStatus: 'verified',
    },
    {
        id: 'h4', name: 'Rainbow Pediatrics', lat: 28.6139, lng: 77.2090,
        specializations: ['Pediatrics', 'Pediatric Surgery', 'PICU'],
        availableBeds: 30, totalBeds: 150, specialistsOnDuty: ['Pediatrics', 'Pediatric Surgery'],
        icuBeds: 25, availableIcuBeds: 10, traumaCenter: false, helipadsAvailable: false,
        avgResponseTime: 7, successRate: 95, acceptingTransfers: true, capacityUpdatedAt: minsAgo(12), verificationStatus: 'self-reported',
    },
    {
        id: 'h5', name: 'Safdarjung Burn', lat: 28.6800, lng: 77.1200,
        specializations: ['Burn Unit', 'Plastic Surgery', 'Critical Care'],
        availableBeds: 18, totalBeds: 60, specialistsOnDuty: ['Burn Unit', 'Plastic Surgery'],
        icuBeds: 15, availableIcuBeds: 5, traumaCenter: true, helipadsAvailable: false,
        avgResponseTime: 10, successRate: 91, acceptingTransfers: true, capacityUpdatedAt: minsAgo(45), verificationStatus: 'self-reported',
    },
    {
        id: 'h6', name: 'Metro Stale/No-ICU', lat: 28.6000, lng: 77.1850,
        specializations: ['Trauma Surgery', 'Neurosurgery'],
        availableBeds: 4, totalBeds: 50, specialistsOnDuty: ['Trauma Surgery'],
        icuBeds: 10, availableIcuBeds: 0, traumaCenter: true, helipadsAvailable: false,
        avgResponseTime: 15, successRate: 82, acceptingTransfers: true, capacityUpdatedAt: minsAgo(180), verificationStatus: 'stale',
    },
    {
        id: 'h7', name: 'City Diverted Hospital', lat: 28.6200, lng: 77.2000,
        specializations: ['Trauma Surgery', 'Cardiology', 'Neurology'],
        availableBeds: 0, totalBeds: 100, specialistsOnDuty: ['Trauma Surgery', 'Cardiology'],
        icuBeds: 10, availableIcuBeds: 0, traumaCenter: true, helipadsAvailable: true,
        avgResponseTime: 6, successRate: 90, acceptingTransfers: false, capacityUpdatedAt: minsAgo(3), verificationStatus: 'verified',
    },
];

interface ScenarioResult {
    id: number;
    category: string;
    name: string;
    passed: boolean;
    durationMs: number;
    details: string;
}

const results: ScenarioResult[] = [];

function runScenario(id: number, category: string, name: string, fn: () => { passed: boolean; details: string }) {
    const start = performance.now();
    try {
        const out = fn();
        results.push({
            id,
            category,
            name,
            passed: out.passed,
            durationMs: Number((performance.now() - start).toFixed(3)),
            details: out.details,
        });
    } catch (err) {
        results.push({
            id,
            category,
            name,
            passed: false,
            durationMs: Number((performance.now() - start).toFixed(3)),
            details: err instanceof Error ? err.message : String(err),
        });
    }
}

// 1-10: Clinical Routing & Stage-1 Eligibility Scenarios
const routingCases: Array<{
    name: string;
    patient: PatientCase;
    expectedTopName?: string;
    expectZeroEligible?: boolean;
    mustExcludeIds?: string[];
}> = [
    {
        name: 'Critical TBI trauma requiring ICU routes to trauma+neuro center',
        patient: { condition: 'trauma', severity: 'critical', requiredSpecialists: ['Neurosurgery'], currentLat: 28.58, currentLng: 77.21, needsIcu: true, needsHeli: false },
        expectedTopName: 'AIIMS Neuro',
        mustExcludeIds: ['h6', 'h7'],
    },
    {
        name: 'STEMI cardiac arrest requiring ICU routes to Fortis Heart',
        patient: { condition: 'cardiac', severity: 'critical', requiredSpecialists: ['Cardiology'], currentLat: 28.50, currentLng: 77.12, needsIcu: true, needsHeli: false },
        expectedTopName: 'Fortis Heart',
        mustExcludeIds: ['h6', 'h7'],
    },
    {
        name: 'Acute ischemic stroke routes to AIIMS Neuro',
        patient: { condition: 'stroke', severity: 'critical', requiredSpecialists: ['Neurology'], currentLat: 28.57, currentLng: 77.20, needsIcu: true, needsHeli: false },
        expectedTopName: 'AIIMS Neuro',
    },
    {
        name: 'Pediatric polytrauma routes to Rainbow Pediatrics',
        patient: { condition: 'pediatric', severity: 'high', requiredSpecialists: ['Pediatrics'], currentLat: 28.61, currentLng: 77.21, needsIcu: false, needsHeli: false },
        expectedTopName: 'Rainbow Pediatrics',
    },
    {
        name: 'Major thermal burn routes to Safdarjung Burn (with aging warning)',
        patient: { condition: 'burn', severity: 'critical', requiredSpecialists: ['Burn Unit'], currentLat: 28.67, currentLng: 77.12, needsIcu: true, needsHeli: false },
        expectedTopName: 'Safdarjung Burn',
    },
    {
        name: 'Air-ambulance trauma case excludes facilities without helipad',
        patient: { condition: 'trauma', severity: 'critical', requiredSpecialists: ['Trauma Surgery'], currentLat: 28.55, currentLng: 77.35, needsIcu: true, needsHeli: true },
        expectedTopName: 'Apollo Trauma',
        mustExcludeIds: ['h3', 'h4', 'h5', 'h6', 'h7'],
    },
    {
        name: 'Excludes current sending hospital from receiving list',
        patient: { condition: 'trauma', severity: 'critical', requiredSpecialists: ['Neurosurgery'], currentLat: 28.56, currentLng: 77.21, needsIcu: true, needsHeli: false, excludeHospitalName: 'AIIMS Neuro' },
        expectedTopName: 'Apollo Trauma',
        mustExcludeIds: ['h3'],
    },
    {
        name: 'Critical cardiac + helipad required routes to Fortis Heart',
        patient: { condition: 'cardiac', severity: 'critical', requiredSpecialists: ['Cardiology'], currentLat: 28.48, currentLng: 77.05, needsIcu: true, needsHeli: true },
        expectedTopName: 'Fortis Heart',
    },
    {
        name: 'Stale (>120m) & 0-ICU facility excluded even when geographically closest',
        patient: { condition: 'trauma', severity: 'critical', requiredSpecialists: ['Trauma Surgery'], currentLat: 28.60, currentLng: 77.185, needsIcu: true, needsHeli: false },
        mustExcludeIds: ['h6', 'h7'],
    },
    {
        name: 'No eligible facility when all hospitals on diversion or full',
        patient: { condition: 'cardiac', severity: 'critical', requiredSpecialists: ['Cardiology'], currentLat: 28.50, currentLng: 77.10, needsIcu: true, needsHeli: true, excludeHospitalName: 'Fortis Heart' },
        expectZeroEligible: true,
    },
];

routingCases.forEach((tc, idx) => {
    runScenario(idx + 1, 'Eligibility & Routing', tc.name, () => {
        const res = evaluateHospitals(tc.patient, BASE_HOSPITALS, NOW);
        const top = res.eligible[0]?.hospital.name;
        const excludedIds = new Set(res.ineligible.map((x) => x.hospital.id));
        const exclusionsOk = (tc.mustExcludeIds || []).every((id) => excludedIds.has(id));
        const topOk = tc.expectZeroEligible ? res.eligible.length === 0 : tc.expectedTopName ? top === tc.expectedTopName : res.eligible.length > 0;
        return {
            passed: exclusionsOk && topOk,
            details: `eligible=${res.eligible.length}, top=${top || 'NONE'}, excluded=${res.ineligible.length}`,
        };
    });
});

// 11-16: Hospital Capacity Edge Mutations & Freshness Scenarios
for (let i = 0; i < 6; i++) {
    const scenarioId = 11 + i;
    runScenario(scenarioId, 'Capacity & Freshness', `Capacity boundary stress case #${i + 1}`, () => {
        const cloned: Hospital[] = BASE_HOSPITALS.map((h) => ({ ...h }));
        if (i === 0) cloned[2].availableIcuBeds = 0; // AIIMS loses ICU
        if (i === 1) cloned[1].acceptingTransfers = false; // Fortis on diversion
        if (i === 2) cloned[0].capacityUpdatedAt = minsAgo(240); // Apollo stale
        if (i === 3) cloned[3].availableBeds = 0; // Rainbow 0 general beds
        if (i === 4) cloned[2].specialistsOnDuty = []; // AIIMS specialist off-duty
        if (i === 5) cloned[4].capacityUpdatedAt = minsAgo(40); // Aging warning check

        const patient: PatientCase =
            i === 1
                ? { condition: 'cardiac', severity: 'critical', requiredSpecialists: ['Cardiology'], currentLat: 28.5, currentLng: 77.1, needsIcu: true, needsHeli: false }
                : i === 3
                ? { condition: 'pediatric', severity: 'high', requiredSpecialists: ['Pediatrics'], currentLat: 28.6, currentLng: 77.2, needsIcu: false, needsHeli: false }
                : i === 5
                ? { condition: 'burn', severity: 'critical', requiredSpecialists: ['Burn Unit'], currentLat: 28.68, currentLng: 77.12, needsIcu: true, needsHeli: false }
                : { condition: 'trauma', severity: 'critical', requiredSpecialists: ['Neurosurgery'], currentLat: 28.56, currentLng: 77.21, needsIcu: true, needsHeli: false };

        const res = evaluateHospitals(patient, cloned, NOW);
        const passed =
            i === 0 ? !res.eligible.some((e) => e.hospital.id === 'h3') :
            i === 1 ? res.eligible.length === 0 :
            i === 2 ? !res.eligible.some((e) => e.hospital.id === 'h1') :
            i === 3 ? !res.eligible.some((e) => e.hospital.id === 'h4') :
            i === 4 ? !res.eligible.some((e) => e.hospital.id === 'h3') :
            res.eligible[0]?.freshnessLabel === 'Aging';
        return {
            passed,
            details: `eligible=${res.eligible.length}, top=${res.eligible[0]?.hospital.name || 'NONE'} (${res.eligible[0]?.freshnessLabel || 'N/A'})`,
        };
    });
}

// 17-22: HL7 FHIR R4 Validation Scenarios
const fhirCases: Array<{ name: string; build: () => unknown; expectValid: boolean }> = [
    {
        name: 'Valid trauma Bundle passes FHIR R4 validation',
        build: () => buildFhirBundle({ referralId: 'r17', patientId: 'p1', patientName: 'Rajesh Kumar', mrn: 'MRN-1', fromHospital: 'Sir Ganga Ram Hospital', toHospital: 'AIIMS Neuro', urgency: 'critical', condition: 'TBI', vitals: { hr: 118, bp: '85/55', spo2: 91, gcs: 9 } }),
        expectValid: true,
    },
    {
        name: 'Valid cardiac Bundle passes FHIR R4 validation',
        build: () => buildFhirBundle({ referralId: 'r18', patientId: 'p2', patientName: 'Priya Sharma', mrn: 'MRN-2', fromHospital: 'Apollo Trauma', toHospital: 'Fortis Heart', urgency: 'critical', condition: 'STEMI', vitals: { hr: 95, bp: '100/70', spo2: 94, gcs: 15 } }),
        expectValid: true,
    },
    {
        name: 'Rejects non-Bundle resourceType with OperationOutcome',
        build: () => ({ resourceType: 'Patient', id: 'p1' }),
        expectValid: false,
    },
    {
        name: 'Rejects empty Bundle.entry array',
        build: () => ({ resourceType: 'Bundle', type: 'collection', entry: [] }),
        expectValid: false,
    },
    {
        name: 'Rejects physiological out-of-range SpO2 (145%)',
        build: () => buildFhirBundle({ referralId: 'r21', patientId: 'p3', patientName: 'Test Patient', fromHospital: 'A', toHospital: 'B', urgency: 'high', condition: 'Trauma', vitals: { spo2: 145 } }),
        expectValid: false,
    },
    {
        name: 'Rejects out-of-range GCS (22)',
        build: () => buildFhirBundle({ referralId: 'r22', patientId: 'p4', patientName: 'Test Patient', fromHospital: 'A', toHospital: 'B', urgency: 'high', condition: 'Trauma', vitals: { gcs: 22 } }),
        expectValid: false,
    },
];

fhirCases.forEach((fc, idx) => {
    runScenario(17 + idx, 'FHIR R4 Validation', fc.name, () => {
        const res = validateFhirBundle(fc.build());
        return {
            passed: res.valid === fc.expectValid,
            details: `valid=${res.valid}, errors=${res.errors.length}`,
        };
    });
});

// 23-26: Security, RBAC & AES-256-GCM Encryption Scenarios
const senderSession: SessionPayload = { hospitalId: 'h6', hospitalName: 'Sir Ganga Ram Hospital', role: 'sender', unitLabel: 'ALPHA', issuedAt: NOW, expiresAt: NOW + 3600000 };
const receiverSession: SessionPayload = { hospitalId: 'h3', hospitalName: 'AIIMS Neuro Excellence Center', role: 'receiver', unitLabel: 'AIIMS', issuedAt: NOW, expiresAt: NOW + 3600000 };

runScenario(23, 'Security & RBAC', 'Unauthenticated referral creation is blocked', () => {
    const chk = canPerformReferralAction(null, 'create_referral', { fromHospital: 'Sir Ganga Ram Hospital' });
    return { passed: !chk.allowed, details: chk.reason || '' };
});

runScenario(24, 'Security & RBAC', 'Receiver cannot spoof outgoing sender referral', () => {
    const chk = canPerformReferralAction(receiverSession, 'create_referral', { fromHospital: 'Sir Ganga Ram Hospital' });
    return { passed: !chk.allowed, details: chk.reason || '' };
});

runScenario(25, 'Security & RBAC', 'Receiver can only accept referrals addressed to its own facility', () => {
    const own = canPerformReferralAction(receiverSession, 'respond_referral', { toHospital: 'AIIMS Neuro Excellence Center' });
    const other = canPerformReferralAction(receiverSession, 'respond_referral', { toHospital: 'Fortis Heart Institute' });
    return { passed: own.allowed && !other.allowed, details: `own=${own.allowed}, other=${other.allowed}` };
});

runScenario(26, 'Security & Crypto', 'AES-256-GCM encryption + decryption round-trip preserves SHA-256', () => {
    const msg = JSON.stringify({ patient: 'Rajesh Kumar', gcs: 9, mrn: 'MRN-2024-001' });
    const enc = encryptPayload(msg);
    const dec = decryptPayload(enc.ciphertext);
    return { passed: dec === msg && enc.algorithm === 'aes-256-gcm', details: `sha256=${enc.sha256.slice(0, 12)}...` };
});

// 27-30: DICOM Interoperability & Offline Queue Resilience Scenarios
runScenario(27, 'DICOM Interop', 'Parses valid DICOM Part-10 binary tags accurately', () => {
    const bytes = createSyntheticSampleDicomBytes('KUMAR^RAJESH', 'CT');
    const meta = parseDicomBuffer(bytes.buffer as ArrayBuffer, 'test.dcm');
    return {
        passed: meta.validDicomPart10 && meta.modality === 'CT' && meta.patientName === 'KUMAR^RAJESH' && meta.parsedTagsCount >= 6,
        details: `tags=${meta.parsedTagsCount}, modality=${meta.modality}`,
    };
});

runScenario(28, 'DICOM Interop', 'Rejects non-DICOM binary payload cleanly', () => {
    const bad = new Uint8Array(200);
    const meta = parseDicomBuffer(bad.buffer, 'corrupt.bin');
    return { passed: !meta.validDicomPart10 && Boolean(meta.error), details: meta.error || '' };
});

runScenario(29, 'Offline & Rejection Flow', 'Hospital rejection triggers deterministic re-route to #2 eligible facility', () => {
    const patient: PatientCase = { condition: 'trauma', severity: 'critical', requiredSpecialists: ['Neurosurgery'], currentLat: 28.56, currentLng: 77.21, needsIcu: true, needsHeli: false };
    const initial = evaluateHospitals(patient, BASE_HOSPITALS, NOW);
    const first = initial.eligible[0]?.hospital.name;
    const afterReject = evaluateHospitals({ ...patient, excludeHospitalName: first }, BASE_HOSPITALS, NOW);
    const fallback = afterReject.eligible[0]?.hospital.name;
    return {
        passed: Boolean(first && fallback && first !== fallback),
        details: `primary=${first} -> rejected -> fallback=${fallback}`,
    };
});

runScenario(30, 'Sender Auth', 'Authenticated sender allowed only for own facility', () => {
    const own = canPerformReferralAction(senderSession, 'create_referral', { fromHospital: 'Sir Ganga Ram Hospital' });
    const spoof = canPerformReferralAction(senderSession, 'create_referral', { fromHospital: 'Apollo Advanced Trauma Center' });
    return { passed: own.allowed && !spoof.allowed, details: `own=${own.allowed}, spoof=${spoof.allowed}` };
});

const passedCount = results.filter((r) => r.passed).length;
const avgMs = Number((results.reduce((s, r) => s + r.durationMs, 0) / results.length).toFixed(3));

const summary = {
    generatedAt: new Date().toISOString(),
    totalScenarios: results.length,
    passed: passedCount,
    failed: results.length - passedCount,
    passRatePercent: Number(((passedCount / results.length) * 100).toFixed(1)),
    avgLatencyMs: avgMs,
    results,
};

fs.mkdirSync(path.join(process.cwd(), 'docs'), { recursive: true });
fs.writeFileSync(path.join(process.cwd(), 'docs', 'benchmark_results.json'), JSON.stringify(summary, null, 2));

const mdLines = [
    '# VitalSync 30-Scenario Controlled Benchmark Results',
    '',
    `Generated: \`${summary.generatedAt}\`  `,
    `Pass rate: **${summary.passed}/${summary.totalScenarios} (${summary.passRatePercent}%)** · Mean execution time: **${summary.avgLatencyMs} ms/scenario**`,
    '',
    '| # | Category | Scenario | Result | Time (ms) | Observed Output |',
    '|---|----------|----------|--------|-----------|-----------------|',
    ...results.map(
        (r) =>
            `| ${r.id} | ${r.category} | ${r.name} | ${r.passed ? 'PASS' : 'FAIL'} | ${r.durationMs} | ${r.details.replace(/\|/g, '\\|')} |`
    ),
    '',
];

fs.writeFileSync(path.join(process.cwd(), 'docs', 'BENCHMARK_RESULTS.md'), mdLines.join('\n'));
console.log(`Completed ${summary.passed}/${summary.totalScenarios} scenarios (avg ${summary.avgLatencyMs} ms).`);
if (summary.failed > 0) {
    process.exitCode = 1;
}
