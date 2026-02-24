// SharedTripView.jsx — Public read-only trip view
// Route: /shared/:tripId
// No authentication required. Loads trip from the public get-plan API
// and renders a clean read-only itinerary using DayCard.
import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Map,
  Calendar,
  DollarSign,
  Shield,
  Footprints,
  Sparkles,
  ChevronRight,
  Loader2,
  AlertTriangle,
  Star,
  Globe,
  Clock,
  Users,
  Lightbulb,
  Camera,
  RefreshCw,
} from "lucide-react";
import DayCard from "../components/DayCard";
import { plansApi } from "../services/api";

// ── Helpers ───────────────────────────────────────────────────────────────────

function StatPill({ icon: Icon, label, iconClass = "text-primary-500" }) {
  return (
    <div className="flex items-center gap-2 px-4 py-2 bg-white/60 dark:bg-surface-800/60 backdrop-blur-sm rounded-full border border-white/50 dark:border-surface-700/50 shadow-sm">
      <Icon size={14} className={iconClass} />
      <span className="text-sm font-medium text-surface-700 dark:text-surface-300 whitespace-nowrap">
        {label}
      </span>
    </div>
  );
}

function SectionCard({ title, icon: Icon, iconClass, children, className = "" }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className={`bg-white dark:bg-surface-900 rounded-2xl border border-surface-200 dark:border-surface-700 shadow-sm overflow-hidden ${className}`}
    >
      <div className="flex items-center gap-3 px-5 py-4 border-b border-surface-100 dark:border-surface-700">
        <div className="w-8 h-8 rounded-lg bg-surface-100 dark:bg-surface-800 flex items-center justify-center">
          <Icon size={16} className={iconClass || "text-primary-500"} />
        </div>
        <h2 className="font-semibold text-surface-900 dark:text-surface-100">
          {title}
        </h2>
      </div>
      <div className="p-5">{children}</div>
    </motion.div>
  );
}

// ── Budget breakdown ──────────────────────────────────────────────────────────

function BudgetSection({ budget }) {
  if (!budget) return null;

  const categories = [
    { key: "accommodation", label: "Accommodation", emoji: "🏨" },
    { key: "food", label: "Food & Dining", emoji: "🍽️" },
    { key: "transport", label: "Transport", emoji: "🚌" },
    { key: "activities", label: "Activities", emoji: "🎭" },
    { key: "miscellaneous", label: "Miscellaneous", emoji: "🛍️" },
  ].filter((c) => budget[c.key] != null && budget[c.key] > 0);

  const total = budget.total || categories.reduce((s, c) => s + (budget[c.key] || 0), 0);

  return (
    <SectionCard title="Budget Breakdown" icon={DollarSign} iconClass="text-emerald-500">
      <div className="space-y-3">
        {categories.map(({ key, label, emoji }) => {
          const amount = budget[key] || 0;
          const pct = total > 0 ? (amount / total) * 100 : 0;
          return (
            <div key={key}>
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm text-surface-600 dark:text-surface-400">
                  {emoji} {label}
                </span>
                <span className="text-sm font-semibold text-surface-800 dark:text-surface-200">
                  ${Number(amount).toFixed(0)}
                </span>
              </div>
              <div className="h-1.5 bg-surface-100 dark:bg-surface-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-primary-400 to-accent-400 rounded-full transition-all duration-700"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}

        <div className="pt-3 border-t border-surface-100 dark:border-surface-700 flex items-center justify-between">
          <span className="font-semibold text-surface-800 dark:text-surface-200">
            Total Estimate
          </span>
          <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
            ${Number(total).toFixed(0)}
          </span>
        </div>

        {budget.daily_average && (
          <p className="text-xs text-surface-400 dark:text-surface-500 text-center">
            ≈ ${Number(budget.daily_average).toFixed(0)} / day
          </p>
        )}

        {budget.budget_tips && budget.budget_tips.length > 0 && (
          <div className="mt-3 space-y-1.5">
            <p className="text-xs font-semibold text-surface-500 dark:text-surface-400 uppercase tracking-wide">
              Money-saving tips
            </p>
            {budget.budget_tips.map((tip, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-surface-500 dark:text-surface-400">
                <Lightbulb size={11} className="text-amber-400 flex-shrink-0 mt-0.5" />
                {tip}
              </div>
            ))}
          </div>
        )}
      </div>
    </SectionCard>
  );
}

// ── Safety info ───────────────────────────────────────────────────────────────

function SafetySection({ safetyInfo }) {
  if (!safetyInfo) return null;

  const score = safetyInfo.overall_safety_score;
  const scoreColor =
    score >= 8
      ? "text-emerald-600 dark:text-emerald-400"
      : score >= 6
      ? "text-amber-600 dark:text-amber-400"
      : "text-rose-600 dark:text-rose-400";

  return (
    <SectionCard title="Safety Information" icon={Shield} iconClass="text-emerald-500">
      <div className="space-y-4">
        {score && (
          <div className="flex items-center gap-3">
            <div
              className={`text-3xl font-black tabular-nums ${scoreColor}`}
            >
              {score}
              <span className="text-sm font-normal text-surface-400">/10</span>
            </div>
            <div>
              <p className="text-sm font-semibold text-surface-800 dark:text-surface-200">
                Safety Score
              </p>
              <p className="text-xs text-surface-400 dark:text-surface-500">
                {score >= 8
                  ? "Very safe for solo travellers"
                  : score >= 6
                  ? "Generally safe with precautions"
                  : "Take extra care — read tips below"}
              </p>
            </div>
          </div>
        )}

        {safetyInfo.general_tips && safetyInfo.general_tips.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-surface-500 dark:text-surface-400 uppercase tracking-wide mb-2">
              General Tips
            </p>
            <ul className="space-y-1.5">
              {safetyInfo.general_tips.map((tip, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 text-xs text-surface-600 dark:text-surface-400 leading-relaxed"
                >
                  <span className="text-emerald-400 flex-shrink-0 mt-0.5">•</span>
                  {tip}
                </li>
              ))}
            </ul>
          </div>
        )}

        {safetyInfo.emergency_numbers && (
          <div className="p-3 bg-rose-50 dark:bg-rose-950/20 rounded-xl border border-rose-100 dark:border-rose-800/40">
            <p className="text-xs font-semibold text-rose-700 dark:text-rose-400 mb-1.5">
              Emergency Numbers
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {Object.entries(safetyInfo.emergency_numbers)
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <span
                    key={k}
                    className="text-xs text-rose-600 dark:text-rose-300"
                  >
                    <span className="capitalize font-medium">{k.replace(/_/g, " ")}</span>: {v}
                  </span>
                ))}
            </div>
          </div>
        )}

        {safetyInfo.women_specific_tips && safetyInfo.women_specific_tips.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-surface-500 dark:text-surface-400 uppercase tracking-wide mb-2">
              Solo Women Tips
            </p>
            <ul className="space-y-1.5">
              {safetyInfo.women_specific_tips.map((tip, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 text-xs text-surface-600 dark:text-surface-400 leading-relaxed"
                >
                  <span className="text-pink-400 flex-shrink-0 mt-0.5">•</span>
                  {tip}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </SectionCard>
  );
}

// ── Cultural etiquette ────────────────────────────────────────────────────────

function EtiquetteSection({ etiquette }) {
  if (!etiquette) return null;

  return (
    <SectionCard title="Cultural Etiquette" icon={Globe} iconClass="text-blue-500">
      <div className="space-y-4">
        {etiquette.dress_code && etiquette.dress_code.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-surface-500 dark:text-surface-400 uppercase tracking-wide mb-1.5">
              Dress Code
            </p>
            <ul className="space-y-1">
              {etiquette.dress_code.map((item, i) => (
                <li key={i} className="text-xs text-surface-600 dark:text-surface-400 flex items-start gap-1.5 leading-relaxed">
                  <span className="text-blue-400 flex-shrink-0">•</span>{item}
                </li>
              ))}
            </ul>
          </div>
        )}

        {etiquette.tipping_culture && (
          <div>
            <p className="text-xs font-semibold text-surface-500 dark:text-surface-400 uppercase tracking-wide mb-1">
              Tipping
            </p>
            <p className="text-xs text-surface-600 dark:text-surface-400 leading-relaxed">
              {etiquette.tipping_culture}
            </p>
          </div>
        )}

        {etiquette.common_phrases && Object.keys(etiquette.common_phrases).length > 0 && (
          <div>
            <p className="text-xs font-semibold text-surface-500 dark:text-surface-400 uppercase tracking-wide mb-2">
              Useful Phrases
            </p>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(etiquette.common_phrases)
                .filter(([, v]) => v)
                .map(([key, value]) => (
                  <div
                    key={key}
                    className="flex flex-col px-3 py-2 bg-surface-50 dark:bg-surface-800 rounded-lg"
                  >
                    <span className="text-[10px] text-surface-400 capitalize">
                      {key.replace(/_/g, " ")}
                    </span>
                    <span className="text-sm font-semibold text-surface-800 dark:text-surface-100">
                      {value}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        )}

        {etiquette.local_customs && etiquette.local_customs.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-surface-500 dark:text-surface-400 uppercase tracking-wide mb-1.5">
              Local Customs
            </p>
            <ul className="space-y-1">
              {etiquette.local_customs.map((c, i) => (
                <li key={i} className="text-xs text-surface-600 dark:text-surface-400 flex items-start gap-1.5 leading-relaxed">
                  <span className="text-blue-400 flex-shrink-0">•</span>{c}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </SectionCard>
  );
}

// ── Hidden gems ───────────────────────────────────────────────────────────────

function HiddenGemsSection({ gems, instagramSpots }) {
  const hasGems = gems && gems.length > 0;
  const hasSpots = instagramSpots && instagramSpots.length > 0;
  if (!hasGems && !hasSpots) return null;

  return (
    <SectionCard title="Hidden Gems & Photo Spots" icon={Star} iconClass="text-amber-500">
      <div className="space-y-4">
        {hasGems && (
          <div>
            <p className="text-xs font-semibold text-surface-500 dark:text-surface-400 uppercase tracking-wide mb-3">
              💎 Off-the-beaten-path
            </p>
            <div className="space-y-3">
              {gems.map((gem, i) => (
                <div
                  key={gem.id || i}
                  className="p-3 bg-surface-50 dark:bg-surface-800 rounded-xl border border-surface-100 dark:border-surface-700"
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <p className="text-sm font-semibold text-surface-900 dark:text-surface-100">
                      {gem.name}
                    </p>
                    {gem.rating != null && (
                      <span className="text-xs font-semibold text-amber-500 flex-shrink-0">
                        ⭐ {Number(gem.rating).toFixed(1)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-surface-500 dark:text-surface-400 leading-relaxed">
                    {gem.description}
                  </p>
                  {gem.best_visiting_time && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1.5">
                      💡 Best time: {gem.best_visiting_time}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {hasSpots && (
          <div>
            <p className="text-xs font-semibold text-surface-500 dark:text-surface-400 uppercase tracking-wide mb-2">
              📸 Instagram-worthy spots
            </p>
            <div className="flex flex-wrap gap-2">
              {instagramSpots.map((spot, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-pink-50 dark:bg-pink-950/20 border border-pink-200 dark:border-pink-800/40 rounded-full text-xs font-medium text-pink-700 dark:text-pink-300"
                >
                  <Camera size={11} />
                  {spot}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </SectionCard>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function SharedTripView() {
  const { tripId } = useParams();
  const [trip, setTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!tripId) {
      setError("No trip ID provided.");
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function fetchTrip() {
      setLoading(true);
      setError(null);
      try {
        const data = await plansApi.get(tripId);
        if (!cancelled) {
          // API may wrap the itinerary under an `itinerary` key
          const itinerary = data?.itinerary || data;
          setTrip(itinerary);
        }
      } catch (err) {
        if (!cancelled) {
          const status = err?.response?.status;
          if (status === 404) {
            setError("This trip plan was not found or the link has expired.");
          } else {
            setError(
              "Unable to load the trip right now. Please try again later.",
            );
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchTrip();
    return () => {
      cancelled = true;
    };
  }, [tripId]);

  // ── Loading state ─────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50 dark:bg-surface-950">
        <div className="text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center mx-auto shadow-lg shadow-primary-500/20 animate-pulse">
            <Map size={24} className="text-white" />
          </div>
          <div className="space-y-1">
            <p className="font-semibold text-surface-800 dark:text-surface-200 flex items-center gap-2 justify-center">
              <Loader2 size={16} className="animate-spin text-primary-500" />
              Loading itinerary…
            </p>
            <p className="text-sm text-surface-400 dark:text-surface-500">
              Fetching your trip details
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ── Error state ───────────────────────────────────────────────────────────
  if (error || !trip) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50 dark:bg-surface-950 p-6">
        <div className="text-center max-w-sm space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-rose-100 dark:bg-rose-900/30 flex items-center justify-center mx-auto">
            <AlertTriangle size={28} className="text-rose-500" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-surface-900 dark:text-surface-100 mb-1">
              Trip not found
            </h2>
            <p className="text-sm text-surface-500 dark:text-surface-400 leading-relaxed">
              {error || "We couldn't load this trip plan. The link may be invalid or expired."}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-surface-200 dark:bg-surface-800 hover:bg-surface-300 dark:hover:bg-surface-700 rounded-xl text-sm font-medium text-surface-700 dark:text-surface-200 transition-colors"
            >
              <RefreshCw size={15} />
              Retry
            </button>
            <Link
              to="/plan"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 text-white rounded-xl text-sm font-medium transition-all shadow-md shadow-primary-500/20"
            >
              <Sparkles size={15} />
              Plan your own trip
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ── Trip data ─────────────────────────────────────────────────────────────
  const {
    destination = "Unknown Destination",
    duration = 0,
    days = [],
    budget,
    safety_info,
    cultural_etiquette,
    hidden_gems = [],
    instagram_spots = [],
  } = trip;

  const totalPlaces = days.reduce((s, d) => s + (d.places?.length || 0), 0);
  const totalCost = budget?.total || days.reduce((s, d) => s + (d.total_cost || 0), 0);
  const avgSafety = safety_info?.overall_safety_score;

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gradient-to-b from-primary-50/60 via-surface-50 to-surface-50 dark:from-primary-950/30 dark:via-surface-950 dark:to-surface-950">
      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden">
        {/* Background decoration */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-primary-400/10 blur-3xl" />
          <div className="absolute -bottom-16 -left-16 w-64 h-64 rounded-full bg-accent-400/10 blur-3xl" />
        </div>

        <div className="relative max-w-4xl mx-auto px-4 pt-12 pb-10 text-center">
          {/* TriPlanner branding */}
          <Link
            to="/"
            className="inline-flex items-center gap-2 mb-6 px-4 py-2 bg-white/70 dark:bg-surface-800/70 backdrop-blur-sm rounded-full border border-white/50 dark:border-surface-700/50 shadow-sm hover:shadow-md transition-shadow text-sm font-medium text-surface-600 dark:text-surface-300"
          >
            <div className="w-5 h-5 rounded bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center">
              <Map size={11} className="text-white" />
            </div>
            TriPlanner
          </Link>

          {/* Badge */}
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-primary-100 dark:bg-primary-900/40 text-primary-600 dark:text-primary-300 rounded-full text-xs font-semibold mb-4 border border-primary-200 dark:border-primary-700/50">
            <Sparkles size={11} />
            Shared AI-generated itinerary
          </div>

          {/* Destination */}
          <motion.h1
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-4xl sm:text-5xl font-black text-surface-900 dark:text-surface-100 mb-3 tracking-tight"
          >
            {destination}
          </motion.h1>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.1 }}
            className="text-surface-500 dark:text-surface-400 text-base mb-6"
          >
            {duration}-day solo travel itinerary · Read-only shared view
          </motion.p>

          {/* Stat pills */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="flex flex-wrap items-center justify-center gap-2"
          >
            <StatPill
              icon={Calendar}
              label={`${duration} day${duration !== 1 ? "s" : ""}`}
              iconClass="text-primary-500"
            />
            <StatPill
              icon={Map}
              label={`${totalPlaces} places`}
              iconClass="text-accent-500"
            />
            {totalCost > 0 && (
              <StatPill
                icon={DollarSign}
                label={`~$${Number(totalCost).toFixed(0)} total`}
                iconClass="text-emerald-500"
              />
            )}
            {avgSafety && (
              <StatPill
                icon={Shield}
                label={`Safety ${avgSafety}/10`}
                iconClass="text-teal-500"
              />
            )}
            {hidden_gems.length > 0 && (
              <StatPill
                icon={Star}
                label={`${hidden_gems.length} hidden gem${hidden_gems.length !== 1 ? "s" : ""}`}
                iconClass="text-amber-500"
              />
            )}
          </motion.div>
        </div>
      </div>

      {/* ── Content ───────────────────────────────────────────────────────── */}
      <div className="max-w-4xl mx-auto px-4 pb-20 space-y-6">
        {/* Day-by-day itinerary */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="w-8 h-8 rounded-lg bg-primary-100 dark:bg-primary-900/40 flex items-center justify-center">
              <Calendar size={16} className="text-primary-500" />
            </div>
            <h2 className="font-bold text-lg text-surface-900 dark:text-surface-100">
              Day-by-Day Itinerary
            </h2>
          </div>

          {days.length > 0 ? (
            <div className="space-y-3">
              {days.map((day) => (
                <DayCard
                  key={day.day_number}
                  day={day}
                  // read-only: no skip/select callbacks
                  onPlaceSkip={undefined}
                  onPlaceSelect={undefined}
                />
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-surface-400 dark:text-surface-500">
              <Map size={36} className="mx-auto mb-2 opacity-40" />
              <p>No day plans available for this trip.</p>
            </div>
          )}
        </motion.div>

        {/* Budget */}
        <BudgetSection budget={budget} />

        {/* Hidden gems + Instagram spots */}
        <HiddenGemsSection gems={hidden_gems} instagramSpots={instagram_spots} />

        {/* Safety */}
        <SafetySection safetyInfo={safety_info} />

        {/* Cultural etiquette */}
        <EtiquetteSection etiquette={cultural_etiquette} />

        {/* CTA */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="rounded-2xl bg-gradient-to-br from-primary-500 to-accent-600 p-8 text-center text-white shadow-xl shadow-primary-500/20"
        >
          <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center mx-auto mb-4">
            <Sparkles size={22} className="text-white" />
          </div>
          <h3 className="text-xl font-bold mb-2">
            Inspired? Plan your own trip
          </h3>
          <p className="text-white/80 text-sm mb-6 max-w-sm mx-auto leading-relaxed">
            TriPlanner uses AI to craft personalised solo travel itineraries —
            tailored to your interests, pace, and budget.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              to="/plan"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-white text-primary-600 rounded-xl font-semibold hover:bg-primary-50 transition-colors shadow-md"
            >
              <Sparkles size={16} />
              Generate my itinerary
              <ChevronRight size={16} />
            </Link>
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-white/20 hover:bg-white/30 text-white rounded-xl font-medium transition-colors border border-white/30"
            >
              Learn more
            </Link>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
