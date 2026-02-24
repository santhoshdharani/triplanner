// TripContextObject.js
// ─────────────────────────────────────────────────────────────────────────────
// The React context object lives in its own tiny module so that Vite's
// Hot Module Replacement (HMR) NEVER re-evaluates `createContext()`.
//
// If createContext() ran again after a hot-reload, a new context identity
// would be produced.  The already-mounted TripProvider would still hold the
// OLD identity while lazily-loaded consumers (e.g. ItineraryView) would
// import the NEW identity – causing useContext() to return null and throwing
// "useTrip must be used within a TripProvider" even though the provider IS
// present in the component tree.
//
// Keeping the context object here (and never editing this file) means HMR
// can freely reload TripContext.jsx (provider + hook) without ever touching
// this module, so the identity stays stable for the entire browser session.
// ─────────────────────────────────────────────────────────────────────────────

import { createContext } from "react";

const TripContext = createContext(null);

export default TripContext;

// Prevent Vite HMR from ever re-evaluating this module.
// If createContext() ran again, a brand-new context identity would be
// produced. The already-mounted TripProvider would still hold the OLD
// identity while any lazily-loaded consumer (e.g. MapView inside
// ItineraryView) would call useContext() against the NEW identity –
// getting null and throwing "useTrip must be used within a TripProvider".
// Declining HMR here forces a full page reload instead, which guarantees
// the whole tree always shares exactly one context object.
if (import.meta.hot) {
  import.meta.hot.decline();
}
