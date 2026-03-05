'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';
import { Bell, Plus, CheckCheck, Sun, Moon } from 'lucide-react';
import Link from 'next/link';
import api from '@/lib/api';
import { AppNotification } from '@/lib/types';
import { io, Socket } from 'socket.io-client';

const PAGE_TITLES: Record<string, string> = {
    '/dashboard': 'Dashboard',
    '/projects': 'Projects',
    '/projects/new': 'New Project',
    '/settings': 'Settings',
    '/meetings': 'Meetings',
    '/pricing': 'Pricing',
};

const NOTIF_ICONS: Record<string, string> = {
    order_created: 'bg-cyan-400',
    order_accepted: 'bg-emerald-400',
    order_declined: 'bg-red-400',
    order_assigned: 'bg-blue-400',
    status_changed: 'bg-teal-400',
    payment_update: 'bg-amber-400',
    revision: 'bg-violet-400',
    revision_requested: 'bg-orange-400',
    export_submitted: 'bg-violet-400',
    export_approved_for_client: 'bg-emerald-400',
    export_changes_requested: 'bg-orange-400',
    export_client_approved: 'bg-emerald-500',
    invite: 'bg-cyan-400',
    meeting: 'bg-orange-400',
};

const NOTIF_TITLES: Record<string, string> = {
    order_created: 'New Order',
    order_accepted: 'Order Accepted',
    order_declined: 'Order Declined',
    order_assigned: 'Order Assigned',
    status_changed: 'Status Updated',
    payment_update: 'Payment Updated',
    revision: 'Revision',
    revision_requested: 'Revision Requested',
    export_submitted: 'Export Submitted',
    export_approved_for_client: 'Export Ready for Review',
    export_changes_requested: 'Changes Requested',
    export_client_approved: 'Export Approved',
    invite: 'Studio Invite',
    meeting: 'Meeting',
};

function formatRelative(dateStr: string) {
    const diff = (Date.now() - new Date(dateStr).getTime()) / 1000;
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
}

export default function Topbar() {
    const pathname = usePathname();
    const router = useRouter();
    const { user } = useAuth();
    const { theme, toggleTheme } = useTheme();
    const [notifs, setNotifs] = useState<AppNotification[]>([]);
    const [showPanel, setShowPanel] = useState(false);
    const panelRef = useRef<HTMLDivElement>(null);
    const socketRef = useRef<Socket | null>(null);

    const title =
        Object.entries(PAGE_TITLES).find(([key]) => pathname === key || pathname.startsWith(key + '/'))?.[1] ||
        'EditFlow OS';

    const unread = notifs.filter(n => !n.isRead).length;

    const fetchNotifs = useCallback(async () => {
        try {
            const res = await api.get('/notifications');
            setNotifs(res.data.notifications || []);
        } catch { /* ignore */ }
    }, []);

    useEffect(() => { fetchNotifs(); }, [fetchNotifs]);

    // Real-time socket for notification:new
    useEffect(() => {
        if (!user) return;
        const token = typeof window !== 'undefined' ? localStorage.getItem('editflow_token') : '';
        if (!token) return;
        const base = process.env.NEXT_PUBLIC_API_URL?.replace('/api', '') || 'http://localhost:5000';
        const sock = io(base, { auth: { token }, transports: ['websocket'] });
        socketRef.current = sock;
        sock.emit('join:user', user.id);
        sock.on('notification:new', (notif: AppNotification) => {
            setNotifs(prev => [notif, ...prev].slice(0, 30));
        });
        return () => { sock.disconnect(); };
    }, [user]);

    // Close panel on outside click
    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
                setShowPanel(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const markRead = async (notif: AppNotification) => {
        if (!notif.isRead) {
            await api.patch(`/notifications/${notif.id}/read`).catch(() => { });
            setNotifs(prev => prev.map(n => n.id === notif.id ? { ...n, isRead: true } : n));
        }
        if (notif.link) {
            setShowPanel(false);
            router.push(notif.link);
        }
    };

    const markAllRead = async () => {
        await api.patch('/notifications/read-all').catch(() => { });
        setNotifs(prev => prev.map(n => ({ ...n, isRead: true })));
    };

    return (
        <header className="h-16 bg-slate-900/80 backdrop-blur-md border-b border-slate-800 flex items-center justify-between px-6 sticky top-0 z-20">
            <div>
                <h1 className="text-lg font-semibold text-white">{title}</h1>
            </div>

            <div className="flex items-center gap-3">
                {/* New Project — only on non-project-detail pages */}
                {!pathname.match(/^\/projects\/[^/]+/) && (
                    <Link href="/projects/new" className="btn-primary py-2">
                        <Plus className="w-4 h-4" />
                        New Project
                    </Link>
                )}

                {/* Theme Toggle */}
                <button
                    onClick={toggleTheme}
                    title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                    className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-800 border border-slate-700 text-slate-400 hover:text-yellow-400 hover:border-yellow-500/40 transition-all"
                >
                    {theme === 'dark'
                        ? <Sun className="w-4 h-4" />
                        : <Moon className="w-4 h-4" />}
                </button>
                <div ref={panelRef} className="relative">
                    <button
                        onClick={() => setShowPanel(v => !v)}
                        className="relative w-9 h-9 flex items-center justify-center rounded-xl bg-slate-800 border border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-600 transition-all"
                    >
                        <Bell className="w-4 h-4" />
                        {unread > 0 && (
                            <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-[16px] h-4 px-0.5 rounded-full bg-red-500 text-[9px] font-bold text-white shadow-sm">
                                {unread > 9 ? '9+' : unread}
                            </span>
                        )}
                    </button>

                    {/* Notification Dropdown */}
                    {showPanel && (
                        <div className="absolute right-0 top-12 w-80 bg-[#0D1420] border border-white/[0.07] rounded-2xl shadow-2xl overflow-hidden z-50">
                            {/* Header */}
                            <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
                                <span className="text-xs font-semibold text-slate-300">Notifications</span>
                                {unread > 0 && (
                                    <button onClick={markAllRead}
                                        className="flex items-center gap-1 text-[10px] text-slate-500 hover:text-cyan-400 transition-colors">
                                        <CheckCheck className="w-3 h-3" /> Mark all read
                                    </button>
                                )}
                            </div>

                            {/* List */}
                            <div className="max-h-80 overflow-y-auto">
                                {notifs.length === 0 ? (
                                    <div className="py-8 text-center">
                                        <Bell className="w-6 h-6 mx-auto mb-2 text-slate-700" />
                                        <p className="text-xs text-slate-600">No notifications yet</p>
                                    </div>
                                ) : notifs.map(n => (
                                    <button key={n.id} onClick={() => markRead(n)}
                                        className={`w-full flex items-start gap-3 px-4 py-3 text-left transition-colors border-b border-white/[0.03] last:border-0 ${n.isRead ? 'hover:bg-white/[0.02]' : 'bg-white/[0.025] hover:bg-white/[0.04]'}`}>
                                        {/* Color dot */}
                                        <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${NOTIF_ICONS[n.type] || 'bg-slate-500'}`} />
                                        <div className="flex-1 min-w-0">
                                            {NOTIF_TITLES[n.type] && (
                                                <p className={`text-[10px] font-semibold mb-0.5 ${n.isRead ? 'text-slate-600' : 'text-slate-300'}`}>
                                                    {NOTIF_TITLES[n.type]}
                                                </p>
                                            )}
                                            <p className={`text-[11px] leading-relaxed ${n.isRead ? 'text-slate-500' : 'text-slate-300'}`}>
                                                {n.message}
                                            </p>
                                            <p className="text-[9px] text-slate-600 mt-0.5">{formatRelative(n.createdAt)}</p>
                                        </div>
                                        {!n.isRead && <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* User avatar */}
                {user && (
                    <div className="flex items-center gap-2 pl-2 border-l border-slate-700">
                        {user.avatarUrl ? (
                            <img src={user.avatarUrl} alt={user.name}
                                className="w-8 h-8 rounded-lg object-cover border border-white/10" />
                        ) : (
                            <div className="w-8 h-8 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-lg flex items-center justify-center text-xs font-bold text-white">
                                {user.name.charAt(0).toUpperCase()}
                            </div>
                        )}
                        <Link href="/settings" className="text-sm text-slate-300 font-medium hidden sm:block hover:text-white transition-colors">
                            {user.name.split(' ')[0]}
                        </Link>
                    </div>
                )}
            </div>
        </header>
    );
}
