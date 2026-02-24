// Dashboard Page - Personalized dashboard with rewards, badges, stats, and recent trips
import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Map,
  Compass,
  Shield,
  Star,
  Clock,
  Plus,
  ChevronRight,
  Trophy,
  Award,
  Zap,
  TrendingUp,
  Target,
  Heart,
  Globe,
  Sparkles,
  Loader2,
  Crown,
  AlertTriangle,
} from "lucide-react";
import AnimatedPage, {
  StaggerContainer,
  staggerItem,
} from "../components/ui/AnimatedPage";
import GlassCard from "../components/ui/GlassCard";
import { useTrip } from "../context/TripContext";
import { plansApi, rewardsApi } from "../services/api";
import EmergencySOS, { SOSButton } from "../components/EmergencySOS";

const quickActions = [
  {
    icon: Map,
    label: "Plan a Trip",
    path: "/plan",
    color: "from-blue-500 to-indigo-500",
    shadowColor: "shadow-blue-500/20",
  },
  {
    icon: Shield,
    label: "Safety Center",
    path: "/safety",
    color: "from-emerald-500 to-teal-500",
    shadowColor: "shadow-emerald-500/20",
  },
  {
    icon: Star,
    label: "Hidden Gems",
    path: "/hidden-gems",
    color: "from-amber-500 to-orange-500",
    shadowColor: "shadow-amber-500/20",
  },
  {
    icon: Compass,
    label: "AI Assistant",
    path: "/chatbot",
    color: "from-violet-500 to-purple-500",
    shadowColor: "shadow-violet-500/20",
  },
];

function Dashboard() {
  const { state } = useTrip();
  const [trips, setTrips] = useState([]);
  const [rewards, setRewards] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showBadgePopup, setShowBadgePopup] = useState(null);
  const [showSOS, setShowSOS] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const userId =
        state.user?.uid || localStorage.getItem("userId") || "anonymous";

      const [tripsData, rewardsData, leaderboardData] =
        await Promise.allSettled([
          plansApi.getUserPlans(userId),
          rewardsApi.get(userId),
          rewardsApi.getLeaderboard(),
        ]);

      if (tripsData.status === "fulfilled" && tripsData.value?.plans) {
        setTrips(tripsData.value.plans.slice(0, 5));
      }
      if (rewardsData.status === "fulfilled") {
        setRewards(rewardsData.value);
      }
      if (leaderboardData.status === "fulfilled") {
        setLeaderboard(leaderboardData.value?.leaderboard || []);
      }
    } catch {
      // Use defaults
    } finally {
      setLoading(false);
    }
  };

  const stats = [
    {
      label: "Trips Planned",
      value: trips.length || 0,
      icon: Map,
      color: "text-blue-500",
    },
    {
      label: "Points Earned",
      value: rewards?.points || 0,
      icon: Zap,
      color: "text-amber-500",
    },
    {
      label: "Badges Earned",
      value: rewards?.badges?.filter((b) => b.earned)?.length || 0,
      icon: Award,
      color: "text-violet-500",
    },
    {
      label: "Level",
      value: rewards?.level?.name || "Newbie",
      icon: Trophy,
      color: "text-emerald-500",
    },
  ];

  return (
    <AnimatedPage className="max-w-6xl mx-auto px-4 py-8">
      {/* Emergency SOS Modal */}
      <EmergencySOS isOpen={showSOS} onClose={() => setShowSOS(false)} />

      {/* Floating SOS Button */}
      <SOSButton onClick={() => setShowSOS(true)} />

      {/* Welcome Header */}
      <div className="mb-8">
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between"
        >
          <div>
            <h1 className="text-3xl font-bold text-surface-900 dark:text-surface-100">
              Welcome back,{" "}
              {state.user?.displayName ||
                state.user?.email?.split("@")[0] ||
                "Traveler"}{" "}
              👋
            </h1>
            <p className="text-surface-500 dark:text-surface-400 mt-1">
              Here's your travel overview
            </p>
          </div>
          <div className="flex items-center gap-3">
            {/* Emergency SOS inline button (desktop) */}
            <motion.button
              onClick={() => setShowSOS(true)}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              className="hidden sm:flex items-center gap-2 px-4 py-2.5 rounded-xl
                                   bg-gradient-to-r from-red-600 to-rose-600 text-white font-semibold text-sm
                                   shadow-md shadow-red-500/30 hover:shadow-red-500/50 transition-all"
            >
              <motion.div
                animate={{ scale: [1, 1.2, 1] }}
                transition={{ repeat: Infinity, duration: 2 }}
              >
                <AlertTriangle size={16} />
              </motion.div>
              SOS
            </motion.button>
            <Link
              to="/plan"
              className="hidden sm:flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary-500 to-primary-600 text-white font-medium text-sm shadow-md shadow-primary-500/20 hover:shadow-primary-500/40 transition-all"
            >
              <Plus size={16} /> New Trip
            </Link>
          </div>
        </motion.div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {stats.map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.1 }}
            >
              <GlassCard className="p-4 text-center">
                <Icon size={24} className={`${stat.color} mx-auto mb-2`} />
                <p className="text-2xl font-bold text-surface-900 dark:text-surface-100">
                  {stat.value}
                </p>
                <p className="text-xs text-surface-400">{stat.label}</p>
              </GlassCard>
            </motion.div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Quick Actions */}
          <div>
            <h2 className="text-lg font-semibold text-surface-900 dark:text-surface-100 mb-3">
              Quick Actions
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {quickActions.map((action, idx) => {
                const Icon = action.icon;
                return (
                  <Link key={idx} to={action.path}>
                    <motion.div
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.97 }}
                    >
                      <GlassCard className="p-4 text-center hover:shadow-lg transition-shadow">
                        <div
                          className={`w-12 h-12 rounded-xl bg-gradient-to-br ${action.color} flex items-center justify-center mx-auto mb-2 shadow-md ${action.shadowColor}`}
                        >
                          <Icon size={22} className="text-white" />
                        </div>
                        <p className="text-xs font-medium text-surface-700 dark:text-surface-300">
                          {action.label}
                        </p>
                      </GlassCard>
                    </motion.div>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Recent Trips */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-semibold text-surface-900 dark:text-surface-100">
                Recent Trips
              </h2>
              {trips.length > 0 && (
                <Link
                  to="/plan"
                  className="text-xs text-primary-500 hover:text-primary-600 font-medium flex items-center gap-1"
                >
                  View all <ChevronRight size={14} />
                </Link>
              )}
            </div>
            {loading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 size={24} className="animate-spin text-primary-500" />
              </div>
            ) : trips.length > 0 ? (
              <div className="space-y-3">
                {trips.map((trip, idx) => (
                  <motion.div
                    key={trip.tripId || idx}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.1 }}
                  >
                    <GlassCard className="p-4 hover:shadow-md transition-shadow">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center text-white text-lg font-bold">
                          {(trip.destination || "?")[0].toUpperCase()}
                        </div>
                        <div className="flex-1">
                          <h3 className="font-medium text-surface-900 dark:text-surface-100">
                            {trip.destination || "Unknown Trip"}
                          </h3>
                          <p className="text-xs text-surface-400">
                            {trip.duration || "?"} days •{" "}
                            {trip.mood || "explorer"} mood
                          </p>
                        </div>
                        <div className="text-xs text-surface-400 flex items-center gap-1">
                          <Clock size={12} />
                          {trip.createdAt
                            ? new Date(trip.createdAt).toLocaleDateString()
                            : "Recent"}
                        </div>
                      </div>
                    </GlassCard>
                  </motion.div>
                ))}
              </div>
            ) : (
              <GlassCard className="p-8 text-center">
                <Globe
                  size={32}
                  className="text-surface-300 dark:text-surface-600 mx-auto mb-3"
                />
                <h3 className="text-sm font-medium text-surface-500 mb-1">
                  No trips yet
                </h3>
                <p className="text-xs text-surface-400 mb-4">
                  Start planning your first adventure!
                </p>
                <Link
                  to="/plan"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary-500 text-white text-xs font-medium"
                >
                  <Plus size={14} /> Create Trip
                </Link>
              </GlassCard>
            )}
          </div>
        </div>

        {/* Right Sidebar: Rewards & Leaderboard */}
        <div className="space-y-6">
          {/* Level & Points */}
          <GlassCard className="p-5">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-md shadow-amber-500/20">
                <Trophy size={22} className="text-white" />
              </div>
              <div>
                <h3 className="font-semibold text-surface-900 dark:text-surface-100">
                  {rewards?.level?.icon || "🌱"}{" "}
                  {rewards?.level?.name || "Newbie"}
                </h3>
                <p className="text-xs text-surface-400">
                  {rewards?.points || 0} points earned
                </p>
              </div>
            </div>
            {rewards?.level?.points_to_next > 0 && (
              <div>
                <div className="flex justify-between text-[10px] text-surface-400 mb-1">
                  <span>{rewards.level.name}</span>
                  <span>{rewards.level.next_level}</span>
                </div>
                <div className="h-2 bg-surface-100 dark:bg-surface-800 rounded-full overflow-hidden">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500"
                    initial={{ width: 0 }}
                    animate={{
                      width: `${Math.max(10, 100 - (rewards.level.points_to_next / 50) * 100)}%`,
                    }}
                    transition={{ duration: 1 }}
                  />
                </div>
                <p className="text-[10px] text-surface-400 mt-1">
                  {rewards.level.points_to_next} points to{" "}
                  {rewards.level.next_level}
                </p>
              </div>
            )}
          </GlassCard>

          {/* Badges */}
          <GlassCard className="p-5">
            <h3 className="font-semibold text-surface-900 dark:text-surface-100 mb-3 flex items-center gap-2">
              <Award size={16} className="text-violet-500" /> Badges
            </h3>
            <div className="grid grid-cols-3 gap-3">
              {(
                rewards?.badges || [
                  { name: "Beginner", icon: "🎒", earned: true, progress: 100 },
                  { name: "Explorer", icon: "🧭", earned: false, progress: 30 },
                  {
                    name: "Gem Hunter",
                    icon: "💎",
                    earned: false,
                    progress: 10,
                  },
                  {
                    name: "Budget Pro",
                    icon: "💰",
                    earned: false,
                    progress: 0,
                  },
                  {
                    name: "Safety Pro",
                    icon: "🛡️",
                    earned: false,
                    progress: 0,
                  },
                  {
                    name: "Travel Guru",
                    icon: "🌟",
                    earned: false,
                    progress: 0,
                  },
                ]
              )
                .slice(0, 6)
                .map((badge, idx) => (
                  <motion.button
                    key={idx}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setShowBadgePopup(badge)}
                    className={`flex flex-col items-center gap-1 p-3 rounded-xl border transition-all ${
                      badge.earned
                        ? "bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20"
                        : "bg-surface-50 dark:bg-surface-800 border-surface-200 dark:border-surface-700 opacity-50"
                    }`}
                  >
                    <span className="text-xl">{badge.icon}</span>
                    <span className="text-[9px] font-medium text-surface-600 dark:text-surface-300 text-center leading-tight">
                      {badge.name}
                    </span>
                  </motion.button>
                ))}
            </div>
          </GlassCard>

          {/* Leaderboard */}
          <GlassCard className="p-5">
            <h3 className="font-semibold text-surface-900 dark:text-surface-100 mb-3 flex items-center gap-2">
              <Crown size={16} className="text-amber-500" /> Leaderboard
            </h3>
            <div className="space-y-2">
              {leaderboard.slice(0, 5).map((entry, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3 p-2 rounded-lg hover:bg-surface-50 dark:hover:bg-surface-800/50 transition-colors"
                >
                  <span
                    className={`w-6 text-center text-sm font-bold ${idx === 0 ? "text-amber-500" : idx === 1 ? "text-surface-400" : idx === 2 ? "text-amber-700" : "text-surface-400"}`}
                  >
                    {idx === 0
                      ? "🥇"
                      : idx === 1
                        ? "🥈"
                        : idx === 2
                          ? "🥉"
                          : `#${idx + 1}`}
                  </span>
                  <div className="flex-1">
                    <p className="text-xs font-medium text-surface-700 dark:text-surface-300">
                      {entry.name}
                    </p>
                    <p className="text-[10px] text-surface-400">
                      {entry.trips} trips • {entry.badges} badges
                    </p>
                  </div>
                  <span className="text-xs font-bold text-amber-500">
                    {entry.points}
                  </span>
                </div>
              ))}
              {leaderboard.length === 0 && (
                <p className="text-xs text-surface-400 text-center py-4">
                  Start earning points to appear here!
                </p>
              )}
            </div>
          </GlassCard>
        </div>
      </div>

      {/* Badge Popup */}
      <AnimatePresence>
        {showBadgePopup && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowBadgePopup(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ scale: 0.8 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.8 }}
              onClick={(e) => e.stopPropagation()}
            >
              <GlassCard className="p-6 max-w-xs w-full text-center">
                <span className="text-5xl block mb-3">
                  {showBadgePopup.icon}
                </span>
                <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100 mb-1">
                  {showBadgePopup.name}
                </h3>
                <p className="text-xs text-surface-400 mb-3">
                  {showBadgePopup.description ||
                    "Complete challenges to earn this badge"}
                </p>
                {showBadgePopup.earned ? (
                  <span className="inline-block px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
                    ✅ Earned
                  </span>
                ) : (
                  <div>
                    <div className="h-2 bg-surface-100 dark:bg-surface-800 rounded-full overflow-hidden mb-1">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500"
                        style={{ width: `${showBadgePopup.progress || 0}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-surface-400">
                      {showBadgePopup.progress || 0}% complete
                    </p>
                  </div>
                )}
              </GlassCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AnimatedPage>
  );
}

export default Dashboard;
