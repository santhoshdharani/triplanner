// DayCard.jsx — Enhanced expandable day card with time-period timeline
// Groups places into Morning / Afternoon / Evening / Night sections,
// shows insider tips and local tips, and keeps all existing props working.
import React, { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  MapPin,
  Clock,
  DollarSign,
  Footprints,
  Sunrise,
  Sun,
  Sunset,
  Moon,
  Lightbulb,
  Navigation,
  Bus,
  Car,
  Train,
  Ship,
  Bike,
  Zap,
  CloudRain,
  Star,
  Users,
} from "lucide-react";
import PlaceCard from "./PlaceCard";

// ── Time-period configuration ────────────────────────────────────────────────

const TIME_PERIODS = [
  {
    id: "morning",
    label: "Morning",
    timeRange: "06:00 – 12:00",
    Icon: Sunrise,
    headerBg: "bg-amber-50 dark:bg-amber-950/30",
    headerBorder: "border-amber-200 dark:border-amber-800/60",
    iconBg: "bg-amber-100 dark:bg-amber-900/50",
    iconColor: "text-amber-600 dark:text-amber-400",
    dotColor: "bg-amber-400",
    labelColor: "text-amber-700 dark:text-amber-300",
    connectorColor: "bg-amber-200 dark:bg-amber-800/60",
  },
  {
    id: "afternoon",
    label: "Afternoon",
    timeRange: "12:00 – 17:00",
    Icon: Sun,
    headerBg: "bg-sky-50 dark:bg-sky-950/30",
    headerBorder: "border-sky-200 dark:border-sky-800/60",
    iconBg: "bg-sky-100 dark:bg-sky-900/50",
    iconColor: "text-sky-600 dark:text-sky-400",
    dotColor: "bg-sky-400",
    labelColor: "text-sky-700 dark:text-sky-300",
    connectorColor: "bg-sky-200 dark:bg-sky-800/60",
  },
  {
    id: "evening",
    label: "Evening",
    timeRange: "17:00 – 21:00",
    Icon: Sunset,
    headerBg: "bg-purple-50 dark:bg-purple-950/30",
    headerBorder: "border-purple-200 dark:border-purple-800/60",
    iconBg: "bg-purple-100 dark:bg-purple-900/50",
    iconColor: "text-purple-600 dark:text-purple-400",
    dotColor: "bg-purple-400",
    labelColor: "text-purple-700 dark:text-purple-300",
    connectorColor: "bg-purple-200 dark:bg-purple-800/60",
  },
  {
    id: "night",
    label: "Night",
    timeRange: "21:00 – late",
    Icon: Moon,
    headerBg: "bg-indigo-50 dark:bg-indigo-950/30",
    headerBorder: "border-indigo-200 dark:border-indigo-800/60",
    iconBg: "bg-indigo-100 dark:bg-indigo-900/50",
    iconColor: "text-indigo-600 dark:text-indigo-400",
    dotColor: "bg-indigo-500",
    labelColor: "text-indigo-700 dark:text-indigo-300",
    connectorColor: "bg-indigo-200 dark:bg-indigo-800/60",
  },
];

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Infer a time_period from the place's explicit field or its recommended_time */
function inferTimePeriod(place) {
  if (
    place.time_period &&
    ["morning", "afternoon", "evening", "night"].includes(place.time_period)
  ) {
    return place.time_period;
  }
  const timeStr = place.recommended_time || place.recommended_time_start || "";
  const match = timeStr.match(/^(\d{1,2}):/);
  if (match) {
    const hour = parseInt(match[1], 10);
    if (hour >= 5 && hour < 12) return "morning";
    if (hour >= 12 && hour < 17) return "afternoon";
    if (hour >= 17 && hour < 21) return "evening";
    return "night";
  }
  // Fallback based on category
  const cat = (place.category || "").toLowerCase();
  if (["adventure", "nature", "sports"].some((c) => cat.includes(c)))
    return "morning";
  if (["nightlife", "music"].some((c) => cat.includes(c))) return "night";
  if (["relaxation", "food"].some((c) => cat.includes(c))) return "evening";
  return "afternoon";
}

/** Transport icon selector */
function TransportIcon({ mode, size = 14 }) {
  const m = (mode || "").toLowerCase();
  if (m.includes("walk") || m.includes("foot"))
    return <Footprints size={size} />;
  if (m.includes("bus") || m.includes("transit")) return <Bus size={size} />;
  if (m.includes("taxi") || m.includes("car") || m.includes("grab"))
    return <Car size={size} />;
  if (m.includes("metro") || m.includes("train") || m.includes("subway"))
    return <Train size={size} />;
  if (m.includes("ferry") || m.includes("boat") || m.includes("ship"))
    return <Ship size={size} />;
  if (m.includes("bike") || m.includes("cycl")) return <Bike size={size} />;
  return <Navigation size={size} />;
}

/** Energy badge */
function EnergyBadge({ level }) {
  const map = {
    low: {
      label: "Easy day",
      color:
        "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
    },
    medium: {
      label: "Moderate",
      color:
        "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
    },
    high: {
      label: "Active day",
      color: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
    },
  };
  const cfg = map[level] || map.medium;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${cfg.color}`}
    >
      <Zap size={10} />
      {cfg.label}
    </span>
  );
}

// ── Transport connector shown between places ──────────────────────────────────

function TransportConnector({ transport }) {
  if (!transport) return null;
  return (
    <div className="flex items-center gap-2 py-2 px-3 mx-4 my-1 rounded-lg bg-surface-50 dark:bg-surface-800/50 border border-dashed border-surface-200 dark:border-surface-700">
      <div className="flex items-center gap-1.5 text-surface-400 dark:text-surface-500 text-xs">
        <TransportIcon mode={transport.mode} size={13} />
        <span className="capitalize font-medium text-surface-500 dark:text-surface-400">
          {transport.mode || "travel"}
        </span>
      </div>
      {transport.duration && (
        <span className="text-xs text-surface-400">
          ·&nbsp;{transport.duration} min
        </span>
      )}
      {transport.distance && (
        <span className="text-xs text-surface-400">
          ·&nbsp;{transport.distance}
        </span>
      )}
      {transport.cost > 0 && (
        <span className="text-xs text-surface-400">
          ·&nbsp;${transport.cost}
        </span>
      )}
      {transport.notes && (
        <span
          className="text-xs text-surface-400 italic truncate max-w-[120px]"
          title={transport.notes}
        >
          — {transport.notes}
        </span>
      )}
    </div>
  );
}

// ── Time-period section ───────────────────────────────────────────────────────

function TimePeriodSection({ period, places, onPlaceSkip, onPlaceSelect }) {
  const [collapsed, setCollapsed] = useState(false);
  const cfg = TIME_PERIODS.find((p) => p.id === period.id);
  if (!cfg || places.length === 0) return null;

  const {
    Icon,
    headerBg,
    headerBorder,
    iconBg,
    iconColor,
    dotColor,
    labelColor,
    connectorColor,
  } = cfg;

  return (
    <div className="mb-4">
      {/* Period header */}
      <button
        onClick={() => setCollapsed((v) => !v)}
        className={`w-full flex items-center justify-between px-4 py-2.5 rounded-xl border ${headerBg} ${headerBorder} transition-colors mb-2`}
      >
        <div className="flex items-center gap-2.5">
          <div
            className={`w-7 h-7 rounded-lg flex items-center justify-center ${iconBg}`}
          >
            <Icon size={15} className={iconColor} />
          </div>
          <div className="flex items-start flex-col">
            <span
              className={`text-sm font-semibold leading-none ${labelColor}`}
            >
              {cfg.label}
            </span>
            <span className="text-[10px] text-surface-400 dark:text-surface-500 mt-0.5">
              {cfg.timeRange}
            </span>
          </div>
          <span className="ml-1 text-xs text-surface-400 dark:text-surface-500">
            {places.length} {places.length === 1 ? "place" : "places"}
          </span>
        </div>
        <div className={`text-surface-400 dark:text-surface-500`}>
          {collapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </div>
      </button>

      {/* Places within this period */}
      {!collapsed && (
        <div
          className="relative ml-3 pl-4 border-l-2 space-y-0.5"
          style={{ borderColor: `var(--tw-${dotColor})` }}
        >
          {/* Use an inline style as a fallback for the dynamic border colour */}
          <div
            className={`absolute left-0 top-0 bottom-0 w-0.5 ${connectorColor}`}
            style={{ left: "-1px" }}
          />
          {places.map((place, idx) => (
            <div key={place.id || idx} className="relative">
              {/* Timeline dot */}
              <div
                className={`absolute -left-[1.35rem] top-5 w-3 h-3 rounded-full border-2 border-white dark:border-surface-900 ${dotColor}`}
              />

              <PlaceCard
                place={place}
                onSkip={() => onPlaceSkip?.(place.id)}
                onSelect={() => onPlaceSelect?.(place)}
              />

              {/* Transport connector to next place */}
              {idx < places.length - 1 && place.transport_to_next && (
                <TransportConnector transport={place.transport_to_next} />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Insider / Local tips panel ────────────────────────────────────────────────

function TipsPanel({ title, icon: Icon, tips, colorClasses }) {
  if (!tips || tips.length === 0) return null;
  const { bg, border, iconBg, iconColor, titleColor, bulletColor, textColor } =
    colorClasses;
  return (
    <div className={`rounded-xl border p-4 ${bg} ${border}`}>
      <div className="flex items-center gap-2 mb-3">
        <div
          className={`w-7 h-7 rounded-lg flex items-center justify-center ${iconBg}`}
        >
          <Icon size={14} className={iconColor} />
        </div>
        <span className={`text-sm font-semibold ${titleColor}`}>{title}</span>
      </div>
      <ul className="space-y-2">
        {tips.map((tip, i) => (
          <li key={i} className="flex items-start gap-2">
            <span
              className={`mt-1 w-1.5 h-1.5 rounded-full flex-shrink-0 ${bulletColor}`}
            />
            <span className={`text-xs leading-relaxed ${textColor}`}>
              {tip}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── Main DayCard ──────────────────────────────────────────────────────────────

function DayCard({ day, onPlaceSkip, onPlaceSelect }) {
  const [isExpanded, setIsExpanded] = useState(false);

  const {
    day_number,
    date,
    theme,
    places = [],
    total_walking_distance,
    total_cost,
    energy_level,
    weather_backup,
    insider_tips,
    local_tips,
  } = day;

  // Group places by time period
  const grouped = { morning: [], afternoon: [], evening: [], night: [] };
  places.forEach((place) => {
    const period = inferTimePeriod(place);
    grouped[period].push(place);
  });

  const hasInsiderTips = insider_tips && insider_tips.length > 0;
  const hasLocalTips = local_tips && local_tips.length > 0;

  return (
    <div className="bg-white dark:bg-surface-900 rounded-2xl shadow-sm border border-surface-200 dark:border-surface-700 overflow-hidden mb-4 transition-shadow hover:shadow-md">
      {/* ── Card header ────────────────────────────────────────────────────── */}
      <button
        className="w-full text-left px-5 py-4 hover:bg-surface-50 dark:hover:bg-surface-800/50 transition-colors"
        onClick={() => setIsExpanded((v) => !v)}
      >
        <div className="flex items-center justify-between gap-3">
          {/* Left: day number + theme */}
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary-500 to-accent-500 text-white flex flex-col items-center justify-center flex-shrink-0 shadow-md shadow-primary-500/20">
              <span className="text-[10px] font-medium opacity-80 leading-none">
                Day
              </span>
              <span className="text-lg font-bold leading-tight">
                {day_number}
              </span>
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-base text-surface-900 dark:text-surface-100 truncate">
                {theme}
              </h3>
              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                <span className="text-xs text-surface-400 dark:text-surface-500">
                  {places.length} {places.length === 1 ? "place" : "places"}
                </span>
                {date && (
                  <span className="text-xs text-surface-400 dark:text-surface-500">
                    · {date}
                  </span>
                )}
                <EnergyBadge level={energy_level} />
              </div>
            </div>
          </div>

          {/* Right: stats + chevron */}
          <div className="flex items-center gap-4 flex-shrink-0">
            <div className="hidden sm:flex items-center gap-3 text-sm text-surface-500 dark:text-surface-400">
              <div className="flex items-center gap-1">
                <Footprints size={14} className="text-primary-400" />
                <span>{total_walking_distance?.toFixed(1) ?? 0} km</span>
              </div>
              <div className="flex items-center gap-1">
                <DollarSign size={14} className="text-emerald-500" />
                <span>${total_cost?.toFixed(0) ?? 0}</span>
              </div>
            </div>
            <div className="text-surface-400 dark:text-surface-500">
              {isExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
            </div>
          </div>
        </div>

        {/* Mobile stats row */}
        <div className="flex sm:hidden items-center gap-4 mt-3 text-xs text-surface-500 dark:text-surface-400">
          <div className="flex items-center gap-1">
            <Footprints size={12} className="text-primary-400" />
            <span>{total_walking_distance?.toFixed(1) ?? 0} km walking</span>
          </div>
          <div className="flex items-center gap-1">
            <DollarSign size={12} className="text-emerald-500" />
            <span>${total_cost?.toFixed(0) ?? 0} est.</span>
          </div>
        </div>
      </button>

      {/* ── Expanded body ──────────────────────────────────────────────────── */}
      {isExpanded && (
        <div className="border-t border-surface-100 dark:border-surface-700/60">
          <div className="p-5 space-y-2">
            {/* Time-period sections */}
            {TIME_PERIODS.map((period) => (
              <TimePeriodSection
                key={period.id}
                period={period}
                places={grouped[period.id]}
                onPlaceSkip={onPlaceSkip}
                onPlaceSelect={onPlaceSelect}
              />
            ))}

            {/* Fallback: places that didn't get a period (shouldn't happen) */}
            {places.length > 0 &&
              TIME_PERIODS.every((p) => grouped[p.id].length === 0) && (
                <div className="space-y-3">
                  {places.map((place, idx) => (
                    <PlaceCard
                      key={place.id || idx}
                      place={place}
                      onSkip={() => onPlaceSkip?.(place.id)}
                      onSelect={() => onPlaceSelect?.(place)}
                    />
                  ))}
                </div>
              )}

            {/* ── Insider tips ──────────────────────────────────────────── */}
            {hasInsiderTips && (
              <TipsPanel
                title="Insider Tips"
                icon={Lightbulb}
                tips={insider_tips}
                colorClasses={{
                  bg: "bg-amber-50 dark:bg-amber-950/20",
                  border: "border-amber-200 dark:border-amber-800/50",
                  iconBg: "bg-amber-100 dark:bg-amber-900/50",
                  iconColor: "text-amber-600 dark:text-amber-400",
                  titleColor: "text-amber-800 dark:text-amber-300",
                  bulletColor: "bg-amber-400",
                  textColor: "text-amber-700 dark:text-amber-400",
                }}
              />
            )}

            {/* ── Local tips ────────────────────────────────────────────── */}
            {hasLocalTips && (
              <TipsPanel
                title="Local Tips"
                icon={Users}
                tips={local_tips}
                colorClasses={{
                  bg: "bg-teal-50 dark:bg-teal-950/20",
                  border: "border-teal-200 dark:border-teal-800/50",
                  iconBg: "bg-teal-100 dark:bg-teal-900/50",
                  iconColor: "text-teal-600 dark:text-teal-400",
                  titleColor: "text-teal-800 dark:text-teal-300",
                  bulletColor: "bg-teal-400",
                  textColor: "text-teal-700 dark:text-teal-400",
                }}
              />
            )}

            {/* ── Weather backup ────────────────────────────────────────── */}
            {weather_backup && (
              <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800/50">
                <CloudRain
                  size={16}
                  className="text-blue-500 flex-shrink-0 mt-0.5"
                />
                <div>
                  <p className="text-xs font-semibold text-blue-700 dark:text-blue-300 mb-0.5">
                    Rainy day alternative
                  </p>
                  <p className="text-xs text-blue-600 dark:text-blue-400 leading-relaxed">
                    {weather_backup}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default DayCard;
