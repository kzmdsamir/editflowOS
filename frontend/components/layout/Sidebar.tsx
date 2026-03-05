'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { cn, getInitials } from '@/lib/utils';
import {
    LayoutDashboard,
    FolderOpen,
    Settings,
    Zap,
    LogOut,
    ChevronRight,
    CalendarDays,
    CreditCard,
} from 'lucide-react';

const NAV_ITEMS = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/projects', label: 'Projects', icon: FolderOpen },
    { href: '/meetings', label: 'Meetings', icon: CalendarDays },
    { href: '/pricing', label: 'Pricing', icon: CreditCard },
    { href: '/settings', label: 'Settings', icon: Settings },
];

const PLAN_COLORS: Record<string, string> = {
    free: 'bg-slate-600 text-slate-300',
    pro: 'bg-cyan-500/20 text-cyan-400',
    agency: 'bg-purple-500/20 text-purple-400',
};

export default function Sidebar() {
    const pathname = usePathname();
    const { user, logout } = useAuth();

    return (
        <aside className="w-64 h-screen bg-slate-900 border-r border-slate-800 flex flex-col fixed left-0 top-0 z-30">
            {/* Logo */}
            <div className="px-6 py-5 border-b border-slate-800">
                <Link href="/dashboard" className="flex items-center gap-2.5 group">
                    <div className="w-8 h-8 bg-cyan-500 rounded-lg flex items-center justify-center glow-cyan-sm group-hover:scale-105 transition-transform">
                        <Zap className="w-4 h-4 text-slate-900" />
                    </div>
                    <div>
                        <div className="text-sm font-bold text-white leading-none">EditFlow OS</div>
                        <div className="text-xs text-slate-500 leading-none mt-0.5">Video Editor Suite</div>
                    </div>
                </Link>
            </div>

            {/* Nav */}
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
                {NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href || pathname.startsWith(item.href + '/');
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={cn(
                                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 group',
                                active
                                    ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
                                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                            )}
                        >
                            <Icon className={cn('w-4 h-4', active ? 'text-cyan-400' : 'text-slate-500 group-hover:text-slate-300')} />
                            {item.label}
                            {active && <ChevronRight className="w-3 h-3 ml-auto text-cyan-500" />}
                        </Link>
                    );
                })}
            </nav>

            {/* User section */}
            {user && (
                <div className="px-3 py-4 border-t border-slate-800">
                    <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-slate-800/50 mb-2">
                        <div className="w-8 h-8 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-lg flex items-center justify-center text-xs font-bold text-white shrink-0">
                            {getInitials(user.name)}
                        </div>
                        <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium text-slate-200 truncate">{user.name}</div>
                            <div className="text-xs text-slate-500 truncate">{user.email}</div>
                        </div>
                    </div>
                    <div className="flex items-center justify-between px-3 mb-2">
                        <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', PLAN_COLORS[user.subscriptionPlan] || PLAN_COLORS.free)}>
                            {user.subscriptionPlan.toUpperCase()}
                        </span>
                        <span className="text-xs text-slate-500 capitalize">{user.role}</span>
                    </div>
                    <button
                        onClick={logout}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-all duration-200"
                    >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                    </button>
                </div>
            )}
        </aside>
    );
}
