'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import api from '@/lib/api';
import { Order, OrderStatus } from '@/lib/types';
import {
    Plus, ChevronDown, ChevronUp, CheckCircle, XCircle, Clock,
    Package, Upload, Link as LinkIcon, Loader2, RefreshCw,
    AlertTriangle, Film, ExternalLink, ArrowRight, User, UserPlus,
    Play, Eye, Download,
} from 'lucide-react';
import { io, Socket } from 'socket.io-client';

// ─── Status Config ──────────────────────────────────────────────────────────────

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

function formatBytes(b: string | number) {
    const n = Number(b);
    if (n < 1024) return `${n}B`;
    if (n < 1048576) return `${(n / 1024).toFixed(1)}KB`;
    if (n < 1073741824) return `${(n / 1048576).toFixed(1)}MB`;
    return `${(n / 1073741824).toFixed(2)}GB`;
}

function formatRelative(dateStr: string) {
    const d = new Date(dateStr);
    const diff = (Date.now() - d.getTime()) / 1000;
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
}

// ─── Small Reusables ───────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: OrderStatus }) {
    const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.pending;
    return (
        <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider whitespace-nowrap"
            style={{ background: cfg.bg, border: `1px solid ${cfg.border}`, color: cfg.color }}>
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cfg.dot}`} />
            {cfg.label}
        </span>
    );
}

function StatusStepper({ status }: { status: OrderStatus }) {
    if (status === 'declined' || status === 'archived') return null;
    const currentIdx = STEPPER_STAGES.findIndex(s => s.key === status);
    return (
        <div className="flex items-center gap-0 overflow-x-auto pb-1 mt-2 scrollbar-none">
            {STEPPER_STAGES.map((stage, idx) => {
                const isPast = idx < currentIdx;
                const isCurrent = idx === currentIdx;
                return (
                    <div key={stage.key} className="flex items-center gap-0 shrink-0">
                        <div className={`flex items-center justify-center w-4 h-4 rounded-full text-[8px] font-bold transition-all ${isCurrent ? 'bg-cyan-500 text-slate-900 shadow-[0_0_8px_rgba(6,182,212,0.5)]' :
                                isPast ? 'bg-white/20 text-white' : 'bg-white/5 text-slate-600'}`}>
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
                            placeholder="Style notes, references, key timecodes..."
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
                        placeholder="e.g. Scope too large, missing brief..."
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

// ─── Assign Editor Modal ────────────────────────────────────────────────────────

function AssignEditorModal({ projectId, orderId, currentEditorId, onAssigned, onClose }: {
    projectId: string; orderId: string; currentEditorId?: string | null;
    onAssigned: (order: Order) => void; onClose: () => void;
}) {
    const [editors, setEditors] = useState<{ id: string; name: string; email: string }[]>([]);
    const [assigning, setAssigning] = useState(false);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        api.get('/studio/members').then(res => {
            setEditors((res.data.members || []).filter((m: any) => m.role === 'editor'));
        }).catch(() => { }).finally(() => setLoading(false));
    }, []);

    const assign = async (editorId: string | null) => {
        setAssigning(true);
        try {
            const res = await api.post(`/projects/${projectId}/orders/${orderId}/assign-editor`, { editorId });
            onAssigned(res.data.order);
        } catch { /* ignore */ } finally { setAssigning(false); onClose(); }
    };

    return (
        <div className="fixed inset-0 z-[210] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm" onClick={onClose}>
            <div className="w-full max-w-sm bg-[#0E1521] border border-white/10 rounded-2xl shadow-2xl overflow-hidden"
                onClick={e => e.stopPropagation()}>
                <div className="px-5 py-4 border-b border-white/[0.06] flex items-center gap-2.5">
                    <UserPlus className="w-4 h-4 text-cyan-400" />
                    <h3 className="font-semibold text-white text-sm">Assign Editor</h3>
                </div>
                <div className="p-4 space-y-2 max-h-64 overflow-y-auto">
                    {loading ? <Loader2 className="w-4 h-4 animate-spin mx-auto text-slate-500 my-4" /> : editors.length === 0 ? (
                        <p className="text-[11px] text-slate-600 text-center py-4">No editors in studio yet.</p>
                    ) : editors.map(e => (
                        <button key={e.id} onClick={() => assign(e.id)} disabled={assigning}
                            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all group border ${e.id === currentEditorId ? 'border-cyan-500/30 bg-cyan-500/5' : 'border-transparent hover:bg-white/[0.04]'
                                }`}>
                            <div className="w-7 h-7 rounded-full bg-cyan-400/10 flex items-center justify-center text-xs text-cyan-400 font-bold shrink-0">
                                {e.name.charAt(0).toUpperCase()}
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-slate-200 truncate">{e.name}</p>
                                <p className="text-[10px] text-slate-600 truncate">{e.email}</p>
                            </div>
                            {e.id === currentEditorId && <CheckCircle className="w-3.5 h-3.5 text-cyan-400 shrink-0" />}
                        </button>
                    ))}
                </div>
                {currentEditorId && (
                    <div className="px-4 pb-4 pt-1 border-t border-white/[0.05]">
                        <button onClick={() => assign(null)} disabled={assigning}
                            className="w-full flex items-center justify-center h-7 rounded-xl text-[11px] font-medium text-slate-500 hover:text-red-400 hover:bg-red-400/5 border border-white/[0.05] transition-all">
                            Remove assignment
                        </button>
                    </div>
                )}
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
    const [showAssignEditor, setShowAssignEditor] = useState(false);
    const [accepting, setAccepting] = useState(false);
    const [updatingStatus, setUpdatingStatus] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const exportInputRef = useRef<HTMLInputElement>(null);
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState('');

    const cfg = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;
    const isOwner = userRole === 'owner';
    const isEditor = userRole === 'editor';
    const isClient = userRole === 'client';
    const isCreator = order.clientId === userId;

    const rawFiles = (order.files || []).filter(f => f.fileType === 'raw');
    const reviewFiles = (order.files || []).filter(f => f.fileType === 'review' || f.fileType === 'export');
    const finalFiles = (order.files || []).filter(f => f.fileType === 'final');
    const totalFiles = (order.files || []).length;
    const lastActivity = order.updatedAt > order.createdAt ? order.updatedAt : order.createdAt;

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

    const uploadFile = async (file: File, fileType: 'raw' | 'export') => {
        setUploading(true); setUploadError('');
        const fd = new FormData();
        fd.append('file', file);
        fd.append('fileType', fileType);
        fd.append('orderId', order.id);
        try {
            await api.post(`/files/${projectId}/upload`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
            const res = await api.get(`/projects/${projectId}/orders`);
            const updated = res.data.orders.find((o: Order) => o.id === order.id);
            if (updated) onUpdate(updated);
        } catch (err: any) {
            setUploadError(err.response?.data?.error || 'Upload failed');
        } finally {
            setUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
            if (exportInputRef.current) exportInputRef.current.value = '';
        }
    };

    const handleApprove = async (fileId: string) => {
        try {
            await api.patch(`/files/${fileId}`, { fileType: 'final' });
            const res = await api.get(`/projects/${projectId}/orders`);
            const updated = res.data.orders.find((o: Order) => o.id === order.id);
            if (updated) onUpdate(updated);
        } catch { /* ignore */ }
    };

    const getStreamUrl = (fileId: string) => {
        const token = typeof window !== 'undefined' ? localStorage.getItem('editflow_token') : '';
        const base = process.env.NEXT_PUBLIC_API_URL?.replace('/api', '') || '';
        return `${base}/api/files/${fileId}/stream${token ? `?token=${token}` : ''}`;
    };

    return (
        <>
            {/* ── Card ── */}
            <div className="rounded-2xl border transition-all duration-200"
                style={{
                    background: 'rgba(255,255,255,0.015)',
                    borderColor: expanded ? cfg.border : 'rgba(255,255,255,0.07)',
                }}>

                {/* ── Collapsed Header ── */}
                <button onClick={() => setExpanded(!expanded)}
                    className="w-full flex items-start gap-3 px-4 py-3.5 text-left transition-all hover:bg-white/[0.02] rounded-2xl">
                    {/* Status dot */}
                    <span className={`mt-1 w-2 h-2 rounded-full shrink-0 ${cfg.dot}`} />
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-slate-100 truncate">{order.title}</span>
                            <StatusBadge status={order.status} />
                        </div>
                        {/* Meta row: editor chip + file count + time */}
                        <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                            {order.assignedEditor ? (
                                <span className="flex items-center gap-1 text-[10px] text-slate-400">
                                    <div className="w-3.5 h-3.5 rounded-full bg-cyan-400/20 flex items-center justify-center text-[7px] text-cyan-400 font-bold">
                                        {order.assignedEditor.name.charAt(0)}
                                    </div>
                                    {order.assignedEditor.name}
                                </span>
                            ) : isOwner ? (
                                <span className="text-[10px] text-slate-600 italic">No editor assigned</span>
                            ) : null}
                            <span className="text-[10px] text-slate-600">
                                {totalFiles} file{totalFiles !== 1 ? 's' : ''}
                            </span>
                            <span className="text-[10px] text-slate-600">{formatRelative(lastActivity)}</span>
                        </div>
                        <StatusStepper status={order.status} />
                    </div>
                    {expanded
                        ? <ChevronUp className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />
                        : <ChevronDown className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />
                    }
                </button>

                {/* ── Expanded Body ── */}
                {expanded && (
                    <div className="px-4 pb-4 space-y-4 border-t border-white/[0.05] pt-4">

                        {/* Decline Reason */}
                        {order.status === 'declined' && order.declineReason && (
                            <div className="bg-red-400/5 border border-red-400/15 rounded-xl px-3 py-2.5">
                                <p className="text-[10px] font-semibold text-red-400 uppercase tracking-wider mb-1">Declined — Reason</p>
                                <p className="text-xs text-slate-300">{order.declineReason}</p>
                            </div>
                        )}

                        {/* Order description */}
                        {order.description && (
                            <p className="text-xs text-slate-400 leading-relaxed">{order.description}</p>
                        )}

                        {/* External Drive Link */}
                        {order.externalLink && (
                            <a href={order.externalLink} target="_blank" rel="noopener noreferrer"
                                className="flex items-center gap-2 bg-white/[0.03] border border-white/[0.07] rounded-xl px-3 py-2 hover:bg-white/[0.05] transition-colors">
                                <LinkIcon className="w-3 h-3 text-cyan-400 shrink-0" />
                                <span className="text-[11px] text-cyan-400 hover:text-cyan-300 truncate flex-1">View Source Files</span>
                                <ExternalLink className="w-2.5 h-2.5 text-slate-600 shrink-0" />
                            </a>
                        )}

                        {/* ── Owner: Accept / Decline ── */}
                        {isOwner && order.status === 'pending' && (
                            <div className="flex gap-2">
                                <button onClick={handleAccept} disabled={accepting}
                                    className="flex-1 flex items-center justify-center gap-1.5 h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-900 font-bold text-xs transition-all disabled:opacity-50">
                                    {accepting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
                                    Accept Order
                                </button>
                                <button onClick={() => setShowDeclineModal(true)}
                                    className="flex-1 flex items-center justify-center gap-1.5 h-9 rounded-xl bg-white/5 border border-red-400/20 hover:bg-red-400/8 text-red-400 font-semibold text-xs transition-all active:scale-95">
                                    <XCircle className="w-3.5 h-3.5" /> Decline
                                </button>
                            </div>
                        )}

                        {/* ── Owner: Status Advancement ── */}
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

                        {/* ── TEAM Section (Owner only) ── */}
                        {isOwner && (
                            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                                <div className="flex items-center justify-between mb-2">
                                    <p className="text-[9px] font-semibold text-slate-500 uppercase tracking-wider">Editor Assignment</p>
                                    <button onClick={() => setShowAssignEditor(true)}
                                        className="flex items-center gap-1 h-5 px-2 rounded-md text-[9px] font-semibold text-cyan-400 bg-cyan-400/8 border border-cyan-400/15 hover:bg-cyan-400/15 transition-all">
                                        <UserPlus className="w-2.5 h-2.5" />
                                        {order.assignedEditor ? 'Change' : 'Assign'}
                                    </button>
                                </div>
                                {order.assignedEditor ? (
                                    <div className="flex items-center gap-2">
                                        <div className="w-6 h-6 rounded-full bg-cyan-400/15 flex items-center justify-center text-[10px] text-cyan-400 font-bold">
                                            {order.assignedEditor.name.charAt(0).toUpperCase()}
                                        </div>
                                        <span className="text-xs text-slate-300">{order.assignedEditor.name}</span>
                                        <span className="text-[9px] text-slate-600 ml-auto">Editor</span>
                                    </div>
                                ) : (
                                    <p className="text-[10px] text-slate-600 italic">No editor assigned to this order.</p>
                                )}
                            </div>
                        )}

                        {/* ── RAW FILES ── */}
                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <p className="text-[9px] font-semibold text-slate-500 uppercase tracking-wider">
                                    Raw Files <span className="text-slate-600">({rawFiles.length})</span>
                                </p>
                                {(isClient && isCreator || isOwner) && !['completed', 'archived', 'declined'].includes(order.status) && (
                                    <button onClick={() => fileInputRef.current?.click()} disabled={uploading}
                                        className="flex items-center gap-1 h-5 px-2 rounded-md text-[9px] font-semibold text-cyan-400 bg-cyan-400/8 border border-cyan-400/15 hover:bg-cyan-400/15 transition-all disabled:opacity-40">
                                        {uploading ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Upload className="w-2.5 h-2.5" />}
                                        Upload
                                    </button>
                                )}
                            </div>
                            <input ref={fileInputRef} type="file" className="hidden"
                                onChange={e => { const f = e.target.files?.[0]; if (f) uploadFile(f, 'raw'); }}
                                accept="video/*,image/*,.zip,.pdf" />
                            {uploadError && <p className="text-[9px] text-red-400 mb-1">{uploadError}</p>}
                            {rawFiles.length === 0 ? (
                                <p className="text-[10px] text-slate-600 italic px-1">No raw files yet.</p>
                            ) : (
                                <div className="space-y-1">
                                    {rawFiles.map(f => (
                                        <div key={f.id} className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.02] border border-white/[0.05]">
                                            <Film className="w-3 h-3 text-blue-400 shrink-0" />
                                            <span className="text-[11px] text-slate-300 truncate flex-1">{f.fileName}</span>
                                            <span className="text-[9px] text-slate-600 shrink-0">{formatBytes(f.size)}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* ── REVIEW EXPORTS (Editor uploads) ── */}
                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <p className="text-[9px] font-semibold text-slate-500 uppercase tracking-wider">
                                    Review Exports <span className="text-slate-600">({reviewFiles.length})</span>
                                </p>
                                {(isEditor || isOwner) && !['completed', 'archived', 'declined'].includes(order.status) && (
                                    <button onClick={() => exportInputRef.current?.click()} disabled={uploading}
                                        className="flex items-center gap-1 h-5 px-2 rounded-md text-[9px] font-semibold text-violet-400 bg-violet-400/8 border border-violet-400/15 hover:bg-violet-400/15 transition-all disabled:opacity-40">
                                        {uploading ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Upload className="w-2.5 h-2.5" />}
                                        Submit Export
                                    </button>
                                )}
                            </div>
                            <input ref={exportInputRef} type="file" className="hidden"
                                onChange={e => { const f = e.target.files?.[0]; if (f) uploadFile(f, 'export'); }}
                                accept="video/*,.mp4,.mov,.avi,.mkv" />
                            {reviewFiles.length === 0 ? (
                                <p className="text-[10px] text-slate-600 italic px-1">No exports submitted yet.</p>
                            ) : (
                                <div className="space-y-1.5">
                                    {reviewFiles.map(f => (
                                        <div key={f.id} className="rounded-xl bg-violet-400/[0.03] border border-violet-400/10 px-2.5 py-2">
                                            <div className="flex items-center gap-2">
                                                <Play className="w-3 h-3 text-violet-400 shrink-0" />
                                                <span className="text-[11px] text-slate-300 truncate flex-1">{f.fileName}</span>
                                                <span className="text-[9px] text-slate-600 shrink-0">{formatBytes(f.size)}</span>
                                            </div>
                                            {/* Client can approve */}
                                            {(isClient || isOwner) && (
                                                <div className="flex items-center gap-2 mt-2 pl-5">
                                                    <a href={getStreamUrl(f.id)} target="_blank" rel="noopener noreferrer"
                                                        className="flex items-center gap-1 h-5 px-2 rounded-lg text-[9px] font-semibold text-slate-400 hover:text-white bg-white/[0.04] border border-white/[0.07] transition-all">
                                                        <Eye className="w-2.5 h-2.5" />Preview
                                                    </a>
                                                    <button onClick={() => {
                                                        if (confirm(`Approve "${f.fileName}" as final deliverable?`)) {
                                                            handleApprove(f.id);
                                                        }
                                                    }}
                                                        className="flex items-center gap-1 h-5 px-2 rounded-lg text-[9px] font-semibold text-emerald-400 bg-emerald-400/8 border border-emerald-400/15 hover:bg-emerald-400/15 transition-all">
                                                        <CheckCircle className="w-2.5 h-2.5" />Approve
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* ── APPROVED DELIVERABLES ── */}
                        {finalFiles.length > 0 && (
                            <div>
                                <p className="text-[9px] font-semibold text-emerald-500/70 uppercase tracking-wider mb-2">
                                    ✓ Approved Deliverables <span className="text-emerald-600/60">({finalFiles.length})</span>
                                </p>
                                <div className="space-y-1">
                                    {finalFiles.map(f => (
                                        <div key={f.id} className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-emerald-400/[0.04] border border-emerald-400/10">
                                            <CheckCircle className="w-3 h-3 text-emerald-400 shrink-0" />
                                            <span className="text-[11px] text-slate-300 truncate flex-1">{f.fileName}</span>
                                            <a href={getStreamUrl(f.id)} target="_blank" rel="noopener noreferrer"
                                                className="text-[9px] text-emerald-500/60 hover:text-emerald-400 transition-colors">
                                                <Download className="w-3 h-3" />
                                            </a>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Modals */}
            {showDeclineModal && (
                <DeclineModal orderId={order.id} projectId={projectId}
                    onDeclined={o => { onUpdate(o); setShowDeclineModal(false); }}
                    onClose={() => setShowDeclineModal(false)} />
            )}
            {showAssignEditor && (
                <AssignEditorModal
                    projectId={projectId} orderId={order.id}
                    currentEditorId={order.assignedEditorId}
                    onAssigned={o => { onUpdate(o); setShowAssignEditor(false); }}
                    onClose={() => setShowAssignEditor(false)} />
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

    // Real-time socket events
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
                    const next = [...prev]; next[idx] = data.order; return next;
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
            <div className="space-y-3">
                {/* ── Header Row ── */}
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Package className="w-4 h-4 text-slate-500" />
                        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Video Orders</h3>
                        {pendingCount > 0 && userRole === 'owner' && (
                            <span className="flex items-center justify-center w-4 h-4 rounded-full bg-amber-400 text-slate-900 text-[9px] font-bold">
                                {pendingCount}
                            </span>
                        )}
                    </div>
                    {(userRole === 'client' || userRole === 'owner') && (
                        <button onClick={() => setShowNewOrder(true)}
                            className="flex items-center gap-1.5 h-6 px-2.5 rounded-lg text-[10px] font-semibold text-cyan-400 bg-cyan-400/8 border border-cyan-400/15 hover:bg-cyan-400/15 transition-all active:scale-95">
                            <Plus className="w-3 h-3" /> New Order
                        </button>
                    )}
                </div>

                {/* ── Order List ── */}
                {loading ? (
                    <div className="flex items-center justify-center py-8">
                        <Loader2 className="w-5 h-5 animate-spin text-slate-600" />
                    </div>
                ) : orders.length === 0 ? (
                    <div className="text-center py-10 rounded-2xl border border-dashed border-white/[0.07]">
                        <Package className="w-8 h-8 mx-auto mb-2 text-slate-700" />
                        <p className="text-sm font-medium text-slate-600">No orders yet</p>
                        {userRole === 'client' && (
                            <p className="text-xs text-slate-700 mt-1">Create your first video order to get started.</p>
                        )}
                        {(userRole === 'client' || userRole === 'owner') && (
                            <button onClick={() => setShowNewOrder(true)}
                                className="mt-3 flex items-center gap-1.5 h-7 px-3 rounded-xl text-xs font-semibold text-cyan-400 bg-cyan-400/8 border border-cyan-400/15 hover:bg-cyan-400/15 transition-all mx-auto">
                                <Plus className="w-3 h-3" /> Create Order
                            </button>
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
