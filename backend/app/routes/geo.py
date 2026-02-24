"""
Geo API Routes - Real geographic data via Google Maps APIs
All data comes from live Google Maps API calls (no hallucination).

Endpoints:
- GET  /api/geo/distance          : Distance & duration between two points
- GET  /api/geo/route             : Detailed route steps between two points
- GET  /api/geo/trip-summary      : Full route summary for trip planning (from → to)
- GET  /api/geo/places/nearby     : Real nearby places via Places API
- GET  /api/geo/places/search     : Free-text place search
- GET  /api/geo/places/{place_id} : Detailed info for a specific place
- GET  /api/geo/geocode           : Address → lat/lng
- GET  /api/geo/reverse-geocode   : lat/lng → address
"""

from fastapi import APIRouter, HTTPException, Query
from typing import Optional, List
from app.services.geo_service import get_geo_service
from app.utils.logging import logger

router = APIRouter(prefix="/api/geo", tags=["geo"])


# ─────────────────────────────────────────────────────────────
# Distance Matrix
# ─────────────────────────────────────────────────────────────

@router.get("/distance")
async def get_distance(
    origin: str = Query(..., description="Origin as place name, address, or 'lat,lng'"),
    destination: str = Query(..., description="Destination as place name, address, or 'lat,lng'"),
    mode: str = Query("driving", description="Travel mode: driving | walking | bicycling | transit"),
):
    """
    Get the real distance and travel time between two locations using
    Google Maps Distance Matrix API.
    Returns distance in km/m and duration in minutes/hours.
    """
    try:
        geo = get_geo_service()
        result = await geo.get_distance_matrix(origin, destination, mode)
        return {
            "success": True,
            "data": result,
            "data_source": "Google Maps Distance Matrix API",
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Distance API error: {e}")
        raise HTTPException(status_code=500, detail=f"Distance calculation failed: {str(e)}")


@router.get("/distance/multi-mode")
async def get_multi_mode_distance(
    origin: str = Query(..., description="Origin as place name, address, or 'lat,lng'"),
    destination: str = Query(..., description="Destination as place name, address, or 'lat,lng'"),
):
    """
    Get distance and duration for all travel modes (driving, transit, walking)
    in a single call, with a recommended mode suggestion.
    """
    try:
        geo = get_geo_service()
        result = await geo.get_multi_mode_distances(origin, destination)
        return {
            "success": True,
            "data": result,
            "data_source": "Google Maps Distance Matrix API",
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Multi-mode distance error: {e}")
        raise HTTPException(status_code=500, detail=f"Distance calculation failed: {str(e)}")


# ─────────────────────────────────────────────────────────────
# Directions / Route Steps
# ─────────────────────────────────────────────────────────────

@router.get("/route")
async def get_route(
    origin: str = Query(..., description="Starting point"),
    destination: str = Query(..., description="Ending point"),
    mode: str = Query("driving", description="Travel mode: driving | walking | bicycling | transit"),
    waypoints: Optional[str] = Query(None, description="Comma-separated intermediate stops"),
):
    """
    Get turn-by-turn directions and route details between two locations
    using the Google Maps Directions API.
    """
    try:
        geo = get_geo_service()
        wp_list: Optional[List[str]] = (
            [w.strip() for w in waypoints.split(",") if w.strip()]
            if waypoints
            else None
        )
        result = await geo.get_route_details(origin, destination, mode, wp_list)
        return {
            "success": True,
            "data": result,
            "data_source": "Google Maps Directions API",
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Route API error: {e}")
        raise HTTPException(status_code=500, detail=f"Route calculation failed: {str(e)}")


# ─────────────────────────────────────────────────────────────
# Trip Route Summary (From → To with full planning context)
# ─────────────────────────────────────────────────────────────

@router.get("/trip-summary")
async def get_trip_route_summary(
    origin: str = Query(..., description="Traveler's current location or departure city"),
    destination: str = Query(..., description="Trip destination city"),
    interests: Optional[str] = Query(
        None,
        description="Comma-separated interests for place recommendations: food,culture,nature,adventure,shopping",
    ),
):
    """
    Generate a complete route summary for trip planning:
    - Real distance and travel time (all modes)
    - Recommended travel mode with reasoning
    - Popular real places at the destination (from Google Places)
    - Geocoded coordinates for both origin and destination
    - Transport budget hint based on distance

    This is the main endpoint used by the PlanGenerator to show the
    origin → destination route before generating an itinerary.
    """
    try:
        geo = get_geo_service()
        prefs = {}
        if interests:
            prefs["interests"] = [i.strip() for i in interests.split(",") if i.strip()]

        result = await geo.get_trip_route_summary(origin, destination, prefs)
        return {
            "success": True,
            "data": result,
            "data_source": "Google Maps APIs (Distance Matrix + Places + Geocoding)",
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Trip summary error: {e}")
        raise HTTPException(
            status_code=500,
            detail=f"Trip summary generation failed: {str(e)}",
        )


# ─────────────────────────────────────────────────────────────
# Places Search
# ─────────────────────────────────────────────────────────────

@router.get("/places/nearby")
async def get_nearby_places(
    lat: float = Query(..., description="Latitude of search center"),
    lng: float = Query(..., description="Longitude of search center"),
    radius: int = Query(5000, ge=100, le=50000, description="Search radius in meters"),
    place_type: str = Query(
        "tourist_attraction",
        description=(
            "Google Maps place type: tourist_attraction | restaurant | museum | "
            "park | shopping_mall | lodging | cafe | bar | amusement_park | spa | gym | zoo"
        ),
    ),
    keyword: Optional[str] = Query(None, description="Optional keyword to narrow results"),
):
    """
    Find real nearby places using Google Maps Places API (Nearby Search).
    Returns actual venue names, ratings, coordinates, and opening status.
    """
    try:
        geo = get_geo_service()
        places = await geo.search_places_nearby(lat, lng, radius, place_type, keyword)
        return {
            "success": True,
            "data": {
                "center": {"lat": lat, "lng": lng},
                "radius_meters": radius,
                "place_type": place_type,
                "total_found": len(places),
                "places": places,
            },
            "data_source": "Google Maps Places API (Nearby Search)",
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Nearby places error: {e}")
        raise HTTPException(status_code=500, detail=f"Places search failed: {str(e)}")


@router.get("/places/search")
async def search_places(
    query: str = Query(..., description="Free-text search, e.g. 'ramen in Tokyo'"),
    region: Optional[str] = Query(None, description="Region/country code to bias results (e.g. JP, FR)"),
):
    """
    Search for real places by text query using Google Maps Text Search API.
    """
    try:
        geo = get_geo_service()
        places = await geo.text_search_places(query, region)
        return {
            "success": True,
            "data": {
                "query": query,
                "total_found": len(places),
                "places": places,
            },
            "data_source": "Google Maps Places API (Text Search)",
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Place text search error: {e}")
        raise HTTPException(status_code=500, detail=f"Place search failed: {str(e)}")


@router.get("/places/{place_id}")
async def get_place_details(place_id: str):
    """
    Get detailed information for a specific place by its Google Maps place_id.
    Returns hours, phone, website, reviews, and exact coordinates.
    """
    try:
        geo = get_geo_service()
        details = await geo.get_place_details(place_id)
        return {
            "success": True,
            "data": details,
            "data_source": "Google Maps Place Details API",
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Place details error (place_id={place_id}): {e}")
        raise HTTPException(status_code=500, detail=f"Place details fetch failed: {str(e)}")


# ─────────────────────────────────────────────────────────────
# Geocoding
# ─────────────────────────────────────────────────────────────

@router.get("/geocode")
async def geocode_address(
    address: str = Query(..., description="Address or place name to geocode"),
):
    """
    Convert a place name or address into lat/lng coordinates using
    Google Maps Geocoding API.
    """
    try:
        geo = get_geo_service()
        result = await geo.geocode(address)
        if not result:
            raise HTTPException(
                status_code=404,
                detail=f"No geocoding result found for: {address}",
            )
        return {
            "success": True,
            "data": result,
            "data_source": "Google Maps Geocoding API",
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Geocode error: {e}")
        raise HTTPException(status_code=500, detail=f"Geocoding failed: {str(e)}")


@router.get("/reverse-geocode")
async def reverse_geocode(
    lat: float = Query(..., description="Latitude"),
    lng: float = Query(..., description="Longitude"),
):
    """
    Convert latitude/longitude coordinates into a human-readable address
    using Google Maps Geocoding API.
    """
    try:
        geo = get_geo_service()
        result = await geo.reverse_geocode(lat, lng)
        if not result:
            raise HTTPException(
                status_code=404,
                detail=f"No result found for coordinates: {lat},{lng}",
            )
        return {
            "success": True,
            "data": result,
            "data_source": "Google Maps Geocoding API",
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Reverse geocode error: {e}")
        raise HTTPException(status_code=500, detail=f"Reverse geocoding failed: {str(e)}")
