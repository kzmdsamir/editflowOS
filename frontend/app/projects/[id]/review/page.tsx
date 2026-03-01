'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import AppLayout from '@/components/layout/AppLayout';
import api from '@/lib/api';
import { Project, Comment, ProjectFile } from '@/lib/types';
import { formatTimestamp, getStatusColor } from '@/lib/utils';
import { useAuth } from '@/lib/auth-context';
import {
    ArrowLeft, Play, Pause, Volume2, VolumeX, MessageSquare,
    Send, CheckCircle, RefreshCw, AlertCircle, Clock, Film,
    ChevronDown, Star,
} from 'lucide-react';

export default function VideoReviewPage() {
    const { id } = useParams<{ id: string }>();
    const searchParams = useSearchParams();
    const { user } = useAuth();
    const videoRef = useRef<HTMLVideoElement>(null);

    const [project, setProject] = useState<Project | null>(null);
    const [comments, setComments] = useState<Comment[]>([]);
    const [loading, setLoading] = useState(true);

    // Editor output files only
    const [reviewFiles, setReviewFiles] = useState<ProjectFile[]>([]);
    const [selectedFile, setSelectedFile] = useState<ProjectFile | null>(null);
    const [showFilePicker, setShowFilePicker] = useState(false);

    // Video state
    const [playing, setPlaying] = useState(false);
    const [muted, setMuted] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);

    // Comment form
    const [commentText, setCommentText] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [submittingRevision, setSubmittingRevision] = useState(false);

    const getStreamUrl = (file: ProjectFile) => {
        const token = typeof window !== 'undefined' ? localStorage.getItem('editflow_token') : '';
        const base = process.env.NEXT_PUBLIC_API_URL?.replace('/api', '') || '';
        return `${base}/api/files/${file.id}/stream${token ? `?token=${token}` : ''}`;
    };

    const fetchData = useCallback(async () => {
        try {
            const res = await api.get(`/projects/${id}`);
            const p: Project = res.data.project;
            setProject(p);
            setComments(p.comments || []);

            // ── Include review, export, and final files for the review page ──
            const editorFiles = (p.files || []).filter(f =>
                (f.fileType === 'review' || f.fileType === 'export' || f.fileType === 'final') &&
                (f.uploadedBy?.role === 'editor' || f.uploadedBy?.role === 'owner')
            );
            setReviewFiles(editorFiles);

            // Check if a specific file was requested via ?file=fileId
            const requestedFileId = searchParams?.get('file');
            const targetFile = requestedFileId
                ? editorFiles.find(f => f.id === requestedFileId)
                : null;

            // Auto-select: requested file → first video file → first file
            const autoSelect = targetFile
                || editorFiles.find(f => f.mimeType?.startsWith('video/') || /\.(mp4|mov|avi|mkv|webm)$/i.test(f.fileName))
                || editorFiles[0]
                || null;

            setSelectedFile(autoSelect);
        } catch {
            // ignore
        } finally {
            setLoading(false);
        }
    }, [id, searchParams]);

    useEffect(() => { fetchData(); }, [fetchData]);

    // Reset video state when file changes
    useEffect(() => {
        setCurrentTime(0);
        setDuration(0);
        setPlaying(false);
    }, [selectedFile?.id]);

    const togglePlay = () => {
        if (!videoRef.current) return;
        if (playing) { videoRef.current.pause(); } else { videoRef.current.play(); }
        setPlaying(!playing);
    };

    const toggleMute = () => {
        if (!videoRef.current) return;
        videoRef.current.muted = !muted;
        setMuted(!muted);
    };

    const handleTimeUpdate = () => { if (videoRef.current) setCurrentTime(videoRef.current.currentTime); };
    const handleLoadedMetadata = () => { if (videoRef.current) setDuration(videoRef.current.duration); };

    const seekTo = (time: number) => {
        if (videoRef.current) { videoRef.current.currentTime = time; setCurrentTime(time); }
    };

    const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        seekTo(((e.clientX - rect.left) / rect.width) * duration);
    };

    const handleAddComment = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!commentText.trim()) return;
        setSubmitting(true);
        try {
            const res = await api.post(`/comments/${id}`, { timestamp: currentTime, commentText: commentText.trim(), isDraft: true });
            setComments(prev => [...prev, res.data.comment].sort((a, b) => a.timestamp - b.timestamp));
            setCommentText('');
        } catch { /* ignore */ } finally { setSubmitting(false); }
    };

    const handleSubmitRevision = async () => {
        if (!confirm('Submit all draft feedback and request a new revision?')) return;
        setSubmittingRevision(true);
        try {
            await api.post(`/projects/${id}/submit-revision`);
            await fetchData();
        } catch (err: any) {
            alert(err.response?.data?.error || 'Failed to submit revision');
        } finally {
            setSubmittingRevision(false);
        }
    };

    const handleResolve = async (commentId: string) => {
        try {
            await api.patch(`/comments/${commentId}/resolve`);
            setComments(prev => prev.map(c => c.id === commentId ? { ...c, resolved: true } : c));
        } catch { /* ignore */ }
    };

    if (loading) return (
        <AppLayout>
            <div className="flex items-center justify-center h-64">
                <div className="w-8 h-8 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
            </div>
        </AppLayout>
    );

    if (!project) return null;

    const revisionDanger = project.revisionUsed >= project.revisionLimit;
    const isVideo = selectedFile?.mimeType?.startsWith('video/') || /\.(mp4|mov|avi|mkv|webm)$/i.test(selectedFile?.fileName || '');
    const isImage = !isVideo && (selectedFile?.mimeType?.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp)$/i.test(selectedFile?.fileName || ''));

    return (
        <AppLayout>
            <div className="space-y-4">
                {/* Header */}
                <div className="flex items-center gap-3">
                    <Link href={`/projects/${id}`} className="btn-ghost"><ArrowLeft className="w-4 h-4" /></Link>
                    <div className="flex-1 min-w-0">
                        <h2 className="text-lg font-bold text-white truncate">{project.name}</h2>
                        <p className="text-slate-400 text-xs flex items-center gap-1.5">
                            <Star className="w-3 h-3 text-emerald-400" />
                            Final Review — Editor Output Only
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className={`badge border flex items-center gap-1 ${revisionDanger ? 'bg-red-500/10 text-red-400 border-red-500/20' : 'bg-slate-700 text-slate-300 border-slate-600'}`}>
                            <RefreshCw className="w-3 h-3" />
                            {project.revisionUsed}/{project.revisionLimit === 999 ? '∞' : project.revisionLimit} revisions
                        </span>
                        {project.payment && (
                            <span className={getStatusColor(project.payment.status)}>
                                {project.payment.status === 'paid'
                                    ? <><CheckCircle className="w-3 h-3" /> paid</>
                                    : <><AlertCircle className="w-3 h-3" /> payment pending</>}
                            </span>
                        )}
                    </div>
                </div>

                {/* No editor files — empty state */}
                {reviewFiles.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-24 gap-4">
                        <div className="w-20 h-20 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center">
                            <Film className="w-10 h-10 text-slate-600" />
                        </div>
                        <div className="text-center">
                            <h3 className="text-lg font-bold text-slate-300 mb-2">No Final Version Uploaded Yet</h3>
                            <p className="text-sm text-slate-500 max-w-xs">
                                The editor hasn't uploaded any export or final deliverables for this project yet.
                            </p>
                        </div>
                        <Link href={`/projects/${id}`} className="btn-secondary">
                            <ArrowLeft className="w-4 h-4" /> Back to Project
                        </Link>
                    </div>
                ) : (
                    <>
                        {/* File Selector — shown when multiple editor files exist */}
                        {reviewFiles.length > 1 && (
                            <div className="relative">
                                <button
                                    onClick={() => setShowFilePicker(!showFilePicker)}
                                    className="flex items-center gap-3 w-full md:w-auto px-4 py-2.5 bg-slate-800 border border-slate-700 hover:border-slate-600 rounded-xl text-sm text-slate-200 transition-all">
                                    <Film className="w-4 h-4 text-emerald-400 shrink-0" />
                                    <span className="flex-1 min-w-0 truncate text-left">{selectedFile?.fileName || 'Select file'}</span>
                                    <span className={`badge border text-[10px] ${selectedFile?.fileType === 'final' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-amber-500/10 text-amber-400 border-amber-500/20'}`}>
                                        {selectedFile?.fileType}
                                    </span>
                                    <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${showFilePicker ? 'rotate-180' : ''}`} />
                                </button>
                                {showFilePicker && (
                                    <div className="absolute top-full mt-1 left-0 right-0 md:w-96 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl z-20 overflow-hidden">
                                        {reviewFiles.map(f => (
                                            <button key={f.id}
                                                onClick={() => { setSelectedFile(f); setShowFilePicker(false); }}
                                                className={`w-full flex items-center gap-3 px-4 py-3 text-sm text-left hover:bg-slate-800 transition-colors border-b border-slate-800 last:border-0 ${selectedFile?.id === f.id ? 'bg-slate-800' : ''}`}>
                                                <Film className="w-4 h-4 text-slate-400 shrink-0" />
                                                <div className="flex-1 min-w-0">
                                                    <div className="text-slate-200 truncate">{f.fileName}</div>
                                                    <div className="text-xs text-slate-500">{f.uploadedBy?.name}</div>
                                                </div>
                                                <span className={`badge border text-[10px] ${f.fileType === 'final' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-amber-500/10 text-amber-400 border-amber-500/20'}`}>
                                                    {f.fileType}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Main Split Layout */}
                        <div className="grid grid-cols-1 xl:grid-cols-5 gap-4" style={{ height: 'calc(100vh - 240px)' }}>
                            {/* Left: Video Player */}
                            <div className="xl:col-span-3 flex flex-col gap-3">
                                <div className="card border-slate-700 flex-1 flex flex-col overflow-hidden p-0">
                                    {/* Media display */}
                                    <div className="relative bg-black flex-1 flex items-center justify-center rounded-t-2xl overflow-hidden min-h-0">
                                        {selectedFile ? (
                                            isVideo ? (
                                                <video
                                                    ref={videoRef}
                                                    key={selectedFile.id}
                                                    src={getStreamUrl(selectedFile)}
                                                    className="w-full h-full object-contain"
                                                    onTimeUpdate={handleTimeUpdate}
                                                    onLoadedMetadata={handleLoadedMetadata}
                                                    onPlay={() => setPlaying(true)}
                                                    onPause={() => setPlaying(false)}
                                                    onEnded={() => setPlaying(false)}
                                                />
                                            ) : isImage ? (
                                                <img src={getStreamUrl(selectedFile)} alt={selectedFile.fileName} className="max-w-full max-h-full object-contain" />
                                            ) : (
                                                <div className="flex flex-col items-center gap-3 text-slate-500 p-8">
                                                    <Film className="w-12 h-12 opacity-30" />
                                                    <p className="text-sm">Preview not available for this file type.</p>
                                                </div>
                                            )
                                        ) : (
                                            <div className="flex flex-col items-center gap-3 text-slate-500 p-8">
                                                <Play className="w-12 h-12 opacity-30" />
                                                <p className="text-sm">No file selected</p>
                                            </div>
                                        )}
                                    </div>

                                    {/* Controls — only for video */}
                                    {isVideo && selectedFile && (
                                        <div className="p-4 bg-slate-800 rounded-b-2xl border-t border-slate-700">
                                            <div className="h-2 bg-slate-700 rounded-full cursor-pointer mb-3 relative"
                                                onClick={handleProgressClick}>
                                                <div className="h-full bg-cyan-500 rounded-full transition-all"
                                                    style={{ width: duration ? `${(currentTime / duration) * 100}%` : '0%' }} />
                                                {/* Comment markers */}
                                                {duration > 0 && comments.map(c => (
                                                    <div key={c.id}
                                                        className="absolute top-1/2 -translate-y-1/2 w-2 h-2 bg-amber-400 rounded-full cursor-pointer hover:scale-150 transition-transform"
                                                        style={{ left: `${(c.timestamp / duration) * 100}%` }}
                                                        onClick={e => { e.stopPropagation(); seekTo(c.timestamp); }}
                                                        title={c.commentText} />
                                                ))}
                                            </div>
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-3">
                                                    <button onClick={togglePlay}
                                                        className="w-9 h-9 bg-cyan-500 hover:bg-cyan-600 rounded-xl flex items-center justify-center text-slate-900 transition-colors">
                                                        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                                                    </button>
                                                    <button onClick={toggleMute} className="btn-ghost p-2">
                                                        {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                                                    </button>
                                                    <span className="text-xs text-slate-400 font-mono">
                                                        {formatTimestamp(currentTime)} / {formatTimestamp(duration)}
                                                    </span>
                                                </div>
                                                <div className="text-xs text-slate-500 flex items-center gap-1">
                                                    <Clock className="w-3 h-3" />
                                                    At: <span className="text-cyan-400 font-mono ml-1">{formatTimestamp(currentTime)}</span>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* File Info */}
                                {selectedFile?.notes && (
                                    <div className="px-4 py-3 bg-slate-800/50 rounded-xl border border-slate-700 text-sm text-slate-400">
                                        <span className="text-slate-500 text-xs mr-2 font-medium uppercase tracking-wider">Notes:</span>
                                        {selectedFile.notes}
                                    </div>
                                )}
                            </div>

                            {/* Right: Comment Panel */}
                            <div className="xl:col-span-2 flex flex-col gap-3 min-h-0">
                                <div className="card border-slate-700 flex flex-col flex-1 overflow-hidden p-0">
                                    <div className="px-5 py-4 border-b border-slate-700 flex items-center justify-between">
                                        <h3 className="font-semibold text-white flex items-center gap-2">
                                            <MessageSquare className="w-4 h-4 text-cyan-400" /> Comments
                                        </h3>
                                        <span className="text-xs text-slate-500">{comments.length} total</span>
                                    </div>

                                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                                        {comments.length === 0 ? (
                                            <div className="text-center py-8 text-slate-500 text-sm">
                                                <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-30" />
                                                No comments yet. Add one below!
                                            </div>
                                        ) : (
                                            comments.map(c => (
                                                <div key={c.id}
                                                    className={`p-3 rounded-xl border transition-all ${c.resolved
                                                        ? 'bg-slate-900/50 border-slate-700/50 opacity-60'
                                                        : 'bg-slate-900 border-slate-700 hover:border-slate-600'}`}>
                                                    <div className="flex items-start justify-between gap-2 mb-2">
                                                        <div className="flex items-center gap-2">
                                                            <div className="w-6 h-6 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-md flex items-center justify-center text-xs font-bold text-white shrink-0">
                                                                {c.user?.name?.charAt(0) || '?'}
                                                            </div>
                                                            <span className="text-xs font-medium text-slate-300">{c.user?.name}</span>
                                                            {c.isDraft && <span className="text-[9px] bg-amber-500/10 text-amber-500 border border-amber-500/20 px-1.5 rounded uppercase tracking-wider font-bold">Draft</span>}
                                                        </div>
                                                        <button onClick={() => seekTo(c.timestamp)}
                                                            className="text-xs font-mono text-cyan-400 hover:text-cyan-300 bg-cyan-500/10 px-2 py-0.5 rounded-md transition-colors shrink-0"
                                                            title="Jump to timestamp">
                                                            {formatTimestamp(c.timestamp)}
                                                        </button>
                                                    </div>
                                                    <p className="text-sm text-slate-300 leading-relaxed">{c.commentText}</p>
                                                    {!c.resolved && (user?.role === 'editor' || user?.role === 'owner') && (
                                                        <button onClick={() => handleResolve(c.id)}
                                                            className="mt-2 text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-1 transition-colors">
                                                            <CheckCircle className="w-3 h-3" /> Mark resolved
                                                        </button>
                                                    )}
                                                    {c.resolved && (
                                                        <span className="mt-2 text-xs text-slate-500 flex items-center gap-1">
                                                            <CheckCircle className="w-3 h-3 text-emerald-500" /> Resolved
                                                        </span>
                                                    )}
                                                </div>
                                            ))
                                        )}
                                    </div>

                                    {/* Add comment — client and owner can comment */}
                                    <div className="p-4 border-t border-slate-700">
                                        {(user?.role === 'client' || user?.role === 'owner') ? (
                                            <div className="flex flex-col gap-3">
                                                <form onSubmit={handleAddComment} className="space-y-2">
                                                    <div className="flex items-center gap-2 text-xs text-slate-400 mb-2">
                                                        <Clock className="w-3 h-3" />
                                                        Commenting at <span className="text-cyan-400 font-mono">{formatTimestamp(currentTime)}</span>
                                                    </div>
                                                    <div className="flex gap-2">
                                                        <textarea
                                                            className="input-field resize-none flex-1 py-2 text-sm"
                                                            placeholder="Add feedback at this timestamp..."
                                                            rows={2} value={commentText}
                                                            onChange={e => setCommentText(e.target.value)}
                                                            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAddComment(e as any); } }}
                                                        />
                                                        <button type="submit" disabled={submitting || !commentText.trim()} className="btn-primary px-3 self-end disabled:opacity-50">
                                                            {submitting
                                                                ? <div className="w-4 h-4 border-2 border-slate-900/30 border-t-slate-900 rounded-full animate-spin" />
                                                                : <Send className="w-4 h-4" />}
                                                        </button>
                                                    </div>
                                                    <p className="text-xs text-slate-600">Press Enter to save draft · Shift+Enter for new line</p>
                                                </form>

                                                {/* Submit Revision Batch Button */}
                                                {comments.some(c => c.isDraft && c.userId === user?.id) && (
                                                    <button onClick={handleSubmitRevision} disabled={submittingRevision}
                                                        className="w-full h-10 mt-2 bg-amber-500 hover:bg-amber-400 text-amber-950 font-bold rounded-xl flex items-center justify-center gap-2 active:scale-[0.98] transition-all shadow-[0_0_15px_rgba(245,158,11,0.2)]">
                                                        {submittingRevision ? (
                                                            <><div className="w-4 h-4 border-2 border-amber-900/30 border-t-amber-900 rounded-full animate-spin" /> Submitting...</>
                                                        ) : (
                                                            <><Send className="w-4 h-4" /> Submit Feedback & Request Revision</>
                                                        )}
                                                    </button>
                                                )}
                                            </div>
                                        ) : user?.role === 'editor' ? (
                                            <div className="flex items-center gap-2 text-slate-500 text-sm justify-center py-2">
                                                <CheckCircle className="w-4 h-4 text-emerald-400" />
                                                Resolve published comments from the list above
                                            </div>
                                        ) : null}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </AppLayout>
    );
}
