"""
Notes API Routes

Endpoints:
- POST /api/notes: Create a note
- GET /api/notes/{trip_id}: Get notes for a trip
- DELETE /api/notes/{note_id}: Delete a note
- POST /api/notes/summarize: AI-summarize notes
- GET /api/notes/tags: Get all used tags
"""

from fastapi import APIRouter, HTTPException
from typing import Dict, Any, List, Optional

from app.services.firebase_service import FirebaseService
from app.services.groq_service import get_groq_service

router = APIRouter(prefix="/api", tags=["notes"])


@router.post("/notes")
async def create_note(data: Dict[str, Any]):
    """Create a new note"""
    firebase = FirebaseService()
    
    note_data = {
        "userId": data.get("userId", ""),
        "tripId": data.get("tripId", "general"),
        "title": data.get("title", ""),
        "content": data.get("content", ""),
        "tags": data.get("tags", []),
        "linkedLocation": data.get("linkedLocation", None),
        "color": data.get("color", "amber"),
        "isPinned": data.get("isPinned", False),
    }
    
    note_id = await firebase.create_note(note_data)
    return {"noteId": note_id, "status": "created"}


@router.get("/notes/{trip_id}")
async def get_notes(trip_id: str, user_id: Optional[str] = None):
    """Get all notes for a trip"""
    firebase = FirebaseService()
    if user_id:
        # If user_id is provided, get notes for that user in the trip
        all_notes = await firebase.get_notes_by_user(user_id)
        # Filter for the specific trip
        trip_notes = [note for note in all_notes if note.get("tripId") == trip_id]
    else:
        trip_notes = await firebase.get_notes_by_trip(trip_id)
    return {"notes": trip_notes}

@router.get("/notes/user/{user_id}")
async def get_user_notes(user_id: str, trip_id: Optional[str] = None):
    """Get all notes for a user, optionally filtered by trip"""
    firebase = FirebaseService()
    notes = await firebase.get_notes_by_user(user_id)
    
    if trip_id:
        notes = [note for note in notes if note.get("tripId") == trip_id]
    
    return {"notes": notes}

@router.get("/notes/location")
async def get_notes_by_location(lat: float, lng: float):
    """Get notes linked to a specific location"""
    firebase = FirebaseService()
    location = {"lat": lat, "lng": lng}
    notes = await firebase.get_notes_by_location(location)
    return {"notes": notes}

@router.get("/notes/tag/{tag}")
async def get_notes_by_tag(tag: str, user_id: Optional[str] = None):
    """Get notes with a specific tag"""
    firebase = FirebaseService()
    notes = await firebase.get_notes_by_tag(tag)
    
    if user_id:
        # Filter for specific user
        notes = [note for note in notes if note.get("userId") == user_id]
    
    return {"notes": notes}

@router.post("/notes/export")
async def export_notes_to_pdf(data: Dict[str, Any]):
    """Export notes to PDF"""
    user_id = data.get("userId")
    trip_id = data.get("tripId")
    
    if not user_id:
        raise HTTPException(status_code=400, detail="userId is required")
    
    firebase = FirebaseService()
    pdf_url = await firebase.export_notes_to_pdf(user_id, trip_id)
    
    return {"pdf_url": pdf_url}


@router.delete("/notes/{note_id}")
async def delete_note(note_id: str):
    """Delete a note"""
    firebase = FirebaseService()
    await firebase.delete_note(note_id)
    return {"status": "deleted"}


@router.post("/notes/summarize")
async def summarize_notes(data: Dict[str, Any]):
    """AI-summarize notes content"""
    text = data.get("text", "")
    if not text:
        raise HTTPException(status_code=400, detail="No text provided")
    
    try:
        ai_service = get_groq_service()
        summary = await ai_service.summarize_text(text)
        return {"summary": summary}
    except Exception as e:
        return {"summary": f"Unable to summarize: {str(e)}"}


@router.get("/notes/tags")
async def get_all_tags():
    """Get all available note tags"""
    return {
        "tags": [
            "food", "transport", "hotel", "attraction", "tip",
            "warning", "photo-spot", "budget", "emergency", "culture",
            "shopping", "nightlife", "nature", "history", "personal"
        ]
    }
