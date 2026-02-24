// EmergencySOS Component
// Full-screen emergency SOS modal with:
// - 5-second countdown before sending (allows cancel)
// - Real GPS location detection
// - Dispatches real alerts via backend (Twilio SMS/WhatsApp/Call + Email)
// - Guardian contacts fetched from Firebase user profile
// - Shows confirmation with all channels notified

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle, X, Phone, MessageSquare, Mail, Wifi, WifiOff,
  MapPin, Shield, CheckCircle, XCircle, Loader2, Clock,
  PhoneCall, MessageCircle, Send
} from 'lucide-react';
import { safetyApi } from '../services/api';
import { useTrip } from '../context/TripContext';

const COUNTDOWN_SECONDS = 5;

const channelConfig = [
  { id: 'sms',       label: 'SMS',       icon: MessageSquare, color: 'text-blue-500',   bg: 'bg-blue-50 dark:bg-blue-900/20' },
  { id: 'whatsapp',  label: 'WhatsApp',  icon: MessageCircle, color: 'text-green-500',  bg: 'bg-green-50 dark:bg-green-900/20' },
  { id: 'email',     label: 'Email',     icon: Mail,          color: 'text-purple-500', bg: 'bg-purple-50 dark:bg-purple-900/20' },
  { id: 'call',      label: 'Call',      icon: PhoneCall,     color: 'text-red-500',    bg: 'bg-red-50 dark:bg-red-900/20' },
];

// ─── Floating SOS Button ─────────────────────────────────────────────────────
export function SOSButton({ onClick }) {
  return (
    <motion.button
      onClick={onClick}
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.95 }}
      className="fixed bottom-6 right-6 z-50 w-16 h-16 rounded-full bg-red-600 hover:bg-red-700
                 text-white shadow-2xl shadow-red-600/50 flex items-center justify-center
                 border-4 border-white dark:border-surface-900 transition-colors"
      aria-label="Emergency SOS"
      title="Emergency SOS – tap to alert your guardian"
    >
      <motion.div
        animate={{ scale: [1, 1.15, 1] }}
        transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
        className="flex flex-col items-center"
      >
        <AlertTriangle size={22} />
        <span className="text-[9px] font-bold leading-none mt-0.5">SOS</span>
      </motion.div>
    </motion.button>
  );
}

// ─── Main Modal ───────────────────────────────────────────────────────────────
export default function EmergencySOS({ isOpen, onClose }) {
  const { state } = useTrip();
  const user = state.user;

  // --- State ---
  const [phase, setPhase] = useState('idle');
  // idle | locating | countdown | sending | success | error

  const [countdown, setCountdown]       = useState(COUNTDOWN_SECONDS);
  const [location, setLocation]         = useState(null);
  const [locationError, setLocationError] = useState('');
  const [message, setMessage]           = useState('');
  const [channels, setChannels]         = useState(['sms', 'whatsapp', 'email']);
  const [sosResult, setSosResult]       = useState(null);
  const [sendError, setSendError]       = useState('');

  const countdownRef = useRef(null);
  const cancelledRef = useRef(false);

  // ── Reset when modal opens ────────────────────────────────────────────────
  useEffect(() => {
    if (isOpen) {
      setPhase('idle');
      setCountdown(COUNTDOWN_SECONDS);
      setLocation(null);
      setLocationError('');
      setMessage('');
      setSosResult(null);
      setSendError('');
      cancelledRef.current = false;
    }
    return () => {
      clearInterval(countdownRef.current);
    };
  }, [isOpen]);

  // ── Get GPS location ──────────────────────────────────────────────────────
  const getLocation = useCallback(() => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        setLocationError('Geolocation not supported by this browser.');
        resolve(null);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const loc = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            address: '',
          };
          resolve(loc);
        },
        (err) => {
          setLocationError(`Location unavailable: ${err.message}`);
          resolve(null);
        },
        { timeout: 8000, maximumAge: 30000 }
      );
    });
  }, []);

  // ── Start SOS flow ────────────────────────────────────────────────────────
  const handleStartSOS = async () => {
    cancelledRef.current = false;

    // 1. Locate user
    setPhase('locating');
    const loc = await getLocation();
    if (cancelledRef.current) return;

    if (loc) setLocation(loc);
    else setLocationError('Sending SOS without precise location.');

    // 2. Countdown
    setPhase('countdown');
    setCountdown(COUNTDOWN_SECONDS);

    countdownRef.current = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          clearInterval(countdownRef.current);
          if (!cancelledRef.current) dispatchSOS(loc);
          return 0;
        }
        return c - 1;
      });
    }, 1000);
  };

  // ── Cancel countdown ──────────────────────────────────────────────────────
  const handleCancel = () => {
    cancelledRef.current = true;
    clearInterval(countdownRef.current);
    setPhase('idle');
    setCountdown(COUNTDOWN_SECONDS);
  };

  // ── Toggle channel ────────────────────────────────────────────────────────
  const toggleChannel = (id) => {
    setChannels((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  // ── Dispatch real SOS ─────────────────────────────────────────────────────
  const dispatchSOS = async (loc) => {
    setPhase('sending');

    try {
      const payload = {
        uid: user?.uid || null,
        user_name: user?.displayName || user?.email?.split('@')[0] || 'Traveler',
        user_phone: '',
        message: message || 'I need help! Please contact me immediately.',
        location: loc || location,
        channels,
      };

      const result = await safetyApi.sendSOS(payload);
      setSosResult(result);
      setPhase('success');
    } catch (err) {
      const detail =
        err.response?.data?.detail ||
        err.message ||
        'Failed to send SOS alert. Please call emergency services directly.';
      setSendError(detail);
      setPhase('error');
    }
  };

  // ── Retry ─────────────────────────────────────────────────────────────────
  const handleRetry = () => {
    setSendError('');
    setSosResult(null);
    setPhase('idle');
    setCountdown(COUNTDOWN_SECONDS);
    cancelledRef.current = false;
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm"
            onClick={phase === 'idle' ? onClose : undefined}
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 40 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 40 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <div className="relative w-full max-w-md bg-white dark:bg-surface-900 rounded-3xl shadow-2xl overflow-hidden">

              {/* Red header bar */}
              <div className="bg-gradient-to-r from-red-600 to-rose-600 px-6 py-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <motion.div
                      animate={{ scale: [1, 1.2, 1] }}
                      transition={{ repeat: Infinity, duration: 1.5 }}
                      className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center"
                    >
                      <AlertTriangle size={22} className="text-white" />
                    </motion.div>
                    <div>
                      <h2 className="text-white font-bold text-lg leading-tight">Emergency SOS</h2>
                      <p className="text-red-100 text-xs">
                        Alert will be sent to your guardian
                      </p>
                    </div>
                  </div>
                  {(phase === 'idle' || phase === 'success' || phase === 'error') && (
                    <button
                      onClick={onClose}
                      className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
              </div>

              {/* Body */}
              <div className="p-6 space-y-5">

                {/* ── IDLE phase ─────────────────────────────────────────── */}
                {phase === 'idle' && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="space-y-5"
                  >
                    {/* Warning */}
                    <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl">
                      <p className="text-sm text-red-700 dark:text-red-300 font-medium">
                        <Shield size={14} className="inline mr-1" />
                        This will send a <strong>real emergency alert</strong> to your guardian(s) via SMS, WhatsApp, and email.
                      </p>
                    </div>

                    {/* Alert Channels */}
                    <div>
                      <p className="text-sm font-semibold text-surface-700 dark:text-surface-300 mb-3">
                        Alert channels
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {channelConfig.map((ch) => {
                          const Icon = ch.icon;
                          const active = channels.includes(ch.id);
                          return (
                            <button
                              key={ch.id}
                              onClick={() => toggleChannel(ch.id)}
                              className={`flex items-center gap-2 p-3 rounded-xl border-2 transition-all ${
                                active
                                  ? 'border-red-500 bg-red-50 dark:bg-red-900/20'
                                  : 'border-surface-200 dark:border-surface-700 opacity-50'
                              }`}
                            >
                              <Icon size={16} className={active ? ch.color : 'text-surface-400'} />
                              <span className={`text-sm font-medium ${active ? 'text-surface-800 dark:text-surface-200' : 'text-surface-400'}`}>
                                {ch.label}
                              </span>
                              {active && (
                                <CheckCircle size={14} className="ml-auto text-red-500" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Custom message */}
                    <div>
                      <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1.5">
                        Custom message <span className="text-surface-400">(optional)</span>
                      </label>
                      <textarea
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Describe your situation (e.g. I'm lost near the city center, call me)"
                        rows={2}
                        className="w-full px-4 py-3 rounded-xl border border-surface-300 dark:border-surface-600
                                   bg-surface-50 dark:bg-surface-800 text-surface-900 dark:text-surface-100
                                   text-sm resize-none focus:outline-none focus:ring-2 focus:ring-red-500"
                      />
                    </div>

                    {/* Guardian note */}
                    {!user?.uid && (
                      <div className="p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 rounded-xl">
                        <p className="text-xs text-amber-700 dark:text-amber-300">
                          <AlertTriangle size={12} className="inline mr-1" />
                          You are not logged in. Guardian contacts from your profile will not be loaded.
                          Make sure to add contacts manually or log in first.
                        </p>
                      </div>
                    )}

                    {/* SOS Button */}
                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      onClick={handleStartSOS}
                      disabled={channels.length === 0}
                      className="w-full py-4 rounded-2xl bg-gradient-to-r from-red-600 to-rose-600
                                 text-white font-bold text-lg shadow-lg shadow-red-500/30
                                 hover:shadow-red-500/50 transition-all disabled:opacity-50
                                 flex items-center justify-center gap-3"
                    >
                      <motion.div
                        animate={{ scale: [1, 1.15, 1] }}
                        transition={{ repeat: Infinity, duration: 1.2 }}
                      >
                        <AlertTriangle size={22} />
                      </motion.div>
                      SEND SOS ALERT
                    </motion.button>

                    <p className="text-center text-xs text-surface-400">
                      You'll have {COUNTDOWN_SECONDS} seconds to cancel before alerts are sent
                    </p>
                  </motion.div>
                )}

                {/* ── LOCATING phase ──────────────────────────────────────── */}
                {phase === 'locating' && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex flex-col items-center gap-4 py-6"
                  >
                    <motion.div
                      animate={{ scale: [1, 1.2, 1] }}
                      transition={{ repeat: Infinity, duration: 1.2 }}
                      className="w-16 h-16 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center"
                    >
                      <MapPin size={30} className="text-blue-500" />
                    </motion.div>
                    <div className="text-center">
                      <p className="font-semibold text-surface-900 dark:text-surface-100">Getting your location…</p>
                      <p className="text-sm text-surface-500 mt-1">Allow location access for accurate SOS</p>
                    </div>
                    <button
                      onClick={handleCancel}
                      className="px-6 py-2 rounded-xl border border-surface-300 dark:border-surface-600
                                 text-surface-600 dark:text-surface-400 text-sm hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
                    >
                      Cancel
                    </button>
                  </motion.div>
                )}

                {/* ── COUNTDOWN phase ─────────────────────────────────────── */}
                {phase === 'countdown' && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex flex-col items-center gap-5 py-4"
                  >
                    {/* Location status */}
                    <div className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm ${
                      location
                        ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300'
                        : 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300'
                    }`}>
                      {location ? (
                        <><Wifi size={14} /> Location captured</>
                      ) : (
                        <><WifiOff size={14} /> {locationError || 'No location'}</>
                      )}
                    </div>

                    {/* Countdown ring */}
                    <div className="relative w-28 h-28">
                      <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                        <circle cx="50" cy="50" r="45" fill="none" stroke="#fee2e2" strokeWidth="8" />
                        <motion.circle
                          cx="50" cy="50" r="45"
                          fill="none"
                          stroke="#dc2626"
                          strokeWidth="8"
                          strokeLinecap="round"
                          strokeDasharray={`${2 * Math.PI * 45}`}
                          strokeDashoffset={`${2 * Math.PI * 45 * (1 - countdown / COUNTDOWN_SECONDS)}`}
                          transition={{ duration: 0.9, ease: 'linear' }}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-4xl font-bold text-red-600">{countdown}</span>
                        <span className="text-xs text-surface-500">seconds</span>
                      </div>
                    </div>

                    <div className="text-center">
                      <p className="font-semibold text-surface-900 dark:text-surface-100">Sending SOS in {countdown}s…</p>
                      <p className="text-xs text-surface-500 mt-1">
                        Channels: {channels.join(', ')}
                      </p>
                    </div>

                    <motion.button
                      whileTap={{ scale: 0.95 }}
                      onClick={handleCancel}
                      className="px-8 py-3 rounded-2xl bg-surface-100 dark:bg-surface-800
                                 text-surface-700 dark:text-surface-300 font-semibold text-sm
                                 hover:bg-surface-200 dark:hover:bg-surface-700 transition-colors flex items-center gap-2"
                    >
                      <X size={16} /> CANCEL
                    </motion.button>
                  </motion.div>
                )}

                {/* ── SENDING phase ───────────────────────────────────────── */}
                {phase === 'sending' && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex flex-col items-center gap-4 py-8"
                  >
                    <motion.div
                      animate={{ rotate: 360 }}
                      transition={{ repeat: Infinity, duration: 1.2, ease: 'linear' }}
                    >
                      <Loader2 size={44} className="text-red-500" />
                    </motion.div>
                    <div className="text-center">
                      <p className="font-semibold text-surface-900 dark:text-surface-100">Sending alerts…</p>
                      <p className="text-sm text-surface-500 mt-1">Contacting your guardian via {channels.join(', ')}</p>
                    </div>
                  </motion.div>
                )}

                {/* ── SUCCESS phase ───────────────────────────────────────── */}
                {phase === 'success' && sosResult && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-4"
                  >
                    {/* Header */}
                    <div className="flex items-center gap-3 p-4 bg-green-50 dark:bg-green-900/20 rounded-xl border border-green-200 dark:border-green-800">
                      <CheckCircle size={24} className="text-green-500 flex-shrink-0" />
                      <div>
                        <p className="font-semibold text-green-800 dark:text-green-300">SOS Alert Sent!</p>
                        <p className="text-xs text-green-600 dark:text-green-400 mt-0.5">
                          {sosResult.contacts_notified || 0} contact(s) notified at {sosResult.timestamp}
                        </p>
                      </div>
                    </div>

                    {/* Sent channels */}
                    {sosResult.successful_alerts && sosResult.successful_alerts.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-surface-500 uppercase tracking-wide mb-2">Alerts sent</p>
                        <div className="space-y-2">
                          {sosResult.successful_alerts.map((alert, i) => {
                            const ch = channelConfig.find((c) => c.id === alert.channel);
                            const Icon = ch?.icon || Send;
                            return (
                              <div key={i} className={`flex items-center gap-3 px-3 py-2 rounded-lg ${ch?.bg || 'bg-surface-50 dark:bg-surface-800'}`}>
                                <Icon size={15} className={ch?.color || 'text-surface-500'} />
                                <span className="text-sm text-surface-700 dark:text-surface-300">
                                  <span className="font-medium">{alert.channel.toUpperCase()}</span>
                                  {' → '}{alert.contact || alert.to}
                                </span>
                                <CheckCircle size={14} className="ml-auto text-green-500" />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Failed alerts */}
                    {sosResult.failed_alerts && sosResult.failed_alerts.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-red-500 uppercase tracking-wide mb-2">Failed</p>
                        <div className="space-y-2">
                          {sosResult.failed_alerts.map((alert, i) => (
                            <div key={i} className="flex items-center gap-3 px-3 py-2 rounded-lg bg-red-50 dark:bg-red-900/20">
                              <XCircle size={15} className="text-red-400" />
                              <span className="text-xs text-red-600 dark:text-red-400">
                                {alert.channel?.toUpperCase()} – {alert.contact}: {alert.error}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Emergency services */}
                    {sosResult.nearby_emergency_services && (
                      <div className="p-3 bg-surface-50 dark:bg-surface-800 rounded-xl">
                        <p className="text-xs font-semibold text-surface-500 uppercase tracking-wide mb-2">Emergency Numbers</p>
                        <div className="space-y-1">
                          {sosResult.nearby_emergency_services.map((svc, i) => (
                            <div key={i} className="flex items-center justify-between">
                              <span className="text-xs text-surface-600 dark:text-surface-400">{svc.name}</span>
                              {svc.number && (
                                <a
                                  href={`tel:${svc.number}`}
                                  className="text-xs font-bold text-red-600 hover:text-red-700"
                                >
                                  {svc.number}
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <button
                      onClick={onClose}
                      className="w-full py-3 rounded-2xl bg-surface-100 dark:bg-surface-800
                                 text-surface-700 dark:text-surface-300 font-semibold text-sm
                                 hover:bg-surface-200 dark:hover:bg-surface-700 transition-colors"
                    >
                      Close
                    </button>
                  </motion.div>
                )}

                {/* ── ERROR phase ─────────────────────────────────────────── */}
                {phase === 'error' && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-4"
                  >
                    <div className="flex items-start gap-3 p-4 bg-red-50 dark:bg-red-900/20 rounded-xl border border-red-200 dark:border-red-800">
                      <XCircle size={22} className="text-red-500 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-red-800 dark:text-red-300">Alert failed</p>
                        <p className="text-xs text-red-600 dark:text-red-400 mt-1">{sendError}</p>
                      </div>
                    </div>

                    {/* Manual emergency note */}
                    <div className="p-4 bg-amber-50 dark:bg-amber-900/20 rounded-xl border border-amber-200 dark:border-amber-700">
                      <p className="text-sm font-semibold text-amber-800 dark:text-amber-300 mb-2">
                        Call emergency services directly:
                      </p>
                      <div className="space-y-1">
                        {[
                          { label: 'International', number: '112' },
                          { label: 'US / Canada', number: '911' },
                          { label: 'UK', number: '999' },
                          { label: 'India', number: '112' },
                        ].map((n) => (
                          <a
                            key={n.number}
                            href={`tel:${n.number}`}
                            className="flex items-center justify-between py-1.5 px-3 rounded-lg hover:bg-amber-100 dark:hover:bg-amber-900/30 transition-colors"
                          >
                            <span className="text-sm text-amber-700 dark:text-amber-300">{n.label}</span>
                            <span className="text-sm font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1">
                              <Phone size={13} /> {n.number}
                            </span>
                          </a>
                        ))}
                      </div>
                    </div>

                    <div className="flex gap-3">
                      <button
                        onClick={handleRetry}
                        className="flex-1 py-3 rounded-2xl bg-red-600 text-white font-semibold text-sm hover:bg-red-700 transition-colors"
                      >
                        Retry
                      </button>
                      <button
                        onClick={onClose}
                        className="flex-1 py-3 rounded-2xl bg-surface-100 dark:bg-surface-800
                                   text-surface-700 dark:text-surface-300 font-semibold text-sm
                                   hover:bg-surface-200 dark:hover:bg-surface-700 transition-colors"
                      >
                        Close
                      </button>
                    </div>
                  </motion.div>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
