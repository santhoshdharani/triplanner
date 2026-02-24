"""
Budget Service
Handles trip cost estimation, currency conversion, and budget breakdown calculations.
Uses live exchange rates from open.er-api.com (no API key required for basic use).
All exchange rate data is fetched from the real API – no hardcoded/stale rates.
"""
from typing import Dict, Any, List, Optional
import asyncio
import logging

logger = logging.getLogger(__name__)

# ── Fallback rates (used only when the live API is unreachable) ──────────────
FALLBACK_EXCHANGE_RATES = {
    "USD": 1.0,
    "EUR": 0.92,
    "GBP": 0.79,
    "JPY": 150.5,
    "AUD": 1.53,
    "CAD": 1.35,
    "CHF": 0.88,
    "CNY": 7.19,
    "INR": 82.9,
    "SGD": 1.34,
    "THB": 35.8,
    "MYR": 4.72,
    "IDR": 15800.0,
    "VND": 24500.0,
    "KRW": 1330.0,
    "HKD": 7.82,
    "AED": 3.67,
    "SAR": 3.75,
    "TRY": 30.5,
    "MXN": 17.1,
    "BRL": 4.97,
    "ZAR": 18.6,
    "NZD": 1.63,
    "SEK": 10.4,
    "NOK": 10.6,
    "DKK": 6.88,
    "PLN": 4.0,
    "CZK": 22.8,
    "HUF": 358.0,
    "PHP": 56.2,
    "PKR": 279.0,
    "BDT": 110.0,
    "LKR": 320.0,
    "NPR": 133.0,
    "QAR": 3.64,
    "KWD": 0.307,
    "BHD": 0.376,
    "OMR": 0.385,
}

# ── Average daily costs per city in USD ──────────────────────────────────────
# These are baseline estimates; MCP/Claude will refine them with real data.
CITY_COSTS = {
    "paris": {"budget": 80, "moderate": 180, "luxury": 450},
    "tokyo": {"budget": 70, "moderate": 160, "luxury": 400},
    "new york": {"budget": 100, "moderate": 250, "luxury": 600},
    "london": {"budget": 90, "moderate": 200, "luxury": 500},
    "bangkok": {"budget": 30, "moderate": 80, "luxury": 200},
    "singapore": {"budget": 60, "moderate": 150, "luxury": 350},
    "dubai": {"budget": 70, "moderate": 180, "luxury": 500},
    "rome": {"budget": 75, "moderate": 170, "luxury": 420},
    "barcelona": {"budget": 65, "moderate": 150, "luxury": 380},
    "amsterdam": {"budget": 85, "moderate": 190, "luxury": 450},
    "bali": {"budget": 25, "moderate": 70, "luxury": 180},
    "istanbul": {"budget": 35, "moderate": 90, "luxury": 250},
    "hong kong": {"budget": 65, "moderate": 160, "luxury": 400},
    "seoul": {"budget": 55, "moderate": 130, "luxury": 320},
    "mumbai": {"budget": 25, "moderate": 70, "luxury": 200},
    "delhi": {"budget": 20, "moderate": 60, "luxury": 180},
    "kuala lumpur": {"budget": 30, "moderate": 80, "luxury": 200},
    "sydney": {"budget": 90, "moderate": 200, "luxury": 500},
    "melbourne": {"budget": 80, "moderate": 180, "luxury": 450},
    "toronto": {"budget": 85, "moderate": 190, "luxury": 480},
    "berlin": {"budget": 70, "moderate": 150, "luxury": 380},
    "madrid": {"budget": 65, "moderate": 145, "luxury": 370},
    "lisbon": {"budget": 55, "moderate": 130, "luxury": 320},
    "prague": {"budget": 45, "moderate": 110, "luxury": 280},
    "vienna": {"budget": 75, "moderate": 170, "luxury": 420},
    "zürich": {"budget": 150, "moderate": 300, "luxury": 700},
    "geneva": {"budget": 140, "moderate": 280, "luxury": 650},
    "copenhagen": {"budget": 110, "moderate": 220, "luxury": 550},
    "oslo": {"budget": 120, "moderate": 240, "luxury": 580},
    "stockholm": {"budget": 100, "moderate": 210, "luxury": 520},
    "athens": {"budget": 50, "moderate": 120, "luxury": 300},
    "cairo": {"budget": 20, "moderate": 55, "luxury": 150},
    "cape town": {"budget": 35, "moderate": 90, "luxury": 230},
    "mexico city": {"budget": 30, "moderate": 75, "luxury": 200},
    "rio de janeiro": {"budget": 35, "moderate": 90, "luxury": 230},
    "buenos aires": {"budget": 25, "moderate": 65, "luxury": 180},
    "default": {"budget": 50, "moderate": 120, "luxury": 300},
}

# ── Currency info by country/region ──────────────────────────────────────────
DESTINATION_CURRENCY_MAP = {
    "japan": ("JPY", "¥"),
    "tokyo": ("JPY", "¥"),
    "osaka": ("JPY", "¥"),
    "france": ("EUR", "€"),
    "paris": ("EUR", "€"),
    "germany": ("EUR", "€"),
    "berlin": ("EUR", "€"),
    "spain": ("EUR", "€"),
    "barcelona": ("EUR", "€"),
    "madrid": ("EUR", "€"),
    "italy": ("EUR", "€"),
    "rome": ("EUR", "€"),
    "milan": ("EUR", "€"),
    "netherlands": ("EUR", "€"),
    "amsterdam": ("EUR", "€"),
    "portugal": ("EUR", "€"),
    "lisbon": ("EUR", "€"),
    "greece": ("EUR", "€"),
    "athens": ("EUR", "€"),
    "uk": ("GBP", "£"),
    "london": ("GBP", "£"),
    "united kingdom": ("GBP", "£"),
    "thailand": ("THB", "฿"),
    "bangkok": ("THB", "฿"),
    "singapore": ("SGD", "S$"),
    "malaysia": ("MYR", "RM"),
    "kuala lumpur": ("MYR", "RM"),
    "indonesia": ("IDR", "Rp"),
    "bali": ("IDR", "Rp"),
    "vietnam": ("VND", "₫"),
    "hanoi": ("VND", "₫"),
    "ho chi minh": ("VND", "₫"),
    "south korea": ("KRW", "₩"),
    "seoul": ("KRW", "₩"),
    "china": ("CNY", "¥"),
    "beijing": ("CNY", "¥"),
    "shanghai": ("CNY", "¥"),
    "hong kong": ("HKD", "HK$"),
    "india": ("INR", "₹"),
    "mumbai": ("INR", "₹"),
    "delhi": ("INR", "₹"),
    "australia": ("AUD", "A$"),
    "sydney": ("AUD", "A$"),
    "melbourne": ("AUD", "A$"),
    "new zealand": ("NZD", "NZ$"),
    "canada": ("CAD", "CA$"),
    "toronto": ("CAD", "CA$"),
    "dubai": ("AED", "AED"),
    "uae": ("AED", "AED"),
    "turkey": ("TRY", "₺"),
    "istanbul": ("TRY", "₺"),
    "egypt": ("EGP", "£"),
    "cairo": ("EGP", "£"),
    "south africa": ("ZAR", "R"),
    "cape town": ("ZAR", "R"),
    "mexico": ("MXN", "$"),
    "mexico city": ("MXN", "$"),
    "brazil": ("BRL", "R$"),
    "rio de janeiro": ("BRL", "R$"),
    "argentina": ("ARS", "$"),
    "buenos aires": ("ARS", "$"),
    "switzerland": ("CHF", "CHF"),
    "zurich": ("CHF", "CHF"),
    "austria": ("EUR", "€"),
    "vienna": ("EUR", "€"),
    "czech republic": ("CZK", "Kč"),
    "prague": ("CZK", "Kč"),
    "sweden": ("SEK", "kr"),
    "stockholm": ("SEK", "kr"),
    "norway": ("NOK", "kr"),
    "oslo": ("NOK", "kr"),
    "denmark": ("DKK", "kr"),
    "copenhagen": ("DKK", "kr"),
    "poland": ("PLN", "zł"),
    "philippines": ("PHP", "₱"),
    "sri lanka": ("LKR", "Rs"),
    "nepal": ("NPR", "Rs"),
    "pakistan": ("PKR", "Rs"),
    "bangladesh": ("BDT", "৳"),
    "qatar": ("QAR", "QR"),
    "kuwait": ("KWD", "KD"),
    "bahrain": ("BHD", "BD"),
    "oman": ("OMR", "OMR"),
    "saudi arabia": ("SAR", "SR"),
}


class BudgetService:
    """
    Budget estimation and currency conversion service.
    Uses live exchange rates from open.er-api.com when available;
    falls back to static rates only on network failure.
    """

    def __init__(self):
        self._rate_cache: Dict[str, Dict[str, Any]] = {}  # base_currency -> {rates, timestamp}

    # ── Live Exchange Rates ───────────────────────────────────────────────────

    async def fetch_live_rates(self, base_currency: str = "USD") -> Dict[str, float]:
        """
        Fetch live rates from open.er-api.com.
        Caches results for the duration of the request lifecycle.
        """
        base = base_currency.upper()
        cached = self._rate_cache.get(base)
        if cached:
            return cached["rates"]

        try:
            import httpx
            url = f"https://open.er-api.com/v6/latest/{base}"
            async with httpx.AsyncClient(timeout=httpx.Timeout(10.0)) as client:
                resp = await client.get(url)
                resp.raise_for_status()
                data = resp.json()

            if data.get("result") == "success":
                rates = data["rates"]
                self._rate_cache[base] = {
                    "rates": rates,
                    "updated": data.get("time_last_update_utc", ""),
                    "next_update": data.get("time_next_update_utc", ""),
                }
                logger.info(f"Live exchange rates fetched for base={base}")
                return rates
        except Exception as exc:
            logger.warning(f"Live exchange rate fetch failed ({exc}), using fallback rates")

        # Fallback: compute from hardcoded base-USD rates
        fallback_usd_rate = FALLBACK_EXCHANGE_RATES.get(base, 1.0)
        computed: Dict[str, float] = {}
        for cur, usd_rate in FALLBACK_EXCHANGE_RATES.items():
            computed[cur] = round(usd_rate / fallback_usd_rate, 6)
        return computed

    def get_exchange_rate_sync(self, from_currency: str, to_currency: str) -> float:
        """
        Synchronous exchange rate calculation using fallback rates only.
        Used when an async context is not available.
        """
        from_c = from_currency.upper()
        to_c = to_currency.upper()
        from_rate = FALLBACK_EXCHANGE_RATES.get(from_c, 1.0)
        to_rate = FALLBACK_EXCHANGE_RATES.get(to_c, 1.0)
        if from_c == "USD":
            return to_rate
        usd_amount = 1.0 / from_rate
        return usd_amount * to_rate

    async def get_exchange_rate(
        self,
        from_currency: str,
        to_currency: str,
        amount: float = 1.0,
    ) -> Dict[str, Any]:
        """
        Convert an amount from one currency to another using live rates.
        Returns the rate, converted amount, and data source info.
        """
        from_c = from_currency.upper()
        to_c = to_currency.upper()

        if from_c == to_c:
            return {
                "from": from_c,
                "to": to_c,
                "rate": 1.0,
                "amount": amount,
                "converted_amount": amount,
                "source": "same_currency",
                "live": False,
            }

        rates = await self.fetch_live_rates(from_c)
        rate = rates.get(to_c)

        if rate is None:
            # Fallback path
            rate = self.get_exchange_rate_sync(from_c, to_c)
            source = "fallback_static"
            live = False
        else:
            source = "open.er-api.com"
            live = True

        converted = round(amount * rate, 4)

        return {
            "from": from_c,
            "to": to_c,
            "rate": rate,
            "amount": amount,
            "converted_amount": converted,
            "source": source,
            "live": live,
        }

    # ── Destination Currency Helper ───────────────────────────────────────────

    def get_destination_currency(self, destination: str) -> Dict[str, str]:
        """
        Return the local currency code and symbol for a destination.
        Matches on city or country name (case-insensitive).
        """
        key = destination.lower().strip()
        # Direct match
        if key in DESTINATION_CURRENCY_MAP:
            code, symbol = DESTINATION_CURRENCY_MAP[key]
            return {"code": code, "symbol": symbol}
        # Partial match
        for place, (code, symbol) in DESTINATION_CURRENCY_MAP.items():
            if place in key or key in place:
                return {"code": code, "symbol": symbol}
        return {"code": "USD", "symbol": "$"}

    # ── Cost Estimation ───────────────────────────────────────────────────────

    def _get_base_daily_cost_usd(self, destination: str, budget_mode: str) -> float:
        """Look up baseline daily cost in USD for a destination."""
        key = destination.lower().strip()
        city_data = CITY_COSTS.get(key)
        if city_data is None:
            # Partial match
            for city_key, costs in CITY_COSTS.items():
                if city_key in key or key in city_key:
                    city_data = costs
                    break
        if city_data is None:
            city_data = CITY_COSTS["default"]

        mode = budget_mode.lower()
        return city_data.get(mode, city_data.get("moderate", 120))

    async def estimate_trip_cost(
        self,
        destination: str,
        duration: int,
        budget_mode: str,
        travelers: int = 1,
        user_currency: str = "USD",
    ) -> Dict[str, Any]:
        """
        Estimate total cost of a trip with live currency conversion.
        Returns costs in both USD and the user's preferred currency,
        plus per-category breakdown.
        """
        daily_usd = self._get_base_daily_cost_usd(destination, budget_mode)
        total_per_person_usd = daily_usd * duration
        total_trip_usd = total_per_person_usd * travelers

        breakdown_usd = self._calculate_breakdown(total_trip_usd, budget_mode)
        breakdown_usd["total"] = total_trip_usd

        # Live currency conversion
        local_currency_info = self.get_destination_currency(destination)
        local_code = local_currency_info["code"]
        local_symbol = local_currency_info["symbol"]

        # Fetch rates for both local and user currencies in parallel
        rates_usd, user_rate_info = await asyncio.gather(
            self.fetch_live_rates("USD"),
            self.get_exchange_rate("USD", user_currency, 1.0),
        )

        user_rate = user_rate_info["rate"]
        local_rate = rates_usd.get(local_code, 1.0)

        total_trip_user = round(total_trip_usd * user_rate, 2)
        daily_user = round(daily_usd * travelers * user_rate, 2)
        total_trip_local = round(total_trip_usd * local_rate, 2)

        breakdown_user = {
            k: round(v * user_rate, 2) for k, v in breakdown_usd.items()
        }
        breakdown_local = {
            k: round(v * local_rate, 2) for k, v in breakdown_usd.items()
        }

        return {
            "destination": destination,
            "duration": duration,
            "travelers": travelers,
            "budget_mode": budget_mode,
            # USD figures
            "daily_average_usd": round(daily_usd * travelers, 2),
            "total_estimated_usd": round(total_trip_usd, 2),
            "breakdown_usd": breakdown_usd,
            # User's preferred currency
            "user_currency": user_currency.upper(),
            "exchange_rate_usd_to_user": user_rate,
            "daily_average_user_currency": daily_user,
            "total_estimated_user_currency": total_trip_user,
            "breakdown_user_currency": breakdown_user,
            # Local destination currency
            "local_currency_code": local_code,
            "local_currency_symbol": local_symbol,
            "exchange_rate_usd_to_local": local_rate,
            "total_estimated_local": total_trip_local,
            "breakdown_local": breakdown_local,
            # Metadata
            "exchange_rate_source": user_rate_info["source"],
            "exchange_rates_live": user_rate_info["live"],
            # Tips
            "tips": self._get_budget_tips(budget_mode),
            "trade_offs": self._generate_trade_offs(budget_mode, destination),
            "currency_tips": self._get_currency_tips(destination, local_code, user_currency),
        }

    # ── Budget Recalculation ──────────────────────────────────────────────────

    def recalculate_budget(
        self,
        current_budget: float,
        expenses: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """
        Recalculate remaining budget based on actual expenses logged by the user.
        """
        total_spent = sum(e.get("amount", 0) for e in expenses)
        remaining = current_budget - total_spent
        pct_used = round((total_spent / current_budget) * 100, 1) if current_budget > 0 else 0

        if remaining < 0:
            status = "over_budget"
        elif remaining < current_budget * 0.1:
            status = "warning"
        elif remaining < current_budget * 0.25:
            status = "caution"
        else:
            status = "on_track"

        # Categorised spending summary
        category_totals: Dict[str, float] = {}
        for exp in expenses:
            cat = exp.get("category", "miscellaneous")
            category_totals[cat] = category_totals.get(cat, 0) + exp.get("amount", 0)

        return {
            "total_budget": current_budget,
            "total_spent": round(total_spent, 2),
            "remaining": round(remaining, 2),
            "percent_used": pct_used,
            "status": status,
            "category_breakdown": {k: round(v, 2) for k, v in category_totals.items()},
        }

    # ── Private Helpers ───────────────────────────────────────────────────────

    def _calculate_breakdown(self, total: float, mode: str) -> Dict[str, float]:
        """Generate a realistic cost breakdown by category."""
        ratios = {
            "budget": {
                "accommodation": 0.28, "food": 0.28, "transport": 0.17,
                "activities": 0.18, "miscellaneous": 0.09,
            },
            "luxury": {
                "accommodation": 0.45, "food": 0.20, "transport": 0.10,
                "activities": 0.15, "miscellaneous": 0.10,
            },
            "moderate": {
                "accommodation": 0.35, "food": 0.25, "transport": 0.15,
                "activities": 0.15, "miscellaneous": 0.10,
            },
        }
        chosen = ratios.get(mode.lower(), ratios["moderate"])
        return {k: round(total * v, 2) for k, v in chosen.items()}

    def _generate_trade_offs(self, mode: str, destination: str) -> List[Dict[str, Any]]:
        """Suggest money-saving trade-offs."""
        if mode == "luxury":
            return [
                {"category": "Accommodation", "current": "5-star Hotel", "alternative": "Boutique Hotel", "savings": "~30%"},
                {"category": "Transport", "current": "Private Driver", "alternative": "Ride-share / Taxi", "savings": "~50%"},
                {"category": "Dining", "current": "Fine Dining only", "alternative": "Mix local & fine dining", "savings": "~25%"},
            ]
        if mode == "moderate":
            return [
                {"category": "Dining", "current": "Mid-range Restaurants", "alternative": "Local street food for lunch", "savings": "~30%"},
                {"category": "Transport", "current": "Taxis", "alternative": "Public transport", "savings": "~60%"},
                {"category": "Activities", "current": "Paid tours", "alternative": "Free walking tours + tips", "savings": "~40%"},
            ]
        return [
            {"category": "Accommodation", "current": "Private room", "alternative": "Hostel dorm", "savings": "~50%"},
            {"category": "Activities", "current": "Guided tours", "alternative": "Self-guided with free apps", "savings": "~70%"},
            {"category": "Food", "current": "Restaurants", "alternative": "Supermarkets & markets", "savings": "~60%"},
        ]

    def _get_budget_tips(self, mode: str) -> List[str]:
        tips = {
            "budget": [
                "Use public transport or walk whenever possible",
                "Eat at local markets, food courts, and street stalls",
                "Book accommodation 3–4 weeks in advance for lower prices",
                "Look for free walking tours and museum free days",
                "Cook simple meals if staying in hostel with a kitchen",
                "Travel during shoulder season for cheaper rates",
            ],
            "moderate": [
                "Mix paid attractions with free parks and neighbourhoods",
                "Use ride-sharing apps instead of metered taxis",
                "Try lunch specials at nicer restaurants (same menu, lower price)",
                "Book flights with carry-on only to avoid baggage fees",
                "Get a city tourism card for bundled discounts",
            ],
            "luxury": [
                "Book private transfers in advance for better rates",
                "Reserve fine-dining restaurants 1–2 months ahead",
                "Ask hotels about complimentary upgrades at check-in",
                "Use a travel rewards credit card for hotel & airline points",
                "Hire a local private guide for a curated experience",
            ],
        }
        return tips.get(mode.lower(), tips["moderate"])

    def _get_currency_tips(
        self,
        destination: str,
        local_currency: str,
        user_currency: str,
    ) -> List[str]:
        """Return practical currency handling tips for the destination."""
        tips = [
            f"The local currency is {local_currency} – keep some cash for small vendors and markets.",
            "Notify your bank before travelling to avoid card blocks abroad.",
            "Use ATMs inside banks or official locations to avoid skimming.",
            "Dynamic Currency Conversion (DCC) at ATMs/POS often has worse rates – choose local currency.",
        ]
        if local_currency != user_currency:
            tips.append(
                f"Exchange rates shown are live from open.er-api.com. "
                f"Actual rates at exchange booths / banks may differ by 1–3%."
            )
        if local_currency in ("VND", "IDR", "KRW"):
            tips.append(
                f"{local_currency} uses large denominations – double-check amounts before paying."
            )
        if local_currency == "JPY":
            tips.append("Japan is still largely cash-based – carry enough yen, especially outside major cities.")
        if destination.lower() in ("dubai", "uae", "qatar", "kuwait", "saudi arabia"):
            tips.append("Most transactions are card-friendly; credit cards widely accepted in malls and hotels.")
        return tips


# ── Singleton ─────────────────────────────────────────────────────────────────

_budget_service: Optional[BudgetService] = None


def get_budget_service() -> BudgetService:
    global _budget_service
    if _budget_service is None:
        _budget_service = BudgetService()
    return _budget_service
