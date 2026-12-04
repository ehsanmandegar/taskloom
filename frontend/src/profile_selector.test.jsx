import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ProfileSelector from './profile_selector.jsx';
import { ExecutionAPI } from './api_client.js';

// Mock the API client
vi.mock('./api_client.js', () => ({
  ExecutionAPI: {
    getProfiles: vi.fn(),
    applyProfile: vi.fn()
  }
}));

describe('ProfileSelector', () => {
  const mockProfiles = {
    profiles: [
      {
        id: 'fast',
        name: 'Fast Execution',
        description: 'Use fastest available models for quick iterations',
        provider: 'ollama',
        model: 'qwen3.5:0.8b'
      },
      {
        id: 'accurate',
        name: 'Accurate Execution',
        description: 'Use most capable models for important tasks',
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022'
      },
      {
        id: 'local-only',
        name: 'Local Only',
        description: 'Only use local runtimes (no cloud APIs)',
        provider: 'ollama',
        model: 'qwen3:4b'
      }
    ]
  };

  const mockProject = {
    id: 'test-project',
    name: 'Test Project',
    description: 'A test project'
  };

  beforeEach(() => {
    ExecutionAPI.getProfiles.mockClear();
    ExecutionAPI.applyProfile.mockClear();
  });

  it('should render loading state initially', () => {
    ExecutionAPI.getProfiles.mockImplementation(() => new Promise(() => {}));
    
    render(<ProfileSelector project={mockProject} onApply={() => {}} />);
    
    expect(screen.getByText('در حال بارگذاری پروفایل‌ها...')).toBeTruthy();
  });

  it('should load and display profiles', async () => {
    ExecutionAPI.getProfiles.mockResolvedValueOnce(mockProfiles);
    
    render(<ProfileSelector project={mockProject} onApply={() => {}} />);
    
    await waitFor(() => {
      expect(screen.getByText(/Fast Execution/)).toBeTruthy();
    });
  });

  it('should auto-select first profile', async () => {
    ExecutionAPI.getProfiles.mockResolvedValueOnce(mockProfiles);
    
    render(<ProfileSelector project={mockProject} onApply={() => {}} />);
    
    await waitFor(() => {
      const select = screen.getByRole('combobox');
      expect(select.value).toBe('fast');
    });
  });

  it('should display selected profile details', async () => {
    ExecutionAPI.getProfiles.mockResolvedValueOnce(mockProfiles);
    
    render(<ProfileSelector project={mockProject} onApply={() => {}} />);
    
    await waitFor(() => {
      const descriptions = screen.getAllByText(/Use fastest available models/);
      expect(descriptions.length).toBeGreaterThan(0);
      expect(screen.getByText(/ollama/)).toBeTruthy();
      expect(screen.getByText(/qwen3.5:0.8b/)).toBeTruthy();
    });
  });

  it('should change profile when dropdown changes', async () => {
    ExecutionAPI.getProfiles.mockResolvedValueOnce(mockProfiles);
    
    render(<ProfileSelector project={mockProject} onApply={() => {}} />);
    
    await waitFor(() => {
      expect(screen.getByText('Fast Execution')).toBeTruthy();
    });
    
    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: 'accurate' } });
    
    await waitFor(() => {
      expect(screen.getByText('Accurate Execution')).toBeTruthy();
      expect(screen.getByText(/anthropic/)).toBeTruthy();
    });
  });

  it('should apply profile when button is clicked', async () => {
    ExecutionAPI.getProfiles.mockResolvedValueOnce(mockProfiles);
    ExecutionAPI.applyProfile.mockResolvedValueOnce({ ...mockProject, profile: 'fast' });
    
    const onApply = vi.fn();
    
    render(<ProfileSelector project={mockProject} onApply={onApply} />);
    
    await waitFor(() => {
      expect(screen.getByText(/اعمال پروفایل/)).toBeTruthy();
    });
    
    const applyButton = screen.getByText(/اعمال پروفایل/);
    fireEvent.click(applyButton);
    
    await waitFor(() => {
      expect(ExecutionAPI.applyProfile).toHaveBeenCalledWith('fast', mockProject);
      expect(onApply).toHaveBeenCalled();
    });
  });

  it('should show success message after applying', async () => {
    ExecutionAPI.getProfiles.mockResolvedValueOnce(mockProfiles);
    ExecutionAPI.applyProfile.mockResolvedValueOnce({ ...mockProject, profile: 'fast' });
    
    render(<ProfileSelector project={mockProject} onApply={() => {}} />);
    
    await waitFor(() => {
      expect(screen.getByText(/اعمال پروفایل/)).toBeTruthy();
    });
    
    const applyButton = screen.getByText(/اعمال پروفایل/);
    fireEvent.click(applyButton);
    
    await waitFor(() => {
      expect(screen.getByText(/پروفایل با موفقیت اعمال شد/)).toBeTruthy();
    });
  });

  it('should handle API errors', async () => {
    ExecutionAPI.getProfiles.mockRejectedValueOnce(new Error('Network error'));
    
    render(<ProfileSelector project={mockProject} onApply={() => {}} />);
    
    await waitFor(() => {
      expect(screen.getByText(/خطا در بارگذاری پروفایل‌ها/)).toBeTruthy();
    });
  });

  it('should handle apply errors', async () => {
    ExecutionAPI.getProfiles.mockResolvedValueOnce(mockProfiles);
    ExecutionAPI.applyProfile.mockRejectedValueOnce(new Error('Apply failed'));
    
    render(<ProfileSelector project={mockProject} onApply={() => {}} />);
    
    await waitFor(() => {
      expect(screen.getByText(/اعمال پروفایل/)).toBeTruthy();
    });
    
    const applyButton = screen.getByText(/اعمال پروفایل/);
    fireEvent.click(applyButton);
    
    await waitFor(() => {
      expect(screen.getByText(/خطا.*Apply failed/)).toBeTruthy();
    });
  });

  it('should be disabled when disabled prop is true', async () => {
    ExecutionAPI.getProfiles.mockResolvedValueOnce(mockProfiles);
    
    render(<ProfileSelector project={mockProject} onApply={() => {}} disabled={true} />);
    
    await waitFor(() => {
      const select = screen.getByRole('combobox');
      expect(select.disabled).toBe(true);
    });
  });

  it('should disable button when no project provided', async () => {
    ExecutionAPI.getProfiles.mockResolvedValueOnce(mockProfiles);
    
    render(<ProfileSelector project={null} onApply={() => {}} />);
    
    await waitFor(() => {
      const applyButton = screen.getByText(/اعمال پروفایل/);
      expect(applyButton.disabled).toBe(true);
    });
  });
});
