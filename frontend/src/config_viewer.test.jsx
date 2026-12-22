import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import AIProviderConfig from './ai_provider_config.jsx';
import ConfigViewer from './config_viewer.jsx';
import { ExecutionAPI } from './api_client.js';
import { setLanguage } from './i18n';

vi.mock('./api_client.js', () => ({
  ExecutionAPI: { previewConfiguration: vi.fn() }
}));

const aiSettings = { default_provider: 'codex', default_model: 'draft-model', stage_providers: {} };
const project = {
  id: '',
  workflow: { stages: ['analysis', 'custom'] },
  agents: { custom: { enabled: false, project_path: 'private-path' } },
  ai_settings: aiSettings
};
const rows = [
  { stage: 'analysis', source: 'project', runner: 'codex', model: 'draft-model' },
  { stage: 'custom', source: 'disabled' }
];

describe('Execution preview', () => {
  beforeEach(() => {
    ExecutionAPI.previewConfiguration.mockReset();
    setLanguage('en');
  });

  afterEach(() => setLanguage('en'));

  it('shows no panel or request without a project', () => {
    const { container } = render(<ConfigViewer project={null} />);
    expect(container.firstChild).toBeNull();
    expect(ExecutionAPI.previewConfiguration).not.toHaveBeenCalled();
  });

  it('previews unsaved edits from the provider form and shows their source', async () => {
    ExecutionAPI.previewConfiguration.mockResolvedValueOnce({ stages: rows });
    ExecutionAPI.previewConfiguration.mockResolvedValueOnce({
      stages: [{ ...rows[0], source: 'stage', model: 'new-model' }, rows[1]]
    });
    const stageCatalog = [{ id: 'custom', name: 'Custom stage' }];
    const props = { project, stages: project.workflow.stages, stageCatalog, onSettingsChange: vi.fn() };
    const { rerender } = render(<AIProviderConfig {...props} aiSettings={aiSettings} />);

    fireEvent.click(screen.getByRole('button', { name: 'Execution preview' }));
    const table = await screen.findByRole('table', { name: 'Execution preview' });
    expect(within(table).getByText('draft-model')).toBeTruthy();
    expect(within(table).getByText('Project default')).toBeTruthy();
    expect(within(table).getByText('Custom stage')).toBeTruthy();
    expect(within(table).getByText('Disabled')).toBeTruthy();
    expect(ExecutionAPI.previewConfiguration).toHaveBeenNthCalledWith(1, {
      stages: ['analysis', 'custom'],
      agents: { custom: { enabled: false } },
      ai_settings: aiSettings
    }, expect.any(AbortSignal));

    const edited = { ...aiSettings, stage_providers: {
      analysis: { provider: 'codex', model: 'new-model', inherit_from_project: false }
    } };
    rerender(<AIProviderConfig {...props} aiSettings={edited} />);
    expect(screen.queryByRole('table', { name: 'Execution preview' })).toBeNull();
    expect(await screen.findByText('new-model')).toBeTruthy();
    expect(screen.getByText('Stage override')).toBeTruthy();
    expect(ExecutionAPI.previewConfiguration.mock.calls[1][0].ai_settings).toEqual(edited);
  });

  it('offers retry and the guide in Persian', async () => {
    setLanguage('fa');
    ExecutionAPI.previewConfiguration.mockRejectedValueOnce(new Error('Network error'));
    ExecutionAPI.previewConfiguration.mockResolvedValueOnce({ stages: rows });
    render(<ConfigViewer project={project} />);

    expect(await screen.findByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'تلاش دوباره' }));
    expect(await screen.findByRole('table', { name: 'پیش‌نمایش اجرای مراحل' })).toBeTruthy();
    expect(screen.getByText('این تنظیمات چطور انتخاب می‌شوند؟')).toBeTruthy();
  });
});
