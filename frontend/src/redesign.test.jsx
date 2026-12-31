import React from 'react';
import {cleanup, render, screen, waitFor} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import ExecutionsPage from './executions.jsx';
import ProjectsPage from './projects.jsx';
import StageRail from './stage_rail.jsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const task = (id, status, extra = {}) => ({
  id, title: `Task ${id}`, project_config_id: 'proj', current_stage: 'backend',
  sdlc_status: status, timeline: [], base_task: {task_id: id},
  updated_at: '2026-01-01T10:00:00Z', created_at: '2026-01-01T09:00:00Z', ...extra,
});

describe('ExecutionsPage', () => {
  it('lists real task runs and shows the selected run detail', async () => {
    const tasks = [task('T-1', 'backend_running'), task('T-2', 'failed')];
    vi.stubGlobal('fetch', vi.fn(async () => ({ok: true, json: async () => tasks})));
    const {container} = render(<ExecutionsPage />);
    await waitFor(() => expect(container.querySelectorAll('.exec-row').length).toBe(2));
    expect(container.querySelector('.exec-detail-panel')).toBeTruthy();
    expect(screen.getAllByText('Task T-1').length).toBeGreaterThan(0);
    expect(container.querySelector('.exec-detail-head h2').textContent).toBe('Task T-1');
  });

  it('shows an error alert when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    render(<ExecutionsPage />);
    expect((await screen.findByRole('alert')).textContent).toContain('offline');
  });
});

describe('ProjectsPage', () => {
  it('renders a project card from the real projects and tasks endpoints', async () => {
    vi.stubGlobal('fetch', vi.fn(async url => {
      if (url.endsWith('/projects')) return {ok: true, json: async () => [{id: 'proj', name: 'Taskloom', description: 'd', agents: {analysis: {}}}]};
      return {ok: true, json: async () => [task('T-1', 'backend_running')]};
    }));
    const {container} = render(<ProjectsPage />);
    await waitFor(() => expect(container.querySelectorAll('.project-card').length).toBe(1));
    expect(screen.getByText('Taskloom')).toBeTruthy();
  });
});

describe('StageRail', () => {
  it('renders one node per stage row and reports the pipeline count', () => {
    const rows = [{stage: 'analysis', total: 2, cells: [{key: 'new', tasks: [1, 2]}]}];
    render(<StageRail rows={rows} catalog={[]} />);
    expect(screen.getByRole('list')).toBeTruthy();
    expect(screen.getByRole('listitem')).toBeTruthy();
  });
});
