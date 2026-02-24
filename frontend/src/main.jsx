import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import App from "./App.jsx";
import { TripProvider } from "./context/TripContext.jsx";
import { ThemeProvider } from "./context/ThemeContext.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import "./styles/index.css";

// Register service worker for offline functionality
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .then((registration) => {
        console.log("SW registered: ", registration);
      })
      .catch((registrationError) => {
        console.log("SW registration failed: ", registrationError);
      });
  });
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes
      gcTime: 10 * 60 * 1000, // 10 minutes (formerly cacheTime)
      retry: 2,
      refetchOnWindowFocus: false,
    },
  },
});

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      {/*
       * TripProvider sits OUTSIDE BrowserRouter intentionally.
       * It owns pure app state (user, trips, notes, online status) and has
       * zero dependency on the router.  Mounting it here means the context
       * identity is established before any route-level code runs, which
       * eliminates the Vite HMR module-split race where a lazily-loaded page
       * imports a different TripContext module instance than the one the
       * provider was mounted with.
       */}
      <TripProvider>
        <BrowserRouter
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <ThemeProvider>
            {/*
             * ErrorBoundary wraps App so any render-time context mismatch
             * (useTrip called outside provider due to a stale HMR module) is
             * caught here rather than crashing the whole page.  It will
             * auto-reload once to evict the stale module; if the error
             * persists it shows a friendly fallback with a manual reload button.
             */}
            <ErrorBoundary>
              <App />
            </ErrorBoundary>
            <ToastContainer
              position="bottom-center"
              autoClose={4000}
              hideProgressBar={false}
              newestOnTop
              closeOnClick
              pauseOnFocusLoss
              draggable
              pauseOnHover
              theme="colored"
            />
          </ThemeProvider>
        </BrowserRouter>
      </TripProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
