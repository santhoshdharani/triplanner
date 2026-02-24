// Trip Context - Global State Management
// NOTE: The context object itself lives in TripContextObject.js to prevent
// Vite HMR from re-creating it on every hot-reload (which would break context
// identity and cause "useTrip must be used within a TripProvider" errors).
import React, { useContext, useReducer, useEffect } from "react";
import TripContext from "./TripContextObject";
import {
  offlineTrips,
  offlineNotes,
  isOnline,
  setupOfflineListeners,
  syncPendingChanges,
  pendingSync,
} from "../services/offlineStorage";
import { auth, logoutUser } from "../services/firebase";
import { onAuthStateChanged } from "firebase/auth";
import api from "../services/api";
import offlineSyncManager from "../services/offlineSyncManager";

// Initial state
const initialState = {
  user: null,
  isAuthenticated: false,
  currentTrip: null,
  savedTrips: [],
  notes: [],
  isOnline: true,
  isLoading: false,
  error: null,
};

// Action types
const ActionTypes = {
  SET_USER: "SET_USER",
  LOGOUT: "LOGOUT",
  SET_CURRENT_TRIP: "SET_CURRENT_TRIP",
  SET_SAVED_TRIPS: "SET_SAVED_TRIPS",
  ADD_TRIP: "ADD_TRIP",
  UPDATE_TRIP: "UPDATE_TRIP",
  DELETE_TRIP: "DELETE_TRIP",
  SET_NOTES: "SET_NOTES",
  ADD_NOTE: "ADD_NOTE",
  DELETE_NOTE: "DELETE_NOTE",
  SET_ONLINE_STATUS: "SET_ONLINE_STATUS",
  SET_LOADING: "SET_LOADING",
  SET_ERROR: "SET_ERROR",
  CLEAR_ERROR: "CLEAR_ERROR",
};

// Reducer
function tripReducer(state, action) {
  switch (action.type) {
    case ActionTypes.SET_USER:
      return {
        ...state,
        user: action.payload,
        isAuthenticated: !!action.payload,
      };

    case ActionTypes.LOGOUT:
      return {
        ...state,
        user: null,
        isAuthenticated: false,
        currentTrip: null,
        savedTrips: [],
        notes: [],
      };

    case ActionTypes.SET_CURRENT_TRIP:
      return {
        ...state,
        currentTrip: action.payload,
      };

    case ActionTypes.SET_SAVED_TRIPS:
      return {
        ...state,
        savedTrips: action.payload,
      };

    case ActionTypes.ADD_TRIP:
      return {
        ...state,
        savedTrips: [...state.savedTrips, action.payload],
      };

    case ActionTypes.UPDATE_TRIP:
      return {
        ...state,
        savedTrips: state.savedTrips.map((trip) =>
          trip.trip_id === action.payload.trip_id ? action.payload : trip,
        ),
        currentTrip:
          state.currentTrip?.trip_id === action.payload.trip_id
            ? action.payload
            : state.currentTrip,
      };

    case ActionTypes.DELETE_TRIP:
      return {
        ...state,
        savedTrips: state.savedTrips.filter(
          (trip) => trip.trip_id !== action.payload,
        ),
        currentTrip:
          state.currentTrip?.trip_id === action.payload
            ? null
            : state.currentTrip,
      };

    case ActionTypes.SET_NOTES:
      return {
        ...state,
        notes: action.payload,
      };

    case ActionTypes.ADD_NOTE:
      return {
        ...state,
        notes: [...state.notes, action.payload],
      };

    case ActionTypes.DELETE_NOTE:
      return {
        ...state,
        notes: state.notes.filter((note) => note.id !== action.payload),
      };

    case ActionTypes.SET_ONLINE_STATUS:
      return {
        ...state,
        isOnline: action.payload,
      };

    case ActionTypes.SET_LOADING:
      return {
        ...state,
        isLoading: action.payload,
      };

    case ActionTypes.SET_ERROR:
      return {
        ...state,
        error: action.payload,
        isLoading: false,
      };

    case ActionTypes.CLEAR_ERROR:
      return {
        ...state,
        error: null,
      };

    default:
      return state;
  }
}

// Provider component
export function TripProvider({ children }) {
  const [state, dispatch] = useReducer(tripReducer, initialState);

  // Initialize offline sync manager
  useEffect(() => {
    offlineSyncManager.initialize();
  }, []);

  // Auth state listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        dispatch({
          type: ActionTypes.SET_USER,
          payload: {
            uid: user.uid,
            email: user.email,
            displayName: user.displayName,
          },
        });
      } else {
        dispatch({ type: ActionTypes.SET_USER, payload: null });
      }
    });

    return () => unsubscribe();
  }, []);

  // Online/offline listener
  useEffect(() => {
    const cleanup = setupOfflineListeners(
      () => {
        dispatch({ type: ActionTypes.SET_ONLINE_STATUS, payload: true });
        // Try to sync pending changes when back online
        setTimeout(async () => {
          await syncPendingChanges(api);
          // Also trigger full sync via manager
          if (state.user?.uid) {
            await offlineSyncManager.fullSync(state.user.uid);
          }
        }, 1000); // Delay to ensure connection is stable
      },
      () => dispatch({ type: ActionTypes.SET_ONLINE_STATUS, payload: false }),
    );

    // Set initial online status
    dispatch({ type: ActionTypes.SET_ONLINE_STATUS, payload: isOnline() });

    return cleanup;
  }, [state.user?.uid]);

  // Load saved trips from offline storage
  useEffect(() => {
    const loadOfflineTrips = async () => {
      try {
        const trips = await offlineTrips.getAll();
        dispatch({ type: ActionTypes.SET_SAVED_TRIPS, payload: trips });
      } catch (error) {
        console.error("Error loading offline trips:", error);
      }
    };

    loadOfflineTrips();
  }, []);

  // Actions
  const actions = {
    setCurrentTrip: (trip) => {
      dispatch({ type: ActionTypes.SET_CURRENT_TRIP, payload: trip });
    },

    saveTrip: async (trip) => {
      dispatch({ type: ActionTypes.ADD_TRIP, payload: trip });
      await offlineTrips.save(trip);

      // Queue sync if offline
      if (!state.isOnline) {
        await pendingSync.add({ type: "SAVE_TRIP", data: trip });
      } else {
        // Try to save to backend
        try {
          await api.plansApi.save(trip);
        } catch (error) {
          console.error(
            "Failed to save trip to backend, queuing for sync:",
            error,
          );
          await pendingSync.add({ type: "SAVE_TRIP", data: trip });
          // Update error state
          dispatch({
            type: ActionTypes.SET_ERROR,
            payload: "Failed to save trip to server, saved locally",
          });
        }
      }
    },

    updateTrip: async (trip) => {
      dispatch({ type: ActionTypes.UPDATE_TRIP, payload: trip });
      await offlineTrips.save(trip);

      // Queue sync if offline
      if (!state.isOnline) {
        await pendingSync.add({ type: "SAVE_TRIP", data: trip });
      } else {
        // Try to update backend
        try {
          await api.plansApi.save(trip);
        } catch (error) {
          console.error(
            "Failed to update trip to backend, queuing for sync:",
            error,
          );
          await pendingSync.add({ type: "SAVE_TRIP", data: trip });
          // Update error state
          dispatch({
            type: ActionTypes.SET_ERROR,
            payload: "Failed to update trip on server, saved locally",
          });
        }
      }
    },

    deleteTrip: async (tripId) => {
      dispatch({ type: ActionTypes.DELETE_TRIP, payload: tripId });
      await offlineTrips.delete(tripId);

      // Queue sync if offline
      if (!state.isOnline) {
        await pendingSync.add({ type: "DELETE_TRIP", data: { tripId } });
      } else {
        // Try to delete from backend
        try {
          await api.plansApi.delete(tripId);
        } catch (error) {
          console.error(
            "Failed to delete trip from backend, queuing for sync:",
            error,
          );
          await pendingSync.add({ type: "DELETE_TRIP", data: { tripId } });
          // Update error state
          dispatch({
            type: ActionTypes.SET_ERROR,
            payload: "Failed to delete trip from server, deleted locally",
          });
        }
      }
    },

    addNote: async (note) => {
      dispatch({ type: ActionTypes.ADD_NOTE, payload: note });
      await offlineNotes.save(note);

      // Queue sync if offline
      if (!state.isOnline) {
        await pendingSync.add({ type: "SAVE_NOTE", data: note });
      } else {
        // Try to save to backend
        try {
          await api.notesApi.create(note);
        } catch (error) {
          console.error(
            "Failed to save note to backend, queuing for sync:",
            error,
          );
          await pendingSync.add({ type: "SAVE_NOTE", data: note });
          // Update error state
          dispatch({
            type: ActionTypes.SET_ERROR,
            payload: "Failed to save note to server, saved locally",
          });
        }
      }
    },

    deleteNote: async (noteId) => {
      dispatch({ type: ActionTypes.DELETE_NOTE, payload: noteId });
      await offlineNotes.delete(noteId);

      // Queue sync if offline
      if (!state.isOnline) {
        await pendingSync.add({ type: "DELETE_NOTE", data: { noteId } });
      } else {
        // Try to delete from backend
        try {
          await api.notesApi.delete(noteId);
        } catch (error) {
          console.error(
            "Failed to delete note from backend, queuing for sync:",
            error,
          );
          await pendingSync.add({ type: "DELETE_NOTE", data: { noteId } });
          // Update error state
          dispatch({
            type: ActionTypes.SET_ERROR,
            payload: "Failed to delete note from server, deleted locally",
          });
        }
      }
    },

    loadNotes: async (tripId) => {
      const notes = await offlineNotes.getByTrip(tripId);
      dispatch({ type: ActionTypes.SET_NOTES, payload: notes });
    },

    setLoading: (loading) => {
      dispatch({ type: ActionTypes.SET_LOADING, payload: loading });
    },

    setError: (error) => {
      dispatch({ type: ActionTypes.SET_ERROR, payload: error });
    },

    clearError: () => {
      dispatch({ type: ActionTypes.CLEAR_ERROR });
    },

    // Trigger manual sync
    syncOfflineData: async () => {
      if (state.user?.uid) {
        try {
          await offlineSyncManager.fullSync(state.user.uid);
          dispatch({ type: ActionTypes.CLEAR_ERROR });
        } catch (error) {
          console.error("Sync error:", error);
          dispatch({ type: ActionTypes.SET_ERROR, payload: "Sync failed" });
        }
      }
    },

    logout: async () => {
      try {
        await logoutUser();
        dispatch({ type: ActionTypes.LOGOUT });
      } catch (error) {
        console.error("Logout error:", error);
        dispatch({ type: ActionTypes.SET_ERROR, payload: "Logout failed" });
      }
    },
  };

  return (
    <TripContext.Provider value={{ state, actions, dispatch }}>
      {children}
    </TripContext.Provider>
  );
}

// Custom hook for using trip context
// Returns a safe sentinel (isContextMissing: true) instead of throwing so that
// consumers like ItineraryView can detect the missing provider and redirect
// gracefully without violating React's Rules of Hooks.
export function useTrip() {
  const context = useContext(TripContext);
  if (!context) {
    // Return a safe default so hooks in the consumer component still run in
    // the same order. The consumer must check `ctx.isContextMissing` and
    // redirect / bail out via a useEffect — NOT with an early return before
    // other hooks are called.
    return {
      isContextMissing: true,
      state: {
        user: null,
        isAuthenticated: false,
        currentTrip: null,
        savedTrips: [],
        notes: [],
        isOnline: true,
        isLoading: false,
        error: null,
      },
      actions: {},
      dispatch: () => {},
    };
  }
  return context;
}

export { TripContext as default };

// Prevent Vite HMR from re-evaluating this module.
// If this file were hot-reloaded, the imported TripContext identity would
// remain stable (it lives in TripContextObject.js), but any in-flight
// re-render could still produce subtle issues.  Declining HMR forces a
// full page reload instead, which is the safest behaviour for a root provider.
if (import.meta.hot) {
  import.meta.hot.decline();
}
