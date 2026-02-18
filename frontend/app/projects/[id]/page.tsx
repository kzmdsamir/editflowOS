'use client';

import { useEffect, useState, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import AppLayout from '@/components/layout/AppLayout';
import api from '@/lib/api';
import { Project, ProjectFile } from '@/lib/types';
import { formatDate, formatBytes, getStatusColor } from '@/lib/utils';
import {
    ArrowLeft,
    FileVideo,
    Upload,
    Download,
    Trash2,
    MessageSquare,
    Play,
    Lock,
    AlertCircle,
    CheckCircle,
    RefreshCw,
    X,
} from 'lucide-react';

const FILE_TYPE_COLORS: Record<string, string> = {
    raw: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    export: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    final: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
};

export default function ProjectDetailPage() {
    const { id } = useParams<{ id: string }>();
    const router = useRouter();
    const [project, setProject] = useState<Project | null>(null);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [uploadType, setUploadType] = useState<'raw' | 'export' | 'final'>('raw');
    const [uploadError, setUploadError] = useState('');
    const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const fetchProject = async () => {
        try {
            const res = await api.get(`/projects/${id}`);
            setProject(res.data.project);
        } catch {
            router.push('/projects');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchProject(); }, [id]);

    const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadError('');
        setUploading(true);
        const formData = new FormData();
        formData.append('file', file);
        formData.append('fileType', uploadType);
        try {
            await api.post(`/files/${id}/upload`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            await fetchProject();
        } catch (err: unknown) {
            const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Upload failed';
            setUploadError(msg);
        } finally {
            setUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleDelete = async (fileId: string) => {
        try {
            await api.delete(`/files/${fileId}`);
            await fetchProject();
        } catch { /* ignore */ }
        setDeleteConfirm(null);
    };

    const handleDownload = async (file: ProjectFile) => {
        if (file.fileType === 'final' && project?.payment?.status !== 'paid') {
            alert('Payment required to download final files. Payment integration is under development.');
            return;
        }
        window.open(`/api/files/${file.id}/download`, '_blank');
    };

    const handleDeleteProject = async () => {
        if (!confirm('Delete this project? This cannot be undone.')) return;
        await api.delete(`/projects/${id}`);
        router.push('/projects');
    };

    if (loading) {
        return (
            <AppLayout>
                <div className="flex items-center justify-center h-64">
                    <div className="w-8 h-8 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
                </div>
            </AppLayout>
        );
    }

    if (!project) return null;

    const revisionPct = Math.min((project.revisionUsed / project.revisionLimit) * 100, 100);
    const revisionDanger = project.revisionUsed >= project.revisionLimit;

    return (
        <AppLayout>
            <div className="space-y-6">
                {/* Header */}
                <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-4">
                        <Link href="/projects" className="btn-ghost mt-1">
                            <ArrowLeft className="w-4 h-4" />
                        </Link>
                        <div>
                            <div className="flex items-center gap-3 flex-wrap">
                                <h2 className="text-xl font-bold text-white">{project.name}</h2>
                                <span className={getStatusColor(project.status)}>{project.status}</span>
                                {project.payment && (
                                    <span className={getStatusColor(project.payment.status)}>
                                        {project.payment.status === 'paid' ? (
                                            <><CheckCircle className="w-3 h-3" /> paid</>
                                        ) : (
                                            <><AlertCircle className="w-3 h-3" /> payment pending</>
                                        )}
                                    </span>
                                )}
                            </div>
                            {project.description && (
                                <p className="text-slate-400 text-sm mt-1">{project.description}</p>
                            )}
                            <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
                                <span>Created {formatDate(project.createdAt)}</span>
                                {project.deadline && <span>Due {formatDate(project.deadline)}</span>}
                                {project.client && <span>Client: {project.client.name}</span>}
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <Link href={`/projects/${id}/review`} className="btn-secondary">
                            <Play className="w-4 h-4" /> Video Review
                        </Link>
                        <button onClick={handleDeleteProject} className="btn-ghost text-red-400 hover:text-red-300 hover:bg-red-500/10">
                            <Trash2 className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Left: Files */}
                    <div className="lg:col-span-2 space-y-4">
                        {/* Upload */}
                        <div className="card border-slate-700">
                            <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
                                <Upload className="w-4 h-4 text-cyan-400" /> Upload File
                            </h3>
                            {uploadError && (
                                <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-red-400 text-sm mb-4">
                                    <AlertCircle className="w-4 h-4 shrink-0" /> {uploadError}
                                </div>
                            )}
                            <div className="flex items-center gap-3">
                                <div className="flex gap-1.5">
                                    {(['raw', 'export', 'final'] as const).map((t) => (
                                        <button
                                            key={t}
                                            onClick={() => setUploadType(t)}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize border transition-all ${uploadType === t
                                                    ? FILE_TYPE_COLORS[t]
                                                    : 'bg-slate-800 text-slate-400 border-slate-700 hover:border-slate-600'
                                                }`}
                                        >
                                            {t}
                                        </button>
                                    ))}
                                </div>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    className="hidden"
                                    onChange={handleUpload}
                                    accept="video/*,image/*,.pdf,.zip"
                                />
                                <button
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={uploading}
                                    className="btn-primary ml-auto disabled:opacity-50"
                                >
                                    {uploading ? (
                                        <><div className="w-4 h-4 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" /> Uploading...</>
                                    ) : (
                                        <><Upload className="w-4 h-4" /> Choose File</>
                                    )}
                                </button>
                            </div>
                        </div>

                        {/* File list */}
                        <div className="card border-slate-700">
                            <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
                                <FileVideo className="w-4 h-4 text-cyan-400" />
                                Files
                                <span className="ml-auto text-xs text-slate-500 font-normal">{project.files?.length || 0} files</span>
                            </h3>
                            {!project.files?.length ? (
                                <div className="text-center py-8 text-slate-500 text-sm">No files uploaded yet</div>
                            ) : (
                                <div className="space-y-2">
                                    {project.files.map((file) => (
                                        <div key={file.id} className="flex items-center gap-3 p-3 bg-slate-900 rounded-xl border border-slate-700 group">
                                            <FileVideo className="w-4 h-4 text-slate-500 shrink-0" />
                                            <div className="flex-1 min-w-0">
                                                <div className="text-sm text-slate-200 truncate">{file.fileName}</div>
                                                <div className="text-xs text-slate-500">{formatBytes(file.size)} · {formatDate(file.createdAt)}</div>
                                            </div>
                                            <span className={`badge border text-xs ${FILE_TYPE_COLORS[file.fileType]}`}>{file.fileType}</span>
                                            {file.fileType === 'final' && project.payment?.status !== 'paid' && (
                                                <Lock className="w-3.5 h-3.5 text-amber-400" />
                                            )}
                                            <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button
                                                    onClick={() => handleDownload(file)}
                                                    className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-all"
                                                    title="Download"
                                                >
                                                    <Download className="w-3.5 h-3.5" />
                                                </button>
                                                {deleteConfirm === file.id ? (
                                                    <div className="flex gap-1">
                                                        <button onClick={() => handleDelete(file.id)} className="p-1.5 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30">
                                                            <CheckCircle className="w-3.5 h-3.5" />
                                                        </button>
                                                        <button onClick={() => setDeleteConfirm(null)} className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400">
                                                            <X className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <button
                                                        onClick={() => setDeleteConfirm(file.id)}
                                                        className="p-1.5 rounded-lg hover:bg-red-500/10 text-slate-400 hover:text-red-400 transition-all"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Right: Stats & Comments */}
                    <div className="space-y-4">
                        {/* Revision tracker */}
                        <div className="card border-slate-700">
                            <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
                                <RefreshCw className="w-4 h-4 text-cyan-400" /> Revisions
                            </h3>
                            <div className="text-center mb-3">
                                <div className={`text-3xl font-bold ${revisionDanger ? 'text-red-400' : 'text-white'}`}>
                                    {project.revisionUsed}
                                    <span className="text-slate-500 text-lg">/{project.revisionLimit === 999 ? '∞' : project.revisionLimit}</span>
                                </div>
                                <div className="text-xs text-slate-400 mt-1">revisions used</div>
                            </div>
                            <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                                <div
                                    className={`h-full rounded-full transition-all duration-500 ${revisionDanger ? 'bg-red-500' : revisionPct > 70 ? 'bg-amber-500' : 'bg-cyan-500'
                                        }`}
                                    style={{ width: `${revisionPct}%` }}
                                />
                            </div>
                            {revisionDanger && (
                                <p className="text-xs text-red-400 mt-2 text-center">Revision limit reached</p>
                            )}
                        </div>

                        {/* Payment status */}
                        <div className="card border-slate-700">
                            <h3 className="font-semibold text-white mb-3 flex items-center gap-2">
                                <AlertCircle className="w-4 h-4 text-cyan-400" /> Payment
                            </h3>
                            {project.payment ? (
                                <div className="space-y-2">
                                    <div className="flex justify-between text-sm">
                                        <span className="text-slate-400">Status</span>
                                        <span className={getStatusColor(project.payment.status)}>{project.payment.status}</span>
                                    </div>
                                    <div className="flex justify-between text-sm">
                                        <span className="text-slate-400">Amount</span>
                                        <span className="text-white font-medium">${project.payment.amount}</span>
                                    </div>
                                    <p className="text-xs text-slate-500 mt-2 italic">{project.payment.note}</p>
                                </div>
                            ) : (
                                <p className="text-sm text-slate-500">No payment record yet.</p>
                            )}
                        </div>

                        {/* Comments summary */}
                        <div className="card border-slate-700">
                            <h3 className="font-semibold text-white mb-3 flex items-center gap-2">
                                <MessageSquare className="w-4 h-4 text-cyan-400" /> Comments
                                <span className="ml-auto text-xs text-slate-500">{project.comments?.length || 0}</span>
                            </h3>
                            {project.comments?.length ? (
                                <div className="space-y-2 max-h-48 overflow-y-auto">
                                    {project.comments.slice(0, 5).map((c) => (
                                        <div key={c.id} className="p-2.5 bg-slate-900 rounded-lg border border-slate-700">
                                            <div className="flex items-center justify-between mb-1">
                                                <span className="text-xs font-medium text-cyan-400">{c.user?.name}</span>
                                                <span className="text-xs text-slate-500 font-mono">
                                                    {Math.floor(c.timestamp / 60).toString().padStart(2, '0')}:{Math.floor(c.timestamp % 60).toString().padStart(2, '0')}
                                                </span>
                                            </div>
                                            <p className="text-xs text-slate-300 line-clamp-2">{c.commentText}</p>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-sm text-slate-500">No comments yet.</p>
                            )}
                            <Link href={`/projects/${id}/review`} className="btn-secondary w-full justify-center mt-3 text-xs">
                                <Play className="w-3.5 h-3.5" /> Open Video Review
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}
