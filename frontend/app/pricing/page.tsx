'use client';
import { useState } from 'react';
import { CreditCard, CheckCircle, Zap, Building2, ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';

const PLANS = [
    {
        id: 'free', name: 'Free', price: { monthly: '$0', yearly: '$0' }, tagline: 'Perfect for getting started',
        gradient: 'from-slate-600 to-slate-700', borderDefault: 'rgba(100,116,139,0.2)', borderHover: 'rgba(100,116,139,0.35)',
        ctaLabel: 'Get Started Free', ctaClass: 'border border-slate-600 text-slate-300 hover:bg-slate-800',
        features: ['1 Active Project', '1 GB Storage', '3 Revision Rounds', 'Basic File Upload', 'Client Invite', 'Video Orders'],
        missing: ['Financial Tracking', 'HD Preview', 'White-label', 'Custom Domain', 'Priority Support'],
    },
    {
        id: 'pro', name: 'Pro', price: { monthly: '$29', yearly: '$23' }, tagline: 'For growing studios',
        gradient: 'from-cyan-500 to-blue-600', borderDefault: 'rgba(6,182,212,0.3)', borderHover: 'rgba(6,182,212,0.5)',
        ctaLabel: 'Start Pro Trial', ctaClass: 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white hover:opacity-90 shadow-lg shadow-cyan-500/25',
        badge: 'Most Popular',
        features: ['10 Active Projects', '50 GB Storage', 'Unlimited Revisions', 'HD Video Preview', 'Client Approval Flow', 'Financial Tracking', 'Editor Pay Management', 'Priority Email Support'],
        missing: ['White-label Branding', 'Custom Domain', 'Analytics'],
    },
    {
        id: 'agency', name: 'Agency', price: { monthly: '$99', yearly: '$79' }, tagline: 'Full enterprise power',
        gradient: 'from-violet-500 to-purple-700', borderDefault: 'rgba(139,92,246,0.3)', borderHover: 'rgba(139,92,246,0.5)',
        ctaLabel: 'Start Agency Trial', ctaClass: 'bg-gradient-to-r from-violet-500 to-purple-700 text-white hover:opacity-90 shadow-lg shadow-violet-500/25',
        features: ['Unlimited Projects', '500 GB Storage', 'Unlimited Revisions', '4K Video Preview', 'White-label Branding', 'Custom Domain', 'Team Roles & Permissions', 'Dedicated Support', 'Analytics & Reports', 'API Access'],
        missing: [],
    },
];

const TABLE_ROWS = [
    ['Projects', '1', '10', 'Unlimited'],
    ['Storage', '1 GB', '50 GB', '500 GB'],
    ['Revisions', '3', '∞', '∞'],
    ['Video Orders', true, true, true],
    ['Client Portal', true, true, true],
    ['Financial Tracking', false, true, true],
    ['HD Video Preview', false, true, true],
    ['White-label Branding', false, false, true],
    ['Custom Domain', false, false, true],
    ['Analytics', false, false, true],
    ['API Access', false, false, true],
    ['Dedicated Support', false, false, true],
];

const FAQS = [
    { q: 'Can I upgrade or downgrade at any time?', a: 'Yes — plan changes take effect immediately. Prorated credits are applied automatically.' },
    { q: 'Do you offer a free trial?', a: 'Pro and Agency plans both include a 14-day free trial. No credit card required.' },
    { q: 'Is my data safe?', a: 'All data is encrypted at rest and in transit (TLS 1.3). We are SOC 2 Type II compliant.' },
    { q: 'What happens when I exceed storage?', a: 'You will be notified and can upgrade your plan or remove unused files. No surprise charges.' },
    { q: 'Do you offer annual billing discounts?', a: 'Yes — annual billing saves 20% compared to monthly. Switch anytime in account settings.' },
];

function FAQItem({ q, a }: { q: string; a: string }) {
    const [open, setOpen] = useState(false);
    return (
        <div className="border border-white/[0.07] rounded-xl overflow-hidden">
            <button onClick={() => setOpen(v => !v)}
                className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left hover:bg-white/[0.02] transition-all">
                <span className="text-sm font-medium text-slate-200">{q}</span>
                {open ? <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" /> : <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />}
            </button>
            {open && (
                <div className="px-5 pb-4 border-t border-white/[0.05]" style={{ paddingTop: 12 }}>
                    <p className="text-sm text-slate-400 leading-relaxed">{a}</p>
                </div>
            )}
        </div>
    );
}

export default function PricingPage() {
    const [yearly, setYearly] = useState(false);

    return (
        <div className="max-w-5xl mx-auto py-4 space-y-12">

            {/* ── Hero ── */}
            <div className="text-center space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyan-500/8 border border-cyan-500/20 text-xs font-semibold text-cyan-400 uppercase tracking-wider">
                    <CreditCard className="w-3 h-3" /> Transparent Pricing
                </div>
                <h1 className="text-3xl font-black text-white tracking-tight">
                    One price. Everything included.
                </h1>
                <p className="text-slate-400 max-w-md mx-auto text-sm leading-relaxed">
                    From solo video editors to full-scale agencies — pick the plan that grows with your studio.
                    No hidden fees, no surprises.
                </p>

                {/* Billing toggle */}
                <div className="inline-flex items-center gap-3 p-1 bg-white/[0.04] border border-white/[0.07] rounded-xl">
                    <button onClick={() => setYearly(false)}
                        className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${!yearly ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}>
                        Monthly
                    </button>
                    <button onClick={() => setYearly(true)}
                        className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-1.5 ${yearly ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}>
                        Yearly
                        <span className="px-1.5 py-0.5 rounded-md bg-emerald-400/10 text-emerald-400 text-[9px] font-bold uppercase tracking-wider">-20%</span>
                    </button>
                </div>
            </div>

            {/* ── Plan Cards ── */}
            <div className="grid grid-cols-3 gap-5">
                {PLANS.map(plan => (
                    <div key={plan.id}
                        className="relative rounded-2xl border p-6 flex flex-col gap-5 transition-all duration-200 group hover:shadow-2xl"
                        style={{
                            background: 'rgba(255,255,255,0.018)',
                            borderColor: plan.borderDefault,
                        }}
                        onMouseEnter={e => (e.currentTarget.style.borderColor = plan.borderHover)}
                        onMouseLeave={e => (e.currentTarget.style.borderColor = plan.borderDefault)}
                    >
                        {plan.badge && (
                            <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg shadow-cyan-500/30">
                                {plan.badge}
                            </span>
                        )}

                        {/* Plan Icon */}
                        <div className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${plan.gradient} flex items-center justify-center shadow-lg`}>
                            {plan.id === 'free' ? <Zap className="w-4 h-4 text-white" /> :
                                plan.id === 'pro' ? <CreditCard className="w-4 h-4 text-white" /> :
                                    <Building2 className="w-4 h-4 text-white" />}
                        </div>

                        {/* Name + tagline */}
                        <div>
                            <h2 className="text-lg font-bold text-white">{plan.name}</h2>
                            <p className="text-xs text-slate-500 mt-0.5">{plan.tagline}</p>
                        </div>

                        {/* Price */}
                        <div className="flex items-baseline gap-1">
                            <span className="text-4xl font-black text-white">{yearly ? plan.price.yearly : plan.price.monthly}</span>
                            <span className="text-slate-500 text-sm">/mo</span>
                        </div>
                        {yearly && plan.id !== 'free' && (
                            <p className="text-[10px] text-emerald-400 -mt-3">billed annually</p>
                        )}

                        {/* CTA */}
                        <button className={`w-full flex items-center justify-center gap-2 h-10 rounded-xl text-sm font-bold transition-all active:scale-95 ${plan.ctaClass}`}>
                            {plan.ctaLabel}
                            {plan.id !== 'free' && <ArrowRight className="w-4 h-4" />}
                        </button>

                        {/* Features */}
                        <div className="space-y-2 flex-1">
                            <p className="text-[9px] text-slate-600 uppercase tracking-widest font-semibold mb-2">Includes</p>
                            {plan.features.map(f => (
                                <div key={f} className="flex items-center gap-2">
                                    <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                    <span className="text-xs text-slate-300">{f}</span>
                                </div>
                            ))}
                            {plan.missing.map(f => (
                                <div key={f} className="flex items-center gap-2 opacity-25">
                                    <CheckCircle className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                                    <span className="text-xs text-slate-500 line-through">{f}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>

            {/* ── Feature Comparison Table ── */}
            <div className="rounded-2xl border border-white/[0.07] overflow-hidden">
                <div className="px-6 py-4 border-b border-white/[0.06]" style={{ background: 'rgba(255,255,255,0.02)' }}>
                    <h3 className="text-sm font-semibold text-slate-300">Full Feature Comparison</h3>
                </div>
                <table className="w-full text-xs">
                    <thead>
                        <tr className="border-b border-white/[0.05]">
                            <th className="px-6 py-3 text-left text-slate-500 font-medium">Feature</th>
                            {PLANS.map(p => (
                                <th key={p.id} className="px-4 py-3 text-center font-bold text-slate-300">{p.name}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.04]">
                        {TABLE_ROWS.map(([feature, ...vals]) => (
                            <tr key={feature as string} className="hover:bg-white/[0.01] transition-colors">
                                <td className="px-6 py-3 text-slate-400">{feature as string}</td>
                                {vals.map((v, i) => (
                                    <td key={i} className="px-4 py-3 text-center">
                                        {v === true ? <CheckCircle className="w-3.5 h-3.5 text-emerald-400 mx-auto" /> :
                                            v === false ? <span className="text-slate-700 text-base">—</span> :
                                                <span className="text-slate-300 font-semibold">{v as string}</span>}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* ── FAQ ── */}
            <div className="space-y-3">
                <h2 className="text-lg font-bold text-white text-center">Frequently Asked Questions</h2>
                <div className="space-y-2 max-w-2xl mx-auto">
                    {FAQS.map(f => <FAQItem key={f.q} {...f} />)}
                </div>
            </div>

            {/* ── Enterprise CTA ── */}
            <div className="rounded-2xl border border-violet-500/25 p-8 text-center relative overflow-hidden"
                style={{ background: 'linear-gradient(135deg, rgba(139,92,246,0.06), rgba(99,102,241,0.04))' }}>
                <div className="absolute inset-0 opacity-5" style={{ background: 'radial-gradient(circle at 50% 50%, #8B5CF6, transparent)' }} />
                <Building2 className="w-8 h-8 mx-auto mb-3 text-violet-400 opacity-80" />
                <h3 className="text-lg font-bold text-white mb-2">Need an Enterprise plan?</h3>
                <p className="text-slate-400 text-sm mb-5 max-w-sm mx-auto">
                    Custom storage, SSO, dedicated infrastructure, and SLA guarantees for large teams.
                </p>
                <button className="h-10 px-6 rounded-xl bg-violet-500/15 border border-violet-500/30 text-violet-300 font-semibold text-sm hover:bg-violet-500/25 transition-all active:scale-95">
                    Contact Sales →
                </button>
                <p className="text-slate-600 text-[10px] mt-4">Typical response within 4 business hours.</p>
            </div>

            <p className="text-center text-xs text-slate-700">
                All plans include SSL encryption, 99.9% uptime SLA, and free onboarding. Cancel anytime.
            </p>
        </div>
    );
}
