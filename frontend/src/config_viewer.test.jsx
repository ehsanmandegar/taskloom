import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import ConfigViewer from './config_viewer.jsx';
import { ExecutionAPI } from './api_client.js';

vi.mock('./api_client.js', () => ({
  ExecutionAPI: {
    resolveConfiguration: vi.fn()
  }
}));

describe('ConfigViewer', () => {
  const mockProject = { id: 'test-project', name: 'Test Project' };
  const mockConfig = {
    hierarchy: [
      { level: 'Global Default', provider: 'ollama', runtime: 'ollama', applied: false, overridden_by: 'Project' },
      { level: 'Project', provider: 'anthropic', runtime: 'claude', applied: true }
    ],
    final_config: {
      provider: 'anthropic',
      runtime: 'claude',
      model: 'claude-3-5-sonnet',
      source: 'Project'
    }
  };

  beforeEach(() => {
    ExecutionAPI.resolveConfiguration.mockClear();
  });

  it('should show message when no project provided', () => {
    render(<ConfigViewer project={null} />);
    expect(screen.getByText(/هیچ پروژه‌ای انتخاب نشده است/)).toBeTruthy();
  });

  it('should load and display configuration', async () => {
    ExecutionAPI.resolveConfiguration.mockResolvedValueOnce(mockConfig);
    
    render(<ConfigViewer project={mockProject} />);
    
    await waitFor(() => {
      expect(screen.getByText(/پیکربندی نهایی/)).toBeTruthy();
      const anthropics = screen.getAllByText(/anthropic/);
      expect(anthropics.length).toBeGreaterThan(0);
    }, { timeout: 3000 });
  });

  it('should handle API errors', async () => {
    ExecutionAPI.resolveConfiguration.mockRejectedValueOnce(new Error('Network error'));
    
    render(<ConfigViewer project={mockProject} />);
    
    await waitFor(() => {
      expect(screen.getByText(/خطا در بارگذاری پیکربندی/)).toBeTruthy();
    }, { timeout: 3000 });
  });
});
