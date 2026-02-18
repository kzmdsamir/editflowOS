'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { useAuth } from '@/lib/auth-context';
import AppLayout from '@/components/layout/AppLayout';
import api from '@/lib/api';
import { Project } from '@/lib/types';
import { formatDate, getStatusColor } from '@/lib/utils';
import {
    FolderOpen,
    FileVideo,
    MessageSquare,
    TrendingUp,
    Plus,
    ArrowRight,
    Clock,
    AlertTriangle,
} from 'lucide-react';

interface Stats {
    totalProjects: number;
    activeProjects: number;
    totalFiles: number;
    pendingPayments: number;
}

const CONTAINER = {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { staggerChildren: 0.08 } },
};
const ITEM = {
    hidden: { opacity: 0, y: 16 },
    show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' } },
};

export default function DashboardPage() {
    const { user } = useAuth();
    const [projects, setProjects] = useState<Project[]>([]);
    const [stats, setStats] = useState<Stats>({ totalProjects: 0, activeProjects: 0, totalFiles: 0, pendingPayments: 0 });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const res = await api.get('/projects');
                const p: Project[] = res.data.projects;
                setProjects(p);
                setStats({
                    totalProjects: p.length,
                    activeProjects: p.filter((x) => x.status === 'active').length,
                    totalFiles: p.reduce((acc, x) => acc + (x._count?.files || 0), 0),
                    pendingPayments: p.filter((x) => x.payment?.status === 'pending').length,
                });
            } catch {
                // silently fail
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    const STAT_CARDS = [
        { label: 'Total Projects', value: stats.totalProjects, icon: FolderOpen, color: 'text-cyan-400', bg: 'bg-cyan-500/10' },
        { label: 'Active', value: stats.activeProjects, icon: TrendingUp, color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
        { label: 'Total Files', value: stats.totalFiles, icon: FileVideo, color: 'text-blue-400', bg: 'bg-blue-500/10' },
        { label: 'Pending Payments', value: stats.pendingPayments, icon: AlertTriangle, color: 'text-amber-400', bg: 'bg-amber-500/10' },
    ];

    return (
        <AppLayout>
            <motion.div variants={CONTAINER} initial="hidden" animate="show" className="space-y-8">
                {/* Welcome */}
                <motion.div variants={ITEM}>
                    <h2 className="text-2xl font-bold text-white">
                        Good {getGreeting()},{' '}
                        <span className="text-gradient">{user?.name.split(' ')[0]}</span> 👋
                    </h2>
                    <p className="text-slate-400 mt-1 text-sm">Here&apos;s what&apos;s happening with your projects today.</p>
                </motion.div>

                {/* Stats */}
                <motion.div variants={ITEM} className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {STAT_CARDS.map((s) => {
                        const Icon = s.icon;
                        return (
                            <div key={s.label} className="card card-hover border-slate-700">
                                <div className={`w-10 h-10 ${s.bg} rounded-xl flex items-center justify-center mb-4`}>
                                    <Icon className={`w-5 h-5 ${s.color}`} />
                                </div>
                                <div className="text-2xl font-bold text-white">
                                    {loading ? <div className="w-8 h-7 bg-slate-700 rounded animate-pulse" /> : s.value}
                                </div>
                                <div className="text-sm text-slate-400 mt-1">{s.label}</div>
                            </div>
                        );
                    })}
                </motion.div>

                {/* Recent Projects */}
                <motion.div variants={ITEM}>
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-semibold text-white">Recent Projects</h3>
                        <Link href="/projects" className="text-sm text-cyan-400 hover:text-cyan-300 flex items-center gap-1 transition-colors">
                            View all <ArrowRight className="w-3 h-3" />
                        </Link>
                    </div>

                    {loading ? (
                        <div className="space-y-3">
                            {[1, 2, 3].map((i) => (
                                <div key={i} className="card border-slate-700 h-20 animate-pulse bg-slate-800" />
                            ))}
                        </div>
                    ) : projects.length === 0 ? (
                        <div className="card border-slate-700 border-dashed text-center py-12">
                            <FolderOpen className="w-10 h-10 text-slate-600 mx-auto mb-3" />
                            <p className="text-slate-400 font-medium">No projects yet</p>
                            <p className="text-slate-500 text-sm mt-1 mb-4">Create your first project to get started</p>
                            <Link href="/projects/new" className="btn-primary inline-flex">
                                <Plus className="w-4 h-4" /> New Project
                            </Link>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {projects.slice(0, 5).map((project) => (
                                <Link
                                    key={project.id}
                                    href={`/projects/${project.id}`}
                                    className="card border-slate-700 card-hover flex items-center gap-4 py-4 px-5 block"
                                >
                                    <div className="w-10 h-10 bg-slate-700 rounded-xl flex items-center justify-center shrink-0">
                                        <FileVideo className="w-5 h-5 text-cyan-400" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="font-medium text-slate-200 truncate">{project.name}</div>
                                        <div className="flex items-center gap-3 mt-1">
                                            <span className="text-xs text-slate-500 flex items-center gap-1">
                                                <Clock className="w-3 h-3" /> {formatDate(project.createdAt)}
                                            </span>
                                            <span className="text-xs text-slate-500 flex items-center gap-1">
                                                <MessageSquare className="w-3 h-3" /> {project._count?.comments || 0} comments
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3 shrink-0">
                                        <span className={getStatusColor(project.status)}>
                                            {project.status}
                                        </span>
                                        {project.payment && (
                                            <span className={getStatusColor(project.payment.status)}>
                                                {project.payment.status}
                                            </span>
                                        )}
                                        <ArrowRight className="w-4 h-4 text-slate-600" />
                                    </div>
                                </Link>
                            ))}
                        </div>
                    )}
                </motion.div>
            </motion.div>
        </AppLayout>
    );
}

function getGreeting() {
    const h = new Date().getHours();
    if (h < 12) return 'morning';
    if (h < 17) return 'afternoon';
    return 'evening';
}
