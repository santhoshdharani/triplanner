"""
Safety API Routes

Endpoints:
- GET  /api/safety/report/{city}         : Get comprehensive safety report
- GET  /api/safety/emergency/{country}   : Get emergency numbers
- POST /api/safety/sos                   : Send REAL SOS via SMS/WhatsApp/Call/Email
- GET  /api/safety/weather/{city}        : Get weather alerts
- GET  /api/safety/heatmap/{city}        : Get crime heat map
- GET  /api/safety/advisories/{city}     : Get travel advisories
- GET  /api/safety/risk-level/{city}     : Get risk level indicator
- GET  /api/safety/real-time-alerts/{city}: Get real-time alerts
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Dict, Any, List, Optional

from app.services.groq_service import get_groq_service
from app.services.safety_service import SafetyService
from app.services.sos_service import get_sos_service
from app.services.firebase_service import get_db
from app.utils.logging import logger

router = APIRouter(prefix="/api/safety", tags=["safety"])


# ─────────────────────────────────────────────────────────────
# SOS Request Model
# ─────────────────────────────────────────────────────────────

class SOSRequest(BaseModel):
    uid: Optional[str] = None                # Firebase UID – used to fetch guardian contacts
    user_name: Optional[str] = "Traveler"
    user_phone: Optional[str] = ""
    message: Optional[str] = ""
    location: Optional[Dict[str, Any]] = None
    channels: Optional[List[str]] = None     # ["sms","whatsapp","email","call"] – defaults to all
    # Manual contacts (used when uid is not provided or as override)
    contacts: Optional[List[Dict[str, Any]]] = None
    # Extra user details for the email body
    blood_group: Optional[str] = ""
    medical_conditions: Optional[str] = ""


@router.get("/report/{city}")
async def get_safety_report(city: str):
    """Get a comprehensive safety report for a city"""
    safety_service = SafetyService()

    # Get base safety data
    base_data = safety_service.get_city_safety_info(city)

    # Try AI-enhanced report
    try:
        ai_service = get_groq_service()
        ai_report = await ai_service.generate_safety_report(city)

        # Merge base data with AI insights
        return {
            "city": city,
            "overall_safety_score": ai_report.get("overall_safety_score", base_data.get("overall_score", 7)),
            "emergency_numbers": ai_report.get("emergency_numbers", base_data.get("emergency_numbers", {})),
            "safe_areas": ai_report.get("safe_areas", []),
            "areas_to_avoid": ai_report.get("areas_to_avoid", []),
            "cultural_warnings": ai_report.get("cultural_warnings", []),
            "night_travel_advice": ai_report.get("night_travel_advice", []),
            "solo_women_safety": ai_report.get("solo_women_safety", []),
            "scam_alerts": ai_report.get("scam_alerts", []),
            "health_tips": ai_report.get("health_tips", []),
            "weather_considerations": ai_report.get("weather_considerations", ""),
            "ai_generated": True,
        }
    except Exception:
        # Fallback to static data
        return {
            "city": city,
            "overall_safety_score": base_data.get("overall_score", 7),
            "emergency_numbers": base_data.get("emergency_numbers", {"police": "911", "ambulance": "911"}),
            "safe_areas": base_data.get("safe_areas", ["Main tourist areas"]),
            "areas_to_avoid": base_data.get("areas_to_avoid", ["Poorly lit areas at night"]),
            "cultural_warnings": ["Research local customs before your visit"],
            "night_travel_advice": ["Stay in well-lit, populated areas", "Use licensed taxis"],
            "solo_women_safety": ["Share your itinerary with trusted contacts", "Trust your instincts"],
            "scam_alerts": ["Be wary of overly friendly strangers offering help", "Agree on taxi fares before riding"],
            "health_tips": ["Stay hydrated", "Carry basic medications"],
            "weather_considerations": "Check local weather before outdoor activities",
            "ai_generated": False,
        }


@router.get("/emergency/{country}")
async def get_emergency_numbers(country: str):
    """Get emergency contact numbers for a country"""
    numbers = {
        "usa": {"police": "911", "ambulance": "911", "fire": "911", "tourist_helpline": "1-888-407-4747"},
        "uk": {"police": "999", "ambulance": "999", "fire": "999", "tourist_helpline": "112"},
        "india": {"police": "100", "ambulance": "102", "fire": "101", "tourist_helpline": "1363", "women_helpline": "1091"},
        "japan": {"police": "110", "ambulance": "119", "fire": "119", "tourist_helpline": "03-3501-3224"},
        "france": {"police": "17", "ambulance": "15", "fire": "18", "tourist_helpline": "112"},
        "thailand": {"police": "191", "ambulance": "1669", "fire": "199", "tourist_helpline": "1155"},
        "australia": {"police": "000", "ambulance": "000", "fire": "000", "tourist_helpline": "131 444"},
        "singapore": {"police": "999", "ambulance": "995", "fire": "995", "tourist_helpline": "1800-736-2000"},
        "italy": {"police": "113", "ambulance": "118", "fire": "115", "tourist_helpline": "112"},
        "germany": {"police": "110", "ambulance": "112", "fire": "112", "tourist_helpline": "112"},
        "spain": {"police": "091", "ambulance": "061", "fire": "080", "tourist_helpline": "112"},
        "turkey": {"police": "155", "ambulance": "112", "fire": "110", "tourist_helpline": "170"},
        "uae": {"police": "999", "ambulance": "998", "fire": "997", "tourist_helpline": "901"},
        "indonesia": {"police": "110", "ambulance": "118", "fire": "113", "tourist_helpline": "112"},
        "south korea": {"police": "112", "ambulance": "119", "fire": "119", "tourist_helpline": "1330"},
    }

    country_lower = country.lower()
    result = numbers.get(country_lower, {"police": "112", "ambulance": "112", "fire": "112", "tourist_helpline": "112"})

    return {"country": country, "numbers": result}


@router.post("/sos")
async def send_sos(data: SOSRequest):
    """
    Send a REAL emergency SOS alert to the user's guardian/emergency contacts.

    Flow:
    1. If `uid` is provided, fetch guardian contacts from Firebase Firestore
       (the contacts stored during onboarding).
    2. If manual `contacts` are provided in the request body, those are used
       instead (or merged with Firebase contacts when uid is also present).
    3. Dispatch alerts via all requested channels: SMS, WhatsApp, Voice Call,
       and/or Email – all using Twilio and SMTP/SendGrid.

    Channels default to ["sms", "whatsapp", "email"] if not specified.
    """
    sos = get_sos_service()
    contacts: List[Dict[str, Any]] = []
    user_details: Dict[str, Any] = {
        "bloodGroup": data.blood_group or "",
        "medicalConditions": data.medical_conditions or "",
        "phone": data.user_phone or "",
    }

    # ── 1. Fetch contacts from Firebase if uid is given ──────────────────────
    if data.uid:
        try:
            db = get_db()
            if db:
                doc = db.collection("users").document(data.uid).get()
                if doc.exists:
                    profile = doc.to_dict()
                    user_name = data.user_name or profile.get("fullName", "Traveler")
                    user_details.update({
                        "bloodGroup": profile.get("bloodGroup", data.blood_group or ""),
                        "medicalConditions": profile.get("medicalConditions", data.medical_conditions or ""),
                        "phone": profile.get("phone", data.user_phone or ""),
                    })

                    # Primary guardian
                    if profile.get("guardianName") or profile.get("guardianPhone"):
                        contacts.append({
                            "name": profile.get("guardianName", "Guardian"),
                            "relation": profile.get("guardianRelation", "guardian"),
                            "phone": profile.get("guardianPhone", ""),
                            "email": profile.get("guardianEmail", ""),
                        })
                    # Secondary contact
                    if profile.get("secondaryName") or profile.get("secondaryPhone"):
                        contacts.append({
                            "name": profile.get("secondaryName", "Secondary Contact"),
                            "relation": "secondary",
                            "phone": profile.get("secondaryPhone", ""),
                            "email": "",
                        })
        except Exception as exc:
            logger.warning(f"SOS: Could not fetch Firebase profile for uid={data.uid}: {exc}")

    # ── 2. Merge / override with manually provided contacts ──────────────────
    if data.contacts:
        contacts.extend(data.contacts)

    # Deduplicate by phone number
    seen_phones = set()
    unique_contacts: List[Dict[str, Any]] = []
    for c in contacts:
        phone = (c.get("phone") or "").strip()
        if phone and phone not in seen_phones:
            seen_phones.add(phone)
            unique_contacts.append(c)
        elif not phone and c.get("email"):
            # Email-only contact (no phone)
            unique_contacts.append(c)

    if not unique_contacts:
        raise HTTPException(
            status_code=400,
            detail=(
                "No emergency contacts found. "
                "Please complete your profile (onboarding Step 2: Emergency Contact) "
                "or provide contacts in the request body."
            ),
        )

    user_name = data.user_name or "Traveler"

    # ── 3. Dispatch alerts ───────────────────────────────────────────────────
    try:
        result = await sos.dispatch_sos(
            user_name=user_name,
            location=data.location,
            message=data.message or "",
            contacts=unique_contacts,
            user_details=user_details,
            channels=data.channels,
        )
        logger.info(
            f"SOS dispatched for user={user_name}, "
            f"contacts={len(unique_contacts)}, status={result['status']}"
        )
        return result
    except Exception as exc:
        logger.error(f"SOS dispatch failed: {exc}")
        raise HTTPException(
            status_code=500,
            detail=f"SOS dispatch failed: {str(exc)}",
        )


@router.get("/weather/{city}")
async def get_weather_alerts(city: str):
    """Get weather alerts for a city (mock for now)"""
    import random
    temps = {"tokyo": 22, "paris": 18, "bangkok": 33, "london": 14, "bali": 30, "dubai": 38, "rome": 24, "new york": 20}
    conditions = ["Sunny", "Partly Cloudy", "Cloudy", "Light Rain", "Clear"]

    return {
        "city": city,
        "temperature": temps.get(city.lower(), random.randint(15, 30)),
        "condition": random.choice(conditions),
        "humidity": random.randint(40, 80),
        "alerts": [],
        "forecast_summary": f"Generally good weather expected in {city}. Pack layers for temperature changes.",
    }

@router.get("/heatmap/{city}")
async def get_crime_heat_map(city: str):
    """Get crime heat map for a city"""
    safety_service = SafetyService()
    heat_map = safety_service.get_crime_heat_map(city)

    return {
        "city": city,
        "high_crime_areas": heat_map["high_crime_areas"],
        "crime_types": heat_map["crime_types"],
        "peak_times": heat_map["peak_times"],
        "safety_tips": heat_map["safety_tips"],
        "last_updated": "2024-01-15T10:00:00Z"
    }

@router.get("/advisories/{city}")
async def get_travel_advisories(city: str):
    """Get travel advisories for a city"""
    safety_service = SafetyService()
    advisories = safety_service.get_travel_advisories(city)

    return {
        "city": city,
        "advisories": advisories,
        "last_updated": "2024-01-15T10:00:00Z"
    }

@router.get("/risk-level/{city}")
async def get_risk_level(city: str):
    """Get risk level indicator for a city"""
    safety_service = SafetyService()
    city_data = safety_service.get_city_safety_info(city)
    overall_score = city_data.get("overall_score", 5)

    # Determine risk level based on safety score
    if overall_score >= 8:
        risk_level = "low"
        risk_description = "Low risk - Safe for travel with normal precautions"
    elif overall_score >= 5:
        risk_level = "medium"
        risk_description = "Medium risk - Exercise increased caution"
    else:
        risk_level = "high"
        risk_description = "High risk - Take enhanced security measures"

    return {
        "city": city,
        "overall_score": overall_score,
        "risk_level": risk_level,
        "risk_description": risk_description,
        "risk_indicators": {
            "political_stability": "stable" if overall_score >= 6 else "unstable",
            "crime_rate": "low" if overall_score >= 7 else "moderate" if overall_score >= 5 else "high",
            "natural_disasters": "low risk" if overall_score >= 6 else "moderate risk",
            "health_facilities": "good" if overall_score >= 6 else "adequate" if overall_score >= 4 else "limited"
        }
    }

@router.get("/real-time-alerts/{city}")
async def get_real_time_alerts(city: str):
    """Get real-time safety alerts for a city"""
    safety_service = SafetyService()
    weather_alerts = safety_service.get_real_time_weather_alerts(city)

    # Add other types of alerts here in the future
    all_alerts = {
        "weather_alerts": weather_alerts,
        "security_alerts": [],  # Would come from security APIs in real implementation
        "transport_alerts": [],  # Would come from transport APIs in real implementation
        "health_alerts": []  # Would come from health authorities in real implementation
    }

    return {
        "city": city,
        "alerts": all_alerts,
        "last_updated": "2024-01-15T10:00:00Z",
        "alert_count": sum(len(alerts) for alerts in all_alerts.values())
    }
