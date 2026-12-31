import React from 'react';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const stylesPath = resolve(process.cwd(), 'src/styles.css');
const stylesSource = readFileSync(existsSync(stylesPath) ? stylesPath : resolve(process.cwd(), 'frontend/src/styles.css'), 'utf8');

const api = vi.hoisted(() => ({
  projects: vi.fn(),
  jiraStatus: vi.fn(),
  connectJira: vi.fn(),
  jiraProjects: vi.fn(),
  jiraIssueTypes: vi.fn(),
  jiraIssues: vi.fn(),
  projectSources: vi.fn(),
  createSession: vi.fn(),
  combos: vi.fn(),
  history: vi.fn(),
  setArchived: vi.fn(),
  session: vi.fn(),
  selectJiraIssue: vi.fn(),
  useNewJiraIssue: vi.fn(),
  skipJira: vi.fn(),
  selectRunner: vi.fn(),
  startChat: vi.fn(),
  transcribe: vi.fn(),
  speak: vi.fn(),
  chat: vi.fn(),
  finalize: vi.fn(),
  updateDraft: vi.fn(),
  approve: vi.fn(),
}));

vi.mock('./create_task.js', () => ({ taskDiscoveryApi: api }));
vi.mock('./priority_select.jsx', () => ({ default: () => null }));

import CreateTaskPage from './create_task.jsx';

const project = { id: 'p1', name: 'Demo', enabled: true, sdlc_enabled: true, workflow: { stages: [] } };

async function openJiraStep() {
  render(<CreateTaskPage />);
  await screen.findByRole('option', { name: 'Demo' });
  fireEvent.change(screen.getByLabelText('project'), { target: { value: 'p1' } });
  await screen.findByText('create_task_no_sources');
  fireEvent.click(screen.getByRole('button', { name: /create_task_continue/ }));
  const yes = await screen.findByRole('radio', { name: 'create_task_jira_relevant_yes' });
  fireEvent.click(yes);
}

async function openChatStep() {
  render(<CreateTaskPage />);
  await screen.findByRole('option', { name: 'Demo' });
  fireEvent.change(screen.getByLabelText('project'), { target: { value: 'p1' } });
  await screen.findByText('create_task_no_sources');
  fireEvent.click(screen.getByRole('button', { name: /create_task_continue/ }));
  fireEvent.click(await screen.findByRole('radio', { name: 'create_task_jira_relevant_no' }));
  await screen.findByLabelText('create_task_runner');
  const runnerContinue = screen.getByRole('button', { name: /create_task_continue/ });
  await waitFor(() => expect(runnerContinue.disabled).toBe(false));
  fireEvent.click(runnerContinue);
  return screen.findByPlaceholderText('create_task_chat_placeholder');
}

async function openHistory() {
  const header = await screen.findByRole('button', {name: /discovery_recent/});
  if (header.getAttribute('aria-expanded') === 'false') fireEvent.click(header);
  return header;
}

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  api.history.mockResolvedValue([]);
  api.projects.mockResolvedValue([project]);
  api.jiraStatus.mockResolvedValue({
    connected: true, auth_mode: 'token', token_saved: true, account: 'ali', url: 'https://jira.example',
  });
  api.jiraProjects.mockResolvedValue([]);
  api.jiraIssueTypes.mockResolvedValue([]);
  api.jiraIssues.mockResolvedValue({ items: [] });
  api.projectSources.mockResolvedValue({ sources: [] });
  api.createSession.mockResolvedValue({ id: 's1', messages: [] });
  api.skipJira.mockResolvedValue({ id: 's1', messages: [] });
  api.combos.mockResolvedValue({
    combos: [{ id: 'c1', label: 'Combo', available: true, runtime: 'native', provider: 'openai', model: 'm1' }],
  });
  api.selectRunner.mockResolvedValue({ id: 's1', messages: [] });
  api.startChat.mockResolvedValue({ id: 's1', messages: [{ role: 'assistant', content: 'Hello from analyst' }] });
});

afterEach(() => {
  cleanup();
  delete navigator.clipboard;
});

it('continues with an explicit empty selection after clearing all local sources', async () => {
  api.projectSources.mockResolvedValue({ sources: [{ id: 'analysis' }] });
  render(<CreateTaskPage />);
  await screen.findByRole('option', { name: 'Demo' });
  fireEvent.change(screen.getByLabelText('project'), { target: { value: 'p1' } });
  fireEvent.click(await screen.findByRole('button', { name: 'create_task_all_sources_selected' }));
  fireEvent.click(screen.getByRole('button', { name: /create_task_continue/ }));
  await screen.findByRole('radio', { name: 'create_task_jira_relevant_yes' });
  expect(api.createSession).toHaveBeenCalledWith(expect.objectContaining({ knowledge_sources: [] }));
});

describe('Jira connection box', () => {
  it('collapses to a connected summary with the account name and reopens on click', async () => {
    api.jiraStatus.mockResolvedValue({
      connected: true, auth_mode: 'token', token_saved: true,
      account: 'ali', url: 'https://jira.example',
    });
    await openJiraStep();
    const header = await screen.findByRole('button', { name: /create_task_jira_connection/ });
    await waitFor(() => expect(header.getAttribute('aria-expanded')).toBe('false'));
    expect(header.textContent).toContain('ali');
    const panel = document.querySelector('.create-task-jira-panel');
    expect(panel.hidden).toBe(true);
    fireEvent.click(header);
    expect(header.getAttribute('aria-expanded')).toBe('true');
    expect(panel.hidden).toBe(false);
    expect(screen.getByLabelText('create_task_jira_url').value).toBe('https://jira.example');
    fireEvent.click(header);
    expect(header.getAttribute('aria-expanded')).toBe('false');
    expect(panel.hidden).toBe(true);
  });

  it('verifies the saved connection when the Jira step opens and shows an expired credential', async () => {
    api.jiraStatus.mockImplementation(async verify => verify
      ? { connected: false, auth_mode: 'cookie', cookie_saved: true, account: '',
          url: 'https://jira.example', error: 'Jira session cookie is invalid or expired.' }
      : { connected: true, auth_mode: 'cookie', cookie_saved: true, account: 'Ehsan', url: 'https://jira.example' });
    await openJiraStep();
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('invalid or expired'));
    expect(api.jiraStatus).toHaveBeenCalledWith(true);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('collapses and shows the verified account after saving a connection', async () => {
    api.jiraStatus.mockResolvedValue({ connected: false, auth_mode: 'token', token_saved: false, account: '' });
    api.connectJira.mockResolvedValue({
      connected: true, auth_mode: 'token', token_saved: true,
      account: 'sara', url: 'https://jira.example',
    });
    await openJiraStep();
    const header = screen.getByRole('button', { name: /create_task_jira_connection/ });
    expect(header.getAttribute('aria-expanded')).toBe('true');
    fireEvent.change(screen.getByLabelText('create_task_jira_url'), { target: { value: 'https://jira.example' } });
    fireEvent.change(screen.getByLabelText('create_task_jira_token'), { target: { value: 'secret-token' } });
    fireEvent.click(screen.getByRole('button', { name: 'create_task_jira_test' }));
    await waitFor(() => expect(header.getAttribute('aria-expanded')).toBe('false'));
    expect(header.textContent).toContain('sara');
    expect(document.querySelector('.create-task-jira-panel').hidden).toBe(true);
    expect(api.connectJira).toHaveBeenCalledWith({
      url: 'https://jira.example', auth_mode: 'token', username: '', secret: 'secret-token',
    });
    fireEvent.click(header);
    expect(header.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('.create-task-jira-panel').hidden).toBe(false);
  });
});

describe('New Jira issue target', () => {
  const shop = { id: '1', key: 'SHOP', name: 'Shop' };
  const payments = { id: '2', key: 'PAY', name: 'Payments' };

  async function openProjectPicker() {
    await openJiraStep();
    fireEvent.click(screen.getByRole('radio', { name: 'create_task_jira_no' }));
    const picker = screen.getByRole('combobox', { name: 'create_task_jira_project' });
    fireEvent.focus(picker);
    await screen.findByRole('option', { name: 'SHOP — Shop' });
    return picker;
  }

  it('filters the same field immediately by name and submits the selected project and issue type', async () => {
    api.jiraProjects.mockResolvedValue([shop, payments]);
    api.jiraIssueTypes.mockResolvedValue([
      { id: '1', name: 'Bug', subtask: false },
      { id: '3', name: 'Task', subtask: false },
      { id: '5', name: 'Sub-task', subtask: true },
    ]);
    api.useNewJiraIssue.mockResolvedValue({ id: 's1', messages: [] });

    const picker = await openProjectPicker();
    const issueTypeSelect = screen.getByLabelText('create_task_jira_issue_type');
    expect(issueTypeSelect.tagName).toBe('SELECT');
    expect(issueTypeSelect.disabled).toBe(true);

    fireEvent.change(picker, { target: { value: 'ments' } });
    expect(screen.queryByRole('option', { name: 'SHOP — Shop' })).toBeNull();
    expect(api.jiraIssueTypes).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('option', { name: 'PAY — Payments' }));
    expect(picker.value).toBe('PAY — Payments');
    expect(screen.queryByRole('listbox')).toBeNull();
    await waitFor(() => expect(api.jiraIssueTypes).toHaveBeenCalledWith('PAY'));
    await waitFor(() => expect(issueTypeSelect.value).toBe('Task'));
    expect(Array.from(issueTypeSelect.options).map(option => option.value)).toEqual(['Bug', 'Task', 'Sub-task']);
    fireEvent.change(issueTypeSelect, { target: { value: 'Bug' } });

    fireEvent.change(screen.getByLabelText('create_task_initial_request'), { target: { value: 'Add a refund flow' } });
    const continueButton = screen.getByRole('button', { name: /create_task_continue/ });
    await waitFor(() => expect(continueButton.disabled).toBe(false));
    fireEvent.click(continueButton);
    await waitFor(() => expect(api.useNewJiraIssue).toHaveBeenCalledWith('s1', {
      request: 'Add a refund flow', project_key: 'PAY', issue_type: 'Bug',
    }));
  });

  it('supports keyboard selection and restores the previous choice on Escape or blur', async () => {
    api.jiraProjects.mockResolvedValue([payments, shop]);
    api.jiraIssueTypes.mockResolvedValue([{ id: '1', name: 'Bug', subtask: false }]);
    const picker = await openProjectPicker();
    fireEvent.keyDown(picker, { key: 'ArrowDown' });
    fireEvent.keyDown(picker, { key: 'Enter' });
    await waitFor(() => expect(api.jiraIssueTypes).toHaveBeenCalledWith('SHOP'));
    fireEvent.click(picker);
    fireEvent.change(picker, { target: { value: 'pay' } });
    expect(screen.queryByRole('option', { name: 'SHOP — Shop' })).toBeNull();
    fireEvent.keyDown(picker, { key: 'Escape' });
    expect(picker.value).toBe('SHOP — Shop');
    fireEvent.click(picker);
    fireEvent.change(picker, { target: { value: 'unknown' } });
    expect(screen.getByText('no_projects')).toBeTruthy();
    fireEvent.blur(picker);
    expect(picker.value).toBe('SHOP — Shop');
    expect(api.jiraProjects).toHaveBeenCalledTimes(1);
    expect(api.jiraIssueTypes).toHaveBeenCalledTimes(1);
  });

  it('searches beyond the initial 200 Jira projects and ignores late replies', async () => {
    let resolveOld;
    const rows = Array.from({ length: 199 }, (_, i) => ({ key: `P${i}`, name: `Project ${i}` }));
    api.jiraProjects.mockResolvedValueOnce([shop, ...rows])
      .mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }))
      .mockResolvedValueOnce([payments]);
    const picker = await openProjectPicker();
    fireEvent.change(picker, { target: { value: 'old' } });
    await waitFor(() => expect(api.jiraProjects).toHaveBeenLastCalledWith('old'));
    fireEvent.change(picker, { target: { value: 'pay' } });
    await screen.findByRole('option', { name: 'PAY — Payments' });
    expect(api.jiraProjects).toHaveBeenLastCalledWith('pay');
    resolveOld([{ key: 'OLD', name: 'Old' }]);
    await screen.findByRole('option', { name: 'PAY — Payments' });
    expect(screen.queryByRole('option', { name: 'OLD — Old' })).toBeNull();
  });
});

describe('Analyst chat', () => {
  it('shows the sent message and a thinking indicator while the analyst is pending', async () => {
    let resolveChat;
    api.chat.mockImplementation(() => new Promise(resolve => { resolveChat = resolve; }));
    const input = await openChatStep();
    fireEvent.change(input, { target: { value: 'My new answer' } });
    fireEvent.click(screen.getByRole('button', { name: /create_task_send/ }));
    const pending = await screen.findByText('create_task_analyst_thinking');
    expect(pending.closest('[role="status"]')).not.toBeNull();
    expect(screen.getByText('My new answer')).toBeTruthy();
    expect(input.value).toBe('');
    expect(api.chat).toHaveBeenCalledWith('s1', 'My new answer');
    resolveChat({
      id: 's1',
      messages: [
        { role: 'assistant', content: 'Hello from analyst' },
        { role: 'user', content: 'My new answer' },
        { role: 'assistant', content: 'Done' },
      ],
    });
    await waitFor(() => expect(screen.queryByText('create_task_analyst_thinking')).toBeNull());
    expect(screen.getByText('Done')).toBeTruthy();
  });

  it('copies a chat message to the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await openChatStep();
    fireEvent.click(await screen.findByRole('button', { name: 'main_copy_message_named' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('Hello from analyst'));
    expect(await screen.findByRole('button', { name: 'main_copied' })).toBeTruthy();
  });

  it('collapses long messages to five lines and expands them on demand', async () => {
    const scrollHeight = vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(300);
    const clientHeight = vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(108);
    api.startChat.mockResolvedValue({
      id: 's1', messages: [{ role: 'assistant', content: 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6' }],
    });
    await openChatStep();
    const paragraph = await screen.findByText(/line 1/);
    expect(paragraph.className).toBe('clamped');
    const showMore = await screen.findByRole('button', { name: 'create_task_show_more' });
    expect(showMore.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(showMore);
    expect(paragraph.className).toBe('');
    const showLess = screen.getByRole('button', { name: 'create_task_show_less' });
    expect(showLess.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(showLess);
    expect(paragraph.className).toBe('clamped');
    scrollHeight.mockRestore();
    clientHeight.mockRestore();
  });

  it('aligns the user on the right and the analyst on the left with a five-line clamp', () => {
    expect(stylesSource).toContain('.create-task-chat article.user{margin-left:auto');
    expect(stylesSource).toContain('.create-task-chat article.assistant{margin-right:auto}');
    expect(stylesSource).toContain('.create-task-chat article p.clamped{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:5');
  });

  it('keeps the reply box compact and fits the chat step inside the viewport', async () => {
    const input = await openChatStep();
    expect(input.getAttribute('rows')).toBe('1');
    expect(document.querySelector('.create-task-page').className).toContain('create-task-page-chat');
    expect(stylesSource).toMatch(/\.create-task-chat-form textarea\{[^}]*max-height:min\(34dvh,240px\)/);
    expect(stylesSource).toMatch(/\.create-task-chat-form textarea\{[^}]*field-sizing:content/);
    expect(stylesSource).toMatch(/\.create-task-page-chat\{[^}]*height:calc\(100vh - 64px\)/);
  });

  it('sends on Enter and reserves Ctrl+Enter and Alt+Enter for a new line', async () => {
    api.chat.mockResolvedValue({
      id: 's1',
      messages: [
        { role: 'assistant', content: 'Hello from analyst' },
        { role: 'user', content: 'first message' },
        { role: 'assistant', content: 'Done' },
      ],
    });
    const input = await openChatStep();

    fireEvent.change(input, { target: { value: 'first message' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    await waitFor(() => expect(api.chat).toHaveBeenCalledWith('s1', 'first message'));
    await waitFor(() => expect(input.value).toBe(''));

    fireEvent.change(input, { target: { value: 'line one' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter', ctrlKey: true });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter', altKey: true });
    expect(api.chat).toHaveBeenCalledTimes(1);
  });
});

describe('Empty project state', () => {
  it('distinguishes a failed request from an empty project list', async () => {
    api.projects.mockRejectedValueOnce(new Error('Offline'));
    const {container} = render(<CreateTaskPage />);
    expect((await screen.findByRole('alert')).textContent).toContain('Offline');
    expect(container.querySelector('.create-task-card')).toBeNull();
  });

  it('tells a member without project permission to ask a team administrator', async () => {
    localStorage.setItem('taskloom.session.v1', JSON.stringify({
      token: 'session-token',
      user: { id: 'u1', is_super_admin: false },
      memberships: [{ team_id: 'team-a', membership_role: 'member' }],
    }));
    api.history.mockResolvedValue([]);
  api.projects.mockResolvedValue([]);
    render(<CreateTaskPage />);
    expect(await screen.findByText('create_task_no_projects_member')).toBeTruthy();
  });

  it('keeps the create-project hint for a team administrator', async () => {
    localStorage.setItem('taskloom.session.v1', JSON.stringify({
      token: 'session-token',
      user: { id: 'u2', is_super_admin: false },
      memberships: [{ team_id: 'team-a', membership_role: 'team_admin' }],
    }));
    api.history.mockResolvedValue([]);
  api.projects.mockResolvedValue([]);
    render(<CreateTaskPage />);
    expect(await screen.findByText('create_task_no_projects')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('create_task_empty_projects_title');
    expect(screen.queryByText('create_task_continue')).toBeNull();
  });
});

it('resumes a private draft without creating another session', async () => {
  api.history.mockResolvedValue([{id: 'saved', title: 'Saved analysis', updated_at: '2026-01-01'}]);
  api.session.mockResolvedValue({id: 'saved', project_id: 'p1', priority: 'medium', status: 'chat_ready',
    messages: [{role: 'assistant', content: 'Previous answer'}]});
  render(<CreateTaskPage />);
  await screen.findByRole('option', {name: 'Demo'});
  fireEvent.change(screen.getByLabelText('project'), {target: {value: 'p1'}});
  await openHistory();
  fireEvent.click(await screen.findByRole('button', {name: /^Saved analysis/}));
  await screen.findByText('Previous answer');
  expect(api.session).toHaveBeenCalledWith('saved');
  expect(api.createSession).not.toHaveBeenCalled();
});

it('renders unfinished conversations as cards with their step and time and can collapse them', async () => {
  api.history.mockResolvedValue([{
    id: 'saved', title: 'Saved analysis', status: 'chat_ready', updated_at: '2026-01-01T10:30:00Z',
  }]);
  render(<CreateTaskPage />);
  await screen.findByRole('option', {name: 'Demo'});
  fireEvent.change(screen.getByLabelText('project'), {target: {value: 'p1'}});

  const header = await screen.findByRole('button', {name: /discovery_recent/});
  const panel = document.getElementById(header.getAttribute('aria-controls'));
  expect(header.getAttribute('aria-expanded')).toBe('false');
  expect(panel?.hidden).toBe(true);

  fireEvent.click(header);
  expect(header.getAttribute('aria-expanded')).toBe('true');
  expect(panel?.hidden).toBe(false);

  const card = await screen.findByRole('button', {name: /^Saved analysis/});
  expect(card.className).toContain('create-task-history-card');
  expect(card.textContent).toContain('discovery_status_chat_ready');
  const time = card.querySelector('time');
  expect(time?.getAttribute('dateTime')).toBe('2026-01-01T10:30:00Z');
  expect(time?.textContent.trim().length).toBeGreaterThan(0);

  fireEvent.click(header);
  expect(header.getAttribute('aria-expanded')).toBe('false');
  expect(panel?.hidden).toBe(true);
});

it('archives an unfinished conversation and restores it from the archive dialog', async () => {
  const row = {id: 'saved', title: 'Saved analysis', status: 'chat_ready'};
  let archived = false;
  api.history.mockImplementation(async (_projectId, showArchived = false) => showArchived === archived ? [row] : []);
  api.setArchived.mockImplementation(async (_id, value) => { archived = value; });
  render(<CreateTaskPage />);
  await screen.findByRole('option', {name: 'Demo'});
  fireEvent.change(screen.getByLabelText('project'), {target: {value: 'p1'}});

  await openHistory();
  fireEvent.click(await screen.findByRole('button', {name: /discovery_archive_named/}));
  await waitFor(() => expect(screen.queryByRole('button', {name: /^Saved analysis/})).toBeNull());
  expect(api.setArchived).toHaveBeenLastCalledWith('saved', true);

  fireEvent.click(screen.getByRole('button', {name: 'discovery_archive_list'}));
  expect(await screen.findByRole('dialog')).toBeTruthy();
  fireEvent.click(await screen.findByRole('button', {name: /discovery_restore_named/}));
  await screen.findByText('discovery_archive_empty');
  expect(api.setArchived).toHaveBeenLastCalledWith('saved', false);
  fireEvent.click(screen.getByRole('button', {name: 'close'}));
  expect(await screen.findByRole('button', {name: /^Saved analysis/})).toBeTruthy();
});

it('only requests automatic part pushes when the user checks the review option', async () => {
  api.projects.mockResolvedValue([{...project, workflow:{stages:['analysis', 'backend']}}]);
  api.projectSources.mockResolvedValue({sources:[]});
  api.history.mockResolvedValue([{id: 'plan', title: 'Review design', status: 'reviewing'}]);
  api.session.mockResolvedValue({id: 'plan', project_id: 'p1', priority: 'medium', status: 'reviewing', messages: [],
    draft: {title: 'Design', final_text: 'Update buttons and headers'}});
  api.approve.mockResolvedValue({id: 'plan', pipeline_task_id: 'SDLC-1001'});
  render(<CreateTaskPage />);
  await screen.findByRole('option', {name: 'Demo'});
  fireEvent.change(screen.getByLabelText('project'), {target: {value: 'p1'}});
  await openHistory();
  fireEvent.click(await screen.findByRole('button', {name: /^Review design/}));
  const option = await screen.findByRole('checkbox', {name: 'split_task_option'});
  expect(option.checked).toBe(false);
  expect(option.closest('label')?.textContent).toContain('split_task_option_title');
  expect(option.closest('label')?.textContent).toContain('split_task_option');
  fireEvent.click(option);
  fireEvent.click(screen.getByRole('button', {name: 'create_task_approve'}));
  await waitFor(() => expect(api.approve).toHaveBeenCalledWith('plan', {split_task: true}));
});

it('lets a developer chat without Jira or task approval and passes the selected profile', async () => {
  api.projects.mockResolvedValue([{ ...project, can_create_task: false }]);
  api.combos.mockResolvedValue({ combos: [
    { id: 'audio', label: 'Audio', available: true, runtime: 'codex', provider: 'aifa', model: 'AIFA-asr-telegram' },
    { id: 'm', label: 'AIFA', available: true, runtime: 'codex',
      provider: 'aifa', model: 'assistance-model', codex_profile: 'aifa-assistance' }] });
  render(<CreateTaskPage />);
  await screen.findByRole('option', {name: 'Demo'});
  fireEvent.change(screen.getByLabelText('project'), {target: {value: 'p1'}});
  await screen.findByText('create_task_no_sources');
  fireEvent.click(screen.getByRole('button', {name: /create_task_continue/}));
  await screen.findByLabelText('create_task_runner');
  expect(api.skipJira).toHaveBeenCalledWith('s1');
  fireEvent.click(screen.getByRole('button', {name: /create_task_continue/}));
  await screen.findByPlaceholderText('create_task_chat_placeholder');
  expect(api.selectRunner).toHaveBeenCalledWith('s1', {
    runner: 'codex', provider: 'aifa', model: 'assistance-model', codex_profile: 'aifa-assistance',
  });
  expect(screen.queryByText('create_task_generate_final')).toBeNull();
});

it('shows AIFA audio, speech and embedding endpoints instead of hiding them', async () => {
  api.projects.mockResolvedValue([{ ...project, can_create_task: false }]);
  const endpoints = [
    ['AIFA-asr-telegram', 'aifa-asr-telegram'], ['AIFA-asr', 'aifa'], ['AIFA-stt-s', 'aifa'],
    ['AIFA-tts', 'aifa'], ['AIFA-tts-large', 'aifa'], ['AIFA-text-to-image', 'aifa'],
    ['AIFA-edit-image', 'aifa'], ['AIFA-Embed-S', 'aifa'],
  ];
  api.combos.mockResolvedValue({ combos: endpoints.map(([model, profile]) => ({
    id: 'id:' + model, label: 'codex · ' + model, available: true,
    runtime: 'codex', provider: 'aifa', model, codex_profile: profile,
  })) });
  render(<CreateTaskPage />);
  await screen.findByRole('option', { name: 'Demo' });
  fireEvent.change(screen.getByLabelText('project'), { target: { value: 'p1' } });
  await screen.findByText('create_task_no_sources');
  fireEvent.click(screen.getByRole('button', { name: /create_task_continue/ }));
  await screen.findByLabelText('create_task_runner');
  const options = screen.getAllByRole('option').map(node => node.textContent);
  endpoints.forEach(([model]) => expect(options.some(text => text.includes(model))).toBe(true));
  expect(screen.getAllByRole('option').every(option => option.disabled)).toBe(true);
  expect(screen.getByRole('button', { name: /create_task_continue/ }).disabled).toBe(true);
});

describe('Voice input', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete navigator.mediaDevices;
  });

  function fakeCall() {
    const stop = vi.fn();
    const getUserMedia = vi.fn().mockResolvedValue({getTracks: () => [{stop}]});
    Object.defineProperty(navigator, 'mediaDevices', {configurable: true, value: {getUserMedia}});
    const player = {connect: vi.fn(), start: vi.fn(), stop: vi.fn()};
    let sample = 0;
    vi.stubGlobal('AudioContext', class {
      async resume() {}
      close() {}
      createMediaStreamSource() { return {connect() {}, disconnect() {}}; }
      createAnalyser() { return {getFloatTimeDomainData(data) {data.fill(sample++ < 4 ? 0.1 : 0);}}; }
      decodeAudioData() { return {}; }
      createBufferSource() { return player; }
    });
    vi.stubGlobal('MediaRecorder', class {
      mimeType = 'audio/webm';
      start() { this.state = 'recording'; }
      stop() {
        this.state = 'inactive';
        this.ondataavailable({data: new Blob(['sample'])});
        this.onstop();
      }
    });
    api.transcribe.mockResolvedValue('سلام');
    api.chat.mockResolvedValue({id:'s1', messages:[{role:'assistant', content:'پاسخ'}]});
    api.speak.mockResolvedValue(new ArrayBuffer(4));
    return {getUserMedia, stop, player};
  }

  it('reports an unreadable system microphone and accepts a file for a single call turn', async () => {
    const {getUserMedia, player} = fakeCall();
    getUserMedia.mockRejectedValue(new DOMException('Could not start audio source', 'NotReadableError'));
    await openChatStep();
    fireEvent.click(screen.getByRole('button', {name:'voice_call'}));
    await screen.findByText('voice_device');
    expect(api.transcribe).not.toHaveBeenCalled();
    const file = new File(['recording'], 'sample.wav', {type:'audio/wav'});
    fireEvent.change(document.querySelector('.voice-panel input[type=file]'), {target:{files:[file]}});
    await screen.findByText('voice_speaking');
    expect(api.transcribe).toHaveBeenCalledWith('s1', file, expect.any(AbortSignal));
    expect(api.chat).toHaveBeenCalledWith('s1', 'سلام');
    player.onended();
    await screen.findByRole('button', {name:'voice_call'});
    expect(getUserMedia).toHaveBeenCalledOnce();
  });

  it('auto-sends after silence and listens again only after playback ends', async () => {
    const {getUserMedia, stop, player} = fakeCall();
    const input = await openChatStep();
    fireEvent.change(input, {target:{value:'draft'}});
    fireEvent.click(screen.getByRole('button', {name:'voice_call'}));
    await screen.findByText('voice_speaking', {}, {timeout: 5000});
    expect(api.chat).toHaveBeenCalledWith('s1', 'سلام');
    expect(api.speak).toHaveBeenCalledWith('s1', 'پاسخ', expect.any(AbortSignal));
    expect(player.start).toHaveBeenCalledOnce();
    expect(getUserMedia).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalled();
    player.onended();
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole('button', {name:'voice_end'}));
    expect(input.value).toBe('draft');
    expect(input.disabled).toBe(false);
  });

  it('discards late transcription after hanging up', async () => {
    const {player} = fakeCall();
    let complete;
    api.transcribe.mockReturnValueOnce(new Promise(resolve => { complete = resolve; }));
    await openChatStep();
    fireEvent.click(screen.getByRole('button', {name:'voice_call'}));
    fireEvent.click(await screen.findByRole('button', {name:'voice_now'}));
    fireEvent.click(screen.getByRole('button', {name:'voice_end'}));
    complete('سلام');
    await Promise.resolve();
    expect(api.chat).not.toHaveBeenCalled();
    expect(player.start).not.toHaveBeenCalled();
  });

  it('records only after choosing AIFA and appends the transcript without sending', async () => {
    const stop = vi.fn();
    const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] });
    Object.defineProperty(navigator, 'mediaDevices', {configurable: true, value: {getUserMedia}});
    vi.stubGlobal('MediaRecorder', class {
      mimeType = 'audio/webm';
      start() { this.state = 'recording'; }
      stop() {
        this.ondataavailable({data: new Blob(['recording'])});
        this.onstop();
      }
    });
    api.transcribe.mockResolvedValue('پیام صوتی');
    const input = await openChatStep();
    fireEvent.change(input, {target: {value: 'سلام'}});
    fireEvent.click(screen.getByRole('button', {name:'voice_start'}));
    expect(getUserMedia).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name:'AIFA'}));
    fireEvent.click(await screen.findByRole('button', {name:'voice_stop'}));
    await waitFor(() => expect(input.value).toBe('سلام پیام صوتی'));
    expect(api.transcribe).toHaveBeenCalledWith('s1', expect.any(Blob), expect.any(AbortSignal));
    expect(stop).toHaveBeenCalled();
    expect(api.chat).not.toHaveBeenCalled();
  });

  it('uses the browser only when chosen and discards cancelled speech', async () => {
    let recognizer;
    vi.stubGlobal('SpeechRecognition', class {
      start() { recognizer = this; this.onstart(); }
      abort() {}
      stop() { this.onend(); }
    });
    const input = await openChatStep();
    for (const cancel of [true, false]) {
      fireEvent.click(screen.getByRole('button', {name:'voice_start'}));
      fireEvent.click(screen.getByRole('button', {name:'voice_browser'}));
      recognizer.onresult({results:[[{transcript:'متن'}]]});
      fireEvent.click(screen.getByRole('button', {name:cancel ? 'cancel' : 'voice_stop'}));
      expect(input.value).toBe(cancel ? '' : 'متن');
    }
    expect(api.transcribe).not.toHaveBeenCalled();
    expect(api.chat).not.toHaveBeenCalled();
  });
});


it('asks where the final prompt goes in Jira when an issue is already linked', async () => {
  api.projects.mockResolvedValue([{...project, workflow:{stages:['analysis', 'backend']}}]);
  api.projectSources.mockResolvedValue({sources:[]});
  api.history.mockResolvedValue([{id: 'plan', title: 'Review design', status: 'reviewing'}]);
  api.session.mockResolvedValue({id: 'plan', project_id: 'p1', priority: 'medium', status: 'reviewing',
    jira_mode: 'existing', messages: [], draft: {title: 'Design', final_text: 'Update buttons and headers'}});
  api.approve.mockResolvedValue({id: 'plan', pipeline_task_id: 'SDLC-1001'});
  render(<CreateTaskPage />);
  await screen.findByRole('option', {name: 'Demo'});
  fireEvent.change(screen.getByLabelText('project'), {target: {value: 'p1'}});
  await openHistory();
  fireEvent.click(await screen.findByRole('button', {name: /^Review design/}));
  const comment = await screen.findByRole('radio', {name: 'create_task_jira_prompt_target_comment'});
  fireEvent.click(comment);
  fireEvent.click(screen.getByRole('button', {name: 'create_task_approve'}));
  await waitFor(() => expect(api.approve).toHaveBeenCalledWith('plan',
    {split_task: false, jira_prompt_target: 'comment'}));
});

it('can create a new Jira issue while approving a Jira-less conversation', async () => {
  api.projects.mockResolvedValue([{...project, workflow:{stages:['analysis', 'backend']}}]);
  api.projectSources.mockResolvedValue({sources:[]});
  api.history.mockResolvedValue([{id: 'plan', title: 'Review design', status: 'reviewing'}]);
  api.jiraStatus.mockResolvedValue({connected: true, url: 'https://jira.test', auth_mode: 'token', token_saved: true});
  api.jiraProjects.mockResolvedValue([{key: 'SHOP', name: 'Shop'}]);
  api.jiraIssueTypes.mockResolvedValue([{id: '1', name: 'Task'}]);
  api.session.mockResolvedValue({id: 'plan', project_id: 'p1', priority: 'medium', status: 'reviewing',
    jira_mode: 'skip', messages: [], draft: {title: 'Design', final_text: 'Update buttons and headers'}});
  api.approve.mockResolvedValue({id: 'plan', pipeline_task_id: 'SDLC-1001'});
  render(<CreateTaskPage />);
  await screen.findByRole('option', {name: 'Demo'});
  fireEvent.change(screen.getByLabelText('project'), {target: {value: 'p1'}});
  await openHistory();
  fireEvent.click(await screen.findByRole('button', {name: /^Review design/}));
  const toggle = await screen.findByRole('checkbox', {name: 'create_task_create_jira_on_approve'});
  fireEvent.click(toggle);
  const combobox = await screen.findByRole('combobox', {name: 'create_task_jira_project'});
  fireEvent.click(combobox);
  fireEvent.click(await screen.findByRole('option', {name: 'SHOP — Shop'}));
  const issueType = await screen.findByLabelText('create_task_jira_issue_type');
  await waitFor(() => expect(issueType.value).toBe('Task'));
  fireEvent.click(screen.getByRole('button', {name: 'create_task_approve'}));
  await waitFor(() => expect(api.approve).toHaveBeenCalledWith('plan', {
    split_task: false, create_jira_issue: true, jira_project_key: 'SHOP', jira_issue_type: 'Task',
  }));
});
