// Tests for error handling utilities
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ErrorHandler } from '../utils/errors.jsx';

// Mock toast
vi.mock('react-toastify', () => ({
  toast: {
    error: vi.fn(),
    warn: vi.fn(),
    success: vi.fn(),
  }
}));

describe('ErrorHandler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('handleApiError', () => {
    it('should handle offline error', () => {
      // Mock offline state
      Object.defineProperty(navigator, 'onLine', {
        writable: true,
        value: false,
      });

      const mockError = new Error('Network error');
      ErrorHandler.handleApiError(mockError);

      // Should show offline warning
      expect(vi.mocked(toast.warn)).toHaveBeenCalled();
    });

    it('should handle 400 error', () => {
      Object.defineProperty(navigator, 'onLine', {
        writable: true,
        value: true,
      });

      const mockError = {
        response: {
          status: 400,
          data: { message: 'Bad request' }
        }
      };

      ErrorHandler.handleApiError(mockError);

      expect(vi.mocked(toast.error)).toHaveBeenCalledWith(
        'Bad request',
        expect.any(Object)
      );
    });

    it('should handle 401 error', () => {
      Object.defineProperty(navigator, 'onLine', {
        writable: true,
        value: true,
      });

      const mockError = {
        response: {
          status: 401,
          data: {}
        }
      };

      ErrorHandler.handleApiError(mockError);

      expect(vi.mocked(toast.error)).toHaveBeenCalledWith(
        'Authentication required. Please sign in.',
        expect.any(Object)
      );
    });

    it('should handle 404 error', () => {
      Object.defineProperty(navigator, 'onLine', {
        writable: true,
        value: true,
      });

      const mockError = {
        response: {
          status: 404,
          data: {}
        }
      };

      ErrorHandler.handleApiError(mockError);

      expect(vi.mocked(toast.error)).toHaveBeenCalledWith(
        'Resource not found.',
        expect.any(Object)
      );
    });

    it('should handle network error', () => {
      Object.defineProperty(navigator, 'onLine', {
        writable: true,
        value: true,
      });

      const mockError = {
        request: {},
        message: 'Network error'
      };

      ErrorHandler.handleApiError(mockError);

      expect(vi.mocked(toast.error)).toHaveBeenCalledWith(
        'Network error. Please check your connection.',
        expect.any(Object)
      );
    });
  });

  describe('handleOfflineError', () => {
    it('should show offline warning', () => {
      ErrorHandler.handleOfflineError('Testing context');

      expect(vi.mocked(toast.warn)).toHaveBeenCalledWith(
        'You are currently offline. Testing context requires internet connection.',
        expect.any(Object)
      );
    });

    it('should show generic offline warning', () => {
      ErrorHandler.handleOfflineError();

      expect(vi.mocked(toast.warn)).toHaveBeenCalledWith(
        'You are currently offline. This action requires internet connection.',
        expect.any(Object)
      );
    });
  });

  describe('handleUnexpectedError', () => {
    it('should show unexpected error', () => {
      const error = new Error('Unexpected error');
      ErrorHandler.handleUnexpectedError(error, 'test context');

      expect(vi.mocked(toast.error)).toHaveBeenCalledWith(
        'An unexpected error occurred in test context',
        expect.any(Object)
      );
    });
  });
});
