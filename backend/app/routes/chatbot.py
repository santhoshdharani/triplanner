"""
Chatbot API Routes

Endpoints:
- POST /api/chat: Send message to travel assistant
- POST /api/chat/regenerate: Regenerate last AI response
- GET /api/chat/history: Get chat history
- DELETE /api/chat/history: Clear chat history
- POST /api/chat/quick-action: Handle predefined quick actions
- GET /api/chat/suggestions: Get suggested conversation starters
- POST /api/chat/concierge: AI Concierge functionality for itinerary modification
"""

from fastapi import APIRouter, HTTPException, Query
from typing import Dict, Any, Optional

from app.models.schemas import ChatRequest, ChatResponse, RegenerateRequest
from app.services.groq_service import get_groq_service
from app.services.firebase_service import FirebaseService

router = APIRouter(prefix="/api", tags=["chatbot"])


@router.post("/chat", response_model=Dict[str, Any])
async def chat(request: ChatRequest):
    """
    Chat with the AI travel assistant.
    
    The assistant can:
    - Answer questions about the trip
    - Suggest modifications to the itinerary
    - Provide weather alternatives
    - Give safety advice
    - Help with budget decisions
    
    Supports context-aware conversations with:
    - Current trip information
    - Conversation history
    """
    try:
        ai_service = get_groq_service()
        firebase_service = FirebaseService()
        
        # Get trip context if provided
        itinerary_context = None
        if request.trip_id:
            trip = await firebase_service.get_trip(request.trip_id)
            if trip:
                itinerary_context = trip.get("itinerary", {})
        
        # Get AI response
        response = await ai_service.chat(
            message=request.message,
            conversation_history=request.conversation_history,
            itinerary_context=itinerary_context
        )
        
        # Save to chat history if user_id provided
        if request.user_id:
            await firebase_service.save_chat_message(
                user_id=request.user_id,
                trip_id=request.trip_id or "",
                role="user",
                content=request.message
            )
            await firebase_service.save_chat_message(
                user_id=request.user_id,
                trip_id=request.trip_id or "",
                role="assistant",
                content=response["response"]
            )
        
        return response
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/chat/regenerate", response_model=Dict[str, Any])
async def regenerate_response(request: RegenerateRequest):
    """
    Regenerate the last AI response with a different variation.
    """
    try:
        ai_service = get_groq_service()
        firebase_service = FirebaseService()
        
        # Get trip context if provided
        itinerary_context = None
        if request.trip_id:
            trip = await firebase_service.get_trip(request.trip_id)
            if trip:
                itinerary_context = trip.get("itinerary", {})
        
        # Add instruction for variation
        modified_message = f"{request.original_message}\n\n(Please provide a different perspective or alternative suggestions from your previous response.)"
        
        response = await ai_service.chat(
            message=modified_message,
            conversation_history=request.conversation_history,
            itinerary_context=itinerary_context
        )
        
        return response
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/chat/history")
async def get_chat_history(
    user_id: str = Query(...),
    trip_id: Optional[str] = Query(None),
    limit: int = Query(50)
):
    """Get chat history for a user."""
    try:
        firebase_service = FirebaseService()
        history = await firebase_service.get_chat_history(user_id, trip_id, limit)
        return {"history": history}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/chat/history")
async def clear_chat_history(
    user_id: str = Query(...),
    trip_id: Optional[str] = Query(None)
):
    """Clear chat history for a user."""
    try:
        firebase_service = FirebaseService()
        await firebase_service.clear_chat_history(user_id, trip_id)
        return {"status": "cleared"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/chat/quick-action", response_model=Dict[str, Any])
async def quick_action(action: str, trip_id: str):
    """
    Handle predefined quick actions.
    
    Supported actions:
    - whats_next: Get the next place in the itinerary
    - weather_backup: Get indoor alternatives
    - change_plan: Start replanning conversation
    - budget_check: Get current budget status
    """
    try:
        firebase_service = FirebaseService()
        ai_service = get_groq_service()
        
        trip = await firebase_service.get_trip(trip_id)
        if not trip:
            raise HTTPException(status_code=404, detail="Trip not found")
        
        itinerary = trip.get("itinerary", {})
        
        action_prompts = {
            "whats_next": "What is the next place I should visit based on my current itinerary? Give me brief details.",
            "weather_backup": "It's raining. What are good indoor alternatives for my planned outdoor activities today?",
            "change_plan": "I want to modify my itinerary. What options do I have?",
            "budget_check": "What's my current budget status and where can I save money?",
            "safety_tips": "Give me the top safety tips for my current location.",
            "local_food": "What local food should I try near my current location?"
        }
        
        prompt = action_prompts.get(action, f"Help me with: {action}")
        
        response = await ai_service.chat(
            message=prompt,
            conversation_history=[],
            itinerary_context=itinerary
        )
        
        return {
            "action": action,
            "response": response["response"],
            "suggested_actions": response.get("suggested_actions", [])
        }
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/chat/suggestions")
async def get_chat_suggestions():
    """
    Get suggested conversation starters and quick actions.
    """
    return {
        "quick_actions": [
            {"id": "whats_next", "label": "What's next?", "icon": "navigation"},
            {"id": "weather_backup", "label": "Weather backup", "icon": "cloud-rain"},
            {"id": "change_plan", "label": "Change my plan", "icon": "edit"},
            {"id": "budget_check", "label": "Budget check", "icon": "dollar-sign"},
            {"id": "safety_tips", "label": "Safety tips", "icon": "shield"},
            {"id": "local_food", "label": "Local food", "icon": "utensils"}
        ],
        "suggested_questions": [
            "What are the must-see places today?",
            "Is my current location safe at night?",
            "Where can I find good street food nearby?",
            "What's the best way to get to my next destination?",
            "Can you recommend a quiet cafe to work from?",
            "What cultural customs should I know about?"
        ]
    }


@router.post("/chat/concierge")
async def ai_concierge(data: Dict[str, Any]):
    """
    AI Concierge functionality to modify itinerary based on user requests.
    
    This endpoint allows users to make specific requests like:
    - "Replace lunch with vegetarian options"
    - "Add cheaper alternative"
    - "Avoid crowded places"
    - "Move afternoon activity to morning"
    """
    try:
        firebase_service = FirebaseService()
        ai_service = get_groq_service()
        
        user_request = data.get("request", "")
        trip_id = data.get("trip_id")
        user_id = data.get("user_id")
        
        if not user_request or not trip_id:
            raise HTTPException(status_code=400, detail="Request and trip_id are required")
        
        # Get the current trip
        trip = await firebase_service.get_trip(trip_id)
        if not trip:
            raise HTTPException(status_code=404, detail="Trip not found")
        
        current_itinerary = trip.get("itinerary", {})
        
        # Generate a prompt to modify the itinerary based on user request
        prompt = f"""
        Based on the user's request: "{user_request}"
        
        Please analyze the current itinerary and suggest modifications. 
        The itinerary includes daily plans with places to visit, times, costs, etc.
        
        Current itinerary: {current_itinerary}
        
        Respond with the modified itinerary in the same format as the original, or explain why the request cannot be fulfilled with the current itinerary data.
        """
        
        response = await ai_service.chat(
            message=prompt,
            conversation_history=[],
            itinerary_context=current_itinerary
        )
        
        # Check if the response contains updated itinerary
        updated_itinerary = response.get("updated_itinerary")
        if updated_itinerary:
            # Update the trip in the database
            await firebase_service.update_trip(trip_id, {"itinerary": updated_itinerary})
            # Award points for using concierge
            await firebase_service.award_points(user_id, 5, "Used AI Concierge")
        
        return {
            "request": user_request,
            "response": response["response"],
            "updated_itinerary": updated_itinerary,
            "suggested_actions": response.get("suggested_actions", [])
        }
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Concierge error: {str(e)}")