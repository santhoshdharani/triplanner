// ErrorBoundary.jsx
// ─────────────────────────────────────────────────────────────────────────────
// A class-based React Error Boundary (function components cannot be error
// boundaries).  Two behaviours depending on the error type:
//
//  1. "useTrip must be used within a TripProvider"
//     This is caused by a Vite HMR module-identity split: two evaluations of
//     TripContext.jsx produce two different context objects, so TripProvider
//     provides value on CtxA while a stale lazy-loaded consumer reads CtxB
//     (getting null → throw).  The fix is a full page reload, which evicts
//     all stale modules.  We allow only ONE auto-reload per tab session via
//     sessionStorage so a persistent bug can never create an infinite loop.
//
//  2. Any other render error
//     Show a styled fallback screen with a manual "Reload" button.
// ─────────────────────────────────────────────────────────────────────────────
import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

// sessionStorage key that tracks whether we already attempted an auto-reload
// for a context-mismatch error in this browser tab session.
const CTX_RELOAD_KEY = "__triplanner_ctx_reload_attempted";

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      reloadAttempted: false,
    };
  }

  // ── Static lifecycle ─────────────────────────────────────────────────────
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  // ── Side-effects after catching ──────────────────────────────────────────
  componentDidCatch(error, info) {
    const isContextMismatch =
      typeof error?.message === "string" &&
      error.message.includes("TripProvider");

    if (isContextMismatch) {
      const alreadyReloaded = sessionStorage.getItem(CTX_RELOAD_KEY);

      if (!alreadyReloaded) {
        // Mark BEFORE the reload so the flag survives the navigation.
        sessionStorage.setItem(CTX_RELOAD_KEY, "1");
        console.warn(
          "[ErrorBoundary] Stale Vite module detected – reloading to evict it.",
          error.message,
        );
        window.location.reload();
        // Stop React from trying to render the fallback while the reload runs.
        return;
      }

      // A second context-mismatch after a reload means a deeper code problem.
      // Fall through to the generic error UI rather than looping forever.
      console.error(
        "[ErrorBoundary] Context mismatch persisted after auto-reload.",
        error,
        info,
      );
    } else {
      console.error("[ErrorBoundary] Caught render error:", error, info);
    }

    this.setState({ reloadAttempted: Boolean(sessionStorage.getItem(CTX_RELOAD_KEY)) });
  }

  // ── Clear the reload flag once the tree mounts without errors ────────────
  // This lets a future context-mismatch (e.g. after the dev server restarts)
  // trigger one more auto-reload instead of going straight to the error UI.
  componentDidMount() {
    if (!this.state.hasError) {
      sessionStorage.removeItem(CTX_RELOAD_KEY);
    }
  }

  componentDidUpdate(_, prevState) {
    // If the boundary recovered (e.g. via a key reset), clear the flag.
    if (prevState.hasError && !this.state.hasError) {
      sessionStorage.removeItem(CTX_RELOAD_KEY);
    }
  }

  // ── Manual reset ─────────────────────────────────────────────────────────
  handleReload = () => {
    sessionStorage.removeItem(CTX_RELOAD_KEY);
    window.location.reload();
  };

  // ── Render ───────────────────────────────────────────────────────────────
  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    // Allow callers to supply a custom fallback node.
    if (this.props.fallback) {
      return this.props.fallback;
    }

    const isContextMismatch =
      typeof this.state.error?.message === "string" &&
      this.state.error.message.includes("TripProvider");

    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50 dark:bg-surface-950 p-6">
        <div className="text-center max-w-md w-full">
          {/* Icon */}
          <div className="w-16 h-16 rounded-2xl bg-red-100 dark:bg-red-900/30 flex items-center justify-center mx-auto mb-5 shadow-inner">
            <AlertTriangle size={32} className="text-red-500" />
          </div>

          {/* Title */}
          <h2 className="text-xl font-bold text-surface-900 dark:text-surface-100 mb-2">
            {isContextMismatch
              ? "App state out of sync"
              : "Something went wrong"}
          </h2>

          {/* Description */}
          <p className="text-sm text-surface-500 dark:text-surface-400 mb-2 leading-relaxed">
            {isContextMismatch
              ? "The app detected a stale module from a previous hot-reload. An automatic reload was already attempted. Please reload the page manually."
              : "An unexpected error occurred while rendering this page."}
          </p>

          {/* Error detail (collapsed) */}
          {this.state.error?.message && (
            <details className="mb-6 text-left">
              <summary className="text-xs text-surface-400 dark:text-surface-500 cursor-pointer hover:text-surface-600 dark:hover:text-surface-300 transition-colors select-none">
                Error details
              </summary>
              <pre className="mt-2 p-3 bg-surface-100 dark:bg-surface-800 rounded-lg text-xs text-red-600 dark:text-red-400 overflow-x-auto whitespace-pre-wrap break-words">
                {this.state.error.message}
              </pre>
            </details>
          )}

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 text-white rounded-xl font-medium transition-all duration-200 shadow-md shadow-primary-500/20 hover:shadow-primary-500/40"
            >
              <RefreshCw size={16} />
              Reload Page
            </button>

            <button
              onClick={() => {
                sessionStorage.removeItem(CTX_RELOAD_KEY);
                window.location.href = "/";
              }}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-surface-200 dark:bg-surface-800 hover:bg-surface-300 dark:hover:bg-surface-700 text-surface-700 dark:text-surface-200 rounded-xl font-medium transition-all duration-200"
            >
              Go to Home
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
