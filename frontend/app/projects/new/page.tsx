'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import AppLayout from '@/components/layout/AppLayout';
import api from '@/lib/api';
import { ArrowLeft, FolderPlus, AlertCircle } from 'lucide-react';

export default function NewProjectPage() {
    const router = useRouter();
    const [form, setForm] = useState({
        name: '',
        description: '',
        deadline: '',
        revisionLimit: '3',
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        setForm({ ...form, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (!form.name.trim()) {
            setError('Project name is required');
            return;
        }
        setLoading(true);
        try {
            const res = await api.post('/projects', {
                name: form.name.trim(),
                description: form.description.trim() || undefined,
                deadline: form.deadline || undefined,
                revisionLimit: parseInt(form.revisionLimit),
            });
            router.push(`/projects/${res.data.project.id}`);
        } catch (err: unknown) {
            const msg =
                (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
                'Failed to create project';
            setError(msg);
        } finally {
            setLoading(false);
        }
    };

    return (
        <AppLayout>
            <div className="max-w-2xl mx-auto">
                {/* Back */}
                <Link href="/projects" className="btn-ghost mb-6 inline-flex">
                    <ArrowLeft className="w-4 h-4" /> Back to Projects
                </Link>

                <div className="card border-slate-700">
                    <div className="flex items-center gap-3 mb-6">
                        <div className="w-10 h-10 bg-cyan-500/10 rounded-xl flex items-center justify-center">
                            <FolderPlus className="w-5 h-5 text-cyan-400" />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-white">New Project</h2>
                            <p className="text-slate-400 text-sm">Storage folders will be auto-generated</p>
                        </div>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-5">
                        {error && (
                            <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-red-400 text-sm">
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                {error}
                            </div>
                        )}

                        <div>
                            <label className="block text-sm font-medium text-slate-300 mb-2">
                                Project Name <span className="text-red-400">*</span>
                            </label>
                            <input
                                name="name"
                                type="text"
                                className="input-field"
                                placeholder="e.g. Brand Video — Acme Corp Q1"
                                value={form.name}
                                onChange={handleChange}
                                required
                                autoFocus
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-slate-300 mb-2">Description</label>
                            <textarea
                                name="description"
                                className="input-field resize-none"
                                placeholder="Brief project description..."
                                rows={3}
                                value={form.description}
                                onChange={handleChange}
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">Deadline</label>
                                <input
                                    name="deadline"
                                    type="date"
                                    className="input-field"
                                    value={form.deadline}
                                    onChange={handleChange}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">Revision Limit</label>
                                <select
                                    name="revisionLimit"
                                    className="input-field"
                                    value={form.revisionLimit}
                                    onChange={handleChange}
                                >
                                    {[1, 2, 3, 5, 10, 999].map((n) => (
                                        <option key={n} value={n} className="bg-slate-800">
                                            {n === 999 ? 'Unlimited' : `${n} revision${n > 1 ? 's' : ''}`}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {/* Storage info */}
                        <div className="bg-slate-900 border border-slate-700 rounded-xl px-4 py-3">
                            <p className="text-xs text-slate-400">
                                <span className="text-cyan-400 font-medium">Auto-generated storage:</span>{' '}
                                <code className="text-slate-300">/storage/&#123;userId&#125;/&#123;projectId&#125;/raw</code>,{' '}
                                <code className="text-slate-300">/exports</code>,{' '}
                                <code className="text-slate-300">/final</code>
                            </p>
                        </div>

                        <div className="flex gap-3 pt-2">
                            <Link href="/projects" className="btn-secondary flex-1 justify-center">
                                Cancel
                            </Link>
                            <button
                                type="submit"
                                disabled={loading}
                                className="btn-primary flex-1 justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {loading ? (
                                    <>
                                        <div className="w-4 h-4 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
                                        Creating...
                                    </>
                                ) : (
                                    <>
                                        <FolderPlus className="w-4 h-4" /> Create Project
                                    </>
                                )}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </AppLayout>
    );
}
