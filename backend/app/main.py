"""
AI Travel Planner - Solo Traveller Edition

FastAPI Backend Entry Point
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.services.firebase_service import init_firebase
from app.routes import itinerary, plans, guides, hidden_gems, chatbot, budget, safety, rewards, notes, offline, geo, user
from app.utils.exceptions import BaseAppException
from app.utils.logging import logger

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan handler for startup and shutdown events"""
    # Startup
    print("Starting AI Travel Planner API...")
    init_firebase()
    print("Firebase initialized")
    yield
    # Shutdown
    print("Shutting down AI Travel Planner API...")


app = FastAPI(
    title=settings.app_name,
    description="""
    AI-powered travel planning for solo travelers.

    Features:
    - Personalized itinerary generation
    - Safety-aware recommendations
    - Fatigue-optimized scheduling
    - Route optimization
    - Hidden gems discovery
    - Local guide connections
    - Budget management
    - AI chatbot assistant
    """,
    version="1.0.0",
    lifespan=lifespan
)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(itinerary.router)
app.include_router(plans.router)
app.include_router(guides.router)
app.include_router(hidden_gems.router)
app.include_router(chatbot.router)
app.include_router(budget.router)
app.include_router(safety.router)
app.include_router(rewards.router)
app.include_router(notes.router)
app.include_router(offline.router)
app.include_router(geo.router)
app.include_router(user.router)


# Error handlers
@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request, exc):
    logger.error(
        f"HTTP Exception: {exc.status_code}",
        status_code=exc.status_code,
        detail=exc.detail,
        url=str(request.url)
    )
    return JSONResponse(
        status_code=exc.status_code,
        content={"success": False, "error": exc.detail, "status_code": exc.status_code}
    )

@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request, exc):
    logger.error(
        "Validation Error",
        errors=exc.errors(),
        url=str(request.url)
    )
    return JSONResponse(
        status_code=422,
        content={"success": False, "error": "Validation Error", "details": exc.errors()}
    )

@app.exception_handler(BaseAppException)
async def app_exception_handler(request, exc):
    logger.error(
        f"Application Exception: {exc.message}",
        error_message=exc.message,
        status_code=exc.status_code,
        url=str(request.url)
    )
    return JSONResponse(
        status_code=exc.status_code,
        content={"success": False, "error": exc.message, "status_code": exc.status_code}
    )

@app.exception_handler(Exception)
async def general_exception_handler(request, exc):
    logger.critical(
        "Unhandled Exception",
        error=str(exc),
        url=str(request.url),
        traceback=str(exc.__traceback__) if exc.__traceback__ else None
    )
    return JSONResponse(
        status_code=500,
        content={"success": False, "error": "Internal Server Error", "status_code": 500}
    )

@app.get("/")
async def root():
    """Root endpoint - API health check"""
    return {
        "name": settings.app_name,
        "status": "running",
        "version": "1.0.0",
        "endpoints": {
            "itinerary": "/api/generate-itinerary",
            "plans": "/api/save-plan",
            "guides": "/api/guides/{city}",
            "hidden_gems": "/api/hidden-gems/{city}",
            "chat": "/api/chat",
            "geo_distance": "/api/geo/distance",
            "geo_trip_summary": "/api/geo/trip-summary",
            "geo_places": "/api/geo/places/nearby",
            "user_profile": "/api/user/profile/{uid}",
            "sos": "/api/safety/sos",
            "budget_estimate": "/api/budget/estimate",
            "exchange_rate": "/api/budget/exchange-rate",
        }
    }


@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {"status": "healthy"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=settings.debug
    )
