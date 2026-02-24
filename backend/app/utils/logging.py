"""
Logging utilities for the application
"""

import logging
import sys
import functools
from datetime import datetime
from enum import Enum
from typing import Any, Dict, Optional
import json

class LogLevel(Enum):
    DEBUG = "DEBUG"
    INFO = "INFO"
    WARNING = "WARNING"
    ERROR = "ERROR"
    CRITICAL = "CRITICAL"


class AppLogger:
    """
    Application logger with structured logging
    """
    def __init__(self, name: str = "TriPlanner", level: LogLevel = LogLevel.INFO):
        self.logger = logging.getLogger(name)
        self.logger.setLevel(getattr(logging, level.value))

        # Prevent adding multiple handlers if logger already exists
        if not self.logger.handlers:
            self._setup_handlers()

    def _setup_handlers(self):
        """Setup logging handlers"""
        formatter = logging.Formatter(
            '%(asctime)s - %(name)s - %(levelname)s - %(message)s'
        )

        # Console handler
        console_handler = logging.StreamHandler(sys.stdout)
        console_handler.setFormatter(formatter)
        self.logger.addHandler(console_handler)

        # File handler (optional)
        try:
            file_handler = logging.FileHandler('app.log')
            file_handler.setFormatter(formatter)
            self.logger.addHandler(file_handler)
        except Exception:
            # If file creation fails, continue with console only
            pass

    def _log_structured(self, level: LogLevel, message: str, **kwargs):
        """Log structured data"""
        log_data = {
            "timestamp": datetime.utcnow().isoformat(),
            "level": level.value,
            "message": message,
            **kwargs
        }

        getattr(self.logger, level.value.lower())(json.dumps(log_data))

    def debug(self, message: str, **kwargs):
        """Log debug message"""
        self._log_structured(LogLevel.DEBUG, message, **kwargs)

    def info(self, message: str, **kwargs):
        """Log info message"""
        self._log_structured(LogLevel.INFO, message, **kwargs)

    def warning(self, message: str, **kwargs):
        """Log warning message"""
        self._log_structured(LogLevel.WARNING, message, **kwargs)

    def error(self, message: str, **kwargs):
        """Log error message"""
        self._log_structured(LogLevel.ERROR, message, **kwargs)

    def critical(self, message: str, **kwargs):
        """Log critical message"""
        self._log_structured(LogLevel.CRITICAL, message, **kwargs)


# Global logger instance
logger = AppLogger()


def log_api_call(func):
    """Decorator to log API calls"""
    @functools.wraps(func)
    async def wrapper(*args, **kwargs):
        logger.info(
            f"API call started: {func.__name__}",
            function=func.__name__,
            args=str(args)[:200],
            kwargs=str(kwargs)[:200]
        )
        try:
            result = await func(*args, **kwargs)
            logger.info(
                f"API call completed: {func.__name__}",
                function=func.__name__,
                success=True
            )
            return result
        except Exception as e:
            logger.error(
                f"API call failed: {func.__name__}",
                function=func.__name__,
                error=str(e),
                success=False
            )
            raise

    return wrapper


def log_execution_time(func):
    """Decorator to log execution time"""
    import time
    @functools.wraps(func)
    async def wrapper(*args, **kwargs):
        start_time = time.time()
        result = await func(*args, **kwargs)
        execution_time = time.time() - start_time
        logger.info(
            f"Function executed: {func.__name__}",
            function=func.__name__,
            execution_time=execution_time,
            units="seconds"
        )
        return result
    return wrapper


def log_user_action(user_id: str, action: str, details: Dict[str, Any] = None):
    """Log user actions for audit trail"""
    logger.info(
        f"User action: {action}",
        user_id=user_id,
        action=action,
        details=details or {}
    )


def log_system_event(event_type: str, message: str, **kwargs):
    """Log system events"""
    logger.info(
        f"System event: {event_type}",
        event_type=event_type,
        message=message,
        **kwargs
    )
