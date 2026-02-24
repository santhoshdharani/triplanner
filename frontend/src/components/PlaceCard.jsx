// PlaceCard.jsx — Enhanced place detail card
// Adds opening hours (open/closed indicator), star rating, crowd level badge,
// best visiting time hint, and address — while keeping all existing props intact.
import React, { useMemo } from "react";
import {
  Clock,
  DollarSign,
  Camera,
  Shield,
  SkipForward,
  Info,
  MapPin,
  Star,
  Users,
  Lightbulb,
  Navigation,
  Clock3,
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import SafetyBadge from "./SafetyBadge";

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Try to determine if a venue is currently open from a freeform hours string */
function deriveOpenStatus(openingHoursStr) {
  if (!openingHoursStr) return null;

  const lower = openingHoursStr.toLowerCase();

  // Explicit "24 hours" / "always open"
  if (lower.includes("24") || lower.includes("always")) return true;

  // "Closed today" or day-specific closure
  const dayNames = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ];
  const todayName = dayNames[new Date().getDay()];
  if (
    lower.includes(`closed on ${todayName}`) ||
    lower.includes(`closed ${todayName}`)
  )
    return false;
  if (lower.includes("closed today")) return false;

  // Try to parse a simple "H:MM AM – H:MM PM" pattern
  const rangeMatch = openingHoursStr.match(
    /(\d{1,2}(?::\d{2})?)\s*(am|pm)?\s*[–\-–—to]+\s*(\d{1,2}(?::\d{2})?)\s*(am|pm)?/i,
  );
  if (rangeMatch) {
    const toMins = (h, m, meridiem) => {
      let hr = parseInt(h, 10);
      const min = m ? parseInt(m, 10) : 0;
      if (meridiem) {
        if (meridiem.toLowerCase() === "pm" && hr !== 12) hr += 12;
        if (meridiem.toLowerCase() === "am" && hr === 12) hr = 0;
      }
      return hr * 60 + min;
    };

    const [, openH, , closeH, closeMeridiem] = rangeMatch;
    const openMeridiem = rangeMatch[2];

    const [openHrStr, openMinStr] = openH.split(":");
    const [closeHrStr, closeMinStr] = closeH.split(":");

    const openMins = toMins(openHrStr, openMinStr, openMeridiem);
    const closeMins = toMins(closeHrStr, closeMinStr, closeMeridiem);

    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();

    if (openMins <= closeMins) {
      return nowMins >= openMins && nowMins < closeMins;
    }
    // Spans midnight
    return nowMins >= openMins || nowMins < closeMins;
  }

  return null; // Unknown
}

/** Render N filled / half / empty stars */
function StarRating({ rating, size = 12 }) {
  if (!rating) return null;
  const clamped = Math.min(5, Math.max(0, rating));
  const full = Math.floor(clamped);
  const hasHalf = clamped - full >= 0.4;
  const empty = 5 - full - (hasHalf ? 1 : 0);

  return (
    <div className="flex items-center gap-0.5">
      {[...Array(full)].map((_, i) => (
        <Star
          key={`f${i}`}
          size={size}
          className="text-amber-400 fill-amber-400"
        />
      ))}
      {hasHalf && (
        <span
          style={{
            position: "relative",
            display: "inline-block",
            width: size,
            height: size,
          }}
        >
          <Star
            size={size}
            className="text-surface-300 dark:text-surface-600 fill-surface-300 dark:fill-surface-600"
          />
          <span
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "50%",
              overflow: "hidden",
              display: "inline-block",
            }}
          >
            <Star size={size} className="text-amber-400 fill-amber-400" />
          </span>
        </span>
      )}
      {[...Array(empty)].map((_, i) => (
        <Star
          key={`e${i}`}
          size={size}
          className="text-surface-300 dark:text-surface-600 fill-surface-300 dark:fill-surface-600"
        />
      ))}
      <span className="ml-1 text-[11px] font-semibold text-surface-600 dark:text-surface-400">
        {clamped.toFixed(1)}
      </span>
    </div>
  );
}

/** Crowd level indicator */
function CrowdBadge({ level }) {
  const map = {
    low: {
      label: "Low crowds",
      dot: "bg-emerald-500",
      bg: "bg-emerald-50 dark:bg-emerald-950/30",
      text: "text-emerald-700 dark:text-emerald-400",
      border: "border-emerald-200 dark:border-emerald-800/50",
    },
    medium: {
      label: "Moderate",
      dot: "bg-amber-500",
      bg: "bg-amber-50 dark:bg-amber-950/30",
      text: "text-amber-700 dark:text-amber-400",
      border: "border-amber-200 dark:border-amber-800/50",
    },
    high: {
      label: "Busy",
      dot: "bg-rose-500",
      bg: "bg-rose-50 dark:bg-rose-950/30",
      text: "text-rose-700 dark:text-rose-400",
      border: "border-rose-200 dark:border-rose-800/50",
    },
  };
  const cfg = map[level?.toLowerCase()];
  if (!cfg) return null;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium border ${cfg.bg} ${cfg.text} ${cfg.border}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
}

/** Open / Closed status chip */
function OpenStatusChip({ isOpen }) {
  if (isOpen === null) return null;
  return isOpen ? (
    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
      <CheckCircle2 size={11} className="flex-shrink-0" />
      Open now
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-500 dark:text-rose-400">
      <XCircle size={11} className="flex-shrink-0" />
      Closed
    </span>
  );
}

/** Category pill */
function CategoryPill({ category }) {
  const map = {
    culture: { emoji: "🏛️", label: "Culture" },
    food: { emoji: "🍜", label: "Food & Drink" },
    adventure: { emoji: "🧗", label: "Adventure" },
    shopping: { emoji: "🛍️", label: "Shopping" },
    relaxation: { emoji: "🧘", label: "Relaxation" },
    nature: { emoji: "🌿", label: "Nature" },
    history: { emoji: "📜", label: "History" },
    nightlife: { emoji: "🌙", label: "Nightlife" },
    photography: { emoji: "📸", label: "Photography" },
    wellness: { emoji: "💆", label: "Wellness" },
    art: { emoji: "🎨", label: "Art" },
    sports: { emoji: "⚽", label: "Sports" },
    music: { emoji: "🎵", label: "Music" },
  };
  const key = (category || "").toLowerCase();
  const cfg = map[key] || { emoji: "📍", label: category || "Place" };
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-surface-500 dark:text-surface-400 uppercase tracking-wide">
      <span>{cfg.emoji}</span>
      {cfg.label}
    </span>
  );
}

// ── Compact variant ───────────────────────────────────────────────────────────

function CompactPlaceCard({ place, onSelect }) {
  const {
    name,
    category,
    recommended_time,
    safety_score,
    rating,
    crowd_level,
  } = place;
  return (
    <div
      className="flex items-center gap-3 p-3 bg-surface-50 dark:bg-surface-800/50 rounded-xl cursor-pointer hover:bg-surface-100 dark:hover:bg-surface-700/50 transition-colors border border-surface-100 dark:border-surface-700"
      onClick={onSelect}
    >
      <div className="w-10 h-10 rounded-lg bg-primary-100 dark:bg-primary-900/40 flex items-center justify-center flex-shrink-0">
        <span className="text-base">
          {/* Category emoji */}
          {{
            culture: "🏛️",
            food: "🍜",
            adventure: "🧗",
            shopping: "🛍️",
            relaxation: "🧘",
            nature: "🌿",
            history: "📜",
            nightlife: "🌙",
            photography: "📸",
            art: "🎨",
          }[(category || "").toLowerCase()] || "📍"}
        </span>
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm text-surface-900 dark:text-surface-100 truncate">
          {name}
        </p>
        <div className="flex items-center gap-2 mt-0.5">
          {recommended_time && (
            <span className="text-[11px] text-surface-400 dark:text-surface-500">
              {recommended_time}
            </span>
          )}
          {crowd_level && <CrowdBadge level={crowd_level} />}
        </div>
      </div>
      <div className="flex-shrink-0">
        {rating && <StarRating rating={rating} size={10} />}
        {!rating && <SafetyBadge score={safety_score} size="sm" />}
      </div>
    </div>
  );
}

// ── Full PlaceCard ────────────────────────────────────────────────────────────

function PlaceCard({ place, onSkip, onSelect, compact = false }) {
  const {
    name,
    description,
    category,
    address,
    opening_hours,
    rating,
    crowd_level,
    best_visiting_time,
    recommended_time,
    cost_estimate,
    safety_score,
    safety_tips,
    cultural_etiquette,
    is_instagram_spot,
    image_url,
  } = place;

  const isOpen = useMemo(
    () => deriveOpenStatus(opening_hours),
    [opening_hours],
  );

  // Compact mode
  if (compact) {
    return <CompactPlaceCard place={place} onSelect={onSelect} />;
  }

  return (
    <div
      className="bg-white dark:bg-surface-800/60 rounded-xl border border-surface-200 dark:border-surface-700 hover:border-surface-300 dark:hover:border-surface-600 hover:shadow-md transition-all overflow-hidden"
      onClick={onSelect}
      style={{ cursor: onSelect ? "pointer" : "default" }}
    >
      {/* ── Top section: image + header ────────────────────────────────────── */}
      <div className="flex gap-3 p-4">
        {/* Thumbnail */}
        <div className="w-20 h-20 rounded-xl bg-surface-100 dark:bg-surface-700 flex-shrink-0 overflow-hidden">
          {image_url ? (
            <img
              src={image_url}
              alt={name}
              className="w-full h-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-2xl select-none">
              {{
                culture: "🏛️",
                food: "🍜",
                adventure: "🧗",
                shopping: "🛍️",
                relaxation: "🧘",
                nature: "🌿",
                history: "📜",
                nightlife: "🌙",
                photography: "📸",
                wellness: "💆",
                art: "🎨",
                sports: "⚽",
                music: "🎵",
              }[(category || "").toLowerCase()] || "📍"}
            </div>
          )}
        </div>

        {/* Header content */}
        <div className="flex-1 min-w-0">
          {/* Name + badges row */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-semibold text-surface-900 dark:text-surface-100 text-sm leading-snug">
                  {name}
                </h4>
                {is_instagram_spot && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-pink-100 dark:bg-pink-900/40 text-pink-600 dark:text-pink-300 text-[10px] font-semibold rounded-full border border-pink-200 dark:border-pink-700/50 flex-shrink-0">
                    <Camera size={9} />
                    Photo spot
                  </span>
                )}
              </div>
              <CategoryPill category={category} />
            </div>
            <SafetyBadge score={safety_score} />
          </div>

          {/* Star rating + crowd level */}
          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            {rating != null && <StarRating rating={rating} size={12} />}
            {crowd_level && <CrowdBadge level={crowd_level} />}
          </div>

          {/* Description */}
          <p className="text-xs text-surface-500 dark:text-surface-400 mt-1.5 line-clamp-2 leading-relaxed">
            {description}
          </p>
        </div>
      </div>

      {/* ── Detail strip ───────────────────────────────────────────────────── */}
      <div className="px-4 pb-3 space-y-2">
        {/* Address */}
        {address && (
          <div className="flex items-start gap-2 text-xs text-surface-500 dark:text-surface-400">
            <MapPin
              size={12}
              className="text-primary-400 flex-shrink-0 mt-0.5"
            />
            <span className="leading-relaxed">{address}</span>
          </div>
        )}

        {/* Opening hours + open status */}
        {opening_hours && (
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 text-xs text-surface-500 dark:text-surface-400">
              <Clock3 size={12} className="text-sky-400 flex-shrink-0" />
              <span>{opening_hours}</span>
            </div>
            <OpenStatusChip isOpen={isOpen} />
          </div>
        )}

        {/* Visit time slot + cost */}
        <div className="flex items-center gap-4 text-xs text-surface-500 dark:text-surface-400 flex-wrap">
          {recommended_time && (
            <div className="flex items-center gap-1.5">
              <Clock size={12} className="text-violet-400 flex-shrink-0" />
              <span>{recommended_time}</span>
            </div>
          )}
          {cost_estimate != null && (
            <div className="flex items-center gap-1.5">
              <DollarSign
                size={12}
                className="text-emerald-500 flex-shrink-0"
              />
              <span>
                {cost_estimate === 0
                  ? "Free"
                  : `$${Number(cost_estimate).toFixed(0)} est.`}
              </span>
            </div>
          )}
        </div>

        {/* Best visiting time */}
        {best_visiting_time && (
          <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-800/40">
            <Lightbulb
              size={12}
              className="text-amber-500 flex-shrink-0 mt-0.5"
            />
            <span className="text-[11px] text-amber-700 dark:text-amber-300 leading-relaxed">
              <span className="font-semibold">Best time: </span>
              {best_visiting_time}
            </span>
          </div>
        )}

        {/* Safety tips */}
        {safety_tips && safety_tips.length > 0 && (
          <div className="pt-2 border-t border-surface-100 dark:border-surface-700/60">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-surface-600 dark:text-surface-400 mb-1.5">
              <Shield size={11} className="text-emerald-500" />
              Safety Tips
            </div>
            <ul className="space-y-1">
              {safety_tips.slice(0, 2).map((tip, i) => (
                <li
                  key={i}
                  className="flex items-start gap-1.5 text-[11px] text-surface-500 dark:text-surface-400 leading-relaxed"
                >
                  <span className="text-emerald-400 flex-shrink-0 mt-0.5">
                    •
                  </span>
                  {tip}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Cultural etiquette */}
        {cultural_etiquette && cultural_etiquette.length > 0 && (
          <div className="pt-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-surface-600 dark:text-surface-400 mb-1.5">
              <Info size={11} className="text-blue-500" />
              Cultural Notes
            </div>
            <ul className="space-y-1">
              {cultural_etiquette.slice(0, 2).map((note, i) => (
                <li
                  key={i}
                  className="flex items-start gap-1.5 text-[11px] text-surface-500 dark:text-surface-400 leading-relaxed"
                >
                  <span className="text-blue-400 flex-shrink-0 mt-0.5">•</span>
                  {note}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Skip action */}
        {onSkip && (
          <div className="pt-2 border-t border-surface-100 dark:border-surface-700/60 flex justify-end">
            <button
              onClick={(e) => {
                e.stopPropagation();
                onSkip();
              }}
              className="inline-flex items-center gap-1.5 text-xs text-surface-400 hover:text-rose-500 dark:hover:text-rose-400 transition-colors py-1 px-2 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/20"
            >
              <SkipForward size={13} />
              Skip this place
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default PlaceCard;
