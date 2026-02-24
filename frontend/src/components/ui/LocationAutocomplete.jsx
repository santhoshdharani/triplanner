import { useState, useEffect, useRef, useCallback } from "react";
import { Loader2, MapPin, X } from "lucide-react";
import { geoApi } from "../../services/api";

/**
 * LocationAutocomplete
 * A fully self-contained location search input that fetches suggestions
 * from the backend GeoAPI (/api/geo/places/search) — no Google Maps JS SDK needed.
 *
 * Props:
 *  value         – controlled string value (the typed/selected text)
 *  onChange      – called with the raw string on every keystroke
 *  onSelect      – called with (name: string, coords: { lat, lng }) when user picks a suggestion
 *  placeholder   – input placeholder text
 *  icon          – Lucide icon component to show on the left
 *  iconClassName – Tailwind classes for the icon colour
 *  disabled      – disable the input
 *  className     – extra classes for the wrapper div
 */
export default function LocationAutocomplete({
  value = "",
  onChange,
  onSelect,
  placeholder = "Search for a place…",
  icon: Icon = MapPin,
  iconClassName = "text-primary-500",
  disabled = false,
  className = "",
}) {
  const [inputValue, setInputValue] = useState(value);
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [error, setError] = useState("");

  const debounceRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const ignoreNextFetch = useRef(false); // set true after user selects an option

  // Keep internal value in sync when parent changes value externally
  useEffect(() => {
    if (value !== inputValue) {
      setInputValue(value);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const fetchSuggestions = useCallback(async (query) => {
    if (!query || query.trim().length < 2) {
      setSuggestions([]);
      setIsOpen(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const result = await geoApi.searchPlaces(query.trim());
      if (result?.success && Array.isArray(result.data?.places)) {
        const places = result.data.places.slice(0, 6); // cap at 6 results
        setSuggestions(places);
        setIsOpen(places.length > 0);
        setActiveIndex(-1);
      } else {
        setSuggestions([]);
        setIsOpen(false);
      }
    } catch (err) {
      console.warn("[LocationAutocomplete] fetch error:", err);
      setSuggestions([]);
      setIsOpen(false);
      // Only show error if it's not a 503 degraded-mode warning
      if (err?.response?.status !== 503) {
        setError("Could not load suggestions. You can still type manually.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const handleInputChange = (e) => {
    const val = e.target.value;
    setInputValue(val);
    onChange?.(val);
    setError("");

    if (ignoreNextFetch.current) {
      ignoreNextFetch.current = false;
      return;
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      fetchSuggestions(val);
    }, 380);
  };

  const commitSelection = useCallback(
    async (place) => {
      const displayName = place.address || place.name;
      setInputValue(displayName);
      setSuggestions([]);
      setIsOpen(false);
      setActiveIndex(-1);
      ignoreNextFetch.current = true;

      onChange?.(displayName);

      // Place already carries coordinates from the text-search response
      if (place.location?.lat != null && place.location?.lng != null) {
        onSelect?.(displayName, { lat: place.location.lat, lng: place.location.lng });
        return;
      }

      // Fallback: geocode via backend if coordinates are missing
      try {
        const geo = await geoApi.geocode(displayName);
        if (geo?.success && geo.data?.lat != null) {
          onSelect?.(displayName, { lat: geo.data.lat, lng: geo.data.lng });
        } else {
          onSelect?.(displayName, null);
        }
      } catch {
        onSelect?.(displayName, null);
      }
    },
    [onChange, onSelect],
  );

  const handleKeyDown = (e) => {
    if (!isOpen || suggestions.length === 0) return;

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActiveIndex((i) => Math.min(i + 1, suggestions.length - 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActiveIndex((i) => Math.max(i - 1, 0));
        break;
      case "Enter":
        e.preventDefault();
        if (activeIndex >= 0 && activeIndex < suggestions.length) {
          commitSelection(suggestions[activeIndex]);
        }
        break;
      case "Escape":
        setIsOpen(false);
        setActiveIndex(-1);
        break;
      default:
        break;
    }
  };

  const handleClear = () => {
    setInputValue("");
    setSuggestions([]);
    setIsOpen(false);
    setError("");
    onChange?.("");
    inputRef.current?.focus();
  };

  // Scroll active item into view inside dropdown
  useEffect(() => {
    if (activeIndex >= 0 && listRef.current) {
      const item = listRef.current.children[activeIndex];
      item?.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex]);

  // Cleanup debounce on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  return (
    <div className={`relative ${className}`}>
      {/* Input row */}
      <div className="relative">
        {Icon && (
          <Icon
            size={18}
            className={`absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none ${iconClassName}`}
          />
        )}

        <input
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if (suggestions.length > 0) setIsOpen(true);
          }}
          onBlur={() => {
            // Delay so mousedown on a suggestion fires first
            setTimeout(() => {
              setIsOpen(false);
              setActiveIndex(-1);
            }, 180);
          }}
          disabled={disabled}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          className={`input-field pl-11 w-full pr-10 ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          role="combobox"
        />

        {/* Right adornment: spinner or clear button */}
        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center">
          {loading ? (
            <Loader2 size={15} className="animate-spin text-surface-400" />
          ) : inputValue ? (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault(); // prevent input blur before clear fires
                handleClear();
              }}
              className="text-surface-400 hover:text-surface-600 dark:hover:text-surface-300 transition-colors"
              aria-label="Clear"
            >
              <X size={15} />
            </button>
          ) : null}
        </div>
      </div>

      {/* Inline error hint */}
      {error && (
        <p className="mt-1 text-xs text-amber-500 dark:text-amber-400 flex items-center gap-1">
          <span>⚠</span> {error}
        </p>
      )}

      {/* Dropdown */}
      {isOpen && suggestions.length > 0 && (
        <ul
          ref={listRef}
          role="listbox"
          className="absolute z-50 w-full mt-1.5 bg-white dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl shadow-xl overflow-hidden max-h-64 overflow-y-auto"
        >
          {suggestions.map((place, index) => {
            const isActive = index === activeIndex;
            return (
              <li
                key={place.place_id || index}
                role="option"
                aria-selected={isActive}
                onMouseDown={(e) => {
                  e.preventDefault(); // keep focus on input
                  commitSelection(place);
                }}
                onMouseEnter={() => setActiveIndex(index)}
                className={`flex items-start gap-3 px-4 py-3 cursor-pointer transition-colors text-left
                  ${
                    isActive
                      ? "bg-primary-50 dark:bg-primary-500/10"
                      : "hover:bg-surface-50 dark:hover:bg-surface-700/50"
                  }`}
              >
                {/* Pin icon */}
                <MapPin
                  size={15}
                  className="mt-0.5 shrink-0 text-primary-400 dark:text-primary-500"
                />

                <div className="min-w-0">
                  <p className="text-sm font-medium text-surface-900 dark:text-surface-100 truncate">
                    {place.name}
                  </p>
                  {place.address && place.address !== place.name && (
                    <p className="text-xs text-surface-400 dark:text-surface-500 truncate mt-0.5">
                      {place.address}
                    </p>
                  )}
                </div>

                {/* Rating badge */}
                {place.rating != null && (
                  <span className="ml-auto shrink-0 text-xs font-medium text-amber-500 dark:text-amber-400 flex items-center gap-0.5">
                    ★ {place.rating.toFixed(1)}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
