'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { User } from '@/lib/types';

interface AuthContextType {
    user: User | null;
    token: string | null;
    loading: boolean;
    login: (email: string, password: string) => Promise<void>;
    register: (name: string, email: string, password: string, role: string) => Promise<void>;
    logout: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [token, setToken] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const router = useRouter();

    useEffect(() => {
        const storedToken = localStorage.getItem('editflow_token');
        const storedUser = localStorage.getItem('editflow_user');
        if (storedToken && storedUser) {
            setToken(storedToken);
            setUser(JSON.parse(storedUser));
        }
        setLoading(false);
    }, []);

    const login = async (email: string, password: string) => {
        const res = await api.post('/auth/login', { email, password });
        const { token: t, user: u } = res.data;
        localStorage.setItem('editflow_token', t);
        localStorage.setItem('editflow_user', JSON.stringify(u));
        setToken(t);
        setUser(u);
        router.push('/dashboard');
    };

    const register = async (name: string, email: string, password: string, role: string) => {
        const res = await api.post('/auth/register', { name, email, password, role });
        const { token: t, user: u } = res.data;
        localStorage.setItem('editflow_token', t);
        localStorage.setItem('editflow_user', JSON.stringify(u));
        setToken(t);
        setUser(u);
        router.push('/dashboard');
    };

    const logout = () => {
        localStorage.removeItem('editflow_token');
        localStorage.removeItem('editflow_user');
        setToken(null);
        setUser(null);
        router.push('/login');
    };

    return (
        <AuthContext.Provider value={{ user, token, loading, login, register, logout }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used within AuthProvider');
    return ctx;
}
