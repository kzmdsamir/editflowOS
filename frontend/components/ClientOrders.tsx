'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import api from '@/lib/api';
import { Order, OrderStatus } from '@/lib/types';
import {
    Plus, ChevronDown, ChevronUp, CheckCircle, XCircle, Clock,
    Package, Upload, Link as LinkIcon, Loader2, RefreshCw,
    AlertTriangle, Film, ExternalLink, ArrowRight, User, UserPlus,
    Play, Eye, Download, ToggleLeft, ToggleRight,
} from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import MediaPreviewModal, { type PreviewFile } from './MediaPreviewModal';

// ─── Status Config ──────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<OrderStatus, { label: string; color: string; bg: string; border: string; dot: string }> = {
    pending: { label: 'Pending', color: 'text-amber-400', bg: 'rgba(245,158,11,0.1)', border: 'rgba(245,158,11,0.2)', dot: 'bg-amber-400' },
    accepted: { label: 'Accepted', color: 'text-cyan-400', bg: 'rgba(6,182,212,0.1)', border: 'rgba(6,182,212,0.2)', dot: 'bg-cyan-400' },
    working: { label: 'Working', color: 'text-blue-400', bg: 'rgba(59,130,246,0.1)', border: 'rgba(59,130,246,0.2)', dot: 'bg-blue-400 animate-pulse' },
    on_hold: { label: 'On Hold', color: 'text-red-400', bg: 'rgba(248,113,113,0.1)', border: 'rgba(248,113,113,0.2)', dot: 'bg-red-400' },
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

const STAGE_ORDER: OrderStatus[] = ['pending', 'accepted', 'working', 'on_hold', 'in_review', 'delivered', 'completed', 'archived', 'declined'];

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
    const [proposedAmount, setProposedAmount] = useState('');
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
                proposedAmount: proposedAmount ? parseFloat(proposedAmount) : undefined,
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
                    <div>
                        <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Proposed Budget (optional)</label>
                        <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm">$</span>
                            <input type="number" min="0" step="0.01" value={proposedAmount} onChange={e => setProposedAmount(e.target.value)}
                                placeholder="0.00"
                                className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl pl-7 pr-3 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:border-cyan-500/40 focus:outline-none transition-all" />
                        </div>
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

function OrderCard({ order, userRole, userId, projectId, onUpdate, ownerApprovalRequired }: {
    order: Order; userRole: string; userId: string;
    projectId: string; onUpdate: (order: Order) => void;
    ownerApprovalRequired: boolean;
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
    // Financial state (owner inline-edit)
    const [editReceived, setEditReceived] = useState(order.receivedAmount || '');
    const [editEditorPay, setEditEditorPay] = useState(order.editorPay || '');
    const [editEditorPaidAmount, setEditEditorPaidAmount] = useState(
        order.editorPaidAmount ? String(order.editorPaidAmount) : ''
    );
    const [togglingHold, setTogglingHold] = useState(false);
    const [savingFinancial, setSavingFinancial] = useState(false);
    // Media preview state
    const [previewFile, setPreviewFile] = useState<PreviewFile | null>(null);
    // Fetch-blob download
    const [downloadingId, setDownloadingId] = useState<string | null>(null);
    const handleDownload = useCallback(async (fileId: string, fileName: string) => {
        if (downloadingId) return;
        setDownloadingId(fileId);
        try {
            const url = getStreamUrl(fileId);
            const res = await fetch(url);
            if (!res.ok) throw new Error('Download failed');
            const blob = await res.blob();
            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = fileName;
            a.style.display = 'none';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
        } catch { /* silent fail */ } finally { setDownloadingId(null); }
    }, [downloadingId]); // eslint-disable-line react-hooks/exhaustive-deps

    // ── Revision modal state ──────────────────────────────────────────────────
    const [revisionModal, setRevisionModal] = useState<{
        fileId: string; fileName: string; mode: 'client' | 'owner';
    } | null>(null);
    const [revisionNote, setRevisionNote] = useState('');
    const [submittingReview, setSubmittingReview] = useState(false);

    // Client: approve or request revision on an export
    const handleClientReview = async (fileId: string, action: 'approve' | 'request_revision', note?: string) => {
        setSubmittingReview(true);
        try {
            const res = await api.patch(`/files/${fileId}/client-review`, { action, revisionNote: note });
            // Refresh order to get updated file states
            onUpdate({ ...order, files: (order.files || []).map(f => f.id === fileId ? { ...f, ...res.data.file } : f) });
            setRevisionModal(null);
            setRevisionNote('');
        } catch { /* ignore */ } finally { setSubmittingReview(false); }
    };

    // Owner: approve export for client or request changes back to editor
    const handleOwnerReview = async (fileId: string, action: 'approve' | 'request_changes', note?: string) => {
        setSubmittingReview(true);
        try {
            const res = await api.patch(`/files/${fileId}/owner-review`, { action, revisionNote: note });
            onUpdate({ ...order, files: (order.files || []).map(f => f.id === fileId ? { ...f, ...res.data.file } : f) });
            setRevisionModal(null);
            setRevisionNote('');
        } catch { /* ignore */ } finally { setSubmittingReview(false); }
    };

    const cfg = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;
    const isOwner = userRole === 'owner';
    const isEditor = userRole === 'editor';
    const isClient = userRole === 'client';
    const isCreator = order.clientId === userId;

    const rawFiles = (order.files || []).filter(f => f.fileType === 'raw');
    // Client gate: when ownerApprovalRequired is ON, clients only see exports that the owner
    // explicitly approved (reviewStatus = 'client_review' | 'approved' | 'revision_requested').
    // Exports still in 'owner_review' or 'submitted' are HIDDEN from clients.
    // When reviewStatus is null (legacy file pre-migration), treat as fully visible to everyone.
    const reviewFiles = (order.files || []).filter(f => {
        if (f.fileType !== 'review' && f.fileType !== 'export') return false;
        if (isClient && ownerApprovalRequired) {
            // null = legacy file without reviewStatus, always show
            if (f.reviewStatus === null || f.reviewStatus === undefined) return true;
            return ['client_review', 'approved', 'revision_requested'].includes(f.reviewStatus);
        }
        return true; // owner and editor see all; and client sees all when gate is OFF
    });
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

    const handleToggleHold = async () => {
        setTogglingHold(true);
        const newStatus: OrderStatus = order.status === 'on_hold' ? 'working' : 'on_hold';
        try {
            const res = await api.patch(`/projects/${projectId}/orders/${order.id}`, { status: newStatus });
            onUpdate(res.data.order);
        } catch { /* ignore */ } finally { setTogglingHold(false); }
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
                    className="w-full flex items-center gap-3 px-4 py-3.5 text-left transition-all hover:bg-white/[0.02] rounded-2xl">
                    {/* Status dot */}
                    <span className={`w-2 h-2 rounded-full shrink-0 ${cfg.dot}`} />

                    {/* LEFT: Title + meta */}
                    <div className="flex-1 min-w-0">
                        <span className="text-sm font-semibold text-slate-100 truncate block">{order.title}</span>
                        <div className="flex items-center gap-3 mt-1 flex-wrap">
                            {order.assignedEditor ? (
                                <span className="flex items-center gap-1 text-[10px] text-slate-500">
                                    <div className="w-3.5 h-3.5 rounded-full bg-cyan-400/20 flex items-center justify-center text-[7px] text-cyan-400 font-bold">
                                        {order.assignedEditor.name.charAt(0)}
                                    </div>
                                    {order.assignedEditor.name}
                                </span>
                            ) : isOwner ? (
                                <span className="text-[10px] text-slate-600 italic">No editor</span>
                            ) : null}
                            <span className="text-[10px] text-slate-600">{totalFiles} file{totalFiles !== 1 ? 's' : ''}</span>
                            <span className="text-[10px] text-slate-600">{formatRelative(lastActivity)}</span>
                        </div>
                    </div>

                    {/* RIGHT: Status Badge + Mini Stepper + Chevron */}
                    <div className="flex items-center gap-2 shrink-0">
                        <StatusBadge status={order.status} />
                        <StatusStepper status={order.status} />
                        {expanded
                            ? <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
                            : <ChevronDown className="w-3.5 h-3.5 text-slate-500" />}
                    </div>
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

                        {/* ── Owner/Editor: Hold / Resume Toggle ── */}
                        {(isOwner || isEditor) && ['working', 'on_hold', 'accepted'].includes(order.status) && (
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={handleToggleHold}
                                    disabled={togglingHold}
                                    className={`flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold transition-all active:scale-95 disabled:opacity-40 border ${order.status === 'on_hold'
                                        ? 'text-emerald-400 bg-emerald-400/8 border-emerald-400/20 hover:bg-emerald-400/15'
                                        : 'text-red-400 bg-red-400/8 border-red-400/20 hover:bg-red-400/15'
                                        }`}
                                >
                                    {togglingHold
                                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        : order.status === 'on_hold'
                                            ? <><RefreshCw className="w-3.5 h-3.5" /> Resume Work</>
                                            : <><Clock className="w-3.5 h-3.5" /> Put On Hold</>
                                    }
                                </button>
                                {order.status === 'on_hold' && (
                                    <span className="text-[10px] text-red-400/70 italic">Order paused</span>
                                )}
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

                        {/* ── PAYMENT ACTIVITY ── */}
                        {(isOwner || isClient || (isEditor && order.assignedEditorId === userId)) && (
                            <div className="rounded-xl border border-white/[0.06] overflow-hidden">
                                {/* Section header */}
                                <div className="px-3 py-2 border-b border-white/[0.05]" style={{ background: 'rgba(255,255,255,0.015)' }}>
                                    <p className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">Financial Management</p>
                                </div>

                                <div className="p-3">
                                    {/* ── CLIENT: 3 KPI cards, horizontally centered, equal width ── */}
                                    {isClient && (
                                        <div className="grid grid-cols-3 gap-2">
                                            <div className="flex flex-col items-center px-2 py-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02]">
                                                <span className="text-[8px] text-slate-600 uppercase tracking-widest font-semibold mb-1">Budget</span>
                                                <span className="text-sm font-black text-slate-200">{order.proposedAmount ? `$${parseFloat(order.proposedAmount).toLocaleString()}` : '—'}</span>
                                            </div>
                                            <div className="flex flex-col items-center px-2 py-2.5 rounded-xl border border-emerald-500/20 bg-emerald-400/[0.04]">
                                                <span className="text-[8px] text-slate-600 uppercase tracking-widest font-semibold mb-1">Paid</span>
                                                <span className="text-sm font-black text-emerald-400">{order.receivedAmount ? `$${parseFloat(order.receivedAmount).toLocaleString()}` : '—'}</span>
                                            </div>
                                            <div className="flex flex-col items-center px-2 py-2.5 rounded-xl border border-amber-500/20 bg-amber-400/[0.04]">
                                                <span className="text-[8px] text-slate-600 uppercase tracking-widest font-semibold mb-1">Due</span>
                                                <span className={`text-sm font-black ${Math.max(0, parseFloat(order.proposedAmount || '0') - parseFloat(order.receivedAmount || '0')) > 0
                                                    ? 'text-amber-400' : 'text-emerald-400'
                                                    }`}>
                                                    ${Math.max(0, parseFloat(order.proposedAmount || '0') - parseFloat(order.receivedAmount || '0')).toLocaleString()}
                                                </span>
                                            </div>
                                        </div>
                                    )}

                                    {/* ── EDITOR: 3 KPI cards centered ── */}
                                    {isEditor && order.assignedEditorId === userId && (
                                        <div className="grid grid-cols-3 gap-2">
                                            <div className="flex flex-col items-center px-2 py-2.5 rounded-xl border border-cyan-500/20 bg-cyan-400/[0.04]">
                                                <span className="text-[8px] text-slate-600 uppercase tracking-widest font-semibold mb-1">Total Pay</span>
                                                <span className="text-sm font-black text-cyan-400">{order.editorPay ? `$${parseFloat(order.editorPay).toLocaleString()}` : '—'}</span>
                                            </div>
                                            <div className="flex flex-col items-center px-2 py-2.5 rounded-xl border border-emerald-500/20 bg-emerald-400/[0.04]">
                                                <span className="text-[8px] text-slate-600 uppercase tracking-widest font-semibold mb-1">Received</span>
                                                <span className="text-sm font-black text-emerald-400">
                                                    {order.editorPaidAmount != null ? `$${parseFloat(String(order.editorPaidAmount)).toLocaleString()}` : '—'}
                                                </span>
                                            </div>
                                            <div className="flex flex-col items-center px-2 py-2.5 rounded-xl border border-amber-500/20 bg-amber-400/[0.04]">
                                                <span className="text-[8px] text-slate-600 uppercase tracking-widest font-semibold mb-1">Remaining</span>
                                                <span className={`text-sm font-black ${Math.max(0, parseFloat(order.editorPay || '0') - parseFloat(String(order.editorPaidAmount || '0'))) > 0
                                                    ? 'text-amber-400' : 'text-emerald-400'
                                                    }`}>
                                                    ${Math.max(0, parseFloat(order.editorPay || '0') - parseFloat(String(order.editorPaidAmount || '0'))).toLocaleString()}
                                                </span>
                                            </div>
                                        </div>
                                    )}

                                    {/* ── OWNER: Financial Management grid ── */}
                                    {isOwner && (
                                        <div className="space-y-3">
                                            {/* Summary KPIs */}
                                            <div className="grid grid-cols-3 gap-2">
                                                <div className="flex flex-col items-center px-2 py-2 rounded-xl border border-white/[0.07] bg-white/[0.02]">
                                                    <span className="text-[8px] text-slate-600 uppercase tracking-widest font-semibold mb-1">Budget</span>
                                                    <span className="text-sm font-black text-slate-200">{order.proposedAmount ? `$${parseFloat(order.proposedAmount).toLocaleString()}` : '—'}</span>
                                                </div>
                                                <div className="flex flex-col items-center px-2 py-2 rounded-xl border border-emerald-500/20 bg-emerald-400/[0.04]">
                                                    <span className="text-[8px] text-slate-600 uppercase tracking-widest font-semibold mb-1">Received</span>
                                                    <span className="text-sm font-black text-emerald-400">{order.receivedAmount ? `$${parseFloat(order.receivedAmount).toLocaleString()}` : '—'}</span>
                                                </div>
                                                <div className="flex flex-col items-center px-2 py-2 rounded-xl border border-cyan-500/20 bg-cyan-400/[0.04]">
                                                    <span className="text-[8px] text-slate-600 uppercase tracking-widest font-semibold mb-1">Editor Pay</span>
                                                    <span className="text-sm font-black text-cyan-400">{order.editorPay ? `$${parseFloat(order.editorPay).toLocaleString()}` : '—'}</span>
                                                </div>
                                            </div>

                                            {/* Divider */}
                                            <div className="border-t border-white/[0.05] pt-3">
                                                <p className="text-[8px] font-bold text-slate-600 uppercase tracking-widest mb-2">Update Financials</p>
                                                {/* 2-column grid for inputs */}
                                                <div className="grid grid-cols-2 gap-2">
                                                    <div>
                                                        <label className="block text-[9px] text-slate-600 mb-1">Amt. Received from Client</label>
                                                        <div className="relative">
                                                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-500 text-xs">$</span>
                                                            <input type="number" min="0" step="0.01" value={editReceived} onChange={e => setEditReceived(e.target.value)}
                                                                className="w-full bg-white/[0.03] border border-white/[0.07] rounded-lg pl-5 pr-2 py-1.5 text-xs text-slate-200 focus:border-emerald-400/30 focus:outline-none transition-all" />
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <label className="block text-[9px] text-slate-600 mb-1">Total Editor Pay</label>
                                                        <div className="relative">
                                                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-500 text-xs">$</span>
                                                            <input type="number" min="0" step="0.01" value={editEditorPay} onChange={e => setEditEditorPay(e.target.value)}
                                                                className="w-full bg-white/[0.03] border border-white/[0.07] rounded-lg pl-5 pr-2 py-1.5 text-xs text-slate-200 focus:border-cyan-400/30 focus:outline-none transition-all" />
                                                        </div>
                                                    </div>
                                                    <div className="col-span-2">
                                                        <label className="block text-[9px] text-slate-600 mb-1">Amount Already Paid to Editor</label>
                                                        <div className="relative">
                                                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-500 text-xs">$</span>
                                                            <input type="number" min="0" step="0.01" value={editEditorPaidAmount} onChange={e => setEditEditorPaidAmount(e.target.value)}
                                                                className="w-full bg-white/[0.03] border border-white/[0.07] rounded-lg pl-5 pr-2 py-1.5 text-xs text-slate-200 focus:border-violet-400/30 focus:outline-none transition-all" />
                                                        </div>
                                                    </div>
                                                </div>
                                                <button onClick={async () => {
                                                    setSavingFinancial(true);
                                                    try {
                                                        const res = await api.patch(`/projects/${projectId}/orders/${order.id}`, {
                                                            receivedAmount: editReceived || null,
                                                            editorPay: editEditorPay || null,
                                                            editorPaidAmount: editEditorPaidAmount || null,
                                                        });
                                                        onUpdate(res.data.order);
                                                    } catch { /* ignore */ } finally { setSavingFinancial(false); }
                                                }} disabled={savingFinancial}
                                                    className="mt-2.5 w-full flex items-center justify-center gap-1.5 h-8 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-900 font-bold text-xs transition-all disabled:opacity-40 shadow-lg shadow-emerald-500/20">
                                                    {savingFinancial
                                                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                        : <CheckCircle className="w-3.5 h-3.5" />}
                                                    Save Financial Data
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* ── RAW FILES ── */}
                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <p className="text-[9px] font-semibold text-slate-500 uppercase tracking-wider">
                                    Raw Files <span className="text-slate-600">({rawFiles.length})</span>
                                </p>
                                {/* Editor CANNOT upload raw files — only client and owner can */}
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
                                        <div key={f.id} className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.02] border border-white/[0.05] group">
                                            <Film className="w-3 h-3 text-blue-400 shrink-0" />
                                            <span className="text-[11px] text-slate-300 truncate flex-1">{f.fileName}</span>
                                            <span className="text-[9px] text-slate-600 shrink-0 mr-1">{formatBytes(f.size)}</span>
                                            {/* RIGHT-ALIGNED ACTIONS — in-page only */}
                                            <div className="flex items-center gap-1 shrink-0">
                                                <button
                                                    onClick={() => setPreviewFile({
                                                        id: f.id, fileName: f.fileName,
                                                        mimeType: f.mimeType, size: f.size,
                                                        createdAt: f.createdAt, streamUrl: getStreamUrl(f.id),
                                                    })}
                                                    title="Preview"
                                                    className="w-6 h-6 flex items-center justify-center rounded-lg text-slate-500 hover:text-blue-400 hover:bg-blue-400/10 transition-all focus:outline-none focus:ring-1 focus:ring-blue-400/40">
                                                    <Eye className="w-3 h-3" />
                                                </button>
                                                <button
                                                    onClick={() => handleDownload(f.id, f.fileName)}
                                                    disabled={downloadingId === f.id}
                                                    title="Download"
                                                    className="w-6 h-6 flex items-center justify-center rounded-lg text-slate-500 hover:text-emerald-400 hover:bg-emerald-400/10 transition-all focus:outline-none focus:ring-1 focus:ring-emerald-400/40 disabled:opacity-40">
                                                    {downloadingId === f.id
                                                        ? <Loader2 className="w-3 h-3 animate-spin" />
                                                        : <Download className="w-3 h-3" />}
                                                </button>
                                            </div>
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
                                {/* Editor and Owner can upload exports; client cannot */}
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
                                                <span className="text-[9px] text-slate-600 shrink-0 mr-1">{formatBytes(f.size)}</span>
                                                {/* RIGHT-ALIGNED ACTIONS — in-page only */}
                                                <div className="flex items-center gap-1 shrink-0">
                                                    <button
                                                        onClick={() => setPreviewFile({
                                                            id: f.id, fileName: f.fileName,
                                                            mimeType: f.mimeType, size: f.size,
                                                            createdAt: f.createdAt, streamUrl: getStreamUrl(f.id),
                                                        })}
                                                        title="Preview"
                                                        className="w-6 h-6 flex items-center justify-center rounded-lg text-slate-500 hover:text-violet-400 hover:bg-violet-400/10 transition-all focus:outline-none focus:ring-1 focus:ring-violet-400/40">
                                                        <Eye className="w-3 h-3" />
                                                    </button>
                                                    <button
                                                        onClick={() => handleDownload(f.id, f.fileName)}
                                                        disabled={downloadingId === f.id}
                                                        title="Download"
                                                        className="w-6 h-6 flex items-center justify-center rounded-lg text-slate-500 hover:text-emerald-400 hover:bg-emerald-400/10 transition-all focus:outline-none focus:ring-1 focus:ring-emerald-400/40 disabled:opacity-40">
                                                        {downloadingId === f.id
                                                            ? <Loader2 className="w-3 h-3 animate-spin" />
                                                            : <Download className="w-3 h-3" />}
                                                    </button>
                                                </div>
                                            </div>
                                            {/* ── Review status badge + action row ── */}
                                            <div className="mt-2 pl-5 flex flex-wrap items-center gap-2">
                                                {/* Status pill */}
                                                {(() => {
                                                    const rs = f.reviewStatus;
                                                    const badges: Record<string, { label: string; cls: string }> = {
                                                        submitted: { label: 'Submitted', cls: 'text-slate-400 bg-slate-400/10 border-slate-400/20' },
                                                        owner_review: { label: 'Owner Review', cls: 'text-amber-400 bg-amber-400/10 border-amber-400/20' },
                                                        client_review: { label: 'Ready for Review', cls: 'text-cyan-400 bg-cyan-400/10 border-cyan-400/20' },
                                                        approved: { label: '✓ Approved', cls: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20' },
                                                        revision_requested: { label: 'Revision Requested', cls: 'text-orange-400 bg-orange-400/10 border-orange-400/20' },
                                                    };
                                                    const b = badges[rs || 'submitted'] || badges['submitted'];
                                                    return (
                                                        <span className={`text-[9px] font-semibold px-2 py-0.5 rounded-full border ${b.cls}`}>{b.label}</span>
                                                    );
                                                })()}
                                                {/* Version */}
                                                {(f.version && f.version > 1) && (
                                                    <span className="text-[9px] text-slate-600 font-mono">v{f.version}</span>
                                                )}
                                                {/* Revision note display */}
                                                {f.revisionNote && (
                                                    <span className="text-[9px] text-orange-300/80 italic truncate max-w-[160px]" title={f.revisionNote}>
                                                        "{f.revisionNote}"
                                                    </span>
                                                )}
                                            </div>
                                            {/* ── Owner actions (only when in owner_review) ── */}
                                            {isOwner && f.reviewStatus === 'owner_review' && (
                                                <div className="flex items-center gap-2 mt-2 pl-5">
                                                    <button
                                                        onClick={() => handleOwnerReview(f.id, 'approve')}
                                                        disabled={submittingReview}
                                                        className="flex items-center gap-1 h-5 px-2 rounded-lg text-[9px] font-semibold text-emerald-400 bg-emerald-400/8 border border-emerald-400/15 hover:bg-emerald-400/15 transition-all disabled:opacity-40">
                                                        {submittingReview ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <CheckCircle className="w-2.5 h-2.5" />}
                                                        Approve for Client
                                                    </button>
                                                    <button
                                                        onClick={() => { setRevisionModal({ fileId: f.id, fileName: f.fileName, mode: 'owner' }); setRevisionNote(''); }}
                                                        className="flex items-center gap-1 h-5 px-2 rounded-lg text-[9px] font-semibold text-orange-400 bg-orange-400/8 border border-orange-400/15 hover:bg-orange-400/15 transition-all">
                                                        Request Changes
                                                    </button>
                                                </div>
                                            )}
                                            {/* ── Client actions (only in client_review) ── */}
                                            {(isClient || isOwner) && f.reviewStatus === 'client_review' && (
                                                <div className="flex items-center gap-2 mt-2 pl-5">
                                                    <button
                                                        onClick={() => handleClientReview(f.id, 'approve')}
                                                        disabled={submittingReview}
                                                        className="flex items-center gap-1 h-5 px-2 rounded-lg text-[9px] font-semibold text-emerald-400 bg-emerald-400/8 border border-emerald-400/15 hover:bg-emerald-400/15 transition-all disabled:opacity-40">
                                                        {submittingReview ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <CheckCircle className="w-2.5 h-2.5" />}
                                                        Approve
                                                    </button>
                                                    <button
                                                        onClick={() => { setRevisionModal({ fileId: f.id, fileName: f.fileName, mode: 'client' }); setRevisionNote(''); }}
                                                        className="flex items-center gap-1 h-5 px-2 rounded-lg text-[9px] font-semibold text-orange-400 bg-orange-400/8 border border-orange-400/15 hover:bg-orange-400/15 transition-all">
                                                        Request Revision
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
                                        <div key={f.id} className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-emerald-400/[0.04] border border-emerald-400/10 group">
                                            <CheckCircle className="w-3 h-3 text-emerald-400 shrink-0" />
                                            <span className="text-[11px] text-slate-300 truncate flex-1">{f.fileName}</span>
                                            <span className="text-[9px] text-slate-600 shrink-0 mr-1">{formatBytes(f.size)}</span>
                                            {/* RIGHT-ALIGNED ACTIONS — in-page only */}
                                            <div className="flex items-center gap-1 shrink-0">
                                                <button
                                                    onClick={() => setPreviewFile({
                                                        id: f.id, fileName: f.fileName,
                                                        mimeType: f.mimeType, size: f.size,
                                                        createdAt: f.createdAt, streamUrl: getStreamUrl(f.id),
                                                    })}
                                                    title="Preview"
                                                    className="w-6 h-6 flex items-center justify-center rounded-lg text-slate-500 hover:text-emerald-400 hover:bg-emerald-400/10 transition-all focus:outline-none focus:ring-1 focus:ring-emerald-400/40">
                                                    <Eye className="w-3 h-3" />
                                                </button>
                                                <button
                                                    onClick={() => handleDownload(f.id, f.fileName)}
                                                    disabled={downloadingId === f.id}
                                                    title="Download"
                                                    className="w-6 h-6 flex items-center justify-center rounded-lg text-slate-500 hover:text-emerald-400 hover:bg-emerald-400/10 transition-all focus:outline-none focus:ring-1 focus:ring-emerald-400/40 disabled:opacity-40">
                                                    {downloadingId === f.id
                                                        ? <Loader2 className="w-3 h-3 animate-spin" />
                                                        : <Download className="w-3 h-3" />}
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* ── Media Preview Modal (in-page, no new tab) ── */}
            {previewFile && (
                <MediaPreviewModal
                    file={previewFile}
                    onClose={() => setPreviewFile(null)}
                />
            )}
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
            {/* ── Revision / Changes Modal ── */}
            {revisionModal && (
                <div className="fixed inset-0 z-[220] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
                    onClick={() => setRevisionModal(null)}>
                    <div className="w-full max-w-sm bg-[#0E1521] border border-orange-500/20 rounded-2xl shadow-2xl overflow-hidden"
                        onClick={e => e.stopPropagation()}>
                        <div className="px-5 py-4 border-b border-white/[0.06] flex items-center gap-2.5">
                            <span className="w-2 h-2 rounded-full bg-orange-400 shrink-0" />
                            <div>
                                <h3 className="font-semibold text-white text-sm">
                                    {revisionModal.mode === 'client' ? 'Request Revision' : 'Request Changes'}
                                </h3>
                                <p className="text-[10px] text-slate-500 truncate mt-0.5">{revisionModal.fileName}</p>
                            </div>
                        </div>
                        <div className="p-5 space-y-4">
                            <p className="text-slate-400 text-xs">
                                {revisionModal.mode === 'client'
                                    ? 'Describe what needs to be revised. The editor and studio owner will be notified.'
                                    : 'Describe changes for the editor. The editor will be notified.'}
                            </p>
                            <textarea value={revisionNote} onChange={e => setRevisionNote(e.target.value)} rows={4}
                                autoFocus
                                placeholder={revisionModal.mode === 'client'
                                    ? 'e.g. Color grading needs more warmth in the first 30s...'
                                    : 'e.g. Tighten the intro, fix audio sync at 0:45...'}
                                className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:border-orange-500/30 focus:outline-none transition-all resize-none" />
                            <div className="flex gap-2.5">
                                <button onClick={() => setRevisionModal(null)}
                                    className="flex-1 px-4 py-2.5 rounded-xl text-sm font-medium text-slate-400 hover:bg-white/5 transition-all">
                                    Cancel
                                </button>
                                <button
                                    onClick={() => {
                                        if (!revisionNote.trim()) return;
                                        if (revisionModal.mode === 'client') {
                                            handleClientReview(revisionModal.fileId, 'request_revision', revisionNote.trim());
                                        } else {
                                            handleOwnerReview(revisionModal.fileId, 'request_changes', revisionNote.trim());
                                        }
                                    }}
                                    disabled={submittingReview || !revisionNote.trim()}
                                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 active:scale-95 text-white font-semibold text-sm transition-all disabled:opacity-50">
                                    {submittingReview ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                                    {revisionModal.mode === 'client' ? 'Submit Revision' : 'Send to Editor'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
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
    const [ownerApprovalRequired, setOwnerApprovalRequired] = useState(true);
    const [togglingApproval, setTogglingApproval] = useState(false);
    const socketRef = useRef<Socket | null>(null);

    const fetchOrders = useCallback(async () => {
        try {
            const res = await api.get(`/projects/${projectId}/orders`);
            setOrders(res.data.orders || []);
        } catch { /* ignore */ } finally { setLoading(false); }
    }, [projectId]);

    // Fetch project settings to get ownerApprovalRequired
    useEffect(() => {
        api.get(`/projects/${projectId}`).then(res => {
            if (typeof res.data.project?.ownerApprovalRequired === 'boolean') {
                setOwnerApprovalRequired(res.data.project.ownerApprovalRequired);
            }
        }).catch(() => { });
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
                    // Update existing — always safe
                    const next = [...prev]; next[idx] = data.order; return next;
                }
                // Only prepend if truly new (avoid duplicate when optimistic state already added it)
                return [data.order, ...prev];
            });
        };

        // For order:created: deduplicate using a small timestamp guard
        // If the order was already added optimistically via onCreated, skip adding again
        sock.on('order:created', (data: { order: Order }) => {
            setOrders(prev => {
                if (prev.some(o => o.id === data.order.id)) return prev; // already exists — skip
                return [data.order, ...prev];
            });
        });
        sock.on('order:accepted', handleOrderUpdate);
        sock.on('order:status_updated', handleOrderUpdate);

        return () => { sock.disconnect(); };
    }, [projectId]);

    const handleOrderUpdate = (updated: Order) => {
        setOrders(prev => prev.map(o => o.id === updated.id ? updated : o));
    };

    const handleToggleApproval = async () => {
        if (togglingApproval) return;
        setTogglingApproval(true);
        const newVal = !ownerApprovalRequired;
        try {
            await api.patch(`/projects/${projectId}/owner-approval`, { ownerApprovalRequired: newVal });
            setOwnerApprovalRequired(newVal);
        } catch { /* revert on failure */ } finally { setTogglingApproval(false); }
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
                        {/* Owner-only: toggle switch for review gate */}
                        {userRole === 'owner' && (
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={handleToggleApproval}
                                    disabled={togglingApproval}
                                    title={ownerApprovalRequired
                                        ? 'Owner approval required before client sees exports. Click to disable.'
                                        : 'Exports go directly to client. Click to require owner approval first.'}
                                    className={`flex items-center gap-1.5 h-6 px-2 rounded-lg text-[9px] font-semibold border transition-all active:scale-95 disabled:opacity-50 ${ownerApprovalRequired
                                            ? 'text-amber-400 bg-amber-400/8 border-amber-400/15 hover:bg-amber-400/15'
                                            : 'text-slate-500 bg-white/[0.03] border-white/[0.08] hover:bg-white/[0.06]'
                                        }`}>
                                    {togglingApproval
                                        ? <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                        : ownerApprovalRequired
                                            ? <ToggleRight className="w-3 h-3" />
                                            : <ToggleLeft className="w-3 h-3" />}
                                    {ownerApprovalRequired ? 'Owner Gate: ON' : 'Owner Gate: OFF'}
                                </button>
                            </div>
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
                                projectId={projectId} onUpdate={handleOrderUpdate}
                                ownerApprovalRequired={ownerApprovalRequired} />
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
