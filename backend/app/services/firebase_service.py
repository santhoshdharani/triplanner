import firebase_admin
from firebase_admin import credentials, firestore
from typing import Dict, List, Any, Optional
from datetime import datetime
import uuid
import math
from app.config import get_settings

settings = get_settings()

# Initialize Firebase
_firebase_app = None
_db = None


def init_firebase():
    global _firebase_app, _db
    
    if _firebase_app is not None:
        return _db
    
    try:
        # Try using credentials file path first
        if settings.firebase_credentials_path:
            cred = credentials.Certificate(settings.firebase_credentials_path)
        else:
            # Use environment variables
            cred_dict = {
                "type": "service_account",
                "project_id": settings.firebase_project_id,
                "private_key": settings.firebase_private_key,
                "client_email": settings.firebase_client_email,
                "token_uri": "https://oauth2.googleapis.com/token",
            }
            cred = credentials.Certificate(cred_dict)
        
        _firebase_app = firebase_admin.initialize_app(cred)
        _db = firestore.client()
        return _db
    except Exception as e:
        print(f"Firebase initialization error: {e}")
        # Return mock for development without Firebase
        return None


def get_db():
    global _db
    if _db is None:
        init_firebase()
    return _db


class FirebaseService:
    """Service class for Firebase Firestore operations"""
    
    @staticmethod
    def generate_id() -> str:
        return str(uuid.uuid4())
    
    # ==================== TRIPS ====================
    
    @staticmethod
    async def save_trip(user_id: str, destination: str, duration: int, itinerary: Dict[str, Any]) -> str:
        """Save a trip itinerary to Firestore"""
        db = get_db()
        if db is None:
            # Return mock ID for development
            return FirebaseService.generate_id()
        
        trip_id = FirebaseService.generate_id()
        trip_data = {
            "tripId": trip_id,
            "userId": user_id,
            "destination": destination,
            "duration": duration,
            "itinerary": itinerary,
            "createdAt": datetime.utcnow(),
            "updatedAt": datetime.utcnow(),
        }
        
        db.collection("trips").document(trip_id).set(trip_data)
        return trip_id
    
    @staticmethod
    async def get_trip(trip_id: str) -> Optional[Dict[str, Any]]:
        """Get a trip by ID"""
        db = get_db()
        if db is None:
            return None
        
        doc = db.collection("trips").document(trip_id).get()
        if doc.exists:
            return doc.to_dict()
        return None
    
    @staticmethod
    async def get_user_trips(user_id: str) -> List[Dict[str, Any]]:
        """Get all trips for a user"""
        db = get_db()
        if db is None:
            return []
        
        trips = db.collection("trips").where("userId", "==", user_id).stream()
        return [trip.to_dict() for trip in trips]
    
    @staticmethod
    async def update_trip(trip_id: str, updates: Dict[str, Any]) -> bool:
        """Update a trip"""
        db = get_db()
        if db is None:
            return True
        
        updates["updatedAt"] = datetime.utcnow()
        db.collection("trips").document(trip_id).update(updates)
        return True
    
    @staticmethod
    async def delete_trip(trip_id: str) -> bool:
        """Delete a trip"""
        db = get_db()
        if db is None:
            return True
        
        db.collection("trips").document(trip_id).delete()
        return True
    
    # ==================== GUIDES ====================
    
    @staticmethod
    async def register_guide(guide_data: Dict[str, Any]) -> str:
        """Register a new local guide"""
        db = get_db()
        guide_id = FirebaseService.generate_id()
        
        guide_doc = {
            "guideId": guide_id,
            "name": guide_data["name"],
            "email": guide_data["email"],
            "city": guide_data["city"].lower(),
            "languages": guide_data["languages"],
            "experienceYears": guide_data.get("experience_years", 0),
            "specialties": guide_data.get("specialties", []),
            "contactPhone": guide_data.get("contact_phone"),
            "bio": guide_data.get("bio"),
            "pricePerHour": guide_data.get("price_per_hour", 0),
            "availability": guide_data.get("availability", []),
            "certifications": guide_data.get("certifications", []),
            "profilePictureUrl": guide_data.get("profile_picture_url", ""),
            "rating": 0.0,
            "reviewCount": 0,
            "totalBookings": 0,
            "responseRate": 0.0,  # Percentage of inquiries responded to
            "responseTime": 0.0,  # Average response time in hours
            "verified": False,
            "premium": False,  # Premium verified status
            "createdAt": datetime.utcnow(),
            "updatedAt": datetime.utcnow(),
        }
        
        if db:
            db.collection("guides").document(guide_id).set(guide_doc)
        
        return guide_id
    
    @staticmethod
    async def get_guides_by_city(city: str, filters: Dict[str, Any] = None) -> List[Dict[str, Any]]:
        """Get all guides for a specific city with optional filtering and sorting"""
        db = get_db()
        if db is None:
            # Return mock data for development
            return [
                {
                    "guideId": "mock-guide-1",
                    "name": "Local Expert",
                    "city": city,
                    "languages": ["English", "Local Language"],
                    "experienceYears": 5,
                    "specialties": ["Culture", "Food Tours"],
                    "pricePerHour": 35,
                    "rating": 4.8,
                    "reviewCount": 24,
                    "responseRate": 95,
                    "verified": True,
                    "premium": True,
                    "bio": "Professional guide with deep local knowledge",
                    "profilePictureUrl": "https://example.com/avatar.jpg",
                },
                {
                    "guideId": "mock-guide-2",
                    "name": "Cultural Insider",
                    "city": city,
                    "languages": ["English", "French", "Local Language"],
                    "experienceYears": 8,
                    "specialties": ["History", "Architecture"],
                    "pricePerHour": 45,
                    "rating": 4.9,
                    "reviewCount": 42,
                    "responseRate": 98,
                    "verified": True,
                    "premium": True,
                    "bio": "Historian with passion for local stories",
                    "profilePictureUrl": "https://example.com/avatar2.jpg",
                }
            ]
        
        query = db.collection("guides").where("city", "==", city.lower()).where("verified", "==", True)
        
        # Apply filters if provided
        if filters:
            if filters.get("min_rating"):
                query = query.where("rating", ">=", filters["min_rating"])
            if filters.get("max_price"):
                query = query.where("pricePerHour", "<=", filters["max_price"])
            if filters.get("language"):
                query = query.where("languages", "array_contains", filters["language"])
            if filters.get("specialty"):
                query = query.where("specialties", "array_contains", filters["specialty"])
        
        guides = query.stream()
        guides_list = [guide.to_dict() for guide in guides]
        
        # Sort by various criteria
        sort_by = filters.get("sort_by", "rating") if filters else "rating"
        reverse_sort = filters.get("sort_order", "desc") == "desc" if filters else True
        
        if sort_by == "rating":
            guides_list.sort(key=lambda x: x.get("rating", 0), reverse=reverse_sort)
        elif sort_by == "price":
            guides_list.sort(key=lambda x: x.get("pricePerHour", 0), reverse=reverse_sort)
        elif sort_by == "experience":
            guides_list.sort(key=lambda x: x.get("experienceYears", 0), reverse=reverse_sort)
        elif sort_by == "reviews":
            guides_list.sort(key=lambda x: x.get("reviewCount", 0), reverse=reverse_sort)
        
        return guides_list
    
    @staticmethod
    async def get_guide(guide_id: str) -> Optional[Dict[str, Any]]:
        """Get a guide by ID"""
        db = get_db()
        if db is None:
            return None
        
        doc = db.collection("guides").document(guide_id).get()
        if doc.exists:
            return doc.to_dict()
        return None

    @staticmethod
    async def update_guide(guide_id: str, updates: Dict[str, Any]) -> bool:
        """Update a guide's profile"""
        db = get_db()
        if db is None:
            return True
        
        updates["updatedAt"] = datetime.utcnow()
        db.collection("guides").document(guide_id).update(updates)
        return True

    @staticmethod
    async def get_top_rated_guides(limit: int = 10) -> List[Dict[str, Any]]:
        """Get top-rated guides across all cities"""
        db = get_db()
        if db is None:
            return []
        
        guides = (
            db.collection("guides")
            .where("verified", "==", True)
            .where("rating", ">=", 4.0)
            .order_by("rating", direction=firestore.Query.DESCENDING)
            .limit(limit)
            .stream()
        )
        return [guide.to_dict() for guide in guides]

    @staticmethod
    async def get_premium_guides(city: str = None) -> List[Dict[str, Any]]:
        """Get premium verified guides"""
        db = get_db()
        if db is None:
            return []
        
        query = db.collection("guides").where("premium", "==", True).where("verified", "==", True)
        if city:
            query = query.where("city", "==", city.lower())
        
        guides = query.stream()
        return [guide.to_dict() for guide in guides]

    # ==================== BOOKINGS ====================
    
    @staticmethod
    async def create_booking(booking_data: Dict[str, Any]) -> str:
        """Create a new guide booking"""
        db = get_db()
        booking_id = FirebaseService.generate_id()
        
        booking_doc = {
            "bookingId": booking_id,
            "guideId": booking_data["guideId"],
            "userId": booking_data["userId"],
            "tripId": booking_data.get("tripId"),
            "startDate": booking_data["startDate"],
            "endDate": booking_data["endDate"],
            "duration": booking_data.get("duration", 0),
            "numPeople": booking_data.get("numPeople", 1),
            "specialRequests": booking_data.get("specialRequests", ""),
            "status": booking_data.get("status", "pending"),
            "totalAmount": booking_data.get("totalAmount", 0),
            "currency": booking_data.get("currency", "USD"),
            "paymentStatus": booking_data.get("paymentStatus", "pending"),
            "createdAt": datetime.utcnow(),
            "updatedAt": datetime.utcnow(),
        }
        
        if db:
            db.collection("bookings").document(booking_id).set(booking_doc)
        
        return booking_id

    @staticmethod
    async def get_bookings_by_guide(guide_id: str) -> List[Dict[str, Any]]:
        """Get all bookings for a guide"""
        db = get_db()
        if db is None:
            return []
        
        bookings = (
            db.collection("bookings")
            .where("guideId", "==", guide_id)
            .order_by("startDate")
            .stream()
        )
        return [booking.to_dict() for booking in bookings]

    @staticmethod
    async def get_bookings_by_user(user_id: str) -> List[Dict[str, Any]]:
        """Get all bookings for a user"""
        db = get_db()
        if db is None:
            return []
        
        bookings = (
            db.collection("bookings")
            .where("userId", "==", user_id)
            .order_by("startDate", direction=firestore.Query.DESCENDING)
            .stream()
        )
        return [booking.to_dict() for booking in bookings]

    @staticmethod
    async def update_booking_status(booking_id: str, status: str) -> bool:
        """Update booking status"""
        db = get_db()
        if db is None:
            return True
        
        db.collection("bookings").document(booking_id).update({
            "status": status,
            "updatedAt": datetime.utcnow()
        })
        return True

    # ==================== REVIEWS ====================
    
    @staticmethod
    async def add_guide_review(guide_id: str, user_id: str, rating: float, comment: str) -> str:
        """Add a review for a guide"""
        db = get_db()
        review_id = FirebaseService.generate_id()
        
        review_doc = {
            "reviewId": review_id,
            "guideId": guide_id,
            "userId": user_id,
            "rating": rating,
            "comment": comment,
            "createdAt": datetime.utcnow(),
        }
        
        if db:
            # Save the review
            db.collection("guide_reviews").document(review_id).set(review_doc)
            
            # Update the guide's rating and review count
            guide_doc = db.collection("guides").document(guide_id).get()
            if guide_doc.exists:
                guide_data = guide_doc.to_dict()
                old_rating = guide_data.get("rating", 0.0)
                old_count = guide_data.get("reviewCount", 0)
                
                new_count = old_count + 1
                new_rating = ((old_rating * old_count) + rating) / new_count
                
                db.collection("guides").document(guide_id).update({
                    "rating": new_rating,
                    "reviewCount": new_count,
                    "updatedAt": datetime.utcnow()
                })
        
        return review_id

    @staticmethod
    async def get_guide_reviews(guide_id: str) -> List[Dict[str, Any]]:
        """Get all reviews for a guide"""
        db = get_db()
        if db is None:
            return []
        
        reviews = (
            db.collection("guide_reviews")
            .where("guideId", "==", guide_id)
            .order_by("createdAt", direction=firestore.Query.DESCENDING)
            .stream()
        )
        return [review.to_dict() for review in reviews]

    @staticmethod
    async def get_user_guide_reviews(user_id: str) -> List[Dict[str, Any]]:
        """Get all reviews submitted by a user"""
        db = get_db()
        if db is None:
            return []
        
        reviews = (
            db.collection("guide_reviews")
            .where("userId", "==", user_id)
            .order_by("createdAt", direction=firestore.Query.DESCENDING)
            .stream()
        )
        return [review.to_dict() for review in reviews]

    @staticmethod
    async def add_gem_review(gem_id: str, user_id: str, rating: float, comment: str) -> str:
        """Add a review for a hidden gem"""
        db = get_db()
        review_id = FirebaseService.generate_id()
        
        review_doc = {
            "reviewId": review_id,
            "gemId": gem_id,
            "userId": user_id,
            "rating": rating,
            "comment": comment,
            "createdAt": datetime.utcnow(),
        }
        
        if db:
            db.collection("gem_reviews").document(review_id).set(review_doc)
        
        return review_id
    
    @staticmethod
    async def get_gem_reviews(gem_id: str) -> List[Dict[str, Any]]:
        """Get all reviews for a hidden gem"""
        db = get_db()
        if db is None:
            return []
        
        reviews = db.collection("gem_reviews").where("gemId", "==", gem_id).stream()
        return [review.to_dict() for review in reviews]
    
    @staticmethod
    async def upvote_gem(gem_id: str, user_id: str) -> bool:
        """Upvote a hidden gem"""
        db = get_db()
        if db is None:
            return True
        
        # Check if already upvoted
        vote_id = f"{gem_id}_{user_id}"
        vote_ref = db.collection("gem_upvotes").document(vote_id)
        vote_doc = vote_ref.get()
        
        if vote_doc.exists:
            # Remove upvote (toggle)
            vote_ref.delete()
            db.collection("hidden_gems").document(gem_id).update({
                "upvotes": firestore.Increment(-1)
            })
            return False  # Removed
        else:
            vote_ref.set({"gemId": gem_id, "userId": user_id, "createdAt": datetime.utcnow()})
            db.collection("hidden_gems").document(gem_id).update({
                "upvotes": firestore.Increment(1)
            })
            return True  # Added
    
    # ==================== HIDDEN GEMS ====================
    
    @staticmethod
    async def add_hidden_gem(gem_data: Dict[str, Any]) -> str:
        """Add a new hidden gem"""
        db = get_db()
        gem_id = FirebaseService.generate_id()
        
        gem_doc = {
            "gemId": gem_id,
            "name": gem_data["name"],
            "city": gem_data["city"].lower(),
            "description": gem_data["description"],
            "category": gem_data["category"],
            "location": gem_data["location"],
            "bestTimeToVisit": gem_data.get("best_time_to_visit"),
            "localTip": gem_data.get("local_tip"),
            "submittedBy": gem_data["submitted_by"],
            "rating": gem_data.get("rating", 4.0),
            "popularityScore": gem_data.get("popularity_score", 10),
            "createdAt": datetime.utcnow(),
            "approved": False,
        }
        
        # Calculate inverse popularity rank
        popularity = gem_doc["popularityScore"]
        rating = gem_doc["rating"]
        gem_doc["inversePopularityRank"] = rating * (1 / math.log(popularity + 2))
        
        if db:
            db.collection("hidden_gems").document(gem_id).set(gem_doc)
        
        return gem_id
    
    @staticmethod
    async def get_hidden_gems_by_city(city: str, limit: int = 20) -> List[Dict[str, Any]]:
        """Get hidden gems for a city, sorted by inverse popularity"""
        db = get_db()
        if db is None:
            # Return mock data for development
            return [
                {
                    "gemId": "mock-gem-1",
                    "name": "Secret Garden Cafe",
                    "city": city,
                    "description": "A hidden cafe with amazing local coffee",
                    "category": "food",
                    "rating": 4.9,
                    "popularityScore": 15,
                    "inversePopularityRank": 4.9 * (1 / math.log(17)),
                    "localTip": "Ask for the house special",
                },
                {
                    "gemId": "mock-gem-2",
                    "name": "Sunset View Point",
                    "city": city,
                    "description": "Locals' favorite spot for sunset",
                    "category": "nature",
                    "rating": 4.7,
                    "popularityScore": 8,
                    "inversePopularityRank": 4.7 * (1 / math.log(10)),
                    "localTip": "Come 30 min before sunset",
                },
            ]
        
        gems = (
            db.collection("hidden_gems")
            .where("city", "==", city.lower())
            .where("approved", "==", True)
            .order_by("inversePopularityRank", direction=firestore.Query.DESCENDING)
            .limit(limit)
            .stream()
        )
        return [gem.to_dict() for gem in gems]
    
    # ==================== NOTES ====================
    
    @staticmethod
    async def create_note(note_data: Dict[str, Any]) -> str:
        """Create a new note with advanced features"""
        db = get_db()
        note_id = FirebaseService.generate_id()
        
        note_doc = {
            "noteId": note_id,
            "userId": note_data.get("userId", ""),
            "tripId": note_data.get("tripId", "general"),
            "title": note_data.get("title", ""),
            "content": note_data.get("content", ""),
            "richText": note_data.get("richText", ""),  # HTML formatted content
            "tags": note_data.get("tags", []),
            "linkedLocation": note_data.get("linkedLocation"),
            "color": note_data.get("color", "amber"),
            "isPinned": note_data.get("isPinned", False),
            "images": note_data.get("images", []),  # URLs or base64 images
            "voiceNoteUrl": note_data.get("voiceNoteUrl", ""),
            "reminderTime": note_data.get("reminderTime"),
            "createdAt": datetime.utcnow(),
            "updatedAt": datetime.utcnow(),
        }
        
        if db:
            db.collection("notes").document(note_id).set(note_doc)
        
        return note_id
    
    @staticmethod
    async def get_notes_by_trip(trip_id: str) -> List[Dict[str, Any]]:
        """Get all notes for a trip"""
        db = get_db()
        if db is None:
            return []
        
        notes = db.collection("notes").where("tripId", "==", trip_id).order_by("createdAt", direction=firestore.Query.DESCENDING).stream()
        return [note.to_dict() for note in notes]
    
    @staticmethod
    async def get_notes_by_user(user_id: str) -> List[Dict[str, Any]]:
        """Get all notes for a user"""
        db = get_db()
        if db is None:
            return []
        
        notes = db.collection("notes").where("userId", "==", user_id).order_by("createdAt", direction=firestore.Query.DESCENDING).stream()
        return [note.to_dict() for note in notes]
    
    @staticmethod
    async def get_notes_by_location(location: Dict[str, float]) -> List[Dict[str, Any]]:
        """Get notes linked to a specific location"""
        db = get_db()
        if db is None:
            return []
        
        # This is a simplified implementation - in a real system, you'd use geohashes or geofire
        # For now, we'll return notes that have location data
        notes = db.collection("notes").where("linkedLocation", "!=", None).stream()
        return [note.to_dict() for note in notes]
    
    @staticmethod
    async def get_notes_by_tag(tag: str) -> List[Dict[str, Any]]:
        """Get notes with a specific tag"""
        db = get_db()
        if db is None:
            return []
        
        notes = db.collection("notes").where("tags", "array_contains", tag).stream()
        return [note.to_dict() for note in notes]
    
    @staticmethod
    async def get_notes_by_date_range(start_date: datetime, end_date: datetime) -> List[Dict[str, Any]]:
        """Get notes created within a date range"""
        db = get_db()
        if db is None:
            return []
        
        notes = (
            db.collection("notes")
            .where("createdAt", ">=", start_date)
            .where("createdAt", "<=", end_date)
            .stream()
        )
        return [note.to_dict() for note in notes]
    
    @staticmethod
    async def export_notes_to_pdf(user_id: str, trip_id: str = None) -> str:
        """Export notes to PDF (placeholder implementation)"""
        # In a real implementation, this would generate a PDF
        # For now, we'll return a placeholder URL
        return f"https://example.com/export-notes/{user_id}/{trip_id or 'all'}"
    
    @staticmethod
    async def update_note(note_id: str, updates: Dict[str, Any]) -> bool:
        """Update a note"""
        db = get_db()
        if db is None:
            return True
        
        db.collection("notes").document(note_id).update(updates)
        return True
    
    @staticmethod
    async def delete_note(note_id: str) -> bool:
        """Delete a note"""
        db = get_db()
        if db is None:
            return True
        
        db.collection("notes").document(note_id).delete()
        return True
    
    # ==================== USERS ====================
    
    @staticmethod
    async def create_user(user_id: str, email: str, preferences: Dict[str, Any] = None) -> bool:
        """Create a new user profile"""
        db = get_db()
        if db is None:
            return True
        
        user_doc = {
            "userId": user_id,
            "email": email,
            "preferences": preferences or {},
            "createdAt": datetime.utcnow(),
        }
        
        db.collection("users").document(user_id).set(user_doc)
        return True
    
    @staticmethod
    async def get_user(user_id: str) -> Optional[Dict[str, Any]]:
        """Get user profile"""
        db = get_db()
        if db is None:
            return None
        
        doc = db.collection("users").document(user_id).get()
        if doc.exists:
            return doc.to_dict()
        return None
    
    @staticmethod
    async def update_user_preferences(user_id: str, preferences: Dict[str, Any]) -> bool:
        """Update user preferences"""
        db = get_db()
        if db is None:
            return True
        
        db.collection("users").document(user_id).update({"preferences": preferences})
        return True
    
    # ==================== CHAT HISTORY ====================
    
    @staticmethod
    async def save_chat_message(user_id: str, trip_id: str, role: str, content: str) -> str:
        """Save a chat message to Firestore"""
        db = get_db()
        msg_id = FirebaseService.generate_id()
        
        msg_doc = {
            "messageId": msg_id,
            "userId": user_id,
            "tripId": trip_id or "general",
            "role": role,
            "content": content,
            "createdAt": datetime.utcnow(),
        }
        
        if db:
            db.collection("chat_history").document(msg_id).set(msg_doc)
        
        return msg_id
    
    @staticmethod
    async def get_chat_history(user_id: str, trip_id: str = None, limit: int = 50) -> List[Dict[str, Any]]:
        """Get chat history for a user, optionally filtered by trip"""
        db = get_db()
        if db is None:
            return []
        
        query = db.collection("chat_history").where("userId", "==", user_id)
        if trip_id:
            query = query.where("tripId", "==", trip_id)
        
        messages = query.order_by("createdAt").limit(limit).stream()
        return [msg.to_dict() for msg in messages]
    
    @staticmethod
    async def clear_chat_history(user_id: str, trip_id: str = None) -> bool:
        """Clear chat history for a user"""
        db = get_db()
        if db is None:
            return True
        
        query = db.collection("chat_history").where("userId", "==", user_id)
        if trip_id:
            query = query.where("tripId", "==", trip_id)
        
        batch = db.batch()
        for doc in query.stream():
            batch.delete(doc.reference)
        batch.commit()
        return True
    
    # ==================== REWARDS ====================
    
    @staticmethod
    async def get_user_rewards(user_id: str) -> Dict[str, Any]:
        """Get user rewards and badges"""
        db = get_db()
        if db is None:
            return {"points": 0, "badges": [], "history": []}
        
        doc = db.collection("rewards").document(user_id).get()
        if doc.exists:
            return doc.to_dict()
        return {"points": 0, "badges": [], "history": []}
    
    @staticmethod
    async def award_points(user_id: str, points: int, reason: str) -> Dict[str, Any]:
        """Award points to a user"""
        db = get_db()
        if db is None:
            return {"points": points, "badges": [], "history": []}
        
        reward_ref = db.collection("rewards").document(user_id)
        reward_doc = reward_ref.get()
        
        if reward_doc.exists:
            current = reward_doc.to_dict()
            new_points = current.get("points", 0) + points
            history = current.get("history", [])
            history.append({"points": points, "reason": reason, "date": datetime.utcnow().isoformat()})
            
            # Calculate badges
            badges = current.get("badges", [])
            badge_thresholds = {
                "Explorer": 50,
                "Hidden Gem Hunter": 100,
                "Budget Master": 150,
                "Safety Pro": 200,
                "Travel Guru": 500,
            }
            for badge_name, threshold in badge_thresholds.items():
                if new_points >= threshold and badge_name not in badges:
                    badges.append(badge_name)
            
            reward_ref.update({
                "points": new_points,
                "badges": badges,
                "history": history,
                "updatedAt": datetime.utcnow(),
            })
            return {"points": new_points, "badges": badges, "history": history}
        else:
            badges = ["Beginner Traveler"] if points > 0 else []
            reward_data = {
                "userId": user_id,
                "points": points,
                "badges": badges,
                "history": [{"points": points, "reason": reason, "date": datetime.utcnow().isoformat()}],
                "createdAt": datetime.utcnow(),
            }
            reward_ref.set(reward_data)
            return reward_data
