import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import AgentSettingsFields from './agent_settings_fields.jsx';
import { clearSession, saveSession } from './auth.js';

afterEach(() => {
  cleanup();
  clearSession();
  vi.unstubAllGlobals();
});

it('fills only the chosen field and keeps each prepare checkbox below its command', async () => {
  saveSession({ token: 'test-session' });
  const onApply = vi.fn();
  const agent = { project_path: '/project', run_command: 'npm start' };
  const fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      evidence: { setup_command: ['package-lock.json'], run_command: ['package.json'] },
      values: { setup_command: 'npm ci', run_command: 'npm run dev' },
    }),
  });
  vi.stubGlobal('fetch', fetch);
  render(<AgentSettingsFields
    api="" project={{ id: 'draft', name: 'Draft', agents: { frontend: agent } }} stage="frontend" label="Frontend"
    repo={{ provider: 'gitlab', mode: 'existing', url: 'https://gitlab.example.test/team/app.git', default_branch: 'dev' }}
    onApply={onApply} onRepositoryChange={vi.fn()} t={key => key}
  />);
  const installCommand = screen.getByLabelText('install_command', { selector: 'input' });
  const installCheckbox = screen.getByRole('checkbox', { name: 'agent_install_on_prepare' });
  expect(installCommand.compareDocumentPosition(installCheckbox) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'agent_suggest_field · install_command' }));
  expect(await screen.findByText('package-lock.json')).toBeTruthy();
  expect(onApply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'agent_suggest_apply' }));
  expect(onApply).toHaveBeenCalledWith({ setup_command: 'npm ci' }, agent);
  expect(JSON.parse(fetch.mock.calls[0][1].body).agents.frontend.repository.default_branch).toBe('dev');

  fireEvent.click(screen.getByRole('button', { name: 'agent_suggest_all' }));
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('agent_suggest_missing'));
  expect(fetch).toHaveBeenCalledTimes(2);
  for (const [, options] of fetch.mock.calls) {
    expect(options.headers).toMatchObject({
      Authorization: 'Bearer test-session',
      'Content-Type': 'application/json',
    });
  }
  expect(onApply).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'agent_suggest_apply' }));
  expect(onApply).toHaveBeenCalledWith({ setup_command: 'npm ci', run_command: 'npm run dev' }, agent);
});
