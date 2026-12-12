'use client';
import { useEffect, useRef, useState } from 'react';
import { Navigation } from 'lucide-react';

interface AmbulanceTrackerProps {
    fromLat: number;
    fromLng: number;
    toLat: number;
    toLng: number;
    fromName?: string;
    toName?: string;
    etaMinutes?: number;
    status?: string;
    progress?: number;
}

function latLngToXY(
    lat: number,
    lng: number,
    bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number },
    width: number,
    height: number
) {
    const x = ((lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * width;
    const y = height - ((lat - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * height;
    return { x, y };
}

export default function AmbulanceTracker({
    fromLat,
    fromLng,
    toLat,
    toLng,
    fromName = 'Origin Facility',
    toName = 'Receiving Facility',
    etaMinutes = 15,
    status = 'en-route',
    progress = 0,
}: AmbulanceTrackerProps) {
    const [animProgress, setAnimProgress] = useState(progress);
    const animRef = useRef<NodeJS.Timeout | null>(null);

    const bounds = {
        minLat: Math.min(fromLat, toLat) - 0.05,
        maxLat: Math.max(fromLat, toLat) + 0.05,
        minLng: Math.min(fromLng, toLng) - 0.05,
        maxLng: Math.max(fromLng, toLng) + 0.05,
    };

    const W = 480,
        H = 240;

    const from = latLngToXY(fromLat, fromLng, bounds, W, H);
    const to = latLngToXY(toLat, toLng, bounds, W, H);

    const effectiveProgress = status === 'arrived' ? 100 : status === 'pending' || status === 'rejected' ? 0 : animProgress;
    const ambX = from.x + (to.x - from.x) * (effectiveProgress / 100);
    const ambY = from.y + (to.y - from.y) * (effectiveProgress / 100);

    useEffect(() => {
        if (animRef.current) clearInterval(animRef.current);
        if (status === 'arrived') {
            setAnimProgress(100);
            return;
        }
        if (status === 'pending' || status === 'rejected' || status === 'cancelled') {
            setAnimProgress(0);
            return;
        }

        let p = progress;
        animRef.current = setInterval(() => {
            p = Math.min(p + 0.4, 95);
            setAnimProgress(p);
            if (p >= 95 && animRef.current) clearInterval(animRef.current);
        }, 120);
        return () => {
            if (animRef.current) clearInterval(animRef.current);
        };
    }, [fromLat, fromLng, toLat, toLng, status, progress]);

    return (
        <div className="glass-card p-4 relative overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 mb-3">
                <Navigation size={14} className="text-teal-600" />
                <span className="text-xs font-bold text-slate-800 uppercase tracking-widest">
                    Ambulance Route Preview
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                    SIMULATED GPS INTERPOLATION
                </span>
                <div className="ml-auto text-[11px] font-mono text-slate-600">
                    {fromName} → {toName}
                </div>
            </div>

            <div className="relative rounded-xl overflow-hidden border border-slate-200" style={{ background: '#0f172a' }}>
                <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }}>
                    <defs>
                        <pattern id="grid" width="30" height="30" patternUnits="userSpaceOnUse">
                            <path d="M 30 0 L 0 0 0 30" fill="none" stroke="rgba(45,212,191,0.08)" strokeWidth="1" />
                        </pattern>
                    </defs>
                    <rect width={W} height={H} fill="url(#grid)" />

                    <line
                        x1={from.x}
                        y1={from.y}
                        x2={to.x}
                        y2={to.y}
                        stroke="rgba(56,189,248,0.35)"
                        strokeWidth="2"
                        strokeDasharray="8,6"
                    />

                    <line x1={from.x} y1={from.y} x2={ambX} y2={ambY} stroke="#2dd4bf" strokeWidth="3" />

                    <circle cx={from.x} cy={from.y} r="10" fill="rgba(244,63,94,0.2)" stroke="#f43f5e" strokeWidth="2" />
                    <circle cx={from.x} cy={from.y} r="5" fill="#f43f5e" />
                    <text x={from.x} y={from.y - 14} textAnchor="middle" fill="#fda4af" fontSize="9" fontFamily="monospace">
                        FROM
                    </text>

                    <circle cx={to.x} cy={to.y} r="10" fill="rgba(16,185,129,0.2)" stroke="#10b981" strokeWidth="2" />
                    <circle cx={to.x} cy={to.y} r="5" fill="#10b981" />
                    <text x={to.x} y={to.y - 14} textAnchor="middle" fill="#6ee7b7" fontSize="9" fontFamily="monospace">
                        DEST
                    </text>

                    <g transform={`translate(${ambX}, ${ambY})`}>
                        <circle r="11" fill="rgba(45,212,191,0.2)" stroke="#2dd4bf" strokeWidth="2" />
                        <circle r="7" fill="#2dd4bf" />
                        <text textAnchor="middle" dy="3" fill="#0f172a" fontSize="8" fontWeight="bold" fontFamily="monospace">
                            AMB
                        </text>
                    </g>
                </svg>

                <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-800">
                    <div
                        className="h-full bg-teal-400 transition-all duration-300"
                        style={{ width: `${effectiveProgress}%` }}
                    />
                </div>
            </div>

            <div className="flex justify-between mt-3 text-xs text-slate-600">
                <span>
                    Simulated Progress: <strong className="text-teal-700">{Math.round(effectiveProgress)}%</strong>
                </span>
                <span>
                    Est. Remaining:{' '}
                    <strong className="text-amber-700">
                        {Math.max(0, Math.round((1 - effectiveProgress / 100) * etaMinutes))} min
                    </strong>
                </span>
                <span>
                    Status: <strong className="uppercase text-slate-800">{status}</strong>
                </span>
            </div>
        </div>
    );
}
