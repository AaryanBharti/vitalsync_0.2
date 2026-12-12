'use client';
import { useEffect, useState, useCallback, useRef } from 'react';
import { ReferralRecord } from '@/data/mockData';
import { StorageMode } from '@/lib/referralStore';

export interface Notification {
    id: string;
    type: 'new_referral' | 'status_update' | 'critical_alert' | 'bed_update';
    title: string;
    message: string;
    timestamp: Date;
    urgency: 'critical' | 'high' | 'moderate';
    referralId?: string;
    patientData?: Record<string, unknown>;
}

export type ConnectionState = 'connected' | 'degraded' | 'offline';

const OUTBOX_KEY = 'vitalsync_offline_outbox_v1';
const BROADCAST_NAME = 'vitalsync_sync_channel';

export function useRealtime() {
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [liveReferrals, setLiveReferrals] = useState<ReferralRecord[]>([]);
    const [connectionState, setConnectionState] = useState<ConnectionState>('degraded');
    const [storageMode, setStorageMode] = useState<StorageMode | 'unknown'>('unknown');
    const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
    const [syncError, setSyncError] = useState<string | null>(null);
    const [newAlert, setNewAlert] = useState<Notification | null>(null);
    const [simulateOffline, setSimulateOffline] = useState(false);
    const [queuedCount, setQueuedCount] = useState(0);

    const lastSeenHashRef = useRef<string>('');
    const failureCountRef = useRef<number>(0);

    const readOutbox = useCallback((): Array<Record<string, unknown>> => {
        if (typeof window === 'undefined') return [];
        try {
            const raw = window.localStorage.getItem(OUTBOX_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }, []);

    const writeOutbox = useCallback((items: Array<Record<string, unknown>>) => {
        if (typeof window === 'undefined') return;
        try {
            window.localStorage.setItem(OUTBOX_KEY, JSON.stringify(items));
            setQueuedCount(items.length);
        } catch {
            // ignore storage quota errors
        }
    }, []);

    const flushOutbox = useCallback(async () => {
        if (simulateOffline) return;
        const queued = readOutbox();
        if (queued.length === 0) return;

        const remaining: Array<Record<string, unknown>> = [];
        for (const item of queued) {
            try {
                const res = await fetch('/api/sync/referrals', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(item),
                });
                if (!res.ok && res.status >= 500) {
                    remaining.push(item);
                }
            } catch {
                remaining.push(item);
            }
        }
        writeOutbox(remaining);
    }, [readOutbox, writeOutbox, simulateOffline]);

    const fetchReferrals = useCallback(async () => {
        if (simulateOffline) {
            setConnectionState('offline');
            setSyncError('Offline simulation active — outgoing referrals are queued locally.');
            return;
        }

        try {
            await flushOutbox();

            const res = await fetch('/api/sync/referrals', { cache: 'no-store' });
            if (res.status === 401) {
                setConnectionState('degraded');
                setLiveReferrals([]);
                setNotifications([]);
                setSyncError('Sign in at /login to sync facility referrals.');
                return;
            }
            if (!res.ok) {
                throw new Error(`HTTP ${res.status}`);
            }
            const data = await res.json();
            const list: ReferralRecord[] = Array.isArray(data.referrals) ? data.referrals : [];

            failureCountRef.current = 0;
            setConnectionState('connected');
            setStorageMode(data.storageMode || 'local-fallback');
            setLastSyncAt(data.serverTime || new Date().toISOString());
            setSyncError(null);
            setLiveReferrals(list);

            const mapped: Notification[] = list.map((ref) => ({
                id: `${ref.id}_${ref.status}`,
                type: ref.status === 'pending' ? 'new_referral' : 'status_update',
                title:
                    ref.status === 'pending'
                        ? `NEW REFERRAL · ${ref.toHospital}`
                        : `REFERRAL ${ref.status.toUpperCase()} · ${ref.toHospital}`,
                message: `${ref.patientName || ref.patientId} (${ref.fromHospital} → ${ref.toHospital}) · ${ref.condition}`,
                timestamp: new Date(ref.initiatedAt),
                urgency: ref.urgency || 'high',
                referralId: ref.id,
                patientData: ref.fullPatientData,
            }));

            setNotifications(mapped.slice(0, 20));

            if (mapped.length > 0) {
                const latestKey = mapped[0].id;
                if (lastSeenHashRef.current && lastSeenHashRef.current !== latestKey) {
                    setNewAlert(mapped[0]);
                    setTimeout(() => setNewAlert(null), 5000);
                }
                lastSeenHashRef.current = latestKey;
            }
        } catch (err) {
            failureCountRef.current += 1;
            const msg = err instanceof Error ? err.message : 'Sync unreachable';
            setSyncError(msg);
            setConnectionState(failureCountRef.current >= 2 ? 'offline' : 'degraded');
        }
    }, [flushOutbox, simulateOffline]);

    const notifyBroadcast = useCallback(() => {
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
            try {
                const ch = new BroadcastChannel(BROADCAST_NAME);
                ch.postMessage({ type: 'refresh', at: Date.now() });
                ch.close();
            } catch {
                // ignore
            }
        }
    }, []);

    const queueOrSendReferral = useCallback(
        async (
            payload: Record<string, unknown>
        ): Promise<{ ok: boolean; queued?: boolean; status?: number; error?: string; data?: Record<string, unknown> }> => {
            if (simulateOffline) {
                const next = [...readOutbox(), payload];
                writeOutbox(next);
                return { ok: true, queued: true };
            }

            try {
                const res = await fetch('/api/sync/referrals', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                });
                const data = await res.json().catch(() => ({}));
                if (res.ok) {
                    notifyBroadcast();
                    await fetchReferrals();
                    return { ok: true, queued: false, status: res.status, data };
                }
                if (res.status >= 500) {
                    const next = [...readOutbox(), payload];
                    writeOutbox(next);
                    return { ok: true, queued: true, status: res.status };
                }
                return {
                    ok: false,
                    status: res.status,
                    error: data.error || `Request failed (${res.status})`,
                    data,
                };
            } catch {
                const next = [...readOutbox(), payload];
                writeOutbox(next);
                setConnectionState('offline');
                return { ok: true, queued: true };
            }
        },
        [fetchReferrals, notifyBroadcast, readOutbox, simulateOffline, writeOutbox]
    );

    useEffect(() => {
        setQueuedCount(readOutbox().length);
        fetchReferrals();

        const intervalMs = connectionState === 'offline' ? 10000 : 3000;
        const pollInterval = setInterval(fetchReferrals, intervalMs);

        let channel: BroadcastChannel | null = null;
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
            try {
                channel = new BroadcastChannel(BROADCAST_NAME);
                channel.onmessage = () => {
                    fetchReferrals();
                };
            } catch {
                channel = null;
            }
        }

        return () => {
            clearInterval(pollInterval);
            if (channel) channel.close();
        };
    }, [connectionState, fetchReferrals, readOutbox]);

    return {
        notifications,
        liveReferrals,
        connectionState,
        isConnected: connectionState === 'connected',
        storageMode,
        lastSyncAt,
        syncError,
        newAlert,
        queuedCount,
        simulateOffline,
        setSimulateOffline,
        queueOrSendReferral,
        notifyBroadcast,
        refreshNow: fetchReferrals,
    };
}
