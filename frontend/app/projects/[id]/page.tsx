'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import AppLayout from '@/components/layout/AppLayout';
import api from '@/lib/api';
import { Project, ProjectFile } from '@/lib/types';
import { formatDate, formatBytes, getStatusColor } from '@/lib/utils';
import { useAuth } from '@/lib/auth-context';
import {
    ArrowLeft, FileVideo, Upload, Download, Trash2, MessageSquare,
    Play, Lock, AlertCircle, Shield, Link as LinkIcon, Plus, Edit2,
    CheckCircle, RefreshCw, X, Users, UserPlus, Clock,
    Eye, Calendar, Film, FolderOpen, Star, Zap, MoreHorizontal, Package,
} from 'lucide-react';
import ClientOrders from '@/components/ClientOrders';

// ─── Design Tokens ────────────────────────────────────────────────────────────

// Badge: 15% tint bg + bright readable text (Linear-style)
const TYPE_BADGE: Record<string, string> = {
    raw: '[background:rgba(96,165,250,0.15)] text-[#93C5FD]',
    export: '[background:rgba(234,179,8,0.15)] text-[#FDE047]',
    review: '[background:rgba(139,92,246,0.15)] text-[#C4B5FD]',
    final: '[background:rgba(52,211,153,0.15)] text-[#6EE7B7]',
    wip: '[background:rgba(234,179,8,0.08)] text-[#FDE047]',
};
const TYPE_ICON: Record<string, string> = {
    raw: 'text-blue-400',
    export: 'text-amber-400',
    review: 'text-violet-400',
    final: 'text-emerald-400',
};

// ─── Toast ────────────────────────────────────────────────────────────────────

function Toast({ message, type, onClose }: { message: string; type: 'success' | 'error'; onClose: () => void }) {
    useEffect(() => { const t = setTimeout(onClose, 3500); return () => clearTimeout(t); }, [onClose]);
    return (
        <div className={`fixed bottom-6 right-6 z-[100] flex items-center gap-3 px-4 py-3 rounded-xl shadow-2xl text-sm font-medium
            ${type === 'success' ? 'bg-emerald-950 border border-emerald-500/20 text-emerald-300' : 'bg-red-950 border border-red-500/20 text-red-300'}`}>
            {type === 'success' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            {message}
            <button onClick={onClose} className="ml-2 opacity-50 hover:opacity-100 transition-opacity"><X className="w-3.5 h-3.5" /></button>
        </div>
    );
}

// ─── Deadline Bar ─────────────────────────────────────────────────────────────

function DeadlineBar({ createdAt, deadline }: { createdAt: string; deadline?: string }) {
    if (!deadline) return null;
    const now = Date.now();
    const start = new Date(createdAt).getTime();
    const end = new Date(deadline).getTime();
    const pct = Math.min(Math.max(((now - start) / (end - start)) * 100, 0), 100);
    const msLeft = end - now;
    const daysLeft = Math.floor(msLeft / 86400000);
    const hoursLeft = Math.floor((msLeft % 86400000) / 3600000);
    const overdue = msLeft < 0;
    // Softer premium red with glow instead of aggressive bright red
    const barColor = overdue ? '[background:#E53E3E] [box-shadow:0_0_8px_rgba(229,62,62,0.35)]' : pct > 85 ? '[background:#F97316]' : pct > 60 ? '[background:#FBBF24]' : '[background:#34D399]';
    const label = overdue ? '⚠ Overdue' : `${daysLeft}d ${hoursLeft}h left`;
    const labelColor = overdue ? 'text-red-400' : pct > 85 ? 'text-orange-400' : pct > 60 ? 'text-amber-400' : 'text-emerald-400';

    return (
        <div className="px-1 py-4 border-b border-white/5">
            <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider" style={{ color: 'rgba(255,255,255,0.35)' }}>
                    <Calendar className="w-3.5 h-3.5" /> Timeline
                </div>
                <span className={`text-xs font-semibold ${labelColor}`}>{label}</span>
            </div>
            {/* 3px bar — unobtrusive but visible */}
            <div className="h-[3px] rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.06)' }}>
                <div className={`h-full rounded-full transition-all duration-700 ${barColor}`} style={{ width: `${pct}%` }} />
            </div>
            <div className="flex justify-between mt-1.5 text-[10px]" style={{ color: 'rgba(255,255,255,0.22)' }}>
                <span>{formatDate(createdAt)}</span>
                <span className={`font-medium ${labelColor}`}>{Math.round(pct)}% elapsed</span>
                <span>{formatDate(deadline)}</span>
            </div>
        </div>
    );
}

// ─── Video Preview Modal ─────────────────────────────────────────────────────

function VideoPreviewModal({ file, onClose }: { file: ProjectFile; onClose: () => void }) {
    const token = typeof window !== 'undefined' ? localStorage.getItem('editflow_token') : '';
    const base = process.env.NEXT_PUBLIC_API_URL?.replace('/api', '') || '';
    const streamUrl = `${base}/api/files/${file.id}/stream${token ? `?token=${token}` : ''}`;
    const isVideo = file.mimeType?.startsWith('video/') || /\.(mp4|mov|avi|mkv|webm)$/i.test(file.fileName);
    const isImage = file.mimeType?.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp)$/i.test(file.fileName);
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md" onClick={onClose}>
            <div className="w-full max-w-4xl bg-slate-900 border border-white/10 rounded-2xl overflow-hidden shadow-2xl" onClick={e => e.stopPropagation()}>
                <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/5">
                    <div className="flex items-center gap-2.5 text-sm font-medium text-slate-200">
                        <Film className="w-4 h-4 text-slate-400" />
                        <span className="truncate max-w-xs">{file.fileName}</span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${TYPE_BADGE[file.fileType]}`}>{file.fileType}</span>
                    </div>
                    <button onClick={onClose} className="p-1.5 hover:bg-white/5 rounded-lg text-slate-500 hover:text-white transition-all active:scale-95">
                        <X className="w-4 h-4" />
                    </button>
                </div>
                <div className="bg-black flex items-center justify-center" style={{ minHeight: 360 }}>
                    {isVideo ? (
                        <video src={streamUrl} controls autoPlay className="w-full max-h-[70vh] object-contain" />
                    ) : isImage ? (
                        <img src={streamUrl} alt={file.fileName} className="max-w-full max-h-[70vh] object-contain" />
                    ) : (
                        <div className="text-slate-500 text-center py-16">
                            <FileVideo className="w-12 h-12 mx-auto mb-3 opacity-20" />
                            <p className="text-sm">Preview not available.</p>
                        </div>
                    )}
                </div>
                {file.notes && <div className="px-5 py-3 border-t border-white/5 bg-white/[0.02]"><p className="text-xs text-slate-500">{file.notes}</p></div>}
            </div>
        </div>
    );
}

// ─── Delete Modal ─────────────────────────────────────────────────────────────

function DeleteModal({ fileName, onConfirm, onCancel, loading }: { fileName: string; onConfirm: () => void; onCancel: () => void; loading: boolean }) {
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-sm bg-slate-900 border border-white/10 rounded-2xl shadow-2xl p-6">
                <div className="flex items-center gap-3 mb-4">
                    <div className="w-9 h-9 rounded-xl bg-red-500/10 flex items-center justify-center shrink-0">
                        <Trash2 className="w-4 h-4 text-red-400" />
                    </div>
                    <div>
                        <h3 className="font-semibold text-white text-sm">Delete File</h3>
                        <p className="text-xs text-slate-500">This cannot be undone.</p>
                    </div>
                </div>
                <div className="mb-5 px-3 py-2 bg-white/[0.03] rounded-lg border border-white/5">
                    <p className="text-xs text-slate-400 truncate">{fileName}</p>
                </div>
                <div className="flex gap-2.5">
                    <button onClick={onCancel} className="flex-1 px-4 py-2 rounded-xl text-sm font-medium text-slate-400 hover:text-slate-200 hover:bg-white/5 transition-all">Cancel</button>
                    <button onClick={onConfirm} disabled={loading}
                        className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-red-500 hover:bg-red-600 active:scale-95 text-white font-semibold text-sm transition-all disabled:opacity-50">
                        {loading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                        Delete
                    </button>
                </div>
            </div>
        </div>
    );
}

// ─── Edit Modal ───────────────────────────────────────────────────────────────

function EditDescModal({ file, onSave, onClose }: { file: ProjectFile; onSave: (notes: string, links: { name: string; url: string }[]) => Promise<void>; onClose: () => void }) {
    const [notes, setNotes] = useState(file.notes || '');
    const [links, setLinks] = useState<{ name: string; url: string }[]>(file.externalLinks ? JSON.parse(JSON.stringify(file.externalLinks)) : []);
    const [saving, setSaving] = useState(false);
    const { user } = useAuth();
    const isClient = user?.role === 'client';
    const handleSave = async () => { setSaving(true); await onSave(notes, links); setSaving(false); };
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-lg bg-slate-900 border border-white/10 rounded-2xl shadow-2xl overflow-hidden">
                <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
                    <h3 className="font-semibold text-white flex items-center gap-2 text-sm"><Edit2 className="w-4 h-4 text-cyan-400" /> Edit Description</h3>
                    <button onClick={onClose} className="p-1.5 hover:bg-white/5 rounded-lg text-slate-500 hover:text-white transition-all"><X className="w-4 h-4" /></button>
                </div>
                <div className="p-5 space-y-4">
                    <div>
                        <label className="block text-xs font-semibold text-slate-500 mb-2 uppercase tracking-wider">Notes</label>
                        <textarea className="w-full bg-white/[0.04] border border-white/10 rounded-xl p-3 text-sm text-slate-200 placeholder:text-slate-600 focus:border-cyan-500/50 focus:outline-none focus:bg-white/[0.06] min-h-[100px] resize-none transition-all"
                            placeholder="Add notes, timestamps, or instructions..."
                            value={notes} onChange={e => setNotes(e.target.value)} />
                    </div>
                    {!isClient && (
                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">External Links</label>
                                <button onClick={() => setLinks([...links, { name: '', url: '' }])}
                                    className="text-xs flex items-center gap-1 text-cyan-400 hover:text-cyan-300 transition-colors">
                                    <Plus className="w-3 h-3" /> Add
                                </button>
                            </div>
                            {links.map((link, idx) => (
                                <div key={idx} className="flex gap-2 mb-2">
                                    <input type="text" placeholder="Name" className="w-1/3 bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-200 focus:border-cyan-500/50 focus:outline-none transition-all"
                                        value={link.name} onChange={e => { const n = [...links]; n[idx].name = e.target.value; setLinks(n); }} />
                                    <input type="url" placeholder="https://..." className="flex-1 bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-200 focus:border-cyan-500/50 focus:outline-none transition-all"
                                        value={link.url} onChange={e => { const n = [...links]; n[idx].url = e.target.value; setLinks(n); }} />
                                    <button onClick={() => setLinks(links.filter((_, i) => i !== idx))} className="text-slate-600 hover:text-red-400 px-2 transition-colors"><X className="w-3.5 h-3.5" /></button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
                <div className="px-5 pb-5 flex gap-2.5">
                    <button onClick={onClose} className="flex-1 px-4 py-2 rounded-xl text-sm font-medium text-slate-400 hover:text-slate-200 hover:bg-white/5 transition-all">Cancel</button>
                    <button onClick={handleSave} disabled={saving}
                        className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 active:scale-95 text-slate-900 font-semibold text-sm transition-all disabled:opacity-50">
                        {saving ? <div className="w-4 h-4 border-2 border-slate-900/30 border-t-slate-900 rounded-full animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
                        Save
                    </button>
                </div>
            </div>
        </div>
    );
}

// ─── Schedule Meeting Modal ──────────────────────────────────────────────────

function ScheduleMeetingModal({ projectId, projectName, onClose }: { projectId: string; projectName: string; onClose: () => void }) {
    const [date, setDate] = useState('');
    const [time, setTime] = useState('');
    const [platform, setPlatform] = useState<'zoom' | 'meet'>('zoom');
    const [notes, setNotes] = useState('');
    const [confirmed, setConfirmed] = useState(false);
    const [meetingLink, setMeetingLink] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const handleSchedule = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSaving(true);
        try {
            const scheduledAt = new Date(`${date}T${time}`).toISOString();
            const res = await api.post(`/projects/${projectId}/meetings`, { platform, scheduledAt, notes: notes.trim() || undefined });
            setMeetingLink(res.data.meeting.meetingLink);
            setConfirmed(true);
        } catch (err: any) {
            setError(err.response?.data?.error || 'Failed to schedule meeting. Please try again.');
        } finally {
            setSaving(false);
        }
    };

    const platforms = [
        { id: 'zoom', label: 'Zoom', icon: '📹', color: 'rgba(37,99,235,0.15)', border: 'rgba(37,99,235,0.25)', active: 'text-blue-400' },
        { id: 'meet', label: 'Google Meet', icon: '🎥', color: 'rgba(52,211,153,0.10)', border: 'rgba(52,211,153,0.20)', active: 'text-emerald-400' },
    ];

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
            <div className="w-full max-w-md bg-[#0E1521] border border-white/10 rounded-2xl shadow-2xl overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06]">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-cyan-500/10 flex items-center justify-center">
                            <Calendar className="w-4 h-4 text-cyan-400" />
                        </div>
                        <div>
                            <h3 className="font-semibold text-white text-sm">Schedule Review Meeting</h3>
                            <p className="text-[10px] text-slate-500 truncate max-w-[200px]">{projectName}</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-1.5 hover:bg-white/5 rounded-lg text-slate-500 hover:text-white transition-all"><X className="w-4 h-4" /></button>
                </div>

                {!confirmed ? (
                    <form onSubmit={handleSchedule} className="p-5 space-y-5">
                        {error && <p className="text-xs text-red-400 bg-red-500/8 border border-red-500/15 rounded-xl px-3 py-2">{error}</p>}
                        {/* Platform Selector */}
                        <div>
                            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Platform</label>
                            <div className="grid grid-cols-2 gap-2">
                                {platforms.map(p => (
                                    <button key={p.id} type="button" onClick={() => setPlatform(p.id as any)}
                                        className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-all border"
                                        style={{ background: platform === p.id ? p.color : 'rgba(255,255,255,0.02)', borderColor: platform === p.id ? p.border : 'rgba(255,255,255,0.06)' }}>
                                        <span className="text-base">{p.icon}</span>
                                        <span className={`text-xs font-semibold ${platform === p.id ? p.active : 'text-slate-500'}`}>{p.label}</span>
                                        {platform === p.id && <CheckCircle className={`w-3 h-3 ml-auto ${p.active}`} />}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Date & Time */}
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Date</label>
                                <input type="date" required value={date} onChange={e => setDate(e.target.value)}
                                    className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-slate-200 focus:border-cyan-500/40 focus:outline-none transition-all [color-scheme:dark]" />
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Time</label>
                                <input type="time" required value={time} onChange={e => setTime(e.target.value)}
                                    className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-slate-200 focus:border-cyan-500/40 focus:outline-none transition-all [color-scheme:dark]" />
                            </div>
                        </div>

                        {/* Notes */}
                        <div>
                            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Notes (optional)</label>
                            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2}
                                placeholder="Agenda, specific timestamps to review..."
                                className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:border-cyan-500/40 focus:outline-none transition-all resize-none" />
                        </div>

                        <div className="flex gap-2.5 pt-1">
                            <button type="button" onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl text-sm font-medium text-slate-400 hover:text-slate-200 hover:bg-white/5 transition-all">Cancel</button>
                            <button type="submit" disabled={!date || !time || saving}
                                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 active:scale-95 text-slate-900 font-semibold text-sm transition-all disabled:opacity-40">
                                {saving ? <div className="w-4 h-4 border-2 border-slate-900/30 border-t-slate-900 rounded-full animate-spin" /> : <Calendar className="w-3.5 h-3.5" />}
                                {saving ? 'Scheduling...' : 'Schedule Meeting'}
                            </button>
                        </div>
                    </form>
                ) : (
                    <div className="p-6 text-center space-y-4">
                        <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/10 flex items-center justify-center ring-1 ring-emerald-500/20">
                            <CheckCircle className="w-7 h-7 text-emerald-400" />
                        </div>
                        <div>
                            <h4 className="text-white font-semibold text-base">Meeting Scheduled!</h4>
                            <p className="text-slate-500 text-xs mt-1">{date} at {time} · {platform === 'zoom' ? 'Zoom' : 'Google Meet'}</p>
                        </div>
                        <div className="bg-white/[0.03] border border-white/[0.07] rounded-xl p-4">
                            <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wide mb-2">Meeting Link</p>
                            <a href={meetingLink} target="_blank" rel="noopener noreferrer"
                                className="text-cyan-400 text-xs font-mono hover:underline break-all">{meetingLink}</a>
                        </div>
                        <p className="text-[11px] text-slate-600">📧 Email notifications sent to client and studio owner.</p>
                        <button onClick={onClose} className="w-full h-10 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-medium text-sm transition-all active:scale-[0.99]">Done</button>
                    </div>
                )}
            </div>
        </div>
    );
}


// ─── File Row ─────────────────────────────────────────────────────────────────

function FileRow({ file, project, user, onPreview, onEdit, onDelete, onDownload }: {
    file: ProjectFile; project: Project; user: any;
    onPreview: (f: ProjectFile) => void; onEdit: (f: ProjectFile) => void;
    onDelete: (f: ProjectFile) => void; onDownload: (f: ProjectFile) => void;
}) {
    // Owner can always manage; uploader identified by either relation or scalar FK
    const uploaderId = file.uploadedBy?.id ?? file.uploadedById;
    const canManage = user?.role === 'owner' || uploaderId === user?.id;
    const canDelete = canManage && !(user?.role === 'client' && file.fileType === 'final');
    const isMedia = file.mimeType?.startsWith('video/') || file.mimeType?.startsWith('image/')
        || /\.(mp4|mov|avi|mkv|webm|jpg|jpeg|png|gif|webp)$/i.test(file.fileName);

    return (
        <div className="group flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-150 hover:-translate-y-px hover:shadow-sm cursor-default"
            style={{ background: 'transparent' }}
            onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.04)')
            } onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>

            {/* Icon */}
            <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'rgba(255,255,255,0.04)' }}>
                <FileVideo className={`w-3.5 h-3.5 ${TYPE_ICON[file.fileType]}`} />
            </div>

            {/* Name + Meta */}
            <div className="flex-1 min-w-0">
                {/* Primary text — high contrast white */}
                <div className="text-sm font-medium truncate leading-tight" style={{ color: '#F9FAFB' }}>{file.fileName}</div>
                <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[11px]" style={{ color: 'rgba(255,255,255,0.40)' }}>{formatBytes(file.size)}</span>
                    <span style={{ color: 'rgba(255,255,255,0.18)' }}>·</span>
                    <span className="text-[11px]" style={{ color: 'rgba(255,255,255,0.40)' }}>{formatDate(file.createdAt)}</span>
                    {file.uploadedBy && file.uploadedBy.id !== user?.id && (
                        <>
                            <span style={{ color: 'rgba(255,255,255,0.18)' }}>·</span>
                            <span className="text-[11px]" style={{ color: 'rgba(255,255,255,0.40)' }}>{file.uploadedBy.name}</span>
                        </>
                    )}
                </div>
                {file.notes && <p className="text-[11px] mt-1 truncate" style={{ color: 'rgba(255,255,255,0.35)' }}>{file.notes}</p>}
                {file.externalLinks && file.externalLinks.length > 0 && (
                    <div className="flex gap-1.5 flex-wrap mt-1.5">
                        {file.externalLinks.map((link, idx) => (
                            <a key={idx} href={link.url} target="_blank" rel="noopener noreferrer"
                                className="text-[10px] flex items-center gap-1 px-2 py-0.5 rounded-md transition-all"
                                style={{ color: 'rgba(34,211,238,0.8)', background: 'rgba(34,211,238,0.06)', border: '1px solid rgba(34,211,238,0.12)' }}>
                                <LinkIcon className="w-2.5 h-2.5" />{link.name || 'Link'}
                            </a>
                        ))}
                    </div>
                )}
            </div>

            {/* Badge — fixed-width column so all rows align perfectly */}
            <span className={`shrink-0 w-16 text-center px-2 py-0.5 rounded-md text-[10px] font-semibold leading-5 ${TYPE_BADGE[file.fileType] || TYPE_BADGE['raw']}`}>
                {file.fileType}
            </span>
            {file.fileType === 'final' && project.payment?.status !== 'paid' && <Lock className="w-3 h-3 shrink-0" style={{ color: 'rgba(251,191,36,0.6)' }} />}

            {/* Actions — fade on hover; icons are white/50 by default, white on hover */}
            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all duration-150 shrink-0">
                {isMedia && (
                    <button onClick={() => onPreview(file)}
                        className="flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-medium active:scale-95 transition-all"
                        style={{ color: 'rgba(255,255,255,0.5)' }}
                        onMouseEnter={e => (e.currentTarget.style.color = '#fff')}
                        onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.5)')}
                        title="Preview">
                        <Eye className="w-3.5 h-3.5" /><span>Preview</span>
                    </button>
                )}
                {(file.fileType === 'export' || file.fileType === 'final') && (
                    <Link href={`/projects/${project.id}/review?file=${file.id}`}
                        className="flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-medium active:scale-95 transition-all"
                        style={{ color: 'rgba(255,255,255,0.5)' }}
                        onMouseEnter={e => (e.currentTarget.style.color = '#22d3ee')}
                        onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.5)')}>
                        <Play className="w-3.5 h-3.5" /><span>Review</span>
                    </Link>
                )}
                <button onClick={() => onDownload(file)}
                    className="h-7 w-7 flex items-center justify-center rounded-lg active:scale-95 transition-all"
                    style={{ color: 'rgba(255,255,255,0.5)' }}
                    onMouseEnter={e => (e.currentTarget.style.color = '#fff')}
                    onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.5)')}
                    title="Download"><Download className="w-3.5 h-3.5" /></button>
                {canManage && (
                    <button onClick={() => onEdit(file)}
                        className="h-7 w-7 flex items-center justify-center rounded-lg active:scale-95 transition-all"
                        style={{ color: 'rgba(255,255,255,0.5)' }}
                        onMouseEnter={e => (e.currentTarget.style.color = '#fff')}
                        onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.5)')}
                        title="Edit"><Edit2 className="w-3.5 h-3.5" /></button>
                )}
                {canDelete && (
                    <button onClick={() => onDelete(file)}
                        className="h-7 w-7 flex items-center justify-center rounded-lg active:scale-95 transition-all"
                        style={{ color: 'rgba(255,255,255,0.5)' }}
                        onMouseEnter={e => (e.currentTarget.style.color = '#F87171')}
                        onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.5)')}
                        title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                )}
            </div>
        </div>
    );
}

// ─── Section Header ───────────────────────────────────────────────────────────

function SectionHeader({ icon, label, count, badge }: { icon: React.ReactNode; label: string; count: number; badge?: string }) {
    const badgeStyle: Record<string, string> = {
        raw: '[background:rgba(96,165,250,0.12)] text-[#93C5FD]',
        wip: '[background:rgba(234,179,8,0.12)] text-[#FDE047]',
        final: '[background:rgba(52,211,153,0.12)] text-[#6EE7B7]',
    };
    return (
        <div className="flex items-center gap-2 px-1 mb-1">
            {icon}
            <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'rgba(255,255,255,0.5)' }}>{label}</span>
            {badge && <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ml-0.5 ${badgeStyle[badge] || ''}`}>{badge}</span>}
            <span className="ml-auto text-[10px]" style={{ color: 'rgba(255,255,255,0.22)' }}>{count} file{count !== 1 ? 's' : ''}</span>
        </div>
    );
}

// ─── Sidebar Card ─────────────────────────────────────────────────────────────

function SidebarSection({ icon, label, children, extra }: { icon: React.ReactNode; label: string; children: React.ReactNode; extra?: React.ReactNode }) {
    return (
        <div className="py-4 last:border-0" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            <div className="flex items-center justify-between mb-3 px-1">
                <div className="flex items-center gap-2">
                    {icon}
                    <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'rgba(255,255,255,0.35)' }}>{label}</span>
                </div>
                {extra}
            </div>
            {children}
        </div>
    );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export default function ProjectDetailPage() {
    const { id } = useParams<{ id: string }>();
    const { user } = useAuth();
    const router = useRouter();

    const [project, setProject] = useState<Project | null>(null);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [uploadType, setUploadType] = useState<'raw' | 'export' | 'final'>('raw');
    const [pendingFile, setPendingFile] = useState<File | null>(null);
    const [uploadNotes, setUploadNotes] = useState('');
    const [uploadLinks, setUploadLinks] = useState<{ name: string; url: string }[]>([]);
    const [uploadError, setUploadError] = useState('');
    const [studioMembers, setStudioMembers] = useState<any[]>([]);
    const [showAssignEditor, setShowAssignEditor] = useState(false);
    const [showShareClient, setShowShareClient] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [previewFile, setPreviewFile] = useState<ProjectFile | null>(null);
    const [editFile, setEditFile] = useState<ProjectFile | null>(null);
    const [deleteFile, setDeleteFile] = useState<ProjectFile | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
    const [showScheduleMeeting, setShowScheduleMeeting] = useState(false);
    const showToast = (message: string, type: 'success' | 'error') => setToast({ message, type });

    useEffect(() => {
        if (user?.role === 'client') setUploadType('raw');
        else if (user?.role === 'editor') setUploadType('export');
    }, [user]);

    const fetchProject = useCallback(async () => {
        try {
            const res = await api.get(`/projects/${id}`);
            setProject(res.data.project);
        } catch { router.push('/projects'); }
        finally { setLoading(false); }
    }, [id, router]);

    const fetchStudioMembers = useCallback(async () => {
        if (user?.role !== 'owner') return;
        try { const res = await api.get('/studio/members'); setStudioMembers(res.data.members); }
        catch { /* ignore */ }
    }, [user]);

    useEffect(() => { fetchProject(); fetchStudioMembers(); }, [fetchProject, fetchStudioMembers]);

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]; if (!file) return;
        setUploadError(''); setPendingFile(file); setUploadNotes(''); setUploadLinks([]);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const confirmUpload = async () => {
        if (!pendingFile) return;
        setUploading(true);
        const fd = new FormData();
        fd.append('file', pendingFile); fd.append('fileType', uploadType);
        if (uploadNotes.trim()) fd.append('notes', uploadNotes);
        if (uploadLinks.length) fd.append('externalLinks', JSON.stringify(uploadLinks.filter(l => l.name && l.url)));
        try {
            await api.post(`/files/${id}/upload`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
            setPendingFile(null); await fetchProject(); showToast('File uploaded.', 'success');
        } catch (err: any) { setUploadError(err.response?.data?.error || 'Upload failed'); }
        finally { setUploading(false); }
    };

    const handleDelete = async () => {
        if (!deleteFile) return; setDeleting(true);
        try {
            await api.delete(`/files/${deleteFile.id}`);
            setDeleteFile(null); await fetchProject(); showToast('File deleted.', 'success');
        } catch (err: any) { setDeleteFile(null); showToast(err.response?.data?.error || 'Delete failed.', 'error'); }
        finally { setDeleting(false); }
    };

    const handleSaveEdit = async (notes: string, links: { name: string; url: string }[]) => {
        if (!editFile) return;
        try {
            await api.patch(`/files/${editFile.id}`, { notes, externalLinks: JSON.stringify(links.filter(l => l.name && l.url)) });
            setEditFile(null); await fetchProject(); showToast('Updated.', 'success');
        } catch (err: any) { showToast(err.response?.data?.error || 'Update failed.', 'error'); }
    };

    const handleDownload = (file: ProjectFile) => {
        if (file.fileType === 'final' && project?.payment?.status !== 'paid') { showToast('Payment required to download final files.', 'error'); return; }
        const token = typeof window !== 'undefined' ? localStorage.getItem('editflow_token') : '';
        const base = process.env.NEXT_PUBLIC_API_URL?.replace('/api', '') || '';
        window.open(`${base}/api/files/${file.id}/download${token ? `?token=${token}` : ''}`, '_blank');
    };

    const handleDeleteProject = async () => {
        if (!confirm('Delete this project? This cannot be undone.')) return;
        await api.delete(`/projects/${id}`); router.push('/projects');
    };

    const handlePromoteToFinal = async (file: ProjectFile) => {
        try {
            await api.patch(`/files/${file.id}`, { fileType: 'review' });
            await fetchProject();
            showToast(`"${file.fileName}" submitted for client review.`, 'success');
        } catch (err: any) {
            showToast(err.response?.data?.error || 'Failed to submit for review.', 'error');
        }
    };

    if (loading) return (
        <AppLayout><div className="flex items-center justify-center h-64">
            <div className="w-7 h-7 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
        </div></AppLayout>
    );
    if (!project) return null;

    const allFiles = project.files || [];
    const clientFiles = allFiles.filter(f => f.fileType === 'raw' && (f.uploadedBy?.role === 'client' || (!f.uploadedBy && user?.role === 'client')));
    // Editor raw + export files = private workspace (not yet submitted to client)
    const editorWorkspaceFiles = allFiles.filter(f =>
        (f.fileType === 'raw' || f.fileType === 'export') &&
        f.uploadedBy && f.uploadedBy.role !== 'client'
    );
    // Final Review = ONLY explicitly-final files (intentionally approved by client)
    const finalFiles = allFiles.filter(f => f.fileType === 'final');
    // Active Review = 'review' files awaiting client approval
    const reviewFiles = allFiles.filter(f => f.fileType === 'review');

    const revisionPct = Math.min((project.revisionUsed / project.revisionLimit) * 100, 100);
    const revisionDanger = project.revisionUsed >= project.revisionLimit;
    const rowProps = { project, user, onPreview: setPreviewFile, onEdit: setEditFile, onDelete: setDeleteFile, onDownload: handleDownload };

    return (
        <AppLayout>
            <div className="space-y-0">
                {/* ── Header ── */}
                <div className="flex items-start justify-between gap-4 pb-5">
                    <div className="flex items-start gap-3">
                        <Link href="/projects" className="mt-0.5 p-1.5 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-white/5 transition-all">
                            <ArrowLeft className="w-4 h-4" />
                        </Link>
                        <div>
                            <div className="flex items-center gap-2.5 flex-wrap">
                                <h2 className="text-lg font-bold text-white">{project.name}</h2>
                                {/* Dynamic Status Stepper */}
                                <div className="flex items-center gap-2 ml-4">
                                    {['Brief', 'Drafting', 'In Review', 'Approved'].map((step, idx) => {
                                        // Determine active step based on state
                                        let activeStep = 'Brief';
                                        if (project.status === 'completed') activeStep = 'Approved';
                                        else if (project.status === 'review' || reviewFiles.length > 0) activeStep = 'In Review';
                                        else if (editorWorkspaceFiles.length > 0) activeStep = 'Drafting';

                                        const isActive = activeStep === step;
                                        const isPast = ['Brief', 'Drafting', 'In Review', 'Approved'].indexOf(activeStep) > idx;

                                        return (
                                            <div key={idx} className="flex items-center gap-2 opacity-90">
                                                <span className={`text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full transition-all ${isActive ? 'bg-cyan-500 shadow-[0_0_12px_rgba(6,182,212,0.4)] text-slate-900 scale-105' : isPast ? 'bg-white/10 text-white' : 'text-slate-500'}`}>
                                                    {step}
                                                </span>
                                                {idx < 3 && <span className={`h-px w-3 ${isPast ? 'bg-white/20' : 'bg-white/5'}`} />}
                                            </div>
                                        );
                                    })}
                                </div>
                                {project.payment && (
                                    <span className={getStatusColor(project.payment.status)}>
                                        {project.payment.status === 'paid' ? <><CheckCircle className="w-3 h-3" /> paid</> : <><AlertCircle className="w-3 h-3" /> payment pending</>}
                                    </span>
                                )}
                            </div>
                            {project.description && <p className="text-slate-500 text-sm mt-0.5">{project.description}</p>}
                            <div className="flex items-center gap-3 mt-1.5 text-[11px] text-slate-600">
                                <span>Created {formatDate(project.createdAt)}</span>
                                {project.deadline && <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{formatDate(project.deadline)}</span>}
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        {/* Schedule Meeting — always visible to owner/client */}
                        {(user?.role === 'owner' || user?.role === 'client') && (
                            <button onClick={() => setShowScheduleMeeting(true)}
                                className="flex items-center gap-1.5 h-8 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.10] border border-white/[0.08] active:scale-95 text-slate-300 hover:text-white font-medium text-xs transition-all">
                                <Calendar className="w-3.5 h-3.5" /> Schedule Meeting
                            </button>
                        )}
                        {/* Open Video Review Session — only when review files exist */}
                        {(reviewFiles.length > 0 || finalFiles.length > 0) && (
                            <Link href={`/projects/${id}/review`}
                                className="flex items-center gap-1.5 h-8 px-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 active:scale-95 text-slate-900 font-semibold text-xs transition-all shadow-lg shadow-cyan-900/20">
                                <Play className="w-3.5 h-3.5" /> Review Session
                            </Link>
                        )}
                        {user?.role === 'owner' && (
                            <button onClick={handleDeleteProject}
                                className="h-8 w-8 flex items-center justify-center rounded-xl text-slate-600 hover:text-red-400 hover:bg-red-400/8 active:scale-95 transition-all">
                                <Trash2 className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>
                </div>

                {/* ── Deadline Bar ── */}
                <DeadlineBar createdAt={project.createdAt} deadline={project.deadline} />

                {/* ── Active Review Hero ── */}
                {reviewFiles.length > 0 && (
                    <div className="mt-6 mb-2 rounded-2xl border border-cyan-500/20 bg-cyan-500/5 p-6 shadow-2xl overflow-hidden relative group">
                        <div className="absolute top-0 right-0 p-4 opacity-10">
                            <Star className="w-32 h-32 text-cyan-500" />
                        </div>
                        <div className="flex items-center gap-2 mb-4 relative z-10">
                            <div className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
                            <h3 className="text-sm font-bold text-cyan-400 tracking-wide uppercase">Active Review</h3>
                            <span className="text-[11px] text-slate-400 ml-2">Needs Client Attention</span>
                        </div>

                        <div className="grid gap-4 relative z-10">
                            {reviewFiles.map(f => (
                                <div key={f.id} className="bg-slate-900/50 border border-white/5 rounded-xl p-4">
                                    <FileRow file={f} {...rowProps} />
                                    <div className="flex items-center gap-3 mt-4 px-12 md:px-[60px]">
                                        {/* Review Actions */}
                                        {(user?.role === 'client' || user?.role === 'owner') ? (
                                            <>
                                                <button onClick={async () => {
                                                    if (confirm('Approve this deliverable? This will lock it as Final.')) {
                                                        await api.patch(`/files/${f.id}`, { fileType: 'final' });
                                                        await fetchProject();
                                                    }
                                                }} className="flex-1 max-w-[200px] h-9 flex justify-center items-center gap-2 bg-emerald-500 hover:bg-emerald-400 active:scale-95 transition-all text-slate-900 rounded-xl font-semibold shadow-[0_0_15px_rgba(16,185,129,0.3)]">
                                                    <CheckCircle className="w-4 h-4" /> Approve Deliverable
                                                </button>
                                                <Link href={`/projects/${id}/review`} className="flex-1 max-w-[200px] h-9 flex justify-center items-center gap-2 bg-white/5 border border-white/10 hover:bg-white/10 active:scale-95 transition-all text-slate-200 rounded-xl font-medium">
                                                    <MessageSquare className="w-4 h-4" /> Request Revision
                                                </Link>
                                            </>
                                        ) : (
                                            <p className="text-xs text-slate-400 italic flex items-center gap-1.5">
                                                <Clock className="w-3 h-3" /> Waiting for client approval or feedback...
                                            </p>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 pt-5">
                    {/* ── Left: Files ── */}
                    <div className="lg:col-span-2 space-y-6">

                        {/* Upload panel */}
                        {user?.role !== 'owner' && (
                            <div>
                                <SectionHeader icon={<Upload className="w-3.5 h-3.5 text-slate-500" />} label="Upload File" count={0} />
                                <div className="mt-2">
                                    {uploadError && (
                                        <div className="flex items-center gap-2 bg-red-400/8 border border-red-400/15 rounded-xl px-4 py-3 text-red-400 text-xs mb-3">
                                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />{uploadError}
                                        </div>
                                    )}
                                    <div className="flex items-center gap-3">
                                        <div className="flex gap-1.5">
                                            {(user?.role === 'client' ? ['raw'] : ['export', 'final']).map(t => (
                                                <button key={t} onClick={() => setUploadType(t as any)} disabled={!!pendingFile}
                                                    className={`h-7 px-3 rounded-lg text-xs font-semibold capitalize transition-all disabled:opacity-40 ${uploadType === t ? TYPE_BADGE[t] : 'text-slate-500 hover:text-slate-300 hover:bg-white/5'}`}>
                                                    {t}
                                                </button>
                                            ))}
                                        </div>
                                        <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileSelect} accept="video/*,image/*,.pdf,.zip" />
                                        {!pendingFile && (
                                            <button onClick={() => fileInputRef.current?.click()} disabled={uploading}
                                                className="ml-auto flex items-center gap-1.5 h-8 px-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 active:scale-95 text-slate-900 font-semibold text-xs transition-all disabled:opacity-50">
                                                <Upload className="w-3.5 h-3.5" /> Choose File
                                            </button>
                                        )}
                                    </div>
                                    {pendingFile && (
                                        <div className="mt-3 p-4 bg-white/[0.03] border border-white/8 rounded-xl space-y-3">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2 text-sm text-cyan-400 font-medium">
                                                    <FileVideo className="w-4 h-4" />{pendingFile.name}
                                                </div>
                                                <span className="text-[11px] text-slate-600">{formatBytes(pendingFile.size)}</span>
                                            </div>
                                            <textarea className="w-full bg-white/[0.04] border border-white/8 rounded-xl p-3 text-sm text-slate-200 placeholder:text-slate-600 focus:border-cyan-500/40 focus:outline-none min-h-[72px] resize-none transition-all"
                                                placeholder="Notes, timestamps, instructions..."
                                                value={uploadNotes} onChange={e => setUploadNotes(e.target.value)} />
                                            <div className="flex gap-2.5">
                                                <button onClick={() => { setPendingFile(null); setUploadNotes(''); setUploadLinks([]); setUploadError(''); }}
                                                    className="flex-1 h-8 rounded-xl text-sm font-medium text-slate-400 hover:text-slate-200 hover:bg-white/5 transition-all">Cancel</button>
                                                <button onClick={confirmUpload} disabled={uploading}
                                                    className="flex-1 h-8 flex items-center justify-center gap-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 active:scale-95 text-slate-900 font-semibold text-sm transition-all disabled:opacity-50">
                                                    {uploading ? <><div className="w-3.5 h-3.5 border-2 border-slate-900/30 border-t-slate-900 rounded-full animate-spin" /> Uploading...</> : <><Upload className="w-3.5 h-3.5" /> Confirm</>}
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* ── Client Submissions ── */}
                        <div>
                            <SectionHeader icon={<FolderOpen className="w-3.5 h-3.5 text-blue-400" />} label="Client Submissions" count={clientFiles.length} badge="raw" />
                            <div className="mt-1">
                                {clientFiles.length === 0 ? (
                                    <div className="px-4 py-8 text-center text-slate-600 text-xs">No client uploads yet.</div>
                                ) : (
                                    <div>{clientFiles.map(f => <FileRow key={f.id} file={f} {...rowProps} />)}</div>
                                )}
                            </div>
                        </div>

                        {/* ── Editor Workspace (private — not visible to clients) ── */}
                        {(user?.role === 'editor' || user?.role === 'owner') && (
                            <div>
                                <div className="flex items-center gap-2 mb-1">
                                    <SectionHeader icon={<Zap className="w-3.5 h-3.5 text-amber-400" />} label="Editor Workspace" count={editorWorkspaceFiles.length} badge="wip" />
                                </div>
                                {/* Context pill: client never sees this section */}
                                <p className="px-1 mb-2 text-[10px]" style={{ color: 'rgba(255,255,255,0.25)' }}>
                                    Private — only you and the studio owner can see files here. Upload exports here, then submit when ready.
                                </p>
                                <div className="mt-1">
                                    {editorWorkspaceFiles.length === 0 ? (
                                        <div className="px-4 py-8 text-center">
                                            <Zap className="w-7 h-7 mx-auto mb-2" style={{ color: 'rgba(255,255,255,0.15)' }} />
                                            <p className="text-xs font-medium" style={{ color: 'rgba(255,255,255,0.35)' }}>Your workspace is empty</p>
                                            <p className="text-[11px] mt-1" style={{ color: 'rgba(255,255,255,0.20)' }}>Upload an export above. It stays private until you submit it for review.</p>
                                        </div>
                                    ) : (
                                        <div className="space-y-1">
                                            {editorWorkspaceFiles.map(f => (
                                                <div key={f.id}>
                                                    <FileRow file={f} {...rowProps} />
                                                    {/* Submit for Review CTA — only on export files */}
                                                    {f.fileType === 'export' && (
                                                        <div className="flex items-center gap-2 px-4 pb-2.5">
                                                            <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.04)' }} />
                                                            <button
                                                                onClick={() => {
                                                                    if (confirm(`Submit "${f.fileName}" for client review? This will make it visible to the client.`)) {
                                                                        handlePromoteToFinal(f);
                                                                    }
                                                                }}
                                                                className="flex items-center gap-1.5 h-6 px-3 rounded-lg text-[10px] font-semibold transition-all active:scale-95"
                                                                style={{ background: 'rgba(52,211,153,0.10)', color: '#6EE7B7', border: '1px solid rgba(52,211,153,0.15)' }}
                                                                onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = 'rgba(52,211,153,0.18)'; }}
                                                                onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'rgba(52,211,153,0.10)'; }}>
                                                                <CheckCircle className="w-3 h-3" />
                                                                Submit for Client Review
                                                            </button>
                                                            <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.04)' }} />
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* ── Final Deliverables ── */}
                        <div>
                            <SectionHeader icon={<Star className="w-3.5 h-3.5 text-emerald-400" />} label="Approved Deliverables" count={finalFiles.length} badge="final" />
                            <p className="px-1 mb-2 text-[10px]" style={{ color: 'rgba(255,255,255,0.25)' }}>
                                {user?.role === 'editor' || user?.role === 'owner'
                                    ? 'Client-approved deliverables. Ready for download.'
                                    : 'Your approved final deliverables.'}
                            </p>
                            <div className="mt-1">
                                {finalFiles.length === 0 ? (
                                    <div className="px-4 py-10 text-center">
                                        <Film className="w-8 h-8 mx-auto mb-2" style={{ color: 'rgba(255,255,255,0.12)' }} />
                                        <p className="text-xs font-medium" style={{ color: 'rgba(255,255,255,0.35)' }}>
                                            {user?.role === 'client' ? 'Nothing to review yet' : 'No deliverables submitted yet'}
                                        </p>
                                        <p className="text-[11px] mt-1" style={{ color: 'rgba(255,255,255,0.20)' }}>
                                            {user?.role === 'client'
                                                ? 'Your editor will submit their work here when ready for your feedback.'
                                                : 'Upload an export in your workspace above, then use \'Submit for Client Review\' when ready.'}
                                        </p>
                                    </div>
                                ) : (
                                    <>
                                        <div className="rounded-xl border border-emerald-500/10 bg-emerald-400/[0.03] overflow-hidden">
                                            {finalFiles.map((f, i) => (
                                                <div key={f.id} className={i > 0 ? 'border-t border-emerald-500/8' : ''}>
                                                    <FileRow file={f} {...rowProps} />
                                                </div>
                                            ))}
                                        </div>
                                        {(user?.role === 'client' || user?.role === 'owner') && (
                                            <div className="mt-3">
                                                <Link href={`/projects/${id}/review`}
                                                    className="flex items-center justify-center gap-2 w-full h-9 rounded-xl border border-emerald-500/20 bg-emerald-400/5 hover:bg-emerald-400/10 text-emerald-400 font-semibold text-xs transition-all active:scale-[0.99]">
                                                    <Play className="w-3.5 h-3.5" /> Open Full Review Session
                                                </Link>
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* ── Right: Sidebar ── */}
                    <div className="border-l border-white/[0.04] pl-6">
                        {/* Revisions */}
                        <SidebarSection icon={<RefreshCw className="w-3.5 h-3.5 text-slate-500" />} label="Revisions">
                            <div className="text-center py-2">
                                <div className={`text-2xl font-bold tracking-tight ${revisionDanger ? 'text-red-400' : 'text-slate-100'}`}>
                                    {project.revisionUsed}
                                    <span className="text-slate-600 text-base font-normal">/{project.revisionLimit === 999 ? '∞' : project.revisionLimit}</span>
                                </div>
                                <div className="text-[11px] text-slate-600 mt-0.5">revisions used</div>
                            </div>
                            <div className="h-1 bg-white/5 rounded-full overflow-hidden mt-2">
                                <div className={`h-full rounded-full transition-all duration-500 ${revisionDanger ? 'bg-red-500' : revisionPct > 70 ? 'bg-amber-400' : 'bg-cyan-500'}`}
                                    style={{ width: `${revisionPct}%` }} />
                            </div>
                            {revisionDanger && <p className="text-[11px] text-red-400/80 mt-2 text-center">Revision limit reached</p>}
                        </SidebarSection>

                        {/* Team */}
                        <SidebarSection icon={<Users className="w-3.5 h-3.5 text-slate-500" />} label="Team"
                            extra={user?.role === 'owner' && (
                                <button onClick={() => setShowAssignEditor(true)}
                                    className="h-6 w-6 flex items-center justify-center rounded-lg text-slate-600 hover:text-cyan-400 hover:bg-cyan-400/8 transition-all active:scale-95">
                                    <UserPlus className="w-3.5 h-3.5" />
                                </button>
                            )}>
                            {!project.members?.filter(m => m.role === 'editor').length
                                ? <p className="text-[11px] text-slate-600 italic">No editors assigned yet.</p>
                                : <div className="space-y-1.5">
                                    {project.members.filter(m => m.role === 'editor').map(m => (
                                        <div key={m.user.id} className="flex items-center gap-2.5 py-1">
                                            <div className="w-6 h-6 rounded-full bg-white/5 flex items-center justify-center text-[10px] text-slate-400 font-bold">{m.user.name.charAt(0)}</div>
                                            <span className="text-xs text-slate-300 flex-1 min-w-0 truncate">{m.user.name}</span>
                                            {user?.role === 'owner' && (
                                                <button onClick={async () => { await api.delete(`/projects/${id}/remove-editor/${m.user.id}`); fetchProject(); }}
                                                    className="text-slate-700 hover:text-red-400 transition-colors p-0.5 active:scale-95">
                                                    <X className="w-3 h-3" />
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                </div>}
                        </SidebarSection>

                        {/* Client Access */}
                        <SidebarSection icon={<Shield className="w-3.5 h-3.5 text-slate-500" />} label="Client Access"
                            extra={user?.role === 'owner' && (
                                <button onClick={() => setShowShareClient(true)}
                                    className="h-6 w-6 flex items-center justify-center rounded-lg text-slate-600 hover:text-cyan-400 hover:bg-cyan-400/8 transition-all active:scale-95">
                                    <UserPlus className="w-3.5 h-3.5" />
                                </button>
                            )}>
                            {!project.members?.filter(m => m.role === 'client').length
                                ? <p className="text-[11px] text-slate-600 italic">Not shared with any clients.</p>
                                : <div className="space-y-1.5">
                                    {project.members.filter(m => m.role === 'client').map(m => (
                                        <div key={m.user.id} className="flex items-center gap-2.5 py-1">
                                            <div className="w-6 h-6 rounded-full bg-white/5 flex items-center justify-center text-[10px] text-slate-400 font-bold">{m.user.name.charAt(0)}</div>
                                            <span className="text-xs text-slate-300 flex-1 min-w-0 truncate">{m.user.name}</span>
                                            {user?.role === 'owner' && (
                                                <button onClick={async () => { await api.delete(`/projects/${id}/remove-client/${m.user.id}`); fetchProject(); }}
                                                    className="text-slate-700 hover:text-red-400 transition-colors p-0.5 active:scale-95">
                                                    <X className="w-3 h-3" />
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                </div>}
                        </SidebarSection>

                        {/* Payment */}
                        <SidebarSection icon={<AlertCircle className="w-3.5 h-3.5 text-slate-500" />} label="Payment">
                            {project.payment ? (
                                <div className="space-y-2">
                                    <div className="flex justify-between items-center">
                                        <span className="text-[11px] text-slate-600">Status</span>
                                        <span className={getStatusColor(project.payment.status)}>{project.payment.status}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-[11px] text-slate-600">Amount</span>
                                        <span className="text-xs font-semibold text-slate-200">${project.payment.amount}</span>
                                    </div>
                                    {project.payment.note && <p className="text-[11px] text-slate-600 italic mt-1">{project.payment.note}</p>}
                                </div>
                            ) : <p className="text-[11px] text-slate-600 italic">No payment record yet.</p>}
                        </SidebarSection>

                        {/* Client Orders */}
                        <SidebarSection icon={<Package className="w-3.5 h-3.5 text-slate-500" />} label="Orders">
                            <ClientOrders
                                projectId={id}
                                userRole={user?.role || ''}
                                userId={user?.id || ''}
                            />
                        </SidebarSection>

                        {/* Comments */}
                        <SidebarSection icon={<MessageSquare className="w-3.5 h-3.5 text-slate-500" />} label="Comments">
                            {project.comments?.length ? (
                                <div className="space-y-2 max-h-44 overflow-y-auto">
                                    {project.comments.slice(0, 5).map(c => (
                                        <div key={c.id} className="rounded-xl bg-white/[0.03] border border-white/5 px-3 py-2.5">
                                            <div className="flex items-center justify-between mb-1.5">
                                                <span className="text-[11px] font-semibold text-slate-300">{c.user?.name}</span>
                                                <span className="text-[10px] text-slate-600 font-mono">
                                                    {Math.floor(c.timestamp / 60).toString().padStart(2, '0')}:{Math.floor(c.timestamp % 60).toString().padStart(2, '0')}
                                                </span>
                                            </div>
                                            <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">{c.commentText}</p>
                                        </div>
                                    ))}
                                </div>
                            ) : <p className="text-[11px] text-slate-600 italic">No comments yet.</p>}
                            {finalFiles.length > 0 && (
                                <Link href={`/projects/${id}/review`}
                                    className="flex items-center gap-1.5 mt-3 h-7 px-3 rounded-lg w-full justify-center text-[11px] font-medium text-slate-500 hover:text-slate-200 hover:bg-white/5 transition-all border border-white/5 hover:border-white/10">
                                    <Play className="w-3 h-3" /> Open Review
                                </Link>
                            )}
                        </SidebarSection>
                    </div>
                </div>
            </div>

            {/* ── Modals ── */}
            {previewFile && <VideoPreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />}
            {editFile && <EditDescModal file={editFile} onSave={handleSaveEdit} onClose={() => setEditFile(null)} />}
            {deleteFile && <DeleteModal fileName={deleteFile.fileName} loading={deleting} onConfirm={handleDelete} onCancel={() => setDeleteFile(null)} />}
            {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
            {showScheduleMeeting && project && (
                <ScheduleMeetingModal projectId={id} projectName={project.name} onClose={() => setShowScheduleMeeting(false)} />
            )}
            {showAssignEditor && (
                <AssignMemberModal title="Assign Editor" projectId={id} members={studioMembers.filter(m => m.role === 'editor')}
                    onClose={() => setShowAssignEditor(false)}
                    onAssign={async uid => { await api.post(`/projects/${id}/assign-editor`, { userId: uid }); fetchProject(); setShowAssignEditor(false); }} />
            )}
            {showShareClient && (
                <AssignMemberModal title="Share with Client" projectId={id} members={studioMembers.filter(m => m.role === 'client')}
                    onClose={() => setShowShareClient(false)}
                    onAssign={async uid => { await api.post(`/projects/${id}/share-client`, { userId: uid }); fetchProject(); setShowShareClient(false); }} />
            )}
        </AppLayout>
    );
}

// ─── Assign Member Modal ──────────────────────────────────────────────────────

function AssignMemberModal({ title, projectId, members, onClose, onAssign }: {
    title: string; projectId: string; members: any[];
    onClose: () => void; onAssign: (userId: string) => Promise<void>;
}) {
    const [inviteEmail, setInviteEmail] = useState('');
    const [inviting, setInviting] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const handleInvite = async (e: React.FormEvent) => {
        e.preventDefault(); if (!inviteEmail) return;
        setError(''); setSuccess(''); setInviting(true);
        try {
            const role = title.toLowerCase().includes('editor') ? 'editor' : 'client';
            await api.post('/studio/invite', { email: inviteEmail, role, projectId });
            setSuccess(`Invite sent to ${inviteEmail}!`); setInviteEmail('');
        } catch (err: any) { setError(err.response?.data?.error || 'Failed to send invite'); }
        finally { setInviting(false); }
    };
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-md bg-slate-900 border border-white/10 rounded-2xl shadow-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-white/5 flex items-center justify-between">
                    <h3 className="font-semibold text-white text-sm">{title}</h3>
                    <button onClick={onClose} className="p-1.5 hover:bg-white/5 rounded-lg text-slate-500 hover:text-white transition-all"><X className="w-4 h-4" /></button>
                </div>
                <div className="p-5 space-y-5">
                    <div>
                        <p className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-2.5">Studio Members</p>
                        {!members.length
                            ? <div className="text-center py-5 text-[11px] text-slate-600 border border-dashed border-white/8 rounded-xl">No matching members.</div>
                            : <div className="space-y-1.5 max-h-48 overflow-y-auto">
                                {members.map(m => (
                                    <button key={m.id} onClick={() => onAssign(m.id)}
                                        className="w-full flex items-center gap-3 p-3 hover:bg-white/[0.04] rounded-xl transition-all text-left group">
                                        <div className="w-8 h-8 rounded-full bg-cyan-400/8 flex items-center justify-center text-xs text-cyan-400 font-bold">{m.name.charAt(0)}</div>
                                        <div className="flex-1 min-w-0">
                                            <div className="text-sm font-medium text-slate-200 truncate">{m.name}</div>
                                            <div className="text-[10px] text-slate-600">{m.email}</div>
                                        </div>
                                        <span className="text-[10px] text-cyan-500 font-semibold opacity-0 group-hover:opacity-100 transition-opacity">Assign →</span>
                                    </button>
                                ))}
                            </div>}
                    </div>
                    <div className="h-px bg-white/5" />
                    <div>
                        <p className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-2.5">Invite via Email</p>
                        <form onSubmit={handleInvite} className="space-y-2.5">
                            <div className="relative">
                                <input type="email" placeholder="colleague@email.com" value={inviteEmail}
                                    onChange={e => setInviteEmail(e.target.value)}
                                    className="w-full bg-white/[0.04] border border-white/8 rounded-xl px-4 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:border-cyan-500/40 focus:outline-none transition-all pr-16" required />
                                <button type="submit" disabled={inviting || !inviteEmail}
                                    className="absolute right-1.5 top-1.5 h-7 px-3 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-900 rounded-lg text-xs font-bold transition-all active:scale-95">
                                    {inviting ? '...' : 'Send'}
                                </button>
                            </div>
                            {error && <p className="text-[11px] text-red-400 flex items-center gap-1"><AlertCircle className="w-3 h-3" />{error}</p>}
                            {success && <p className="text-[11px] text-emerald-400 flex items-center gap-1"><CheckCircle className="w-3 h-3" />{success}</p>}
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
}
