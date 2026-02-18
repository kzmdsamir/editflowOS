'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import AppLayout from '@/components/layout/AppLayout';
import api from '@/lib/api';
import { Project, Comment } from '@/lib/types';
import { formatTimestamp, getStatusColor } from '@/lib/utils';
import { useAuth } from '@/lib/auth-context';
import {
    ArrowLeft,
    Play,
    Pause,
    Volume2,
    VolumeX,
    MessageSquare,
    Send,
    CheckCircle,
    RefreshCw,
    AlertCircle,
    Clock,
} from 'lucide-react';

export default function VideoReviewPage() {
    const { id } = useParams<{ id: string }>();
    const { user } = useAuth();
    const videoRef = useRef<HTMLVideoElement>(null);

    const [project, setProject] = useState<Project | null>(null);
    const [comments, setComments] = useState<Comment[]>([]);
    const [loading, setLoading] = useState(true);

    // Video state
    const [playing, setPlaying] = useState(false);
    const [muted, setMuted] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [videoFile, setVideoFile] = useState<string | null>(null);

    // Comment form
    const [commentText, setCommentText] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const fetchData = useCallback(async () => {
        try {
            const res = await api.get(`/projects/${id}`);
            const p: Project = res.data.project;
            setProject(p);
            setComments(p.comments || []);

            // Find first video file for review
            const vid = p.files?.find((f) =>
                f.mimeType?.startsWith('video/') || f.fileName.match(/\.(mp4|mov|avi|mkv|webm)$/i)
            );
            if (vid) {
                const storedToken = localStorage.getItem('editflow_token');
                setVideoFile(`/api/files/${vid.id}/stream${storedToken ? `?token=${storedToken}` : ''}`);
            }
        } catch {
            // ignore
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => { fetchData(); }, [fetchData]);

    // Video controls
    const togglePlay = () => {
        if (!videoRef.current) return;
        if (playing) {
            videoRef.current.pause();
        } else {
            videoRef.current.play();
        }
        setPlaying(!playing);
    };

    const toggleMute = () => {
        if (!videoRef.current) return;
        videoRef.current.muted = !muted;
        setMuted(!muted);
    };

    const handleTimeUpdate = () => {
        if (videoRef.current) setCurrentTime(videoRef.current.currentTime);
    };

    const handleLoadedMetadata = () => {
        if (videoRef.current) setDuration(videoRef.current.duration);
    };

    const seekTo = (time: number) => {
        if (videoRef.current) {
            videoRef.current.currentTime = time;
            setCurrentTime(time);
        }
    };

    const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const pct = (e.clientX - rect.left) / rect.width;
        seekTo(pct * duration);
    };

    // Add comment at current timestamp
    const handleAddComment = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!commentText.trim()) return;
        setSubmitting(true);
        try {
            const res = await api.post(`/comments/${id}`, {
                timestamp: currentTime,
                commentText: commentText.trim(),
            });
            setComments((prev) => [...prev, res.data.comment].sort((a, b) => a.timestamp - b.timestamp));
            setCommentText('');
        } catch { /* ignore */ }
        finally { setSubmitting(false); }
    };

    const handleResolve = async (commentId: string) => {
        try {
            await api.patch(`/comments/${commentId}/resolve`);
            setComments((prev) => prev.map((c) => c.id === commentId ? { ...c, resolved: true } : c));
        } catch { /* ignore */ }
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

    const revisionDanger = project.revisionUsed >= project.revisionLimit;

    return (
        <AppLayout>
            <div className="space-y-4">
                {/* Header */}
                <div className="flex items-center gap-3">
                    <Link href={`/projects/${id}`} className="btn-ghost">
                        <ArrowLeft className="w-4 h-4" />
                    </Link>
                    <div className="flex-1">
                        <h2 className="text-lg font-bold text-white">{project.name}</h2>
                        <p className="text-slate-400 text-xs">Video Review</p>
                    </div>
                    {/* Badges */}
                    <div className="flex items-center gap-2">
                        <span className={`badge border flex items-center gap-1 ${revisionDanger ? 'bg-red-500/10 text-red-400 border-red-500/20' : 'bg-slate-700 text-slate-300 border-slate-600'}`}>
                            <RefreshCw className="w-3 h-3" />
                            {project.revisionUsed}/{project.revisionLimit === 999 ? '∞' : project.revisionLimit} revisions
                        </span>
                        {project.payment && (
                            <span className={getStatusColor(project.payment.status)}>
                                {project.payment.status === 'paid'
                                    ? <><CheckCircle className="w-3 h-3" /> paid</>
                                    : <><AlertCircle className="w-3 h-3" /> payment pending</>
                                }
                            </span>
                        )}
                    </div>
                </div>

                {/* Main split layout */}
                <div className="grid grid-cols-1 xl:grid-cols-5 gap-4" style={{ height: 'calc(100vh - 200px)' }}>
                    {/* Left: Video Player */}
                    <div className="xl:col-span-3 flex flex-col gap-3">
                        <div className="card border-slate-700 flex-1 flex flex-col overflow-hidden p-0">
                            {/* Video */}
                            <div className="relative bg-black flex-1 flex items-center justify-center rounded-t-2xl overflow-hidden min-h-0">
                                {videoFile ? (
                                    <video
                                        ref={videoRef}
                                        src={videoFile}
                                        className="w-full h-full object-contain"
                                        onTimeUpdate={handleTimeUpdate}
                                        onLoadedMetadata={handleLoadedMetadata}
                                        onPlay={() => setPlaying(true)}
                                        onPause={() => setPlaying(false)}
                                        onEnded={() => setPlaying(false)}
                                    />
                                ) : (
                                    <div className="flex flex-col items-center gap-3 text-slate-500 p-8">
                                        <Play className="w-12 h-12" />
                                        <p className="text-sm">No video file uploaded yet</p>
                                        <Link href={`/projects/${id}`} className="btn-secondary text-xs">
                                            Upload a video file
                                        </Link>
                                    </div>
                                )}
                            </div>

                            {/* Controls */}
                            <div className="p-4 bg-slate-800 rounded-b-2xl border-t border-slate-700">
                                {/* Progress bar */}
                                <div
                                    className="h-2 bg-slate-700 rounded-full cursor-pointer mb-3 relative group"
                                    onClick={handleProgressClick}
                                >
                                    <div
                                        className="h-full bg-cyan-500 rounded-full transition-all"
                                        style={{ width: duration ? `${(currentTime / duration) * 100}%` : '0%' }}
                                    />
                                    {/* Comment markers */}
                                    {duration > 0 && comments.map((c) => (
                                        <div
                                            key={c.id}
                                            className="absolute top-1/2 -translate-y-1/2 w-2 h-2 bg-amber-400 rounded-full cursor-pointer hover:scale-150 transition-transform"
                                            style={{ left: `${(c.timestamp / duration) * 100}%` }}
                                            onClick={(e) => { e.stopPropagation(); seekTo(c.timestamp); }}
                                            title={c.commentText}
                                        />
                                    ))}
                                </div>

                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <button
                                            onClick={togglePlay}
                                            className="w-9 h-9 bg-cyan-500 hover:bg-cyan-600 rounded-xl flex items-center justify-center text-slate-900 transition-colors"
                                        >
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
                                        Current: <span className="text-cyan-400 font-mono ml-1">{formatTimestamp(currentTime)}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right: Comment Panel */}
                    <div className="xl:col-span-2 flex flex-col gap-3 min-h-0">
                        <div className="card border-slate-700 flex flex-col flex-1 overflow-hidden p-0">
                            {/* Comment header */}
                            <div className="px-5 py-4 border-b border-slate-700 flex items-center justify-between">
                                <h3 className="font-semibold text-white flex items-center gap-2">
                                    <MessageSquare className="w-4 h-4 text-cyan-400" />
                                    Comments
                                </h3>
                                <span className="text-xs text-slate-500">{comments.length} total</span>
                            </div>

                            {/* Comment list */}
                            <div className="flex-1 overflow-y-auto p-4 space-y-3">
                                {comments.length === 0 ? (
                                    <div className="text-center py-8 text-slate-500 text-sm">
                                        <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-30" />
                                        No comments yet. Add one below!
                                    </div>
                                ) : (
                                    comments.map((c) => (
                                        <div
                                            key={c.id}
                                            className={`p-3 rounded-xl border transition-all ${c.resolved
                                                ? 'bg-slate-900/50 border-slate-700/50 opacity-60'
                                                : 'bg-slate-900 border-slate-700 hover:border-slate-600'
                                                }`}
                                        >
                                            <div className="flex items-start justify-between gap-2 mb-2">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-6 h-6 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-md flex items-center justify-center text-xs font-bold text-white shrink-0">
                                                        {c.user?.name?.charAt(0) || '?'}
                                                    </div>
                                                    <span className="text-xs font-medium text-slate-300">{c.user?.name}</span>
                                                </div>
                                                <button
                                                    onClick={() => seekTo(c.timestamp)}
                                                    className="text-xs font-mono text-cyan-400 hover:text-cyan-300 bg-cyan-500/10 px-2 py-0.5 rounded-md transition-colors shrink-0"
                                                    title="Jump to timestamp"
                                                >
                                                    {formatTimestamp(c.timestamp)}
                                                </button>
                                            </div>
                                            <p className="text-sm text-slate-300 leading-relaxed">{c.commentText}</p>
                                            {!c.resolved && user?.role === 'editor' && (
                                                <button
                                                    onClick={() => handleResolve(c.id)}
                                                    className="mt-2 text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-1 transition-colors"
                                                >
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

                            {/* Add comment */}
                            <div className="p-4 border-t border-slate-700">
                                {user?.role === 'client' ? (
                                    <form onSubmit={handleAddComment} className="space-y-2">
                                        <div className="flex items-center gap-2 text-xs text-slate-400 mb-2">
                                            <Clock className="w-3 h-3" />
                                            Commenting at <span className="text-cyan-400 font-mono">{formatTimestamp(currentTime)}</span>
                                        </div>
                                        <div className="flex gap-2">
                                            <textarea
                                                className="input-field resize-none flex-1 py-2 text-sm"
                                                placeholder="Add a comment at this timestamp..."
                                                rows={2}
                                                value={commentText}
                                                onChange={(e) => setCommentText(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter' && !e.shiftKey) {
                                                        e.preventDefault();
                                                        handleAddComment(e as unknown as React.FormEvent);
                                                    }
                                                }}
                                            />
                                            <button
                                                type="submit"
                                                disabled={submitting || !commentText.trim()}
                                                className="btn-primary px-3 self-end disabled:opacity-50"
                                            >
                                                {submitting ? (
                                                    <div className="w-4 h-4 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
                                                ) : (
                                                    <Send className="w-4 h-4" />
                                                )}
                                            </button>
                                        </div>
                                        <p className="text-xs text-slate-600">Press Enter to submit · Shift+Enter for new line</p>
                                    </form>
                                ) : (
                                    <div className="flex items-center gap-2 text-slate-500 text-sm justify-center py-2">
                                        <AlertCircle className="w-4 h-4" /> Only clients can add feedback
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}
