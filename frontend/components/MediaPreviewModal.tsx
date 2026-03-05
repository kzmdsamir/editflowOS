'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import { X, Download, FileText, Loader2, AlertCircle, Volume2, Maximize2 } from 'lucide-react';

// ── Types ────────────────────────────────────────────────────────────────────

export interface PreviewFile {
    id: string;
    fileName: string;
    mimeType?: string;
    size?: string | number;
    createdAt?: string;
    streamUrl: string;
}

interface MediaPreviewModalProps {
    file: PreviewFile;
    onClose: () => void;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatBytes(b?: string | number) {
    const n = Number(b);
    if (!n) return '';
    if (n < 1024) return `${n} B`;
    if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1073741824) return `${(n / 1048576).toFixed(1)} MB`;
    return `${(n / 1073741824).toFixed(2)} GB`;
}

function guessType(fileName: string, mimeType?: string): 'video' | 'image' | 'other' {
    if (mimeType?.startsWith('video/')) return 'video';
    if (mimeType?.startsWith('image/')) return 'image';
    const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
    if (['mp4', 'mov', 'avi', 'mkv', 'webm', 'ogg'].includes(ext)) return 'video';
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'avif'].includes(ext)) return 'image';
    return 'other';
}

// ── Component ────────────────────────────────────────────────────────────────

export default function MediaPreviewModal({ file, onClose }: MediaPreviewModalProps) {
    const overlayRef = useRef<HTMLDivElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const [visible, setVisible] = useState(false);      // entrance animation
    const [mediaLoading, setMediaLoading] = useState(true);
    const [mediaError, setMediaError] = useState(false);
    const [downloading, setDownloading] = useState(false);

    const mediaType = guessType(file.fileName, file.mimeType);

    // ── Entrance animation ──────────────────────────────────────────────────
    useEffect(() => {
        // Delay 1 frame so CSS transition fires
        const t = requestAnimationFrame(() => setVisible(true));
        return () => cancelAnimationFrame(t);
    }, []);

    // ── ESC key ─────────────────────────────────────────────────────────────
    useEffect(() => {
        const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') handleClose(); };
        document.addEventListener('keydown', handler);
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', handler);
            document.body.style.overflow = '';
        };
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    // ── Close with exit animation ────────────────────────────────────────────
    const handleClose = useCallback(() => {
        setVisible(false);
        // Wait for CSS transition before unmounting
        setTimeout(onClose, 180);
    }, [onClose]);

    // ── Outside click ───────────────────────────────────────────────────────
    const handleOverlayClick = (e: React.MouseEvent) => {
        if (e.target === overlayRef.current) handleClose();
    };

    // ── Controlled fetch-blob download (no page navigation) ─────────────────
    const handleDownload = async () => {
        if (downloading) return;
        setDownloading(true);
        try {
            const res = await fetch(file.streamUrl);
            if (!res.ok) throw new Error('Download failed');
            const blob = await res.blob();
            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = file.fileName;
            a.style.display = 'none';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            // Revoke after browser queues the download
            setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
        } catch {
            // Graceful fallback — still doesn't navigate
        } finally {
            setDownloading(false);
        }
    };

    return (
        <div
            ref={overlayRef}
            onClick={handleOverlayClick}
            role="dialog"
            aria-modal="true"
            aria-label={`Preview: ${file.fileName}`}
            className="fixed inset-0 z-[300] flex items-center justify-center p-4"
            style={{
                background: `rgba(0,0,0,${visible ? '0.88' : '0'})`,
                backdropFilter: `blur(${visible ? 14 : 0}px)`,
                transition: 'background 0.18s ease, backdrop-filter 0.18s ease',
            }}
        >
            {/* ── Panel ── */}
            <div
                className="relative w-full max-w-4xl rounded-2xl border border-white/[0.09] overflow-hidden flex flex-col"
                style={{
                    background: 'rgba(10,17,26,0.98)',
                    maxHeight: '90vh',
                    transform: visible ? 'translateY(0) scale(1)' : 'translateY(20px) scale(0.97)',
                    opacity: visible ? 1 : 0,
                    transition: 'transform 0.18s cubic-bezier(0.34,1.56,0.64,1), opacity 0.18s ease',
                    boxShadow: '0 40px 120px rgba(0,0,0,0.8), 0 0 0 1px rgba(255,255,255,0.07)',
                }}
                onClick={e => e.stopPropagation()}
            >
                {/* ── Header ── */}
                <div className="flex items-center gap-3 px-5 py-3.5 shrink-0"
                    style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                    {/* File info */}
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-200 truncate">{file.fileName}</p>
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            {file.mimeType && (
                                <span className="text-[10px] text-slate-600 font-mono">{file.mimeType}</span>
                            )}
                            {file.size && (
                                <span className="text-[10px] text-slate-600">· {formatBytes(file.size)}</span>
                            )}
                            {file.createdAt && (
                                <span className="text-[10px] text-slate-600">
                                    · {new Date(file.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-1.5 shrink-0">
                        <button
                            onClick={handleDownload}
                            disabled={downloading}
                            title="Download file"
                            className="flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium text-slate-300 bg-white/[0.05] border border-white/[0.08] hover:bg-white/[0.09] active:scale-95 transition-all disabled:opacity-50"
                        >
                            {downloading
                                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                : <Download className="w-3.5 h-3.5" />}
                            {downloading ? 'Downloading…' : 'Download'}
                        </button>
                        <button
                            onClick={handleClose}
                            title="Close (Esc)"
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-all focus:outline-none focus:ring-2 focus:ring-white/20"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* ── Media Content ── */}
                <div className="flex-1 min-h-0 flex items-center justify-center relative" style={{ maxHeight: 'calc(90vh - 64px)' }}>

                    {/* Loading overlay */}
                    {mediaLoading && !mediaError && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 z-10"
                            style={{ background: 'rgba(10,17,26,0.7)', backdropFilter: 'blur(4px)' }}>
                            <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
                            <p className="text-sm text-slate-500">Loading preview…</p>
                        </div>
                    )}

                    {/* Error state */}
                    {mediaError && (
                        <div className="flex flex-col items-center gap-4 py-16 text-slate-500">
                            <AlertCircle className="w-10 h-10 text-red-400/60" />
                            <div className="text-center">
                                <p className="text-sm text-slate-400 font-medium">Preview failed to load</p>
                                <p className="text-xs text-slate-600 mt-1">Try downloading the file directly</p>
                            </div>
                            <button
                                onClick={handleDownload}
                                disabled={downloading}
                                className="flex items-center gap-2 h-9 px-4 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-sm font-medium hover:bg-cyan-500/15 transition-all"
                            >
                                {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                                Download File
                            </button>
                        </div>
                    )}

                    {/* ── VIDEO ── */}
                    {mediaType === 'video' && !mediaError && (
                        <video
                            ref={videoRef}
                            src={file.streamUrl}
                            controls
                            autoPlay={false}
                            playsInline
                            preload="metadata"
                            className="w-full rounded-b-2xl"
                            style={{ maxHeight: 'calc(90vh - 64px)', objectFit: 'contain', display: mediaLoading ? 'none' : 'block' }}
                            onLoadedMetadata={() => setMediaLoading(false)}
                            onCanPlay={() => setMediaLoading(false)}
                            onError={() => { setMediaLoading(false); setMediaError(true); }}
                        />
                    )}

                    {/* ── IMAGE ── */}
                    {mediaType === 'image' && !mediaError && (
                        <div className="w-full h-full flex items-center justify-center p-4">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={file.streamUrl}
                                alt={file.fileName}
                                className="rounded-xl"
                                style={{
                                    maxWidth: '100%',
                                    maxHeight: 'calc(90vh - 88px)',
                                    objectFit: 'contain',
                                    display: mediaLoading ? 'none' : 'block',
                                }}
                                onLoad={() => setMediaLoading(false)}
                                onError={() => { setMediaLoading(false); setMediaError(true); }}
                            />
                        </div>
                    )}

                    {/* ── OTHER FILE TYPE ── */}
                    {mediaType === 'other' && !mediaError && (
                        <div className="flex flex-col items-center gap-5 py-16">
                            <div className="w-16 h-16 rounded-2xl bg-white/[0.04] border border-white/[0.07] flex items-center justify-center">
                                <FileText className="w-8 h-8 text-slate-500" />
                            </div>
                            <div className="text-center">
                                <p className="text-sm text-slate-400 font-medium">{file.fileName}</p>
                                <p className="text-xs text-slate-600 mt-1">No in-page preview available for this file type</p>
                            </div>
                            <button
                                onClick={() => { setMediaLoading(false); handleDownload(); }}
                                disabled={downloading}
                                className="flex items-center gap-2 h-9 px-5 rounded-xl bg-cyan-500 hover:bg-cyan-400 active:scale-95 text-slate-900 font-bold text-sm transition-all shadow-lg shadow-cyan-500/25"
                            >
                                {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                                Download File
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
