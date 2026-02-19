'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import api from '@/lib/api';
import { CheckCircle, XCircle, Loader2, ArrowRight } from 'lucide-react';
import Link from 'next/link';

export default function AcceptInvitePage() {
    const { token } = useParams<{ token: string }>();
    const { user, loading: authLoading } = useAuth();
    const router = useRouter();
    const [status, setStatus] = useState<'loading' | 'success' | 'error' | 'unauthorized'>('loading');
    const [error, setError] = useState('');
    const [inviteData, setInviteData] = useState<any>(null);

    useEffect(() => {
        if (authLoading) return;

        const verifyAndAccept = async () => {
            try {
                // First check if token is valid
                const checkRes = await api.post(`/studio/accept-invite/${token}`);

                if (checkRes.data.invite) {
                    setInviteData(checkRes.data.invite);
                    // If not logged in, we need them to log in/register
                    if (!user) {
                        setStatus('unauthorized');
                        return;
                    }
                    // If logged in as wrong user
                    if (user.email !== checkRes.data.invite.email) {
                        setStatus('error');
                        setError(`This invitation was sent to ${checkRes.data.invite.email}, but you are logged in as ${user.email}.`);
                        return;
                    }
                }

                setStatus('success');
                // Redirect after a delay
                setTimeout(() => router.push('/dashboard'), 3000);
            } catch (err: any) {
                setStatus('error');
                setError(err.response?.data?.error || 'Failed to accept invitation');
            }
        }

        verifyAndAccept();
    }, [token, user, authLoading, router]);

    return (
        <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-center">
            <div className="w-full max-w-md p-8 rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-cyan-500 to-blue-500" />

                {status === 'loading' && (
                    <div className="space-y-4 py-8">
                        <Loader2 className="w-12 h-12 text-cyan-500 animate-spin mx-auto" />
                        <h2 className="text-xl font-bold text-white">Verifying Invitation...</h2>
                        <p className="text-slate-400">Please wait while we process your request.</p>
                    </div>
                )}

                {status === 'success' && (
                    <div className="space-y-4 py-8 animate-in fade-in zoom-in duration-300">
                        <div className="w-16 h-16 bg-emerald-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                            <CheckCircle className="w-10 h-10 text-emerald-500" />
                        </div>
                        <h2 className="text-2xl font-bold text-white">Invitation Accepted!</h2>
                        <p className="text-slate-400">Welcome to the team. You are now a member of the studio.</p>
                        <p className="text-xs text-slate-500 mt-4">Redirecting you to dashboard...</p>
                    </div>
                )}

                {status === 'unauthorized' && (
                    <div className="space-y-4 py-8 animate-in fade-in zoom-in duration-300">
                        <div className="w-16 h-16 bg-cyan-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                            <ArrowRight className="w-10 h-10 text-cyan-500" />
                        </div>
                        <h2 className="text-xl font-bold text-white">Almost there!</h2>
                        <p className="text-slate-400">Please log in or create an account with <strong>{inviteData?.email}</strong> to accept this invitation.</p>
                        <div className="flex flex-col gap-3 mt-8">
                            <Link href={`/login?redirect=/invite/${token}`} className="btn-primary w-full justify-center">Log In</Link>
                            <Link href={`/register?redirect=/invite/${token}&email=${inviteData?.email}&role=${inviteData?.role}&studioId=${inviteData?.studioId}`} className="btn-secondary w-full justify-center">Create Account</Link>
                        </div>
                    </div>
                )}

                {status === 'error' && (
                    <div className="space-y-4 py-8 animate-in fade-in zoom-in duration-300">
                        <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                            <XCircle className="w-10 h-10 text-red-500" />
                        </div>
                        <h2 className="text-xl font-bold text-white">Well, this is awkward.</h2>
                        <p className="text-red-400 text-sm bg-red-500/5 border border-red-500/10 rounded-xl p-4">{error}</p>
                        <div className="pt-6">
                            <Link href="/dashboard" className="text-cyan-500 hover:text-cyan-400 text-sm font-medium transition-colors">Go to Dashboard</Link>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
