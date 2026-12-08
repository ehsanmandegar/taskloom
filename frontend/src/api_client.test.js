import { describe, it, expect, beforeEach, vi } from 'vitest';
import { RuntimeAPI, ProfileAPI } from './api_client.js';

// Mock fetch globally
global.fetch = vi.fn();

describe('RuntimeAPI', () => {
  beforeEach(() => {
    fetch.mockClear();
  });

  it('getRuntimes should fetch all runtimes', async () => {
    const mockRuntimes = [
      { id: 'codex', provider: 'openai', available: true },
      { id: 'claude', provider: 'anthropic', available: true }
    ];
    
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => mockRuntimes
    });

    const runtimes = await RuntimeAPI.getRuntimes();
    
    expect(fetch).toHaveBeenCalledWith('/api/execution/runtimes');
    expect(runtimes).toEqual(mockRuntimes);
  });

  it('validateRuntime should check availability', async () => {
    const mockValidation = {
      runtime_id: 'ollama',
      available: true,
      message: 'Ollama is available'
    };
    
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => mockValidation
    });

    const result = await RuntimeAPI.validateRuntime('ollama');
    
    expect(fetch).toHaveBeenCalledWith('/api/execution/runtimes/ollama/validate');
    expect(result.available).toBe(true);
  });

  it('should handle API errors', async () => {
    fetch.mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: async () => ({ detail: 'Runtime not found' })
    });

    await expect(RuntimeAPI.getRuntime('invalid')).rejects.toThrow('Runtime not found');
  });
});

describe('ProfileAPI', () => {
  beforeEach(() => {
    fetch.mockClear();
  });

  it('getProfiles should fetch all profiles', async () => {
    const mockProfiles = [
      { id: 'fast', name: 'Fast', description: 'Quick iterations' },
      { id: 'accurate', name: 'Accurate', description: 'High quality' }
    ];
    
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => mockProfiles
    });

    const profiles = await ProfileAPI.getProfiles();
    
    expect(fetch).toHaveBeenCalledWith('/api/execution/profiles');
    expect(profiles).toEqual(mockProfiles);
  });

  it('applyProfile should update project', async () => {
    const mockProject = { id: 'proj-123', name: 'TestProject' };
    const mockUpdated = { ...mockProject, profile: 'fast' };
    
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => mockUpdated
    });

    const result = await ProfileAPI.applyProfile('fast', mockProject);
    
    expect(fetch).toHaveBeenCalledWith(
      '/api/execution/profiles/fast/apply',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ project_id: 'proj-123', project: mockProject })
      })
    );
    expect(result.profile).toBe('fast');
  });
});
