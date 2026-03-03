'use client';
import { useRef, useState } from 'react';
import api from '@/lib/api';
import { Comment } from '@/lib/types';
import {
    RefreshCw, MessageSquare, CheckCircle, Send, Play,
    Loader2, Clock, ChevronDown, ChevronUp,
} from 'lucide-react';
import Link from 'next/link';

function formatTimestamp(s: number) {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
}

interface Props {
    projectId: string;
    comments: Comment[];
    revisionUsed: number;
    revisionLimit: number;
    userRole: string;
    userId: string;
    hasFinalFiles: boolean;
    onRevisionSubmitted?: () => void;
    onCommentResolved?: (commentId: string) => void;
}

export default function CollaborationPanel({
    projectId, comments, revisionUsed, revisionLimit,
    userRole, userId, hasFinalFiles, onRevisionSubmitted, onCommentResolved,
}: Props) {
    const [showAllComments, setShowAllComments] = useState(false);
    const [submittingRevision, setSubmittingRevision] = useState(false);
    const [revisionError, setRevisionError] = useState('');

    const revisionDanger = revisionUsed >= revisionLimit;
    const revisionPct = Math.min((revisionUsed / (revisionLimit === 999 ? 999 : revisionLimit)) * 100, 100);

    const draftComments = comments.filter(c => c.isDraft && c.userId === userId);
    const displayComments = showAllComments ? comments : comments.slice(0, 4);

    const handleSubmitRevision = async () => {
        if (!confirm('Submit all draft feedback and request a revision?')) return;
        setSubmittingRevision(true); setRevisionError('');
        try {
            await api.post(`/projects/${projectId}/submit-revision`);
            if (onRevisionSubmitted) onRevisionSubmitted();
        } catch (err: any) {
            setRevisionError(err.response?.data?.error || 'Failed to submit revision');
        } finally { setSubmittingRevision(false); }
    };

    const handleResolve = async (commentId: string) => {
        try {
            await api.patch(`/comments/${commentId}/resolve`);
            if (onCommentResolved) onCommentResolved(commentId);
        } catch { /* ignore */ }
    };

    return (
        <div className="space-y-3">
            {/* Revision Counter */}
            <div className="bg-white/[0.02] border border-white/[0.06] rounded-xl p-3">
                <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1.5">
                        <RefreshCw className="w-3 h-3 text-slate-500" />
                        <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Revisions</span>
                    </div>
                    <span className={`text-base font-bold tracking-tight ${revisionDanger ? 'text-red-400' : 'text-slate-100'}`}>
                        {revisionUsed}
                        <span className="text-slate-600 text-xs font-normal">
                            /{revisionLimit === 999 ? '∞' : revisionLimit}
                        </span>
                    </span>
                </div>
                <div className="h-1 bg-white/5 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full transition-all duration-500 ${revisionDanger ? 'bg-red-500' : revisionPct > 70 ? 'bg-amber-400' : 'bg-cyan-500'}`}
                        style={{ width: `${revisionPct}%` }} />
                </div>
                {revisionDanger && (
                    <p className="text-[9px] text-red-400/80 mt-1.5 text-center">Revision limit reached</p>
                )}
            </div>

            {/* Comment Feed */}
            <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 px-0.5">
                    <MessageSquare className="w-3 h-3 text-slate-500" />
                    <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider flex-1">
                        Feedback
                    </span>
                    <span className="text-[9px] text-slate-700">{comments.length} total</span>
                </div>

                {comments.length === 0 ? (
                    <div className="text-center py-4">
                        <MessageSquare className="w-5 h-5 mx-auto mb-1 text-slate-700" />
                        <p className="text-[10px] text-slate-600">No feedback yet</p>
                    </div>
                ) : (
                    <>
                        <div className="space-y-1.5 max-h-48 overflow-y-auto">
                            {displayComments.map(c => (
                                <div key={c.id}
                                    className={`rounded-xl border px-2.5 py-2 transition-all ${c.resolved
                                            ? 'bg-white/[0.01] border-white/[0.04] opacity-50'
                                            : c.isDraft
                                                ? 'bg-amber-400/[0.03] border-amber-400/[0.12]'
                                                : 'bg-white/[0.02] border-white/[0.06]'
                                        }`}>
                                    <div className="flex items-center justify-between mb-1">
                                        <div className="flex items-center gap-1.5">
                                            <div className="w-4 h-4 rounded-md bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-[8px] font-bold text-white">
                                                {c.user?.name?.charAt(0) || '?'}
                                            </div>
                                            <span className="text-[9px] font-semibold text-slate-400 truncate max-w-[80px]">{c.user?.name}</span>
                                            {c.isDraft && (
                                                <span className="text-[7px] bg-amber-500/10 text-amber-400 border border-amber-400/20 px-1 rounded uppercase tracking-wider font-bold">Draft</span>
                                            )}
                                        </div>
                                        <span className="text-[8px] font-mono text-cyan-500 bg-cyan-500/8 px-1.5 py-0.5 rounded">
                                            {formatTimestamp(c.timestamp)}
                                        </span>
                                    </div>
                                    <p className="text-[10px] text-slate-400 leading-relaxed line-clamp-2">{c.commentText}</p>
                                    {!c.resolved && (userRole === 'editor' || userRole === 'owner') && (
                                        <button onClick={() => handleResolve(c.id)}
                                            className="mt-1 text-[9px] text-emerald-400 hover:text-emerald-300 flex items-center gap-0.5 transition-colors">
                                            <CheckCircle className="w-2.5 h-2.5" /> Resolve
                                        </button>
                                    )}
                                    {c.resolved && (
                                        <span className="mt-1 text-[9px] text-slate-600 flex items-center gap-0.5">
                                            <CheckCircle className="w-2.5 h-2.5 text-emerald-600" /> Resolved
                                        </span>
                                    )}
                                </div>
                            ))}
                        </div>

                        {comments.length > 4 && (
                            <button onClick={() => setShowAllComments(!showAllComments)}
                                className="w-full text-[9px] text-slate-600 hover:text-slate-400 flex items-center justify-center gap-1 transition-colors py-0.5">
                                {showAllComments
                                    ? <><ChevronUp className="w-2.5 h-2.5" /> Show less</>
                                    : <><ChevronDown className="w-2.5 h-2.5" /> +{comments.length - 4} more</>
                                }
                            </button>
                        )}
                    </>
                )}
            </div>

            {/* CTA Buttons */}
            <div className="space-y-1.5">
                {/* Submit Revision (client with drafts) */}
                {userRole === 'client' && draftComments.length > 0 && (
                    <>
                        {revisionError && <p className="text-[9px] text-red-400 px-0.5">{revisionError}</p>}
                        <button onClick={handleSubmitRevision} disabled={submittingRevision || revisionDanger}
                            className="w-full flex items-center justify-center gap-1.5 h-8 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-amber-950 font-bold text-xs transition-all disabled:opacity-40">
                            {submittingRevision
                                ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Submitting...</>
                                : <><Send className="w-3.5 h-3.5" /> Submit {draftComments.length} Draft{draftComments.length > 1 ? 's' : ''}</>
                            }
                        </button>
                    </>
                )}

                {/* Open Review Session */}
                {hasFinalFiles && (
                    <Link href={`/projects/${projectId}/review`}
                        className="flex items-center justify-center gap-1.5 w-full h-7 rounded-xl border border-white/[0.07] bg-white/[0.02] hover:bg-white/[0.05] text-slate-500 hover:text-slate-200 font-medium text-[10px] transition-all">
                        <Play className="w-2.5 h-2.5" /> Open Review Session
                    </Link>
                )}
            </div>
        </div>
    );
}
