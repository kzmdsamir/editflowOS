'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import api from '@/lib/api';
import { Order, OrderStatus } from '@/lib/types';
import {
    Plus, ChevronDown, ChevronUp, CheckCircle, XCircle, Clock,
    Package, Upload, Link as LinkIcon, Loader2, RefreshCw,
    AlertTriangle, Trash2, Film, ExternalLink, ArrowRight,
} from 'lucide-react';
import { io, Socket } from 'socket.io-client';

// ─── Status Config ─────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<OrderStatus, { label: string; color: string; bg: string; border: string; dot: string }> = {
    pending: { label: 'Pending', color: 'text-amber-400', bg: 'rgba(245,158,11,0.1)', border: 'rgba(245,158,11,0.2)', dot: 'bg-amber-400' },
    accepted: { label: 'Accepted', color: 'text-cyan-400', bg: 'rgba(6,182,212,0.1)', border: 'rgba(6,182,212,0.2)', dot: 'bg-cyan-400' },
    working: { label: 'Working', color: 'text-blue-400', bg: 'rgba(59,130,246,0.1)', border: 'rgba(59,130,246,0.2)', dot: 'bg-blue-400 animate-pulse' },
    in_review: { label: 'In Review', color: 'text-violet-400', bg: 'rgba(139,92,246,0.1)', border: 'rgba(139,92,246,0.2)', dot: 'bg-violet-400' },
    delivered: { label: 'Delivered', color: 'text-emerald-400', bg: 'rgba(52,211,153,0.08)', border: 'rgba(52,211,153,0.18)', dot: 'bg-emerald-400' },
    completed: { label: 'Completed', color: 'text-emerald-300', bg: 'rgba(52,211,153,0.12)', border: 'rgba(52,211,153,0.22)', dot: 'bg-emerald-300' },
    archived: { label: 'Archived', color: 'text-slate-500', bg: 'rgba(100,116,139,0.08)', border: 'rgba(100,116,139,0.15)', dot: 'bg-slate-500' },
    declined: { label: 'Declined', color: 'text-red-400', bg: 'rgba(248,113,113,0.1)', border: 'rgba(248,113,113,0.2)', dot: 'bg-red-400' },
};

const STEPPER_STAGES: { key: OrderStatus; short: string }[] = [
    { key: 'pending', short: 'Pending' },
    { key: 'accepted', short: 'Accepted' },
    { key: 'working', short: 'Working' },
    { key: 'in_review', short: 'Review' },
    { key: 'delivered', short: 'Delivered' },
    { key: 'completed', short: 'Done' },
];

const STAGE_ORDER: OrderStatus[] = ['pending', 'accepted', 'working', 'in_review', 'delivered', 'completed', 'archived', 'declined'];

function StatusBadge({ status }: { status: OrderStatus }) {
    const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.pending;
    return (
        <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider whitespace-nowrap"
            style={{ background: cfg.bg, border: `1px solid ${cfg.border}`, color: cfg.color }}>
            <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
            {cfg.label}
        </span>
    );
}

function StatusStepper({ status }: { status: OrderStatus }) {
    if (status === 'declined' || status === 'archived') return null;
    const currentIdx = STEPPER_STAGES.findIndex(s => s.key === status);
    return (
        <div className="flex items-center gap-0 overflow-x-auto pb-1 mt-2">
            {STEPPER_STAGES.map((stage, idx) => {
                const isPast = idx < currentIdx;
                const isCurrent = idx === currentIdx;
                return (
                    <div key={stage.key} className="flex items-center gap-0 shrink-0">
                        <div className={`flex items-center justify-center w-4 h-4 rounded-full text-[8px] font-bold transition-all ${isCurrent ? 'bg-cyan-500 text-slate-900 shadow-[0_0_8px_rgba(6,182,212,0.5)]' :
                                isPast ? 'bg-white/20 text-white' :
                                    'bg-white/5 text-slate-600'
                            }`}>
                            {isPast ? '✓' : idx + 1}
                        </div>
                        <span className={`ml-0.5 text-[8px] font-medium ${isCurrent ? 'text-cyan-400' : isPast ? 'text-slate-400' : 'text-slate-600'}`}>
                            {stage.short}
                        </span>
                        {idx < STEPPER_STAGES.length - 1 && (
                            <div className={`w-3 h-px mx-1 ${isPast ? 'bg-white/20' : 'bg-white/5'}`} />
                        )}
                    </div>
                );
            })}
        </div>
    );
}

// ─── New Order Modal ────────────────────────────────────────────────────────────

function NewOrderModal({ projectId, onCreated, onClose }: {
    projectId: string;
    onCreated: (order: Order) => void;
    onClose: () => void;
}) {
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [externalLink, setExternalLink] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim()) { setError('Title is required'); return; }
        setSubmitting(true); setError('');
        try {
            const res = await api.post(`/projects/${projectId}/orders`, {
                title: title.trim(),
                description: description.trim() || undefined,
                externalLink: externalLink.trim() || undefined,
            });
            onCreated(res.data.order);
        } catch (err: any) {
            setError(err.response?.data?.error || 'Failed to create order');
        } finally { setSubmitting(false); }
    };

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm" onClick={onClose}>
            <div className="w-full max-w-md bg-[#0E1521] border border-white/10 rounded-2xl shadow-2xl overflow-hidden"
                onClick={e => e.stopPropagation()}>
                <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06]">
                    <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-xl bg-cyan-500/10 flex items-center justify-center">
                            <Package className="w-3.5 h-3.5 text-cyan-400" />
                        </div>
                        <h3 className="font-semibold text-white text-sm">New Video Order</h3>
                    </div>
                    <button onClick={onClose} className="p-1 text-slate-500 hover:text-white transition-colors">✕</button>
                </div>
                <form onSubmit={handleSubmit} className="p-5 space-y-4">
                    {error && (
                        <div className="flex items-center gap-2 bg-red-400/8 border border-red-400/15 rounded-xl px-3 py-2.5 text-red-400 text-xs">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />{error}
                        </div>
                    )}
                    <div>
                        <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Order Title *</label>
                        <input type="text" required value={title} onChange={e => setTitle(e.target.value)}
                            placeholder="e.g. Product Launch Video"
                            className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:border-cyan-500/40 focus:outline-none transition-all" />
                    </div>
                    <div>
                        <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Description</label>
                        <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3}
                            placeholder="Style notes, references, what to edit, key timecodes..."
                            className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:border-cyan-500/40 focus:outline-none transition-all resize-none" />
                    </div>
                    <div>
                        <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Drive / Dropbox Link (optional)</label>
                        <input type="url" value={externalLink} onChange={e => setExternalLink(e.target.value)}
                            placeholder="https://drive.google.com/..."
                            className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:border-cyan-500/40 focus:outline-none transition-all" />
                    </div>
                    <div className="flex gap-2.5 pt-1">
                        <button type="button" onClick={onClose}
                            className="flex-1 px-4 py-2.5 rounded-xl text-sm font-medium text-slate-400 hover:text-slate-200 hover:bg-white/5 transition-all">
                            Cancel
                        </button>
                        <button type="submit" disabled={submitting}
                            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 active:scale-95 text-slate-900 font-semibold text-sm transition-all disabled:opacity-50">
                            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                            Create Order
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

// ─── Decline Modal ──────────────────────────────────────────────────────────────

function DeclineModal({ orderId, projectId, onDeclined, onClose }: {
    orderId: string; projectId: string;
    onDeclined: (order: Order) => void; onClose: () => void;
}) {
    const [reason, setReason] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const handleDecline = async () => {
        setSubmitting(true);
        try {
            const res = await api.post(`/projects/${projectId}/orders/${orderId}/decline`, { reason });
            onDeclined(res.data.order);
        } catch { /* ignore */ } finally { setSubmitting(false); }
    };

    return (
        <div className="fixed inset-0 z-[210] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm" onClick={onClose}>
            <div className="w-full max-w-sm bg-[#0E1521] border border-red-500/20 rounded-2xl shadow-2xl overflow-hidden"
                onClick={e => e.stopPropagation()}>
                <div className="px-5 py-4 border-b border-white/[0.06] flex items-center gap-2.5">
                    <XCircle className="w-4 h-4 text-red-400" />
                    <h3 className="font-semibold text-white text-sm">Decline Order</h3>
                </div>
                <div className="p-5 space-y-4">
                    <p className="text-slate-400 text-xs">Optionally provide a reason that will be visible to the client.</p>
                    <textarea value={reason} onChange={e => setReason(e.target.value)} rows={3}
                        placeholder="e.g. Scope too large, missing brief, out of service area..."
                        className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:border-red-500/30 focus:outline-none transition-all resize-none" />
                    <div className="flex gap-2.5">
                        <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl text-sm font-medium text-slate-400 hover:bg-white/5 transition-all">Cancel</button>
                        <button onClick={handleDecline} disabled={submitting}
                            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-500 hover:bg-red-400 active:scale-95 text-white font-semibold text-sm transition-all disabled:opacity-50">
                            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <XCircle className="w-4 h-4" />}
                            Decline
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

// ─── Order Card ─────────────────────────────────────────────────────────────────

function OrderCard({ order, userRole, userId, projectId, onUpdate }: {
    order: Order; userRole: string; userId: string;
    projectId: string; onUpdate: (order: Order) => void;
}) {
    const [expanded, setExpanded] = useState(false);
    const [showDeclineModal, setShowDeclineModal] = useState(false);
    const [accepting, setAccepting] = useState(false);
    const [updatingStatus, setUpdatingStatus] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState('');
    const [linkInput, setLinkInput] = useState('');
    const [addingLink, setAddingLink] = useState(false);

    const cfg = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;
    const isOwner = userRole === 'owner';
    const isClient = userRole === 'client';
    const isCreator = order.clientId === userId;

    const handleAccept = async () => {
        setAccepting(true);
        try {
            const res = await api.post(`/projects/${projectId}/orders/${order.id}/accept`);
            onUpdate(res.data.order);
        } catch { /* ignore */ } finally { setAccepting(false); }
    };

    const handleStatusChange = async (newStatus: OrderStatus) => {
        setUpdatingStatus(true);
        try {
            const res = await api.patch(`/projects/${projectId}/orders/${order.id}`, { status: newStatus });
            onUpdate(res.data.order);
        } catch { /* ignore */ } finally { setUpdatingStatus(false); }
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]; if (!file) return;
        setUploading(true); setUploadError('');
        const fd = new FormData();
        fd.append('file', file);
        fd.append('fileType', 'raw');
        fd.append('orderId', order.id);
        try {
            await api.post(`/files/${projectId}/upload`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
            // Refresh order
            const res = await api.get(`/projects/${projectId}/orders`);
            const updated = res.data.orders.find((o: Order) => o.id === order.id);
            if (updated) onUpdate(updated);
        } catch (err: any) {
            setUploadError(err.response?.data?.error || 'Upload failed');
        } finally { setUploading(false); if (fileInputRef.current) fileInputRef.current.value = ''; }
    };

    const rawFiles = (order.files || []).filter(f => f.fileType === 'raw');
    const deliveredFiles = (order.files || []).filter(f => f.fileType === 'final');

    return (
        <>
            <div className="rounded-xl border transition-all duration-200"
                style={{ background: 'rgba(255,255,255,0.015)', borderColor: expanded ? cfg.border : 'rgba(255,255,255,0.07)' }}>
                {/* Card Header */}
                <button
                    onClick={() => setExpanded(!expanded)}
                    className="w-full flex items-start gap-3 px-3 py-3 text-left transition-all hover:bg-white/[0.02] rounded-xl">
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-slate-200 truncate">{order.title}</span>
                            <StatusBadge status={order.status} />
                        </div>
                        {order.description && (
                            <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-1">{order.description}</p>
                        )}
                        <StatusStepper status={order.status} />
                    </div>
                    {expanded ? <ChevronUp className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />}
                </button>

                {/* Expanded Body */}
                {expanded && (
                    <div className="px-3 pb-3 space-y-3 border-t border-white/[0.05] pt-3">

                        {/* Decline Reason */}
                        {order.status === 'declined' && order.declineReason && (
                            <div className="bg-red-400/5 border border-red-400/15 rounded-xl px-3 py-2.5">
                                <p className="text-[10px] font-semibold text-red-400 uppercase tracking-wider mb-1">Declined — Reason</p>
                                <p className="text-xs text-slate-300">{order.declineReason}</p>
                            </div>
                        )}

                        {/* Owner Accept/Decline Actions */}
                        {isOwner && order.status === 'pending' && (
                            <div className="flex gap-2">
                                <button onClick={handleAccept} disabled={accepting}
                                    className="flex-1 flex items-center justify-center gap-1.5 h-8 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-900 font-bold text-xs transition-all disabled:opacity-50">
                                    {accepting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
                                    Accept Order
                                </button>
                                <button onClick={() => setShowDeclineModal(true)}
                                    className="flex-1 flex items-center justify-center gap-1.5 h-8 rounded-xl bg-white/5 border border-red-400/20 hover:bg-red-400/8 text-red-400 font-semibold text-xs transition-all active:scale-95">
                                    <XCircle className="w-3.5 h-3.5" /> Decline
                                </button>
                            </div>
                        )}

                        {/* Owner Status Advancement */}
                        {isOwner && ['accepted', 'working', 'in_review', 'delivered'].includes(order.status) && (
                            <div>
                                <p className="text-[9px] font-semibold text-slate-600 uppercase tracking-wider mb-1.5">Advance Status</p>
                                <div className="flex flex-wrap gap-1.5">
                                    {(['working', 'in_review', 'delivered', 'completed'] as OrderStatus[])
                                        .filter(s => STAGE_ORDER.indexOf(s) > STAGE_ORDER.indexOf(order.status))
                                        .slice(0, 3)
                                        .map(s => (
                                            <button key={s} onClick={() => handleStatusChange(s)} disabled={updatingStatus}
                                                className="flex items-center gap-1 h-6 px-2.5 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-all active:scale-95 disabled:opacity-40"
                                                style={{ background: STATUS_CONFIG[s].bg, border: `1px solid ${STATUS_CONFIG[s].border}`, color: STATUS_CONFIG[s].color }}>
                                                <ArrowRight className="w-2.5 h-2.5" />{STATUS_CONFIG[s].label}
                                            </button>
                                        ))}
                                </div>
                            </div>
                        )}

                        {/* External Drive Link */}
                        {order.externalLink && (
                            <div className="flex items-center gap-2 bg-white/[0.03] border border-white/[0.07] rounded-xl px-3 py-2">
                                <LinkIcon className="w-3 h-3 text-cyan-400 shrink-0" />
                                <a href={order.externalLink} target="_blank" rel="noopener noreferrer"
                                    className="text-[10px] text-cyan-400 hover:text-cyan-300 hover:underline truncate flex-1">
                                    View Raw Files
                                </a>
                                <ExternalLink className="w-2.5 h-2.5 text-slate-600 shrink-0" />
                            </div>
                        )}

                        {/* Raw Files Section */}
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <p className="text-[9px] font-semibold text-slate-600 uppercase tracking-wider">Raw Files ({rawFiles.length})</p>
                                {(isClient && isCreator || isOwner) && !['completed', 'archived', 'declined'].includes(order.status) && (
                                    <button onClick={() => fileInputRef.current?.click()} disabled={uploading}
                                        className="flex items-center gap-1 h-5 px-2 rounded-md text-[9px] font-semibold text-cyan-400 bg-cyan-400/8 border border-cyan-400/15 hover:bg-cyan-400/15 transition-all active:scale-95 disabled:opacity-40">
                                        {uploading ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Upload className="w-2.5 h-2.5" />}
                                        Upload
                                    </button>
                                )}
                            </div>
                            <input ref={fileInputRef} type="file" className="hidden"
                                onChange={handleFileUpload}
                                accept="video/*,image/*,.zip,.pdf" />
                            {uploadError && <p className="text-[9px] text-red-400 mb-1">{uploadError}</p>}
                            {rawFiles.length === 0 ? (
                                <p className="text-[10px] text-slate-600 italic px-1">No raw files yet.</p>
                            ) : (
                                <div className="space-y-1">
                                    {rawFiles.map(f => (
                                        <div key={f.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-white/[0.02] border border-white/5">
                                            <Film className="w-3 h-3 text-blue-400 shrink-0" />
                                            <span className="text-[10px] text-slate-300 truncate flex-1">{f.fileName}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Approved Deliverables Section */}
                        {deliveredFiles.length > 0 && (
                            <div>
                                <p className="text-[9px] font-semibold text-emerald-500/70 uppercase tracking-wider mb-1.5">Approved Deliverables ({deliveredFiles.length})</p>
                                <div className="space-y-1">
                                    {deliveredFiles.map(f => (
                                        <div key={f.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-emerald-400/[0.04] border border-emerald-400/10">
                                            <CheckCircle className="w-3 h-3 text-emerald-400 shrink-0" />
                                            <span className="text-[10px] text-slate-300 truncate flex-1">{f.fileName}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {showDeclineModal && (
                <DeclineModal orderId={order.id} projectId={projectId}
                    onDeclined={o => { onUpdate(o); setShowDeclineModal(false); }}
                    onClose={() => setShowDeclineModal(false)} />
            )}
        </>
    );
}

// ─── Main Component ─────────────────────────────────────────────────────────────

export default function ClientOrders({
    projectId, userRole, userId,
}: { projectId: string; userRole: string; userId: string }) {
    const [orders, setOrders] = useState<Order[]>([]);
    const [loading, setLoading] = useState(true);
    const [showNewOrder, setShowNewOrder] = useState(false);
    const socketRef = useRef<Socket | null>(null);

    const fetchOrders = useCallback(async () => {
        try {
            const res = await api.get(`/projects/${projectId}/orders`);
            setOrders(res.data.orders || []);
        } catch { /* ignore */ } finally { setLoading(false); }
    }, [projectId]);

    useEffect(() => { fetchOrders(); }, [fetchOrders]);

    // Real-time socket events for order updates
    useEffect(() => {
        const token = typeof window !== 'undefined' ? localStorage.getItem('editflow_token') : '';
        if (!token) return;
        const base = process.env.NEXT_PUBLIC_API_URL?.replace('/api', '') || 'http://localhost:5000';
        const sock = io(base, { auth: { token }, transports: ['websocket'] });
        socketRef.current = sock;

        sock.emit('join:project', projectId);

        const handleOrderUpdate = (data: { order: Order }) => {
            setOrders(prev => {
                const idx = prev.findIndex(o => o.id === data.order.id);
                if (idx >= 0) {
                    const next = [...prev];
                    next[idx] = data.order;
                    return next;
                }
                return [data.order, ...prev];
            });
        };

        sock.on('order:created', handleOrderUpdate);
        sock.on('order:accepted', handleOrderUpdate);
        sock.on('order:status_updated', handleOrderUpdate);

        return () => { sock.disconnect(); };
    }, [projectId]);

    const handleOrderUpdate = (updated: Order) => {
        setOrders(prev => prev.map(o => o.id === updated.id ? updated : o));
    };

    const pendingCount = orders.filter(o => o.status === 'pending').length;

    return (
        <>
            <div className="space-y-2">
                {/* Header Row */}
                <div className="flex items-center justify-between px-0.5">
                    <div className="flex items-center gap-1.5">
                        {pendingCount > 0 && userRole === 'owner' && (
                            <span className="flex items-center justify-center w-4 h-4 rounded-full bg-amber-400 text-slate-900 text-[9px] font-bold">
                                {pendingCount}
                            </span>
                        )}
                    </div>
                    {(userRole === 'client' || userRole === 'owner') && (
                        <button onClick={() => setShowNewOrder(true)}
                            className="flex items-center gap-1 h-5 px-2 rounded-md text-[9px] font-semibold text-cyan-400 bg-cyan-400/8 border border-cyan-400/15 hover:bg-cyan-400/15 transition-all active:scale-95">
                            <Plus className="w-2.5 h-2.5" /> New Order
                        </button>
                    )}
                </div>

                {/* Order List */}
                {loading ? (
                    <div className="flex items-center justify-center py-6">
                        <Loader2 className="w-4 h-4 animate-spin text-slate-500" />
                    </div>
                ) : orders.length === 0 ? (
                    <div className="text-center py-5">
                        <Package className="w-6 h-6 mx-auto mb-1.5 text-slate-700" />
                        <p className="text-[10px] text-slate-600">No orders yet.</p>
                        {userRole === 'client' && (
                            <p className="text-[9px] text-slate-700 mt-0.5">Create your first video order above.</p>
                        )}
                    </div>
                ) : (
                    <div className="space-y-2">
                        {orders.map(order => (
                            <OrderCard key={order.id} order={order}
                                userRole={userRole} userId={userId}
                                projectId={projectId} onUpdate={handleOrderUpdate} />
                        ))}
                    </div>
                )}
            </div>

            {showNewOrder && (
                <NewOrderModal projectId={projectId}
                    onCreated={order => { setOrders(prev => [order, ...prev]); setShowNewOrder(false); }}
                    onClose={() => setShowNewOrder(false)} />
            )}
        </>
    );
}
