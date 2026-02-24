"""
Itinerary API Routes

Endpoints:
- POST /api/generate-itinerary: Generate AI-powered itinerary
- POST /api/replan: Replan existing itinerary
"""

from fastapi import APIRouter, HTTPException, Depends
from typing import Dict, Any
from datetime import datetime
import uuid

from app.models.schemas import (
    ItineraryRequest,
    ReplanRequest,
    ItineraryResponse,
)
from app.services.claude_service import get_claude_service
from app.services.firebase_service import FirebaseService
from app.services.route_optimizer import get_route_optimizer
from app.services.safety_service import get_safety_service
from app.utils.exceptions import ValidationError, NotFoundError
from app.utils.logging import logger, log_api_call, log_execution_time
from app.utils.responses import success_response, error_response, created_response
from app.utils.validators import validate_trip_data

router = APIRouter(prefix="/api", tags=["itinerary"])


@router.post("/generate-itinerary", response_model=Dict[str, Any])
@log_api_call
@log_execution_time
async def generate_itinerary(request: ItineraryRequest):
    """
    Generate a personalized travel itinerary using AI.

    Takes into account:
    - Destination and duration
    - User interests and budget
    - Mood and travel persona
    - Safety mode for solo travelers
    """
    try:
        logger.info(
            "Starting itinerary generation",
            destination=request.destination,
            duration=request.duration,
            interests=request.interests
        )

        claude_service = get_claude_service()
        safety_service = get_safety_service()
        route_optimizer = get_route_optimizer()

        # Prepare request data for Claude
        # Fields are plain strings (normalised by ItineraryRequest validators)
        request_data = {
            "destination": request.destination,
            "duration": request.duration,
            "interests": list(request.interests),
            "budget_range": request.budget_range,
            "mood": request.mood,
            "persona": request.persona,
            "safety_mode": request.safety_mode,
            "start_date": request.start_date,
            "travel_mode": request.travel_mode,  # relaxed | balanced | fast
        }

        # Generate itinerary using Claude
        itinerary = await claude_service.generate_itinerary(request_data)

        # Add trip ID
        trip_id = str(uuid.uuid4())
        itinerary["trip_id"] = trip_id
        itinerary["created_at"] = datetime.utcnow().isoformat()

        # Enhance with safety information
        safety_info = safety_service.get_city_safety_info(request.destination)
        if "safety_info" not in itinerary:
            itinerary["safety_info"] = safety_info

        # Apply additional safety filtering if safety mode is enabled
        if request.safety_mode:
            for day in itinerary.get("days", []):
                day["places"] = safety_service.filter_safe_places(
                    day.get("places", []),
                    request.destination,
                    safety_mode=True
                )

        # Optimize routes for each day
        all_places = []
        for day in itinerary.get("days", []):
            all_places.extend(day.get("places", []))

        if all_places:
            # Re-cluster and optimize using both mood and explicit travel_mode
            optimized_days = route_optimizer.optimize_itinerary(
                all_places,
                request.duration,
                request.mood,
                travel_mode=request.travel_mode,
            )

            # Update itinerary with optimized routes
            for i, day in enumerate(itinerary.get("days", [])):
                if i < len(optimized_days):
                    day["places"] = optimized_days[i]
                    day["total_walking_distance"] = route_optimizer.calculate_total_distance(
                        optimized_days[i]
                    )

        logger.info(
            "Itinerary generation completed",
            trip_id=trip_id,
            destination=request.destination,
            duration=request.duration
        )

        return success_response(
            data=itinerary,
            message="Itinerary generated successfully"
        )

    except ValidationError as e:
        logger.warning(
            "Validation error in itinerary generation",
            error=str(e)
        )
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        logger.error(
            "Error in itinerary generation",
            error=str(e)
        )
        raise HTTPException(status_code=500, detail="Failed to generate itinerary")


@router.post("/replan", response_model=Dict[str, Any])
@log_api_call
@log_execution_time
async def replan_itinerary(request: ReplanRequest):
    """
    Replan an existing itinerary when user skips places or days.

    Redistributes remaining attractions optimally while:
    - Maintaining route optimization
    - Keeping fatigue-aware scheduling
    - Preserving safety considerations
    """
    try:
        logger.info(
            "Starting itinerary replanning",
            trip_id=request.trip_id,
            skipped_places=len(request.skipped_places),
            skipped_days=len(request.skipped_days)
        )

        claude_service = get_claude_service()
        firebase_service = FirebaseService()

        # Get the original itinerary
        original_itinerary = await firebase_service.get_trip(request.trip_id)

        if not original_itinerary:
            logger.warning(
                "Trip not found for replanning",
                trip_id=request.trip_id
            )
            raise NotFoundError("Trip")

        # Replan using Claude
        updated_itinerary = await claude_service.replan_itinerary(
            original_itinerary.get("itinerary", {}),
            request.skipped_places,
            request.skipped_days,
            request.new_preferences
        )

        # Update the trip in database
        await firebase_service.update_trip(
            request.trip_id,
            {"itinerary": updated_itinerary}
        )

        updated_itinerary["trip_id"] = request.trip_id
        updated_itinerary["replanned_at"] = datetime.utcnow().isoformat()

        logger.info(
            "Itinerary replanning completed",
            trip_id=request.trip_id
        )

        return success_response(
            data=updated_itinerary,
            message="Itinerary replanned successfully"
        )

    except NotFoundError:
        raise
    except ValidationError as e:
        logger.warning(
            "Validation error in itinerary replanning",
            error=str(e)
        )
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        logger.error(
            "Error in itinerary replanning",
            error=str(e),
            trip_id=request.trip_id
        )
        raise HTTPException(status_code=500, detail="Failed to replan itinerary")


@router.get("/safety-info/{city}")
@log_api_call
async def get_safety_info(city: str):
    """Get safety information for a specific city"""
    try:
        logger.info(
            "Getting safety info",
            city=city
        )

        safety_service = get_safety_service()
        safety_info = safety_service.get_city_safety_info(city)

        logger.info(
            "Safety info retrieved",
            city=city
        )

        return success_response(
            data=safety_info,
            message=f"Safety information for {city} retrieved successfully"
        )
    except Exception as e:
        logger.error(
            "Error getting safety info",
            city=city,
            error=str(e)
        )
        raise HTTPException(status_code=500, detail="Failed to get safety information")


@router.get("/cultural-tips/{destination}")
@log_api_call
async def get_cultural_tips(destination: str):
    """Get cultural etiquette tips for a destination"""
    try:
        logger.info(
            "Getting cultural tips",
            destination=destination
        )

        claude_service = get_claude_service()
        tips = await claude_service.get_cultural_tips(destination)

        logger.info(
            "Cultural tips retrieved",
            destination=destination
        )

        return success_response(
            data=tips,
            message=f"Cultural tips for {destination} retrieved successfully"
        )
    except Exception as e:
        logger.error(
            "Error getting cultural tips",
            destination=destination,
            error=str(e)
        )
        raise HTTPException(status_code=500, detail="Failed to get cultural tips")
