// PlanGenerator Page - Multi-step trip planning with GeoAPI route info
// GeoAPI: Real distances and travel times via backend GeoAPI (no Google Maps JS SDK needed)
// User preferences: Fetched from Firebase (onboarding data) for AI recommendations
import React, { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  MapPin,
  Calendar,
  Heart,
  DollarSign,
  Sparkles,
  Users,
  ChevronRight,
  ChevronLeft,
  Loader2,
  Globe,
  Compass,
  Sun,
  Mountain,
  Building2,
  Utensils,
  Camera,
  Music,
  TreePine,
  Map as MapIcon,
  Navigation,
  Clock,
  Car,
  Train,
  Footprints,
  ArrowRight,
  Star,
  Info,
  AlertCircle,
  Wallet,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useTrip } from "../context/TripContext";
import { itineraryApi, geoApi, userApi, budgetApi } from "../services/api";
import { mapLocationsCache } from "../services/mapCache";
import AnimatedPage from "../components/ui/AnimatedPage";
import GlassCard from "../components/ui/GlassCard";
import LocationAutocomplete from "../components/ui/LocationAutocomplete";

const defaultCenter = { lat: 48.8566, lng: 2.3522 }; // Paris

const travelModeIcons = {
  driving: Car,
  transit: Train,
  walking: Footprints,
};

const travelModeColors = {
  driving: "text-blue-500",
  transit: "text-purple-500",
  walking: "text-green-500",
};

const interests = [
  { id: "culture", label: "Culture", icon: "🏛️" },
  { id: "food", label: "Food", icon: "🍜" },
  { id: "nature", label: "Nature", icon: "🌿" },
  { id: "adventure", label: "Adventure", icon: "🧗" },
  { id: "nightlife", label: "Nightlife", icon: "🌙" },
  { id: "shopping", label: "Shopping", icon: "🛍️" },
  { id: "photography", label: "Photography", icon: "📸" },
  { id: "wellness", label: "Wellness", icon: "🧘" },
  { id: "history", label: "History", icon: "📜" },
  { id: "art", label: "Art", icon: "🎨" },
  { id: "sports", label: "Sports", icon: "⚽" },
  { id: "music", label: "Music", icon: "🎵" },
];

const moods = [
  {
    id: "chill",
    label: "Chill & Relax",
    emoji: "🧘",
    desc: "Take it easy, no rush",
  },
  {
    id: "explorer",
    label: "City Explorer",
    emoji: "🏙️",
    desc: "See every corner",
  },
  {
    id: "adventure",
    label: "Adventure Seeker",
    emoji: "🏔️",
    desc: "Thrill and excitement",
  },
  {
    id: "culture",
    label: "Culture Buff",
    emoji: "🎭",
    desc: "Deep dive into local culture",
  },
  {
    id: "foodie",
    label: "Foodie Journey",
    emoji: "🍽️",
    desc: "Taste everything",
  },
  {
    id: "budget",
    label: "Budget Explorer",
    emoji: "💰",
    desc: "Max fun, min spend",
  },
];

const budgetOptions = [
  {
    id: "budget",
    label: "Budget",
    range: "$50-100/day",
    color: "from-emerald-400 to-teal-500",
  },
  {
    id: "moderate",
    label: "Moderate",
    range: "$100-250/day",
    color: "from-blue-400 to-indigo-500",
  },
  {
    id: "luxury",
    label: "Luxury",
    range: "$250+/day",
    color: "from-amber-400 to-orange-500",
  },
];

function PlanGenerator() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { state, dispatch } = useTrip();

  // useState declarations first so they're available to callbacks below
  const [step, setStep] = useState(1);
  const [direction, setDirection] = useState(1);
  const [isGenerating, setIsGenerating] = useState(false);
  const [mapCenter, setMapCenter] = useState(defaultCenter);

  // GeoAPI route summary state
  const [routeSummary, setRouteSummary] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState("");

  // Budget estimate state
  const [budgetEstimate, setBudgetEstimate] = useState(null);
  const [budgetLoading, setBudgetLoading] = useState(false);

  // User preferences from Firebase (fetched on mount)
  const [userPrefs, setUserPrefs] = useState(null);

  const [formData, setFormData] = useState({
    origin: "", // NEW: departure/current location
    destination: searchParams.get("destination") || "",
    days: 3,
    interests: [],
    mood: "",
    budget: "moderate",
    travelers: "solo",
    specialRequests: "",
    coordinates: null,
    originCoordinates: null, // NEW
    userCurrency: "USD", // NEW: preferred currency
  });

  const updateField = (key, value) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const toggleInterest = (id) => {
    setFormData((prev) => ({
      ...prev,
      interests: prev.interests.includes(id)
        ? prev.interests.filter((i) => i !== id)
        : [...prev.interests, id],
    }));
  };

  const nextStep = () => {
    setDirection(1);
    setStep((s) => Math.min(s + 1, 3));
  };
  const prevStep = () => {
    setDirection(-1);
    setStep((s) => Math.max(s - 1, 1));
  };

  // ── Fetch user preferences from Firebase on mount ───────────────────────
  useEffect(() => {
    const loadUserPrefs = async () => {
      const uid = state.user?.uid;
      if (!uid) return;
      try {
        const result = await userApi.getPreferences(uid);
        if (result?.data?.recommendation_context) {
          const ctx = result.data.recommendation_context;
          setUserPrefs(ctx);
          // Pre-fill form with user preferences
          setFormData((prev) => ({
            ...prev,
            budget:
              ctx.travel_style === "luxury"
                ? "luxury"
                : ctx.travel_style === "budget" ||
                    ctx.travel_style === "backpacker"
                  ? "budget"
                  : "moderate",
            userCurrency: "USD", // Will be updated based on destination currency
          }));
        }
      } catch {
        // Silently ignore – preferences are optional
      }
    };
    loadUserPrefs();
  }, [state.user?.uid]);

  // Ref to hold the debounce timeout
  const debounceTimeoutRef = useRef(null);

  // ── Fetch GeoAPI route summary when both origin and destination are set ─
  const fetchRouteSummary = useCallback(
    async (origin, destination, interests) => {
      // Don't fetch if either origin or destination is too short (less than 2 characters)
      if (
        !origin ||
        !destination ||
        origin.length < 2 ||
        destination.length < 2
      )
        return;
      setRouteLoading(true);
      setRouteError("");
      try {
        const result = await geoApi.getTripSummary(
          origin,
          destination,
          interests || [],
        );
        if (result?.data) {
          setRouteSummary(result.data);
          // Update map center to destination
          const destCoords = result.data.destination?.coordinates;
          if (destCoords) {
            setMapCenter({ lat: destCoords.lat, lng: destCoords.lng });
            updateField("coordinates", destCoords);
          }
        }
      } catch (err) {
        // Trip summary is non-critical — never block itinerary generation.
        // Surface a friendly message so the user knows what happened and can retry.
        const isTimeout =
          err.code === "ECONNABORTED" || err.message?.includes("timeout");
        setRouteError(
          isTimeout
            ? "Route lookup timed out. You can still generate your trip."
            : "Route info unavailable. You can still generate your trip.",
        );
        console.warn(
          "GeoAPI route summary unavailable (non-critical):",
          err?.response?.status ?? err?.code ?? err?.message,
        );
      } finally {
        setRouteLoading(false);
      }
    },
    [],
  );

  // Debounced version of fetchRouteSummary
  const debouncedFetchRouteSummary = useCallback(
    (origin, destination, interests) => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
      debounceTimeoutRef.current = setTimeout(() => {
        fetchRouteSummary(origin, destination, interests);
      }, 500); // 500ms delay
    },
    [fetchRouteSummary],
  );

  // ── Fetch budget estimate when destination/days/budget change ───────────
  const fetchBudgetEstimate = useCallback(
    async (destination, days, budgetMode, travelers, currency) => {
      if (!destination || !days) return;
      setBudgetLoading(true);
      try {
        const result = await budgetApi.estimate({
          destination,
          duration: days,
          budget_mode: budgetMode,
          travelers: travelers === "solo" ? 1 : travelers === "couple" ? 2 : 4,
          user_currency: currency || "USD",
        });
        if (result?.data) setBudgetEstimate(result.data);
      } catch {
        // Silently fail – budget estimate is supplementary
      } finally {
        setBudgetLoading(false);
      }
    },
    [],
  );

  // Auto-fetch budget when step changes to 2 and destination exists
  useEffect(() => {
    if (step === 2 && formData.destination) {
      fetchBudgetEstimate(
        formData.destination,
        formData.days,
        formData.budget,
        formData.travelers,
        formData.userCurrency,
      );
    }
  }, [
    step,
    formData.destination,
    formData.days,
    formData.budget,
    formData.travelers,
    formData.userCurrency,
    fetchBudgetEstimate,
  ]);

  // ── Auto-fetch route summary when both origin and destination have sufficient length ─
  useEffect(() => {
    if (
      step === 1 &&
      formData.origin &&
      formData.destination &&
      formData.origin.trim().length >= 2 &&
      formData.destination.trim().length >= 2
    ) {
      debouncedFetchRouteSummary(
        formData.origin,
        formData.destination,
        formData.interests,
      );
    } else {
      // Cancel any pending debounced call if conditions aren't met
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
        debounceTimeoutRef.current = null;
      }
    }
  }, [
    step,
    formData.origin,
    formData.destination,
    formData.interests,
    debouncedFetchRouteSummary,
  ]);

  // ── Handle origin place selection ────────────────────────────────────────
  const handleOriginSelect = (name, coords) => {
    updateField("origin", name);
    if (coords) {
      updateField("originCoordinates", coords);
    }
    // The useEffect will handle route fetching when both origin and destination are valid
  };

  // ── Handle destination place selection ──────────────────────────────────
  const handleDestinationSelect = (name, coords) => {
    updateField("destination", name);
    if (coords) {
      setMapCenter(coords);
      updateField("coordinates", coords);
    }
    // The useEffect will handle route fetching when both origin and destination are valid
  };

  const handleGenerate = async () => {
    setIsGenerating(true);
    dispatch({ type: "SET_GENERATING", payload: true });

    try {
      // ── Map frontend interest IDs → backend InterestType enum values ──────
      // Backend accepts only: "culture" | "food" | "adventure" | "shopping" | "relaxation"
      const interestMap = {
        culture: "culture",
        food: "food",
        adventure: "adventure",
        shopping: "shopping",
        relaxation: "relaxation",
        // frontend-only values mapped to nearest backend equivalent
        nature: "adventure",
        nightlife: "culture",
        photography: "culture",
        wellness: "relaxation",
        history: "culture",
        art: "culture",
        sports: "adventure",
        music: "culture",
      };

      const mapInterests = (rawList) => {
        const mapped = rawList.map((i) => interestMap[i]).filter(Boolean);
        // Deduplicate while preserving order
        return [...new Set(mapped)];
      };

      const rawInterests = formData.interests.length
        ? formData.interests
        : userPrefs?.moods || [];

      const mappedInterests = mapInterests(rawInterests);
      // Fallback so the list is never empty (backend requires at least 1)
      const finalInterests = mappedInterests.length
        ? mappedInterests
        : ["culture"];

      // ── Map frontend mood IDs → backend MoodType enum values ─────────────
      // Backend accepts only: "relaxed" | "energetic" | "adventurous"
      const moodMap = {
        relaxed: "relaxed",
        energetic: "energetic",
        adventurous: "adventurous",
        // frontend-only mood IDs mapped to nearest backend equivalent
        chill: "relaxed",
        explorer: "energetic",
        adventure: "adventurous",
        culture: "energetic",
        foodie: "relaxed",
        budget: "relaxed",
      };
      const mappedMood = moodMap[formData.mood] || "relaxed";

      // ── Map frontend budget IDs → backend BudgetRange enum values ─────────
      // Backend accepts only: "budget" | "moderate" | "luxury"
      const budgetMap = {
        budget: "budget",
        moderate: "moderate",
        luxury: "luxury",
      };
      const mappedBudget = budgetMap[formData.budget] || "moderate";

      // ── Map travel persona ─────────────────────────────────────────────────
      const personaMap = {
        luxury: "culture_explorer",
        backpacker: "budget_nomad",
        budget: "budget_nomad",
        moderate: "culture_explorer",
        "digital nomad": "digital_nomad",
      };
      const persona = userPrefs
        ? personaMap[userPrefs.travel_style] || "culture_explorer"
        : "culture_explorer";

      const safetyMode =
        formData.travelers === "solo" ||
        (userPrefs?.women_safety_mode ?? false);

      const response = await itineraryApi.generate({
        destination: formData.destination,
        duration: formData.days,
        interests: finalInterests,
        mood: mappedMood,
        budget_range: mappedBudget,
        persona,
        safety_mode: safetyMode,
        start_date: null,
        // Pass route info for accurate distance data in itinerary
        origin: formData.origin || null,
        route_summary: routeSummary || null,
        user_preferences: userPrefs || null,
      });

      // Cache map data for offline use
      if (formData.coordinates) {
        await mapLocationsCache.saveLocation(
          formData.destination,
          formData.coordinates,
          {
            lastCached: new Date().toISOString(),
            zoomLevels: [10, 12, 15],
            center: formData.coordinates,
          },
        );
      }

      // Attach route & budget info to the trip
      const tripData = response.data || response;
      if (routeSummary) tripData.route_summary = routeSummary;
      if (budgetEstimate) tripData.budget_estimate = budgetEstimate;

      dispatch({ type: "SET_CURRENT_TRIP", payload: tripData });
      navigate("/itinerary");
    } catch (error) {
      console.error("Generation failed:", error);
      alert("Failed to generate itinerary. Please try again.");
    } finally {
      setIsGenerating(false);
      dispatch({ type: "SET_GENERATING", payload: false });
    }
  };

  const slideVariants = {
    enter: (dir) => ({ x: dir > 0 ? 250 : -250, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (dir) => ({ x: dir < 0 ? 250 : -250, opacity: 0 }),
  };

  // ── Route Summary Card (shown below the form when fetched) ───────────────
  const RouteSummaryCard = () => {
    if (!routeSummary && !routeLoading && !routeError) return null;
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-4"
      >
        <GlassCard className="p-4">
          <div className="flex items-center gap-2 mb-3">
            <Navigation size={16} className="text-primary-500" />
            <span className="text-sm font-semibold text-surface-900 dark:text-surface-100">
              Route Info
            </span>
            <span className="text-xs text-surface-400 ml-auto">
              Google Maps API
            </span>
          </div>

          {routeLoading && (
            <div className="flex items-center gap-2 text-sm text-surface-500">
              <Loader2 size={14} className="animate-spin" />
              Fetching real route data…
            </div>
          )}

          {routeError && !routeLoading && (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm text-amber-600 dark:text-amber-400">
                <AlertCircle size={14} className="flex-shrink-0" />
                <span>{routeError}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRouteError("");
                  fetchRouteSummary(
                    formData.origin,
                    formData.destination,
                    formData.interests,
                  );
                }}
                className="flex-shrink-0 text-xs font-medium text-primary-500 hover:text-primary-700 dark:hover:text-primary-300 underline underline-offset-2 transition-colors"
              >
                Retry
              </button>
            </div>
          )}

          {routeSummary && !routeLoading && (
            <div className="space-y-3">
              {/* Origin → Destination */}
              <div className="flex items-center gap-2 text-sm">
                <div className="flex items-center gap-1.5 text-surface-600 dark:text-surface-400 truncate max-w-[120px]">
                  <MapPin size={12} className="text-blue-500 flex-shrink-0" />
                  <span className="truncate">
                    {routeSummary.origin?.formatted || formData.origin}
                  </span>
                </div>
                <ArrowRight
                  size={14}
                  className="text-surface-400 flex-shrink-0"
                />
                <div className="flex items-center gap-1.5 text-surface-600 dark:text-surface-400 truncate max-w-[120px]">
                  <MapPin size={12} className="text-red-500 flex-shrink-0" />
                  <span className="truncate">
                    {routeSummary.destination?.formatted ||
                      formData.destination}
                  </span>
                </div>
              </div>

              {/* Travel modes */}
              <div className="grid grid-cols-3 gap-2">
                {Object.entries(routeSummary.travel_options || {}).map(
                  ([mode, info]) => {
                    if (info.error) return null;
                    const Icon = travelModeIcons[mode] || Car;
                    const isRecommended =
                      routeSummary.recommended_mode?.mode === mode;
                    return (
                      <div
                        key={mode}
                        className={`flex flex-col items-center p-2 rounded-xl text-center transition-all ${
                          isRecommended
                            ? "bg-primary-50 dark:bg-primary-900/20 ring-1 ring-primary-400"
                            : "bg-surface-50 dark:bg-surface-800/50"
                        }`}
                      >
                        <Icon size={16} className={travelModeColors[mode]} />
                        <span className="text-[10px] font-medium capitalize text-surface-600 dark:text-surface-400 mt-0.5">
                          {mode}
                        </span>
                        <span className="text-[11px] font-bold text-surface-900 dark:text-surface-100">
                          {info.duration_text}
                        </span>
                        <span className="text-[10px] text-surface-400">
                          {info.distance_text}
                        </span>
                        {isRecommended && (
                          <span className="text-[9px] font-bold text-primary-600 dark:text-primary-400 mt-0.5">
                            Recommended
                          </span>
                        )}
                      </div>
                    );
                  },
                )}
              </div>

              {/* Recommended reason */}
              {routeSummary.recommended_mode?.reason && (
                <p className="text-xs text-surface-500 dark:text-surface-400 flex items-start gap-1">
                  <Info size={11} className="mt-0.5 flex-shrink-0" />
                  {routeSummary.recommended_mode.reason}
                </p>
              )}

              {/* Transport budget hint */}
              {routeSummary.travel_budget_hint && (
                <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 dark:bg-amber-900/20 rounded-lg">
                  <Wallet size={13} className="text-amber-500 flex-shrink-0" />
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    {routeSummary.travel_budget_hint}
                  </p>
                </div>
              )}

              {/* Popular places preview */}
              {routeSummary.popular_places_at_destination?.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-surface-500 uppercase tracking-wide mb-1.5">
                    Top spots at{" "}
                    {routeSummary.destination?.city || formData.destination}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {routeSummary.popular_places_at_destination
                      .slice(0, 4)
                      .map((place, i) => (
                        <div
                          key={i}
                          className="flex items-center gap-1 px-2 py-1 bg-surface-100 dark:bg-surface-800 rounded-full"
                        >
                          <Star size={10} className="text-amber-400" />
                          <span className="text-[11px] text-surface-700 dark:text-surface-300 font-medium">
                            {place.name}
                          </span>
                          {place.rating && (
                            <span className="text-[10px] text-surface-400">
                              {place.rating}
                            </span>
                          )}
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </GlassCard>
      </motion.div>
    );
  };

  // ── Budget Estimate Card (shown on step 2) ───────────────────────────────
  const BudgetEstimateCard = () => {
    if (!budgetEstimate && !budgetLoading) return null;
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-4"
      >
        <GlassCard className="p-4">
          <div className="flex items-center gap-2 mb-3">
            <Wallet size={16} className="text-emerald-500" />
            <span className="text-sm font-semibold text-surface-900 dark:text-surface-100">
              Budget Estimate
            </span>
            {budgetEstimate?.exchange_rates_live && (
              <span className="ml-auto text-[10px] font-medium px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400">
                Live rates
              </span>
            )}
          </div>

          {budgetLoading && (
            <div className="flex items-center gap-2 text-sm text-surface-500">
              <Loader2 size={14} className="animate-spin" /> Calculating with
              live exchange rates…
            </div>
          )}

          {budgetEstimate && !budgetLoading && (
            <div className="space-y-3">
              {/* Total cost */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-emerald-50 dark:bg-emerald-900/20 rounded-xl text-center">
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 mb-1">
                    Total (USD)
                  </p>
                  <p className="text-lg font-bold text-emerald-800 dark:text-emerald-300">
                    ${budgetEstimate.total_estimated_usd?.toLocaleString()}
                  </p>
                  <p className="text-xs text-emerald-500">
                    ${budgetEstimate.daily_average_usd}/day
                  </p>
                </div>
                {budgetEstimate.user_currency &&
                  budgetEstimate.user_currency !== "USD" && (
                    <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-xl text-center">
                      <p className="text-xs text-blue-600 dark:text-blue-400 mb-1">
                        Total ({budgetEstimate.user_currency})
                      </p>
                      <p className="text-lg font-bold text-blue-800 dark:text-blue-300">
                        {budgetEstimate.total_estimated_user_currency?.toLocaleString()}
                      </p>
                      <p className="text-xs text-blue-500">
                        {budgetEstimate.daily_average_user_currency}/day
                      </p>
                    </div>
                  )}
              </div>

              {/* Local currency */}
              {budgetEstimate.local_currency_code &&
                budgetEstimate.local_currency_code !== "USD" && (
                  <div className="flex items-center justify-between px-3 py-2 bg-surface-50 dark:bg-surface-800 rounded-lg">
                    <span className="text-xs text-surface-500">
                      Local currency ({budgetEstimate.local_currency_code})
                    </span>
                    <span className="text-sm font-bold text-surface-800 dark:text-surface-200">
                      {budgetEstimate.local_currency_symbol}
                      {budgetEstimate.total_estimated_local?.toLocaleString()}
                    </span>
                  </div>
                )}

              {/* Top tips */}
              {budgetEstimate.tips?.slice(0, 2).map((tip, i) => (
                <p key={i} className="text-xs text-surface-500 flex gap-1">
                  <span className="text-primary-500 flex-shrink-0">•</span>
                  {tip}
                </p>
              ))}

              <p className="text-[10px] text-surface-400 text-right">
                Rates:{" "}
                {budgetEstimate.exchange_rate_source || "open.er-api.com"}
              </p>
            </div>
          )}
        </GlassCard>
      </motion.div>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 via-white to-accent-50 dark:from-surface-950 dark:via-surface-900 dark:to-primary-950">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 rounded-full bg-primary-400/5 blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 rounded-full bg-accent-400/5 blur-3xl" />
      </div>

      <AnimatedPage className="relative max-w-4xl mx-auto px-4 py-8 pb-24">
        {/* Header */}
        <motion.div
          className="text-center mb-8"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center mx-auto mb-3 shadow-lg shadow-primary-500/20">
            <Sparkles size={24} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">
            Plan Your Trip
          </h1>
          <p className="text-surface-500 dark:text-surface-400 mt-1 text-sm">
            AI will craft the perfect itinerary for you
          </p>
        </motion.div>

        {/* Progress */}
        <div className="flex items-center justify-center gap-2 mb-8">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                s <= step
                  ? "w-12 bg-primary-500"
                  : "w-8 bg-surface-200 dark:bg-surface-700"
              }`}
            />
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Form Card */}
          <div className="lg:col-span-2 space-y-6">
            <GlassCard className="p-6 sm:p-8 min-h-[450px]">
              <AnimatePresence mode="wait" custom={direction}>
                <motion.div
                  key={step}
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.25 }}
                >
                  {/* Step 1: Origin, Destination & Duration */}
                  {step === 1 && (
                    <div className="space-y-6">
                      <h2 className="text-lg font-semibold text-surface-900 dark:text-surface-100 flex items-center gap-2">
                        <MapPin size={20} className="text-primary-500" />
                        Where & When
                      </h2>

                      {/* From (Origin) */}
                      <div>
                        <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-2">
                          From{" "}
                          <span className="text-surface-400 font-normal">
                            (your location)
                          </span>
                        </label>
                        <LocationAutocomplete
                          value={formData.origin}
                          onChange={(val) => updateField("origin", val)}
                          onSelect={handleOriginSelect}
                          placeholder="e.g. London, New York, Mumbai…"
                          icon={Navigation}
                          iconClassName="text-blue-500"
                        />
                      </div>

                      {/* To (Destination) */}
                      <div>
                        <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-2">
                          To{" "}
                          <span className="text-surface-400 font-normal">
                            (destination)
                          </span>
                        </label>
                        <LocationAutocomplete
                          value={formData.destination}
                          onChange={(val) => updateField("destination", val)}
                          onSelect={handleDestinationSelect}
                          placeholder="e.g. Tokyo, Paris, Bangkok…"
                          icon={MapPin}
                          iconClassName="text-red-500"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-2">
                          Duration:{" "}
                          <span className="text-primary-600 dark:text-primary-400 font-bold">
                            {formData.days} days
                          </span>
                        </label>
                        <input
                          type="range"
                          min="1"
                          max="14"
                          value={formData.days}
                          onChange={(e) =>
                            updateField("days", parseInt(e.target.value))
                          }
                          className="w-full accent-primary-500"
                        />
                        <div className="flex justify-between text-xs text-surface-400 mt-1">
                          <span>1 day</span>
                          <span>1 week</span>
                          <span>2 weeks</span>
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-2">
                          Travelers
                        </label>
                        <div className="grid grid-cols-3 gap-3">
                          {[
                            { id: "solo", label: "Solo", emoji: "🧑" },
                            { id: "couple", label: "Couple", emoji: "👫" },
                            { id: "group", label: "Group", emoji: "👨‍👩‍👧‍👦" },
                          ].map((t) => (
                            <button
                              key={t.id}
                              onClick={() => updateField("travelers", t.id)}
                              className={`p-3 rounded-xl border-2 text-center transition-all ${
                                formData.travelers === t.id
                                  ? "border-primary-500 bg-primary-50 dark:bg-primary-500/10"
                                  : "border-surface-200 dark:border-surface-700 hover:border-surface-300"
                              }`}
                            >
                              <span className="text-2xl block">{t.emoji}</span>
                              <span className="text-xs font-medium mt-1 block text-surface-700 dark:text-surface-300">
                                {t.label}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Step 2: Mood & Budget */}
                  {step === 2 && (
                    <div className="space-y-6">
                      <h2 className="text-lg font-semibold text-surface-900 dark:text-surface-100 flex items-center gap-2">
                        <Heart size={20} className="text-pink-500" />
                        Mood & Budget
                      </h2>

                      <div>
                        <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-3">
                          Travel Mood
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {moods.map((m) => (
                            <motion.button
                              key={m.id}
                              whileTap={{ scale: 0.95 }}
                              onClick={() => updateField("mood", m.id)}
                              className={`flex items-center gap-3 p-3 rounded-xl border-2 transition-all ${
                                formData.mood === m.id
                                  ? "border-primary-500 bg-primary-50 dark:bg-primary-500/10 shadow-sm"
                                  : "border-surface-200 dark:border-surface-700 hover:border-surface-300"
                              }`}
                            >
                              <span className="text-2xl">{m.emoji}</span>
                              <div className="text-left">
                                <p className="text-sm font-medium text-surface-900 dark:text-surface-100">
                                  {m.label}
                                </p>
                                <p className="text-[10px] text-surface-400">
                                  {m.desc}
                                </p>
                              </div>
                            </motion.button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-3">
                          Budget Level
                        </label>
                        <div className="grid grid-cols-3 gap-3">
                          {budgetOptions.map((b) => (
                            <button
                              key={b.id}
                              onClick={() => updateField("budget", b.id)}
                              className={`p-4 rounded-xl border-2 text-center transition-all ${
                                formData.budget === b.id
                                  ? "border-primary-500 bg-primary-50 dark:bg-primary-500/10"
                                  : "border-surface-200 dark:border-surface-700 hover:border-surface-300"
                              }`}
                            >
                              <div
                                className={`w-10 h-10 rounded-xl bg-gradient-to-br ${b.color} flex items-center justify-center mx-auto mb-2`}
                              >
                                <DollarSign size={18} className="text-white" />
                              </div>
                              <p className="text-sm font-semibold text-surface-900 dark:text-surface-100">
                                {b.label}
                              </p>
                              <p className="text-xs text-surface-400 mt-0.5">
                                {b.range}
                              </p>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Step 3: Interests & Special Requests */}
                  {step === 3 && (
                    <div className="space-y-6">
                      <h2 className="text-lg font-semibold text-surface-900 dark:text-surface-100 flex items-center gap-2">
                        <Compass size={20} className="text-blue-500" />
                        Interests & Details
                      </h2>

                      <div>
                        <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-3">
                          Select your interests{" "}
                          <span className="text-surface-400">(pick 3+)</span>
                        </label>
                        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                          {interests.map((i) => (
                            <motion.button
                              key={i.id}
                              whileTap={{ scale: 0.92 }}
                              onClick={() => toggleInterest(i.id)}
                              className={`flex flex-col items-center gap-1 p-3 rounded-xl border-2 transition-all ${
                                formData.interests.includes(i.id)
                                  ? "border-primary-500 bg-primary-50 dark:bg-primary-500/10"
                                  : "border-surface-200 dark:border-surface-700 hover:border-surface-300"
                              }`}
                            >
                              <span className="text-xl">{i.icon}</span>
                              <span className="text-xs font-medium text-surface-700 dark:text-surface-300">
                                {i.label}
                              </span>
                            </motion.button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-2">
                          Special Requests{" "}
                          <span className="text-surface-400">(optional)</span>
                        </label>
                        <textarea
                          value={formData.specialRequests}
                          onChange={(e) =>
                            updateField("specialRequests", e.target.value)
                          }
                          className="input-field min-h-[100px] resize-none w-full"
                          placeholder="Any dietary restrictions, mobility needs, must-see spots..."
                          rows={4}
                        />
                      </div>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </GlassCard>

            {/* Navigation */}
            <div className="flex items-center justify-between">
              <button
                onClick={prevStep}
                disabled={step === 1}
                className="btn-secondary flex items-center gap-2 disabled:opacity-30"
              >
                <ChevronLeft size={18} />
                Back
              </button>

              {step < 3 ? (
                <button
                  onClick={nextStep}
                  disabled={step === 1 && !formData.destination.trim()}
                  className="btn-primary flex items-center gap-2 disabled:opacity-50"
                >
                  Next
                  <ChevronRight size={18} />
                </button>
              ) : (
                <button
                  onClick={handleGenerate}
                  disabled={isGenerating || !formData.destination.trim()}
                  className="btn-primary flex items-center gap-2 disabled:opacity-50 shadow-lg shadow-primary-500/25"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Sparkles size={18} />
                      Generate Itinerary
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Right: Map Preview */}
          <div className="hidden lg:block h-full min-h-[500px]">
            <GlassCard className="h-full p-2 relative overflow-hidden flex flex-col">
              <div className="absolute top-4 right-4 z-10 px-3 py-1 rounded-full bg-white/80 dark:bg-black/60 backdrop-blur-sm text-xs font-medium shadow-sm flex items-center gap-1">
                <MapIcon size={12} /> Map Preview
              </div>

              {/* OpenStreetMap embed — no API key required */}
              <iframe
                key={`${mapCenter.lat}-${mapCenter.lng}`}
                title="Destination map preview"
                className="w-full flex-1 rounded-xl border-0 min-h-[340px]"
                src={`https://www.openstreetmap.org/export/embed.html?bbox=${mapCenter.lng - 0.08},${mapCenter.lat - 0.06},${mapCenter.lng + 0.08},${mapCenter.lat + 0.06}&layer=mapnik&marker=${mapCenter.lat},${mapCenter.lng}`}
                loading="lazy"
                referrerPolicy="no-referrer"
              />

              {/* Trip Summary Overlay */}
              <div className="mt-2 p-3 bg-surface-50/50 dark:bg-surface-800/50 rounded-xl border border-surface-200/50 dark:border-surface-700/50 backdrop-blur-sm">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-surface-500">Destination</span>
                  <span className="font-semibold text-surface-900 dark:text-surface-100">
                    {formData.destination || "Not selected"}
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs mt-1">
                  <span className="text-surface-500">Duration</span>
                  <span className="font-semibold text-surface-900 dark:text-surface-100">
                    {formData.days} days
                  </span>
                </div>
              </div>
            </GlassCard>
          </div>
        </div>

        {/* Route Summary Card – shown below form on step 1 when origin+destination are set */}
        {step === 1 && (formData.origin || formData.destination) && (
          <div className="max-w-4xl mx-auto px-4">
            <RouteSummaryCard />
          </div>
        )}

        {/* Budget Estimate Card – shown below form on step 2 */}
        {step === 2 && (
          <div className="max-w-4xl mx-auto px-4">
            <BudgetEstimateCard />
          </div>
        )}
      </AnimatedPage>
    </div>
  );
}

export default PlanGenerator;
