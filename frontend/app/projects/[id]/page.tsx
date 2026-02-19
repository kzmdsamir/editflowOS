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
    Users,
    UserPlus,
    Shield,
} from 'lucide-react';

const FILE_TYPE_COLORS: Record<string, string> = {
    raw: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    export: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    final: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
};

import { useAuth } from '@/lib/auth-context';

export default function ProjectDetailPage() {
    const { id } = useParams<{ id: string }>();
    const { user } = useAuth();
    const router = useRouter();
    const [project, setProject] = useState<Project | null>(null);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [uploadType, setUploadType] = useState<'raw' | 'export' | 'final'>('raw');

    useEffect(() => {
        if (user?.role === 'client') setUploadType('raw');
        else if (user?.role === 'editor') setUploadType('export');
    }, [user]);
    const [uploadError, setUploadError] = useState('');
    const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
    const [showAssignEditor, setShowAssignEditor] = useState(false);
    const [showShareClient, setShowShareClient] = useState(false);
    const [studioMembers, setStudioMembers] = useState<any[]>([]);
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

    const fetchStudioMembers = async () => {
        if (user?.role !== 'owner') return;
        try {
            const res = await api.get('/studio/members');
            setStudioMembers(res.data.members);
        } catch { /* ignore */ }
    };

    useEffect(() => {
        fetchProject();
        fetchStudioMembers();
    }, [id, user]);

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
                                {project.members && project.members.filter(m => m.role === 'client').length > 0 && (
                                    <span>Clients: {project.members.filter(m => m.role === 'client').map(m => m.user.name).join(', ')}</span>
                                )}
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <Link href={`/projects/${id}/review`} className="btn-secondary">
                            <Play className="w-4 h-4" /> Video Review
                        </Link>
                        {user?.role === 'owner' && (
                            <button onClick={handleDeleteProject} className="btn-ghost text-red-400 hover:text-red-300 hover:bg-red-500/10">
                                <Trash2 className="w-4 h-4" />
                            </button>
                        )}
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Left: Files */}
                    <div className="lg:col-span-2 space-y-4">
                        {/* Upload */}
                        {user?.role !== 'owner' && (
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
                                        {(user?.role === 'client' ? ['raw'] : ['export', 'final'] as const).map((t) => (
                                            <button
                                                key={t}
                                                onClick={() => setUploadType(t as any)}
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
                        )}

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
                                                {user?.role !== 'client' && (
                                                    deleteConfirm === file.id ? (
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
                                                    )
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

                        {/* Team Section */}
                        <div className="card border-slate-700">
                            <h3 className="font-semibold text-white mb-4 flex items-center gap-2 text-sm">
                                <Users className="w-4 h-4 text-cyan-400" /> Team
                                {user?.role === 'owner' && (
                                    <button
                                        onClick={() => setShowAssignEditor(true)}
                                        className="ml-auto p-1 rounded-lg hover:bg-slate-800 text-cyan-400 transition-colors"
                                        title="Assign Editor"
                                    >
                                        <UserPlus className="w-4 h-4" />
                                    </button>
                                )}
                            </h3>
                            {!project.members?.filter(m => m.role === 'editor').length ? (
                                <p className="text-xs text-slate-500 italic pb-2">No editors assigned yet.</p>
                            ) : (
                                <div className="space-y-2 mb-2">
                                    {project.members.filter(m => m.role === 'editor').map((m) => (
                                        <div key={m.user.id} className="flex items-center gap-2 p-2 bg-slate-900/50 rounded-lg border border-slate-700/50">
                                            <div className="w-6 h-6 rounded-full bg-slate-800 flex items-center justify-center text-[10px] text-slate-400 font-bold">
                                                {m.user.name.charAt(0)}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="text-xs text-white truncate">{m.user.name}</div>
                                            </div>
                                            {user?.role === 'owner' && (
                                                <button
                                                    onClick={async () => {
                                                        await api.delete(`/projects/${id}/remove-editor/${m.user.id}`);
                                                        fetchProject();
                                                    }}
                                                    className="p-1 text-slate-500 hover:text-red-400 transition-colors"
                                                >
                                                    <X className="w-3 h-3" />
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Client Access Section */}
                        <div className="card border-slate-700">
                            <h3 className="font-semibold text-white mb-4 flex items-center gap-2 text-sm">
                                <Shield className="w-4 h-4 text-cyan-400" /> Client Access
                                {user?.role === 'owner' && (
                                    <button
                                        onClick={() => setShowShareClient(true)}
                                        className="ml-auto p-1 rounded-lg hover:bg-slate-800 text-cyan-400 transition-colors"
                                        title="Share with Client"
                                    >
                                        <UserPlus className="w-4 h-4" />
                                    </button>
                                )}
                            </h3>
                            {!project.members?.filter(m => m.role === 'client').length ? (
                                <p className="text-xs text-slate-500 italic pb-2">Not shared with any clients.</p>
                            ) : (
                                <div className="space-y-2 mb-2">
                                    {project.members.filter(m => m.role === 'client').map((m) => (
                                        <div key={m.user.id} className="flex items-center gap-2 p-2 bg-slate-900/50 rounded-lg border border-slate-700/50">
                                            <div className="w-6 h-6 rounded-full bg-slate-800 flex items-center justify-center text-[10px] text-slate-400 font-bold">
                                                {m.user.name.charAt(0)}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="text-xs text-white truncate">{m.user.name}</div>
                                            </div>
                                            {user?.role === 'owner' && (
                                                <button
                                                    onClick={async () => {
                                                        await api.delete(`/projects/${id}/remove-client/${m.user.id}`);
                                                        fetchProject();
                                                    }}
                                                    className="p-1 text-slate-500 hover:text-red-400 transition-colors"
                                                >
                                                    <X className="w-3 h-3" />
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                </div>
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
            {/* Modals */}
            {showAssignEditor && (
                <AssignMemberModal
                    title="Assign Editor"
                    projectId={id}
                    members={studioMembers.filter(m => m.role === 'editor')}
                    onClose={() => setShowAssignEditor(false)}
                    onAssign={async (userId) => {
                        await api.post(`/projects/${id}/assign-editor`, { userId });
                        fetchProject();
                        setShowAssignEditor(false);
                    }}
                />
            )}

            {showShareClient && (
                <AssignMemberModal
                    title="Share with Client"
                    projectId={id}
                    members={studioMembers.filter(m => m.role === 'client')}
                    onClose={() => setShowShareClient(false)}
                    onAssign={async (userId) => {
                        await api.post(`/projects/${id}/share-client`, { userId });
                        fetchProject();
                        setShowShareClient(false);
                    }}
                />
            )}
        </AppLayout>
    );
}

function AssignMemberModal({
    title,
    projectId,
    members,
    onClose,
    onAssign,
}: {
    title: string;
    projectId: string;
    members: any[];
    onClose: () => void;
    onAssign: (userId: string) => Promise<void>;
}) {
    const [inviteEmail, setInviteEmail] = useState('');
    const [inviting, setInviting] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const handleInvite = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!inviteEmail) return;
        setError('');
        setSuccess('');
        setInviting(true);
        try {
            const role = title.toLowerCase().includes('editor') ? 'editor' : 'client';
            await api.post('/studio/invite', { email: inviteEmail, role, projectId });
            setSuccess(`Invite sent to ${inviteEmail}!`);
            setInviteEmail('');
        } catch (err: any) {
            setError(err.response?.data?.error || 'Failed to send invite');
        } finally {
            setInviting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
                <div className="p-6 border-b border-slate-800 flex items-center justify-between">
                    <h3 className="text-lg font-bold text-white">{title}</h3>
                    <button onClick={onClose} className="p-2 hover:bg-slate-800 rounded-xl text-slate-400">
                        <X className="w-5 h-5" />
                    </button>
                </div>
                <div className="p-6 space-y-6">
                    {/* List Existing Members */}
                    <div>
                        <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Existing Studio Members</h4>
                        {!members.length ? (
                            <div className="text-center py-4 bg-slate-800/20 rounded-xl border border-dashed border-slate-700">
                                <p className="text-slate-500 text-xs">No matching members in studio.</p>
                            </div>
                        ) : (
                            <div className="space-y-2 max-h-48 overflow-y-auto pr-2 custom-scrollbar">
                                {members.map((member) => (
                                    <button
                                        key={member.id}
                                        onClick={() => onAssign(member.id)}
                                        className="w-full flex items-center gap-3 p-3 bg-slate-800/50 hover:bg-slate-800 border border-slate-700 hover:border-cyan-500/50 rounded-xl transition-all text-left"
                                    >
                                        <div className="w-8 h-8 rounded-full bg-cyan-500/10 flex items-center justify-center text-xs text-cyan-400 font-bold">
                                            {member.name.charAt(0)}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="text-sm font-medium text-white truncate">{member.name}</div>
                                            <div className="text-[10px] text-slate-500">{member.email}</div>
                                        </div>
                                        <span className="text-[10px] text-cyan-500 font-bold opacity-0 group-hover:opacity-100 uppercase tracking-tighter">Assign</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="h-px bg-slate-800" />

                    {/* Invite New Section */}
                    <div>
                        <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Invite via Email</h4>
                        <form onSubmit={handleInvite} className="space-y-3">
                            <div className="relative">
                                <input
                                    type="email"
                                    placeholder="colleague@email.com"
                                    value={inviteEmail}
                                    onChange={(e) => setInviteEmail(e.target.value)}
                                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-cyan-500 transition-all"
                                    required
                                />
                                <button
                                    type="submit"
                                    disabled={inviting || !inviteEmail}
                                    className="absolute right-1.5 top-1.5 px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-all shadow-lg shadow-cyan-900/20"
                                >
                                    {inviting ? '...' : 'Send'}
                                </button>
                            </div>
                            {error && <p className="text-[10px] text-red-400 flex items-center gap-1"><AlertCircle className="w-3 h-3" /> {error}</p>}
                            {success && <p className="text-[10px] text-emerald-400 flex items-center gap-1"><CheckCircle className="w-3 h-3" /> {success}</p>}
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
}
