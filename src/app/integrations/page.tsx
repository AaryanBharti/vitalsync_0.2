'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, ArrowLeft, RefreshCw, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';

interface ProviderHealth {
    providerId: string;
    name: string;
    category: string;
    configured: boolean;
    status: 'connected' | 'degraded' | 'unconfigured' | 'error';
    latencyMs: number | null;
    lastCheckedAt: string;
    message: string;
    requiresApproval?: boolean;
}

export default function IntegrationsPage() {
    const [providers, setProviders] = useState<ProviderHealth[]>([]);
    const [storageMode, setStorageMode] = useState<string>('checking');
    const [checkedAt, setCheckedAt] = useState<string>('');
    const [loading, setLoading] = useState(true);

    const runCheck = async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/integrations/health', { cache: 'no-store' });
            const data = await res.json();
            setProviders(data.providers || []);
            setStorageMode(data.storageMode || 'unknown');
            setCheckedAt(data.checkedAt || '');
        } catch {
            setProviders([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        runCheck();
    }, []);

    return (
        <div className="min-h-screen grid-bg">
            <header className="border-b border-slate-200 bg-white sticky top-0 z-50 shadow-sm">
                <div className="max-w-6xl mx-auto px-6 py-3 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <Link href="/dashboard" className="flex items-center gap-1 text-slate-600 hover:text-teal-700 text-sm font-medium">
                            <ArrowLeft size={14} /> Dashboard
                        </Link>
                        <div className="w-px h-4 bg-slate-200" />
                        <div className="flex items-center gap-2">
                            <Activity size={18} className="text-teal-600" />
                            <span className="font-extrabold text-slate-900">VitalSync Integration Health</span>
                        </div>
                    </div>
                    <button
                        onClick={runCheck}
                        disabled={loading}
                        className="px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-bold flex items-center gap-1.5 hover:bg-teal-700 disabled:opacity-50"
                    >
                        <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                        Test Connections
                    </button>
                </div>
            </header>

            <main className="max-w-6xl mx-auto px-6 py-8 space-y-6">
                <div className="glass-card p-4 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                        <strong>Persistence Mode:</strong>{' '}
                        <span className="font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-800">{storageMode}</span>
                    </div>
                    <div className="text-slate-500 font-mono">
                        {checkedAt ? `Last checked: ${new Date(checkedAt).toLocaleString()}` : 'Checking...'}
                    </div>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                    {providers.map((p) => (
                        <div key={p.providerId} className="glass-card p-5 border border-slate-200 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <h2 className="text-sm font-bold text-slate-900">{p.name}</h2>
                                    <div className="text-[11px] font-mono text-slate-500">{p.providerId} · {p.category}</div>
                                </div>
                                <span
                                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
                                        p.status === 'connected'
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : p.status === 'unconfigured'
                                            ? 'bg-amber-100 text-amber-800'
                                            : 'bg-red-100 text-red-700'
                                    }`}
                                >
                                    {p.status === 'connected' ? (
                                        <CheckCircle2 size={12} />
                                    ) : p.status === 'unconfigured' ? (
                                        <AlertTriangle size={12} />
                                    ) : (
                                        <XCircle size={12} />
                                    )}
                                    {p.status.toUpperCase()}
                                </span>
                            </div>

                            <p className="text-xs text-slate-700">{p.message}</p>

                            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100 font-mono">
                                <span>Configured: {p.configured ? 'YES' : 'NO'}</span>
                                <span>Latency: {p.latencyMs !== null ? `${p.latencyMs} ms` : 'N/A'}</span>
                            </div>
                        </div>
                    ))}
                </div>
            </main>
        </div>
    );
}
