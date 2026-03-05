'use client';
import { Order } from '@/lib/types';
import { Package, CheckCircle, DollarSign, TrendingUp, AlertCircle } from 'lucide-react';

interface Props {
    orders: Order[];
    userRole: string;
}

function fmt(val: string | number | null | undefined) {
    const n = parseFloat(String(val || 0));
    return isNaN(n) ? '$0' : `$${n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export default function ProjectFinancialSummary({ orders, userRole }: Props) {
    // Only visible to owner and client
    if (userRole === 'editor') return null;
    if (!orders.length) return null;

    const totalOrders = orders.length;
    const completedOrders = orders.filter(o => o.status === 'completed').length;

    const totalValue = orders.reduce((sum, o) => sum + parseFloat(String(o.proposedAmount || 0)), 0);
    const totalReceived = orders.reduce((sum, o) => sum + parseFloat(String(o.receivedAmount || 0)), 0);
    const totalDue = Math.max(0, totalValue - totalReceived);

    const duePercent = totalValue > 0 ? (totalDue / totalValue) * 100 : 0;

    const cards = [
        {
            label: 'Total Orders',
            value: String(totalOrders),
            sub: `${completedOrders} completed`,
            icon: <Package className="w-3.5 h-3.5 text-slate-400" />,
            color: 'text-white',
            borderColor: 'rgba(255,255,255,0.07)',
        },
        {
            label: 'Completed',
            value: String(completedOrders),
            sub: `of ${totalOrders} orders`,
            icon: <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />,
            color: 'text-emerald-400',
            borderColor: 'rgba(52,211,153,0.15)',
        },
        {
            label: 'Project Value',
            value: fmt(totalValue),
            sub: 'total proposed',
            icon: <TrendingUp className="w-3.5 h-3.5 text-cyan-400" />,
            color: 'text-cyan-400',
            borderColor: 'rgba(6,182,212,0.15)',
        },
        {
            label: 'Received',
            value: fmt(totalReceived),
            sub: totalValue > 0 ? `${Math.round((totalReceived / totalValue) * 100)}% of total` : 'no budget set',
            icon: <DollarSign className="w-3.5 h-3.5 text-emerald-400" />,
            color: 'text-emerald-400',
            borderColor: 'rgba(52,211,153,0.15)',
        },
        {
            label: 'Pending / Due',
            value: fmt(totalDue),
            sub: totalDue === 0 ? 'all settled ✓' : `${Math.round(duePercent)}% outstanding`,
            icon: <AlertCircle className={`w-3.5 h-3.5 ${totalDue > 0 ? 'text-amber-400' : 'text-emerald-400'}`} />,
            color: totalDue > 0 ? 'text-amber-400' : 'text-emerald-400',
            borderColor: totalDue > 0 ? 'rgba(245,158,11,0.18)' : 'rgba(52,211,153,0.15)',
        },
    ];

    return (
        <div className="grid grid-cols-5 gap-3 mb-6">
            {cards.map((card) => (
                <div
                    key={card.label}
                    className="rounded-xl p-3.5"
                    style={{
                        background: 'rgba(255,255,255,0.02)',
                        border: `1px solid ${card.borderColor}`,
                    }}
                >
                    <div className="flex items-center gap-1.5 mb-1.5">
                        {card.icon}
                        <span className="text-[9px] font-bold uppercase tracking-widest text-slate-500">
                            {card.label}
                        </span>
                    </div>
                    <p className={`text-xl font-bold leading-none ${card.color}`}>
                        {card.value}
                    </p>
                    <p className="text-[10px] text-slate-600 mt-1">{card.sub}</p>
                </div>
            ))}
        </div>
    );
}
