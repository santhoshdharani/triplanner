// BudgetPanel Component - Visual budget breakdown
import React from 'react';
import { motion } from 'framer-motion';
import { DollarSign, AlertTriangle, Sparkles, TrendingDown } from 'lucide-react';
import GlassCard from './ui/GlassCard';

const breakdownColors = {
    accommodation: '#6366f1',
    food: '#f59e0b',
    transport: '#10b981',
    activities: '#ec4899',
    miscellaneous: '#8b5cf6',
};

function BudgetPanel({ estimate, className = '' }) {
    if (!estimate) return null;

    const { currency, breakdown, daily_average, budget_mode, warning, tips, trade_offs } = estimate;
    const total = breakdown.total || 0;

    return (
        <div className={`space-y-5 ${className}`}>
            {/* Total summary */}
            <GlassCard className="p-6">
                <div className="flex items-center justify-between mb-4">
                    <div>
                        <h2 className="text-sm text-surface-500">Estimated Total</h2>
                        <p className="text-4xl font-bold text-surface-900 dark:text-surface-100">
                            {currency} {total.toLocaleString()}
                        </p>
                        <p className="text-xs text-surface-400 capitalize">{estimate.destination} • {estimate.duration} days • {budget_mode}</p>
                    </div>
                    <div className="text-center p-4 rounded-xl bg-surface-50 dark:bg-surface-800">
                        <p className="text-2xl font-bold text-primary-500">{currency} {Math.round(daily_average).toLocaleString()}</p>
                        <p className="text-[10px] text-surface-400">per day</p>
                    </div>
                </div>

                {/* Warning */}
                {warning && (
                    <div className="flex items-center gap-2 p-3 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 mb-4">
                        <AlertTriangle size={16} className="text-amber-500" />
                        <span className="text-xs text-amber-700 dark:text-amber-300 font-medium">This trip may exceed a typical budget. Consider budget mode or shorter duration.</span>
                    </div>
                )}

                {/* Budget breakdown bars */}
                <div className="space-y-3">
                    {Object.entries(breakdown).filter(([k]) => k !== 'total').map(([key, value]) => {
                        const pct = total > 0 ? Math.round((value / total) * 100) : 0;
                        return (
                            <div key={key}>
                                <div className="flex justify-between items-center mb-1">
                                    <span className="text-xs font-medium text-surface-700 dark:text-surface-300 capitalize">{key}</span>
                                    <span className="text-xs text-surface-500">{currency} {value.toLocaleString()} ({pct}%)</span>
                                </div>
                                <div className="h-2 bg-surface-100 dark:bg-surface-800 rounded-full overflow-hidden">
                                    <motion.div
                                        className="h-full rounded-full"
                                        style={{ backgroundColor: breakdownColors[key] || '#cbd5e1' }}
                                        initial={{ width: 0 }}
                                        animate={{ width: `${pct}%` }}
                                        transition={{ duration: 0.8, ease: 'easeOut' }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            </GlassCard>

            {/* Budget Tips */}
            {tips && tips.length > 0 && (
                <GlassCard className="p-5">
                    <h3 className="font-semibold text-surface-900 dark:text-surface-100 mb-3 flex items-center gap-2">
                        <Sparkles size={16} className="text-amber-500" /> Smart Tips
                    </h3>
                    <div className="space-y-2">
                        {tips.map((tip, i) => (
                            <div key={i} className="flex items-center gap-2 text-sm text-surface-600 dark:text-surface-300">
                                <span className="text-emerald-500">✓</span> {tip}
                            </div>
                        ))}
                    </div>
                </GlassCard>
            )}

            {/* Trade-offs */}
            {trade_offs && trade_offs.length > 0 && (
                <GlassCard className="p-5">
                    <h3 className="font-semibold text-surface-900 dark:text-surface-100 mb-3 flex items-center gap-2">
                        <TrendingDown size={16} className="text-primary-500" /> Save Money
                    </h3>
                    <div className="space-y-3">
                        {trade_offs.map((trade, i) => (
                            <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-surface-50 dark:bg-surface-800/50">
                                <div className="flex-1">
                                    <p className="text-xs font-medium text-surface-700 dark:text-surface-300">{trade.category}</p>
                                    <p className="text-[10px] text-surface-400">{trade.budget_option} → {trade.comfort_option}</p>
                                </div>
                                <span className="px-2 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
                                    Save {trade.savings}
                                </span>
                            </div>
                        ))}
                    </div>
                </GlassCard>
            )}
        </div>
    );
}

export default BudgetPanel;
