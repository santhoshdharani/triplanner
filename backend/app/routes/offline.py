from fastapi import APIRouter, HTTPException
from typing import Dict, Any
import json
import os
from datetime import datetime, timedelta

router = APIRouter(prefix="/api/offline", tags=["offline"])

# Mock offline data cache (in production, this would be stored in a database)
OFFLINE_CACHE_FILE = "offline_cache.json"

def load_offline_cache():
    """Load offline cache from file"""
    if os.path.exists(OFFLINE_CACHE_FILE):
        with open(OFFLINE_CACHE_FILE, 'r') as f:
            return json.load(f)
    return {}

def save_offline_cache(data):
    """Save offline cache to file"""
    with open(OFFLINE_CACHE_FILE, 'w') as f:
        json.dump(data, f)

@router.get("/data/{user_id}")
async def get_offline_data(user_id: str):
    """
    Retrieve cached offline data for a user
    """
    try:
        cache = load_offline_cache()
        user_data = cache.get(user_id, {})
        
        # Filter out expired entries
        current_time = datetime.utcnow()
        filtered_data = {}
        
        for key, entry in user_data.items():
            if "expires_at" not in entry or datetime.fromisoformat(entry["expires_at"]) > current_time:
                filtered_data[key] = entry
        
        return {
            "success": True,
            "data": filtered_data,
            "timestamp": datetime.utcnow().isoformat()
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error retrieving offline data: {str(e)}")

@router.post("/cache")
async def cache_offline_data(user_id: str, data_type: str, data: Dict[Any, Any]):
    """
    Cache data for offline use
    """
    try:
        cache = load_offline_cache()
        
        if user_id not in cache:
            cache[user_id] = {}
        
        # Add expiration (24 hours from now)
        expiration = datetime.utcnow() + timedelta(hours=24)
        cache[user_id][data_type] = {
            "data": data,
            "expires_at": expiration.isoformat(),
            "cached_at": datetime.utcnow().isoformat()
        }
        
        save_offline_cache(cache)
        
        return {
            "success": True,
            "message": f"{data_type} data cached successfully",
            "expires_at": expiration.isoformat()
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error caching data: {str(e)}")

@router.get("/sync-queue/{user_id}")
async def get_sync_queue(user_id: str):
    """
    Get pending sync operations for a user
    """
    try:
        cache = load_offline_cache()
        sync_queue = cache.get(f"{user_id}_sync_queue", [])
        
        return {
            "success": True,
            "queue": sync_queue,
            "count": len(sync_queue)
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error retrieving sync queue: {str(e)}")

@router.post("/process-sync")
async def process_sync_operations(user_id: str, operations: list):
    """
    Process sync operations when user comes back online
    """
    try:
        # In a real implementation, this would process each operation
        # against the actual database/APIs and remove successful ones
        # For now, just return success
        processed_count = 0
        failed_operations = []
        
        for op in operations:
            try:
                # Process the operation based on type
                op_type = op.get("type")
                op_data = op.get("data")
                
                # In a real implementation, you'd handle each operation type
                # (SAVE_TRIP, DELETE_NOTE, etc.) against the actual backend
                processed_count += 1
            except Exception as e:
                failed_operations.append({"operation": op, "error": str(e)})
        
        return {
            "success": True,
            "processed": processed_count,
            "failed": len(failed_operations),
            "failed_operations": failed_operations
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error processing sync operations: {str(e)}")