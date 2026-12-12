'use client';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, Wifi, WifiOff, AlertTriangle, X } from 'lucide-react';
import { useRealtime } from '@/hooks/useSocket';
import { useState } from 'react';

function timeAgo(date: Date) {
    const seconds = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 1000));
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    return `${Math.floor(minutes / 60)}h ago`;
}

export default function EmergencySidebar() {
    const {
        notifications,
        connectionState,
        storageMode,
        queuedCount,
        newAlert,
        syncError,
    } = useRealtime();
    const [dismissed, setDismissed] = useState<string[]>([]);

    const urgencyColors = {
        critical: { border: 'border-red-500', bg: 'bg-red-500/10', text: 'text-red-500', dot: 'bg-red-500' },
        high: { border: 'border-orange-500', bg: 'bg-orange-500/10', text: 'text-orange-600', dot: 'bg-orange-500' },
        moderate: { border: 'border-cyan-500', bg: 'bg-cyan-500/10', text: 'text-cyan-700', dot: 'bg-cyan-500' },
    };

    return (
        <div className="flex flex-col h-full">
            <div className="p-4 border-b border-cyan-500/20">
                <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                        <Bell size={16} className="text-cyan-600" />
                        <span className="text-sm font-semibold text-slate-800 uppercase tracking-widest">
                            Live Referral Feed
                        </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        {connectionState === 'connected' ? (
                            <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-600">
                                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                <Wifi size={12} />
                            </div>
                        ) : connectionState === 'degraded' ? (
                            <div className="flex items-center gap-1 text-[10px] font-bold text-amber-600">
                                <AlertTriangle size={12} />
                            </div>
                        ) : (
                            <div className="flex items-center gap-1 text-[10px] font-bold text-red-600">
                                <WifiOff size={12} />
                            </div>
                        )}
                    </div>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>{notifications.length} persistent events</span>
                    <span className="font-mono uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                        {storageMode}
                    </span>
                </div>
                {queuedCount > 0 && (
                    <div className="mt-2 text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                        {queuedCount} queued in offline outbox
                    </div>
                )}
                {syncError && (
                    <div className="mt-2 text-[11px] text-red-600 bg-red-50 border border-red-200 rounded-lg px-2 py-1">
                        Sync error: {syncError}
                    </div>
                )}
            </div>

            <AnimatePresence>
                {newAlert && !dismissed.includes(newAlert.id) && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="m-3 rounded-xl overflow-hidden"
                    >
                        <div className="border border-red-400 bg-red-50 rounded-xl p-3 relative">
                            <button
                                onClick={() => setDismissed((p) => [...p, newAlert.id])}
                                className="absolute top-2 right-2 text-slate-500 hover:text-slate-900"
                            >
                                <X size={12} />
                            </button>
                            <div className="flex items-start gap-2">
                                <div className="w-2 h-2 rounded-full bg-red-500 mt-1.5 animate-pulse flex-shrink-0" />
                                <div>
                                    <p className="text-xs font-bold text-red-700">{newAlert.title}</p>
                                    <p className="text-xs text-slate-700 mt-0.5">{newAlert.message}</p>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {notifications.length === 0 ? (
                    <div className="text-xs text-slate-500 text-center py-8 px-3 border border-dashed border-slate-200 rounded-xl">
                        No live persistent referrals recorded yet. Initiate a handshake from the dashboard to sync across tabs.
                    </div>
                ) : (
                    notifications.map((notif, i) => {
                        const colors = urgencyColors[notif.urgency] || urgencyColors.high;
                        return (
                            <motion.div
                                key={notif.id}
                                initial={{ opacity: 0, x: -20 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: i * 0.04 }}
                                className={`rounded-xl p-3 border ${colors.border} ${colors.bg} transition-all`}
                            >
                                <div className="flex items-start gap-2">
                                    <div className={`w-2 h-2 rounded-full ${colors.dot} mt-1.5 flex-shrink-0`} />
                                    <div className="min-w-0">
                                        <p className={`text-xs font-semibold ${colors.text} leading-tight`}>{notif.title}</p>
                                        <p className="text-xs text-slate-600 mt-0.5 leading-tight">{notif.message}</p>
                                        <p className="text-[11px] text-slate-500 mt-1">{timeAgo(notif.timestamp)}</p>
                                    </div>
                                </div>
                            </motion.div>
                        );
                    })
                )}
            </div>

            <div className="p-3 border-t border-cyan-500/10">
                <div className="text-[11px] text-slate-500 text-center">
                    REST HTTP Polling (3s) + BroadcastChannel
                </div>
            </div>
        </div>
    );
}
