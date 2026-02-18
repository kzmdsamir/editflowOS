import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/lib/auth-context';

export const metadata: Metadata = {
    title: 'EditFlow OS — Project Management for Video Editors',
    description:
        'Stop losing clients to revision chaos. EditFlow OS is built specifically for professional video editors.',
    icons: {
        icon: '/favicon.ico',
    },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="en" className="dark">
            <body className="bg-slate-900 text-slate-100 antialiased">
                <AuthProvider>{children}</AuthProvider>
            </body>
        </html>
    );
}
