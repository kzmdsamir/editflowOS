'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { MessageSquare, X, Send, Loader2, Wifi, WifiOff } from 'lucide-react';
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
    const bottomRef = useRef<HTMLDivElement>(null);
    const socketRef = useRef<Socket | null>(null);
    const openRef = useRef(open);
    openRef.current = open;

    // Only visible to client and owner on a project page
    if (!user || (user.role !== 'client' && user.role !== 'owner')) return null;
    if (!projectId) return null;

    // Load history once
    const fetchHistory = useCallback(async () => {
        try {
            const res = await api.get(`/projects/${projectId}/chat`);
            setMessages(res.data.messages || []);
        } catch { /* ignore */ }
    }, [projectId]);

    // Connect Socket.IO
    useEffect(() => {
        if (!projectId || !user) return;
        const token = typeof window !== 'undefined' ? localStorage.getItem('editflow_token') : '';
        const base = process.env.NEXT_PUBLIC_API_URL?.replace('/api', '') || 'http://localhost:5000';

        const socket = io(base, {
            auth: { token },
            transports: ['websocket'],
            reconnectionAttempts: 5,
        });
        socketRef.current = socket;

        socket.on('connect', () => {
            setConnected(true);
            socket.emit('join:project', projectId);
            fetchHistory();
        });

        socket.on('disconnect', () => setConnected(false));

        socket.on('message:receive', (msg: ChatMessage) => {
            setMessages(prev => {
                // Deduplicate by id
                if (prev.find(m => m.id === msg.id)) return prev;
                return [...prev, msg];
            });
            if (!openRef.current) setUnread(u => u + 1);
        });

        socket.on('presence:online', (u: OnlineUser) => {
            setOnlineUsers(prev => prev.find(o => o.userId === u.userId) ? prev : [...prev, u]);
        });
        socket.on('presence:offline', ({ userId }: { userId: string }) => {
            setOnlineUsers(prev => prev.filter(o => o.userId !== userId));
        });

        return () => { socket.disconnect(); socketRef.current = null; };
    }, [projectId, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (open) setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    }, [messages, open]);

    const handleOpen = () => {
        setOpen(true);
        setUnread(0);
    };
    const handleClose = () => setOpen(false);

    const handleSend = async () => {
        if (!input.trim() || sending) return;
        const text = input.trim();
        setInput('');
        setSending(true);

        if (socketRef.current?.connected) {
            socketRef.current.emit('message:send', { projectId, text });
        } else {
            // Fallback: HTTP POST
            try {
                const res = await api.post(`/projects/${projectId}/chat`, { text });
                setMessages(prev => [...prev, res.data.message]);
            } catch { setInput(text); }
        }
        setSending(false);
    };

    const isMine = (msg: ChatMessage) => msg.userId === user.id;

    // Determine other party label
    const otherLabel = user.role === 'client' ? 'Studio' : 'Client';
    const myLabel = user.role === 'client' ? 'You (Client)' : 'You (Studio)';

    return (
        // Positioned bottom-right with enough margin to not overlap the Send/Revision buttons
        <div className="fixed bottom-6 right-6 z-[150] flex flex-col items-end gap-3">
            {/* Slide-in Panel */}
            <div
                className="overflow-hidden transition-all duration-300 ease-in-out"
                style={{
                    width: open ? 340 : 0,
                    maxHeight: open ? 520 : 0,
                    opacity: open ? 1 : 0,
                    transform: open ? 'translateY(0)' : 'translateY(16px)',
                    borderRadius: 18,
                    boxShadow: open ? '0 28px 80px rgba(0,0,0,0.7)' : 'none',
                    background: '#0C1320',
                    border: open ? '1px solid rgba(255,255,255,0.08)' : 'none',
                }}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                    <div className="flex items-center gap-2.5">
                        {connected
                            ? <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                            : <WifiOff className="w-3.5 h-3.5 text-slate-500" />}
                        <span className="text-sm font-semibold text-white">Private Chat</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-white/[0.06] text-slate-400">
                            {otherLabel} ↔ You
                        </span>
                    </div>
                    <div className="flex items-center gap-2">
                        {onlineUsers.length > 0 && (
                            <span className="flex items-center gap-1 text-[10px] text-emerald-400">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                {onlineUsers[0].name} online
                            </span>
                        )}
                        <button onClick={handleClose} className="p-1 text-slate-500 hover:text-white transition-colors rounded-lg hover:bg-white/5">
                            <X className="w-3.5 h-3.5" />
                        </button>
                    </div>
                </div>

                {/* Messages */}
                <div className="flex flex-col gap-2.5 p-4 overflow-y-auto" style={{ maxHeight: 360 }}>
                    {messages.length === 0 && (
                        <div className="text-[10px] text-slate-600 italic text-center py-6">
                            Private channel between Client and Studio.
                        </div>
                    )}
                    {messages.map(msg => (
                        <div key={msg.id} className={`flex flex-col ${isMine(msg) ? 'items-end' : 'items-start'}`}>
                            <div className={`max-w-[82%] px-3 py-2 rounded-2xl text-xs leading-relaxed ${isMine(msg)
                                    ? 'bg-cyan-500 text-slate-900 font-medium rounded-br-sm'
                                    : 'bg-white/[0.07] text-slate-200 rounded-bl-sm'
                                }`}>
                                {msg.text}
                            </div>
                            <span className="text-[9px] text-slate-600 mt-1 mx-1">
                                {isMine(msg) ? myLabel : msg.user.name} · {formatChatTime(msg.createdAt)}
                            </span>
                        </div>
                    ))}
                    <div ref={bottomRef} />
                </div>

                {/* Input */}
                <div className="flex items-center gap-2 px-3 py-2.5" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                    <input
                        type="text"
                        value={input}
                        onChange={e => setInput(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                        placeholder={`Message ${otherLabel}...`}
                        className="flex-1 bg-white/[0.04] border border-white/[0.07] rounded-xl px-3 py-2 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/40 transition-all"
                    />
                    <button
                        onClick={handleSend}
                        disabled={!input.trim() || sending}
                        className="w-8 h-8 flex items-center justify-center rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-30 text-slate-900 transition-all active:scale-95 shrink-0"
                    >
                        {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    </button>
                </div>
            </div>

            {/* Floating Trigger */}
            <button
                onClick={open ? handleClose : handleOpen}
                className="relative w-12 h-12 rounded-full flex items-center justify-center transition-all active:scale-95 hover:scale-105"
                style={{ background: 'linear-gradient(135deg, #06B6D4, #0891B2)', boxShadow: '0 0 24px rgba(6,182,212,0.4)' }}
                title="Private Chat"
            >
                {open ? <X className="w-5 h-5 text-white" /> : <MessageSquare className="w-5 h-5 text-white" />}
                {!open && unread > 0 && (
                    <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 rounded-full text-[9px] text-white font-bold flex items-center justify-center animate-bounce">
                        {unread > 9 ? '9+' : unread}
                    </span>
                )}
            </button>
        </div>
    );
}
