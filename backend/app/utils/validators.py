"""
Request/Response validators for the application
"""

from typing import Any, Dict, List, Optional, Union
from pydantic import BaseModel, Field, validator
from datetime import datetime
import re


class BaseValidator(BaseModel):
    """Base validator class"""
    class Config:
        # Allow extra fields but ignore them
        extra = "ignore"
        # Enable ORM mode
        from_attributes = True


class TripValidator(BaseValidator):
    """Validator for trip-related data"""
    destination: str = Field(..., min_length=1, max_length=200, description="Destination name")
    days: int = Field(..., ge=1, le=30, description="Number of days for the trip")
    interests: List[str] = Field(default_factory=list, description="List of interests")
    mood: str = Field(default="", description="Travel mood")
    budget: str = Field(..., description="Budget level")
    travelers: str = Field(..., description="Traveler type")
    special_requests: str = Field(default="", description="Special requests")
    coordinates: Optional[Dict[str, float]] = Field(default=None, description="Geographic coordinates")
    
    @validator('destination')
    def validate_destination(cls, v):
        if not v.strip():
            raise ValueError('Destination cannot be empty')
        return v.strip()
    
    @validator('budget')
    def validate_budget(cls, v):
        valid_budgets = ['budget', 'moderate', 'luxury']
        if v not in valid_budgets:
            raise ValueError(f'Budget must be one of {valid_budgets}')
        return v
    
    @validator('travelers')
    def validate_travelers(cls, v):
        valid_travelers = ['solo', 'couple', 'group']
        if v not in valid_travelers:
            raise ValueError(f'Travelers must be one of {valid_travelers}')
        return v


class NoteValidator(BaseValidator):
    """Validator for note-related data"""
    id: Optional[str] = Field(None, description="Note ID")
    trip_id: Optional[str] = Field(None, description="Associated trip ID")
    title: str = Field(..., min_length=1, max_length=200, description="Note title")
    content: str = Field(..., min_length=1, description="Note content")
    tags: List[str] = Field(default_factory=list, description="Note tags")
    location: Optional[Dict[str, float]] = Field(default=None, description="Location coordinates")
    created_at: Optional[datetime] = Field(None, description="Creation timestamp")
    updated_at: Optional[datetime] = Field(None, description="Update timestamp")
    
    @validator('title')
    def validate_title(cls, v):
        if not v.strip():
            raise ValueError('Title cannot be empty')
        return v.strip()


class GuideValidator(BaseValidator):
    """Validator for guide-related data"""
    name: str = Field(..., min_length=1, max_length=100, description="Guide name")
    city: str = Field(..., min_length=1, max_length=100, description="City where guide operates")
    languages: List[str] = Field(default_factory=list, description="Languages spoken")
    specialties: List[str] = Field(default_factory=list, description="Specialties")
    rating: Optional[float] = Field(None, ge=0, le=5, description="Guide rating")
    price_per_hour: Optional[float] = Field(None, ge=0, description="Price per hour")
    bio: str = Field(default="", description="Guide biography")
    contact_info: Optional[Dict[str, str]] = Field(default=None, description="Contact information")
    
    @validator('rating')
    def validate_rating(cls, v):
        if v is not None and (v < 0 or v > 5):
            raise ValueError('Rating must be between 0 and 5')
        return v


class BookingValidator(BaseValidator):
    """Validator for booking-related data"""
    guide_id: str = Field(..., description="Guide ID")
    user_id: str = Field(..., description="User ID")
    trip_id: str = Field(..., description="Trip ID")
    start_date: datetime = Field(..., description="Booking start date")
    end_date: datetime = Field(..., description="Booking end date")
    status: str = Field(default="pending", description="Booking status")
    notes: str = Field(default="", description="Additional notes")
    
    @validator('status')
    def validate_status(cls, v):
        valid_statuses = ['pending', 'confirmed', 'cancelled', 'completed']
        if v not in valid_statuses:
            raise ValueError(f'Status must be one of {valid_statuses}')
        return v


class SafetyValidator(BaseValidator):
    """Validator for safety-related data"""
    city: str = Field(..., min_length=1, max_length=100, description="City name")
    crime_level: Optional[str] = Field(None, description="Crime level (low, medium, high)")
    safety_tips: List[str] = Field(default_factory=list, description="Safety tips")
    emergency_numbers: Optional[Dict[str, str]] = Field(default=None, description="Emergency numbers")
    weather_alerts: Optional[List[Dict[str, Any]]] = Field(default=None, description="Weather alerts")
    
    @validator('crime_level')
    def validate_crime_level(cls, v):
        if v is not None:
            valid_levels = ['low', 'medium', 'high', 'very_high']
            if v not in valid_levels:
                raise ValueError(f'Crime level must be one of {valid_levels}')
        return v


class UserValidator(BaseValidator):
    """Validator for user-related data"""
    email: str = Field(..., description="User email")
    display_name: Optional[str] = Field(None, description="Display name")
    preferences: Optional[Dict[str, Any]] = Field(default=None, description="User preferences")
    
    @validator('email')
    def validate_email(cls, v):
        email_regex = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
        if not re.match(email_regex, v):
            raise ValueError('Invalid email format')
        return v.lower().strip()


class ReviewValidator(BaseValidator):
    """Validator for review-related data"""
    entity_id: str = Field(..., description="Entity being reviewed (guide, gem, etc.)")
    entity_type: str = Field(..., description="Type of entity being reviewed")
    user_id: str = Field(..., description="Reviewer user ID")
    rating: int = Field(..., ge=1, le=5, description="Rating (1-5)")
    comment: str = Field(default="", description="Review comment")
    created_at: Optional[datetime] = Field(None, description="Review timestamp")
    
    @validator('rating')
    def validate_rating(cls, v):
        if v < 1 or v > 5:
            raise ValueError('Rating must be between 1 and 5')
        return v


def validate_and_clean_data(model_class, data: Dict[str, Any]) -> BaseModel:
    """
    Validate and clean input data using Pydantic model
    """
    try:
        validated_data = model_class(**data)
        return validated_data
    except Exception as e:
        raise ValueError(f"Validation failed: {str(e)}")


def validate_trip_data(data: Dict[str, Any]) -> TripValidator:
    """Validate trip data"""
    return validate_and_clean_data(TripValidator, data)


def validate_note_data(data: Dict[str, Any]) -> NoteValidator:
    """Validate note data"""
    return validate_and_clean_data(NoteValidator, data)


def validate_guide_data(data: Dict[str, Any]) -> GuideValidator:
    """Validate guide data"""
    return validate_and_clean_data(GuideValidator, data)


def validate_booking_data(data: Dict[str, Any]) -> BookingValidator:
    """Validate booking data"""
    return validate_and_clean_data(BookingValidator, data)


def validate_safety_data(data: Dict[str, Any]) -> SafetyValidator:
    """Validate safety data"""
    return validate_and_clean_data(SafetyValidator, data)


def validate_user_data(data: Dict[str, Any]) -> UserValidator:
    """Validate user data"""
    return validate_and_clean_data(UserValidator, data)


def validate_review_data(data: Dict[str, Any]) -> ReviewValidator:
    """Validate review data"""
    return validate_and_clean_data(ReviewValidator, data)