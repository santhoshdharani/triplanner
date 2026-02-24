// Map Caching Service for Offline Maps
import { openDB } from 'idb';

const DB_NAME = 'TravelPlannerDB';
const MAP_DB_VERSION = 2; // Incrementing version to add map cache store

// Initialize database with map cache store
const initMapDB = async () => {
  return openDB(DB_NAME, MAP_DB_VERSION, {
    upgrade(db, oldVersion) {
      // Create map tiles cache store if it doesn't exist
      if (!db.objectStoreNames.contains('mapTiles')) {
        const tilesStore = db.createObjectStore('mapTiles', { keyPath: 'tileKey' });
        tilesStore.createIndex('zoom', 'zoom');
        tilesStore.createIndex('coordinates', 'coordinates');
        tilesStore.createIndex('timestamp', 'timestamp');
      }

      // Create map locations cache store
      if (!db.objectStoreNames.contains('mapLocations')) {
        const locationsStore = db.createObjectStore('mapLocations', { keyPath: 'locationId' });
        locationsStore.createIndex('destination', 'destination');
        locationsStore.createIndex('coordinates', 'coordinates');
        locationsStore.createIndex('timestamp', 'timestamp');
      }

      // Update existing stores if upgrading from version 1
      if (oldVersion < 1) {
        // Trips store
        if (!db.objectStoreNames.contains('trips')) {
          const tripsStore = db.createObjectStore('trips', { keyPath: 'trip_id' });
          tripsStore.createIndex('destination', 'destination');
          tripsStore.createIndex('createdAt', 'created_at');
        }
        
        // Notes store
        if (!db.objectStoreNames.contains('notes')) {
          const notesStore = db.createObjectStore('notes', { keyPath: 'id' });
          notesStore.createIndex('tripId', 'trip_id');
        }
        
        // User preferences store
        if (!db.objectStoreNames.contains('preferences')) {
          db.createObjectStore('preferences', { keyPath: 'key' });
        }
        
        // Pending sync store (for offline changes)
        if (!db.objectStoreNames.contains('pendingSync')) {
          db.createObjectStore('pendingSync', { keyPath: 'id', autoIncrement: true });
        }
      }
    },
  });
};

// Map tiles cache operations
export const mapTilesCache = {
  saveTile: async (tileKey, tileData, zoom, coordinates) => {
    const db = await initMapDB();
    await db.put('mapTiles', {
      tileKey,
      tileData, // Base64 encoded image data or URL
      zoom,
      coordinates,
      timestamp: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 days expiry
    });
  },

  getTile: async (tileKey) => {
    const db = await initMapDB();
    const tile = await db.get('mapTiles', tileKey);
    // Check if tile is expired
    if (tile && new Date() > new Date(tile.expiresAt)) {
      await mapTilesCache.deleteTile(tileKey);
      return null;
    }
    return tile;
  },

  getTilesByCoordinates: async (coordinates, zoom) => {
    const db = await initMapDB();
    // Get tiles within a certain radius of coordinates
    const transaction = db.transaction('mapTiles', 'readonly');
    const store = transaction.store;
    const index = store.index('coordinates');
    // This would require more complex querying in a real implementation
    const allTiles = await store.getAll();
    return allTiles.filter(tile => 
      tile.zoom === zoom &&
      Math.abs(tile.coordinates.lat - coordinates.lat) < 0.01 && // Approximate proximity check
      Math.abs(tile.coordinates.lng - coordinates.lng) < 0.01 &&
      new Date() <= new Date(tile.expiresAt)
    );
  },

  deleteTile: async (tileKey) => {
    const db = await initMapDB();
    await db.delete('mapTiles', tileKey);
  },

  clearExpired: async () => {
    const db = await initMapDB();
    const transaction = db.transaction('mapTiles', 'readwrite');
    const store = transaction.store;
    const allTiles = await store.getAll();
    const now = new Date();
    
    for (const tile of allTiles) {
      if (now > new Date(tile.expiresAt)) {
        await store.delete(tile.tileKey);
      }
    }
  },

  clearAll: async () => {
    const db = await initMapDB();
    await db.clear('mapTiles');
  },

  getStats: async () => {
    const db = await initMapDB();
    const tiles = await db.getAll('mapTiles');
    const validTiles = tiles.filter(tile => new Date() <= new Date(tile.expiresAt));
    return {
      total: tiles.length,
      valid: validTiles.length,
      sizeEstimate: validTiles.reduce((acc, tile) => acc + (tile.tileData?.length || 0), 0),
    };
  },
};

// Map locations cache operations
export const mapLocationsCache = {
  saveLocation: async (destination, coordinates, mapData) => {
    const db = await initMapDB();
    await db.put('mapLocations', {
      locationId: destination.toLowerCase().replace(/\s+/g, '_'),
      destination,
      coordinates,
      mapData, // Cached map view data
      timestamp: new Date().toISOString(),
      lastAccessed: new Date().toISOString(),
    });
  },

  getLocation: async (destination) => {
    const db = await initMapDB();
    return db.get('mapLocations', destination.toLowerCase().replace(/\s+/g, '_'));
  },

  getRecentLocations: async (limit = 10) => {
    const db = await initMapDB();
    const transaction = db.transaction('mapLocations', 'readonly');
    const store = transaction.store;
    // Sort by last accessed date
    const locations = await store.index('timestamp').getAll(null, limit);
    return locations.sort((a, b) => new Date(b.lastAccessed) - new Date(a.lastAccessed)).slice(0, limit);
  },

  getAllLocations: async () => {
    const db = await initMapDB();
    return db.getAll('mapLocations');
  },

  deleteLocation: async (destination) => {
    const db = await initMapDB();
    await db.delete('mapLocations', destination.toLowerCase().replace(/\s+/g, '_'));
  },

  clearAll: async () => {
    const db = await initMapDB();
    await db.clear('mapLocations');
  },
};

// Pre-cache map data for a location
export const preCacheMapData = async (destination, coordinates, zoomLevels = [10, 12, 15]) => {
  try {
    // In a real implementation, this would fetch and cache actual map tiles
    // For now, we'll just cache the location metadata
    await mapLocationsCache.saveLocation(destination, coordinates, {
      lastCached: new Date().toISOString(),
      zoomLevels: zoomLevels,
      center: coordinates,
    });

    console.log(`Pre-cached map data for ${destination}`);
    return true;
  } catch (error) {
    console.error('Error pre-caching map data:', error);
    return false;
  }
};

// Check if map data is available offline
export const isMapAvailableOffline = async (destination) => {
  const location = await mapLocationsCache.getLocation(destination);
  if (!location) return false;
  
  // Check if we have reasonably fresh cached data
  const lastCached = new Date(location.timestamp);
  const now = new Date();
  const hoursDiff = (now - lastCached) / (1000 * 60 * 60);
  
  return hoursDiff < 24 * 7; // Within 7 days
};

// Service worker registration for offline maps (if available)
export const registerMapServiceWorker = async () => {
  if ('serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.register('/sw-map-cache.js');
      console.log('Map caching service worker registered:', registration.scope);
      return registration;
    } catch (error) {
      console.error('Map caching service worker registration failed:', error);
    }
  }
  return null;
};

export default {
  mapTilesCache,
  mapLocationsCache,
  preCacheMapData,
  isMapAvailableOffline,
  registerMapServiceWorker,
};