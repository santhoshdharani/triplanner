"""
Custom exception classes and error handlers for the application
"""

from fastapi import HTTPException, status
from typing import Optional


class BaseAppException(Exception):
    """Base exception class for the application"""
    def __init__(self, message: str, status_code: int = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code or status.HTTP_500_INTERNAL_SERVER_ERROR


class ValidationError(BaseAppException):
    """Raised when validation fails"""
    def __init__(self, message: str = "Validation Error"):
        super().__init__(message, status.HTTP_422_UNPROCESSABLE_ENTITY)


class NotFoundError(BaseAppException):
    """Raised when a resource is not found"""
    def __init__(self, resource: str = "Resource"):
        super().__init__(f"{resource} not found", status.HTTP_404_NOT_FOUND)


class UnauthorizedError(BaseAppException):
    """Raised when unauthorized access is attempted"""
    def __init__(self, message: str = "Unauthorized access"):
        super().__init__(message, status.HTTP_401_UNAUTHORIZED)


class ForbiddenError(BaseAppException):
    """Raised when forbidden access is attempted"""
    def __init__(self, message: str = "Forbidden access"):
        super().__init__(message, status.HTTP_403_FORBIDDEN)


class ConflictError(BaseAppException):
    """Raised when a conflict occurs"""
    def __init__(self, message: str = "Conflict Error"):
        super().__init__(message, status.HTTP_409_CONFLICT)


class ServiceUnavailableError(BaseAppException):
    """Raised when a service is unavailable"""
    def __init__(self, message: str = "Service Unavailable"):
        super().__init__(message, status.HTTP_503_SERVICE_UNAVAILABLE)


def create_http_exception(
    status_code: int,
    detail: str,
    headers: Optional[dict] = None
) -> HTTPException:
    """Helper function to create HTTP exceptions"""
    return HTTPException(
        status_code=status_code,
        detail=detail,
        headers=headers
    )


# Error handling middleware
async def handle_validation_error(exc: ValidationError) -> dict:
    """Handle validation errors"""
    return {
        "error": "validation_error",
        "message": exc.message,
        "status_code": exc.status_code
    }


async def handle_not_found_error(exc: NotFoundError) -> dict:
    """Handle not found errors"""
    return {
        "error": "not_found",
        "message": exc.message,
        "status_code": exc.status_code
    }


async def handle_unauthorized_error(exc: UnauthorizedError) -> dict:
    """Handle unauthorized errors"""
    return {
        "error": "unauthorized",
        "message": exc.message,
        "status_code": exc.status_code
    }