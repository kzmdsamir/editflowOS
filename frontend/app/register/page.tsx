'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { Eye, EyeOff, Zap, AlertCircle, Lock, CheckCircle } from 'lucide-react';

const ROLE_LABELS: Record<string, { label: string; desc: string }> = {
    editor: { label: 'Video Editor', desc: 'Manage projects & deliver files' },
    owner: { label: 'Studio Owner', desc: 'Full access, manage team' },
    client: { label: 'Client', desc: 'Review & approve deliverables' },
};

const ROLES = ['editor', 'owner', 'client'];

export default function RegisterPage() {
    const { register } = useAuth();
    const router = useRouter();
    const searchParams = useSearchParams();
    const redirectUrl = searchParams.get('redirect');

    // Invite params — lock email and role when present
    const inviteEmail = searchParams.get('email') || '';
    const inviteRole = searchParams.get('role') || '';
    const inviteToken = searchParams.get('token') || '';
    const isInvite = !!(inviteEmail && inviteRole);

    const [form, setForm] = useState({
        name: '',
        email: inviteEmail,
        password: '',
        role: inviteRole || 'editor',
    });
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if ((e.target.name === 'email' && isInvite) || (e.target.name === 'role' && isInvite)) return;
        setForm({ ...form, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (form.password.length < 6) {
            setError('Password must be at least 6 characters');
            return;
        }
        setLoading(true);
        try {
            await register(form.name, form.email, form.password, form.role);
            router.push(redirectUrl || '/dashboard');
        } catch (err: unknown) {
            const msg =
                (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
                'Registration failed. Please try again.';
            setError(msg);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-900 bg-grid flex items-center justify-center p-4">
            <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

            <div className="relative w-full max-w-md animate-fade-in">
                {/* Logo */}
                <div className="text-center mb-8">
                    <div className="inline-flex items-center gap-2 mb-4">
                        <div className="w-10 h-10 bg-cyan-500 rounded-xl flex items-center justify-center glow-cyan-sm">
                            <Zap className="w-5 h-5 text-slate-900" />
                        </div>
                        <span className="text-xl font-bold text-white">EditFlow OS</span>
                    </div>
                    {isInvite ? (
                        <>
                            <h1 className="text-2xl font-bold text-white mb-1">Accept Your Invitation</h1>
                            <p className="text-slate-400 text-sm">Create your account to join the studio</p>
                        </>
                    ) : (
                        <>
                            <h1 className="text-2xl font-bold text-white mb-1">Create your workspace</h1>
                            <p className="text-slate-400 text-sm">Start managing projects like a pro</p>
                        </>
                    )}
                </div>

                <div className="card border-slate-700">
                    {/* Invite banner */}
                    {isInvite && (
                        <div className="flex items-start gap-2.5 mb-5 px-3.5 py-3 rounded-xl bg-cyan-500/8 border border-cyan-500/20">
                            <CheckCircle className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                            <div>
                                <p className="text-xs font-semibold text-cyan-300">You have been invited as a <span className="capitalize">{inviteRole}</span></p>
                                <p className="text-[11px] text-slate-400 mt-0.5">Your role is locked by the studio owner. Just set your name and password.</p>
                            </div>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-5">
                        {error && (
                            <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-red-400 text-sm">
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                {error}
                            </div>
                        )}

                        {/* Name */}
                        <div>
                            <label className="block text-sm font-medium text-slate-300 mb-2">Full Name</label>
                            <input
                                name="name" type="text" className="input-field"
                                placeholder="Alex Johnson" value={form.name}
                                onChange={handleChange} required autoFocus
                            />
                        </div>

                        {/* Email — readonly if invite */}
                        <div>
                            <label className="block text-sm font-medium text-slate-300 mb-2">
                                Email {isInvite && <span className="text-slate-500 text-xs">(locked by invite)</span>}
                            </label>
                            <div className="relative">
                                <input
                                    name="email" type="email"
                                    className={`input-field pr-10 ${isInvite ? 'opacity-60 cursor-not-allowed' : ''}`}
                                    placeholder="you@example.com" value={form.email}
                                    onChange={handleChange} required readOnly={isInvite}
                                />
                                {isInvite && <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />}
                            </div>
                        </div>

                        {/* Password */}
                        <div>
                            <label className="block text-sm font-medium text-slate-300 mb-2">Password</label>
                            <div className="relative">
                                <input
                                    name="password" type={showPassword ? 'text' : 'password'}
                                    className="input-field pr-12" placeholder="Min. 6 characters"
                                    value={form.password} onChange={handleChange} required
                                />
                                <button type="button" onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition-colors">
                                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>

                        {/* Role — locked chip if invite, selector otherwise */}
                        <div>
                            <label className="block text-sm font-medium text-slate-300 mb-2">Role</label>
                            {isInvite ? (
                                <div className="flex items-center gap-2 px-4 py-3 rounded-xl border border-cyan-500/30 bg-cyan-500/8">
                                    <Lock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                                    <div>
                                        <div className="text-xs font-semibold text-cyan-300 capitalize">{inviteRole}</div>
                                        <div className="text-[11px] text-slate-500">{ROLE_LABELS[inviteRole]?.desc}</div>
                                    </div>
                                </div>
                            ) : (
                                <div className="grid grid-cols-3 gap-2">
                                    {ROLES.map((r) => {
                                        const info = ROLE_LABELS[r];
                                        return (
                                            <button key={r} type="button"
                                                onClick={() => setForm({ ...form, role: r })}
                                                className={`p-3 rounded-xl border text-left transition-all duration-200 ${form.role === r
                                                    ? 'border-cyan-500 bg-cyan-500/10 text-cyan-400'
                                                    : 'border-slate-600 bg-slate-800 text-slate-400 hover:border-slate-500'
                                                    }`}>
                                                <div className="text-xs font-semibold">{info.label}</div>
                                                <div className="text-xs opacity-70 mt-0.5 leading-tight">{info.desc}</div>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <button type="submit" disabled={loading}
                            className="btn-primary w-full justify-center py-3 text-base disabled:opacity-50 disabled:cursor-not-allowed">
                            {loading ? (
                                <><div className="w-4 h-4 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" /> Creating account...</>
                            ) : isInvite ? 'Accept & Create Account' : 'Create Free Account'}
                        </button>

                        {/* Hidden invite token field for form data awareness */}
                        {inviteToken && <input type="hidden" name="inviteToken" value={inviteToken} />}
                    </form>

                    <div className="mt-6 pt-6 border-t border-slate-700 text-center">
                        <p className="text-slate-400 text-sm">
                            Already have an account?{' '}
                            <Link href={`/login${redirectUrl ? `?redirect=${redirectUrl}` : ''}`} className="text-cyan-400 hover:text-cyan-300 font-medium transition-colors">Sign in</Link>
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
