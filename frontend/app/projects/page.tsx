'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import AppLayout from '@/components/layout/AppLayout';
import api from '@/lib/api';
import { Project } from '@/lib/types';
import { formatDate, getStatusColor } from '@/lib/utils';
import { FolderOpen, Plus, FileVideo, MessageSquare, Clock, Search } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';

const STATUS_FILTERS = ['all', 'active', 'review', 'completed', 'archived'];

export default function ProjectsPage() {
    const { user } = useAuth();
    const [projects, setProjects] = useState<Project[]>([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('all');
    const [search, setSearch] = useState('');

    useEffect(() => {
        api.get('/projects').then((r) => {
            setProjects(r.data.projects);
        }).finally(() => setLoading(false));
    }, []);

    const filtered = projects.filter((p) => {
        const matchStatus = filter === 'all' || p.status === filter;
        const matchSearch = p.name.toLowerCase().includes(search.toLowerCase());
        return matchStatus && matchSearch;
    });

    return (
        <AppLayout>
            <div className="space-y-6">
                {/* Header */}
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="text-xl font-bold text-white">All Projects</h2>
                        <p className="text-slate-400 text-sm mt-0.5">{projects.length} total projects</p>
                    </div>
                    {user?.role === 'owner' && (
                        <Link href="/projects/new" className="btn-primary">
                            <Plus className="w-4 h-4" /> New Project
                        </Link>
                    )}
                </div>

                {/* Filters */}
                <div className="flex items-center gap-3 flex-wrap">
                    <div className="relative flex-1 max-w-xs">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                        <input
                            type="text"
                            placeholder="Search projects..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="input-field pl-9 py-2"
                        />
                    </div>
                    <div className="flex gap-1.5">
                        {STATUS_FILTERS.map((s) => (
                            <button
                                key={s}
                                onClick={() => setFilter(s)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-all ${filter === s
                                    ? 'bg-cyan-500 text-slate-900'
                                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-slate-200'
                                    }`}
                            >
                                {s}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Grid */}
                {loading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {[1, 2, 3, 4, 5, 6].map((i) => (
                            <div key={i} className="card border-slate-700 h-48 animate-pulse bg-slate-800" />
                        ))}
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="card border-slate-700 border-dashed text-center py-16">
                        <FolderOpen className="w-12 h-12 text-slate-600 mx-auto mb-3" />
                        <p className="text-slate-400 font-medium">No projects found</p>
                        <p className="text-slate-500 text-sm mt-1 mb-4">
                            {search ? 'Try a different search term' : 'Create your first project to get started'}
                        </p>
                        {!search && (
                            <Link href="/projects/new" className="btn-primary inline-flex">
                                <Plus className="w-4 h-4" /> New Project
                            </Link>
                        )}
                    </div>
                ) : (
                    <motion.div
                        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                    >
                        {filtered.map((project, i) => (
                            <motion.div
                                key={project.id}
                                initial={{ opacity: 0, y: 16 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: i * 0.05 }}
                            >
                                <Link href={`/projects/${project.id}`} className="card border-slate-700 card-hover block h-full">
                                    {/* Status bar */}
                                    <div className="flex items-start justify-between mb-4">
                                        <div className="w-10 h-10 bg-slate-700 rounded-xl flex items-center justify-center">
                                            <FileVideo className="w-5 h-5 text-cyan-400" />
                                        </div>
                                        <div className="flex gap-2">
                                            <span className={getStatusColor(project.status)}>{project.status}</span>
                                            {project.payment && (
                                                <span className={getStatusColor(project.payment.status)}>
                                                    {project.payment.status}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <h3 className="font-semibold text-slate-100 mb-1 truncate">{project.name}</h3>
                                    {project.description && (
                                        <p className="text-slate-500 text-sm line-clamp-2 mb-4">{project.description}</p>
                                    )}

                                    {/* Revision bar */}
                                    <div className="mb-4">
                                        <div className="flex justify-between text-xs text-slate-500 mb-1">
                                            <span>Revisions</span>
                                            <span className={project.revisionUsed >= project.revisionLimit ? 'text-red-400' : 'text-slate-400'}>
                                                {project.revisionUsed}/{project.revisionLimit}
                                            </span>
                                        </div>
                                        <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
                                            <div
                                                className={`h-full rounded-full transition-all ${project.revisionUsed >= project.revisionLimit
                                                    ? 'bg-red-500'
                                                    : project.revisionUsed / project.revisionLimit > 0.7
                                                        ? 'bg-amber-500'
                                                        : 'bg-cyan-500'
                                                    }`}
                                                style={{ width: `${Math.min((project.revisionUsed / project.revisionLimit) * 100, 100)}%` }}
                                            />
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between text-xs text-slate-500 pt-3 border-t border-slate-700">
                                        <div className="flex items-center gap-3">
                                            <span className="flex items-center gap-1">
                                                <FileVideo className="w-3 h-3" /> {project._count?.files || 0}
                                            </span>
                                            <span className="flex items-center gap-1">
                                                <MessageSquare className="w-3 h-3" /> {project._count?.comments || 0}
                                            </span>
                                        </div>
                                        <span className="flex items-center gap-1">
                                            <Clock className="w-3 h-3" /> {formatDate(project.createdAt)}
                                        </span>
                                    </div>
                                </Link>
                            </motion.div>
                        ))}
                    </motion.div>
                )}
            </div>
        </AppLayout>
    );
}
