'use client';

import { usePathname } from 'next/navigation';
import Sidebar from '@/components/layout/Sidebar';
import Topbar from '@/components/layout/Topbar';
import ProtectedRoute from '@/components/ProtectedRoute';
import ChatPanel from '@/components/ChatPanel';

export default function AppLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();

    // Extract projectId from routes like /projects/[id] or /projects/[id]/review
    const projectMatch = pathname?.match(/^\/projects\/([^/]+)/);
    const projectId = projectMatch ? projectMatch[1] : null;

    return (
        <ProtectedRoute>
            <div className="flex h-screen bg-slate-900 overflow-hidden">
                <Sidebar />
                <div className="flex-1 flex flex-col ml-64 overflow-hidden">
                    <Topbar />
                    <main className="flex-1 overflow-y-auto p-6">
                        {children}
                    </main>
                </div>
            </div>
            <ChatPanel projectId={projectId} />
        </ProtectedRoute>
    );
}
