import type { Config } from 'tailwindcss';

const config: Config = {
    darkMode: ['class'],
    content: [
        './pages/**/*.{ts,tsx}',
        './components/**/*.{ts,tsx}',
        './app/**/*.{ts,tsx}',
        './src/**/*.{ts,tsx}',
    ],
    theme: {
        extend: {
            colors: {
                brand: {
                    cyan: '#06b6d4',
                    'cyan-dark': '#0891b2',
                    'cyan-light': '#67e8f9',
                },
                surface: {
                    DEFAULT: '#0f172a',
                    card: '#1e293b',
                    border: '#334155',
                    hover: '#273549',
                },
            },
            fontFamily: {
                sans: ['Inter', 'system-ui', 'sans-serif'],
            },
            borderRadius: {
                lg: 'var(--radius)',
                md: 'calc(var(--radius) - 2px)',
                sm: 'calc(var(--radius) - 4px)',
            },
            keyframes: {
                'fade-in': {
                    '0%': { opacity: '0', transform: 'translateY(8px)' },
                    '100%': { opacity: '1', transform: 'translateY(0)' },
                },
                'slide-in': {
                    '0%': { transform: 'translateX(-100%)' },
                    '100%': { transform: 'translateX(0)' },
                },
                shimmer: {
                    '0%': { backgroundPosition: '-200% 0' },
                    '100%': { backgroundPosition: '200% 0' },
                },
                // Chat: floating button pulse for new unread messages
                'chat-pop': {
                    '0%': { transform: 'scale(1)', boxShadow: '0 0 24px rgba(6,182,212,0.4)' },
                    '30%': { transform: 'scale(1.06)', boxShadow: '0 0 40px rgba(6,182,212,0.75)' },
                    '60%': { transform: 'scale(0.97)', boxShadow: '0 0 24px rgba(6,182,212,0.5)' },
                    '100%': { transform: 'scale(1)', boxShadow: '0 0 24px rgba(6,182,212,0.4)' },
                },
                // Chat: new message slide-in from bottom
                'chat-msg-in': {
                    '0%': { opacity: '0', transform: 'translateY(6px) scale(0.97)' },
                    '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
                },
            },
            animation: {
                'fade-in': 'fade-in 0.3s ease-out',
                'slide-in': 'slide-in 0.3s ease-out',
                shimmer: 'shimmer 2s infinite linear',
                'chat-pop': 'chat-pop 0.6s ease-in-out',
                'chat-msg-in': 'chat-msg-in 0.22s ease-out',
            },
        },
    },
    plugins: [],
};

export default config;
