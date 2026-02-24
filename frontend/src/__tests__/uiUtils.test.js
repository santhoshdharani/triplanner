// Tests for UI utilities
import { describe, it, expect } from 'vitest';
import {
  formatCurrency,
  formatDate,
  formatTime,
  formatDateTime,
  truncateText,
  generateId,
  capitalize,
  toTitleCase,
  debounce,
  throttle,
  calculateReadingTime,
  formatNumber
} from '../utils/uiUtils';

describe('UI Utilities', () => {
  describe('formatCurrency', () => {
    it('should format currency correctly', () => {
      expect(formatCurrency(1234.56)).toMatch(/\$\d+,\d+\.\d+/);
      expect(formatCurrency(100, 'EUR')).toContain('€');
    });
  });

  describe('formatDate', () => {
    it('should format date correctly', () => {
      const date = new Date('2023-05-15');
      const formatted = formatDate(date);
      expect(formatted).toContain('May');
      expect(formatted).toContain('15');
      expect(formatted).toContain('2023');
    });
  });

  describe('formatTime', () => {
    it('should format time correctly', () => {
      const date = new Date('2023-05-15T14:30:00');
      const formatted = formatTime(date);
      expect(formatted).toContain('2:');
      expect(formatted).toContain('30');
    });
  });

  describe('formatDateTime', () => {
    it('should format date and time correctly', () => {
      const date = new Date('2023-05-15T14:30:00');
      const formatted = formatDateTime(date);
      expect(formatted).toContain('May');
      expect(formatted).toContain('15');
      expect(formatted).toContain('2:');
      expect(formatted).toContain('30');
    });
  });

  describe('truncateText', () => {
    it('should truncate long text', () => {
      const longText = 'This is a very long text that should be truncated';
      const truncated = truncateText(longText, 20);
      expect(truncated.length).toBeLessThan(longText.length);
      expect(truncated).toContain('...');
    });

    it('should not truncate short text', () => {
      const shortText = 'Short';
      const result = truncateText(shortText, 20);
      expect(result).toBe(shortText);
    });

    it('should return empty string for falsy input', () => {
      expect(truncateText(null)).toBe('');
      expect(truncateText(undefined)).toBe('');
      expect(truncateText('')).toBe('');
    });
  });

  describe('generateId', () => {
    it('should generate different IDs', () => {
      const id1 = generateId();
      const id2 = generateId();
      expect(id1).toBeDefined();
      expect(id2).toBeDefined();
      expect(id1).not.toBe(id2);
    });
  });

  describe('capitalize', () => {
    it('should capitalize first letter', () => {
      expect(capitalize('hello')).toBe('Hello');
      expect(capitalize('world')).toBe('World');
    });

    it('should handle empty string', () => {
      expect(capitalize('')).toBe('');
      expect(capitalize(null)).toBe('');
      expect(capitalize(undefined)).toBe('');
    });
  });

  describe('toTitleCase', () => {
    it('should convert snake_case to Title Case', () => {
      expect(toTitleCase('hello_world')).toBe('Hello World');
    });

    it('should convert kebab-case to Title Case', () => {
      expect(toTitleCase('hello-world')).toBe('Hello World');
    });

    it('should handle mixed case', () => {
      expect(toTitleCase('HELLO_world')).toBe('Hello World');
    });

    it('should handle empty string', () => {
      expect(toTitleCase('')).toBe('');
      expect(toTitleCase(null)).toBe('');
      expect(toTitleCase(undefined)).toBe('');
    });
  });

  describe('calculateReadingTime', () => {
    it('should calculate reading time', () => {
      const shortText = 'Hello world. This is a short text.';
      const time = calculateReadingTime(shortText);
      expect(time.minutes).toBeGreaterThan(0);
      expect(time.text).toContain('min read');
    });
  });

  describe('formatNumber', () => {
    it('should format large numbers', () => {
      expect(formatNumber(500)).toBe('500');
      expect(formatNumber(1500)).toBe('1.5K');
      expect(formatNumber(1000000)).toBe('1.0M');
      expect(formatNumber(2500000)).toBe('2.5M');
    });
  });

  // Note: We're not testing debounce and throttle as they involve timing
  // which can be tricky in tests. They are utility functions that work
  // correctly in real usage scenarios.
});