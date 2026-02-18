'use client';

import { useState } from 'react';
import AppLayout from '@/components/layout/AppLayout';
import { useAuth } from '@/lib/auth-context';
import { User, Shield, Database, Bell, Zap } from 'lucide-react';

export default function SettingsPage() {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState('profile');

    const TABS = [
        { id: 'profile', label: 'Profile', icon: User },
        { id: 'plan', label: 'Plan', icon: Zap },
        { id: 'security', label: 'Security', icon: Shield },
        { id: 'storage', label: 'Storage', icon: Database },
        { id: 'notifications', label: 'Notifications', icon: Bell },
    ];

    const PLAN_FEATURES: Record<string, string[]> = {
        free: ['3 active projects', '10 GB storage', '3 revisions/project', 'Basic support'],
        pro: ['Unlimited projects', '100 GB storage', 'Unlimited revisions', 'Priority support', 'Client portal'],
        agency: ['Everything in Pro', '1 TB storage', 'Team management', 'White-label', 'Dedicated support'],
    };

    return (
        <AppLayout>
            <div className="max-w-3xl mx-auto space-y-6">
                <div>
                    <h2 className="text-xl font-bold text-white">Settings</h2>
                    <p className="text-slate-400 text-sm mt-0.5">Manage your account and preferences</p>
                </div>

                <div className="flex gap-6">
                    {/* Tabs */}
                    <div className="w-44 shrink-0 space-y-1">
                        {TABS.map((tab) => {
                            const Icon = tab.icon;
                            return (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${activeTab === tab.id
                                            ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
                                            : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                                        }`}
                                >
                                    <Icon className="w-4 h-4" />
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>

                    {/* Content */}
                    <div className="flex-1">
                        {activeTab === 'profile' && (
                            <div className="card border-slate-700 space-y-5">
                                <h3 className="font-semibold text-white">Profile Information</h3>
                                <div className="flex items-center gap-4">
                                    <div className="w-16 h-16 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-2xl flex items-center justify-center text-2xl font-bold text-white">
                                        {user?.name?.charAt(0)}
                                    </div>
                                    <div>
                                        <div className="font-semibold text-white">{user?.name}</div>
                                        <div className="text-sm text-slate-400">{user?.email}</div>
                                        <div className="text-xs text-slate-500 capitalize mt-0.5">{user?.role} · {user?.subscriptionPlan} plan</div>
                                    </div>
                                </div>
                                <div className="space-y-4 pt-2 border-t border-slate-700">
                                    <div>
                                        <label className="block text-sm font-medium text-slate-300 mb-2">Full Name</label>
                                        <input defaultValue={user?.name} className="input-field" disabled />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-slate-300 mb-2">Email</label>
                                        <input defaultValue={user?.email} className="input-field" disabled />
                                    </div>
                                    <p className="text-xs text-slate-500">Profile editing coming soon.</p>
                                </div>
                            </div>
                        )}

                        {activeTab === 'plan' && (
                            <div className="space-y-4">
                                <div className="card border-slate-700">
                                    <h3 className="font-semibold text-white mb-1">Current Plan</h3>
                                    <p className="text-slate-400 text-sm mb-4">
                                        You are on the <span className="text-cyan-400 font-semibold capitalize">{user?.subscriptionPlan}</span> plan.
                                    </p>
                                    <ul className="space-y-2">
                                        {(PLAN_FEATURES[user?.subscriptionPlan || 'free'] || []).map((f) => (
                                            <li key={f} className="flex items-center gap-2 text-sm text-slate-300">
                                                <div className="w-1.5 h-1.5 bg-cyan-500 rounded-full" />
                                                {f}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                                <div className="card border-slate-700 border-dashed text-center py-8">
                                    <Zap className="w-8 h-8 text-cyan-400 mx-auto mb-2" />
                                    <p className="text-white font-semibold mb-1">Upgrade your plan</p>
                                    <p className="text-slate-400 text-sm mb-4">Payment integration coming soon.</p>
                                    <button className="btn-primary inline-flex opacity-50 cursor-not-allowed" disabled>
                                        Upgrade to Pro
                                    </button>
                                </div>
                            </div>
                        )}

                        {activeTab === 'security' && (
                            <div className="card border-slate-700 space-y-4">
                                <h3 className="font-semibold text-white">Security</h3>
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">Current Password</label>
                                    <input type="password" className="input-field" placeholder="••••••••" disabled />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">New Password</label>
                                    <input type="password" className="input-field" placeholder="••••••••" disabled />
                                </div>
                                <p className="text-xs text-slate-500">Password change coming soon.</p>
                            </div>
                        )}

                        {activeTab === 'storage' && (
                            <div className="card border-slate-700 space-y-4">
                                <h3 className="font-semibold text-white">Storage</h3>
                                <div>
                                    <div className="flex justify-between text-sm mb-2">
                                        <span className="text-slate-400">Used</span>
                                        <span className="text-slate-300">— / 10 GB</span>
                                    </div>
                                    <div className="h-2 bg-slate-700 rounded-full">
                                        <div className="h-full w-0 bg-cyan-500 rounded-full" />
                                    </div>
                                </div>
                                <p className="text-xs text-slate-500">Storage analytics coming soon.</p>
                            </div>
                        )}

                        {activeTab === 'notifications' && (
                            <div className="card border-slate-700">
                                <h3 className="font-semibold text-white mb-4">Notifications</h3>
                                <p className="text-slate-400 text-sm">Notification preferences coming soon.</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}
