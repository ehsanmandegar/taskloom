import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';

vi.mock('./auth.js', () => ({
  authJson: vi.fn(),
  isSuperAdmin: () => false,
  isTeamAdmin: () => true,
  revokeSession: vi.fn(),
  saveSession: vi.fn(),
  clearSession: vi.fn(),
  loadSession: () => null,
  authHeaders: () => ({}),
}));

import { authJson } from './auth.js';
import { setLanguage } from './i18n';
import TeamAdminPanel from './team_admin.jsx';

const session = {
  token: 'token',
  user: { id: 'u1', username: 'lead', is_super_admin: false },
  memberships: [{ team_id: 't1', membership_role: 'team_admin', team_name: 'Alpha', is_active: true }],
};

beforeAll(() => setLanguage('en'));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function mockApi() {
  authJson.mockImplementation(async (path, options = {}) => {
    if (path === '/api/team') return [{ id: 't1', name: 'Alpha', owner_user_id: 'u1' }];
    if (path === '/api/team/t1/members' && !options.method) return [];
    if (path === '/api/team/t1/members' && options.method === 'POST') {
      return { id: 'u2', username: 'shared', created: false };
    }
    if (path === '/api/team/t1/roles') return [];
    if (path === '/api/team/t1/assignments') return [];
    if (path === '/api/team/t1/projects') return [];
    if (path === '/api/team/t1/permissions') return [];
    if (path.startsWith('/api/team/t1/user-options')) {
      return [{ id: 'u2', username: 'shared', display_name: 'Shared Person', is_active: true }];
    }
    if (path === '/api/sdlc/projects' || path === '/api/sdlc/stages') return [];
    return [];
  });
}

it('suggests existing usernames and attaches one without requiring a password', async () => {
  mockApi();
  render(<TeamAdminPanel session={session} />);

  const input = await screen.findByPlaceholderText('Search or type a username');
  fireEvent.focus(input);

  const option = await screen.findByRole('option', { name: /shared/i }, { timeout: 3000 });
  await waitFor(() => expect(authJson).toHaveBeenCalledWith(
    '/api/team/t1/user-options',
    expect.objectContaining({ signal: expect.any(AbortSignal) }),
  ));
  fireEvent.click(option);
  expect(input.value).toBe('shared');

  fireEvent.submit(input.closest('form'));
  await waitFor(() => expect(authJson).toHaveBeenCalledWith(
    '/api/team/t1/members',
    expect.objectContaining({ method: 'POST' }),
  ));
  const [, options] = authJson.mock.calls.find(([path, request]) => (
    path === '/api/team/t1/members' && request?.method === 'POST'
  ));
  expect(JSON.parse(options.body)).toMatchObject({ username: 'shared', password: null });
});

it('renders team members as cards with labelled fields instead of a scrollable table', async () => {
  authJson.mockImplementation(async path => {
    if (path === '/api/team') return [{ id: 't1', name: 'Alpha', owner_user_id: 'u1' }];
    if (path === '/api/team/t1/members') {
      return [{
        user_id: 'u2', username: 'shared', display_name: 'Shared Person',
        membership_role: 'member', is_active: true, review_member_id: 'rev-1',
      }];
    }
    return [];
  });
  const { container } = render(<TeamAdminPanel session={session} />);

  const name = await screen.findByText('Shared Person');
  const card = name.closest('.team-admin-item');
  expect(card).not.toBeNull();
  expect(card.querySelector('.team-admin-status-active')).not.toBeNull();
  expect(card.querySelector('dt')?.textContent).toBe('Type');
  expect(container.querySelector('.team-admin-table')).toBeNull();
  expect(container.querySelector('.team-admin-cards')).not.toBeNull();
});
