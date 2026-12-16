import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ProfileSelector from './profile_selector.jsx';
import { ExecutionAPI } from './api_client.js';

vi.mock('./api_client.js', () => ({ ExecutionAPI: {
  getProfiles: vi.fn(), applyProfile: vi.fn(),
} }));

const project = { id: 'existing', name: 'Unsaved name', agents: { backend: {} } };
const updated = { ...project, ai_settings: { default_provider: 'ollama', default_model: 'small' } };
const profiles = { profiles: [{ id: 'fast', name: 'Fast Execution', description: 'Quick iteration',
  provider: 'ollama', model: 'small', timeout_seconds: 600,
  stages: { backend: { provider: 'ollama', model: 'small' } },
}] };

beforeEach(() => {
  vi.resetAllMocks();
  ExecutionAPI.getProfiles.mockResolvedValue(profiles);
  ExecutionAPI.applyProfile.mockResolvedValue({ success: true, profile: 'fast', project: updated });
});
afterEach(cleanup);

async function ready() {
  await screen.findByRole('combobox');
  return screen.getByRole('button');
}

describe('project execution presets', () => {
  it('previews changes using the unsaved form and returns the actual project', async () => {
    const onApply = vi.fn();
    const onSubmit = vi.fn(e => e.preventDefault());
    render(<form onSubmit={onSubmit}><ProfileSelector project={project} onApply={onApply} draftOnly /></form>);
    fireEvent.click(await ready());
    await waitFor(() => expect(onApply).toHaveBeenCalledWith(updated));
    expect(ExecutionAPI.applyProfile).toHaveBeenCalledWith('fast', project, {
      persist: false, replace_overrides: true,
    });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('keeps immediate application working for existing consumers', async () => {
    const onApply = vi.fn();
    render(<ProfileSelector project={project} onApply={onApply} />);
    fireEvent.click(await ready());
    await waitFor(() => expect(onApply).toHaveBeenCalledWith(updated));
    expect(ExecutionAPI.applyProfile).toHaveBeenCalledWith('fast', project);
  });

  it('does not replace the form when application fails', async () => {
    ExecutionAPI.applyProfile.mockRejectedValue(new Error('Unavailable preset'));
    const onApply = vi.fn();
    render(<ProfileSelector project={project} onApply={onApply} draftOnly />);
    fireEvent.click(await ready());
    await screen.findByText(/Unavailable preset/);
    expect(onApply).not.toHaveBeenCalled();
  });

  it('shows stage models and timeout before application', async () => {
    render(<ProfileSelector project={project} draftOnly />);
    await ready();
    expect(screen.getByText(/backend:/)).toBeTruthy();
    expect(screen.getByText(/600/)).toBeTruthy();
    expect(ExecutionAPI.applyProfile).not.toHaveBeenCalled();
  });

  it('disables application while the project is saving', async () => {
    render(<ProfileSelector project={project} draftOnly disabled />);
    expect((await ready()).disabled).toBe(true);
    expect(screen.getByRole('combobox').disabled).toBe(true);
  });
});
