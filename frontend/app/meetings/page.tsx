'use client';
import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth-context';
import api from '@/lib/api';
import {
    CalendarDays, Clock, Video, ExternalLink, Loader2,
    TrendingUp, CheckCircle2, XCircle, Calendar, ChevronDown, ChevronUp, Users,
} from 'lucide-react';

interface Meeting {
    id: string;
    projectId: string;
    platform: string;
    scheduledAt: string;
    meetingLink: string;
    notes?: string;
    status: 'scheduled' | 'completed' | 'cancelled';
    createdAt: string;
    project?: { id: string; name: string };
    createdBy?: { id: string; name: string; role?: string };
}

const STATUS_CFG = {
    scheduled: { label: 'Scheduled', dot: 'bg-cyan-400 animate-pulse', pill: 'text-cyan-400 bg-cyan-400/10 border-cyan-400/20' },
    completed: { label: 'Completed', dot: 'bg-emerald-400', pill: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20' },
    cancelled: { label: 'Cancelled', dot: 'bg-slate-500', pill: 'text-slate-500 bg-slate-500/10 border-slate-500/20' },
};

const PLATFORM: Record<string, { icon: string; name: string; color: string }> = {
    zoom: { icon: '🎥', name: 'Zoom', color: '#2D8CFF' },
    meet: { icon: '📹', name: 'Google Meet', color: '#34A853' },
    teams: { icon: '💼', name: 'Teams', color: '#6264A7' },
};

function fmtDate(d: string) {
    return new Date(d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}
function fmtTime(d: string) {
    return new Date(d).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}
function isPast(d: string) { return new Date(d) < new Date(); }
function msUntil(d: string) { return new Date(d).getTime() - Date.now(); }
function formatCountdown(ms: number) {
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    if (h > 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
}

function MeetingCard({ m, expanded, onToggle }: { m: Meeting, expanded: boolean, onToggle: () => void }) {
    const cfg = STATUS_CFG[m.status] || STATUS_CFG.scheduled;
    const isLive = m.status === 'scheduled' && !isPast(m.scheduledAt);
    const ended = m.status === 'scheduled' && isPast(m.scheduledAt);
    const plat = PLATFORM[m.platform] || { icon: '📅', name: m.platform, color: '#94a3b8' };
    const ms = msUntil(m.scheduledAt);

    return (
        <div className={`rounded-2xl border transition-all duration-200 overflow-hidden ${isLive ? 'border-cyan-500/30 shadow-lg shadow-cyan-500/5' : 'border-white/[0.07]'}`}
            style={{ background: isLive ? 'rgba(6,182,212,0.03)' : 'rgba(255,255,255,0.02)' }}>

            {/* Upcoming indicator strip */}
            {isLive && ms < 3600000 && (
                <div className="px-4 py-1.5 text-[10px] font-semibold text-cyan-400 flex items-center gap-1.5 border-b border-cyan-500/15"
                    style={{ background: 'rgba(6,182,212,0.06)' }}>
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                    Starting in {formatCountdown(ms)}
                </div>
            )}

            <button onClick={onToggle} className="w-full flex items-center gap-4 px-4 py-3.5 text-left hover:bg-white/[0.02] transition-all">
                {/* Platform icon */}
                <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0 border border-white/[0.07]"
                    style={{ background: `${plat.color}15` }}>
                    {plat.icon}
                </div>

                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-0.5">
                        {m.project && (
                            <span className="text-xs font-semibold text-slate-300 truncate">{m.project.name}</span>
                        )}
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border ${ended ? 'text-slate-500 bg-slate-500/10 border-slate-500/20' : cfg.pill}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${ended ? 'bg-slate-500' : cfg.dot}`} />
                            {ended ? 'Ended' : cfg.label}
                        </span>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap">
                        <span className="flex items-center gap-1 text-xs text-slate-400">
                            <CalendarDays className="w-3 h-3 text-slate-600" /> {fmtDate(m.scheduledAt)}
                        </span>
                        <span className="flex items-center gap-1 text-xs text-slate-500">
                            <Clock className="w-3 h-3 text-slate-600" /> {fmtTime(m.scheduledAt)}
                        </span>
                        <span className="text-[10px] text-slate-600">{plat.name}</span>
                    </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    {isLive && (
                        <a href={m.meetingLink} target="_blank" rel="noopener noreferrer"
                            onClick={e => e.stopPropagation()}
                            className="flex items-center gap-1.5 h-8 px-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-900 font-bold text-xs transition-all active:scale-95 shadow-lg shadow-cyan-500/30">
                            <Video className="w-3.5 h-3.5" /> Join
                        </a>
                    )}
                    {expanded
                        ? <ChevronUp className="w-3.5 h-3.5 text-slate-600" />
                        : <ChevronDown className="w-3.5 h-3.5 text-slate-600" />}
                </div>
            </button>

            {/* Expanded detail */}
            {expanded && (
                <div className="px-4 pb-4 space-y-3 border-t border-white/[0.05]" style={{ paddingTop: 12 }}>
                    {m.notes && (
                        <p className="text-xs text-slate-400 leading-relaxed bg-white/[0.02] border border-white/[0.05] rounded-xl px-3 py-2">
                            {m.notes}
                        </p>
                    )}
                    {m.createdBy && (
                        <div className="flex items-center gap-1.5">
                            <Users className="w-3 h-3 text-slate-600" />
                            <span className="text-[10px] text-slate-600">Organized by <span className="text-slate-400">{m.createdBy.name}</span></span>
                        </div>
                    )}
                    <a href={m.meetingLink} target="_blank" rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-[10px] text-slate-500 hover:text-cyan-400 transition-colors">
                        <ExternalLink className="w-3 h-3" /> {m.meetingLink}
                    </a>
                </div>
            )}
        </div>
    );
}

export default function MeetingsPage() {
    const { user } = useAuth();
    const [meetings, setMeetings] = useState<Meeting[]>([]);
    const [loading, setLoading] = useState(true);
    const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
    const [expandedId, setExpandedId] = useState<string | null>(null);

    useEffect(() => {
        api.get('/meetings/all').then(res => {
            setMeetings(res.data.meetings || []);
        }).catch(() => { }).finally(() => setLoading(false));
    }, []);

    const upcoming = meetings.filter(m => m.status === 'scheduled' && !isPast(m.scheduledAt));
    const past = meetings.filter(m => m.status !== 'scheduled' || isPast(m.scheduledAt));
    const displayed = tab === 'upcoming' ? upcoming : past;
    const nextMeeting = upcoming[0];

    // KPI counts
    const kpis = [
        { label: 'Upcoming', value: upcoming.length, icon: Calendar, color: 'text-cyan-400', bg: 'rgba(6,182,212,0.08)', border: 'rgba(6,182,212,0.15)' },
        { label: 'Completed', value: meetings.filter(m => m.status === 'completed').length, icon: CheckCircle2, color: 'text-emerald-400', bg: 'rgba(52,211,153,0.08)', border: 'rgba(52,211,153,0.15)' },
        { label: 'Cancelled', value: meetings.filter(m => m.status === 'cancelled').length, icon: XCircle, color: 'text-slate-500', bg: 'rgba(100,116,139,0.06)', border: 'rgba(100,116,139,0.12)' },
        { label: 'Total', value: meetings.length, icon: TrendingUp, color: 'text-violet-400', bg: 'rgba(139,92,246,0.08)', border: 'rgba(139,92,246,0.15)' },
    ];

    return (
        <div className="max-w-3xl mx-auto space-y-6">

            {/* ── Header ── */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl font-bold text-white">Meetings</h1>
                    <p className="text-sm text-slate-500 mt-0.5">All meetings across your projects</p>
                </div>
            </div>

            {/* ── KPI Row ── */}
            {!loading && (
                <div className="grid grid-cols-4 gap-3">
                    {kpis.map(k => {
                        const Icon = k.icon;
                        return (
                            <div key={k.label} className="rounded-2xl border p-3.5 flex flex-col gap-2"
                                style={{ background: k.bg, borderColor: k.border }}>
                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">{k.label}</span>
                                    <Icon className={`w-3.5 h-3.5 ${k.color}`} />
                                </div>
                                <span className={`text-2xl font-black ${k.color}`}>{k.value}</span>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* ── Next Meeting highlight card ── */}
            {!loading && nextMeeting && (
                <div className="rounded-2xl p-4 flex items-center gap-4 border border-cyan-500/25 relative overflow-hidden"
                    style={{ background: 'linear-gradient(135deg, rgba(6,182,212,0.08), rgba(8,145,178,0.04))' }}>
                    <div className="absolute top-0 right-0 w-40 h-40 rounded-full opacity-5"
                        style={{ background: 'radial-gradient(circle, #06B6D4, transparent)', transform: 'translate(30%, -30%)' }} />
                    <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-500/25 flex items-center justify-center text-2xl shrink-0">
                        {PLATFORM[nextMeeting.platform]?.icon || '📅'}
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                            <span className="text-[9px] font-bold text-cyan-400 uppercase tracking-widest">Next Meeting</span>
                            {nextMeeting.project && (
                                <span className="text-[9px] text-slate-500">· {nextMeeting.project.name}</span>
                            )}
                        </div>
                        <p className="text-sm font-semibold text-white">{fmtDate(nextMeeting.scheduledAt)}</p>
                        <p className="text-xs text-slate-400">{fmtTime(nextMeeting.scheduledAt)} · {PLATFORM[nextMeeting.platform]?.name || nextMeeting.platform}</p>
                    </div>
                    {msUntil(nextMeeting.scheduledAt) < 3600000 * 24 && (
                        <a href={nextMeeting.meetingLink} target="_blank" rel="noopener noreferrer"
                            className="flex items-center gap-1.5 h-9 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-900 font-bold text-xs transition-all active:scale-95 shadow-lg shadow-cyan-500/30 shrink-0">
                            <Video className="w-3.5 h-3.5" /> Join Now
                        </a>
                    )}
                </div>
            )}

            {/* ── Tabs ── */}
            <div className="flex gap-1 p-1 bg-white/[0.03] rounded-xl border border-white/[0.06] w-fit">
                {(['upcoming', 'past'] as const).map(t => (
                    <button key={t} onClick={() => setTab(t)}
                        className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all capitalize ${tab === t
                            ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
                            : 'text-slate-400 hover:text-slate-200'
                            }`}>
                        {t}
                        <span className="ml-1.5 text-[10px] opacity-60">
                            ({t === 'upcoming' ? upcoming.length : past.length})
                        </span>
                    </button>
                ))}
            </div>

            {/* ── List ── */}
            {loading ? (
                <div className="flex items-center justify-center py-16">
                    <Loader2 className="w-5 h-5 animate-spin text-slate-600" />
                </div>
            ) : displayed.length === 0 ? (
                <div className="text-center py-16">
                    <CalendarDays className="w-8 h-8 mx-auto mb-3 text-slate-700" />
                    <p className="text-slate-500 text-sm">No {tab} meetings</p>
                    <p className="text-slate-700 text-xs mt-1">Meetings are scheduled inside individual projects</p>
                </div>
            ) : (
                <div className="space-y-2.5">
                    {displayed.map(m => (
                        <MeetingCard
                            key={m.id}
                            m={m}
                            expanded={expandedId === m.id}
                            onToggle={() => setExpandedId(expandedId === m.id ? null : m.id)}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}
