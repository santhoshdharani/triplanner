// Tests for API response handling utilities
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ApiResponseHandler from '../utils/apiResponse';

// Mock toast
vi.mock('react-toastify', () => ({
  toast: {
    error: vi.fn(),
    warn: vi.fn(),
    success: vi.fn(),
  }
}));

describe('ApiResponseHandler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('handleSuccess', () => {
    it('should handle success response', () => {
      const response = { data: { message: 'Success' } };
      const result = ApiResponseHandler.handleSuccess(response, 'Operation succeeded');

      expect(result).toEqual({ message: 'Success' });
      expect(vi.mocked(toast.success)).toHaveBeenCalledWith(
        'Operation succeeded',
        expect.any(Object)
      );
    });

    it('should handle direct data', () => {
      const data = { message: 'Direct data' };
      const result = ApiResponseHandler.handleSuccess(data);

      expect(result).toEqual(data);
      expect(vi.mocked(toast.success)).not.toHaveBeenCalled();
    });
  });

  describe('handleResponse', () => {
    it('should handle successful response', () => {
      const response = { data: { success: true, message: 'Success' } };
      const result = ApiResponseHandler.handleResponse(response, 'Success message');

      expect(result).toEqual({ success: true, message: 'Success' });
      expect(vi.mocked(toast.success)).toHaveBeenCalledWith(
        'Success message',
        expect.any(Object)
      );
    });

    it('should handle failed response', () => {
      const response = { data: { success: false, error: 'Error occurred' } };
      const result = ApiResponseHandler.handleResponse(response, null, 'Default error');

      expect(result).toBeNull();
      expect(vi.mocked(toast.error)).toHaveBeenCalledWith(
        'Error occurred',
        expect.any(Object)
      );
    });

    it('should handle response without success field', () => {
      const response = { data: { message: 'No success field' } };
      const result = ApiResponseHandler.handleResponse(response);

      expect(result).toEqual({ message: 'No success field' });
    });
  });

  describe('handlePaginatedResponse', () => {
    it('should handle paginated response', () => {
      const response = {
        data: {
          data: {
            items: [{ id: 1 }, { id: 2 }],
            pagination: { page: 1, total: 10 }
          }
        }
      };

      const result = ApiResponseHandler.handlePaginatedResponse(response);

      expect(result).toEqual({
        items: [{ id: 1 }, { id: 2 }],
        pagination: { page: 1, total: 10 },
        success: true
      });
    });

    it('should handle non-paginated response', () => {
      const response = { data: { message: 'Not paginated' } };
      const result = ApiResponseHandler.handlePaginatedResponse(response);

      expect(result).toEqual({ message: 'Not paginated' });
    });
  });

  describe('extractData', () => {
    it('should extract nested data', () => {
      const response = {
        data: {
          user: {
            profile: {
              name: 'John Doe'
            }
          }
        }
      };

      const result = ApiResponseHandler.extractData(response, 'user.profile.name');
      expect(result).toBe('John Doe');
    });

    it('should extract direct data', () => {
      const response = { data: { message: 'Hello' } };
      const result = ApiResponseHandler.extractData(response);

      expect(result).toEqual({ message: 'Hello' });
    });
  });

  describe('withLoading', () => {
    it('should handle loading state', async () => {
      const setLoading = vi.fn();
      const operation = vi.fn().mockResolvedValue('result');

      const result = await ApiResponseHandler.withLoading(setLoading, operation);

      expect(setLoading).toHaveBeenCalledWith(true);
      expect(setLoading).toHaveBeenCalledWith(false);
      expect(operation).toHaveBeenCalled();
      expect(result).toBe('result');
    });

    it('should handle loading state with error', async () => {
      const setLoading = vi.fn();
      const operation = vi.fn().mockRejectedValue(new Error('Error'));

      await expect(ApiResponseHandler.withLoading(setLoading, operation))
        .rejects.toThrow('Error');

      expect(setLoading).toHaveBeenCalledWith(true);
      expect(setLoading).toHaveBeenCalledWith(false);
    });
  });

  describe('withErrorHandling', () => {
    it('should handle successful operation', async () => {
      const operation = vi.fn().mockResolvedValue('success result');
      const options = { successMessage: 'Success!' };

      const result = await ApiResponseHandler.withErrorHandling(operation, options);

      expect(operation).toHaveBeenCalled();
      expect(result).toBe('success result');
      expect(vi.mocked(toast.success)).toHaveBeenCalledWith(
        'Success!',
        expect.any(Object)
      );
    });

    it('should handle failed operation', async () => {
      const operation = vi.fn().mockRejectedValue(new Error('Failed'));
      const options = { errorMessage: 'Error occurred' };

      await expect(ApiResponseHandler.withErrorHandling(operation, options))
        .rejects.toThrow('Failed');

      expect(vi.mocked(toast.error)).toHaveBeenCalledWith(
        'Error occurred',
        expect.any(Object)
      );
    });
  });
});