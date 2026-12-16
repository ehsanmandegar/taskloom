import React, { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import GitLabBranchPicker from './gitlab_branch_picker.jsx';
import { gitlabRequest } from './gitlab.js';

vi.mock('./gitlab.js', () => ({ gitlabRequest: vi.fn() }));
const connection = { url: 'https://gitlab.example.test', token_saved: true };
const repo = { gitlab_url: connection.url, gitlab_project_id: 4282, default_branch: 'main' };
afterEach(cleanup);
beforeEach(() => vi.resetAllMocks());

it('shows actual main and develop branches and saves the chosen branch without submitting the form', async () => {
  gitlabRequest.mockResolvedValue({ items: [{ name: 'develop' }, { name: 'main', default: true }], next_page: null });
  const submit = vi.fn(event => event.preventDefault());
  function Form() {
    const [value, setValue] = useState(repo);
    return <form onSubmit={submit}><GitLabBranchPicker connection={connection} repo={value} stage="analysis"
      onChange={patch => setValue(current => ({ ...current, ...patch }))} /></form>;
  }
  render(<Form />);
  const combo = screen.getByRole('combobox', { name: 'برنچ شروع کلون' });
  expect(combo.value).toBe('main');
  fireEvent.focus(combo);
  fireEvent.click(await screen.findByRole('option', { name: 'develop' }));
  expect(combo.value).toBe('develop');
  expect(combo.getAttribute('aria-expanded')).toBe('false');
  expect(submit).not.toHaveBeenCalled();
});

it('searches and paginates branches on the selected repository', async () => {
  gitlabRequest.mockImplementation(async path => ({
    items: [{ name: path.includes('page=2') ? 'feature/b' : path.includes('search=feature') ? 'feature/a' : 'main' }],
    next_page: path.includes('search=feature') && !path.includes('page=2') ? 2 : null,
  }));
  const change = vi.fn();
  render(<GitLabBranchPicker connection={connection} repo={repo} stage="analysis" onChange={change} />);
  const combo = screen.getByRole('combobox');
  fireEvent.focus(combo);
  fireEvent.change(combo, { target: { value: 'feature' } });
  await screen.findByRole('option', { name: 'feature/a' });
  fireEvent.click(screen.getByRole('button', { name: 'برنچ‌های بیشتر' }));
  fireEvent.click(await screen.findByRole('option', { name: 'feature/b' }));
  expect(gitlabRequest).toHaveBeenCalledWith('/projects/4282/branches?search=feature&page=2', expect.any(Object));
  expect(change).toHaveBeenCalledWith({ default_branch: 'feature/b' });
});

it('displays branch loading errors and retries without losing the saved selection', async () => {
  gitlabRequest.mockRejectedValueOnce(Error('Access denied')).mockResolvedValue({ items: [{ name: 'develop' }], next_page: null });
  render(<GitLabBranchPicker connection={connection} repo={repo} stage="analysis" onChange={() => {}} />);
  await screen.findByRole('alert');
  expect(screen.getByRole('combobox').value).toBe('main');
  fireEvent.click(screen.getByRole('button', { name: 'تازه‌سازی برنچ‌ها' }));
  fireEvent.focus(screen.getByRole('combobox'));
  await screen.findByRole('option', { name: 'develop' });
  expect(screen.queryByRole('alert')).toBeNull();
});

it('ignores a late response from the previous repository', async () => {
  let resolveOld;
  gitlabRequest.mockImplementation(path => path.includes('/4282/') ? new Promise(resolve => { resolveOld = resolve; })
    : Promise.resolve({ items: [{ name: 'release' }], next_page: null }));
  const { rerender } = render(<GitLabBranchPicker connection={connection} repo={repo} stage="analysis" onChange={() => {}} />);
  await waitFor(() => expect(resolveOld).toBeTruthy());
  rerender(<GitLabBranchPicker connection={connection} repo={{ ...repo, gitlab_project_id: 5000 }} stage="analysis" onChange={() => {}} />);
  fireEvent.focus(screen.getByRole('combobox'));
  await screen.findByRole('option', { name: 'release' });
  resolveOld({ items: [{ name: 'old-branch' }], next_page: null });
  await waitFor(() => expect(screen.queryByRole('option', { name: 'old-branch' })).toBeNull());
  expect(screen.getByRole('option', { name: 'release' })).toBeTruthy();
});

it('waits for a repository selection before fetching branches', () => {
  render(<GitLabBranchPicker connection={connection} repo={{ ...repo, gitlab_project_id: null }} stage="analysis" onChange={() => {}} />);
  expect(screen.getByRole('combobox').disabled).toBe(true);
  expect(screen.getByRole('combobox').value).toBe('');
  expect(gitlabRequest).not.toHaveBeenCalled();
});
