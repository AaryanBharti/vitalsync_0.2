import { Hospital } from '@/lib/algorithms/findOptimalHospital';

const minsAgo = (m: number) => new Date(Date.now() - m * 60000).toISOString();

export const DEMO_BANNER_TEXT =
    'DEMO / SIMULATED DATASET — Sample facilities and patients below are synthetic fixtures for demonstration and testing.';

export const MOCK_HOSPITALS: Hospital[] = [
    {
        id: 'h1',
        name: 'Apollo Advanced Trauma Center',
        lat: 28.5355,
        lng: 77.3910,
        specializations: ['Trauma Surgery', 'Neurosurgery', 'Orthopedics', 'Vascular Surgery', 'Critical Care'],
        availableBeds: 12,
        totalBeds: 80,
        specialistsOnDuty: ['Neurosurgery', 'Trauma Surgery', 'Orthopedics'],
        icuBeds: 20,
        availableIcuBeds: 4,
        traumaCenter: true,
        helipadsAvailable: true,
        avgResponseTime: 8,
        successRate: 94,
        acceptingTransfers: true,
        capacityUpdatedAt: minsAgo(4),
        verificationStatus: 'verified',
        isDemo: true,
    },
    {
        id: 'h2',
        name: 'Fortis Heart Institute',
        lat: 28.4595,
        lng: 77.0266,
        specializations: ['Cardiology', 'Cardiac Surgery', 'Interventional Cardiology', 'Electrophysiology'],
        availableBeds: 28,
        totalBeds: 120,
        specialistsOnDuty: ['Cardiology', 'Cardiac Surgery', 'Interventional Cardiology'],
        icuBeds: 30,
        availableIcuBeds: 8,
        traumaCenter: false,
        helipadsAvailable: true,
        avgResponseTime: 5,
        successRate: 97,
        acceptingTransfers: true,
        capacityUpdatedAt: minsAgo(6),
        verificationStatus: 'verified',
        isDemo: true,
    },
    {
        id: 'h3',
        name: 'AIIMS Neuro Excellence Center',
        lat: 28.5672,
        lng: 77.2100,
        specializations: ['Neurology', 'Neurosurgery', 'Interventional Radiology', 'Spine Surgery'],
        availableBeds: 6,
        totalBeds: 200,
        specialistsOnDuty: ['Neurology', 'Neurosurgery'],
        icuBeds: 40,
        availableIcuBeds: 2,
        traumaCenter: true,
        helipadsAvailable: false,
        avgResponseTime: 12,
        successRate: 96,
        acceptingTransfers: true,
        capacityUpdatedAt: minsAgo(9),
        verificationStatus: 'verified',
        isDemo: true,
    },
    {
        id: 'h4',
        name: "Rainbow Children's Hospital",
        lat: 28.6139,
        lng: 77.2090,
        specializations: ['Pediatrics', 'Pediatric Surgery', 'PICU', 'Neonatology', 'Pediatric Cardiology'],
        availableBeds: 35,
        totalBeds: 150,
        specialistsOnDuty: ['Pediatrics', 'Pediatric Surgery', 'Neonatology'],
        icuBeds: 25,
        availableIcuBeds: 10,
        traumaCenter: false,
        helipadsAvailable: false,
        avgResponseTime: 7,
        successRate: 95,
        acceptingTransfers: true,
        capacityUpdatedAt: minsAgo(14),
        verificationStatus: 'self-reported',
        isDemo: true,
    },
    {
        id: 'h5',
        name: 'Safdarjung Burn & Trauma Centre',
        lat: 28.6800,
        lng: 77.1200,
        specializations: ['Burn Unit', 'Plastic Surgery', 'Reconstructive Surgery', 'Critical Care'],
        availableBeds: 18,
        totalBeds: 60,
        specialistsOnDuty: ['Plastic Surgery', 'Burn Unit', 'Critical Care'],
        icuBeds: 15,
        availableIcuBeds: 5,
        traumaCenter: true,
        helipadsAvailable: false,
        avgResponseTime: 10,
        successRate: 91,
        acceptingTransfers: true,
        capacityUpdatedAt: minsAgo(42),
        verificationStatus: 'self-reported',
        isDemo: true,
    },
    {
        id: 'h6',
        name: 'Sir Ganga Ram Hospital',
        lat: 28.7041,
        lng: 77.1025,
        specializations: ['General Surgery', 'Internal Medicine', 'Orthopedics', 'Gynecology'],
        availableBeds: 52,
        totalBeds: 300,
        specialistsOnDuty: ['General Surgery', 'Internal Medicine'],
        icuBeds: 20,
        availableIcuBeds: 1,
        traumaCenter: false,
        helipadsAvailable: false,
        avgResponseTime: 15,
        successRate: 85,
        acceptingTransfers: true,
        capacityUpdatedAt: minsAgo(18),
        verificationStatus: 'self-reported',
        isDemo: true,
    },
    {
        id: 'h7',
        name: 'Metro Overflow Trauma Wing (Stale/Full Demo)',
        lat: 28.6000,
        lng: 77.1850,
        specializations: ['Trauma Surgery', 'Neurosurgery'],
        availableBeds: 2,
        totalBeds: 50,
        specialistsOnDuty: ['Trauma Surgery'],
        icuBeds: 10,
        availableIcuBeds: 0,
        traumaCenter: true,
        helipadsAvailable: false,
        avgResponseTime: 18,
        successRate: 82,
        acceptingTransfers: true,
        capacityUpdatedAt: minsAgo(180),
        verificationStatus: 'stale',
        isDemo: true,
    },
];

export interface DemoPatient {
    id: string;
    name: string;
    age: number;
    mrn: string;
    bloodType: string;
    condition: string;
    severity: 'critical' | 'high' | 'moderate';
    triageLevel: number;
    vitals: {
        hr: number;
        bp: string;
        spo2: number;
        temp: number;
        rr: number;
        gcs: number;
    };
    allergies: string[];
    admittedAt: string;
    currentHospital: string;
    isDemo: boolean;
}

export const MOCK_PATIENTS: DemoPatient[] = [
    {
        id: 'p001',
        name: 'Rajesh Kumar',
        age: 45,
        mrn: 'MRN-2024-001',
        bloodType: 'B+',
        condition: 'Traumatic Brain Injury',
        severity: 'critical',
        triageLevel: 1,
        vitals: { hr: 118, bp: '85/55', spo2: 91, temp: 37.8, rr: 22, gcs: 9 },
        allergies: ['Penicillin'],
        admittedAt: minsAgo(25),
        currentHospital: 'Sir Ganga Ram Hospital',
        isDemo: true,
    },
    {
        id: 'p002',
        name: 'Priya Sharma',
        age: 62,
        mrn: 'MRN-2024-002',
        bloodType: 'A+',
        condition: 'STEMI - Acute MI',
        severity: 'critical',
        triageLevel: 1,
        vitals: { hr: 95, bp: '100/70', spo2: 94, temp: 36.5, rr: 18, gcs: 15 },
        allergies: [],
        admittedAt: minsAgo(12),
        currentHospital: 'Apollo Advanced Trauma Center',
        isDemo: true,
    },
    {
        id: 'p003',
        name: 'Aditya Singh',
        age: 8,
        mrn: 'MRN-2024-003',
        bloodType: 'O-',
        condition: 'Pediatric Polytrauma',
        severity: 'high',
        triageLevel: 2,
        vitals: { hr: 140, bp: '90/60', spo2: 96, temp: 37.2, rr: 28, gcs: 13 },
        allergies: ['Sulfa'],
        admittedAt: minsAgo(40),
        currentHospital: 'Sir Ganga Ram Hospital',
        isDemo: true,
    },
];

export interface ReferralRecord {
    id: string;
    patientId: string;
    patientName: string;
    fromHospital: string;
    toHospital: string;
    status: 'pending' | 'accepted' | 'rejected' | 'en-route' | 'arrived' | 'cancelled';
    urgency: 'critical' | 'high' | 'moderate';
    initiatedAt: string;
    acceptedAt?: string;
    rejectedAt?: string;
    rejectionReason?: string;
    eta: number;
    condition: string;
    isDemo?: boolean;
    dataSource?: 'demo-seed' | 'mongodb' | 'local-fallback';
    payloadHash?: string;
    fhirValidated?: boolean;
    fhirBundle?: Record<string, unknown>;
    fullPatientData?: Record<string, unknown>;
}

export const MOCK_REFERRALS: ReferralRecord[] = [
    {
        id: 'ref_demo_001',
        patientId: 'p001',
        patientName: 'Rajesh Kumar',
        fromHospital: 'Sir Ganga Ram Hospital',
        toHospital: 'AIIMS Neuro Excellence Center',
        status: 'en-route',
        urgency: 'critical',
        initiatedAt: minsAgo(20),
        acceptedAt: minsAgo(18),
        eta: 8,
        condition: 'Traumatic Brain Injury',
        isDemo: true,
        dataSource: 'demo-seed',
        fhirValidated: true,
    },
    {
        id: 'ref_demo_002',
        patientId: 'p002',
        patientName: 'Priya Sharma',
        fromHospital: 'Apollo Advanced Trauma Center',
        toHospital: 'Fortis Heart Institute',
        status: 'accepted',
        urgency: 'critical',
        initiatedAt: minsAgo(8),
        acceptedAt: minsAgo(6),
        eta: 15,
        condition: 'STEMI - Acute MI',
        isDemo: true,
        dataSource: 'demo-seed',
        fhirValidated: true,
    },
    {
        id: 'ref_demo_003',
        patientId: 'p003',
        patientName: 'Aditya Singh',
        fromHospital: 'Sir Ganga Ram Hospital',
        toHospital: "Rainbow Children's Hospital",
        status: 'pending',
        urgency: 'high',
        initiatedAt: minsAgo(2),
        eta: 22,
        condition: 'Pediatric Polytrauma',
        isDemo: true,
        dataSource: 'demo-seed',
        fhirValidated: true,
    },
];
