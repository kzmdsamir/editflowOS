'use client';

import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { Bell, Plus } from 'lucide-react';
import Link from 'next/link';

const PAGE_TITLES: Record<string, string> = {
    '/dashboard': 'Dashboard',
    '/projects': 'Projects',
    '/projects/new': 'New Project',
    '/settings': 'Settings',
};

export default function Topbar() {
    const pathname = usePathname();
    const { user } = useAuth();

    const title =
        Object.entries(PAGE_TITLES).find(([key]) => pathname === key || pathname.startsWith(key + '/'))?.[1] ||
        'EditFlow OS';

    return (
        <header className="h-16 bg-slate-900/80 backdrop-blur-md border-b border-slate-800 flex items-center justify-between px-6 sticky top-0 z-20">
            <div>
                <h1 className="text-lg font-semibold text-white">{title}</h1>
            </div>

            <div className="flex items-center gap-3">
                <Link
                    href="/projects/new"
                    className="btn-primary py-2"
                >
                    <Plus className="w-4 h-4" />
                    New Project
                </Link>

                <button className="relative w-9 h-9 flex items-center justify-center rounded-xl bg-slate-800 border border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-600 transition-all">
                    <Bell className="w-4 h-4" />
                </button>

                {user && (
                    <div className="flex items-center gap-2 pl-2 border-l border-slate-700">
                        <div className="w-8 h-8 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-lg flex items-center justify-center text-xs font-bold text-white">
                            {user.name.charAt(0).toUpperCase()}
                        </div>
                        <span className="text-sm text-slate-300 font-medium hidden sm:block">{user.name.split(' ')[0]}</span>
                    </div>
                )}
            </div>
        </header>
    );
}
