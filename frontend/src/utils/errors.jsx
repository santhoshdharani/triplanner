// Centralized Error Handling for Frontend
import { toast } from "react-toastify";

class ErrorHandler {
  /**
   * Handle API errors with appropriate user feedback
   */
  static handleApiError(error, defaultMessage = "An error occurred") {
    console.error("API Error:", error);

    // Check if we're dealing with an offline situation
    if (!navigator.onLine) {
      toast.warn("You are offline. Some features may not work as expected.", {
        position: "bottom-center",
        autoClose: 3000,
      });
      return;
    }

    // Extract error message from response
    let message = defaultMessage;

    if (error.response) {
      // Server responded with error status
      const { status, data } = error.response;

      switch (status) {
        case 400:
          message = data?.message || data?.detail || "Bad request";
          break;
        case 401:
          message = "Authentication required. Please sign in.";
          break;
        case 403:
          message = "Access denied. You do not have permission.";
          break;
        case 404:
          message = "Resource not found.";
          break;
        case 422:
          message = "Validation error. Please check your input.";
          break;
        case 500:
          message = "Server error. Please try again later.";
          break;
        case 503:
          message =
            "Service temporarily unavailable. Some features may be limited.";
          break;
        default:
          message = data?.message || data?.detail || defaultMessage;
      }
    } else if (error.request) {
      // Request was made but no response received
      message = "Network error. Please check your connection.";
    } else {
      // Something else happened
      message = error.message || defaultMessage;
    }

    toast.error(message, {
      position: "bottom-center",
      autoClose: 5000,
    });

    return message;
  }

  /**
   * Handle validation errors specifically
   */
  static handleValidationError(errors) {
    console.error("Validation Errors:", errors);

    if (Array.isArray(errors)) {
      const errorMessage = errors
        .map((err) => `${err.field ? err.field + ": " : ""}${err.message}`)
        .join("\n");

      toast.error(errorMessage, {
        position: "bottom-center",
        autoClose: 5000,
      });
    } else {
      toast.error(errors, {
        position: "bottom-center",
        autoClose: 5000,
      });
    }
  }

  /**
   * Handle unexpected errors
   */
  static handleUnexpectedError(error, context = "") {
    console.error("Unexpected Error:", error);

    const message =
      error.message ||
      `An unexpected error occurred${context ? ` in ${context}` : ""}`;

    toast.error(message, {
      position: "bottom-center",
      autoClose: 5000,
    });
  }

  /**
   * Handle offline errors
   */
  static handleOfflineError(context = "") {
    const message = `You are currently offline. ${context || "This action requires internet connection."}`;

    toast.warn(message, {
      position: "bottom-center",
      autoClose: 3000,
    });
  }

  /**
   * Generic error wrapper for async operations
   */
  static async handleAsyncOperation(operation, onErrorCallback = null) {
    try {
      return await operation();
    } catch (error) {
      this.handleApiError(error);
      if (onErrorCallback) {
        onErrorCallback(error);
      }
      throw error;
    }
  }
}

/**
 * Error Boundary Component for React
 */
import React from "react";

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({
      error: error,
      errorInfo: errorInfo,
    });

    console.error("Caught error in ErrorBoundary:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="error-boundary">
          <h2 className="text-red-600">Something went wrong.</h2>
          <details style={{ whiteSpace: "pre-wrap" }}>
            {this.state.error && this.state.error.toString()}
            <br />
            {this.state.errorInfo.componentStack}
          </details>
        </div>
      );
    }

    return this.props.children;
  }
}

export { ErrorHandler, ErrorBoundary };
