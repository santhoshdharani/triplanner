// BudgetView Page - Smart budget calculator with currency converter and AI estimates
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  DollarSign, TrendingUp, TrendingDown, ArrowRight, RefreshCw,
  PieChart, AlertTriangle, Sparkles, Loader2, ChevronDown
} from 'lucide-react';
import AnimatedPage from '../components/ui/AnimatedPage';
import GlassCard from '../components/ui/GlassCard';
import BudgetPanel from '../components/BudgetPanel';
import { budgetApi } from '../services/api';

const currencies = ['USD', 'EUR', 'GBP', 'JPY', 'INR', 'AUD', 'CAD', 'THB', 'SGD', 'KRW', 'CNY', 'BRL'];
const budgetModes = [
  { id: 'budget', label: '🎒 Budget', desc: 'Hostels, street food, public transport', color: 'from-emerald-500 to-teal-500' },
  { id: 'moderate', label: '🏨 Moderate', desc: 'Hotels, restaurants, mixed transport', color: 'from-blue-500 to-indigo-500' },
  { id: 'luxury', label: '✨ Luxury', desc: 'Boutique hotels, fine dining, private transfers', color: 'from-amber-500 to-orange-500' },
];

function BudgetView() {
  const [destination, setDestination] = useState('');
  const [duration, setDuration] = useState(3);
  const [budgetMode, setBudgetMode] = useState('moderate');
  const [currency, setCurrency] = useState('USD');
  const [travelers, setTravelers] = useState(1);
  const [estimate, setEstimate] = useState(null);
  const [loading, setLoading] = useState(false);

  // Currency converter state
  const [convertFrom, setConvertFrom] = useState('USD');
  const [convertTo, setConvertTo] = useState('EUR');
  const [convertAmount, setConvertAmount] = useState(100);
  const [convertResult, setConvertResult] = useState(null);

  const fetchEstimate = async () => {
    if (!destination.trim()) return;
    setLoading(true);
    try {
      const data = await budgetApi.estimate({
        destination, duration, budget_mode: budgetMode, currency, num_travelers: travelers,
      });
      setEstimate(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const convertCurrency = async () => {
    try {
      const data = await budgetApi.exchangeRate(convertFrom, convertTo, convertAmount);
      setConvertResult(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (convertAmount > 0) convertCurrency();
  }, [convertFrom, convertTo, convertAmount]);



  return (
    <AnimatedPage className="max-w-5xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="text-center mb-8">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-emerald-500/20">
          <DollarSign size={28} className="text-white" />
        </div>
        <h1 className="text-3xl font-bold text-surface-900 dark:text-surface-100 mb-2">Smart Budget</h1>
        <p className="text-surface-500 dark:text-surface-400">AI-powered trip cost estimation with real-time conversion</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Input Form */}
        <div className="lg:col-span-1 space-y-4">
          <GlassCard className="p-5 space-y-4">
            <h3 className="font-semibold text-surface-900 dark:text-surface-100">Trip Details</h3>

            <div>
              <label className="text-xs font-medium text-surface-500 mb-1 block">Destination</label>
              <input type="text" value={destination} onChange={e => setDestination(e.target.value)}
                placeholder="e.g. Tokyo, Paris, Bangkok..."
                className="input-field w-full" />
            </div>

            <div className="flex gap-3">
              <div className="flex-1">
                <label className="text-xs font-medium text-surface-500 mb-1 block">Days</label>
                <input type="number" min={1} max={30} value={duration} onChange={e => setDuration(parseInt(e.target.value) || 1)}
                  className="input-field w-full" />
              </div>
              <div className="flex-1">
                <label className="text-xs font-medium text-surface-500 mb-1 block">Travelers</label>
                <input type="number" min={1} max={10} value={travelers} onChange={e => setTravelers(parseInt(e.target.value) || 1)}
                  className="input-field w-full" />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-surface-500 mb-1 block">Currency</label>
              <select value={currency} onChange={e => setCurrency(e.target.value)} className="input-field w-full">
                {currencies.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-surface-500 mb-2 block">Budget Mode</label>
              <div className="space-y-2">
                {budgetModes.map(mode => (
                  <button key={mode.id} onClick={() => setBudgetMode(mode.id)}
                    className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 transition-all text-left ${budgetMode === mode.id
                      ? 'border-primary-500 bg-primary-50 dark:bg-primary-500/10'
                      : 'border-surface-200 dark:border-surface-700 hover:border-surface-300 dark:hover:border-surface-600'
                      }`}>
                    <span className="text-lg">{mode.label.split(' ')[0]}</span>
                    <div>
                      <p className="text-sm font-medium text-surface-900 dark:text-surface-100">{mode.label.split(' ').slice(1).join(' ')}</p>
                      <p className="text-[10px] text-surface-400">{mode.desc}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <button onClick={fetchEstimate} disabled={loading || !destination.trim()}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-medium hover:shadow-lg hover:shadow-emerald-500/20 transition-all disabled:opacity-50">
              {loading ? <Loader2 size={18} className="animate-spin mx-auto" /> : '💡 Calculate Budget'}
            </button>
          </GlassCard>

          {/* Currency Converter */}
          <GlassCard className="p-5 space-y-3">
            <h3 className="font-semibold text-surface-900 dark:text-surface-100 flex items-center gap-2">
              <RefreshCw size={16} className="text-primary-500" /> Currency Converter
            </h3>
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <input type="number" value={convertAmount} onChange={e => setConvertAmount(parseFloat(e.target.value) || 0)}
                  className="input-field w-full" />
              </div>
              <select value={convertFrom} onChange={e => setConvertFrom(e.target.value)} className="input-field w-20 text-xs">
                {currencies.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="flex items-center justify-center">
              <ArrowRight size={16} className="text-surface-400 rotate-90" />
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 p-3 rounded-xl bg-surface-100 dark:bg-surface-800 text-lg font-bold text-surface-900 dark:text-surface-100">
                {convertResult ? convertResult.converted.toLocaleString() : '—'}
              </div>
              <select value={convertTo} onChange={e => setConvertTo(e.target.value)} className="input-field w-20 text-xs">
                {currencies.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            {convertResult && (
              <p className="text-[10px] text-surface-400 text-center">1 {convertFrom} = {convertResult.rate} {convertTo}</p>
            )}
          </GlassCard>
        </div>

        {/* Right: Results */}
        <div className="lg:col-span-2 space-y-5">
          {estimate ? (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
              <BudgetPanel estimate={estimate} />
            </motion.div>
          ) : (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-20 h-20 rounded-2xl bg-surface-100 dark:bg-surface-800 flex items-center justify-center mb-4">
                <PieChart size={32} className="text-surface-300 dark:text-surface-600" />
              </div>
              <h3 className="text-lg font-medium text-surface-500 dark:text-surface-400 mb-1">No estimate yet</h3>
              <p className="text-sm text-surface-400">Enter your destination and trip details to get a smart budget estimate</p>
            </div>
          )}
        </div>
      </div>
    </AnimatedPage>
  );
}

export default BudgetView;
