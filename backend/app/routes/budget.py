"""
Budget API Routes
Uses live exchange rates from open.er-api.com (no stale/hardcoded rates).
All costs are returned in USD, user's preferred currency, and local destination currency.

Endpoints:
- POST /api/budget/estimate          : Estimate trip cost with live currency conversion
- GET  /api/budget/exchange-rate     : Live exchange rate between two currencies
- POST /api/budget/recalculate       : Recalculate remaining budget from expenses
- GET  /api/budget/currencies        : List all supported currencies
- GET  /api/budget/destination-currency/{destination} : Get the local currency for a destination
- POST /api/budget/ai-estimate       : AI-powered budget estimate using MCP real data (Claude only)
"""

from fastapi import APIRouter, HTTPException, Query
from typing import Dict, Any, Optional, List
from pydantic import BaseModel, Field

from app.services.budget_service import get_budget_service, FALLBACK_EXCHANGE_RATES, DESTINATION_CURRENCY_MAP
from app.utils.logging import logger

router = APIRouter(prefix="/api/budget", tags=["budget"])


# ─────────────────────────────────────────────────────────────
# Request Models
# ─────────────────────────────────────────────────────────────

class BudgetEstimateRequest(BaseModel):
    destination: str = Field(..., description="Destination city or country")
    duration: int = Field(..., ge=1, le=90, description="Trip duration in days")
    budget_mode: str = Field("moderate", description="Budget tier: budget | moderate | luxury")
    travelers: int = Field(1, ge=1, le=20, description="Number of travelers")
    user_currency: str = Field("USD", description="User's preferred currency ISO code (e.g. EUR, INR, GBP)")


class RecalculateRequest(BaseModel):
    current_budget: float = Field(..., gt=0, description="Total planned budget")
    expenses: List[Dict[str, Any]] = Field(
        ...,
        description=(
            "List of expense objects. Each must have 'amount' (number) "
            "and optionally 'category' (string) and 'description' (string)."
        ),
    )


class AiBudgetRequest(BaseModel):
    destination: str
    duration: int = Field(..., ge=1, le=90)
    budget_mode: str = "moderate"
    travelers: int = Field(1, ge=1)
    user_currency: str = "USD"
    daily_budget_usd: Optional[float] = None


# ─────────────────────────────────────────────────────────────
# Routes
# ─────────────────────────────────────────────────────────────

@router.post("/estimate")
async def estimate_budget(request: BudgetEstimateRequest):
    """
    Estimate the total cost of a trip with live currency conversion.

    Returns costs in:
    - USD (baseline)
    - User's preferred currency (live exchange rate)
    - Local destination currency (live exchange rate)

    Exchange rates are fetched live from open.er-api.com.
    Falls back to curated static rates only if the API is unreachable.
    """
    try:
        service = get_budget_service()
        estimate = await service.estimate_trip_cost(
            destination=request.destination,
            duration=request.duration,
            budget_mode=request.budget_mode,
            travelers=request.travelers,
            user_currency=request.user_currency.upper(),
        )
        return {"success": True, "data": estimate}
    except Exception as exc:
        logger.error(f"Budget estimate error: {exc}")
        raise HTTPException(status_code=500, detail=f"Budget estimation failed: {str(exc)}")


@router.get("/exchange-rate")
async def get_exchange_rate(
    from_currency: str = Query(..., description="Source currency ISO code, e.g. USD"),
    to_currency: str = Query(..., description="Target currency ISO code, e.g. EUR"),
    amount: float = Query(1.0, gt=0, description="Amount to convert"),
):
    """
    Get the live exchange rate between two currencies and convert an amount.

    Data source: open.er-api.com (live, updated every 24 hours).
    Falls back to curated static rates only when the live API is unreachable.
    """
    try:
        service = get_budget_service()
        result = await service.get_exchange_rate(
            from_currency=from_currency.upper(),
            to_currency=to_currency.upper(),
            amount=amount,
        )
        return {"success": True, "data": result}
    except Exception as exc:
        logger.error(f"Exchange rate error: {exc}")
        raise HTTPException(status_code=500, detail=f"Exchange rate fetch failed: {str(exc)}")


@router.post("/recalculate")
async def recalculate_budget(request: RecalculateRequest):
    """
    Recalculate the remaining budget based on actual expenses logged by the user.

    Returns:
    - Total budget vs total spent
    - Remaining amount
    - Status: on_track | caution | warning | over_budget
    - Per-category spending breakdown
    """
    try:
        service = get_budget_service()
        result = service.recalculate_budget(
            current_budget=request.current_budget,
            expenses=request.expenses,
        )
        return {"success": True, "data": result}
    except Exception as exc:
        logger.error(f"Budget recalculate error: {exc}")
        raise HTTPException(status_code=500, detail=f"Budget recalculation failed: {str(exc)}")


@router.get("/currencies")
async def list_supported_currencies():
    """
    Return all currency codes and their current exchange rates relative to USD.
    Rates are fetched live from open.er-api.com.
    """
    try:
        service = get_budget_service()
        rates = await service.fetch_live_rates("USD")

        currencies = []
        for code, rate in sorted(rates.items()):
            currencies.append({
                "code": code,
                "rate_from_usd": rate,
                "is_common": code in (
                    "USD", "EUR", "GBP", "JPY", "AUD", "CAD", "CHF",
                    "CNY", "INR", "SGD", "THB", "MYR", "IDR", "KRW",
                    "HKD", "AED", "TRY", "MXN", "BRL", "ZAR", "NZD",
                    "SEK", "NOK", "DKK", "PLN", "PHP", "LKR", "NPR",
                    "QAR", "KWD", "BHD", "OMR", "SAR", "PKR", "BDT",
                ),
            })

        return {
            "success": True,
            "data": {
                "base": "USD",
                "total_currencies": len(currencies),
                "currencies": currencies,
                "data_source": "open.er-api.com (live)",
            },
        }
    except Exception as exc:
        logger.error(f"Currency list error: {exc}")
        raise HTTPException(status_code=500, detail=f"Failed to fetch currencies: {str(exc)}")


@router.get("/destination-currency/{destination}")
async def get_destination_currency(destination: str):
    """
    Return the local currency code and symbol for a destination city or country.
    Also returns the current USD → local currency exchange rate (live).

    Useful for showing prices in the destination's native currency on the
    itinerary and budget views.
    """
    try:
        service = get_budget_service()
        currency_info = service.get_destination_currency(destination)
        local_code = currency_info["code"]

        # Fetch live rate
        rate_info = await service.get_exchange_rate("USD", local_code, 1.0)

        return {
            "success": True,
            "data": {
                "destination": destination,
                "local_currency_code": local_code,
                "local_currency_symbol": currency_info["symbol"],
                "usd_to_local_rate": rate_info["rate"],
                "rate_source": rate_info["source"],
                "rate_live": rate_info["live"],
                "example": {
                    "usd_amount": 100,
                    "local_amount": round(100 * rate_info["rate"], 2),
                    "display": f"$100 USD = {currency_info['symbol']}{round(100 * rate_info['rate'], 2)} {local_code}",
                },
            },
        }
    except Exception as exc:
        logger.error(f"Destination currency error for '{destination}': {exc}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to get destination currency: {str(exc)}",
        )


@router.get("/supported-destinations")
async def list_budget_supported_destinations():
    """
    Return the list of destinations with pre-configured daily cost estimates.
    For destinations not on this list, a sensible default is used.
    """
    from app.services.budget_service import CITY_COSTS

    destinations = []
    for city_key in sorted(CITY_COSTS.keys()):
        if city_key == "default":
            continue
        costs = CITY_COSTS[city_key]
        currency_info = get_budget_service().get_destination_currency(city_key)
        destinations.append({
            "city": city_key.title(),
            "daily_costs_usd": {
                "budget": costs.get("budget"),
                "moderate": costs.get("moderate"),
                "luxury": costs.get("luxury"),
            },
            "local_currency": currency_info["code"],
            "local_currency_symbol": currency_info["symbol"],
        })

    return {
        "success": True,
        "data": {
            "total": len(destinations),
            "destinations": destinations,
            "note": (
                "For destinations not listed, a global average of "
                "$50 (budget) / $120 (moderate) / $300 (luxury) per day is used."
            ),
        },
    }


@router.post("/ai-estimate")
async def ai_budget_estimate(request: AiBudgetRequest):
    """
    Generate an AI-powered budget estimate using Claude's MCP tool_use.

    Claude will:
    1. Call geocode_location to confirm the destination exists
    2. Call get_exchange_rate to get live currency conversion
    3. Return a detailed, grounded budget breakdown in both USD
       and the user's preferred currency

    NOTE: This endpoint requires ANTHROPIC_API_KEY to be configured.
    Falls back to the standard estimate if Claude is not available.
    """
    try:
        from app.services.claude_service import get_claude_service
        service = get_claude_service()

        # Only ClaudeService has get_budget_with_real_rates
        if hasattr(service, "get_budget_with_real_rates"):
            result = await service.get_budget_with_real_rates(
                destination=request.destination,
                duration=request.duration,
                budget_mode=request.budget_mode,
                travelers=request.travelers,
                user_currency=request.user_currency.upper(),
                daily_budget_usd=request.daily_budget_usd,
            )
            return {"success": True, "data": result, "source": "claude_mcp"}

        # Fallback to standard estimate
        budget_service = get_budget_service()
        estimate = await budget_service.estimate_trip_cost(
            destination=request.destination,
            duration=request.duration,
            budget_mode=request.budget_mode,
            travelers=request.travelers,
            user_currency=request.user_currency.upper(),
        )
        return {"success": True, "data": estimate, "source": "standard_estimate"}

    except Exception as exc:
        logger.error(f"AI budget estimate error: {exc}")
        # Final fallback – return a basic estimate rather than an error
        try:
            budget_service = get_budget_service()
            estimate = await budget_service.estimate_trip_cost(
                destination=request.destination,
                duration=request.duration,
                budget_mode=request.budget_mode,
                travelers=request.travelers,
                user_currency=request.user_currency.upper(),
            )
            return {
                "success": True,
                "data": estimate,
                "source": "standard_estimate_fallback",
                "warning": "AI estimation unavailable; standard estimate used.",
            }
        except Exception as inner_exc:
            raise HTTPException(
                status_code=500,
                detail=f"Budget estimation failed: {str(inner_exc)}",
            )
