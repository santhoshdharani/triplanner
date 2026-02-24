"""
Groq AI Service - Drop-in replacement for Claude Service

Uses the Groq SDK (OpenAI-compatible) with Llama 3.3 70B.
Provides all the same methods: generate_itinerary, chat, replan_itinerary, get_cultural_tips.
"""

import json
import re
from typing import Dict, Any, List, Optional
from groq import Groq
from app.config import get_settings
from app.prompts.itinerary_prompt import (
    ITINERARY_SYSTEM_PROMPT,
    CHAT_SYSTEM_PROMPT,
    REPLAN_SYSTEM_PROMPT,
    get_itinerary_prompt,
    get_replan_prompt,
    get_chat_prompt,
)

settings = get_settings()


class GroqService:
    """Service for interacting with Groq AI API (OpenAI-compatible)"""

    def __init__(self):
        self.client = Groq(api_key=settings.groq_api_key)
        self.model = settings.groq_model
        self.max_tokens = settings.max_tokens

    def _extract_json(self, text: str) -> Dict[str, Any]:
        """Extract JSON from AI response"""
        # Try to find JSON in code blocks first
        json_match = re.search(r'```(?:json)?\s*([\s\S]*?)\s*```', text)
        if json_match:
            json_str = json_match.group(1)
        else:
            # Try to find raw JSON
            json_match = re.search(r'\{[\s\S]*\}', text)
            if json_match:
                json_str = json_match.group(0)
            else:
                raise ValueError("No JSON found in response")

        return json.loads(json_str)

    async def generate_itinerary(self, request_data: Dict[str, Any]) -> Dict[str, Any]:
        """Generate a complete travel itinerary using Groq"""

        user_prompt = get_itinerary_prompt(request_data)

        try:
            chat_completion = self.client.chat.completions.create(
                model=self.model,
                max_tokens=self.max_tokens,
                messages=[
                    {"role": "system", "content": ITINERARY_SYSTEM_PROMPT},
                    {"role": "user", "content": user_prompt}
                ],
                temperature=0.7,
            )

            response_text = chat_completion.choices[0].message.content
            itinerary = self._extract_json(response_text)

            return itinerary

        except Exception as e:
            raise Exception(f"Groq API error: {str(e)}")

    async def replan_itinerary(
        self,
        original_itinerary: Dict[str, Any],
        skipped_places: List[str],
        skipped_days: List[int],
        new_preferences: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """Replan an existing itinerary based on changes"""

        user_prompt = get_replan_prompt(original_itinerary, skipped_places, skipped_days)

        if new_preferences:
            user_prompt += f"\n\n## Updated Preferences:\n{json.dumps(new_preferences, indent=2)}"

        try:
            chat_completion = self.client.chat.completions.create(
                model=self.model,
                max_tokens=self.max_tokens,
                messages=[
                    {"role": "system", "content": REPLAN_SYSTEM_PROMPT},
                    {"role": "user", "content": user_prompt}
                ],
                temperature=0.7,
            )

            response_text = chat_completion.choices[0].message.content
            updated_itinerary = self._extract_json(response_text)

            return updated_itinerary

        except json.JSONDecodeError as e:
            raise Exception(f"Failed to parse replanned itinerary JSON: {str(e)}")
        except Exception as e:
            raise Exception(f"Groq API error: {str(e)}")

    async def chat(
        self,
        message: str,
        conversation_history: List[Dict[str, str]],
        itinerary_context: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """Handle chat interactions with travel assistant"""

        user_prompt = get_chat_prompt(message, itinerary_context)

        # Build messages with history
        messages = [{"role": "system", "content": CHAT_SYSTEM_PROMPT}]
        for msg in conversation_history[-10:]:  # Keep last 10 messages for context
            messages.append({
                "role": msg["role"],
                "content": msg["content"]
            })

        messages.append({"role": "user", "content": user_prompt})

        try:
            chat_completion = self.client.chat.completions.create(
                model=self.model,
                max_tokens=2048,
                messages=messages,
                temperature=0.7,
            )

            response_text = chat_completion.choices[0].message.content

            # Check if response contains itinerary update
            updated_itinerary = None
            try:
                if "{" in response_text and "days" in response_text:
                    updated_itinerary = self._extract_json(response_text)
            except (json.JSONDecodeError, ValueError):
                pass  # No JSON in response, that's fine

            # Extract suggested actions from response
            suggested_actions = []
            if "you could" in response_text.lower() or "suggest" in response_text.lower():
                suggested_actions = ["View alternatives", "Modify plan", "Keep current"]

            return {
                "response": response_text,
                "suggested_actions": suggested_actions,
                "updated_itinerary": updated_itinerary
            }

        except Exception as e:
            raise Exception(f"Groq API error: {str(e)}")

    async def get_cultural_tips(self, destination: str) -> Dict[str, Any]:
        """Get cultural etiquette tips for a destination"""

        prompt = f"""Provide detailed cultural etiquette information for solo travelers visiting {destination}.

Include:
1. Dress code guidelines
2. Behavior rules in public places
3. Local customs to be aware of
4. Tipping culture
5. Common useful phrases in local language

Respond in JSON format:
{{
  "dress_code": ["guideline1", "guideline2"],
  "behavior_rules": ["rule1", "rule2"],
  "local_customs": ["custom1", "custom2"],
  "tipping_culture": "Description",
  "common_phrases": {{"hello": "local_word", "thank_you": "local_word", "excuse_me": "local_word"}}
}}
"""

        try:
            chat_completion = self.client.chat.completions.create(
                model=self.model,
                max_tokens=2048,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.5,
            )

            return self._extract_json(chat_completion.choices[0].message.content)

        except Exception as e:
            return {
                "dress_code": ["Dress appropriately for local customs"],
                "behavior_rules": ["Be respectful of local traditions"],
                "local_customs": ["Research local customs before your trip"],
                "tipping_culture": "Varies by establishment",
                "common_phrases": {"hello": "Hello", "thank_you": "Thank you"}
            }

    async def summarize_text(self, text: str) -> str:
        """Summarize text using AI - used for notes, reviews, etc."""
        try:
            chat_completion = self.client.chat.completions.create(
                model=self.model,
                max_tokens=512,
                messages=[
                    {"role": "system", "content": "You are a concise summarizer. Provide a brief, clear summary of the given text in 2-3 sentences."},
                    {"role": "user", "content": f"Please summarize:\n\n{text}"}
                ],
                temperature=0.3,
            )
            return chat_completion.choices[0].message.content
        except Exception as e:
            return f"Unable to summarize: {str(e)}"

    async def generate_safety_report(self, city: str) -> Dict[str, Any]:
        """Generate a comprehensive AI safety report for a city"""
        prompt = f"""Generate a comprehensive safety report for solo travelers visiting {city}.

Respond in JSON format:
{{
  "overall_safety_score": 1-10,
  "cultural_warnings": ["warning1", "warning2"],
  "night_travel_advice": ["advice1", "advice2"],
  "solo_women_safety": ["tip1", "tip2"],
  "scam_alerts": ["scam1", "scam2"],
  "emergency_numbers": {{"police": "number", "ambulance": "number", "tourist_helpline": "number"}},
  "safe_areas": ["area1", "area2"],
  "areas_to_avoid": ["area1", "area2"],
  "weather_considerations": "brief weather warning if any",
  "health_tips": ["tip1", "tip2"]
}}
"""
        try:
            chat_completion = self.client.chat.completions.create(
                model=self.model,
                max_tokens=2048,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.5,
            )
            return self._extract_json(chat_completion.choices[0].message.content)
        except Exception as e:
            return {
                "overall_safety_score": 5,
                "cultural_warnings": ["Research local customs"],
                "night_travel_advice": ["Stay in well-lit areas"],
                "solo_women_safety": ["Share itinerary with trusted contacts"],
                "scam_alerts": ["Be cautious of common tourist scams"],
                "emergency_numbers": {"police": "911", "ambulance": "911"},
                "safe_areas": ["Main tourist districts"],
                "areas_to_avoid": ["Poorly lit areas at night"],
                "weather_considerations": "Check local weather before travel",
                "health_tips": ["Stay hydrated", "Carry basic medications"]
            }

    async def generate_hidden_gem_summary(self, place_name: str, city: str, reviews: List[str] = None) -> Dict[str, Any]:
        """Generate AI summary for a hidden gem"""
        reviews_text = "\n".join(reviews[:5]) if reviews else "No reviews available"
        prompt = f"""For the place "{place_name}" in {city}, generate a brief summary.

User reviews: {reviews_text}

Respond in JSON format:
{{
  "why_locals_love_it": "2-3 sentence summary of why locals love this place",
  "sentiment": "positive|mixed|negative",
  "best_for": ["category1", "category2"],
  "insider_tip": "One insider tip for visitors"
}}
"""
        try:
            chat_completion = self.client.chat.completions.create(
                model=self.model,
                max_tokens=512,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.6,
            )
            return self._extract_json(chat_completion.choices[0].message.content)
        except Exception as e:
            return {
                "why_locals_love_it": f"A beloved local spot in {city}",
                "sentiment": "positive",
                "best_for": ["exploration"],
                "insider_tip": "Ask the locals for their recommendations"
            }


# Singleton instance
_groq_service = None


def get_groq_service() -> GroqService:
    global _groq_service
    if _groq_service is None:
        _groq_service = GroqService()
    return _groq_service
