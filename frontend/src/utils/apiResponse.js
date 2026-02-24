// API Response Utilities for Frontend
import { toast } from 'react-toastify';

class ApiResponseHandler {
  /**
   * Handle successful API responses consistently
   */
  static handleSuccess(response, successMessage = null) {
    const data = response?.data || response;
    
    if (successMessage) {
      toast.success(successMessage, {
        position: "bottom-center",
        autoClose: 3000,
      });
    }
    
    return data;
  }
  
  /**
   * Handle API responses with success/error logic
   */
  static handleResponse(response, successMessage = null, errorMessage = null) {
    const data = response?.data || response;
    
    if (data?.success || data?.success === undefined) {
      // If there's no explicit success field, assume success
      if (successMessage) {
        toast.success(successMessage, {
          position: "bottom-center",
          autoClose: 3000,
        });
      }
      return data;
    } else {
      // Explicit failure
      const errorMsg = data?.error || data?.message || errorMessage || 'Operation failed';
      toast.error(errorMsg, {
        position: "bottom-center",
        autoClose: 5000,
      });
      return null;
    }
  }
  
  /**
   * Handle paginated API responses
   */
  static handlePaginatedResponse(response) {
    const data = response?.data || response;
    
    if (data?.data?.items !== undefined && data?.data?.pagination !== undefined) {
      // It's a paginated response
      return {
        items: data.data.items,
        pagination: data.data.pagination,
        success: data.success !== false,
        message: data.message
      };
    }
    
    // If not paginated, return as-is
    return data;
  }
  
  /**
   * Extract specific data from API response
   */
  static extractData(response, path = null) {
    const data = response?.data || response;
    
    if (path) {
      return this.getNestedProperty(data, path);
    }
    
    return data?.data || data;
  }
  
  /**
   * Helper to get nested property using dot notation
   */
  static getNestedProperty(obj, path) {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }
  
  /**
   * Create a consistent loading state wrapper
   */
  static async withLoading(setLoading, operation) {
    try {
      setLoading(true);
      const result = await operation();
      return result;
    } finally {
      setLoading(false);
    }
  }
  
  /**
   * Wrap async operations with consistent error handling
   */
  static async withErrorHandling(operation, options = {}) {
    const {
      loadingSetter = null,
      successMessage = null,
      errorMessage = null,
      showSuccessToast = true,
      showErrorToast = true
    } = options;
    
    try {
      if (loadingSetter) loadingSetter(true);
      
      const result = await operation();
      
      if (showSuccessToast && successMessage) {
        toast.success(successMessage, {
          position: "bottom-center",
          autoClose: 3000,
        });
      }
      
      return result;
    } catch (error) {
      if (showErrorToast) {
        const errorMsg = errorMessage || error.message || 'Operation failed';
        toast.error(errorMsg, {
          position: "bottom-center",
          autoClose: 5000,
        });
      }
      throw error;
    } finally {
      if (loadingSetter) loadingSetter(false);
    }
  }
  
  /**
   * Handle bulk operations with individual result tracking
   */
  static async handleBulkOperation(operations, options = {}) {
    const {
      onProgress = null,
      onSuccess = null,
      onError = null,
      successMessage = 'Bulk operation completed',
      errorMessage = 'Some operations failed'
    } = options;
    
    const results = [];
    let successCount = 0;
    let errorCount = 0;
    
    for (let i = 0; i < operations.length; i++) {
      try {
        const result = await operations[i]();
        results.push({ success: true, data: result, index: i });
        successCount++;
        
        if (onSuccess) onSuccess(result, i);
      } catch (error) {
        results.push({ success: false, error, index: i });
        errorCount++;
        
        if (onError) onError(error, i);
      }
      
      if (onProgress) {
        onProgress(i + 1, operations.length, successCount, errorCount);
      }
    }
    
    if (errorCount === 0) {
      toast.success(`${successMessage} (${successCount} successful)`, {
        position: "bottom-center",
        autoClose: 3000,
      });
    } else if (successCount > 0) {
      toast.warning(`${errorMessage} (${successCount} successful, ${errorCount} failed)`, {
        position: "bottom-center",
        autoClose: 5000,
      });
    } else {
      toast.error(`${errorMessage} (all ${errorCount} failed)`, {
        position: "bottom-center",
        autoClose: 5000,
      });
    }
    
    return {
      results,
      successCount,
      errorCount,
      total: operations.length
    };
  }
}

export default ApiResponseHandler;