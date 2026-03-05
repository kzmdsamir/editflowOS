'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { MessageSquare, X, Send, Loader2, Circle, Shield, User } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import api from '@/lib/api';
import { io, Socket } from 'socket.io-client';

interface ChatMessage {
    id: string;
    text: string;
    userId: string;
    createdAt: string;
    user: { id: string; name: string; role: string };
}

interface OnlineUser { userId: string; name: string; role: string; }

function formatChatTime(dateStr: string) {
    return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// Role badge config
const ROLE_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
    owner: { label: 'Studio', color: '#22d3ee', bg: 'rgba(6,182,212,0.12)' },
    client: { label: 'Client', color: '#a78bfa', bg: 'rgba(139,92,246,0.12)' },
    editor: { label: 'Editor', color: '#34d399', bg: 'rgba(52,211,153,0.12)' },
};

function RoleBadge({ role }: { role: string }) {
    const cfg = ROLE_CONFIG[role] || { label: role, color: '#94a3b8', bg: 'rgba(148,163,184,0.12)' };
    return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[8px] font-bold uppercase tracking-widest"
            style={{ color: cfg.color, background: cfg.bg }}>
            {cfg.label}
        </span>
    );
}

interface ChatPanelProps { projectId?: string | null; }

export default function ChatPanel({ projectId }: ChatPanelProps) {
    const { user } = useAuth();
    const [open, setOpen] = useState(false);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [input, setInput] = useState('');
    const [sending, setSending] = useState(false);
    const [unread, setUnread] = useState(0);
    const [connected, setConnected] = useState(false);
    const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
    const [newMsgPop, setNewMsgPop] = useState(false);
    const bottomRef = useRef<HTMLDivElement>(null);
    const socketRef = useRef<Socket | null>(null);
    const openRef = useRef(open);
    openRef.current = open;

    if (!user || (user.role !== 'client' && user.role !== 'owner')) return null;
    if (!projectId) return null;

    // Determine "other" party based on current user role
    // If I am owner → I chat with client. If I am client → I chat with studio (owner).
    const isOwner = user.role === 'owner';
    const chatLabel = isOwner ? 'Chat with Client' : 'Chat with Studio';
    const otherRole = isOwner ? 'client' : 'owner';   // the OTHER party's role
    const myRoleLabel = isOwner ? 'Studio Owner' : 'Client';

    // Filter online users: only show the OTHER party (not yourself)
    const otherOnline = onlineUsers.filter(u => u.userId !== user.id && u.role === otherRole);
    const isOtherOnline = otherOnline.length > 0;

    const fetchHistory = useCallback(async () => {
        try {
            const res = await api.get(`/projects/${projectId}/chat`);
            setMessages(res.data.messages || []);
        } catch { /* ignore */ }
    }, [projectId]);

    useEffect(() => {
        if (!projectId || !user) return;
        const token = typeof window !== 'undefined' ? localStorage.getItem('editflow_token') : '';
        const base = process.env.NEXT_PUBLIC_API_URL?.replace('/api', '') || 'http://localhost:5000';

        const socket = io(base, { auth: { token }, transports: ['websocket'], reconnectionAttempts: 5 });
        socketRef.current = socket;

        socket.on('connect', () => {
            setConnected(true);
            socket.emit('join:project', projectId);
            // Announce presence
            socket.emit('presence:join', { userId: user.id, name: user.name, role: user.role, projectId });
            fetchHistory();
        });

        socket.on('disconnect', () => setConnected(false));

        socket.on('message:receive', (msg: ChatMessage) => {
            setMessages(prev => {
                if (prev.find(m => m.id === msg.id)) return prev;
                return [...prev, msg];
            });
            if (!openRef.current) {
                setUnread(u => u + 1);
                // Trigger pop animation
                setNewMsgPop(true);
                setTimeout(() => setNewMsgPop(false), 2000);
            }
        });

        socket.on('presence:online', (u: OnlineUser) => {
            setOnlineUsers(prev => prev.find(o => o.userId === u.userId) ? prev : [...prev, u]);
        });
        socket.on('presence:offline', ({ userId }: { userId: string }) => {
            setOnlineUsers(prev => prev.filter(o => o.userId !== userId));
        });

        return () => {
            socket.emit('presence:leave', { userId: user.id, projectId });
            socket.disconnect();
            socketRef.current = null;
        };
    }, [projectId, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (open) setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    }, [messages, open]);

    const handleOpen = () => { setOpen(true); setUnread(0); setNewMsgPop(false); };
    const handleClose = () => setOpen(false);

    const handleSend = async () => {
        if (!input.trim() || sending) return;
        const text = input.trim();
        setInput('');
        setSending(true);
        if (socketRef.current?.connected) {
            socketRef.current.emit('message:send', { projectId, text });
        } else {
            try {
                const res = await api.post(`/projects/${projectId}/chat`, { text });
                setMessages(prev => [...prev, res.data.message]);
            } catch { setInput(text); }
        }
        setSending(false);
    };

    const isMine = (msg: ChatMessage) => msg.userId === user.id;

    return (
        <div className="fixed bottom-6 right-6 z-[150] flex flex-col items-end gap-3">

            {/* ── Chat Panel ── */}
            <div
                className="overflow-hidden transition-all duration-300 ease-in-out"
                style={{
                    width: open ? 344 : 0,
                    maxHeight: open ? 540 : 0,
                    opacity: open ? 1 : 0,
                    transform: open ? 'translateY(0)' : 'translateY(16px)',
                    borderRadius: 20,
                    boxShadow: open ? '0 32px 80px rgba(0,0,0,0.75), 0 0 0 1px rgba(255,255,255,0.08)' : 'none',
                    background: 'linear-gradient(180deg, #0D1521 0%, #0A111A 100%)',
                }}
            >
                {/* Header */}
                <div className="px-4 py-3 flex items-center justify-between"
                    style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                    <div className="flex items-center gap-2.5 flex-1 min-w-0">
                        {/* Other party presence */}
                        <div className="relative shrink-0">
                            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 to-purple-700 flex items-center justify-center text-xs font-bold text-white">
                                {isOwner ? 'C' : 'S'}
                            </div>
                            {/* Online indicator */}
                            <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#0D1521] transition-colors ${isOtherOnline ? 'bg-emerald-400' : 'bg-slate-600'}`} />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                                <span className="text-xs font-semibold text-slate-200 truncate">
                                    {isOwner ? 'Client' : 'Studio Owner'}
                                </span>
                                <RoleBadge role={otherRole} />
                            </div>
                            <p className="text-[9px] text-slate-600 mt-0">
                                {isOtherOnline
                                    ? <span className="text-emerald-400">● Online</span>
                                    : <span>● Offline</span>}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                        {/* My role badge */}
                        <RoleBadge role={user.role} />
                        <button onClick={handleClose}
                            className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:text-white hover:bg-white/10 transition-all">
                            <X className="w-3.5 h-3.5" />
                        </button>
                    </div>
                </div>

                {/* Status bar */}
                <div className="px-4 py-2 flex items-center justify-between"
                    style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', background: 'rgba(255,255,255,0.015)' }}>
                    <span className="text-[9px] text-slate-600 uppercase tracking-widest font-semibold">Private Channel</span>
                    <span className={`flex items-center gap-1 text-[9px] font-medium ${connected ? 'text-emerald-400' : 'text-slate-600'}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-emerald-400' : 'bg-slate-600'}`} />
                        {connected ? 'Live' : 'Connecting...'}
                    </span>
                </div>

                {/* Messages */}
                <div className="flex flex-col gap-2 p-4 overflow-y-auto" style={{ maxHeight: 340 }}>
                    {messages.length === 0 && (
                        <div className="flex flex-col items-center gap-2 py-8 text-center">
                            <MessageSquare className="w-7 h-7 text-slate-700" />
                            <p className="text-[10px] text-slate-600">No messages yet. Start the conversation.</p>
                        </div>
                    )}
                    {messages.map((msg, i) => {
                        const mine = isMine(msg);
                        const isFirst = i === 0 || messages[i - 1].userId !== msg.userId;
                        return (
                            <div key={msg.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'} chat-msg-in`}>
                                {/* Sender info — only on first of a group */}
                                {isFirst && (
                                    <div className={`flex items-center gap-1.5 mb-1 ${mine ? 'flex-row-reverse' : ''}`}>
                                        <span className="text-[9px] text-slate-500 font-medium">
                                            {mine ? myRoleLabel : (isOwner ? 'Client' : 'Studio')}
                                        </span>
                                        <RoleBadge role={msg.user.role} />
                                    </div>
                                )}
                                <div className={`max-w-[82%] px-3 py-2 text-xs leading-relaxed ${mine
                                    ? 'bg-gradient-to-br from-cyan-500 to-cyan-600 text-slate-900 font-medium rounded-2xl rounded-br-sm shadow-lg shadow-cyan-500/20'
                                    : 'bg-white/[0.07] text-slate-200 rounded-2xl rounded-bl-sm border border-white/[0.06]'
                                    }`}>
                                    {msg.text}
                                </div>
                                <span className="text-[8px] text-slate-700 mt-0.5 mx-1">
                                    {formatChatTime(msg.createdAt)}
                                </span>
                            </div>
                        );
                    })}
                    <div ref={bottomRef} />
                </div>

                {/* Input */}
                <div className="flex items-center gap-2 px-3 py-3"
                    style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                    <input
                        type="text"
                        value={input}
                        onChange={e => setInput(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                        placeholder={`Message ${isOwner ? 'client' : 'studio'}...`}
                        className="flex-1 bg-white/[0.04] border border-white/[0.07] rounded-xl px-3 py-2 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/40 transition-all"
                    />
                    <button
                        onClick={handleSend}
                        disabled={!input.trim() || sending}
                        className="w-8 h-8 flex items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-cyan-600 hover:from-cyan-400 hover:to-cyan-500 disabled:opacity-30 text-slate-900 transition-all active:scale-95 shrink-0 shadow-lg shadow-cyan-500/25"
                    >
                        {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    </button>
                </div>
            </div>

            {/* ── Floating Trigger ── */}
            <button
                onClick={open ? handleClose : handleOpen}
                className={`relative flex items-center gap-2 h-11 px-4 rounded-2xl transition-all active:scale-95 group ${newMsgPop ? 'animate-chat-pop' : 'hover:scale-105'}`}
                style={{
                    background: 'linear-gradient(135deg, #06B6D4, #0891B2)',
                    boxShadow: newMsgPop
                        ? '0 0 32px rgba(6,182,212,0.7), 0 8px 24px rgba(0,0,0,0.4)'
                        : '0 0 24px rgba(6,182,212,0.4), 0 4px 16px rgba(0,0,0,0.3)',
                    minWidth: 44,
                }}
                title={chatLabel}
            >
                {open ? <X className="w-5 h-5 text-white shrink-0" /> : <MessageSquare className="w-5 h-5 text-white shrink-0" />}
                {!open && (
                    <span className="text-white text-xs font-semibold whitespace-nowrap pr-1">{chatLabel}</span>
                )}
                {/* Unread badge */}
                {!open && unread > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 bg-red-500 rounded-full text-[9px] text-white font-bold flex items-center justify-center shadow-lg">
                        {unread > 9 ? '9+' : unread}
                    </span>
                )}
                {/* Other-party online dot on button */}
                {!open && isOtherOnline && unread === 0 && (
                    <span className="absolute -top-1 -right-1 w-3 h-3 bg-emerald-400 rounded-full border-2 border-[#0A111A] shadow" />
                )}
            </button>
        </div>
    );
}
