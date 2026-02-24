"""
User Profile API Routes
Handles storing and fetching user profile data from Firebase Firestore.
User data collected during onboarding (personal details, guardian info,
travel preferences, mood, safety settings) is stored here and fetched
to personalize itinerary recommendations.

Endpoints:
- POST /api/user/profile          : Save or update user profile
- GET  /api/user/profile/{uid}    : Fetch user profile by Firebase UID
- GET  /api/user/preferences/{uid}: Fetch only travel preferences (for AI recommendations)
- PUT  /api/user/profile/{uid}    : Partial update of user profile fields
- GET  /api/user/guardian/{uid}   : Fetch guardian/emergency contact info (for SOS)
- POST /api/user/location/{uid}   : Update user's live location (for guardian sharing)
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import Any, Dict, List, Optional
from datetime import datetime

from app.services.firebase_service import get_db
from app.utils.logging import logger

router = APIRouter(prefix="/api/user", tags=["user"])


# ─────────────────────────────────────────────────────────────
# Pydantic Models
# ─────────────────────────────────────────────────────────────

class GuardianContact(BaseModel):
    name: str = ""
    relation: str = ""
    phone: str = ""
    email: str = ""


class SecondaryContact(BaseModel):
    name: str = ""
    phone: str = ""


class TravelPreferences(BaseModel):
    budgetMin: Optional[int] = 50
    budgetMax: Optional[int] = 200
    travelStyle: Optional[str] = "moderate"          # luxury | backpacker | budget | moderate
    accommodation: Optional[str] = "no preference"
    foodPref: Optional[str] = "no preference"
    language: Optional[str] = "English"
    travelFrequency: Optional[str] = ""
    moods: Optional[List[str]] = []
    crowdTolerance: Optional[int] = 5
    walkingTolerance: Optional[int] = 5
    nightActivity: Optional[str] = "moderate"


class SafetySettings(BaseModel):
    womenSafety: Optional[bool] = False
    liveLocation: Optional[bool] = False
    autoAlert: Optional[bool] = False


class UserProfileRequest(BaseModel):
    uid: str = Field(..., description="Firebase Auth UID")
    # Personal
    fullName: Optional[str] = ""
    age: Optional[int] = None
    gender: Optional[str] = ""
    phone: Optional[str] = ""
    bloodGroup: Optional[str] = ""
    medicalConditions: Optional[str] = ""
    profileImage: Optional[str] = ""
    # Guardian
    guardianName: Optional[str] = ""
    guardianRelation: Optional[str] = ""
    guardianPhone: Optional[str] = ""
    guardianEmail: Optional[str] = ""
    secondaryName: Optional[str] = ""
    secondaryPhone: Optional[str] = ""
    # Preferences
    budgetMin: Optional[int] = 50
    budgetMax: Optional[int] = 200
    travelStyle: Optional[str] = "moderate"
    accommodation: Optional[str] = ""
    foodPref: Optional[str] = ""
    language: Optional[str] = "English"
    travelFrequency: Optional[str] = ""
    moods: Optional[List[str]] = []
    crowdTolerance: Optional[int] = 5
    walkingTolerance: Optional[int] = 5
    nightActivity: Optional[str] = "moderate"
    # Safety
    womenSafety: Optional[bool] = False
    liveLocation: Optional[bool] = False
    autoAlert: Optional[bool] = False
    # Meta
    onboardingComplete: Optional[bool] = False
    createdAt: Optional[str] = None
    updatedAt: Optional[str] = None


class PartialProfileUpdate(BaseModel):
    """For partial updates – all fields optional."""
    fullName: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    phone: Optional[str] = None
    bloodGroup: Optional[str] = None
    medicalConditions: Optional[str] = None
    profileImage: Optional[str] = None
    guardianName: Optional[str] = None
    guardianRelation: Optional[str] = None
    guardianPhone: Optional[str] = None
    guardianEmail: Optional[str] = None
    secondaryName: Optional[str] = None
    secondaryPhone: Optional[str] = None
    budgetMin: Optional[int] = None
    budgetMax: Optional[int] = None
    travelStyle: Optional[str] = None
    accommodation: Optional[str] = None
    foodPref: Optional[str] = None
    language: Optional[str] = None
    travelFrequency: Optional[str] = None
    moods: Optional[List[str]] = None
    crowdTolerance: Optional[int] = None
    walkingTolerance: Optional[int] = None
    nightActivity: Optional[str] = None
    womenSafety: Optional[bool] = None
    liveLocation: Optional[bool] = None
    autoAlert: Optional[bool] = None


class LiveLocationUpdate(BaseModel):
    lat: float
    lng: float
    address: Optional[str] = ""
    timestamp: Optional[str] = None


# ─────────────────────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────────────────────

def _get_collection():
    db = get_db()
    if db is None:
        raise HTTPException(
            status_code=503,
            detail="Firebase not initialised – check server configuration",
        )
    return db.collection("users")


def _safe_doc(doc) -> Optional[Dict[str, Any]]:
    """Return dict if doc exists, else None."""
    return doc.to_dict() if doc.exists else None


def _strip_none(d: Dict[str, Any]) -> Dict[str, Any]:
    """Remove None-valued keys from a dict (for partial updates)."""
    return {k: v for k, v in d.items() if v is not None}


def _build_recommendation_context(profile: Dict[str, Any]) -> Dict[str, Any]:
    """
    Extract the fields used by the AI itinerary generator to personalise
    recommendations based on what the user provided during onboarding.
    """
    return {
        "travel_style": profile.get("travelStyle", "moderate"),
        "budget_range_usd": {
            "min": profile.get("budgetMin", 50),
            "max": profile.get("budgetMax", 200),
        },
        "food_preference": profile.get("foodPref", "no preference"),
        "accommodation_preference": profile.get("accommodation", "no preference"),
        "preferred_language": profile.get("language", "English"),
        "moods": profile.get("moods", []),
        "crowd_tolerance": profile.get("crowdTolerance", 5),
        "walking_tolerance": profile.get("walkingTolerance", 5),
        "night_activity": profile.get("nightActivity", "moderate"),
        "women_safety_mode": profile.get("womenSafety", False),
        "medical_conditions": profile.get("medicalConditions", ""),
        "age": profile.get("age"),
        "gender": profile.get("gender", ""),
        "travel_frequency": profile.get("travelFrequency", ""),
    }


# ─────────────────────────────────────────────────────────────
# Routes
# ─────────────────────────────────────────────────────────────

@router.post("/profile", status_code=201)
async def save_user_profile(body: UserProfileRequest):
    """
    Save (or fully overwrite) a user profile in Firestore.
    Called at the end of the onboarding wizard to persist all collected data.
    """
    try:
        col = _get_collection()
        now = datetime.utcnow().isoformat()

        data = body.dict(exclude_none=False)
        data["updatedAt"] = now
        if not data.get("createdAt"):
            # Only set createdAt on first write
            existing = _safe_doc(col.document(body.uid).get())
            data["createdAt"] = existing.get("createdAt", now) if existing else now

        col.document(body.uid).set(data, merge=True)

        logger.info(f"User profile saved: uid={body.uid}")
        return {
            "success": True,
            "message": "Profile saved successfully",
            "uid": body.uid,
        }
    except HTTPException:
        raise
    except Exception as exc:
        logger.error(f"save_user_profile error: {exc}")
        raise HTTPException(status_code=500, detail=f"Failed to save profile: {str(exc)}")


@router.get("/profile/{uid}")
async def get_user_profile(uid: str):
    """
    Fetch the full user profile for a given Firebase UID.
    Includes personal details, guardian info, preferences, safety settings.
    Also returns a pre-built recommendation_context used by the AI engine.
    """
    try:
        col = _get_collection()
        doc = col.document(uid).get()
        profile = _safe_doc(doc)

        if not profile:
            raise HTTPException(status_code=404, detail=f"No profile found for uid={uid}")

        return {
            "success": True,
            "data": {
                "profile": profile,
                "recommendation_context": _build_recommendation_context(profile),
            },
        }
    except HTTPException:
        raise
    except Exception as exc:
        logger.error(f"get_user_profile error uid={uid}: {exc}")
        raise HTTPException(status_code=500, detail=f"Failed to fetch profile: {str(exc)}")


@router.put("/profile/{uid}")
async def update_user_profile(uid: str, body: PartialProfileUpdate):
    """
    Partially update specific fields of a user profile.
    Only non-None fields in the request body are written to Firestore.
    """
    try:
        col = _get_collection()

        # Verify the document exists
        existing = _safe_doc(col.document(uid).get())
        if not existing:
            raise HTTPException(status_code=404, detail=f"No profile found for uid={uid}")

        updates = _strip_none(body.dict())
        if not updates:
            return {"success": True, "message": "No fields to update", "uid": uid}

        updates["updatedAt"] = datetime.utcnow().isoformat()
        col.document(uid).update(updates)

        logger.info(f"User profile partially updated: uid={uid}, fields={list(updates.keys())}")
        return {
            "success": True,
            "message": "Profile updated successfully",
            "uid": uid,
            "updated_fields": list(updates.keys()),
        }
    except HTTPException:
        raise
    except Exception as exc:
        logger.error(f"update_user_profile error uid={uid}: {exc}")
        raise HTTPException(status_code=500, detail=f"Failed to update profile: {str(exc)}")


@router.get("/preferences/{uid}")
async def get_user_preferences(uid: str):
    """
    Fetch only the travel preferences and recommendation context for a user.
    This is a lightweight endpoint used by the itinerary generator to
    personalise AI output without loading the full profile.
    """
    try:
        col = _get_collection()
        doc = col.document(uid).get()
        profile = _safe_doc(doc)

        if not profile:
            # Return safe defaults if no profile yet
            return {
                "success": True,
                "data": {
                    "has_profile": False,
                    "recommendation_context": _build_recommendation_context({}),
                },
            }

        return {
            "success": True,
            "data": {
                "has_profile": True,
                "recommendation_context": _build_recommendation_context(profile),
                "onboarding_complete": profile.get("onboardingComplete", False),
            },
        }
    except HTTPException:
        raise
    except Exception as exc:
        logger.error(f"get_user_preferences error uid={uid}: {exc}")
        raise HTTPException(status_code=500, detail=f"Failed to fetch preferences: {str(exc)}")


@router.get("/guardian/{uid}")
async def get_guardian_info(uid: str):
    """
    Fetch the guardian / emergency contact details for a user.
    Used by the SOS service to retrieve contact info without loading the full profile.
    Returns both primary and secondary contacts in a normalised format.
    """
    try:
        col = _get_collection()
        doc = col.document(uid).get()
        profile = _safe_doc(doc)

        if not profile:
            raise HTTPException(status_code=404, detail=f"No profile found for uid={uid}")

        contacts: List[Dict[str, Any]] = []

        # Primary guardian
        if profile.get("guardianName") or profile.get("guardianPhone"):
            contacts.append({
                "name": profile.get("guardianName", "Primary Guardian"),
                "relation": profile.get("guardianRelation", "guardian"),
                "phone": profile.get("guardianPhone", ""),
                "email": profile.get("guardianEmail", ""),
                "priority": 1,
            })

        # Secondary contact
        if profile.get("secondaryName") or profile.get("secondaryPhone"):
            contacts.append({
                "name": profile.get("secondaryName", "Secondary Contact"),
                "relation": "secondary",
                "phone": profile.get("secondaryPhone", ""),
                "email": "",
                "priority": 2,
            })

        return {
            "success": True,
            "data": {
                "uid": uid,
                "user_name": profile.get("fullName", "Traveler"),
                "user_phone": profile.get("phone", ""),
                "blood_group": profile.get("bloodGroup", ""),
                "medical_conditions": profile.get("medicalConditions", ""),
                "contacts": contacts,
                "safety_settings": {
                    "womenSafety": profile.get("womenSafety", False),
                    "liveLocation": profile.get("liveLocation", False),
                    "autoAlert": profile.get("autoAlert", False),
                },
            },
        }
    except HTTPException:
        raise
    except Exception as exc:
        logger.error(f"get_guardian_info error uid={uid}: {exc}")
        raise HTTPException(status_code=500, detail=f"Failed to fetch guardian info: {str(exc)}")


@router.post("/location/{uid}")
async def update_live_location(uid: str, body: LiveLocationUpdate):
    """
    Update the user's live location in Firestore.
    When liveLocation is enabled in safety settings, this is called
    periodically by the frontend so guardians can see the traveler's position.
    """
    try:
        col = _get_collection()

        location_data = {
            "liveLocation_lat": body.lat,
            "liveLocation_lng": body.lng,
            "liveLocation_address": body.address or "",
            "liveLocation_updatedAt": body.timestamp or datetime.utcnow().isoformat(),
            "updatedAt": datetime.utcnow().isoformat(),
        }

        col.document(uid).update(location_data)

        logger.info(f"Live location updated: uid={uid}, lat={body.lat}, lng={body.lng}")
        return {
            "success": True,
            "message": "Location updated",
            "uid": uid,
            "location": {
                "lat": body.lat,
                "lng": body.lng,
                "address": body.address,
                "timestamp": location_data["liveLocation_updatedAt"],
            },
        }
    except HTTPException:
        raise
    except Exception as exc:
        logger.error(f"update_live_location error uid={uid}: {exc}")
        raise HTTPException(status_code=500, detail=f"Failed to update location: {str(exc)}")


@router.delete("/profile/{uid}")
async def delete_user_profile(uid: str):
    """
    Delete a user profile from Firestore.
    Used for account deletion / GDPR right to erasure.
    """
    try:
        col = _get_collection()
        existing = _safe_doc(col.document(uid).get())
        if not existing:
            raise HTTPException(status_code=404, detail=f"No profile found for uid={uid}")

        col.document(uid).delete()
        logger.info(f"User profile deleted: uid={uid}")
        return {"success": True, "message": "Profile deleted", "uid": uid}
    except HTTPException:
        raise
    except Exception as exc:
        logger.error(f"delete_user_profile error uid={uid}: {exc}")
        raise HTTPException(status_code=500, detail=f"Failed to delete profile: {str(exc)}")
