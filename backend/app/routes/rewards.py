"""
Rewards API Routes

Endpoints:
- GET /api/rewards/{user_id}: Get user rewards and badges
- POST /api/rewards/award: Award points to a user
- GET /api/rewards/leaderboard: Get top travelers
"""

from fastapi import APIRouter, HTTPException
from typing import Dict, Any

from app.services.firebase_service import FirebaseService

router = APIRouter(prefix="/api/rewards", tags=["rewards"])


@router.get("/{user_id}")
async def get_rewards(user_id: str):
    """Get user rewards, badges, and points history"""
    firebase = FirebaseService()
    rewards = await firebase.get_user_rewards(user_id)
    
    # Add badge definitions
    all_badges = [
        {"name": "Beginner Traveler", "icon": "🎒", "threshold": 0, "description": "Started your journey"},
        {"name": "Explorer", "icon": "🧭", "threshold": 50, "description": "Explored 5+ destinations"},
        {"name": "Hidden Gem Hunter", "icon": "💎", "threshold": 100, "description": "Discovered 10+ hidden gems"},
        {"name": "Budget Master", "icon": "💰", "threshold": 150, "description": "Saved 30% on trips"},
        {"name": "Safety Pro", "icon": "🛡️", "threshold": 200, "description": "Completed all safety checklists"},
        {"name": "Travel Guru", "icon": "🌟", "threshold": 500, "description": "Master of solo travel"},
    ]
    
    earned_badges = rewards.get("badges", [])
    
    badge_progress = []
    for badge in all_badges:
        badge_progress.append({
            **badge,
            "earned": badge["name"] in earned_badges,
            "progress": min(100, round(rewards.get("points", 0) / max(badge["threshold"], 1) * 100)),
        })
    
    return {
        "points": rewards.get("points", 0),
        "badges": badge_progress,
        "history": rewards.get("history", [])[-10:],  # Last 10 events
        "level": _calculate_level(rewards.get("points", 0)),
    }


@router.post("/award")
async def award_points(data: Dict[str, Any]):
    """Award points to a user for an action"""
    user_id = data.get("user_id")
    action = data.get("action", "general")
    
    if not user_id:
        raise HTTPException(status_code=400, detail="user_id is required")
    
    point_values = {
        "create_trip": 10,
        "complete_trip": 25,
        "add_review": 5,
        "discover_gem": 5,
        "add_note": 3,
        "share_trip": 15,
        "first_trip": 20,
        "budget_under": 10,
        "safety_check": 5,
        "chat_interaction": 1,
    }
    
    points = point_values.get(action, 1)
    reason = action.replace("_", " ").title()
    
    firebase = FirebaseService()
    result = await firebase.award_points(user_id, points, reason)
    
    return {
        "awarded": points,
        "reason": reason,
        "new_total": result.get("points", 0),
        "new_badges": result.get("badges", []),
    }


@router.get("/leaderboard")
async def get_leaderboard():
    """Get top travelers (mock for now)"""
    return {
        "leaderboard": [
            {"rank": 1, "name": "WanderSoul", "points": 1250, "badges": 6, "trips": 15},
            {"rank": 2, "name": "GlobalNomad", "points": 980, "badges": 5, "trips": 12},
            {"rank": 3, "name": "SoloExplorer", "points": 750, "badges": 4, "trips": 9},
            {"rank": 4, "name": "TravelBug", "points": 620, "badges": 4, "trips": 8},
            {"rank": 5, "name": "PathFinder", "points": 510, "badges": 3, "trips": 7},
        ]
    }


def _calculate_level(points: int) -> Dict[str, Any]:
    levels = [
        (0, "Newbie", "🌱"), (50, "Explorer", "🧭"), (150, "Adventurer", "⛰️"),
        (300, "Wanderer", "🗺️"), (500, "Nomad", "🏕️"), (1000, "Guru", "🌟"),
    ]
    
    current_level = levels[0]
    next_level = levels[1] if len(levels) > 1 else None
    
    for i, (threshold, name, icon) in enumerate(levels):
        if points >= threshold:
            current_level = (threshold, name, icon)
            next_level = levels[i + 1] if i + 1 < len(levels) else None
    
    return {
        "name": current_level[1],
        "icon": current_level[2],
        "points_to_next": (next_level[0] - points) if next_level else 0,
        "next_level": next_level[1] if next_level else "Max Level",
    }
