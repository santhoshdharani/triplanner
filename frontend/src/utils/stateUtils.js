// State Management Utilities for Frontend

/**
 * Utility functions for consistent state management
 */

/**
 * Update nested state properties safely
 */
export function updateNestedState(currentState, path, value) {
  const keys = path.split('.');
  const lastKey = keys.pop();
  
  let result = { ...currentState };
  let current = result;
  
  for (const key of keys) {
    current[key] = { ...current[key] };
    current = current[key];
  }
  
  current[lastKey] = value;
  return result;
}

/**
 * Deep merge two objects
 */
export function deepMerge(target, source) {
  const output = { ...target };
  
  if (isObject(target) && isObject(source)) {
    Object.keys(source).forEach(key => {
      if (isObject(source[key])) {
        if (!(key in target)) {
          Object.assign(output, { [key]: source[key] });
        } else {
          output[key] = deepMerge(target[key], source[key]);
        }
      } else {
        Object.assign(output, { [key]: source[key] });
      }
    });
  }
  
  return output;
}

/**
 * Check if value is an object
 */
function isObject(item) {
  return (item && typeof item === 'object' && !Array.isArray(item));
}

/**
 * Create a debounced function
 */
export function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

/**
 * Create a memoized function
 */
export function memoize(func) {
  const cache = new Map();
  return function (...args) {
    const key = JSON.stringify(args);
    if (cache.has(key)) {
      return cache.get(key);
    }
    const result = func.apply(this, args);
    cache.set(key, result);
    return result;
  };
}

/**
 * Safe state updater that handles async updates
 */
export function safeStateUpdater(setter, valueOrUpdater) {
  try {
    if (typeof valueOrUpdater === 'function') {
      setter(prev => {
        try {
          return valueOrUpdater(prev);
        } catch (error) {
          console.error('Error in state update function:', error);
          return prev;
        }
      });
    } else {
      setter(valueOrUpdater);
    }
  } catch (error) {
    console.error('Error setting state:', error);
  }
}

/**
 * Create a state reducer with consistent patterns
 */
export function createStateReducer(initialState, actionHandlers) {
  return function reducer(state = initialState, action) {
    if (actionHandlers[action.type]) {
      return actionHandlers[action.type](state, action.payload);
    }
    return state;
  };
}

/**
 * Async state management helper
 */
export class AsyncStateManager {
  constructor(initialState = {}) {
    this.state = initialState;
    this.listeners = [];
  }
  
  setState(newState) {
    this.state = { ...this.state, ...newState };
    this.notifyListeners();
  }
  
  getState() {
    return this.state;
  }
  
  subscribe(listener) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }
  
  notifyListeners() {
    this.listeners.forEach(listener => listener(this.state));
  }
  
  async executeAsync(action) {
    try {
      const result = await action(this.state);
      return result;
    } catch (error) {
      console.error('Async action error:', error);
      throw error;
    }
  }
}

// The useFormState function is meant to be used within React components
// It requires React hooks and should be implemented directly in components

// Note: The useFormState function is meant to be used within React components
// It requires React hooks and should be imported and used inside components