"""
Geo Service - Real location data using free, no-key-required APIs:
- Place search, geocoding, reverse geocoding: Nominatim (OpenStreetMap)
- Distance & routing: OSRM (Open Source Routing Machine) public demo server
- Nearby POI search: Overpass API (OpenStreetMap)
No Google Maps API key required anywhere in this file.
"""

import httpx
import asyncio
import math
from typing import Dict, Any, List, Optional, Tuple
from app.config import get_settings

settings = get_settings()

NOMINATIM_BASE = "https://nominatim.openstreetmap.org"
NOMINATIM_HEADERS = {
    "User-Agent": "TriPlanner/1.0 (travel planning app)",
    "Accept-Language": "en",
}
# OSRM public demo servers (no API key needed)
OSRM_DRIVE  = "http://router.project-osrm.org/route/v1/driving"
OSRM_CYCLE  = "http://router.project-osrm.org/route/v1/cycling"
OSRM_FOOT   = "http://router.project-osrm.org/route/v1/foot"
# Overpass API for nearby POI search (OpenStreetMap data)
OVERPASS_BASE = "https://overpass-api.de/api/interpreter"


class GeoService:
    """
    Service for real geographic data:
    - Distance & duration between two points (Distance Matrix API)
    - Route summary (Directions API)
    - Place search & details (Places API)
    - Geocoding (Geocoding API)
    """

    def __init__(self):
        # google_maps_api_key kept in settings for any future use,
        # but all geo methods now use free OSM/OSRM services.
        self.api_key = getattr(settings, "google_maps_api_key", "")
        self.timeout = httpx.Timeout(15.0)

    # ─────────────────────────────────────────────
    # Helpers
    # ─────────────────────────────────────────────

    @staticmethod
    def _haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
        """Straight-line distance in metres between two lat/lon points."""
        R = 6_371_000  # Earth radius in metres
        phi1, phi2 = math.radians(lat1), math.radians(lat2)
        dphi = math.radians(lat2 - lat1)
        dlam = math.radians(lon2 - lon1)
        a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2) ** 2
        return 2 * R * math.asin(math.sqrt(a))

    @staticmethod
    def _format_distance(meters: float) -> str:
        if meters < 1000:
            return f"{int(meters)} m"
        return f"{meters / 1000:.1f} km"

    @staticmethod
    def _format_duration(seconds: float) -> str:
        mins = int(seconds / 60)
        if mins < 60:
            return f"{mins} min"
        h, m = divmod(mins, 60)
        return f"{h} hr {m} min" if m else f"{h} hr"

    # ─────────────────────────────────────────────
    # Distance Matrix (OSRM — free, no key needed)
    # ─────────────────────────────────────────────

    async def _osrm_route(
        self,
        lon1: float, lat1: float,
        lon2: float, lat2: float,
        profile: str = "driving",
    ) -> Dict[str, Any]:
        """
        Call the OSRM public demo server for a single profile.
        Returns distance_meters and duration_seconds.
        """
        base = {"driving": OSRM_DRIVE, "cycling": OSRM_CYCLE, "foot": OSRM_FOOT}.get(profile, OSRM_DRIVE)
        url = f"{base}/{lon1},{lat1};{lon2},{lat2}"
        params = {"overview": "false", "geometries": "geojson"}

        async with httpx.AsyncClient(timeout=self.timeout, headers=NOMINATIM_HEADERS) as client:
            response = await client.get(url, params=params)
            response.raise_for_status()
            data = response.json()

        if data.get("code") != "Ok" or not data.get("routes"):
            raise ValueError(f"OSRM error for profile '{profile}': {data.get('code', 'unknown')}")

        route = data["routes"][0]
        return {
            "distance_meters": route["distance"],
            "duration_seconds": route["duration"],
        }

    async def get_distance_matrix(
        self,
        origin: str,
        destination: str,
        mode: str = "driving",
    ) -> Dict[str, Any]:
        """
        Returns real distance and travel time between origin and destination.
        Geocodes both places with Nominatim, then routes with OSRM.
        """
        orig_geo, dest_geo = await asyncio.gather(
            self.geocode(origin),
            self.geocode(destination),
        )
        if not orig_geo or not dest_geo:
            raise ValueError(f"Could not geocode origin or destination: '{origin}' → '{destination}'")

        profile_map = {"driving": "driving", "walking": "foot", "transit": "driving", "bicycling": "cycling"}
        osrm_profile = profile_map.get(mode, "driving")

        result = await self._osrm_route(
            orig_geo["lng"], orig_geo["lat"],
            dest_geo["lng"], dest_geo["lat"],
            osrm_profile,
        )

        dist_m = result["distance_meters"]
        dur_s  = result["duration_seconds"]

        return {
            "origin": orig_geo["formatted_address"],
            "destination": dest_geo["formatted_address"],
            "distance_meters": dist_m,
            "distance_text": self._format_distance(dist_m),
            "duration_seconds": dur_s,
            "duration_text": self._format_duration(dur_s),
            "mode": mode,
        }

    async def get_multi_mode_distances(
        self,
        origin: str,
        destination: str,
    ) -> Dict[str, Any]:
        """
        Fetch distance/duration for driving, transit, and walking in parallel
        and return a consolidated summary.
        Uses OSRM for driving/walking; transit is estimated from driving.
        """
        # Geocode once, reuse for all three OSRM calls
        orig_geo, dest_geo = await asyncio.gather(
            self.geocode(origin),
            self.geocode(destination),
        )

        if not orig_geo or not dest_geo:
            # Fallback: haversine straight-line estimate
            return self._fallback_distance_summary(origin, destination, None, None)

        lon1, lat1 = orig_geo["lng"], orig_geo["lat"]
        lon2, lat2 = dest_geo["lng"], dest_geo["lat"]

        drive_task = self._osrm_route(lon1, lat1, lon2, lat2, "driving")
        foot_task  = self._osrm_route(lon1, lat1, lon2, lat2, "foot")

        drive_result, foot_result = await asyncio.gather(drive_task, foot_task, return_exceptions=True)

        modes: Dict[str, Any] = {}

        # Driving
        if isinstance(drive_result, Exception):
            dist_m = self._haversine_meters(lat1, lon1, lat2, lon2) * 1.3
            dur_s  = dist_m / 13.9  # ~50 km/h
            modes["driving"] = {
                "distance_meters": dist_m,
                "distance_text": self._format_distance(dist_m),
                "duration_seconds": dur_s,
                "duration_text": self._format_duration(dur_s),
            }
        else:
            modes["driving"] = {
                "distance_meters": drive_result["distance_meters"],
                "distance_text": self._format_distance(drive_result["distance_meters"]),
                "duration_seconds": drive_result["duration_seconds"],
                "duration_text": self._format_duration(drive_result["duration_seconds"]),
            }

        # Transit — estimated as driving distance at ~40 km/h average
        drive_m = modes["driving"]["distance_meters"]
        transit_s = drive_m / 11.1
        modes["transit"] = {
            "distance_meters": drive_m,
            "distance_text": modes["driving"]["distance_text"],
            "duration_seconds": transit_s,
            "duration_text": self._format_duration(transit_s),
        }

        # Walking
        if isinstance(foot_result, Exception):
            walk_m = self._haversine_meters(lat1, lon1, lat2, lon2)
            walk_s = walk_m / 1.4  # ~5 km/h
            modes["walking"] = {
                "distance_meters": walk_m,
                "distance_text": self._format_distance(walk_m),
                "duration_seconds": walk_s,
                "duration_text": self._format_duration(walk_s),
            }
        else:
            modes["walking"] = {
                "distance_meters": foot_result["distance_meters"],
                "distance_text": self._format_distance(foot_result["distance_meters"]),
                "duration_seconds": foot_result["duration_seconds"],
                "duration_text": self._format_duration(foot_result["duration_seconds"]),
            }

        best = self._recommend_mode(modes)
        return {
            "origin": origin,
            "destination": destination,
            "origin_formatted": orig_geo["formatted_address"],
            "destination_formatted": dest_geo["formatted_address"],
            "modes": modes,
            "recommended_mode": best,
        }

    def _fallback_distance_summary(
        self, origin: str, destination: str,
        orig_geo: Optional[Dict], dest_geo: Optional[Dict]
    ) -> Dict[str, Any]:
        """Return a minimal summary when geocoding or routing fails."""
        modes = {
            "driving": {"distance_text": "N/A", "duration_text": "N/A", "distance_meters": 0, "duration_seconds": 0},
            "transit": {"distance_text": "N/A", "duration_text": "N/A", "distance_meters": 0, "duration_seconds": 0},
            "walking": {"distance_text": "N/A", "duration_text": "N/A", "distance_meters": 0, "duration_seconds": 0},
        }
        return {
            "origin": origin,
            "destination": destination,
            "origin_formatted": origin,
            "destination_formatted": destination,
            "modes": modes,
            "recommended_mode": {"mode": "driving", "reason": "Unable to calculate route", "distance_text": "N/A", "duration_text": "N/A"},
        }

    def _recommend_mode(self, modes: Dict[str, Any]) -> Dict[str, Any]:
        """Recommend the best travel mode based on distance and duration."""
        driving = modes.get("driving", {})
        transit = modes.get("transit", {})
        walking = modes.get("walking", {})

        dist_m = driving.get("distance_meters", 99999999)

        if dist_m < 1000:
            mode = "walking"
            reason = "Short distance – walking is fastest and free"
        elif dist_m < 5000:
            mode = "walking" if not walking.get("error") else "transit"
            reason = "Walkable distance – great for exploring the area"
        elif dist_m < 30000:
            mode = "transit"
            reason = "Public transit is efficient and cost-effective"
        else:
            mode = "driving"
            reason = "Long distance – driving or intercity transit recommended"

        chosen = modes.get(mode, {})
        return {
            "mode": mode,
            "reason": reason,
            "distance_text": chosen.get("distance_text", "N/A"),
            "duration_text": chosen.get("duration_text", "N/A"),
        }

    # ─────────────────────────────────────────────
    # Directions / Route Steps
    # ─────────────────────────────────────────────

    async def get_route_details(
        self,
        origin: str,
        destination: str,
        mode: str = "driving",
        waypoints: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        """
        Returns a simplified route summary using OSRM.
        Geocodes both ends with Nominatim, then routes with OSRM.
        """
        orig_geo, dest_geo = await asyncio.gather(
            self.geocode(origin),
            self.geocode(destination),
        )
        if not orig_geo or not dest_geo:
            raise ValueError(f"Could not geocode: '{origin}' or '{destination}'")

        profile_map = {"driving": "driving", "walking": "foot", "transit": "driving", "bicycling": "cycling"}
        osrm_profile = profile_map.get(mode, "driving")

        result = await self._osrm_route(
            orig_geo["lng"], orig_geo["lat"],
            dest_geo["lng"], dest_geo["lat"],
            osrm_profile,
        )

        return {
            "origin": orig_geo["formatted_address"],
            "destination": dest_geo["formatted_address"],
            "total_distance": self._format_distance(result["distance_meters"]),
            "total_duration": self._format_duration(result["duration_seconds"]),
            "distance_meters": result["distance_meters"],
            "duration_seconds": result["duration_seconds"],
            "steps": [],
            "overview_polyline": "",
            "warnings": [],
            "copyrights": "© OpenStreetMap contributors",
        }

    async def get_place_details(
        self,
        place_id: str,
    ) -> Dict[str, Any]:
        """
        Get details for a place by its OSM id using Nominatim lookup.
        """
        params = {
            "osm_id": place_id,
            "format": "json",
            "addressdetails": 1,
        }
        async with httpx.AsyncClient(timeout=self.timeout, headers=NOMINATIM_HEADERS) as client:
            response = await client.get(f"{NOMINATIM_BASE}/lookup", params=params)
            response.raise_for_status()
            data = response.json()

        if not data:
            raise ValueError(f"No place found for id: {place_id}")

        p = data[0] if isinstance(data, list) else data
        addr = p.get("address", {})
        return {
            "place_id": str(p.get("osm_id", place_id)),
            "name": p.get("display_name", "").split(",")[0],
            "address": p.get("display_name", ""),
            "location": {
                "lat": float(p.get("lat", 0)),
                "lng": float(p.get("lon", 0)),
            },
            "types": [p.get("type", ""), p.get("class", "")],
            "city": addr.get("city") or addr.get("town") or addr.get("village") or "",
            "country": addr.get("country", ""),
        }

    # ─────────────────────────────────────────────
    # Places Search (Overpass API / Nominatim — free)
    # ─────────────────────────────────────────────

    # Map Google Maps place_type strings → Overpass OSM tags
    _OVERPASS_TAG_MAP: Dict[str, str] = {
        "tourist_attraction": '["tourism"~"attraction|museum|viewpoint|artwork|gallery|theme_park|zoo"]',
        "restaurant":         '["amenity"="restaurant"]',
        "museum":             '["tourism"="museum"]',
        "park":               '["leisure"="park"]',
        "shopping_mall":      '["shop"="mall"]',
        "lodging":            '["tourism"~"hotel|hostel|guest_house"]',
        "cafe":               '["amenity"="cafe"]',
        "bar":                '["amenity"="bar"]',
        "amusement_park":     '["tourism"="theme_park"]',
        "spa":                '["leisure"="spa"]',
        "gym":                '["leisure"="fitness_centre"]',
        "zoo":                '["tourism"="zoo"]',
    }

    async def search_places_nearby(
        self,
        lat: float,
        lng: float,
        radius_meters: int = 5000,
        place_type: str = "tourist_attraction",
        keyword: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """
        Search for nearby places using the Overpass API (OpenStreetMap).
        Free — no API key required.
        """
        tag_filter = self._OVERPASS_TAG_MAP.get(place_type, '["tourism"~"attraction|museum|viewpoint"]')

        # If a keyword is given, add a name filter
        if keyword:
            tag_filter += f'["name"~"{keyword}",i]'

        overpass_query = f"""
[out:json][timeout:25];
(
  node{tag_filter}(around:{radius_meters},{lat},{lng});
  way{tag_filter}(around:{radius_meters},{lat},{lng});
);
out center 15;
"""
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(30.0), headers=NOMINATIM_HEADERS) as client:
                response = await client.post(OVERPASS_BASE, data={"data": overpass_query})
                response.raise_for_status()
                data = response.json()
        except Exception as e:
            # Overpass is non-critical — return empty list gracefully
            return []

        places = []
        for el in data.get("elements", []):
            tags = el.get("tags", {})
            name = tags.get("name") or tags.get("name:en")
            if not name:
                continue
            # Coordinates: nodes have lat/lon, ways have "center"
            if el["type"] == "node":
                plat, plng = el.get("lat", lat), el.get("lon", lng)
            else:
                center = el.get("center", {})
                plat, plng = center.get("lat", lat), center.get("lon", lng)

            places.append({
                "place_id": str(el.get("id", "")),
                "name": name,
                "vicinity": tags.get("addr:street", "") or tags.get("addr:city", ""),
                "types": [place_type],
                "rating": None,
                "user_ratings_total": 0,
                "price_level": None,
                "open_now": None,
                "location": {"lat": plat, "lng": plng},
                "photo_reference": None,
            })
            if len(places) >= 15:
                break

        return places



    async def text_search_places(
        self,
        query: str,
        region: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """
        Perform a free-text search for places using Nominatim (OpenStreetMap).
        Free — no API key required.
        """
        params: Dict[str, Any] = {
            "q": query,
            "format": "json",
            "limit": 6,
            "addressdetails": 1,
            "extratags": 1,
            "namedetails": 1,
        }
        if region:
            params["countrycodes"] = region.lower()

        async with httpx.AsyncClient(timeout=self.timeout, headers=NOMINATIM_HEADERS) as client:
            response = await client.get(f"{NOMINATIM_BASE}/search", params=params)
            response.raise_for_status()
            data = response.json()

        places = []
        for p in data:
            lat = float(p.get("lat", 0))
            lng = float(p.get("lon", 0))
            # Build a clean display name
            namedetails = p.get("namedetails", {})
            name = namedetails.get("name:en") or namedetails.get("name") or p.get("display_name", "").split(",")[0]
            address = p.get("display_name", "")
            places.append({
                "place_id": p.get("osm_id", ""),
                "name": name,
                "address": address,
                "types": [p.get("type", ""), p.get("class", "")],
                "rating": None,
                "user_ratings_total": 0,
                "price_level": None,
                "open_now": None,
                "location": {"lat": lat, "lng": lng},
            })

        return places

    # ─────────────────────────────────────────────
    # Geocoding
    # ─────────────────────────────────────────────

    async def geocode(self, address: str) -> Optional[Dict[str, Any]]:
        """
        Convert an address string into lat/lng coordinates using Nominatim.
        Free — no API key required.
        """
        params = {
            "q": address,
            "format": "json",
            "limit": 1,
            "addressdetails": 1,
        }

        async with httpx.AsyncClient(timeout=self.timeout, headers=NOMINATIM_HEADERS) as client:
            response = await client.get(f"{NOMINATIM_BASE}/search", params=params)
            response.raise_for_status()
            data = response.json()

        if not data:
            return None

        result = data[0]
        addr = result.get("address", {})
        return {
            "formatted_address": result.get("display_name", address),
            "lat": float(result["lat"]),
            "lng": float(result["lon"]),
            "place_id": str(result.get("osm_id", "")),
            "types": [result.get("type", ""), result.get("class", "")],
        }

    async def reverse_geocode(self, lat: float, lng: float) -> Optional[Dict[str, Any]]:
        """
        Convert lat/lng coordinates into a human-readable address using Nominatim.
        Free — no API key required.
        """
        params = {
            "lat": lat,
            "lon": lng,
            "format": "json",
            "addressdetails": 1,
        }

        async with httpx.AsyncClient(timeout=self.timeout, headers=NOMINATIM_HEADERS) as client:
            response = await client.get(f"{NOMINATIM_BASE}/reverse", params=params)
            response.raise_for_status()
            data = response.json()

        if "error" in data or not data.get("display_name"):
            return None

        addr = data.get("address", {})
        city = (
            addr.get("city")
            or addr.get("town")
            or addr.get("village")
            or addr.get("municipality")
            or ""
        )
        return {
            "formatted_address": data.get("display_name", ""),
            "city": city,
            "state": addr.get("state", ""),
            "country": addr.get("country", ""),
            "country_code": addr.get("country_code", "").upper(),
            "place_id": str(data.get("osm_id", "")),
        }

    # ─────────────────────────────────────────────
    # Trip Planning Helpers
    # ─────────────────────────────────────────────

    async def get_trip_route_summary(
        self,
        origin: str,
        destination: str,
        user_preferences: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """
        Generate a complete route summary for trip planning:
        - Distance & time for all travel modes
        - Recommended mode
        - Popular places at destination
        - Geocoded coordinates
        """
        prefs = user_preferences or {}

        # Parallel: distance matrix for all modes + geocode destination
        # get_multi_mode_distances already geocodes both ends internally,
        # so we can reuse the formatted addresses from its result.
        dist_summary_task = self.get_multi_mode_distances(origin, destination)
        dest_geo_task = self.geocode(destination)
        orig_geo_task = self.geocode(origin)

        dist_summary, dest_geo, orig_geo = await asyncio.gather(
            dist_summary_task, dest_geo_task, orig_geo_task, return_exceptions=True
        )

        # Handle failures gracefully
        if isinstance(dist_summary, Exception):
            dist_summary = self._fallback_distance_summary(origin, destination, None, None)
        if isinstance(dest_geo, Exception):
            dest_geo = None
        if isinstance(orig_geo, Exception):
            orig_geo = None

        # Fetch nearby tourist attractions at destination
        nearby_places: List[Dict[str, Any]] = []
        if dest_geo:
            interest_type_map = {
                "food": "restaurant",
                "culture": "museum",
                "shopping": "shopping_mall",
                "nature": "park",
                "adventure": "amusement_park",
                "history": "museum",
            }
            interests = prefs.get("interests", [])
            place_type = interest_type_map.get(interests[0], "tourist_attraction") if interests else "tourist_attraction"

            nearby_places = await self.search_places_nearby(
                lat=dest_geo["lat"],
                lng=dest_geo["lng"],
                radius_meters=10000,
                place_type=place_type,
            )

        dist_m = dist_summary.get("modes", {}).get("driving", {}).get("distance_meters", 0)

        if dist_m > 5_000_000:
            travel_budget_hint = "Long-haul flight likely – budget $300-$1000+ for transport"
        elif dist_m > 1_000_000:
            travel_budget_hint = "Domestic/regional flight or overnight train – budget $50-$300"
        elif dist_m > 100_000:
            travel_budget_hint = "Bus or train journey – budget $10-$80"
        else:
            travel_budget_hint = "Local travel – budget $2-$20"

        return {
            "origin": {
                "input": origin,
                "formatted": orig_geo.get("formatted_address", origin) if orig_geo else origin,
                "coordinates": {"lat": orig_geo["lat"], "lng": orig_geo["lng"]} if orig_geo else None,
            },
            "destination": {
                "input": destination,
                "formatted": dest_geo.get("formatted_address", destination) if dest_geo else destination,
                "coordinates": {"lat": dest_geo["lat"], "lng": dest_geo["lng"]} if dest_geo else None,
                "city": dest_geo.get("city", destination) if dest_geo else destination,
                "country": dest_geo.get("country", "") if dest_geo else "",
            },
            "travel_options": dist_summary["modes"],
            "recommended_mode": dist_summary["recommended_mode"],
            "travel_budget_hint": travel_budget_hint,
            "popular_places_at_destination": nearby_places[:8],
            "data_source": "OpenStreetMap / OSRM / Overpass API",
        }

    async def get_place_to_place_distance(
        self,
        place_a: Dict[str, Any],
        place_b: Dict[str, Any],
        mode: str = "walking",
    ) -> Dict[str, Any]:
        """
        Calculate walking/driving distance between two places that already
        have lat/lng coordinates (used for itinerary route optimization).
        """
        origin = f"{place_a['location']['lat']},{place_a['location']['lng']}"
        dest = f"{place_b['location']['lat']},{place_b['location']['lng']}"
        return await self.get_distance_matrix(origin, dest, mode)


# ─────────────────────────────────────────────
# Singleton factory
# ─────────────────────────────────────────────

_geo_service: Optional[GeoService] = None


def get_geo_service() -> GeoService:
    global _geo_service
    if _geo_service is None:
        _geo_service = GeoService()
    return _geo_service
