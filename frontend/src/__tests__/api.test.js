// Tests for API service
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import axios from 'axios';
import { itineraryApi, plansApi, notesApi, guidesApi, hiddenGemsApi, chatApi, budgetApi, safetyApi, rewardsApi } from '../services/api';

// Mock axios
vi.mock('axios');
const mockedAxios = vi.mocked(axios);

describe('API Service', () => {
  beforeEach(() => {
    // Reset mocks before each test
    vi.clearAllMocks();
  });

  describe('Itinerary API', () => {
    it('should generate itinerary', async () => {
      const mockData = { destination: 'Paris', days: 5 };
      const responseData = { trip_id: 'test-id', itinerary: [] };
      
      mockedAxios.post.mockResolvedValue({ data: responseData });

      const result = await itineraryApi.generate(mockData);
      
      expect(mockedAxios.post).toHaveBeenCalledWith('/generate-itinerary', mockData);
      expect(result).toEqual(responseData);
    });

    it('should replan itinerary', async () => {
      const mockData = { trip_id: 'test-id', skipped_places: [] };
      const responseData = { trip_id: 'test-id', itinerary: [] };
      
      mockedAxios.post.mockResolvedValue({ data: responseData });

      const result = await itineraryApi.replan(mockData);
      
      expect(mockedAxios.post).toHaveBeenCalledWith('/replan', mockData);
      expect(result).toEqual(responseData);
    });

    it('should get safety info', async () => {
      const city = 'Paris';
      const responseData = { safety_score: 8.5, crime_level: 'low' };
      
      mockedAxios.get.mockResolvedValue({ data: responseData });

      const result = await itineraryApi.getSafetyInfo(city);
      
      expect(mockedAxios.get).toHaveBeenCalledWith(`/safety-info/${encodeURIComponent(city)}`);
      expect(result).toEqual(responseData);
    });
  });

  describe('Plans API', () => {
    it('should save plan', async () => {
      const mockData = { destination: 'Tokyo', days: 7 };
      const responseData = { trip_id: 'new-id' };
      
      mockedAxios.post.mockResolvedValue({ data: responseData });

      const result = await plansApi.save(mockData);
      
      expect(mockedAxios.post).toHaveBeenCalledWith('/save-plan', mockData);
      expect(result).toEqual(responseData);
    });

    it('should get plan', async () => {
      const tripId = 'test-id';
      const responseData = { destination: 'Tokyo', days: 7 };
      
      mockedAxios.get.mockResolvedValue({ data: responseData });

      const result = await plansApi.get(tripId);
      
      expect(mockedAxios.get).toHaveBeenCalledWith(`/get-plan/${tripId}`);
      expect(result).toEqual(responseData);
    });
  });

  describe('Notes API', () => {
    it('should create note', async () => {
      const mockData = { title: 'Test Note', content: 'Test content' };
      const responseData = { id: 'note-id', title: 'Test Note' };
      
      mockedAxios.post.mockResolvedValue({ data: responseData });

      const result = await notesApi.create(mockData);
      
      expect(mockedAxios.post).toHaveBeenCalledWith('/notes', mockData);
      expect(result).toEqual(responseData);
    });

    it('should get notes by trip', async () => {
      const tripId = 'test-trip';
      const responseData = [{ id: 'note1', title: 'Note 1' }];
      
      mockedAxios.get.mockResolvedValue({ data: responseData });

      const result = await notesApi.getByTrip(tripId);
      
      expect(mockedAxios.get).toHaveBeenCalledWith(`/notes/${tripId}`);
      expect(result).toEqual(responseData);
    });
  });

  describe('Safety API', () => {
    it('should get safety report', async () => {
      const city = 'London';
      const responseData = { risk_level: 'medium', tips: [] };
      
      mockedAxios.get.mockResolvedValue({ data: responseData });

      const result = await safetyApi.getReport(city);
      
      expect(mockedAxios.get).toHaveBeenCalledWith(`/safety/report/${encodeURIComponent(city)}`);
      expect(result).toEqual(responseData);
    });
  });
});