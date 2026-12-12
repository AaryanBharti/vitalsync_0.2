'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Activity, ArrowRight, Building2, Shield, LogOut, KeyRound, AlertCircle } from 'lucide-react';

interface SessionInfo {
    hospitalId: string;
    hospitalName: string;
    role: 'sender' | 'receiver' | 'admin';
    unitLabel: string;
}

const DEMO_CREDENTIAL_PRESETS = [
    {
        hospitalId: 'h6',
        label: 'Sir Ganga Ram Hospital (Sender)',
        passcode: 'sender-alpha-2026',
        role: 'sender',
    },
    {
        hospitalId: 'h1',
        label: 'Apollo Advanced Trauma (Sender)',
        passcode: 'apollo-sender-2026',
        role: 'sender',
    },
    {
        hospitalId: 'h3',
        label: 'AIIMS Neuro Excellence (Receiver)',
        passcode: 'receiver-trauma-2026',
        role: 'receiver',
    },
    {
        hospitalId: 'h2',
        label: 'Fortis Heart Institute (Receiver)',
        passcode: 'fortis-cardiac-2026',
        role: 'receiver',
    },
    {
        hospitalId: 'h4',
        label: "Rainbow Children's (Receiver)",
        passcode: 'rainbow-picu-2026',
        role: 'receiver',
    },
    {
        hospitalId: 'cmd',
        label: 'Central EMS Command (Admin)',
        passcode: 'ems-command-2026',
        role: 'admin',
    },
];

export default function LoginPage() {
    const router = useRouter();
    const [hospitalId, setHospitalId] = useState('h6');
    const [passcode, setPasscode] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [currentSession, setCurrentSession] = useState<SessionInfo | null>(null);

    useEffect(() => {
        fetch('/api/auth/session')
            .then((r) => r.json())
            .then((d) => {
                if (d.authenticated && d.session) setCurrentSession(d.session);
            })
            .catch(() => {});
    }, []);

    const submitLogin = async (id: string, code: string) => {
        setError(null);
        setLoading(true);
        try {
            const res = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ hospitalId: id, passcode: code }),
            });
            const data = await res.json();
            if (!res.ok) {
                setError(data.error || 'Authentication failed');
                setLoading(false);
                return;
            }
            const role = data.session?.role;
            if (role === 'receiver') {
                router.push('/receiver');
            } else {
                router.push('/dashboard');
            }
        } catch {
            setError('Unable to reach authentication service.');
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = async () => {
        await fetch('/api/auth/logout', { method: 'POST' });
        setCurrentSession(null);
    };

    return (
        <div className="min-h-screen grid-bg flex items-center justify-center p-6">
            <div className="max-w-lg w-full glass-card p-8 border border-slate-200 space-y-6">
                <div className="flex flex-col items-center text-center">
                    <div className="flex items-center gap-2 mb-2">
                        <Activity size={28} className="text-teal-600" />
                        <h1 className="text-2xl font-black text-slate-900">
                            Vital<span className="text-teal-600">Sync</span> Facility Auth
                        </h1>
                    </div>
                    <p className="text-slate-600 text-xs uppercase tracking-widest font-semibold">
                        HMAC-Signed Session · Hospital-Scoped RBAC
                    </p>
                </div>

                {currentSession && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs">
                        <div>
                            <div className="font-bold text-emerald-900">
                                Signed in: {currentSession.hospitalName}
                            </div>
                            <div className="text-emerald-700 font-mono uppercase">
                                Role: {currentSession.role} · {currentSession.unitLabel}
                            </div>
                        </div>
                        <button
                            onClick={handleLogout}
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-800 font-bold flex items-center gap-1 hover:bg-emerald-100"
                        >
                            <LogOut size={12} /> Sign Out
                        </button>
                    </div>
                )}

                {error && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                        <AlertCircle size={14} />
                        <span>{error}</span>
                    </div>
                )}

                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        submitLogin(hospitalId, passcode);
                    }}
                    className="space-y-4"
                >
                    <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                            Facility
                        </label>
                        <select
                            value={hospitalId}
                            onChange={(e) => setHospitalId(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-teal-500"
                        >
                            {DEMO_CREDENTIAL_PRESETS.map((f) => (
                                <option key={f.hospitalId} value={f.hospitalId}>
                                    {f.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                            Facility Passcode
                        </label>
                        <div className="relative">
                            <KeyRound size={15} className="absolute left-3 top-3 text-slate-400" />
                            <input
                                type="password"
                                required
                                placeholder="Enter facility passcode..."
                                value={passcode}
                                onChange={(e) => setPasscode(e.target.value)}
                                className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-teal-500"
                            />
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                    >
                        {loading ? 'Authenticating...' : 'Authenticate & Enter Portal'}
                        <ArrowRight size={16} />
                    </button>
                </form>

                <div className="border-t border-slate-200 pt-4">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                        Quick Demo Facility Sign-In (Issues Real Signed Session Cookie)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {DEMO_CREDENTIAL_PRESETS.map((preset) => (
                            <button
                                key={preset.hospitalId}
                                type="button"
                                onClick={() => {
                                    setHospitalId(preset.hospitalId);
                                    setPasscode(preset.passcode);
                                    submitLogin(preset.hospitalId, preset.passcode);
                                }}
                                className="text-left p-2.5 rounded-xl border border-slate-200 bg-white hover:border-teal-400 hover:bg-teal-50/40 transition-all text-xs flex items-center gap-2"
                            >
                                {preset.role === 'sender' ? (
                                    <Building2 size={14} className="text-blue-600 flex-shrink-0" />
                                ) : (
                                    <Shield size={14} className="text-teal-600 flex-shrink-0" />
                                )}
                                <div className="min-w-0">
                                    <div className="font-bold text-slate-900 truncate">{preset.label}</div>
                                    <div className="font-mono text-[10px] text-slate-500">{preset.hospitalId}</div>
                                </div>
                            </button>
                        ))}
                    </div>
                </div>

                <div className="flex justify-between text-xs text-slate-500 pt-1">
                    <Link href="/" className="hover:text-teal-700">← Back to Overview</Link>
                    <Link href="/dashboard" className="hover:text-teal-700">Open Dashboard (Read-Only if Signed Out) →</Link>
                </div>
            </div>
        </div>
    );
}
