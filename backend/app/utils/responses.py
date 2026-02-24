"""
Standardized response utilities for the application
"""

from typing import Any, Dict, List, Optional, Union
from fastapi.responses import JSONResponse
from fastapi.encoders import jsonable_encoder
from datetime import datetime
import json


def create_response(
    success: bool = True,
    data: Optional[Any] = None,
    message: Optional[str] = None,
    error: Optional[str] = None,
    status_code: int = 200,
    metadata: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """
    Create a standardized response dictionary
    """
    response = {
        "success": success,
        "timestamp": datetime.utcnow().isoformat(),
        "data": data,
        "message": message,
        "error": error,
        "metadata": metadata or {}
    }
    
    # Remove keys with None values for cleaner responses
    return {k: v for k, v in response.items() if v is not None}


def success_response(
    data: Optional[Any] = None,
    message: Optional[str] = "Operation successful",
    metadata: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """
    Create a success response
    """
    return create_response(
        success=True,
        data=data,
        message=message,
        metadata=metadata
    )


def error_response(
    error: str,
    message: Optional[str] = "An error occurred",
    status_code: int = 400,
    metadata: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """
    Create an error response
    """
    return create_response(
        success=False,
        error=error,
        message=message,
        status_code=status_code,
        metadata=metadata
    )


def paginated_response(
    items: List[Any],
    total: int,
    page: int = 1,
    limit: int = 10,
    has_more: bool = False
) -> Dict[str, Any]:
    """
    Create a paginated response
    """
    return success_response(
        data={
            "items": items,
            "pagination": {
                "page": page,
                "limit": limit,
                "total": total,
                "has_more": has_more
            }
        },
        message=f"Retrieved {len(items)} items"
    )


def api_response(
    response_data: Dict[str, Any],
    status_code: int = 200
) -> JSONResponse:
    """
    Create a FastAPI JSONResponse with standardized format
    """
    return JSONResponse(
        content=jsonable_encoder(response_data),
        status_code=status_code
    )


def ok_response(
    data: Optional[Any] = None,
    message: Optional[str] = "Success"
) -> JSONResponse:
    """
    Create a 200 OK response
    """
    return api_response(
        success_response(data=data, message=message),
        status_code=200
    )


def created_response(
    data: Optional[Any] = None,
    message: Optional[str] = "Created successfully"
) -> JSONResponse:
    """
    Create a 201 Created response
    """
    return api_response(
        success_response(data=data, message=message),
        status_code=201
    )


def bad_request_response(
    error: str = "Bad Request",
    message: Optional[str] = "The request was invalid"
) -> JSONResponse:
    """
    Create a 400 Bad Request response
    """
    return api_response(
        error_response(error=error, message=message, status_code=400),
        status_code=400
    )


def unauthorized_response(
    error: str = "Unauthorized",
    message: Optional[str] = "Authentication required"
) -> JSONResponse:
    """
    Create a 401 Unauthorized response
    """
    return api_response(
        error_response(error=error, message=message, status_code=401),
        status_code=401
    )


def forbidden_response(
    error: str = "Forbidden",
    message: Optional[str] = "Access denied"
) -> JSONResponse:
    """
    Create a 403 Forbidden response
    """
    return api_response(
        error_response(error=error, message=message, status_code=403),
        status_code=403
    )


def not_found_response(
    error: str = "Not Found",
    message: Optional[str] = "Resource not found"
) -> JSONResponse:
    """
    Create a 404 Not Found response
    """
    return api_response(
        error_response(error=error, message=message, status_code=404),
        status_code=404
    )


def conflict_response(
    error: str = "Conflict",
    message: Optional[str] = "Resource conflict"
) -> JSONResponse:
    """
    Create a 409 Conflict response
    """
    return api_response(
        error_response(error=error, message=message, status_code=409),
        status_code=409
    )


def server_error_response(
    error: str = "Internal Server Error",
    message: Optional[str] = "An unexpected error occurred"
) -> JSONResponse:
    """
    Create a 500 Internal Server Error response
    """
    return api_response(
        error_response(error=error, message=message, status_code=500),
        status_code=500
    )


def rate_limit_response(
    error: str = "Rate Limited",
    message: Optional[str] = "Too many requests"
) -> JSONResponse:
    """
    Create a 429 Rate Limited response
    """
    return api_response(
        error_response(error=error, message=message, status_code=429),
        status_code=429
    )


class ResponseBuilder:
    """
    Fluent interface for building responses
    """
    def __init__(self):
        self.reset()
    
    def reset(self):
        self._success = True
        self._data = None
        self._message = None
        self._error = None
        self._status_code = 200
        self._metadata = {}
        return self
    
    def success(self, success: bool = True):
        self._success = success
        return self
    
    def data(self, data: Any):
        self._data = data
        return self
    
    def message(self, message: str):
        self._message = message
        return self
    
    def error(self, error: str):
        self._error = error
        return self
    
    def status(self, status_code: int):
        self._status_code = status_code
        return self
    
    def metadata(self, metadata: Dict[str, Any]):
        self._metadata.update(metadata)
        return self
    
    def build(self) -> Dict[str, Any]:
        response = create_response(
            success=self._success,
            data=self._data,
            message=self._message,
            error=self._error,
            status_code=self._status_code,
            metadata=self._metadata
        )
        self.reset()
        return response


def format_datetime(dt: datetime) -> str:
    """
    Format datetime consistently across the application
    """
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def format_error_details(errors: List[Dict[str, Any]]) -> str:
    """
    Format validation errors for user-friendly display
    """
    if not errors:
        return "Validation failed"
    
    error_messages = []
    for error in errors:
        loc = " -> ".join(str(loc) for loc in error.get("loc", []))
        msg = error.get("msg", "Unknown error")
        error_messages.append(f"{loc}: {msg}")
    
    return "; ".join(error_messages)