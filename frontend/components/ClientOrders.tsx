'use client';

import { useState, useEffect } from 'react';
import { Plus, ExternalLink, Upload, FileVideo, Clock, CheckCircle, Loader2, ChevronDown, ChevronUp, Trash2, X } from 'lucide-react';
import api from '@/lib/api';

interface Order {
    id: string;
    title: string;
    description?: string;
    externalLink?: string;
    status: string;
    createdAt: string;
    client: { id: string; name: string; role: string };
    rawFile?: { id: string; fileName: string } | null;
}

const STATUS_BADGE: Record<string, string> = {
    pending: 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20',
    in_progress: 'bg-blue-500/10 text-blue-400 border border-blue-500/20',
    delivered: 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20',
    approved: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
};

const STATUS_LABEL: Record<string, string> = {
    pending: 'Pending', in_progress: 'In Progress', delivered: 'Delivered', approved: 'Approved',
};

interface ClientOrdersProps {
    projectId: string;
    userRole: string;
    userId: string;
    onOrderCreated?: () => void;
}

export default function ClientOrders({ projectId, userRole, userId, onOrderCreated }: ClientOrdersProps) {
    const [orders, setOrders] = useState<Order[]>([]);
    const [loading, setLoading] = useState(true);
    const [showNew, setShowNew] = useState(false);
    const [expanded, setExpanded] = useState<string | null>(null);

    // New order form
    const [newTitle, setNewTitle] = useState('');
    const [newDesc, setNewDesc] = useState('');
    const [newLink, setNewLink] = useState('');
    const [saving, setSaving] = useState(false);
    const [linkError, setLinkError] = useState('');

    const fetchOrders = async () => {
        try {
            const res = await api.get(`/projects/${projectId}/orders`);
            setOrders(res.data.orders || []);
        } catch { /* ignore */ } finally { setLoading(false); }
    };

    useEffect(() => { fetchOrders(); }, [projectId]);

    const validateLink = (url: string): boolean => {
        if (!url) return true;
        const drivePatterns = [
            /drive\.google\.com/,
            /dropbox\.com/,
            /onedrive\.live\.com/,
            /1drv\.ms/,
            /docs\.google\.com/,
        ];
        try {
            new URL(url);
            return drivePatterns.some(p => p.test(url)) || url.startsWith('https://');
        } catch { return false; }
    };

    const handleCreate = async () => {
        if (!newTitle.trim()) return;
        if (newLink && !validateLink(newLink)) {
            setLinkError('Please enter a valid Google Drive, Dropbox, or HTTPS link.');
            return;
        }
        setSaving(true);
        try {
            await api.post(`/projects/${projectId}/orders`, {
                title: newTitle.trim(),
                description: newDesc.trim() || undefined,
                externalLink: newLink.trim() || undefined,
            });
            setNewTitle(''); setNewDesc(''); setNewLink(''); setLinkError('');
            setShowNew(false);
            await fetchOrders();
            onOrderCreated?.();
        } catch { /* ignore */ } finally { setSaving(false); }
    };

    const updateStatus = async (orderId: string, status: string) => {
        try {
            await api.patch(`/projects/${projectId}/orders/${orderId}`, { status });
            await fetchOrders();
        } catch { /* ignore */ }
    };

    const canCreate = userRole === 'client' || userRole === 'owner';
    const canUpdateStatus = userRole === 'owner' || userRole === 'editor';

    return (
        <div className="space-y-3">
            {/* Header */}
            <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'rgba(255,255,255,0.35)' }}>
                    Client Orders
                </span>
                {canCreate && (
                    <button
                        onClick={() => setShowNew(v => !v)}
                        className="flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-lg transition-all"
                        style={{
                            color: showNew ? '#22d3ee' : 'rgba(255,255,255,0.5)',
                            background: showNew ? 'rgba(34,211,238,0.08)' : 'rgba(255,255,255,0.04)',
                            border: `1px solid ${showNew ? 'rgba(34,211,238,0.2)' : 'rgba(255,255,255,0.07)'}`,
                        }}
                    >
                        {showNew ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                        {showNew ? 'Cancel' : 'New Order'}
                    </button>
                )}
            </div>

            {/* New Order Form */}
            {showNew && (
                <div className="rounded-xl p-4 space-y-3" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
                    <input
                        placeholder="Video title *"
                        value={newTitle}
                        onChange={e => setNewTitle(e.target.value)}
                        className="w-full bg-transparent border border-white/[0.08] rounded-xl px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/40 transition-all"
                    />
                    <textarea
                        placeholder="Description (optional)"
                        value={newDesc}
                        onChange={e => setNewDesc(e.target.value)}
                        rows={2}
                        className="w-full bg-transparent border border-white/[0.08] rounded-xl px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/40 transition-all resize-none"
                    />
                    <div>
                        <div className="flex items-center gap-1.5 mb-1">
                            <ExternalLink className="w-3 h-3 text-slate-500" />
                            <span className="text-[11px] text-slate-500">Google Drive, Dropbox, or media link</span>
                        </div>
                        <input
                            placeholder="https://drive.google.com/..."
                            value={newLink}
                            onChange={e => { setNewLink(e.target.value); setLinkError(''); }}
                            className="w-full bg-transparent border border-white/[0.08] rounded-xl px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/40 transition-all"
                        />
                        {linkError && <p className="text-[10px] text-red-400 mt-1">{linkError}</p>}
                    </div>
                    <button
                        onClick={handleCreate} disabled={!newTitle.trim() || saving}
                        className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition-all disabled:opacity-40"
                        style={{ background: 'rgba(34,211,238,0.15)', color: '#22d3ee', border: '1px solid rgba(34,211,238,0.2)' }}
                    >
                        {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                        {saving ? 'Creating...' : 'Create Order'}
                    </button>
                </div>
            )}

            {/* Orders List */}
            {loading ? (
                <div className="flex items-center justify-center py-4">
                    <Loader2 className="w-4 h-4 text-slate-500 animate-spin" />
                </div>
            ) : orders.length === 0 ? (
                <div className="text-center py-6">
                    <FileVideo className="w-8 h-8 text-slate-700 mx-auto mb-2" />
                    <p className="text-[11px] text-slate-600">No orders yet</p>
                    {canCreate && <p className="text-[10px] text-slate-700 mt-1">Create a "New Order" above to get started</p>}
                </div>
            ) : (
                <div className="space-y-2">
                    {orders.map(order => (
                        <div key={order.id} className="rounded-xl overflow-hidden transition-all" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                            <button
                                onClick={() => setExpanded(expanded === order.id ? null : order.id)}
                                className="w-full flex items-center gap-3 px-4 py-3 text-left"
                            >
                                <div className="flex-1 min-w-0">
                                    <div className="text-sm font-medium text-slate-200 truncate">{order.title}</div>
                                    <div className="flex items-center gap-2 mt-0.5">
                                        <Clock className="w-2.5 h-2.5 text-slate-600" />
                                        <span className="text-[10px] text-slate-600">{new Date(order.createdAt).toLocaleDateString()}</span>
                                        <span className="text-slate-700">·</span>
                                        <span className="text-[10px] text-slate-600">{order.client.name}</span>
                                    </div>
                                </div>
                                <span className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-semibold ${STATUS_BADGE[order.status] || STATUS_BADGE.pending}`}>
                                    {STATUS_LABEL[order.status] || order.status}
                                </span>
                                {expanded === order.id ? <ChevronUp className="w-3.5 h-3.5 text-slate-500 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
                            </button>

                            {expanded === order.id && (
                                <div className="px-4 pb-3 space-y-2.5" style={{ borderTop: '1px solid rgba(255,255,255,0.04)' }}>
                                    {order.description && <p className="text-xs text-slate-400 pt-2">{order.description}</p>}
                                    {order.externalLink && (
                                        <a href={order.externalLink} target="_blank" rel="noopener noreferrer"
                                            className="flex items-center gap-1.5 text-[11px] text-cyan-400 hover:text-cyan-300 transition-colors">
                                            <ExternalLink className="w-3 h-3" />
                                            View Raw Files
                                        </a>
                                    )}
                                    {order.rawFile && (
                                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                                            <Upload className="w-3 h-3" />
                                            {order.rawFile.fileName}
                                        </div>
                                    )}
                                    {/* Status actions for owner/editor */}
                                    {canUpdateStatus && (
                                        <div className="flex gap-1.5 flex-wrap pt-1">
                                            {['pending', 'in_progress', 'delivered', 'approved'].map(s => (
                                                <button key={s} onClick={() => updateStatus(order.id, s)}
                                                    className={`px-2 py-1 rounded-lg text-[10px] font-medium transition-all ${order.status === s ? STATUS_BADGE[s] : 'text-slate-500 hover:text-slate-300 border border-white/5 hover:border-white/10'}`}>
                                                    {STATUS_LABEL[s]}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
