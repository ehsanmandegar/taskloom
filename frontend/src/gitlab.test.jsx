import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GitHubConnection, GitLabConnection, GitLabProjectPicker, useGitHubConnection } from './gitlab.jsx';
import { githubRequest, gitlabRequest } from './gitlab.js';

vi.mock('./gitlab.js', async importOriginal => ({
  ...(await importOriginal()), githubRequest: vi.fn(), gitlabRequest: vi.fn(),
}));

const connection = { url: 'https://gitlab.example.test', username: 'alice', token_saved: true };
const project = { id: 71, name: 'DTNBackend', path_with_namespace: 'team/DTNBackend',
  url: 'https://gitlab.example.test/team/DTNBackend.git', default_branch: 'develop' };

afterEach(cleanup);
beforeEach(() => vi.resetAllMocks());

it('verifies a shared GitHub token, collapses, and reopens for disconnecting', async () => {
  const disconnected = { username: '', token_saved: false };
  githubRequest.mockResolvedValueOnce(disconnected)
    .mockRejectedValueOnce(Error('توکن نامعتبر است'))
    .mockResolvedValueOnce({ username: 'octocat', token_saved: true })
    .mockResolvedValueOnce(disconnected);
  function ConnectionForm() {
    return <GitHubConnection state={useGitHubConnection(true)} />;
  }
  render(<ConnectionForm />);
  const githubHeader = await screen.findByRole('button', { name: /GitHub/ });
  expect(githubHeader.getAttribute('aria-expanded')).toBe('false');
  expect(githubHeader.nextElementSibling.hidden).toBe(true);
  fireEvent.click(githubHeader);
  expect(githubHeader.getAttribute('aria-expanded')).toBe('true');
  const header = screen.getByRole('button', { name: /اتصال به GitHub/ });
  fireEvent.change(screen.getByLabelText('توکن دسترسی شخصی (PAT)'), { target: { value: 'test-token' } });
  const save = screen.getByRole('button', { name: 'ذخیره و بررسی اتصال' });
  fireEvent.click(save);
  await screen.findByRole('alert');
  expect(header.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(save);
  await waitFor(() => expect(header.getAttribute('aria-expanded')).toBe('false'));
  expect(header.textContent).toContain('octocat');
  expect(header.textContent).toContain('متصل');
  expect(JSON.parse(githubRequest.mock.calls[2][1].body)).toEqual({ token: 'test-token' });
  fireEvent.click(header);
  expect(screen.getByLabelText('توکن دسترسی شخصی (PAT)').value).toBe('');
  fireEvent.click(screen.getByRole('button', { name: 'حذف اتصال' }));
  await waitFor(() => expect(header.textContent).not.toContain('متصل'));
  expect(header.getAttribute('aria-expanded')).toBe('true');
  expect(githubRequest.mock.calls[3][1].method).toBe('DELETE');
});

describe('GitLab project setup', () => {
  it('collapses after saving and reopens with an empty token field', async () => {
    const update = vi.fn();
    gitlabRequest.mockResolvedValue(connection);
    function ConnectionForm() {
      const [current, setCurrent] = useState({ url: 'https://gitlab.com', token_saved: false });
      return <GitLabConnection state={{ connection: current, update: data => { update(data); setCurrent(data); } }} />;
    }
    render(<ConnectionForm />);
    const header = screen.getByRole('button', { name: /اتصال به GitLab/ });
    expect(header.getAttribute('aria-expanded')).toBe('true');
    fireEvent.change(screen.getByLabelText('آدرس سرور GitLab'), { target: { value: connection.url } });
    fireEvent.change(screen.getByLabelText('توکن دسترسی شخصی (PAT)'), { target: { value: 'test-token' } });
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره و بررسی اتصال' }));
    await waitFor(() => expect(update).toHaveBeenCalledWith(connection));
    expect(header.getAttribute('aria-expanded')).toBe('false');
    expect(header.textContent).toContain('متصل');
    expect(screen.queryByRole('button', { name: 'ذخیره و بررسی اتصال' })).toBeNull();
    fireEvent.click(header);
    expect(header.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByLabelText('توکن دسترسی شخصی (PAT)').value).toBe('');
    expect(JSON.parse(gitlabRequest.mock.calls[0][1].body)).toEqual({ url: connection.url, token: 'test-token' });
  });

  it('shows an invalid-token error without replacing the connection', async () => {
    const update = vi.fn();
    gitlabRequest.mockRejectedValue(Error('توکن نامعتبر است'));
    render(<GitLabConnection state={{ connection, update }} />);
    const header = screen.getByRole('button', { name: /اتصال به GitLab/ });
    expect(header.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(header);
    fireEvent.click(screen.getByRole('button', { name: 'ذخیره و بررسی اتصال' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('توکن نامعتبر'));
    expect(header.getAttribute('aria-expanded')).toBe('true');
    expect(update).not.toHaveBeenCalled();
  });

  it('selects a repository, loads branches and allows switching repositories after reopening', async () => {
    const otherProject = { id: 72, name: 'API', path_with_namespace: 'team/API',
      url: 'https://gitlab.example.test/team/API.git', default_branch: 'main' };
    gitlabRequest.mockImplementation(async path => path.includes('/branches')
      ? { items: [{ name: 'sandbox' }, { name: 'develop' }, { name: 'main' }], next_page: null }
      : { items: [project, otherProject], next_page: null });
    function Form() {
      const [repo, setRepo] = useState({ gitlab_url: connection.url, default_branch: 'main' });
      return <GitLabProjectPicker state={{ connection, revision: 0 }} repo={repo} stage="backend"
        onChange={patch => setRepo(current => ({ ...current, ...patch }))} />;
    }
    render(<Form />);
    const combo = screen.getByRole('combobox', { name: 'ریپوی GitLab برای این مرحله' });
    fireEvent.focus(combo);
    await waitFor(() => expect(screen.getByRole('option', { name: /team\/DTNBackend/ })).toBeTruthy());
    fireEvent.click(screen.getByRole('option', { name: /team\/DTNBackend/ }));
    await waitFor(() => expect(screen.getByLabelText('برنچ شروع کلون').value).toBe('develop'));
    await waitFor(() => expect(gitlabRequest).toHaveBeenCalledWith('/projects/71/branches', expect.any(Object)));
    expect(combo.value).toBe('team/DTNBackend');
    expect(screen.getByRole('link').getAttribute('href')).toBe('https://gitlab.example.test/team/DTNBackend');

    fireEvent.click(combo);
    expect(screen.getByRole('option', { selected: true }).textContent).toContain(project.path_with_namespace);
    fireEvent.click(screen.getByRole('option', { name: /team\/API/ }));
    expect(combo.value).toBe(otherProject.path_with_namespace);
    expect(screen.getByLabelText('برنچ شروع کلون').value).toBe('main');
    await waitFor(() => expect(gitlabRequest).toHaveBeenCalledWith('/projects/72/branches', expect.any(Object)));
  });

  it('loads projects after connection and searches GitLab inside the dropdown', async () => {
    const onChange = vi.fn();
    gitlabRequest.mockImplementation(async path => ({ items: path.includes('search=analysis') ? [
      { ...project, id: 72, path_with_namespace: 'dws/analysis' },
    ] : [project], next_page: null }));
    const { rerender } = render(<GitLabProjectPicker state={{ connection: { ...connection, token_saved: false }, revision: 0 }}
      repo={{ gitlab_url: connection.url, default_branch: 'main' }} stage="analysis" onChange={onChange} />);
    expect(screen.getByRole('combobox', { name: /GitLab/ }).disabled).toBe(true);
    expect(gitlabRequest).not.toHaveBeenCalled();
    rerender(<GitLabProjectPicker state={{ connection, revision: 1 }}
      repo={{ gitlab_url: connection.url, default_branch: 'main' }} stage="analysis" onChange={onChange} />);
    await waitFor(() => expect(gitlabRequest).toHaveBeenCalledWith('/projects?search=', expect.any(Object)));
    const combo = screen.getByRole('combobox', { name: /GitLab/ });
    fireEvent.focus(combo);
    fireEvent.change(combo, { target: { value: 'analysis' } });
    await screen.findByRole('option', { name: /dws\/analysis/ });
    expect(gitlabRequest).toHaveBeenCalledWith('/projects?search=analysis', expect.any(Object));
    fireEvent.keyDown(combo, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ gitlab_project_id: 72, provider: 'gitlab', mode: 'existing', install_on_prepare: false }));
    expect(combo.getAttribute('aria-expanded')).toBe('false');
  });

  it('keeps the saved repository when search is dismissed without choosing a result', async () => {
    gitlabRequest.mockResolvedValue({ items: [project], next_page: null });
    const onChange = vi.fn();
    render(<GitLabProjectPicker state={{ connection, revision: 0 }} stage="analysis"
      repo={{ gitlab_url: connection.url, gitlab_project_id: 71, name: project.path_with_namespace, url: project.url, default_branch: 'develop' }} onChange={onChange} />);
    const combo = screen.getByRole('combobox', { name: /GitLab/ });
    expect(combo.value).toBe('team/DTNBackend');
    fireEvent.focus(combo);
    fireEvent.change(combo, { target: { value: 'other' } });
    fireEvent.keyDown(combo, { key: 'Escape' });
    expect(combo.value).toBe('team/DTNBackend');
    expect(combo.getAttribute('aria-expanded')).toBe('false');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('loads more projects without losing the selection or submitting the project form', async () => {
    gitlabRequest.mockImplementation(async path => ({
      items: path.includes('page=2') ? [{ ...project, id: 72, path_with_namespace: 'dws/analysis' }] : [project],
      next_page: path.includes('page=2') ? null : 2,
    }));
    const onChange = vi.fn(), onSubmit = vi.fn(event => event.preventDefault());
    render(<form onSubmit={onSubmit}><GitLabProjectPicker state={{ connection, revision: 0 }} stage="analysis"
      repo={{ gitlab_url: connection.url, default_branch: 'main' }} onChange={onChange} /></form>);
    fireEvent.focus(screen.getByRole('combobox', { name: /GitLab/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'پروژه‌های بیشتر' }));
    await screen.findByRole('option', { name: /dws\/analysis/ });
    expect(screen.getByRole('option', { name: /team\/DTNBackend/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('option', { name: /dws\/analysis/ }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ gitlab_project_id: 72 }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows discovery errors and allows retrying without disconnecting the account', async () => {
    gitlabRequest.mockRejectedValueOnce(Error('Project access denied')).mockResolvedValue({ items: [project], next_page: null });
    render(<GitLabProjectPicker state={{ connection, revision: 0 }} stage="analysis"
      repo={{ gitlab_url: connection.url, default_branch: 'main' }} onChange={() => {}} />);
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'تازه‌سازی' }));
    fireEvent.focus(screen.getByRole('combobox', { name: /GitLab/ }));
    await screen.findByRole('option', { name: /team\/DTNBackend/ });
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
