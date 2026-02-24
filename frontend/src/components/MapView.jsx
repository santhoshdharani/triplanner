// MapView Component - Dynamic multi-day route visualization
// Uses AdvancedMarkerElement (replaces deprecated google.maps.Marker)
import React, { useState, useCallback, useEffect, useRef } from "react";
import {
  GoogleMap,
  useJsApiLoader,
  Polyline,
  InfoWindow,
} from "@react-google-maps/api";
import {
  MapPin,
  Navigation,
  Clock,
  CreditCard,
  Star,
  WifiOff,
  AlertTriangle,
  CreditCard as BillingIcon,
} from "lucide-react";

import { mapLocationsCache } from "../services/mapCache";

const containerStyle = { width: "100%", height: "100%" };
const defaultCenter = { lat: 48.8566, lng: 2.3522 };

const mapOptions = {
  disableDefaultUI: false,
  zoomControl: true,
  streetViewControl: false,
  mapTypeControl: false,
  fullscreenControl: true,
  // mapId is required for AdvancedMarkerElement
  mapId: import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID",
  styles: [
    {
      featureType: "poi",
      elementType: "labels",
      stylers: [{ visibility: "off" }],
    },
  ],
};

const dayColors = [
  "#ef4444", // Red (Day 1)
  "#f59e0b", // Amber (Day 2)
  "#10b981", // Emerald (Day 3)
  "#3b82f6", // Blue (Day 4)
  "#8b5cf6", // Violet (Day 5)
  "#ec4899", // Pink (Day 6)
  "#06b6d4", // Cyan (Day 7)
];

// ── AdvancedMarker helper ────────────────────────────────────────────────────
// @react-google-maps/api does not yet expose AdvancedMarkerElement as a
// component, so we manage the markers imperatively via a React ref + useEffect.
function useAdvancedMarkers({
  map,
  places,
  allDays,
  selectedDay,
  onPlaceSelect,
  setSelectedPlace,
}) {
  const markersRef = useRef([]);

  const clearMarkers = useCallback(() => {
    markersRef.current.forEach((m) => {
      if (m.marker) m.marker.map = null;
    });
    markersRef.current = [];
  }, []);

  const buildPinElement = useCallback((label, color) => {
    // PinElement gives the same look as the old Marker icon
    const { PinElement } = window.google.maps.marker;
    const pin = new PinElement({
      glyph: label,
      glyphColor: "#ffffff",
      background: color,
      borderColor: "#ffffff",
    });
    return pin.element;
  }, []);

  useEffect(() => {
    if (!map) return;
    if (!window.google?.maps?.marker?.AdvancedMarkerElement) return;

    clearMarkers();

    const { AdvancedMarkerElement } = window.google.maps.marker;

    const createMarkersForDay = (dayPlaces, dayIndex, color) => {
      dayPlaces.forEach((place, idx) => {
        const pos = place.coordinates || place.location;
        if (!pos) return;

        const pinEl = buildPinElement(String(idx + 1), color);

        const marker = new AdvancedMarkerElement({
          map,
          position: pos,
          content: pinEl,
          title: place.name || "",
        });

        marker.addListener("click", () => {
          setSelectedPlace({ ...place, dayIndex });
          onPlaceSelect?.(place);
        });

        markersRef.current.push({ marker, place, dayIndex });
      });
    };

    if (places.length > 0) {
      createMarkersForDay(
        places,
        selectedDay,
        dayColors[selectedDay % dayColors.length],
      );
    } else {
      allDays.forEach((day, idx) => {
        createMarkersForDay(
          day.places || [],
          idx,
          dayColors[idx % dayColors.length],
        );
      });
    }

    return () => clearMarkers();
  }, [
    map,
    places,
    allDays,
    selectedDay,
    onPlaceSelect,
    setSelectedPlace,
    clearMarkers,
    buildPinElement,
  ]);
}

function MapView({
  places = [],
  center,
  onPlaceSelect,
  selectedDay,
  allDays = [],
  isOnline = true,
}) {
  const [map, setMap] = useState(null);
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [showOfflineMessage, setShowOfflineMessage] = useState(false);
  const [billingError, setBillingError] = useState(false);
  const mapRef = useRef(null);

  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "",
    // Load the marker library for AdvancedMarkerElement
    libraries: ["marker"],
  });

  // Listen for Google Maps billing / auth failure
  useEffect(() => {
    const handleAuthFailure = () => setBillingError(true);
    window.addEventListener("gmAuthFailure", handleAuthFailure);
    return () => window.removeEventListener("gmAuthFailure", handleAuthFailure);
  }, []);

  // Check if we're offline and if we have cached data
  useEffect(() => {
    const checkOfflineStatus = async () => {
      if (!isOnline) {
        const destination =
          center?.destination ||
          places[0]?.destination ||
          allDays[0]?.destination;
        if (destination) {
          const cachedLocation =
            await mapLocationsCache.getLocation(destination);
          if (cachedLocation) {
            setShowOfflineMessage(true);
            setTimeout(() => setShowOfflineMessage(false), 3000);
          }
        }
      }
    };
    checkOfflineStatus();
  }, [isOnline, center, places, allDays]);

  // Fit bounds when places change
  useEffect(() => {
    if (map && (places.length > 0 || allDays.length > 0)) {
      const bounds = new window.google.maps.LatLngBounds();
      let hasPoints = false;

      if (places.length > 0) {
        places.forEach((place) => {
          if (place.coordinates) {
            bounds.extend(place.coordinates);
            hasPoints = true;
          } else if (place.location) {
            bounds.extend(place.location);
            hasPoints = true;
          }
        });
      } else if (allDays.length > 0) {
        allDays.forEach((day) => {
          day.places?.forEach((place) => {
            if (place.coordinates) {
              bounds.extend(place.coordinates);
              hasPoints = true;
            }
          });
        });
      }

      if (hasPoints) {
        map.fitBounds(bounds, { padding: 50 });
      } else if (center) {
        map.panTo(center);
        map.setZoom(13);
      }
    }
  }, [map, places, allDays, center]);

  const onLoad = useCallback((mapInstance) => {
    setMap(mapInstance);
    mapRef.current = mapInstance;
  }, []);

  const onUnmount = useCallback(() => {
    setMap(null);
    mapRef.current = null;
  }, []);

  // Render AdvancedMarkers imperatively
  useAdvancedMarkers({
    map,
    places,
    allDays,
    selectedDay,
    onPlaceSelect,
    setSelectedPlace,
  });

  const renderDayRoute = (dayPlaces, dayIndex, color) => {
    const path = dayPlaces
      .filter((p) => p.coordinates || p.location)
      .map((p) => p.coordinates || p.location);

    if (path.length < 2) return null;

    return (
      <Polyline
        key={`route-${dayIndex}`}
        path={path}
        options={{
          strokeColor: color,
          strokeOpacity: 0.8,
          strokeWeight: 4,
          icons: [
            {
              icon: {
                path: window.google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
                scale: 2,
                strokeColor: color,
              },
              offset: "50%",
              repeat: "100px",
            },
          ],
        }}
      />
    );
  };

  // ── Billing error state ──────────────────────────────────────────────────
  if (billingError) {
    return (
      <div className="w-full h-full bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 flex items-center justify-center rounded-xl p-6">
        <div className="text-center">
          <div className="w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center mx-auto mb-3">
            <BillingIcon size={24} className="text-amber-600" />
          </div>
          <p className="font-semibold text-amber-800 dark:text-amber-300 mb-1">
            Maps Billing Not Enabled
          </p>
          <p className="text-sm text-amber-600 dark:text-amber-400 max-w-xs">
            Enable billing for the Maps JavaScript API in your{" "}
            <a
              href="https://console.cloud.google.com/billing"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-medium"
            >
              Google Cloud Console
            </a>{" "}
            to show the map.
          </p>
        </div>
      </div>
    );
  }

  // ── Load error state ─────────────────────────────────────────────────────
  if (loadError && isOnline) {
    return (
      <div className="w-full h-full bg-surface-100 flex items-center justify-center rounded-xl relative">
        <div className="text-center text-surface-500">
          <MapPin size={48} className="mx-auto mb-2 opacity-50" />
          <p>Unable to load map</p>
          <p className="text-sm">Check API key configuration</p>
        </div>
      </div>
    );
  }

  // ── Loading state ────────────────────────────────────────────────────────
  if (!isLoaded && isOnline) {
    return (
      <div className="w-full h-full bg-surface-100 flex items-center justify-center rounded-xl animate-pulse relative">
        <div className="text-center text-surface-400">
          <MapPin size={48} className="mx-auto mb-2 opacity-50" />
          <p>Loading map...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full rounded-xl overflow-hidden shadow-lg relative">
      {!isOnline && (
        <div className="absolute top-4 left-4 z-10 bg-yellow-500 text-white px-3 py-2 rounded-lg flex items-center gap-2 text-sm shadow-lg">
          <WifiOff size={16} />
          Offline Mode
        </div>
      )}

      {showOfflineMessage && (
        <div className="absolute top-16 left-4 z-10 bg-blue-500 text-white px-3 py-2 rounded-lg flex items-center gap-2 text-sm shadow-lg animate-fadeIn">
          <AlertTriangle size={16} />
          Showing cached map data
        </div>
      )}

      <GoogleMap
        mapContainerStyle={containerStyle}
        center={center || defaultCenter}
        zoom={13}
        onLoad={onLoad}
        onUnmount={onUnmount}
        options={mapOptions}
      >
        {/* Polylines (routes) – markers are rendered imperatively via useAdvancedMarkers */}
        {places.length > 0
          ? renderDayRoute(
              places,
              selectedDay,
              dayColors[selectedDay % dayColors.length],
            )
          : allDays.map((day, idx) =>
              renderDayRoute(
                day.places || [],
                idx,
                dayColors[idx % dayColors.length],
              ),
            )}

        {/* Info Window */}
        {selectedPlace && (
          <InfoWindow
            position={selectedPlace.coordinates || selectedPlace.location}
            onCloseClick={() => setSelectedPlace(null)}
          >
            <div className="p-1 max-w-[200px]">
              <h3 className="font-semibold text-sm mb-1">
                {selectedPlace.name}
              </h3>
              <p className="text-xs text-gray-600 mb-2 line-clamp-2">
                {selectedPlace.description}
              </p>

              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-xs text-gray-500">
                  <Clock size={12} />
                  <span>{selectedPlace.recommended_time || "1-2 hours"}</span>
                </div>
                {selectedPlace.cost_estimate > 0 && (
                  <div className="flex items-center gap-1.5 text-xs text-gray-500">
                    <CreditCard size={12} />
                    <span>${selectedPlace.cost_estimate} est.</span>
                  </div>
                )}
                {selectedPlace.rating && (
                  <div className="flex items-center gap-1.5 text-xs text-amber-500 font-medium">
                    <Star size={12} fill="currentColor" />
                    <span>{selectedPlace.rating}</span>
                  </div>
                )}
              </div>

              <button
                onClick={() => {
                  if (isOnline) {
                    window.open(
                      `https://www.google.com/maps/dir/?api=1&destination=${selectedPlace.name}&destination_place_id=${selectedPlace.place_id}`,
                      "_blank",
                    );
                  } else {
                    alert(
                      "Directions unavailable offline. Connect to internet for navigation.",
                    );
                  }
                }}
                className="mt-2 w-full flex items-center justify-center gap-1 px-2 py-1.5 bg-blue-500 text-white text-xs font-medium rounded-lg hover:bg-blue-600 transition-colors disabled:opacity-50"
                disabled={!isOnline}
              >
                <Navigation size={12} /> {isOnline ? "Directions" : "Offline"}
              </button>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>

      {/* Legend overlay for multi-day view */}
      {places.length === 0 && allDays.length > 0 && (
        <div className="absolute top-4 left-4 bg-white/90 backdrop-blur-sm p-3 rounded-lg shadow-md max-h-[50%] overflow-y-auto">
          <h4 className="text-xs font-bold text-gray-700 mb-2">
            Itinerary Route
          </h4>
          <div className="space-y-2">
            {allDays.map((day, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <div
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: dayColors[idx % dayColors.length] }}
                />
                <span className="text-xs text-gray-600">
                  Day {day.day_number}: {day.theme}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default MapView;
