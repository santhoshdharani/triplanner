"""
Guides API Routes

Endpoints:
- GET /api/guides/{city}: Get guides for a city
- POST /api/guides/register: Register a new guide
- GET /api/guides/profile/{guide_id}: Get guide profile
"""

from fastapi import APIRouter, HTTPException, Query
from typing import Dict, Any, List
from datetime import datetime

from app.models.schemas import GuideRegistration
from app.services.firebase_service import FirebaseService

router = APIRouter(prefix="/api", tags=["guides"])


@router.get("/guides/{city}", response_model=List[Dict[str, Any]])
async def get_guides_by_city(city: str, min_rating: float = Query(None, ge=0, le=5), max_price: float = Query(None, ge=0), language: str = Query(None), specialty: str = Query(None), sort_by: str = Query("rating", regex="^(rating|price|experience|reviews)$"), sort_order: str = Query("desc", regex="^(asc|desc)$")):
    """
    Get all registered local guides for a specific city.
    
    Returns verified guides with their:
    - Profile information
    - Languages spoken
    - Specialties
    - Ratings and reviews
    - Filtering and sorting options
    """
    try:
        firebase_service = FirebaseService()
        
        # Build filters
        filters = {}
        if min_rating is not None:
            filters["min_rating"] = min_rating
        if max_price is not None:
            filters["max_price"] = max_price
        if language:
            filters["language"] = language
        if specialty:
            filters["specialty"] = specialty
        filters["sort_by"] = sort_by
        filters["sort_order"] = sort_order
        
        guides = await firebase_service.get_guides_by_city(city, filters)
        
        return guides
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/guides/register", response_model=Dict[str, Any])
async def register_guide(request: GuideRegistration):
    """
    Register as a local guide.
    
    New guides start as unverified and require admin approval.
    """
    try:
        firebase_service = FirebaseService()
        
        guide_data = {
            "name": request.name,
            "email": request.email,
            "city": request.city,
            "languages": request.languages,
            "experience_years": request.experience_years,
            "specialties": request.specialties,
            "contact_phone": request.contact_phone,
            "bio": request.bio
        }
        
        guide_id = await firebase_service.register_guide(guide_data)
        
        return {
            "success": True,
            "guide_id": guide_id,
            "message": "Registration submitted. Pending verification.",
            "status": "pending_verification"
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/guides/profile/{guide_id}", response_model=Dict[str, Any])
async def get_guide_profile(guide_id: str):
    """
    Get detailed profile of a specific guide.
    """
    try:
        firebase_service = FirebaseService()
        
        guide = await firebase_service.get_guide(guide_id)
        
        if not guide:
            raise HTTPException(status_code=404, detail="Guide not found")
        
        return guide
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/guides/{guide_id}/book")
async def book_guide(guide_id: str, data: Dict[str, Any]):
    """
    Request to book a guide for a trip.
    """
    try:
        firebase_service = FirebaseService()
        guide = await firebase_service.get_guide(guide_id)
        
        if not guide:
            raise HTTPException(status_code=404, detail="Guide not found")
        
        if not guide.get("verified", False):
            raise HTTPException(status_code=400, detail="Guide not verified")
        
        # Create booking request
        booking_data = {
            "guideId": guide_id,
            "userId": data.get("userId", ""),
            "tripId": data.get("tripId", ""),
            "startDate": data.get("startDate"),
            "endDate": data.get("endDate"),
            "duration": data.get("duration"),
            "numPeople": data.get("numPeople", 1),
            "specialRequests": data.get("specialRequests", ""),
            "totalAmount": data.get("totalAmount", 0),
            "currency": data.get("currency", "USD"),
            "status": "pending",
            "createdAt": datetime.utcnow(),
        }
        
        booking_id = await firebase_service.create_booking(booking_data)
        
        return {
            "success": True,
            "bookingId": booking_id,
            "status": "Booking request submitted",
            "guideContact": guide.get("contactEmail", guide.get("email", "Not available"))
        }
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/guides/{guide_id}/review")
async def review_guide(guide_id: str, data: Dict[str, Any]):
    """
    Submit a review for a guide.
    """
    try:
        firebase_service = FirebaseService()
        guide = await firebase_service.get_guide(guide_id)
        
        if not guide:
            raise HTTPException(status_code=404, detail="Guide not found")
        
        # Validate review data
        rating = data.get("rating")
        comment = data.get("comment")
        user_id = data.get("userId", "anonymous")
        
        if not rating or not comment:
            raise HTTPException(status_code=400, detail="Rating and comment are required")
        
        if not (1 <= rating <= 5):
            raise HTTPException(status_code=400, detail="Rating must be between 1 and 5")
        
        # Create review record
        review_id = await firebase_service.add_guide_review(guide_id, user_id, rating, comment)
        
        return {
            "success": True,
            "reviewId": review_id,
            "message": "Review submitted successfully"
        }
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/guides/{guide_id}/reviews")
async def get_guide_reviews(guide_id: str):
    """
    Get all reviews for a specific guide.
    """
    try:
        firebase_service = FirebaseService()
        reviews = await firebase_service.get_guide_reviews(guide_id)
        guide = await firebase_service.get_guide(guide_id)
        
        # Calculate average rating from actual reviews if available
        avg_rating = 0.0
        if reviews:
            total_rating = sum(review.get("rating", 0) for review in reviews)
            avg_rating = total_rating / len(reviews)
        
        return {
            "guideId": guide_id,
            "reviews": reviews,
            "averageRating": round(avg_rating, 2) if reviews else 0.0,
            "totalReviews": len(reviews)
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/guides/cities", response_model=List[str])
async def get_available_cities():
    """
    Get list of cities with registered guides.
    """
    # For now, return a static list. Can be made dynamic with Firebase query
    return [
        "Paris",
        "Tokyo",
        "Bangkok",
        "Rome",
        "Barcelona",
        "New York",
        "London",
        "Sydney",
        "Dubai",
        "Singapore"
    ]


@router.get("/guides/top-rated")
async def get_top_rated_guides(limit: int = Query(10, ge=1, le=50)):
    """
    Get top-rated guides across all cities.
    """
    try:
        firebase_service = FirebaseService()
        guides = await firebase_service.get_top_rated_guides(limit)
        return guides
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/guides/premium")
async def get_premium_guides(city: str = Query(None)):
    """
    Get premium verified guides, optionally filtered by city.
    """
    try:
        firebase_service = FirebaseService()
        guides = await firebase_service.get_premium_guides(city)
        return guides
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))