import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import RuntimeSelector from './runtime_selector.jsx';
import { ExecutionAPI } from './api_client.js';

// Mock the API client
vi.mock('./api_client.js', () => ({
  ExecutionAPI: {
    getRuntimes: vi.fn()
  }
}));

describe('RuntimeSelector', () => {
  const mockRuntimes = {
    runtimes: [
      {
        id: 'codex',
        name: 'Codex CLI',
        status: 'not_installed',
        version: '',
        supported_providers: ['openai'],
        error: 'Codex CLI not found'
      },
      {
        id: 'claude',
        name: 'Claude Code CLI',
        status: 'not_installed',
        version: '',
        supported_providers: ['anthropic'],
        error: 'Claude Code CLI not found'
      },
      {
        id: 'ollama',
        name: 'Ollama API',
        status: 'available',
        version: '0.40.19',
        supported_providers: ['ollama'],
        error: null
      }
    ]
  };

  beforeEach(() => {
    ExecutionAPI.getRuntimes.mockClear();
  });

  it('should render loading state initially', () => {
    ExecutionAPI.getRuntimes.mockImplementation(() => new Promise(() => {}));
    
    render(<RuntimeSelector value="" onChange={() => {}} />);
    
    expect(screen.getByText('در حال بارگذاری...')).toBeTruthy();
  });

  it('should load and display runtimes', async () => {
    ExecutionAPI.getRuntimes.mockResolvedValueOnce(mockRuntimes);
    
    render(<RuntimeSelector value="" onChange={() => {}} />);
    
    await waitFor(() => {
      expect(screen.getByText('Codex CLI')).toBeTruthy();
      expect(screen.getByText('Claude Code CLI')).toBeTruthy();
      expect(screen.getByText('Ollama API')).toBeTruthy();
    });
  });

  it('should show status badges', async () => {
    ExecutionAPI.getRuntimes.mockResolvedValueOnce(mockRuntimes);
    
    render(<RuntimeSelector value="" onChange={() => {}} />);
    
    await waitFor(() => {
      const badges = screen.getAllByText(/موجود|نصب نشده/);
      expect(badges.length).toBeGreaterThan(0);
    });
  });

  it('should call onChange when runtime is selected', async () => {
    ExecutionAPI.getRuntimes.mockResolvedValueOnce(mockRuntimes);
    const onChange = vi.fn();
    
    render(<RuntimeSelector value="" onChange={onChange} />);
    
    await waitFor(() => {
      expect(screen.getByText('Ollama API')).toBeTruthy();
    });
    
    const ollamaOption = screen.getByText('Ollama API').closest('div');
    fireEvent.click(ollamaOption);
    
    expect(onChange).toHaveBeenCalledWith('ollama');
  });

  it('should display selected runtime info', async () => {
    ExecutionAPI.getRuntimes.mockResolvedValueOnce(mockRuntimes);
    
    render(<RuntimeSelector value="ollama" onChange={() => {}} />);
    
    await waitFor(() => {
      expect(screen.getByText(/انتخاب شده.*Ollama API/)).toBeTruthy();
      expect(screen.getByText(/نسخه.*0\.40\.19/)).toBeTruthy();
    });
  });

  it('should handle API errors', async () => {
    ExecutionAPI.getRuntimes.mockRejectedValueOnce(new Error('Network error'));
    
    render(<RuntimeSelector value="" onChange={() => {}} />);
    
    await waitFor(() => {
      expect(screen.getByText(/خطا در بارگذاری/)).toBeTruthy();
    });
  });

  it('should allow retry on error', async () => {
    ExecutionAPI.getRuntimes
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce(mockRuntimes);
    
    render(<RuntimeSelector value="" onChange={() => {}} />);
    
    await waitFor(() => {
      expect(screen.getByText(/خطا در بارگذاری/)).toBeTruthy();
    });
    
    const retryButton = screen.getByText('تلاش مجدد');
    fireEvent.click(retryButton);
    
    await waitFor(() => {
      expect(screen.getByText('Ollama API')).toBeTruthy();
    });
  });

  it('should be disabled when disabled prop is true', async () => {
    ExecutionAPI.getRuntimes.mockResolvedValueOnce(mockRuntimes);
    const onChange = vi.fn();
    
    render(<RuntimeSelector value="" onChange={onChange} disabled={true} />);
    
    await waitFor(() => {
      expect(screen.getByText('Ollama API')).toBeTruthy();
    });
    
    const ollamaOption = screen.getByText('Ollama API').closest('div');
    fireEvent.click(ollamaOption);
    
    // onChange should not be called when disabled
    expect(onChange).not.toHaveBeenCalled();
  });

  it('should update when value prop changes', async () => {
    ExecutionAPI.getRuntimes.mockResolvedValueOnce(mockRuntimes);
    
    const { rerender } = render(<RuntimeSelector value="codex" onChange={() => {}} />);
    
    await waitFor(() => {
      expect(screen.getByText('Codex CLI')).toBeTruthy();
    });
    
    // Update value prop
    rerender(<RuntimeSelector value="ollama" onChange={() => {}} />);
    
    await waitFor(() => {
      const ollamaRadio = screen.getAllByRole('radio').find(r => r.value === 'ollama');
      expect(ollamaRadio.checked).toBe(true);
    });
  });

  it('should show backend error and configuration statuses accurately', async () => {
    ExecutionAPI.getRuntimes.mockResolvedValueOnce({
      runtimes: [
        {
          id: 'ollama',
          name: 'Ollama API',
          status: 'error',
          version: 'unknown',
          supported_providers: ['ollama'],
          error: 'Cannot connect to Ollama at http://localhost:11434'
        },
        {
          id: 'codex',
          name: 'Codex CLI',
          status: 'not_configured',
          version: '',
          supported_providers: ['openai'],
          error: null
        }
      ]
    });

    render(<RuntimeSelector value=ollama onChange={() => {}} />);

    await waitFor(() => {
      expect(screen.getByText('خطا')).toBeTruthy();
      expect(screen.getByText('پیکربندی نشده')).toBeTruthy();
      expect(screen.getByText(/Cannot connect to Ollama/)).toBeTruthy();
    });
    expect(screen.queryByText(/unknown/i)).toBeNull();
  });
});
