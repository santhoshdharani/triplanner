"""
MCP (Model Context Protocol) Service
Implements real tool definitions that Claude uses instead of hallucinating data.

Tools provided:
  - search_places          : Google Maps Places API – real nearby places
  - get_distance           : Google Maps Distance Matrix – real distances
  - get_exchange_rate      : ExchangeRate-API – live currency conversion
  - get_weather            : Open-Meteo (free, no key) – real weather
  - geocode_location       : Google Maps Geocoding – address to coordinates
  - get_place_details      : Google Maps Place Details – real venue info

Claude calls these tools via Anthropic's tool_use feature.
The ToolExecutor maps each tool name to the real implementation.
"""

from __future__ import annotations

import json
import asyncio
import logging
from typing import Any, Dict, List, Optional

import httpx

from app.config import get_settings

settings = get_settings()
logger = logging.getLogger(__name__)

GOOGLE_MAPS_BASE = "https://maps.googleapis.com/maps/api"
EXCHANGE_RATE_BASE = "https://open.er-api.com/v6/latest"
OPEN_METEO_BASE = "https://api.open-meteo.com/v1/forecast"

HTTP_TIMEOUT = httpx.Timeout(15.0)

# ---------------------------------------------------------------------------
# Tool Definitions (sent to Claude in the `tools` parameter)
# ---------------------------------------------------------------------------

MCP_TOOLS: List[Dict[str, Any]] = [
    {
        "name": "search_places",
        "description": (
            "Search for real places near a location using Google Maps Places API. "
            "Returns actual venue names, ratings, addresses, and coordinates. "
            "Use this instead of guessing places."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "latitude": {
                    "type": "number",
                    "description": "Latitude of the search center",
                },
                "longitude": {
                    "type": "number",
                    "description": "Longitude of the search center",
                },
                "radius_meters": {
                    "type": "integer",
                    "description": "Search radius in meters (default 5000)",
                    "default": 5000,
                },
                "place_type": {
                    "type": "string",
                    "description": (
                        "Google Maps place type: tourist_attraction, restaurant, museum, "
                        "park, shopping_mall, lodging, cafe, bar, amusement_park, zoo, etc."
                    ),
                },
                "keyword": {
                    "type": "string",
                    "description": "Optional keyword to narrow results (e.g. 'street food', 'temple')",
                },
            },
            "required": ["latitude", "longitude", "place_type"],
        },
    },
    {
        "name": "get_distance",
        "description": (
            "Get the real driving/walking/transit distance and duration between two locations "
            "using Google Maps Distance Matrix API. Do NOT estimate distances yourself."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "origin": {
                    "type": "string",
                    "description": "Origin as address or 'lat,lng' string",
                },
                "destination": {
                    "type": "string",
                    "description": "Destination as address or 'lat,lng' string",
                },
                "mode": {
                    "type": "string",
                    "description": "Travel mode: driving, walking, bicycling, transit",
                    "enum": ["driving", "walking", "bicycling", "transit"],
                    "default": "walking",
                },
            },
            "required": ["origin", "destination"],
        },
    },
    {
        "name": "get_exchange_rate",
        "description": (
            "Get the live currency exchange rate between two currencies. "
            "Use this for all budget calculations – do NOT use hardcoded or guessed rates."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "from_currency": {
                    "type": "string",
                    "description": "Source currency ISO code, e.g. USD",
                },
                "to_currency": {
                    "type": "string",
                    "description": "Target currency ISO code, e.g. EUR",
                },
                "amount": {
                    "type": "number",
                    "description": "Amount to convert (default 1)",
                    "default": 1,
                },
            },
            "required": ["from_currency", "to_currency"],
        },
    },
    {
        "name": "get_weather",
        "description": (
            "Get the real 7-day weather forecast for a location using Open-Meteo (no key required). "
            "Use this for itinerary weather tips and backup plan suggestions."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "latitude": {
                    "type": "number",
                    "description": "Latitude of the location",
                },
                "longitude": {
                    "type": "number",
                    "description": "Longitude of the location",
                },
                "timezone": {
                    "type": "string",
                    "description": "IANA timezone string, e.g. Asia/Tokyo (default: auto)",
                    "default": "auto",
                },
            },
            "required": ["latitude", "longitude"],
        },
    },
    {
        "name": "geocode_location",
        "description": (
            "Convert a place name or address into latitude/longitude coordinates "
            "using Google Maps Geocoding API. Use before calling search_places or get_weather."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "address": {
                    "type": "string",
                    "description": "Place name or address to geocode, e.g. 'Eiffel Tower, Paris'",
                },
            },
            "required": ["address"],
        },
    },
    {
        "name": "get_place_details",
        "description": (
            "Get detailed information about a specific place using its Google Maps place_id. "
            "Returns opening hours, reviews, contact info, and website."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "place_id": {
                    "type": "string",
                    "description": "Google Maps place_id from a previous search_places call",
                },
            },
            "required": ["place_id"],
        },
    },
]


# ---------------------------------------------------------------------------
# Individual Tool Implementations
# ---------------------------------------------------------------------------

async def _tool_search_places(args: Dict[str, Any]) -> Dict[str, Any]:
    lat = args["latitude"]
    lng = args["longitude"]
    radius = args.get("radius_meters", 5000)
    place_type = args["place_type"]
    keyword = args.get("keyword")

    params: Dict[str, Any] = {
        "location": f"{lat},{lng}",
        "radius": radius,
        "type": place_type,
        "key": settings.google_maps_api_key,
    }
    if keyword:
        params["keyword"] = keyword

    async with httpx.AsyncClient(timeout=HTTP_TIMEOUT) as client:
        resp = await client.get(f"{GOOGLE_MAPS_BASE}/place/nearbysearch/json", params=params)
        resp.raise_for_status()
        data = resp.json()

    if data.get("status") not in ("OK", "ZERO_RESULTS"):
        return {
            "error": f"Places API returned status: {data.get('status')}",
            "message": data.get("error_message", ""),
        }

    places = []
    for p in data.get("results", [])[:10]:
        places.append({
            "place_id": p.get("place_id", ""),
            "name": p.get("name", ""),
            "vicinity": p.get("vicinity", ""),
            "types": p.get("types", [])[:3],
            "rating": p.get("rating"),
            "user_ratings_total": p.get("user_ratings_total", 0),
            "price_level": p.get("price_level"),
            "open_now": p.get("opening_hours", {}).get("open_now"),
            "latitude": p["geometry"]["location"]["lat"],
            "longitude": p["geometry"]["location"]["lng"],
        })

    return {
        "total_found": len(places),
        "places": places,
        "data_source": "Google Maps Places API (live)",
    }


async def _tool_get_distance(args: Dict[str, Any]) -> Dict[str, Any]:
    origin = args["origin"]
    destination = args["destination"]
    mode = args.get("mode", "walking")

    params = {
        "origins": origin,
        "destinations": destination,
        "mode": mode,
        "units": "metric",
        "key": settings.google_maps_api_key,
    }

    async with httpx.AsyncClient(timeout=HTTP_TIMEOUT) as client:
        resp = await client.get(f"{GOOGLE_MAPS_BASE}/distancematrix/json", params=params)
        resp.raise_for_status()
        data = resp.json()

    if data.get("status") != "OK":
        return {"error": f"Distance Matrix API error: {data.get('status')}"}

    element = data["rows"][0]["elements"][0]
    if element.get("status") != "OK":
        return {"error": f"Route not available: {element.get('status')}"}

    return {
        "origin": data["origin_addresses"][0],
        "destination": data["destination_addresses"][0],
        "distance_meters": element["distance"]["value"],
        "distance_text": element["distance"]["text"],
        "duration_seconds": element["duration"]["value"],
        "duration_text": element["duration"]["text"],
        "mode": mode,
        "data_source": "Google Maps Distance Matrix API (live)",
    }


async def _tool_get_exchange_rate(args: Dict[str, Any]) -> Dict[str, Any]:
    from_cur = args["from_currency"].upper()
    to_cur = args["to_currency"].upper()
    amount = float(args.get("amount", 1))

    url = f"{EXCHANGE_RATE_BASE}/{from_cur}"

    async with httpx.AsyncClient(timeout=HTTP_TIMEOUT) as client:
        resp = await client.get(url)
        resp.raise_for_status()
        data = resp.json()

    if data.get("result") != "success":
        return {"error": f"Exchange rate API error: {data.get('error-type', 'unknown')}"}

    rates = data.get("rates", {})
    if to_cur not in rates:
        return {"error": f"Currency {to_cur} not found in exchange rates"}

    rate = rates[to_cur]
    converted = round(amount * rate, 4)

    return {
        "from_currency": from_cur,
        "to_currency": to_cur,
        "rate": rate,
        "amount": amount,
        "converted_amount": converted,
        "last_updated": data.get("time_last_update_utc", ""),
        "data_source": "open.er-api.com (live)",
    }


async def _tool_get_weather(args: Dict[str, Any]) -> Dict[str, Any]:
    lat = args["latitude"]
    lng = args["longitude"]
    timezone = args.get("timezone", "auto")

    params = {
        "latitude": lat,
        "longitude": lng,
        "timezone": timezone,
        "daily": ",".join([
            "weathercode",
            "temperature_2m_max",
            "temperature_2m_min",
            "precipitation_sum",
            "windspeed_10m_max",
        ]),
        "current_weather": "true",
        "forecast_days": 7,
    }

    async with httpx.AsyncClient(timeout=HTTP_TIMEOUT) as client:
        resp = await client.get(OPEN_METEO_BASE, params=params)
        resp.raise_for_status()
        data = resp.json()

    wmo_codes = {
        0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast",
        45: "Foggy", 48: "Rime fog",
        51: "Light drizzle", 53: "Moderate drizzle", 55: "Dense drizzle",
        61: "Slight rain", 63: "Moderate rain", 65: "Heavy rain",
        71: "Slight snow", 73: "Moderate snow", 75: "Heavy snow",
        77: "Snow grains",
        80: "Slight showers", 81: "Moderate showers", 82: "Violent showers",
        85: "Slight snow showers", 86: "Heavy snow showers",
        95: "Thunderstorm", 96: "Thunderstorm with hail", 99: "Thunderstorm with heavy hail",
    }

    current = data.get("current_weather", {})
    daily = data.get("daily", {})
    dates = daily.get("time", [])

    forecast = []
    for i, date in enumerate(dates):
        code = daily.get("weathercode", [])[i] if i < len(daily.get("weathercode", [])) else 0
        forecast.append({
            "date": date,
            "condition": wmo_codes.get(code, "Unknown"),
            "temp_max_c": daily.get("temperature_2m_max", [])[i] if i < len(daily.get("temperature_2m_max", [])) else None,
            "temp_min_c": daily.get("temperature_2m_min", [])[i] if i < len(daily.get("temperature_2m_min", [])) else None,
            "precipitation_mm": daily.get("precipitation_sum", [])[i] if i < len(daily.get("precipitation_sum", [])) else None,
            "wind_kmh": daily.get("windspeed_10m_max", [])[i] if i < len(daily.get("windspeed_10m_max", [])) else None,
        })

    current_code = current.get("weathercode", 0)

    return {
        "current": {
            "temperature_c": current.get("temperature"),
            "wind_kmh": current.get("windspeed"),
            "condition": wmo_codes.get(current_code, "Unknown"),
            "is_day": bool(current.get("is_day", 1)),
        },
        "7_day_forecast": forecast,
        "timezone": data.get("timezone", timezone),
        "data_source": "Open-Meteo (live, no API key required)",
    }


async def _tool_geocode_location(args: Dict[str, Any]) -> Dict[str, Any]:
    address = args["address"]
    params = {"address": address, "key": settings.google_maps_api_key}

    async with httpx.AsyncClient(timeout=HTTP_TIMEOUT) as client:
        resp = await client.get(f"{GOOGLE_MAPS_BASE}/geocode/json", params=params)
        resp.raise_for_status()
        data = resp.json()

    if data.get("status") != "OK" or not data.get("results"):
        return {"error": f"Geocoding failed: {data.get('status')} for '{address}'"}

    result = data["results"][0]
    location = result["geometry"]["location"]
    components = {
        c["types"][0]: c["long_name"]
        for c in result.get("address_components", [])
        if c.get("types")
    }

    return {
        "formatted_address": result["formatted_address"],
        "latitude": location["lat"],
        "longitude": location["lng"],
        "place_id": result.get("place_id", ""),
        "city": components.get("locality", components.get("administrative_area_level_2", "")),
        "country": components.get("country", ""),
        "country_code": next(
            (c["short_name"] for c in result.get("address_components", []) if "country" in c.get("types", [])),
            "",
        ),
        "data_source": "Google Maps Geocoding API (live)",
    }


async def _tool_get_place_details(args: Dict[str, Any]) -> Dict[str, Any]:
    place_id = args["place_id"]
    params = {
        "place_id": place_id,
        "fields": (
            "name,formatted_address,geometry,rating,user_ratings_total,"
            "opening_hours,price_level,formatted_phone_number,website,"
            "reviews,types,url"
        ),
        "key": settings.google_maps_api_key,
    }

    async with httpx.AsyncClient(timeout=HTTP_TIMEOUT) as client:
        resp = await client.get(f"{GOOGLE_MAPS_BASE}/place/details/json", params=params)
        resp.raise_for_status()
        data = resp.json()

    if data.get("status") != "OK":
        return {"error": f"Place Details API error: {data.get('status')} for place_id={place_id}"}

    r = data["result"]
    hours = r.get("opening_hours", {})

    return {
        "name": r.get("name", ""),
        "address": r.get("formatted_address", ""),
        "latitude": r["geometry"]["location"]["lat"],
        "longitude": r["geometry"]["location"]["lng"],
        "rating": r.get("rating"),
        "total_ratings": r.get("user_ratings_total", 0),
        "price_level": r.get("price_level"),
        "phone": r.get("formatted_phone_number"),
        "website": r.get("website"),
        "google_maps_url": r.get("url"),
        "types": r.get("types", [])[:5],
        "open_now": hours.get("open_now"),
        "weekday_hours": hours.get("weekday_text", []),
        "top_reviews": [
            {
                "author": rv["author_name"],
                "rating": rv["rating"],
                "text": rv["text"][:200],
                "relative_time": rv.get("relative_time_description", ""),
            }
            for rv in r.get("reviews", [])[:3]
        ],
        "data_source": "Google Maps Place Details API (live)",
    }


# ---------------------------------------------------------------------------
# Tool Executor – routes tool_name -> implementation
# ---------------------------------------------------------------------------

TOOL_REGISTRY: Dict[str, Any] = {
    "search_places": _tool_search_places,
    "get_distance": _tool_get_distance,
    "get_exchange_rate": _tool_get_exchange_rate,
    "get_weather": _tool_get_weather,
    "geocode_location": _tool_geocode_location,
    "get_place_details": _tool_get_place_details,
}


class MCPToolExecutor:
    """
    Executes MCP tool calls returned by Claude and builds the
    tool_result messages to feed back into the conversation.
    """

    async def execute(self, tool_name: str, tool_input: Dict[str, Any]) -> Dict[str, Any]:
        """Run a single tool and return its result dict."""
        handler = TOOL_REGISTRY.get(tool_name)
        if handler is None:
            return {"error": f"Unknown tool: {tool_name}"}
        try:
            result = await handler(tool_input)
            logger.info(f"MCP tool '{tool_name}' executed successfully")
            return result
        except Exception as exc:
            logger.error(f"MCP tool '{tool_name}' failed: {exc}")
            return {"error": str(exc)}

    async def execute_all(
        self, tool_uses: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        """
        Execute multiple tool calls in parallel and return a list of
        tool_result blocks ready to be sent back to Claude.

        tool_uses: list of dicts with keys 'id', 'name', 'input'
        """
        tasks = [self.execute(tu["name"], tu["input"]) for tu in tool_uses]
        results = await asyncio.gather(*tasks, return_exceptions=True)

        tool_results = []
        for tu, result in zip(tool_uses, results):
            if isinstance(result, Exception):
                content = json.dumps({"error": str(result)})
                is_error = True
            else:
                content = json.dumps(result)
                is_error = False

            tool_results.append({
                "type": "tool_result",
                "tool_use_id": tu["id"],
                "content": content,
                "is_error": is_error,
            })

        return tool_results


# ---------------------------------------------------------------------------
# Singleton factory
# ---------------------------------------------------------------------------

_mcp_executor: Optional[MCPToolExecutor] = None


def get_mcp_executor() -> MCPToolExecutor:
    global _mcp_executor
    if _mcp_executor is None:
        _mcp_executor = MCPToolExecutor()
    return _mcp_executor
