'use client';
import { useEffect, useRef, useState } from 'react';
import { Navigation, LocateFixed, ExternalLink } from 'lucide-react';

interface AmbulanceTrackerProps {
    referralId?: string;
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

export default function AmbulanceTracker({
    referralId,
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
    const [gpsMode, setGpsMode] = useState<'SIMULATED_DEMO_GPS' | 'LIVE_DEVICE_GPS' | 'LAST_KNOWN_GPS'>('SIMULATED_DEMO_GPS');
    const [deviceCoords, setDeviceCoords] = useState<{ lat: number; lng: number; updatedAt: string } | null>(null);
    const [gpsError, setGpsError] = useState<string | null>(null);
    const animRef = useRef<NodeJS.Timeout | null>(null);

    const effectiveProgress =
        status === 'arrived' ? 100 : status === 'pending' || status === 'rejected' ? 0 : animProgress;

    const simLat = fromLat + (toLat - fromLat) * (effectiveProgress / 100);
    const simLng = fromLng + (toLng - fromLng) * (effectiveProgress / 100);

    const activeLat = deviceCoords ? deviceCoords.lat : simLat;
    const activeLng = deviceCoords ? deviceCoords.lng : simLng;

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
        }, 150);
        return () => {
            if (animRef.current) clearInterval(animRef.current);
        };
    }, [fromLat, fromLng, toLat, toLng, status, progress]);

    useEffect(() => {
        if (!referralId) return;
        fetch(`/api/sync/gps?referralId=${encodeURIComponent(referralId)}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
                if (d?.ping) {
                    setDeviceCoords({
                        lat: d.ping.lat,
                        lng: d.ping.lng,
                        updatedAt: d.ping.recordedAt,
                    });
                    setGpsMode(d.ping.source === 'device-gps' ? 'LAST_KNOWN_GPS' : 'SIMULATED_DEMO_GPS');
                }
            })
            .catch(() => {});
    }, [referralId]);

    const handleShareDeviceGps = () => {
        setGpsError(null);
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
            setGpsError('Browser geolocation is not supported on this device.');
            return;
        }
        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                const lat = pos.coords.latitude;
                const lng = pos.coords.longitude;
                setDeviceCoords({ lat, lng, updatedAt: new Date().toISOString() });
                setGpsMode('LIVE_DEVICE_GPS');
                if (referralId) {
                    await fetch('/api/sync/gps', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            referralId,
                            lat,
                            lng,
                            speedKmh: pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : undefined,
                            source: 'device-gps',
                        }),
                    }).catch(() => {});
                }
            },
            (err) => {
                setGpsError(err.message || 'Location permission denied.');
            },
            { enableHighAccuracy: true, timeout: 8000 }
        );
    };

    const pad = 0.03;
    const minLng = Math.min(fromLng, toLng, activeLng) - pad;
    const maxLng = Math.max(fromLng, toLng, activeLng) + pad;
    const minLat = Math.min(fromLat, toLat, activeLat) - pad;
    const maxLat = Math.max(fromLat, toLat, activeLat) + pad;
    const osmEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${minLng.toFixed(5)}%2C${minLat.toFixed(5)}%2C${maxLng.toFixed(5)}%2C${maxLat.toFixed(5)}&layer=mapnik&marker=${activeLat.toFixed(5)}%2C${activeLng.toFixed(5)}`;
    const osmLinkUrl = `https://www.openstreetmap.org/?mlat=${activeLat.toFixed(5)}&mlon=${activeLng.toFixed(5)}#map=13/${activeLat.toFixed(5)}/${activeLng.toFixed(5)}`;

    return (
        <div className="glass-card p-4 relative overflow-hidden border border-slate-200">
            <div className="flex flex-wrap items-center gap-2 mb-3">
                <Navigation size={14} className="text-teal-600" />
                <span className="text-xs font-bold text-slate-800 uppercase tracking-widest">
                    Ambulance Map (OpenStreetMap)
                </span>
                <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                        gpsMode === 'LIVE_DEVICE_GPS'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            : gpsMode === 'LAST_KNOWN_GPS'
                            ? 'bg-blue-100 text-blue-800 border-blue-200'
                            : 'bg-amber-100 text-amber-800 border-amber-200'
                    }`}
                >
                    {gpsMode.replace(/_/g, ' ')}
                </span>
                <div className="ml-auto flex items-center gap-2">
                    <button
                        type="button"
                        onClick={handleShareDeviceGps}
                        className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 hover:bg-teal-100 flex items-center gap-1"
                    >
                        <LocateFixed size={12} />
                        Use Device GPS
                    </button>
                    <a
                        href={osmLinkUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] font-semibold text-slate-600 hover:text-teal-700 flex items-center gap-1"
                    >
                        OSM <ExternalLink size={11} />
                    </a>
                </div>
            </div>

            {gpsError && (
                <div className="mb-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5">
                    GPS Notice: {gpsError}
                </div>
            )}

            <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                <iframe
                    title="OpenStreetMap Ambulance Tracker"
                    src={osmEmbedUrl}
                    className="w-full h-64 border-0"
                    loading="lazy"
                />
            </div>

            <div className="flex flex-wrap justify-between gap-2 mt-3 text-xs text-slate-600">
                <span>
                    Route: <strong className="text-slate-800">{fromName} → {toName}</strong>
                </span>
                <span className="font-mono">
                    Coords: {activeLat.toFixed(4)}, {activeLng.toFixed(4)}
                </span>
                <span>
                    Est. Remaining:{' '}
                    <strong className="text-amber-700">
                        {Math.max(0, Math.round((1 - effectiveProgress / 100) * etaMinutes))} min
                    </strong>
                </span>
            </div>
        </div>
    );
}
