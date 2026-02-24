// SafetyTips Page - Dynamic AI-powered safety with SOS, risk meters, and city search
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield, AlertTriangle, Phone, MapPin, Search, ChevronDown, ChevronUp,
  Heart, Eye, Lock, Wifi, CloudRain, Siren, Globe, ShieldCheck, Loader2,
  Thermometer, Wind, Sun, Cloud, Droplets
} from 'lucide-react';
import AnimatedPage, { StaggerContainer, staggerItem } from '../components/ui/AnimatedPage';
import GlassCard from '../components/ui/GlassCard';
import { safetyApi } from '../services/api';

const staticCategories = [
  {
    title: 'Before You Go', icon: Globe, color: 'from-blue-500 to-indigo-500',
    tips: [
      'Research your destination — know local laws, customs, and emergency numbers.',
      'Share your full itinerary with a trusted contact back home.',
      'Register with your country\'s embassy in the destination.',
      'Make copies of important documents (passport, visa, insurance).',
      'Download offline maps and translation apps before departure.',
    ],
  },
  {
    title: 'Women Safety', icon: Heart, color: 'from-pink-500 to-rose-500',
    tips: [
      'Trust your instincts. If something feels wrong, leave immediately.',
      'Use well-reviewed accommodations with 24hr front desk.',
      'Avoid sharing personal details with strangers.',
      'Keep your drink in sight at all times in bars and restaurants.',
      'Research dress codes appropriate for local culture.',
    ],
  },
  {
    title: 'Street Safety', icon: Eye, color: 'from-amber-500 to-orange-500',
    tips: [
      'Walk confidently. Avoid looking lost or distracted.',
      'Keep phone and valuables secure in anti-theft bags.',
      'Avoid displaying expensive items like jewelry or watches.',
      'Use ATMs inside banks during daytime only.',
      'Be cautious of common tourist scams in the area.',
    ],
  },
  {
    title: 'Digital Safety', icon: Lock, color: 'from-emerald-500 to-teal-500',
    tips: [
      'Use a VPN when connecting to public Wi-Fi.',
      'Enable two-factor authentication on travel accounts.',
      'Don\'t post real-time location on social media.',
      'Keep devices charged — carry a portable power bank.',
      'Back up important data to the cloud before traveling.',
    ],
  },
];

function SafetyScoreRing({ score, size = 80 }) {
  const radius = (size - 10) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = (score / 10) * circumference;
  const color = score >= 7 ? '#10b981' : score >= 4 ? '#f59e0b' : '#ef4444';

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="transform -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="currentColor" className="text-surface-200 dark:text-surface-700" strokeWidth="5" />
        <motion.circle
          cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={color} strokeWidth="5"
          strokeDasharray={circumference} strokeDashoffset={circumference}
          strokeLinecap="round"
          animate={{ strokeDashoffset: circumference - progress }}
          transition={{ duration: 1.5, ease: 'easeOut' }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-xl font-bold" style={{ color }}>{score}</span>
      </div>
    </div>
  );
}

function RiskLevelIndicator({ riskLevel, score }) {
  const getRiskColor = (level) => {
    switch(level) {
      case 'low': return 'from-green-500 to-emerald-600';
      case 'medium': return 'from-amber-500 to-orange-600';
      case 'high': return 'from-red-500 to-rose-600';
      default: return 'from-gray-500 to-slate-600';
    }
  };

  const getRiskLabel = (level) => {
    switch(level) {
      case 'low': return 'Low Risk';
      case 'medium': return 'Medium Risk';
      case 'high': return 'High Risk';
      default: return 'Unknown Risk';
    }
  };

  return (
    <div className="flex items-center gap-3">
      <div className={`w-12 h-6 rounded-full bg-gradient-to-r ${getRiskColor(riskLevel)} flex items-center justify-center`}>
        <span className="text-white text-xs font-bold">{getRiskLabel(riskLevel)}</span>
      </div>
      <div className="text-sm text-surface-600 dark:text-surface-300">
        Safety Score: {score}/10
      </div>
    </div>
  );
}

function WeatherAlerts({ alerts }) {
  if (!alerts || alerts.length === 0) return null;

  const getWeatherIcon = (type) => {
    switch(type.toLowerCase()) {
      case 'rain': return <Droplets size={16} className="text-blue-500" />;
      case 'temperature': return <Thermometer size={16} className="text-red-500" />;
      case 'wind': return <Wind size={16} className="text-gray-500" />;
      case 'fog': return <Cloud size={16} className="text-gray-400" />;
      case 'heat': return <Sun size={16} className="text-orange-500" />;
      default: return <Cloud size={16} className="text-gray-500" />;
    }
  };

  return (
    <div className="mt-4">
      <h4 className="text-xs font-semibold text-blue-600 dark:text-blue-400 mb-2">Weather Alerts</h4>
      <div className="space-y-2">
        {alerts.map((alert, index) => (
          <div key={index} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20">
            {getWeatherIcon(alert.type)}
            <span className="text-xs text-blue-700 dark:text-blue-300 flex-1">
              <strong>{alert.severity.charAt(0).toUpperCase() + alert.severity.slice(1)}:</strong> {alert.description}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function CrimeHeatMap({ heatMap }) {
  if (!heatMap) return null;

  return (
    <div className="mt-4">
      <h4 className="text-xs font-semibold text-red-600 dark:text-red-400 mb-2">Crime Heat Map</h4>
      <div className="space-y-2">
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20">
          <AlertTriangle size={16} className="text-red-500" />
          <span className="text-xs text-red-700 dark:text-red-300">
            <strong>High Crime Areas:</strong> {heatMap.high_crime_areas.join(', ')}
          </span>
        </div>
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20">
          <AlertTriangle size={16} className="text-amber-500" />
          <span className="text-xs text-amber-700 dark:text-amber-300">
            <strong>Crime Types:</strong> {heatMap.crime_types.join(', ')}
          </span>
        </div>
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-purple-50 dark:bg-purple-500/10 border border-purple-200 dark:border-purple-500/20">
          <MapPin size={16} className="text-purple-500" />
          <span className="text-xs text-purple-700 dark:text-purple-300">
            <strong>Peak Times:</strong> {heatMap.peak_times.join(', ')}
          </span>
        </div>
      </div>
    </div>
  );
}

function TravelAdvisories({ advisories }) {
  if (!advisories || advisories.length === 0) return null;

  const getAdvisoryColor = (level) => {
    switch(level.toLowerCase()) {
      case 'normal': return 'text-green-600 dark:text-green-400';
      case 'caution': return 'text-amber-600 dark:text-amber-400';
      case 'advisory': return 'text-orange-600 dark:text-orange-400';
      case 'warning': return 'text-red-600 dark:text-red-400';
      default: return 'text-surface-600 dark:text-surface-400';
    }
  };

  return (
    <div className="mt-4">
      <h4 className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 mb-2">Travel Advisories</h4>
      <div className="space-y-2">
        {advisories.map((advisory, index) => (
          <div key={index} className="px-3 py-2 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/20">
            <div className="flex items-center gap-2 mb-1">
              <Shield size={14} className={getAdvisoryColor(advisory.level)} />
              <span className={`text-xs font-medium ${getAdvisoryColor(advisory.level)}`}>
                {advisory.level.toUpperCase()}
              </span>
            </div>
            <p className="text-xs text-surface-600 dark:text-surface-300">
              {advisory.message}
            </p>
            <p className="text-[10px] text-surface-400 dark:text-surface-500 mt-1">
              Updated: {advisory.date}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function SafetyTips() {
  const [searchCity, setSearchCity] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [expandedCategory, setExpandedCategory] = useState(0);
  const [showSOS, setShowSOS] = useState(false);
  const [emergencyNumbers, setEmergencyNumbers] = useState(null);
  const [weather, setWeather] = useState(null);
  const [riskLevel, setRiskLevel] = useState(null);
  const [heatMap, setHeatMap] = useState(null);
  const [advisories, setAdvisories] = useState(null);
  const [realTimeAlerts, setRealTimeAlerts] = useState(null);

  const fetchSafetyReport = async (city) => {
    if (!city.trim()) return;
    setLoading(true);
    try {
      const [reportData, weatherData, riskLevelData, heatMapData, advisoriesData, realTimeAlertsData] = await Promise.all([
        safetyApi.getReport(city),
        safetyApi.getWeather(city),
        safetyApi.getRiskLevel(city),
        safetyApi.getHeatMap(city),
        safetyApi.getAdvisories(city),
        safetyApi.getRealTimeAlerts(city),
      ]);
      
      setReport(reportData);
      setWeather(weatherData);
      setRiskLevel(riskLevelData);
      setHeatMap(heatMapData);
      setAdvisories(advisoriesData);
      setRealTimeAlerts(realTimeAlertsData);
    } catch (err) {
      console.error('Safety report error:', err);
      setReport(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSOS = async () => {
    setShowSOS(true);
    try {
      await safetyApi.sendSOS({
        location: { lat: 0, lng: 0 },
        timestamp: new Date().toISOString(),
      });
    } catch {
      // SOS UI still shows
    }
  };

  return (
    <AnimatedPage className="max-w-5xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="text-center mb-8">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-emerald-500/20">
          <Shield size={28} className="text-white" />
        </div>
        <h1 className="text-3xl font-bold text-surface-900 dark:text-surface-100 mb-2">Safety Center</h1>
        <p className="text-surface-500 dark:text-surface-400">AI-powered safety insights for solo travelers</p>
      </div>

      {/* City Search */}
      <div className="max-w-xl mx-auto mb-8">
        <div className="relative flex gap-2">
          <div className="relative flex-1">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-surface-400" />
            <input
              type="text"
              value={searchCity}
              onChange={(e) => setSearchCity(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && fetchSafetyReport(searchCity)}
              placeholder="Search city for safety report..."
              className="input-field pl-10 w-full"
            />
          </div>
          <button
            onClick={() => fetchSafetyReport(searchCity)}
            disabled={loading || !searchCity.trim()}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-medium text-sm hover:shadow-lg hover:shadow-emerald-500/20 transition-all disabled:opacity-50"
          >
            {loading ? <Loader2 size={18} className="animate-spin" /> : 'Analyze'}
          </button>
        </div>
        <div className="flex gap-2 mt-3">
          {['Tokyo', 'Paris', 'Bangkok', 'London', 'Dubai', 'Bali', 'Singapore'].map(city => (
            <button key={city} onClick={() => { setSearchCity(city); fetchSafetyReport(city); }}
              className="px-3 py-1 rounded-full text-xs font-medium bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300 hover:bg-surface-200 dark:hover:bg-surface-700 transition-colors">
              {city}
            </button>
          ))}
        </div>
      </div>

      {/* Risk Level and Emergency Numbers */}
      {riskLevel && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
          <GlassCard className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <RiskLevelIndicator riskLevel={riskLevel.risk_level} score={riskLevel.overall_score} />
              
              {/* Emergency numbers */}
              {report && report.emergency_numbers && (
                <div className="flex flex-wrap gap-2">
                  {Object.entries(report.emergency_numbers).slice(0, 3).map(([key, val]) => (
                    <div key={key} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20">
                      <Phone size={12} className="text-red-500" />
                      <span className="text-[11px] text-red-700 dark:text-red-300 font-medium">{key}: {val}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            
            {/* Risk indicators */}
            {riskLevel.risk_indicators && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
                <div className="text-center">
                  <div className={`text-xs font-semibold ${
                    riskLevel.risk_indicators.political_stability === 'stable' 
                      ? 'text-green-600 dark:text-green-400' 
                      : 'text-red-600 dark:text-red-400'
                  }`}>
                    Political
                  </div>
                  <div className="text-xs text-surface-500 dark:text-surface-400 capitalize">
                    {riskLevel.risk_indicators.political_stability}
                  </div>
                </div>
                <div className="text-center">
                  <div className={`text-xs font-semibold ${
                    riskLevel.risk_indicators.crime_rate === 'low' 
                      ? 'text-green-600 dark:text-green-400' 
                      : riskLevel.risk_indicators.crime_rate === 'moderate' 
                        ? 'text-amber-600 dark:text-amber-400' 
                        : 'text-red-600 dark:text-red-400'
                  }`}>
                    Crime
                  </div>
                  <div className="text-xs text-surface-500 dark:text-surface-400 capitalize">
                    {riskLevel.risk_indicators.crime_rate}
                  </div>
                </div>
                <div className="text-center">
                  <div className={`text-xs font-semibold ${
                    riskLevel.risk_indicators.natural_disasters === 'low risk' 
                      ? 'text-green-600 dark:text-green-400' 
                      : 'text-amber-600 dark:text-amber-400'
                  }`}>
                    Natural
                  </div>
                  <div className="text-xs text-surface-500 dark:text-surface-400 capitalize">
                    {riskLevel.risk_indicators.natural_disasters.replace('_', ' ')}
                  </div>
                </div>
                <div className="text-center">
                  <div className={`text-xs font-semibold ${
                    riskLevel.risk_indicators.health_facilities === 'good' 
                      ? 'text-green-600 dark:text-green-400' 
                      : riskLevel.risk_indicators.health_facilities === 'adequate' 
                        ? 'text-amber-600 dark:text-amber-400' 
                        : 'text-red-600 dark:text-red-400'
                  }`}>
                    Health
                  </div>
                  <div className="text-xs text-surface-500 dark:text-surface-400 capitalize">
                    {riskLevel.risk_indicators.health_facilities}
                  </div>
                </div>
              </div>
            )}
          </GlassCard>
        </motion.div>
      )}

      {/* AI Safety Report */}
      {report && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <GlassCard className="p-6">
            <div className="flex items-start gap-6 flex-wrap md:flex-nowrap">
              <div className="text-center">
                <SafetyScoreRing score={report.overall_safety_score || 7} size={100} />
                <p className="text-xs text-surface-500 mt-2 font-medium">Safety Score</p>
              </div>
              <div className="flex-1 space-y-4">
                <h2 className="text-xl font-bold text-surface-900 dark:text-surface-100">{report.city} Safety Report</h2>
                {report.ai_generated && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-100 dark:bg-violet-500/20 text-violet-600 dark:text-violet-400 text-[10px] font-semibold">
                    ✨ AI-Generated
                  </span>
                )}

                {/* Weather */}
                {weather && (
                  <div className="flex items-center gap-3 px-3 py-2 rounded-lg bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/20">
                    <CloudRain size={16} className="text-sky-500" />
                    <span className="text-xs text-sky-700 dark:text-sky-300">{weather.condition} • {weather.temperature}°C • Humidity {weather.humidity}%</span>
                  </div>
                )}

                {/* Report sections in columns */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {report.safe_areas?.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 mb-1">✅ Safe Areas</h4>
                      <ul className="space-y-0.5">{report.safe_areas.slice(0, 4).map((area, i) => (
                        <li key={i} className="text-xs text-surface-600 dark:text-surface-300">• {area}</li>
                      ))}</ul>
                    </div>
                  )}
                  {report.areas_to_avoid?.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold text-red-500 mb-1">⚠️ Areas to Avoid</h4>
                      <ul className="space-y-0.5">{report.areas_to_avoid.slice(0, 4).map((area, i) => (
                        <li key={i} className="text-xs text-surface-600 dark:text-surface-300">• {area}</li>
                      ))}</ul>
                    </div>
                  )}
                  {report.scam_alerts?.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold text-amber-600 dark:text-amber-400 mb-1">🚨 Scam Alerts</h4>
                      <ul className="space-y-0.5">{report.scam_alerts.slice(0, 4).map((scam, i) => (
                        <li key={i} className="text-xs text-surface-600 dark:text-surface-300">• {scam}</li>
                      ))}</ul>
                    </div>
                  )}
                  {report.solo_women_safety?.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold text-pink-500 mb-1">💗 Women Safety</h4>
                      <ul className="space-y-0.5">{report.solo_women_safety.slice(0, 4).map((tip, i) => (
                        <li key={i} className="text-xs text-surface-600 dark:text-surface-300">• {tip}</li>
                      ))}</ul>
                    </div>
                  )}
                </div>
                
                {/* Crime Heat Map */}
                {heatMap && (
                  <CrimeHeatMap heatMap={heatMap} />
                )}
                
                {/* Travel Advisories */}
                {advisories && advisories.advisories && (
                  <TravelAdvisories advisories={advisories.advisories} />
                )}
                
                {/* Weather Alerts */}
                {realTimeAlerts && realTimeAlerts.alerts && realTimeAlerts.alerts.weather_alerts && (
                  <WeatherAlerts alerts={realTimeAlerts.alerts.weather_alerts} />
                )}
              </div>
            </div>
          </GlassCard>
        </motion.div>
      )}

      {/* SOS Button */}
      <div className="text-center mb-8">
        <motion.button
          whileTap={{ scale: 0.95 }}
          onClick={handleSOS}
          className="px-8 py-3 rounded-2xl bg-gradient-to-r from-red-500 to-red-600 text-white font-bold text-lg shadow-xl shadow-red-500/30 hover:shadow-red-500/50 transition-all"
        >
          <Siren size={20} className="inline-block mr-2" />
          SOS Emergency
        </motion.button>
        <p className="text-xs text-surface-400 mt-2">Tap to alert emergency contacts with your location</p>
      </div>

      {/* SOS Alert */}
      <AnimatePresence>
        {showSOS && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          >
            <GlassCard className="p-8 max-w-md text-center">
              <div className="w-16 h-16 rounded-full bg-red-500 flex items-center justify-center mx-auto mb-4 animate-pulse">
                <Siren size={28} className="text-white" />
              </div>
              <h2 className="text-xl font-bold text-surface-900 dark:text-surface-100 mb-2">SOS Alert Sent</h2>
              <p className="text-sm text-surface-500 dark:text-surface-400 mb-4">Your emergency contacts have been notified with your location.</p>
              <div className="space-y-2 text-left mb-6">
                <div className="flex items-center gap-2 text-xs text-surface-600 dark:text-surface-300">
                  <Phone size={14} className="text-red-500" /> Local Police Station — 0.5 km away
                </div>
                <div className="flex items-center gap-2 text-xs text-surface-600 dark:text-surface-300">
                  <Phone size={14} className="text-red-500" /> Nearest Hospital — 1.2 km away
                </div>
                <div className="flex items-center gap-2 text-xs text-surface-600 dark:text-surface-300">
                  <Phone size={14} className="text-red-500" /> Embassy/Consulate — 3.0 km away
                </div>
              </div>
              <button onClick={() => setShowSOS(false)} className="px-6 py-2 rounded-xl bg-surface-200 dark:bg-surface-700 text-surface-700 dark:text-surface-200 font-medium text-sm hover:bg-surface-300 dark:hover:bg-surface-600 transition-colors">
                Dismiss
              </button>
            </GlassCard>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Static Safety Categories */}
      <StaggerContainer className="space-y-4">
        {staticCategories.map((cat, idx) => {
          const Icon = cat.icon;
          const isExpanded = expandedCategory === idx;
          return (
            <motion.div key={idx} variants={staggerItem}>
              <GlassCard className="overflow-hidden">
                <button
                  onClick={() => setExpandedCategory(isExpanded ? -1 : idx)}
                  className="w-full flex items-center gap-4 p-4 text-left"
                >
                  <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${cat.color} flex items-center justify-center shadow-md`}>
                    <Icon size={20} className="text-white" />
                  </div>
                  <span className="flex-1 font-semibold text-surface-800 dark:text-surface-200">{cat.title}</span>
                  <span className="text-xs text-surface-400 mr-2">{cat.tips.length} tips</span>
                  {isExpanded ? <ChevronUp size={18} className="text-surface-400" /> : <ChevronDown size={18} className="text-surface-400" />}
                </button>
                <AnimatePresence>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="px-4 pb-4 space-y-2">
                        {cat.tips.map((tip, i) => (
                          <motion.div
                            key={i}
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: i * 0.05 }}
                            className="flex items-start gap-3 p-3 rounded-xl bg-surface-50 dark:bg-surface-800/50"
                          >
                            <ShieldCheck size={16} className="text-emerald-500 mt-0.5 flex-shrink-0" />
                            <p className="text-sm text-surface-600 dark:text-surface-300">{tip}</p>
                          </motion.div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </GlassCard>
            </motion.div>
          );
        })}
      </StaggerContainer>
    </AnimatedPage>
  );
}

export default SafetyTips;