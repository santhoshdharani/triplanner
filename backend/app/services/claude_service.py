"""
Claude AI Service with MCP Tool Use
Uses Anthropic's tool_use feature so Claude calls real APIs instead of hallucinating data.
MCP tools: search_places, get_distance, get_exchange_rate, get_weather, geocode_location, get_place_details
"""

import anthropic
import json
import re
import asyncio
from typing import Dict, Any, List, Optional
from app.config import get_settings
from app.prompts.itinerary_prompt import (
    ITINERARY_SYSTEM_PROMPT,
    CHAT_SYSTEM_PROMPT,
    REPLAN_SYSTEM_PROMPT,
    get_itinerary_prompt,
    get_replan_prompt,
    get_chat_prompt,
)
from app.services.mcp_service import MCP_TOOLS, get_mcp_executor

settings = get_settings()

MCP_SYSTEM_ADDENDUM = """
## Real Data Tools Available
You have access to real-data tools. You MUST use them instead of guessing or hallucinating:
- geocode_location: Convert any place name to lat/lng coordinates
- search_places: Find real venues near a location (restaurants, attractions, museums, etc.)
- get_distance: Get real distance and travel time between two places
- get_exchange_rate: Get live currency exchange rates for budget calculations
- get_weather: Get real 7-day weather forecast for any location
- get_place_details: Get detailed info (hours, reviews, phone) for a specific place

Rules:
1. ALWAYS call geocode_location first to get coordinates for the destination
2. ALWAYS call search_places to find real venues – never invent place names
3. ALWAYS call get_exchange_rate for any currency conversion in budget sections
4. ALWAYS call get_weather to provide accurate weather context and backup plans
5. ALWAYS call get_distance to state travel times between places in the itinerary
6. Never use approximate or remembered data when tools are available
"""


class ClaudeService:
    """Service for interacting with Claude AI API with MCP tool_use integration"""

    def __init__(self):
        self.client = anthropic.Anthropic(api_key=settings.anthropic_api_key)
        self.model = settings.claude_model
        self.max_tokens = settings.max_tokens

    def _extract_json(self, text: str) -> Dict[str, Any]:
        """Extract JSON from Claude's response"""
        json_match = re.search(r'```(?:json)?\s*([\s\S]*?)\s*```', text)
        if json_match:
            json_str = json_match.group(1)
        else:
            json_match = re.search(r'\{[\s\S]*\}', text)
            if json_match:
                json_str = json_match.group(0)
            else:
                raise ValueError("No JSON found in response")
        return json.loads(json_str)

    async def _run_with_tools(
        self,
        system_prompt: str,
        messages: List[Dict[str, Any]],
        max_iterations: int = 6,
    ) -> str:
        """
        Agentic loop: Claude sends tool_use blocks → we execute real APIs →
        we return tool_results → Claude continues until it produces a final text.
        """
        executor = get_mcp_executor()
        loop = asyncio.get_event_loop()

        current_messages = list(messages)

        for _ in range(max_iterations):
            # Run blocking Anthropic call in thread pool
            response = await loop.run_in_executor(
                None,
                lambda msgs=current_messages: self.client.messages.create(
                    model=self.model,
                    max_tokens=self.max_tokens,
                    system=system_prompt,
                    tools=MCP_TOOLS,
                    messages=msgs,
                ),
            )

            # Collect all tool_use blocks
            tool_uses = [
                {
                    "id": block.id,
                    "name": block.name,
                    "input": block.input,
                }
                for block in response.content
                if block.type == "tool_use"
            ]

            # If no tool calls → final answer
            if not tool_uses or response.stop_reason == "end_turn":
                # Find the text block
                for block in response.content:
                    if block.type == "text":
                        return block.text
                # Fallback: stringify entire content
                return str(response.content)

            # Execute all tool calls in parallel
            tool_results = await executor.execute_all(tool_uses)

            # Append Claude's assistant message (with tool_use blocks)
            current_messages.append({
                "role": "assistant",
                "content": [b.model_dump() for b in response.content],
            })

            # Append the tool results as a user message
            current_messages.append({
                "role": "user",
                "content": tool_results,
            })

        # If we exhausted iterations, do one final call without tools
        final_response = await loop.run_in_executor(
            None,
            lambda msgs=current_messages: self.client.messages.create(
                model=self.model,
                max_tokens=self.max_tokens,
                system=system_prompt,
                messages=msgs,
            ),
        )
        for block in final_response.content:
            if block.type == "text":
                return block.text
        return ""

    # ─────────────────────────────────────────────────────────────────────
    # Itinerary Generation (with MCP real data)
    # ─────────────────────────────────────────────────────────────────────

    async def generate_itinerary(self, request_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Generate a complete travel itinerary.
        Claude will use MCP tools to fetch real places, distances, weather,
        and exchange rates – no hallucinated data.
        """
        user_prompt = get_itinerary_prompt(request_data)
        system = ITINERARY_SYSTEM_PROMPT + "\n\n" + MCP_SYSTEM_ADDENDUM

        try:
            response_text = await self._run_with_tools(
                system_prompt=system,
                messages=[{"role": "user", "content": user_prompt}],
            )
            itinerary = self._extract_json(response_text)
            return itinerary
        except anthropic.APIError as e:
            raise Exception(f"Claude API error: {str(e)}")
        except json.JSONDecodeError as e:
            raise Exception(f"Failed to parse itinerary JSON: {str(e)}")

    # ─────────────────────────────────────────────────────────────────────
    # Replanning (with MCP real data)
    # ─────────────────────────────────────────────────────────────────────

    async def replan_itinerary(
        self,
        original_itinerary: Dict[str, Any],
        skipped_places: List[str],
        skipped_days: List[int],
        new_preferences: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Replan an existing itinerary based on changes, using real data tools."""
        user_prompt = get_replan_prompt(original_itinerary, skipped_places, skipped_days)

        if new_preferences:
            user_prompt += f"\n\n## Updated Preferences:\n{json.dumps(new_preferences, indent=2)}"

        system = REPLAN_SYSTEM_PROMPT + "\n\n" + MCP_SYSTEM_ADDENDUM

        try:
            response_text = await self._run_with_tools(
                system_prompt=system,
                messages=[{"role": "user", "content": user_prompt}],
            )
            updated_itinerary = self._extract_json(response_text)
            return updated_itinerary
        except anthropic.APIError as e:
            raise Exception(f"Claude API error: {str(e)}")
        except json.JSONDecodeError as e:
            raise Exception(f"Failed to parse replanned itinerary JSON: {str(e)}")

    # ─────────────────────────────────────────────────────────────────────
    # Chat (with MCP real data for context)
    # ─────────────────────────────────────────────────────────────────────

    async def chat(
        self,
        message: str,
        conversation_history: List[Dict[str, str]],
        itinerary_context: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Handle chat interactions with real-data tool support."""
        user_prompt = get_chat_prompt(message, itinerary_context)

        chat_system = (
            CHAT_SYSTEM_PROMPT
            + "\n\n"
            + MCP_SYSTEM_ADDENDUM
            + "\nUse tools only when the user asks about specific places, distances, exchange rates, or weather."
        )

        # Build messages with history (last 10 turns)
        messages: List[Dict[str, Any]] = []
        for msg in conversation_history[-10:]:
            messages.append({"role": msg["role"], "content": msg["content"]})
        messages.append({"role": "user", "content": user_prompt})

        try:
            response_text = await self._run_with_tools(
                system_prompt=chat_system,
                messages=messages,
            )

            # Check if response contains an itinerary JSON update
            updated_itinerary = None
            try:
                if "{" in response_text and "days" in response_text:
                    updated_itinerary = self._extract_json(response_text)
            except (json.JSONDecodeError, ValueError):
                pass

            suggested_actions = []
            lower = response_text.lower()
            if any(kw in lower for kw in ["you could", "suggest", "recommend", "alternatively"]):
                suggested_actions = ["View alternatives", "Modify plan", "Keep current"]

            return {
                "response": response_text,
                "suggested_actions": suggested_actions,
                "updated_itinerary": updated_itinerary,
            }
        except anthropic.APIError as e:
            raise Exception(f"Claude API error: {str(e)}")

    # ─────────────────────────────────────────────────────────────────────
    # Cultural Tips (with MCP for real place context)
    # ─────────────────────────────────────────────────────────────────────

    async def get_cultural_tips(self, destination: str) -> Dict[str, Any]:
        """Get cultural etiquette tips for a destination using real data."""
        prompt = f"""Provide detailed cultural etiquette information for solo travelers visiting {destination}.
First use geocode_location to confirm the exact location of {destination}, then provide accurate, grounded cultural information.

Respond with a valid JSON object:
{{
  "dress_code": ["guideline1", "guideline2"],
  "behavior_rules": ["rule1", "rule2"],
  "local_customs": ["custom1", "custom2"],
  "tipping_culture": "Description",
  "common_phrases": {{"hello": "local_word", "thank_you": "local_word", "excuse_me": "local_word"}},
  "religion_etiquette": ["tip1"],
  "photography_rules": ["rule1"]
}}
"""
        try:
            response_text = await self._run_with_tools(
                system_prompt="You are a cultural expert. Use the geocode_location tool to confirm the destination exists, then provide accurate cultural tips. Return only valid JSON.",
                messages=[{"role": "user", "content": prompt}],
            )
            return self._extract_json(response_text)
        except Exception:
            return {
                "dress_code": ["Dress appropriately for local customs"],
                "behavior_rules": ["Be respectful of local traditions"],
                "local_customs": ["Research local customs before your trip"],
                "tipping_culture": "Varies by establishment",
                "common_phrases": {"hello": "Hello", "thank_you": "Thank you"},
                "religion_etiquette": [],
                "photography_rules": [],
            }

    # ─────────────────────────────────────────────────────────────────────
    # Budget Estimate with Real Exchange Rates (MCP)
    # ─────────────────────────────────────────────────────────────────────

    async def get_budget_with_real_rates(
        self,
        destination: str,
        duration: int,
        budget_mode: str,
        travelers: int,
        user_currency: str = "USD",
        daily_budget_usd: Optional[float] = None,
    ) -> Dict[str, Any]:
        """
        Generate a budget breakdown using real exchange rates from MCP tools.
        Claude will call get_exchange_rate to convert costs accurately.
        """
        prompt = f"""
Calculate a realistic trip budget for:
- Destination: {destination}
- Duration: {duration} days
- Budget mode: {budget_mode} (budget/moderate/luxury)
- Travelers: {travelers}
- User's preferred currency: {user_currency}
{f"- Daily budget: ${daily_budget_usd} USD" if daily_budget_usd else ""}

Steps you MUST follow:
1. Use geocode_location to confirm {destination} and get its country
2. Use get_exchange_rate to convert from USD to {user_currency} (and local currency if different)
3. Return accurate cost estimates in both USD and {user_currency}

Respond with JSON:
{{
  "destination": "{destination}",
  "duration": {duration},
  "travelers": {travelers},
  "budget_mode": "{budget_mode}",
  "user_currency": "{user_currency}",
  "exchange_rate_usd_to_{user_currency.lower()}": <rate>,
  "daily_average_usd": <number>,
  "daily_average_{user_currency.lower()}": <number>,
  "total_usd": <number>,
  "total_{user_currency.lower()}": <number>,
  "breakdown_usd": {{
    "accommodation": <number>,
    "food": <number>,
    "transport": <number>,
    "activities": <number>,
    "miscellaneous": <number>
  }},
  "breakdown_{user_currency.lower()}": {{
    "accommodation": <number>,
    "food": <number>,
    "transport": <number>,
    "activities": <number>,
    "miscellaneous": <number>
  }},
  "currency_tips": ["tip1", "tip2"],
  "savings_suggestions": ["suggestion1", "suggestion2"],
  "local_currency": "<3-letter code>",
  "data_sources": ["open.er-api.com", "Google Maps Geocoding"]
}}
"""
        try:
            response_text = await self._run_with_tools(
                system_prompt=(
                    "You are a travel finance expert. Always use the get_exchange_rate "
                    "and geocode_location tools to get real data. Never guess exchange rates. "
                    "Return only valid JSON."
                ),
                messages=[{"role": "user", "content": prompt}],
            )
            return self._extract_json(response_text)
        except Exception as e:
            raise Exception(f"Budget calculation failed: {str(e)}")


# ─────────────────────────────────────────────────────────────────────────────
# Singleton factory
# ─────────────────────────────────────────────────────────────────────────────

_claude_service = None


def get_claude_service():
    """
    Factory – returns Groq service if GROQ_API_KEY is set (faster/cheaper),
    otherwise falls back to Claude with full MCP tool_use support.
    """
    global _claude_service
    if _claude_service is None:
        s = get_settings()
        if s.groq_api_key:
            from app.services.groq_service import GroqService
            _claude_service = GroqService()
            print("✅ Using Groq AI service (Llama 3.3 70B)")
        elif s.anthropic_api_key:
            _claude_service = ClaudeService()
            print("✅ Using Anthropic Claude service with MCP tool_use")
        else:
            from app.services.groq_service import GroqService
            _claude_service = GroqService()
            print("⚠️  No AI API key found – using Groq (may fail without key)")
    return _claude_service
