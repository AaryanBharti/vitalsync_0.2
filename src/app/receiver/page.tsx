'use client';
import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Link from 'next/link';
import {
    Activity, AlertTriangle, ArrowLeft, Brain, CheckCircle,
    Shield, Truck, Wifi, WifiOff, Lock, XCircle, FileJson
} from 'lucide-react';
import VitalSigns from '@/components/VitalSigns';
import DicomInspector from '@/components/DicomInspector';
import AmbulanceTracker from '@/components/AmbulanceTracker';
import { DEMO_BANNER_TEXT, MOCK_HOSPITALS, MOCK_PATIENTS, MOCK_REFERRALS, ReferralRecord } from '@/data/mockData';
import { useRealtime } from '@/hooks/useSocket';

interface SessionInfo {
    hospitalId: string;
    hospitalName: string;
    role: 'sender' | 'receiver' | 'admin';
    unitLabel: string;
}

function buildDynamicClinicalBrief(patient: {
    condition: string;
    bloodType?: string;
    allergies?: string[];
    vitals: { hr: number; bp: string; spo2: number; gcs: number };
}) {
    const cond = (patient.condition || '').toLowerCase();
    const alerts: string[] = [];
    if (patient.vitals.gcs < 13) alerts.push(`GCS ${patient.vitals.gcs}/15 — altered mental status / airway precaution`);
    if (patient.vitals.spo2 < 95) alerts.push(`SpO2 ${patient.vitals.spo2}% — supplemental O2 / respiratory support`);
    if (parseInt(patient.vitals.bp, 10) < 95) alerts.push(`BP ${patient.vitals.bp} mmHg — hypotensive, prepare fluid/vasopressor access`);
    if (patient.vitals.hr > 120) alerts.push(`Tachycardia (${patient.vitals.hr} bpm) — continuous telemetry monitoring`);
    alerts.push(`Allergy Flag: ${patient.allergies?.length ? patient.allergies.join(', ') : 'NKDA'}`);

    let actions: string[] = [];
    if (cond.includes('cardiac') || cond.includes('stemi') || cond.includes('mi')) {
        actions = [
            'Activate Cath Lab & Interventional Cardiology consult',
            'Verify 12-lead ECG & serial troponins on arrival',
            'Prepare dual antiplatelet / anticoagulation review (clinician order)',
            `Confirm blood group (${patient.bloodType || 'Unknown'}) type & screen`,
        ];
    } else if (cond.includes('pediatric')) {
        actions = [
            'Alert Pediatric Surgery & PICU attending',
            'Prepare weight-based Broselow resuscitation dosing cart',
            'Confirm pediatric airway & vascular access kit',
            'Family / guardian notification & consent verification',
        ];
    } else if (cond.includes('burn')) {
        actions = [
            'Prepare Burn Unit isolation bay & warming blankets',
            'Verify Parkland formula fluid resuscitation start time',
            'Assess airway for inhalation injury',
        ];
    } else {
        actions = [
            'Neurosurgery / Trauma Surgery bedside evaluation on arrival',
            'Confirm trauma bay & imaging readiness prior to intervention',
            '2 large-bore IVs & cross-match verification',
            'Verify NPO status and repeat primary survey (ABCDE)',
        ];
    }

    return { alerts, actions };
}

export default function ReceiverPage() {
    const {
        liveReferrals,
        connectionState,
        storageMode,
        notifyBroadcast,
        refreshNow,
    } = useRealtime();

    const [session, setSession] = useState<SessionInfo | null>(null);
    const [selectedRefId, setSelectedRefId] = useState<string | null>(null);
    const [currentTime, setCurrentTime] = useState(new Date());
    const [countdown, setCountdown] = useState(480);
    const [readinessChecked, setReadinessChecked] = useState<Record<string, boolean>>({});
    const [rejectionReason, setRejectionReason] = useState('');
    const [showRejectModal, setShowRejectModal] = useState(false);
    const [showFhirModal, setShowFhirModal] = useState(false);
    const [actionBanner, setActionBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const loadSession = useCallback(() => {
        fetch('/api/auth/session')
            .then((r) => r.json())
            .then((d) => setSession(d.authenticated ? d.session : null))
            .catch(() => setSession(null));
    }, []);

    useEffect(() => {
        loadSession();
        const t = setInterval(() => setCurrentTime(new Date()), 1000);
        return () => clearInterval(t);
    }, [loadSession]);

    useEffect(() => {
        if (countdown <= 0) return;
        const t = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
        return () => clearInterval(t);
    }, [countdown]);

    const activeReferral: ReferralRecord =
        liveReferrals.find((r) => r.id === selectedRefId) ||
        liveReferrals[0] ||
        MOCK_REFERRALS[0];

    const rawPatient = (activeReferral.fullPatientData || {}) as Record<string, unknown>;
    const demoFallbackPatient =
        MOCK_PATIENTS.find((p) => p.id === activeReferral.patientId) || MOCK_PATIENTS[0];

    const activePatient = {
        id: activeReferral.patientId,
        name: String(rawPatient.name || activeReferral.patientName || demoFallbackPatient.name),
        age: Number(rawPatient.age ?? demoFallbackPatient.age),
        mrn: String(rawPatient.mrn || activeReferral.patientId || demoFallbackPatient.mrn),
        bloodType: String(rawPatient.bloodType || demoFallbackPatient.bloodType),
        condition: activeReferral.condition || String(rawPatient.condition || demoFallbackPatient.condition),
        severity: activeReferral.urgency || demoFallbackPatient.severity,
        triageLevel: Number(rawPatient.triageLevel ?? (activeReferral.urgency === 'critical' ? 1 : 2)),
        vitals: (rawPatient.vitals as typeof demoFallbackPatient.vitals) || demoFallbackPatient.vitals,
        allergies: Array.isArray(rawPatient.allergies)
            ? (rawPatient.allergies as string[])
            : demoFallbackPatient.allergies,
        currentHospital: activeReferral.fromHospital,
    };

    const brief = buildDynamicClinicalBrief(activePatient);

    const handleStatusUpdate = async (
        nextStatus: 'accepted' | 'rejected' | 'en-route' | 'arrived',
        reason?: string
    ) => {
        if (activeReferral.isDemo) {
            setActionBanner({
                type: 'error',
                text: 'Cannot modify a static DEMO seed fixture. Send a live referral from /dashboard first.',
            });
            return;
        }
        try {
            const res = await fetch(`/api/sync/referrals/${encodeURIComponent(activeReferral.id)}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: nextStatus,
                    ...(reason ? { rejectionReason: reason } : {}),
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                setActionBanner({ type: 'error', text: data.error || `Failed (${res.status})` });
                return;
            }
            setActionBanner({
                type: 'success',
                text: `Referral ${activeReferral.id} updated to "${nextStatus.toUpperCase()}".`,
            });
            setShowRejectModal(false);
            setRejectionReason('');
            notifyBroadcast();
            await refreshNow();
        } catch {
            setActionBanner({ type: 'error', text: 'Network error updating referral.' });
        }
    };

    const readinessItems = [
        { id: 'bay_ready', label: 'Receiving Trauma / Resuscitation Bay Cleared' },
        { id: 'specialist_alerted', label: `On-Duty Specialist Alerted (${activePatient.condition})` },
        { id: 'imaging_ready', label: 'Diagnostic Imaging Slot Reserved' },
        { id: 'blood_verified', label: `Blood Bank Cross-Match Alert (${activePatient.bloodType})` },
        { id: 'allergy_flagged', label: `Allergy Check Verified (${activePatient.allergies.join(', ') || 'NKDA'})` },
        { id: 'bed_reserved', label: 'ICU / Inpatient Bed Reserved' },
    ];

    const toggleCheck = (id: string) => setReadinessChecked((prev) => ({ ...prev, [id]: !prev[id] }));
    const readinessCount = Object.values(readinessChecked).filter(Boolean).length;
    const readinessPct = Math.round((readinessCount / readinessItems.length) * 100);
    const mins = Math.floor(countdown / 60);
    const secs = countdown % 60;

    return (
        <div className="min-h-screen grid-bg">
            <header className="border-b border-slate-200 bg-white sticky top-0 z-50 shadow-sm">
                <div className="px-6 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <Link href="/dashboard" className="flex items-center gap-1 text-slate-600 hover:text-teal-700 text-sm font-bold bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
                            <ArrowLeft size={14} />
                            Sender Dashboard
                        </Link>
                        <div className="flex items-center gap-2">
                            <Activity size={18} className="text-blue-700" />
                            <span className="font-extrabold text-slate-900 text-lg">Vital<span className="text-blue-600">Sync</span></span>
                            <span className="text-[10px] bg-blue-600 text-white px-2 py-0.5 rounded font-black uppercase">
                                Receiver Node
                            </span>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs">
                        {session ? (
                            <span className="px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-800 font-bold">
                                {session.hospitalName} ({session.role.toUpperCase()})
                            </span>
                        ) : (
                            <Link href="/login" className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-800 font-bold flex items-center gap-1">
                                <Lock size={11} /> Sign In as Receiver
                            </Link>
                        )}
                        <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-bold ${
                            connectionState === 'connected' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-red-50 border-red-200 text-red-700'
                        }`}>
                            {connectionState === 'connected' ? <Wifi size={12} /> : <WifiOff size={12} />}
                            <span>{connectionState.toUpperCase()} ({storageMode})</span>
                        </div>
                        <div suppressHydrationWarning className="font-mono text-slate-700 bg-slate-100 border border-slate-200 px-3 py-1.5 rounded-lg font-bold">
                            {currentTime.toLocaleTimeString()}
                        </div>
                    </div>
                </div>
            </header>

            <div className="bg-amber-50 border-b border-amber-200 px-6 py-2 text-xs text-amber-900 flex flex-wrap justify-between gap-2">
                <span>
                    {liveReferrals.length === 0
                        ? `${DEMO_BANNER_TEXT} Showing demo reference case until a live referral is received.`
                        : `Showing ${liveReferrals.length} live persistent referral(s) via ${storageMode}.`}
                </span>
                <span className="font-semibold">Receiving clinician acceptance required prior to dispatch/handoff.</span>
            </div>

            <AnimatePresence>
                {actionBanner && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className={`px-6 py-3 border-b text-sm font-semibold flex items-center justify-between ${
                            actionBanner.type === 'success'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-red-50 border-red-200 text-red-800'
                        }`}
                    >
                        <span>{actionBanner.text}</span>
                        <button onClick={() => setActionBanner(null)} className="text-xs underline">Dismiss</button>
                    </motion.div>
                )}
            </AnimatePresence>

            <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
                {liveReferrals.length > 0 && (
                    <div className="glass-card p-4 border border-slate-200">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                            Live Incoming & Synced Referrals ({liveReferrals.length})
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {liveReferrals.map((ref) => (
                                <button
                                    key={ref.id}
                                    onClick={() => setSelectedRefId(ref.id)}
                                    className={`px-3 py-2 rounded-xl border text-xs text-left transition-all ${
                                        activeReferral.id === ref.id
                                            ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-500/20'
                                            : 'border-slate-200 bg-white hover:border-blue-300'
                                    }`}
                                >
                                    <div className="font-bold text-slate-900">{ref.patientName} → {ref.toHospital}</div>
                                    <div className="font-mono text-[11px] text-slate-600">
                                        {ref.status.toUpperCase()} · {ref.condition}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                <div className="grid md:grid-cols-3 gap-6">
                    <div className="glass-card p-6 border border-slate-200 flex flex-col items-center justify-center text-center">
                        <div className="flex items-center gap-2 mb-2">
                            <Truck size={14} className="text-blue-600" />
                            <span className="text-xs font-bold uppercase tracking-widest text-slate-600">
                                Transfer Countdown & Decision
                            </span>
                        </div>
                        <div className="text-5xl font-black font-mono text-blue-700">
                            {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
                        </div>
                        <div className="text-xs text-slate-600 mt-2">
                            Target: <strong>{activeReferral.toHospital}</strong>
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                            <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                                activeReferral.isDemo ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                            }`}>
                                {activeReferral.isDemo ? 'DEMO FIXTURE' : 'LIVE REFERRAL'}
                            </span>
                            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 uppercase">
                                {activeReferral.status}
                            </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 w-full mt-4">
                            <button
                                onClick={() => handleStatusUpdate('accepted')}
                                className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1"
                            >
                                <CheckCircle size={13} /> Accept
                            </button>
                            <button
                                onClick={() => setShowRejectModal(true)}
                                className="py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center justify-center gap-1"
                            >
                                <XCircle size={13} /> Reject
                            </button>
                            <button
                                onClick={() => handleStatusUpdate('arrived')}
                                className="col-span-2 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                            >
                                Mark Patient Arrived
                            </button>
                        </div>
                    </div>

                    <div className="glass-card p-6 md:col-span-2 border border-slate-200">
                        <div className="flex items-start justify-between mb-4">
                            <div>
                                <div className="text-xs text-red-600 font-bold uppercase tracking-widest mb-1">
                                    Incoming Patient Handoff
                                </div>
                                <h1 className="text-3xl font-black text-slate-900">{activePatient.name}</h1>
                                <div className="text-slate-600 text-sm mt-1">
                                    Age {activePatient.age} · Blood Group: <strong>{activePatient.bloodType}</strong> · MRN:{' '}
                                    <span className="font-mono text-blue-700 font-bold">{activePatient.mrn}</span>
                                </div>
                            </div>
                            <div className="flex flex-col items-end gap-2">
                                <span className={`text-xs font-black px-3 py-1 rounded-full border ${
                                    activePatient.severity === 'critical'
                                        ? 'border-red-300 text-red-700 bg-red-50'
                                        : 'border-orange-300 text-orange-700 bg-orange-50'
                                }`}>
                                    ESI LEVEL {activePatient.triageLevel} — {activePatient.severity.toUpperCase()}
                                </span>
                                {activeReferral.fhirBundle && (
                                    <button
                                        onClick={() => setShowFhirModal(true)}
                                        className="text-xs font-bold px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center gap-1"
                                    >
                                        <FileJson size={12} /> Inspect FHIR Bundle
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-4 text-sm mt-4">
                            <div>
                                <div className="text-slate-500 text-xs font-semibold uppercase">Condition</div>
                                <div className="font-bold text-red-700">{activePatient.condition}</div>
                            </div>
                            <div>
                                <div className="text-slate-500 text-xs font-semibold uppercase">Allergies</div>
                                <div className="font-bold text-amber-700">{activePatient.allergies.join(', ') || 'NKDA'}</div>
                            </div>
                            <div>
                                <div className="text-slate-500 text-xs font-semibold uppercase">From Hospital</div>
                                <div className="font-bold text-slate-800">{activePatient.currentHospital}</div>
                            </div>
                        </div>
                    </div>
                </div>

                {(() => {
                    const fromH = MOCK_HOSPITALS.find((h) => h.name === activeReferral.fromHospital) || { lat: 28.62, lng: 77.19 };
                    const toH = MOCK_HOSPITALS.find((h) => h.name === activeReferral.toHospital) || { lat: 28.5672, lng: 77.21 };
                    return (
                        <AmbulanceTracker
                            referralId={activeReferral.id}
                            fromLat={fromH.lat}
                            fromLng={fromH.lng}
                            toLat={toH.lat}
                            toLng={toH.lng}
                            fromName={activeReferral.fromHospital}
                            toName={activeReferral.toHospital}
                            etaMinutes={activeReferral.eta}
                            status={activeReferral.status}
                        />
                    );
                })()}

                <div className="grid md:grid-cols-2 gap-6">
                    <div className="glass-card p-5 border border-slate-200 space-y-4">
                        <VitalSigns vitals={activePatient.vitals} severity={activePatient.severity} />
                        <DicomInspector patientName={activePatient.name} />
                    </div>

                    <div className="glass-card p-5 border border-slate-200">
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2">
                                <Shield size={14} className="text-teal-700" />
                                <span className="text-xs font-bold text-slate-800 uppercase tracking-widest">
                                    Pre-Arrival Readiness Checklist
                                </span>
                            </div>
                            <div className="text-sm font-black font-mono text-teal-700">{readinessPct}%</div>
                        </div>
                        <div className="w-full bg-slate-200 rounded-full h-2 mb-4">
                            <div
                                className="h-full rounded-full bg-emerald-500 transition-all"
                                style={{ width: `${readinessPct}%` }}
                            />
                        </div>
                        <div className="space-y-2">
                            {readinessItems.map((item) => (
                                <div
                                    key={item.id}
                                    onClick={() => toggleCheck(item.id)}
                                    className={`flex items-center gap-3 p-3 rounded-xl cursor-pointer border transition-all ${
                                        readinessChecked[item.id]
                                            ? 'bg-emerald-50 border-emerald-200'
                                            : 'bg-white border-slate-200 hover:border-teal-400'
                                    }`}
                                >
                                    <div className={`w-5 h-5 rounded border flex items-center justify-center ${
                                        readinessChecked[item.id] ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300'
                                    }`}>
                                        {readinessChecked[item.id] && <CheckCircle size={12} />}
                                    </div>
                                    <span className={`text-sm font-semibold ${readinessChecked[item.id] ? 'text-slate-500 line-through' : 'text-slate-900'}`}>
                                        {item.label}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="glass-card p-6 border border-slate-200">
                    <div className="flex flex-wrap items-center gap-2 mb-4">
                        <Brain size={15} className="text-purple-700" />
                        <span className="text-xs font-bold text-purple-800 uppercase tracking-widest">
                            Assistive Pre-Arrival Clinical Brief
                        </span>
                        <span className="text-[10px] bg-slate-100 border border-slate-200 px-2 py-0.5 rounded font-bold text-slate-600">
                            Rule-Based Protocol Summary · Requires Receiving Clinician Verification
                        </span>
                    </div>
                    <div className="grid md:grid-cols-2 gap-6 text-sm">
                        <div className="bg-red-50/70 p-4 rounded-xl border border-red-200">
                            <h3 className="font-bold text-red-800 mb-2 flex items-center gap-1.5">
                                <AlertTriangle size={14} /> Vital & Allergy Alerts
                            </h3>
                            <ul className="space-y-1.5 text-slate-800">
                                {brief.alerts.map((a) => (
                                    <li key={a}>• {a}</li>
                                ))}
                            </ul>
                        </div>
                        <div className="bg-emerald-50/70 p-4 rounded-xl border border-emerald-200">
                            <h3 className="font-bold text-emerald-800 mb-2 flex items-center gap-1.5">
                                <CheckCircle size={14} /> Suggested Preparation Actions
                            </h3>
                            <ul className="space-y-1.5 text-slate-800">
                                {brief.actions.map((a) => (
                                    <li key={a}>• {a}</li>
                                ))}
                            </ul>
                        </div>
                    </div>
                </div>
            </div>

            {showRejectModal && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-slate-900/50 backdrop-blur-sm">
                    <div className="max-w-md w-full bg-white rounded-2xl p-6 border border-slate-200 shadow-xl space-y-4">
                        <h3 className="text-lg font-black text-slate-900">Reject Incoming Referral</h3>
                        <p className="text-xs text-slate-600">
                            Provide a clinical or capacity reason so the sending facility can re-route immediately.
                        </p>
                        <textarea
                            rows={3}
                            required
                            placeholder="e.g., All neuro ICU beds occupied; operating theater full"
                            className="w-full border border-slate-300 rounded-xl p-3 text-sm"
                            value={rejectionReason}
                            onChange={(e) => setRejectionReason(e.target.value)}
                        />
                        <div className="flex gap-2 justify-end">
                            <button
                                onClick={() => setShowRejectModal(false)}
                                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={() => handleStatusUpdate('rejected', rejectionReason)}
                                disabled={!rejectionReason.trim()}
                                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold disabled:opacity-50"
                            >
                                Confirm Rejection
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showFhirModal && activeReferral.fhirBundle && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-slate-900/50 backdrop-blur-sm">
                    <div className="max-w-2xl w-full bg-white rounded-2xl p-6 border border-slate-200 shadow-xl max-h-[85vh] flex flex-col">
                        <div className="flex justify-between items-center mb-3">
                            <h3 className="text-lg font-black text-slate-900">Synced HL7 FHIR R4 Bundle</h3>
                            <button onClick={() => setShowFhirModal(false)} className="text-xs font-bold underline">Close</button>
                        </div>
                        <pre className="flex-1 overflow-auto bg-slate-900 text-teal-200 p-4 rounded-xl text-xs font-mono">
                            {JSON.stringify(activeReferral.fhirBundle, null, 2)}
                        </pre>
                    </div>
                </div>
            )}
        </div>
    );
}
