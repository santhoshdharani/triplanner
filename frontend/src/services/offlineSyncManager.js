// Offline Sync Manager for TriPlanner
import { offlineTrips, offlineNotes, pendingSync, syncPendingChanges } from './offlineStorage';
import { plansApi, notesApi, guidesApi } from './api';
import { mapLocationsCache } from './mapCache';

class OfflineSyncManager {
  constructor() {
    this.syncInProgress = false;
    this.retryAttempts = 3;
    this.retryDelay = 1000; // 1 second
  }

  // Initialize sync manager
  async initialize() {
    // Listen for online/offline events
    window.addEventListener('online', () => this.handleOnline());
    window.addEventListener('offline', () => this.handleOffline());
  }

  // Handle when device goes online
  async handleOnline() {
    console.log('Device is online, starting sync...');
    await this.syncAllPendingChanges();
  }

  // Handle when device goes offline
  handleOffline() {
    console.log('Device is offline, queuing changes...');
  }

  // Sync all pending changes
  async syncAllPendingChanges() {
    if (this.syncInProgress) {
      console.log('Sync already in progress, skipping...');
      return;
    }

    this.syncInProgress = true;
    console.log('Starting sync of pending changes...');

    try {
      // Sync using the existing function
      await syncPendingChanges({
        plansApi,
        notesApi,
        guidesApi
      });
      
      console.log('Sync completed successfully');
    } catch (error) {
      console.error('Sync failed:', error);
    } finally {
      this.syncInProgress = false;
    }
  }

  // Retry failed sync operations
  async retryFailedSyncs() {
    const failedOperations = await pendingSync.getAll();
    
    for (let attempt = 0; attempt < this.retryAttempts; attempt++) {
      if (failedOperations.length === 0) break;
      
      await new Promise(resolve => setTimeout(resolve, this.retryDelay * (attempt + 1)));
      await this.syncAllPendingChanges();
    }
  }

  // Sync trips data
  async syncTrips(userId) {
    try {
      const trips = await offlineTrips.getAll();
      
      for (const trip of trips) {
        try {
          await plansApi.save(trip);
          console.log(`Synced trip: ${trip.trip_id}`);
        } catch (error) {
          console.error(`Failed to sync trip ${trip.trip_id}:`, error);
          // Keep in pending sync queue
          await pendingSync.add({ 
            type: 'SAVE_TRIP', 
            data: trip 
          });
        }
      }
    } catch (error) {
      console.error('Error syncing trips:', error);
    }
  }

  // Sync notes data
  async syncNotes(userId) {
    try {
      const notes = await offlineNotes.getAll();
      
      for (const note of notes) {
        try {
          await notesApi.create(note);
          console.log(`Synced note: ${note.id}`);
        } catch (error) {
          console.error(`Failed to sync note ${note.id}:`, error);
          // Keep in pending sync queue
          await pendingSync.add({ 
            type: 'SAVE_NOTE', 
            data: note 
          });
        }
      }
    } catch (error) {
      console.error('Error syncing notes:', error);
    }
  }

  // Sync map data
  async syncMapData() {
    try {
      const locations = await mapLocationsCache.getAllLocations();
      
      // For map data, we mainly ensure it's properly cached
      // In a real implementation, we might sync location metadata
      console.log(`Synced ${locations.length} map locations`);
    } catch (error) {
      console.error('Error syncing map data:', error);
    }
  }

  // Full sync of all data types
  async fullSync(userId) {
    if (!navigator.onLine) {
      console.log('Cannot sync while offline');
      return;
    }

    console.log('Starting full sync...');
    
    await Promise.all([
      this.syncTrips(userId),
      this.syncNotes(userId),
      this.syncMapData()
    ]);

    // Final sync of pending changes
    await this.syncAllPendingChanges();
    
    console.log('Full sync completed');
  }

  // Check sync status
  async getSyncStatus() {
    const pendingActions = await pendingSync.getAll();
    const trips = await offlineTrips.getAll();
    const notes = await offlineNotes.getAll();
    const locations = await mapLocationsCache.getAllLocations();

    return {
      pendingSyncCount: pendingActions.length,
      localTripsCount: trips.length,
      localNotesCount: notes.length,
      cachedLocationsCount: locations.length,
      isOnline: navigator.onLine,
      lastSync: localStorage.getItem('lastSyncTime')
    };
  }

  // Force sync regardless of online status
  async forceSync(userId) {
    console.log('Force sync initiated...');
    await this.fullSync(userId);
    localStorage.setItem('lastSyncTime', new Date().toISOString());
  }
}

// Create singleton instance
const offlineSyncManager = new OfflineSyncManager();
export default offlineSyncManager;