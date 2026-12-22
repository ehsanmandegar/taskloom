import React from 'react';
import {cleanup, render, screen, waitFor} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import DashboardOverview from './dashboard.jsx';

vi.mock('./use_live.jsx', () => ({useLive: () => {}}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('keeps dashboard placeholders until the last response, then renders empty results', async () => {
  let finish;
  const tasks = new Promise(resolve => { finish = resolve; });
  const empty = {ok: true, json: async () => []};
  vi.stubGlobal('fetch', vi.fn(async url => url.endsWith('/tasks') ? tasks : empty));
  const {container} = render(<DashboardOverview />);
  expect(screen.getAllByRole('status')).toHaveLength(3);
  expect(container.querySelector('.dashboard-stats')).toBeNull();
  finish(empty);
  await waitFor(() => expect(container.querySelector('.dashboard-stats')).toBeTruthy());
  expect(container.querySelector('[aria-busy="true"]')).toBeNull();
});

it('removes placeholders after a failed request', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Offline')));
  const {container} = render(<DashboardOverview />);
  expect((await screen.findByRole('alert')).textContent).toBe('Offline');
  expect(container.querySelector('.tl-skeleton')).toBeNull();
});
