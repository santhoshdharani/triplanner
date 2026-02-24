// Main Service Worker for Offline Functionality
const CACHE_NAME = 'triplanner-v1';
const urlsToCache = [
  '/',
  '/index.html',
  '/manifest.json',
  '/assets/',
  '/src/',
];

// Install event - cache essential assets
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('Opened cache');
        return cache.addAll([
          '/',
          '/index.html',
          '/manifest.json',
          // Add essential JS/CSS files here
        ]);
      })
  );
});

// Fetch event - serve cached content when offline
self.addEventListener('fetch', event => {
  // Don't cache certain API calls that need to be fresh
  if (event.request.url.includes('/api/') && 
      !event.request.url.includes('/offline-data')) {
    // Handle API requests specially
    event.respondWith(
      fetch(event.request).catch(() => {
        // If fetch fails, try to get from cache if available
        return caches.match(event.request);
      })
    );
  } else if (event.request.url.includes('maps.googleapis.com') || 
             event.request.url.includes('googleapis.com/maps') ||
             event.request.url.includes('.png') ||
             event.request.url.includes('.jpg') ||
             event.request.url.includes('.jpeg')) {
    // Handle map tile requests
    event.respondWith(
      caches.match(event.request)
        .then(response => {
          if (response) {
            return response;
          }

          const fetchRequest = event.request.clone();

          return fetch(fetchRequest).then(
            response => {
              if (!response || response.status !== 200 || response.type !== 'basic') {
                return response;
              }

              const responseToCache = response.clone();

              caches.open(CACHE_NAME)
                .then(cache => {
                  cache.put(event.request, responseToCache);
                });

              return response;
            }
          ).catch(error => {
            console.error('Map fetch failed:', error);
            // Return a default offline map tile
            return new Response(new Uint8Array(), {
              headers: { 'Content-Type': 'image/png' }
            });
          });
        })
    );
  } else {
    // Handle all other requests
    event.respondWith(
      caches.match(event.request)
        .then(response => {
          if (response) {
            return response;
          }

          return fetch(event.request).then(
            response => {
              // Check if we received a valid response
              if (!response || response.status !== 200 || response.type !== 'basic') {
                return response;
              }

              const responseToCache = response.clone();

              caches.open(CACHE_NAME)
                .then(cache => {
                  cache.put(event.request, responseToCache);
                });

              return response;
            }
          ).catch(error => {
            console.error('Fetch failed:', error);
            // Return offline page for HTML requests
            if (event.request.headers.get('accept').includes('text/html')) {
              return caches.match('/');
            }
            
            // For other requests, return an empty response
            return new Response('', { status: 503, statusText: 'Offline' });
          });
        })
    );
  }
});

// Activate event - clean up old caches
self.addEventListener('activate', event => {
  const cacheWhitelist = [CACHE_NAME];
  
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheWhitelist.indexOf(cacheName) === -1) {
            console.log('Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
});