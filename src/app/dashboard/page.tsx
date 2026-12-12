'use client';
import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Link from 'next/link';
import {
    Activity, AlertTriangle, ArrowLeft, BedDouble, CheckCircle,
    Clock, Cpu, Globe, Radio, Shield, Truck, Users, X,
    Wifi, WifiOff, FileJson, ScrollText, Lock
} from 'lucide-react';
import EmergencySidebar from '@/components/EmergencySidebar';
import AmbulanceTracker from '@/components/AmbulanceTracker';
import VitalSigns from '@/components/VitalSigns';
import HospitalCard from '@/components/HospitalCard';
import DicomInspector from '@/components/DicomInspector';
import {
    DEMO_BANNER_TEXT,
    DemoPatient,
    MOCK_HOSPITALS,
    MOCK_PATIENTS,
    MOCK_REFERRALS,
    ReferralRecord,
} from '@/data/mockData';
import {
    DiscoveryResult,
    evaluateHospitals,
    PatientCase,
} from '@/lib/algorithms/findOptimalHospital';
import { buildFhirBundle, validateFhirBundle } from '@/lib/fhir/validator';
import { useRealtime } from '@/hooks/useSocket';

interface SessionInfo {
    hospitalId: string;
    hospitalName: string;
    role: 'sender' | 'receiver' | 'admin';
    unitLabel: string;
}

interface AuditEntry {
    id: string;
    timestamp: string;
    actorHospitalName: string;
    actorRole: string;
    action: string;
    resourceId: string;
    outcome: string;
    details: string;
}

const CONDITION_MAP: Record<string, PatientCase> = {
    p001: {
        condition: 'trauma',
        severity: 'critical',
        requiredSpecialists: ['Neurosurgery', 'Trauma Surgery'],
        currentLat: 28.62,
        currentLng: 77.19,
        needsIcu: true,
        needsHeli: false,
    },
    p002: {
        condition: 'cardiac',
        severity: 'critical',
        requiredSpecialists: ['Cardiology', 'Interventional Cardiology'],
        currentLat: 28.53,
        currentLng: 77.39,
        needsIcu: true,
        needsHeli: false,
    },
    p003: {
        condition: 'pediatric',
        severity: 'high',
        requiredSpecialists: ['Pediatrics', 'Pediatric Surgery'],
        currentLat: 28.70,
        currentLng: 77.10,
        needsIcu: false,
        needsHeli: false,
    },
};

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string; border: string }> = {
    pending: { label: 'PENDING', color: '#b45309', bg: 'bg-amber-50', border: 'border-amber-300' },
    accepted: { label: 'ACCEPTED', color: '#047857', bg: 'bg-emerald-50', border: 'border-emerald-300' },
    rejected: { label: 'REJECTED', color: '#b91c1c', bg: 'bg-red-50', border: 'border-red-300' },
    'en-route': { label: 'EN ROUTE', color: '#1d4ed8', bg: 'bg-blue-50', border: 'border-blue-300' },
    arrived: { label: 'ARRIVED', color: '#0f766e', bg: 'bg-teal-50', border: 'border-teal-300' },
    cancelled: { label: 'CANCELLED', color: '#475569', bg: 'bg-slate-100', border: 'border-slate-300' },
};

export default function DashboardPage() {
    const {
        liveReferrals,
        connectionState,
        storageMode,
        queuedCount,
        simulateOffline,
        setSimulateOffline,
        queueOrSendReferral,
        refreshNow,
    } = useRealtime();

    const [session, setSession] = useState<SessionInfo | null>(null);
    const [patients, setPatients] = useState<DemoPatient[]>(MOCK_PATIENTS);
    const [selectedPatient, setSelectedPatient] = useState<DemoPatient>(MOCK_PATIENTS[0]);
    const [discoveryResult, setDiscoveryResult] = useState<DiscoveryResult | null>(null);
    const [showDiscovery, setShowDiscovery] = useState(false);
    const [showDemoReferrals, setShowDemoReferrals] = useState(true);
    const [selectedReferral, setSelectedReferral] = useState<ReferralRecord>(MOCK_REFERRALS[0]);

    const [bannerMessage, setBannerMessage] = useState<{ type: 'success' | 'error' | 'warning'; text: string } | null>(null);
    const [showManualForm, setShowManualForm] = useState(false);
    const [showTransferForm, setShowTransferForm] = useState(false);
    const [showFhirModal, setShowFhirModal] = useState(false);
    const [showAuditModal, setShowAuditModal] = useState(false);
    const [auditEvents, setAuditEvents] = useState<AuditEntry[]>([]);
    const [time, setTime] = useState(new Date());

    const [transferData, setTransferData] = useState({
        toHospital: '',
        eta: '15',
        priority: 'critical',
        overrideReason: '',
    });

    const [manualPatient, setManualPatient] = useState({
        name: '',
        age: '',
        bloodType: 'O+',
        allergiesStr: '',
        condition: 'Trauma',
        severity: 'critical',
        hr: '118',
        bp: '92/60',
        spo2: '91',
        gcs: '11',
    });

    const loadSession = useCallback(() => {
        fetch('/api/auth/session')
            .then((r) => r.json())
            .then((d) => {
                setSession(d.authenticated ? d.session : null);
            })
            .catch(() => setSession(null));
    }, []);

    useEffect(() => {
        loadSession();
        const t = setInterval(() => setTime(new Date()), 1000);
        return () => clearInterval(t);
    }, [loadSession]);

    const showBanner = (type: 'success' | 'error' | 'warning', text: string) => {
        setBannerMessage({ type, text });
        setTimeout(() => setBannerMessage(null), 7000);
    };

    const loadAuditLog = async () => {
        try {
            const res = await fetch('/api/audit');
            const data = await res.json();
            if (!res.ok) {
                showBanner('error', data.error || 'Sign in to inspect audit logs.');
                return;
            }
            setAuditEvents(data.events || []);
            setShowAuditModal(true);
        } catch {
            showBanner('error', 'Failed to fetch audit log.');
        }
    };

    const handleManualSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const originHospital = session?.role === 'sender' ? session.hospitalName : 'Sir Ganga Ram Hospital';
        const newPatient: DemoPatient = {
            id: `p_manual_${Date.now()}`,
            name: manualPatient.name || 'Unknown Patient',
            age: parseInt(manualPatient.age, 10) || 40,
            bloodType: manualPatient.bloodType || 'O+',
            condition: manualPatient.condition,
            severity: manualPatient.severity as 'critical' | 'high',
            currentHospital: originHospital,
            mrn: `MRN-${Math.floor(Math.random() * 9000) + 1000}`,
            triageLevel: manualPatient.severity === 'critical' ? 1 : 2,
            vitals: {
                hr: parseInt(manualPatient.hr, 10) || 80,
                bp: manualPatient.bp || '120/80',
                spo2: parseInt(manualPatient.spo2, 10) || 98,
                gcs: parseInt(manualPatient.gcs, 10) || 15,
                temp: 37,
                rr: 18,
            },
            allergies: manualPatient.allergiesStr
                ? manualPatient.allergiesStr.split(',').map((s) => s.trim()).filter(Boolean)
                : [],
            admittedAt: new Date().toISOString(),
            isDemo: false,
        };
        setPatients((prev) => [newPatient, ...prev]);
        setSelectedPatient(newPatient);
        setShowManualForm(false);
        showBanner('success', `Patient ${newPatient.name} (${newPatient.mrn}) added locally. Run Find Hospital to initiate a validated FHIR referral.`);
    };

    const runDiscovery = () => {
        let cond = selectedPatient.condition.toLowerCase();
        if (cond.includes('trauma')) cond = 'trauma';
        else if (cond.includes('cardiac') || cond.includes('stemi') || cond.includes('mi')) cond = 'cardiac';
        else if (cond.includes('pediatric')) cond = 'pediatric';
        else if (cond.includes('neuro') || cond.includes('stroke')) cond = 'stroke';

        const baseCase = CONDITION_MAP[selectedPatient.id];
        const patientCase: PatientCase = {
            condition: baseCase ? baseCase.condition : cond,
            severity: selectedPatient.severity,
            requiredSpecialists: baseCase ? baseCase.requiredSpecialists : [],
            currentLat: baseCase ? baseCase.currentLat : 28.62,
            currentLng: baseCase ? baseCase.currentLng : 77.19,
            needsIcu: selectedPatient.severity === 'critical',
            needsHeli: false,
            excludeHospitalName: session?.role === 'sender' ? session.hospitalName : selectedPatient.currentHospital,
        };

        const result = evaluateHospitals(patientCase, MOCK_HOSPITALS);
        setDiscoveryResult(result);
        setShowDiscovery(true);
        setTimeout(() => {
            document.getElementById('discovery-results')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 100);
    };

    const submitReferralPayload = async (toHospitalName: string, eta: number, urgency: 'critical' | 'high' | 'moderate', overrideReason?: string) => {
        const fromHospital = session?.role === 'sender' ? session.hospitalName : selectedPatient.currentHospital;
        const referralId = `ref_${Date.now()}`;
        const fhirBundle = buildFhirBundle({
            referralId,
            patientId: selectedPatient.id,
            patientName: selectedPatient.name,
            mrn: selectedPatient.mrn,
            bloodType: selectedPatient.bloodType,
            fromHospital,
            toHospital: toHospitalName,
            urgency,
            condition: overrideReason
                ? `${selectedPatient.condition} [Override: ${overrideReason}]`
                : selectedPatient.condition,
            vitals: selectedPatient.vitals,
            allergies: selectedPatient.allergies,
        });

        const res = await queueOrSendReferral({
            id: referralId,
            patientId: selectedPatient.id,
            patientName: selectedPatient.name,
            fromHospital,
            toHospital: toHospitalName,
            urgency,
            eta,
            condition: selectedPatient.condition,
            fhirBundle,
            fullPatientData: selectedPatient as unknown as Record<string, unknown>,
        });

        if (!res.ok) {
            showBanner('error', res.error || 'Referral failed.');
            return;
        }
        if (res.queued) {
            showBanner('warning', `Offline mode: Referral ${referralId} queued locally and will auto-sync when online.`);
        } else {
            showBanner('success', `FHIR-validated & AES-256-GCM encrypted referral ${referralId} sent to ${toHospitalName}.`);
            refreshNow();
        }
        setShowDiscovery(false);
    };

    const initiateHandshake = async (hospitalId: string) => {
        const scored = discoveryResult?.eligible.find((h) => h.hospital.id === hospitalId);
        const hospital = scored?.hospital || MOCK_HOSPITALS.find((h) => h.id === hospitalId);
        if (!hospital) return;
        await submitReferralPayload(hospital.name, scored?.eta || 18, selectedPatient.severity);
    };

    const handleManualTransfer = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!transferData.toHospital) return;
        await submitReferralPayload(
            transferData.toHospital,
            parseInt(transferData.eta, 10) || 15,
            transferData.priority as 'critical' | 'high',
            transferData.overrideReason
        );
        setShowTransferForm(false);
    };

    const currentFhirPreview = buildFhirBundle({
        referralId: `preview_${selectedPatient.id}`,
        patientId: selectedPatient.id,
        patientName: selectedPatient.name,
        mrn: selectedPatient.mrn,
        bloodType: selectedPatient.bloodType,
        fromHospital: session?.role === 'sender' ? session.hospitalName : selectedPatient.currentHospital,
        toHospital: selectedReferral.toHospital || 'Target Facility',
        urgency: selectedPatient.severity,
        condition: selectedPatient.condition,
        vitals: selectedPatient.vitals,
        allergies: selectedPatient.allergies,
    });
    const currentFhirValidation = validateFhirBundle(currentFhirPreview);

    const originCoords = MOCK_HOSPITALS.find((h) => h.name === selectedReferral.fromHospital) || { lat: 28.62, lng: 77.19 };
    const destCoords = MOCK_HOSPITALS.find((h) => h.name === selectedReferral.toHospital) || { lat: 28.5672, lng: 77.21 };
    const combinedReferrals = showDemoReferrals ? [...liveReferrals, ...MOCK_REFERRALS] : liveReferrals;
    const icuBeds = MOCK_HOSPITALS.filter((h) => h.verificationStatus !== 'stale').reduce((s, h) => s + h.availableIcuBeds, 0);

    return (
        <div className="min-h-screen grid-bg flex flex-col">
            <header className="border-b border-slate-200 bg-white sticky top-0 z-50 shadow-sm">
                <div className="px-6 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <Link href="/" className="flex items-center gap-1 text-slate-600 hover:text-teal-700 text-sm font-medium">
                            <ArrowLeft size={14} />
                            Overview
                        </Link>
                        <div className="w-px h-4 bg-slate-200" />
                        <div className="flex items-center gap-2">
                            <Activity size={18} className="text-teal-600" />
                            <span className="font-extrabold text-slate-900">Vital<span className="text-teal-600">Sync</span></span>
                            <span className="text-[10px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-bold uppercase">
                                Sender Dashboard
                            </span>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs">
                        {session ? (
                            <span className="px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 font-bold">
                                {session.hospitalName} ({session.role.toUpperCase()})
                            </span>
                        ) : (
                            <Link
                                href="/login"
                                className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-800 font-bold flex items-center gap-1 hover:bg-amber-100"
                            >
                                <Lock size={11} /> Sign In Required to Send
                            </Link>
                        )}

                        <div
                            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-bold ${
                                connectionState === 'connected'
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                    : connectionState === 'degraded'
                                    ? 'bg-amber-50 border-amber-200 text-amber-700'
                                    : 'bg-red-50 border-red-200 text-red-700'
                            }`}
                        >
                            {connectionState === 'connected' ? <Wifi size={12} /> : <WifiOff size={12} />}
                            <span>{connectionState.toUpperCase()}</span>
                            <span className="font-mono text-[10px] opacity-80">({storageMode})</span>
                        </div>

                        <button
                            onClick={() => setSimulateOffline((v) => !v)}
                            className={`px-2.5 py-1 rounded-lg border font-bold transition-colors ${
                                simulateOffline
                                    ? 'bg-red-600 text-white border-red-700'
                                    : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                            }`}
                        >
                            {simulateOffline ? 'Exit Offline Test' : 'Simulate Outage'}
                        </button>

                        <button
                            onClick={loadAuditLog}
                            className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold hover:bg-slate-50 flex items-center gap-1"
                        >
                            <ScrollText size={12} /> Audit Log
                        </button>

                        <div suppressHydrationWarning className="font-mono text-slate-600 bg-slate-100 px-2 py-1 rounded">
                            {time.toLocaleTimeString()}
                        </div>

                        <Link href="/receiver">
                            <button className="bg-teal-600 text-white px-3.5 py-1.5 rounded-lg font-bold hover:bg-teal-700">
                                Receiver Console →
                            </button>
                        </Link>
                    </div>
                </div>
            </header>

            <div className="bg-amber-50 border-b border-amber-200 px-6 py-2 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                <span>
                    <strong>{DEMO_BANNER_TEXT}</strong> Live handshakes are persisted separately via{' '}
                    <span className="font-mono">{storageMode}</span>
                    {queuedCount > 0 ? ` · ${queuedCount} queued in offline outbox` : ''}.
                </span>
                <span className="font-semibold">Assistive CDS only — licensed clinician sign-off required.</span>
            </div>

            <AnimatePresence>
                {bannerMessage && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className={`px-6 py-3 border-b flex items-center gap-3 text-sm font-semibold ${
                            bannerMessage.type === 'success'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : bannerMessage.type === 'warning'
                                ? 'bg-amber-50 border-amber-200 text-amber-800'
                                : 'bg-red-50 border-red-200 text-red-800'
                        }`}
                    >
                        {bannerMessage.type === 'success' ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
                        <span>{bannerMessage.text}</span>
                    </motion.div>
                )}
            </AnimatePresence>

            <div className="flex flex-1 overflow-hidden">
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {[
                            { icon: AlertTriangle, label: 'Demo Critical Cases', value: patients.filter((p) => p.severity === 'critical').length, color: '#0d9488' },
                            { icon: Truck, label: 'Live Persistent Referrals', value: liveReferrals.length, color: '#0284c7' },
                            { icon: BedDouble, label: 'Fresh Demo ICU Beds', value: icuBeds, color: '#059669' },
                            { icon: Globe, label: 'Sample Network Facilities', value: MOCK_HOSPITALS.length, color: '#6366f1' },
                        ].map((stat) => (
                            <div key={stat.label} className="glass-card p-4 flex items-center gap-3 border border-slate-200">
                                <div
                                    className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                                    style={{ background: `${stat.color}15`, border: `1px solid ${stat.color}40` }}
                                >
                                    <stat.icon size={18} style={{ color: stat.color }} />
                                </div>
                                <div>
                                    <div className="text-2xl font-black font-mono" style={{ color: stat.color }}>{stat.value}</div>
                                    <div className="text-xs text-slate-600">{stat.label}</div>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div>
                        <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                                <Users size={14} className="text-teal-700" />
                                <span className="text-xs font-bold text-slate-800 uppercase tracking-widest">
                                    Patient Selection
                                </span>
                            </div>
                            <button
                                onClick={() => setShowManualForm(true)}
                                className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold text-teal-800 border border-teal-300 bg-teal-50 hover:bg-teal-100"
                            >
                                <Users size={12} />
                                Manual Patient Intake
                            </button>
                        </div>
                        <div className="grid md:grid-cols-3 gap-3">
                            {patients.map((p) => (
                                <div
                                    key={p.id}
                                    onClick={() => {
                                        setSelectedPatient(p);
                                        setShowDiscovery(false);
                                    }}
                                    className={`glass-card p-4 cursor-pointer border transition-all ${
                                        selectedPatient.id === p.id
                                            ? 'border-teal-500 ring-2 ring-teal-500/20'
                                            : 'border-slate-200 hover:border-teal-300'
                                    }`}
                                >
                                    <div className="flex items-start justify-between mb-2">
                                        <div>
                                            <div className="text-sm font-bold text-slate-900">{p.name}</div>
                                            <div className="text-xs text-slate-500">
                                                Age {p.age} · {p.bloodType} ·{' '}
                                                <span className={`font-bold ${p.isDemo ? 'text-amber-700' : 'text-emerald-700'}`}>
                                                    {p.isDemo ? 'DEMO SEED' : 'MANUAL ENTRY'}
                                                </span>
                                            </div>
                                        </div>
                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                            p.severity === 'critical'
                                                ? 'border-red-300 text-red-700 bg-red-50'
                                                : 'border-orange-300 text-orange-700 bg-orange-50'
                                        }`}>
                                            ESI-{p.triageLevel}
                                        </span>
                                    </div>
                                    <div className="text-xs text-teal-700 font-semibold mb-1">{p.condition}</div>
                                    <div className="text-xs text-slate-500">@ {p.currentHospital}</div>
                                    <div className="flex gap-3 mt-2 text-xs text-slate-600 font-mono">
                                        <span>HR {p.vitals.hr}</span>
                                        <span>BP {p.vitals.bp}</span>
                                        <span>SpO2 {p.vitals.spo2}%</span>
                                        <span>GCS {p.vitals.gcs}</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-6">
                        <div className="glass-card p-5 border border-slate-200">
                            <VitalSigns vitals={selectedPatient.vitals} severity={selectedPatient.severity} />
                        </div>

                        <div className="glass-card p-5 border border-slate-200 space-y-4">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Shield size={14} className="text-teal-700" />
                                    <span className="text-xs font-bold text-slate-800 uppercase tracking-widest">
                                        Patient Packet & Interoperability
                                    </span>
                                </div>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                    currentFhirValidation.valid ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
                                }`}>
                                    {currentFhirValidation.valid ? 'FHIR R4 VALID' : 'FHIR INVALID'}
                                </span>
                            </div>

                            <div className="space-y-1.5 text-sm">
                                <div className="flex justify-between">
                                    <span className="text-slate-500">MRN</span>
                                    <span className="font-mono text-slate-900 font-bold">{selectedPatient.mrn}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-500">Condition</span>
                                    <span className="text-slate-900 font-semibold">{selectedPatient.condition}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-500">Allergies</span>
                                    <span className="text-amber-700 font-semibold">{selectedPatient.allergies.join(', ') || 'NKDA'}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-500">Origin</span>
                                    <span className="text-slate-700 text-xs font-semibold">
                                        {session?.role === 'sender' ? session.hospitalName : selectedPatient.currentHospital}
                                    </span>
                                </div>
                            </div>

                            <DicomInspector patientName={selectedPatient.name} />

                            <div className="grid grid-cols-3 gap-2 pt-1">
                                <button
                                    onClick={runDiscovery}
                                    className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 shadow-sm"
                                >
                                    <Cpu size={14} />
                                    Find Hospital
                                </button>
                                <button
                                    onClick={() => setShowTransferForm(true)}
                                    className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold text-slate-800 border border-slate-300 bg-white hover:bg-slate-50"
                                >
                                    <Truck size={14} />
                                    Manual Transfer
                                </button>
                                <button
                                    onClick={() => setShowFhirModal(true)}
                                    className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold text-indigo-800 border border-indigo-200 bg-indigo-50 hover:bg-indigo-100"
                                >
                                    <FileJson size={14} />
                                    FHIR Bundle
                                </button>
                            </div>
                        </div>
                    </div>

                    <AmbulanceTracker
                        fromLat={originCoords.lat}
                        fromLng={originCoords.lng}
                        toLat={destCoords.lat}
                        toLng={destCoords.lng}
                        fromName={selectedReferral.fromHospital}
                        toName={selectedReferral.toHospital}
                        etaMinutes={selectedReferral.eta}
                        status={selectedReferral.status}
                    />

                    {showDiscovery && discoveryResult && (
                        <div id="discovery-results" className="border-t border-slate-200 pt-6 space-y-5">
                            <div className="flex items-center justify-between">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <Cpu size={15} className="text-teal-700" />
                                        <span className="text-xs font-bold text-slate-900 uppercase tracking-widest">
                                            Two-Stage Hospital Matching for {selectedPatient.name} · {selectedPatient.condition}
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-500 mt-1">{discoveryResult.clinicalDisclaimer}</p>
                                </div>
                                <button onClick={() => setShowDiscovery(false)} className="text-slate-500 hover:text-slate-900">
                                    <X size={16} />
                                </button>
                            </div>

                            <div>
                                <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-2">
                                    Stage 2 Ranked Eligible Facilities ({discoveryResult.eligible.length})
                                </h3>
                                <div className="grid md:grid-cols-3 gap-4">
                                    {discoveryResult.eligible.map((h, i) => (
                                        <HospitalCard
                                            key={h.hospital.id}
                                            data={h}
                                            rank={i + 1}
                                            onSelect={() => initiateHandshake(h.hospital.id)}
                                        />
                                    ))}
                                </div>
                            </div>

                            {discoveryResult.ineligible.length > 0 && (
                                <div>
                                    <h3 className="text-xs font-bold uppercase tracking-wider text-red-700 mb-2">
                                        Stage 1 Excluded / Ineligible Facilities ({discoveryResult.ineligible.length})
                                    </h3>
                                    <div className="grid md:grid-cols-3 gap-4">
                                        {discoveryResult.ineligible.map((h) => (
                                            <HospitalCard key={h.hospital.id} data={h} />
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                            <div className="flex items-center gap-2">
                                <Radio size={14} className="text-teal-700" />
                                <span className="text-xs font-bold text-slate-800 uppercase tracking-widest">
                                    Referral Handshakes ({liveReferrals.length} Live · {MOCK_REFERRALS.length} Demo)
                                </span>
                            </div>
                            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={showDemoReferrals}
                                    onChange={(e) => setShowDemoReferrals(e.target.checked)}
                                />
                                Show Demo Seed Referrals
                            </label>
                        </div>

                        <div className="glass-card overflow-hidden border border-slate-200">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
                                        <th className="text-left px-4 py-3">Patient / Source</th>
                                        <th className="text-left px-4 py-3 hidden md:table-cell">From → To</th>
                                        <th className="text-left px-4 py-3">Status</th>
                                        <th className="text-left px-4 py-3 hidden md:table-cell">ETA</th>
                                        <th className="text-left px-4 py-3 hidden md:table-cell">Integrity</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {combinedReferrals.map((ref) => {
                                        const st = STATUS_CONFIG[ref.status] || STATUS_CONFIG.pending;
                                        return (
                                            <tr
                                                key={ref.id}
                                                onClick={() => setSelectedReferral(ref)}
                                                className="border-b border-slate-100 hover:bg-teal-50/40 cursor-pointer transition-colors"
                                            >
                                                <td className="px-4 py-3">
                                                    <div className="font-bold text-slate-900">{ref.patientName}</div>
                                                    <div className="flex items-center gap-1.5 mt-0.5">
                                                        <span className="text-[11px] text-slate-500 font-mono">{ref.id}</span>
                                                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                                            ref.isDemo ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                                                        }`}>
                                                            {ref.isDemo ? 'DEMO' : `LIVE (${ref.dataSource})`}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 hidden md:table-cell text-xs">
                                                    <span className="text-slate-700 font-medium">{ref.fromHospital}</span>
                                                    <span className="text-slate-400"> → </span>
                                                    <span className="text-teal-700 font-semibold">{ref.toHospital}</span>
                                                    {ref.rejectionReason && (
                                                        <div className="text-[11px] text-red-700 mt-0.5">
                                                            Reason: {ref.rejectionReason}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span
                                                        className={`text-xs font-bold px-2 py-1 rounded-full border ${st.bg} ${st.border}`}
                                                        style={{ color: st.color }}
                                                    >
                                                        {st.label}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 hidden md:table-cell text-xs font-mono text-slate-700">
                                                    <div className="flex items-center gap-1">
                                                        <Clock size={12} /> {ref.eta} min
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 hidden md:table-cell text-[11px] font-mono text-slate-600">
                                                    {ref.payloadHash ? `SHA256:${ref.payloadHash.slice(0, 10)}…` : 'Fixture'}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                <aside className="w-72 border-l border-slate-200 hidden lg:flex flex-col bg-white/80">
                    <EmergencySidebar />
                </aside>
            </div>

            {showManualForm && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-slate-900/50 backdrop-blur-sm">
                    <div className="max-w-xl w-full bg-white rounded-2xl p-6 border border-slate-200 shadow-xl">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-black text-slate-900">Manual Patient Intake</h3>
                            <button onClick={() => setShowManualForm(false)}><X size={18} /></button>
                        </div>
                        <form onSubmit={handleManualSubmit} className="space-y-4">
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="text-xs font-bold text-slate-600">Full Name</label>
                                    <input
                                        type="text"
                                        required
                                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                        value={manualPatient.name}
                                        onChange={(e) => setManualPatient({ ...manualPatient, name: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-slate-600">Age</label>
                                    <input
                                        type="number"
                                        required
                                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                        value={manualPatient.age}
                                        onChange={(e) => setManualPatient({ ...manualPatient, age: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-slate-600">Blood Type</label>
                                    <input
                                        type="text"
                                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                        value={manualPatient.bloodType}
                                        onChange={(e) => setManualPatient({ ...manualPatient, bloodType: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-slate-600">Allergies (comma-separated)</label>
                                    <input
                                        type="text"
                                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                        value={manualPatient.allergiesStr}
                                        onChange={(e) => setManualPatient({ ...manualPatient, allergiesStr: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-slate-600">Condition</label>
                                    <select
                                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                        value={manualPatient.condition}
                                        onChange={(e) => setManualPatient({ ...manualPatient, condition: e.target.value })}
                                    >
                                        <option value="Trauma">Trauma</option>
                                        <option value="Cardiac">Cardiac / STEMI</option>
                                        <option value="Stroke">Acute Stroke / Neuro</option>
                                        <option value="Pediatric">Pediatric Emergency</option>
                                        <option value="Burn">Severe Burn</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-slate-600">Severity</label>
                                    <select
                                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                        value={manualPatient.severity}
                                        onChange={(e) => setManualPatient({ ...manualPatient, severity: e.target.value })}
                                    >
                                        <option value="critical">CRITICAL (ESI 1)</option>
                                        <option value="high">HIGH (ESI 2)</option>
                                    </select>
                                </div>
                            </div>
                            <div className="grid grid-cols-4 gap-2">
                                <div>
                                    <label className="text-[11px] font-bold text-slate-600">HR (bpm)</label>
                                    <input type="number" className="w-full border border-slate-300 rounded px-2 py-1 text-sm" value={manualPatient.hr} onChange={(e) => setManualPatient({ ...manualPatient, hr: e.target.value })} />
                                </div>
                                <div>
                                    <label className="text-[11px] font-bold text-slate-600">BP</label>
                                    <input type="text" className="w-full border border-slate-300 rounded px-2 py-1 text-sm" value={manualPatient.bp} onChange={(e) => setManualPatient({ ...manualPatient, bp: e.target.value })} />
                                </div>
                                <div>
                                    <label className="text-[11px] font-bold text-slate-600">SpO2 (%)</label>
                                    <input type="number" className="w-full border border-slate-300 rounded px-2 py-1 text-sm" value={manualPatient.spo2} onChange={(e) => setManualPatient({ ...manualPatient, spo2: e.target.value })} />
                                </div>
                                <div>
                                    <label className="text-[11px] font-bold text-slate-600">GCS (3-15)</label>
                                    <input type="number" min={3} max={15} className="w-full border border-slate-300 rounded px-2 py-1 text-sm" value={manualPatient.gcs} onChange={(e) => setManualPatient({ ...manualPatient, gcs: e.target.value })} />
                                </div>
                            </div>
                            <button type="submit" className="w-full py-2.5 rounded-xl bg-teal-600 text-white font-bold text-sm hover:bg-teal-700">
                                Add Patient to Intake Queue
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {showTransferForm && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-slate-900/50 backdrop-blur-sm">
                    <div className="max-w-md w-full bg-white rounded-2xl p-6 border border-slate-200 shadow-xl">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-black text-slate-900">Manual Transfer (Clinician Override)</h3>
                            <button onClick={() => setShowTransferForm(false)}><X size={18} /></button>
                        </div>
                        <form onSubmit={handleManualTransfer} className="space-y-4">
                            <div>
                                <label className="text-xs font-bold text-slate-600">Target Receiving Hospital</label>
                                <select
                                    required
                                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                    value={transferData.toHospital}
                                    onChange={(e) => setTransferData({ ...transferData, toHospital: e.target.value })}
                                >
                                    <option value="">Select Facility...</option>
                                    {MOCK_HOSPITALS.map((h) => (
                                        <option key={h.id} value={h.name}>{h.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="text-xs font-bold text-slate-600">Estimated ETA (min)</label>
                                    <input
                                        type="number"
                                        required
                                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                        value={transferData.eta}
                                        onChange={(e) => setTransferData({ ...transferData, eta: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-slate-600">Priority</label>
                                    <select
                                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                        value={transferData.priority}
                                        onChange={(e) => setTransferData({ ...transferData, priority: e.target.value })}
                                    >
                                        <option value="critical">CRITICAL (STAT)</option>
                                        <option value="high">URGENT</option>
                                    </select>
                                </div>
                            </div>
                            <div>
                                <label className="text-xs font-bold text-slate-600">Clinician Justification / Override Note</label>
                                <input
                                    type="text"
                                    required
                                    placeholder="e.g., Direct specialist acceptance via phone"
                                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                    value={transferData.overrideReason}
                                    onChange={(e) => setTransferData({ ...transferData, overrideReason: e.target.value })}
                                />
                            </div>
                            <button type="submit" className="w-full py-2.5 rounded-xl bg-teal-600 text-white font-bold text-sm hover:bg-teal-700">
                                Validate FHIR & Send Referral
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {showFhirModal && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-slate-900/50 backdrop-blur-sm">
                    <div className="max-w-2xl w-full bg-white rounded-2xl p-6 border border-slate-200 shadow-xl max-h-[85vh] flex flex-col">
                        <div className="flex justify-between items-center mb-3">
                            <div>
                                <h3 className="text-lg font-black text-slate-900">HL7 FHIR R4 Bundle Preview</h3>
                                <p className="text-xs text-emerald-700 font-semibold">
                                    Validation: {currentFhirValidation.valid ? 'PASSED' : currentFhirValidation.errors.join(', ')}
                                </p>
                            </div>
                            <button onClick={() => setShowFhirModal(false)}><X size={18} /></button>
                        </div>
                        <pre className="flex-1 overflow-auto bg-slate-900 text-teal-200 p-4 rounded-xl text-xs font-mono">
                            {JSON.stringify(currentFhirPreview, null, 2)}
                        </pre>
                    </div>
                </div>
            )}

            {showAuditModal && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-slate-900/50 backdrop-blur-sm">
                    <div className="max-w-3xl w-full bg-white rounded-2xl p-6 border border-slate-200 shadow-xl max-h-[85vh] flex flex-col">
                        <div className="flex justify-between items-center mb-3">
                            <h3 className="text-lg font-black text-slate-900">Facility Security & Handshake Audit Log</h3>
                            <button onClick={() => setShowAuditModal(false)}><X size={18} /></button>
                        </div>
                        <div className="flex-1 overflow-auto space-y-2">
                            {auditEvents.length === 0 ? (
                                <p className="text-sm text-slate-500">No audit events recorded yet.</p>
                            ) : (
                                auditEvents.map((ev) => (
                                    <div key={ev.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs">
                                        <div className="flex justify-between font-bold text-slate-900">
                                            <span>{ev.action} ({ev.outcome.toUpperCase()})</span>
                                            <span className="font-mono text-slate-500">{new Date(ev.timestamp).toLocaleString()}</span>
                                        </div>
                                        <div className="text-slate-700 mt-1">{ev.details}</div>
                                        <div className="text-slate-500 font-mono mt-1">
                                            Actor: {ev.actorHospitalName} [{ev.actorRole}] · Resource: {ev.resourceId}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
