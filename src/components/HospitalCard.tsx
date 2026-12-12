'use client';
import { motion } from 'framer-motion';
import { HospitalScore } from '@/lib/algorithms/findOptimalHospital';
import { MapPin, Clock, Star, Zap, BedDouble, AlertCircle, CheckCircle2 } from 'lucide-react';

interface HospitalCardProps {
    data: HospitalScore;
    rank?: number;
    onSelect?: () => void;
}

function ScoreBar({ value, max, color }: { value: number; max: number; color: string }) {
    return (
        <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
            <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, Math.max(0, (value / max) * 100))}%` }}
                transition={{ duration: 0.7, ease: 'easeOut' }}
                className="h-full rounded-full"
                style={{ background: color }}
            />
        </div>
    );
}

export default function HospitalCard({ data, rank, onSelect }: HospitalCardProps) {
    const {
        hospital,
        eligible,
        ineligibilityReasons,
        freshnessMinutes,
        freshnessLabel,
        verificationStatus,
        totalScore,
        breakdown,
        recommendation,
        clinicalNote,
        eta,
    } = data;

    const scoreColor = !eligible
        ? '#dc2626'
        : totalScore >= 75
        ? '#059669'
        : totalScore >= 55
        ? '#d97706'
        : '#ea580c';

    const bedOccupiedPct =
        hospital.totalBeds > 0
            ? Math.round(((hospital.totalBeds - hospital.availableBeds) / hospital.totalBeds) * 100)
            : 100;

    return (
        <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: (rank || 1) * 0.06 }}
            className={`glass-card p-4 transition-all relative overflow-hidden border ${
                eligible ? 'border-emerald-500/30 hover:border-cyan-500/50' : 'border-red-300 bg-red-50/40 opacity-90'
            }`}
        >
            <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-3 min-w-0">
                    {eligible ? (
                        <div className="relative flex-shrink-0">
                            <svg width="50" height="50" className="rotate-[-90deg]">
                                <circle cx="25" cy="25" r="20" fill="none" stroke="#e2e8f0" strokeWidth="4" />
                                <circle
                                    cx="25"
                                    cy="25"
                                    r="20"
                                    fill="none"
                                    stroke={scoreColor}
                                    strokeWidth="4"
                                    strokeDasharray={`${(totalScore / 100) * 125.6} 125.6`}
                                    strokeLinecap="round"
                                />
                            </svg>
                            <div className="absolute inset-0 flex items-center justify-center">
                                <span className="text-xs font-bold font-mono" style={{ color: scoreColor }}>
                                    {Math.round(totalScore)}
                                </span>
                            </div>
                        </div>
                    ) : (
                        <div className="w-11 h-11 rounded-full bg-red-100 border border-red-300 flex items-center justify-center flex-shrink-0">
                            <AlertCircle size={18} className="text-red-600" />
                        </div>
                    )}

                    <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 leading-tight">{hospital.name}</h3>
                        <div className="flex flex-wrap gap-1 mt-1">
                            {eligible && rank ? (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                    ELIGIBLE #{rank}
                                </span>
                            ) : (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700">
                                    EXCLUDED (STAGE 1)
                                </span>
                            )}
                            {hospital.traumaCenter && (
                                <span className="text-[10px] text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded font-semibold">
                                    Trauma Center
                                </span>
                            )}
                            <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                                    freshnessLabel === 'Fresh'
                                        ? 'bg-teal-100 text-teal-800'
                                        : freshnessLabel === 'Aging'
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-red-100 text-red-700'
                                }`}
                            >
                                {freshnessLabel} ({freshnessMinutes}m · {verificationStatus})
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {eligible ? (
                <div className="space-y-1.5 mb-3">
                    <div>
                        <div className="flex justify-between text-xs mb-0.5">
                            <span className="text-slate-600">Specialization</span>
                            <span className="text-teal-700 font-mono">{breakdown.specializationScore}/40</span>
                        </div>
                        <ScoreBar value={breakdown.specializationScore} max={40} color="#0d9488" />
                    </div>
                    <div>
                        <div className="flex justify-between text-xs mb-0.5">
                            <span className="text-slate-600">Distance / ETA</span>
                            <span className="text-indigo-700 font-mono">{breakdown.distanceScore}/30</span>
                        </div>
                        <ScoreBar value={breakdown.distanceScore} max={30} color="#6366f1" />
                    </div>
                    <div>
                        <div className="flex justify-between text-xs mb-0.5">
                            <span className="text-slate-600">Bed & ICU Headroom</span>
                            <span className="text-emerald-700 font-mono">{breakdown.resourceScore}/20</span>
                        </div>
                        <ScoreBar value={breakdown.resourceScore} max={20} color="#10b981" />
                    </div>
                </div>
            ) : (
                <div className="mb-3 p-2.5 rounded-lg bg-red-100/70 border border-red-200 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-red-800">
                        Eligibility Failure Reasons
                    </div>
                    {ineligibilityReasons.map((reason) => (
                        <div key={reason} className="text-xs text-red-700 flex items-start gap-1.5">
                            <span>•</span>
                            <span>{reason}</span>
                        </div>
                    ))}
                </div>
            )}

            <div className="flex flex-wrap gap-3 text-xs text-slate-600 mb-3">
                <div className="flex items-center gap-1">
                    <MapPin size={11} className="text-teal-600" />
                    {hospital.distanceKm} km
                </div>
                <div className="flex items-center gap-1">
                    <Clock size={11} className="text-amber-600" />
                    {eta} min
                </div>
                <div className="flex items-center gap-1">
                    <BedDouble size={11} className="text-emerald-600" />
                    {hospital.availableBeds} beds ({hospital.availableIcuBeds} ICU)
                </div>
                <div className="flex items-center gap-1">
                    <Star size={11} className="text-amber-500" />
                    {hospital.successRate}%
                </div>
            </div>

            <div className="mb-3">
                <div className="flex justify-between text-xs mb-0.5">
                    <span className="text-slate-500">Occupancy</span>
                    <span className="font-mono text-slate-700">{bedOccupiedPct}% occupied</span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                    <div
                        className="h-full rounded-full"
                        style={{
                            width: `${bedOccupiedPct}%`,
                            background: bedOccupiedPct > 85 ? '#dc2626' : bedOccupiedPct > 65 ? '#d97706' : '#059669',
                        }}
                    />
                </div>
            </div>

            <div className="text-xs font-semibold text-slate-800 border-t border-slate-200 pt-2">
                {recommendation}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">{clinicalNote}</div>

            <div className="mt-2 flex flex-wrap gap-1">
                {hospital.specialistsOnDuty.map((s) => (
                    <span key={s} className="text-[11px] bg-teal-50 text-teal-800 border border-teal-200 px-1.5 py-0.5 rounded">
                        {s}
                    </span>
                ))}
            </div>

            {eligible && onSelect && (
                <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={onSelect}
                    className="mt-3 w-full py-2 rounded-xl text-xs font-bold uppercase tracking-wider text-white bg-teal-600 hover:bg-teal-700 flex items-center justify-center gap-1.5 shadow-sm"
                >
                    <Zap size={12} />
                    Initiate Handshake (Sign-off)
                </motion.button>
            )}
            {!eligible && (
                <div className="mt-3 text-[11px] text-slate-500 flex items-center gap-1">
                    <CheckCircle2 size={12} className="text-slate-400" />
                    Use Manual Transfer for documented clinical override.
                </div>
            )}
        </motion.div>
    );
}
