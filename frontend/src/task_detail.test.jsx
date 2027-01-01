import React from 'react';
import { Theme } from '@radix-ui/themes';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { TranslationProvider } from './translation_context';
import { setLanguage, t } from './i18n';
import SDLCDashboard from './sdlc_dashboard.jsx';
import { DEFAULT_STAGE_CATALOG } from './workflow_stages.js';

beforeEach(() => {
  setLanguage('en');
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function openTask({owners = [], changes = {}, analysis = false, session, project = {}} = {}) {

  const task = {
    title: 'Plan the release', base_task: {id:'t', task_id:'T-8'}, project_config_id:'beta',
    current_stage:'scrum', current_agent:'scrum', sdlc_status:'failed',
    created_at:'2026-01-02T10:00:00Z', updated_at:'2026-01-02T10:00:00Z',
    agent_results: {scrum:{status:'completed', summary:'Done'}}, ...changes,
  };
  const makeProject = (id, name) => ({
    id, name: id, enabled:true, sdlc_enabled:true,
    ...project, workflow:{stages:['analysis', 'scrum', 'backend', 'qa']},
    agents:{analysis:{enabled:analysis}, scrum:{stage_name:name, report_only:true}, backend:{stage_name:'Server'}, qa:{enabled:false}},
  });
  const projects = [makeProject('alpha', 'Wrong team'), makeProject('beta','Sprint lead')];
  const catalog = [...DEFAULT_STAGE_CATALOG, {id:'scrum', name:'Scrum', builtin:false, report_only:true}];
  const requests = [];
  vi.stubGlobal('fetch', vi.fn(async (url, opts = {}) => {
    if (opts.method === 'POST') {
      requests.push([url, JSON.parse(opts.body)]);
      return {ok:false, json:async () => ({detail:'Task has changed'})};
    }
    const data = url.endsWith('/stage-owners') ? owners : url.endsWith('/projects') ? projects : url.endsWith('/stages') ? catalog
      : url.endsWith('/tasks/T-8') ? task : url.includes('/tasks') ? [task] : [];
    return {ok:true, json:async () => data};
  }));
  render(<TranslationProvider><Theme><SDLCDashboard session={session}/></Theme></TranslationProvider>);
  const table = await screen.findByRole('table', {name: 'Tasks by current stage'});
  fireEvent.click(within(table).getByRole('button', {name: /Total Tasks · 1$/}));
  fireEvent.click(await screen.findByText('Plan the release'));
  const dialog = (await screen.findByRole('heading', {name:/Plan the release/})).closest('[role=dialog]');
  return {dialog, ui:within(dialog), requests};
}

function selectDetailTab(ui, name) {
  const tab = ui.getByRole('tab', {name});
  fireEvent.mouseDown(tab, {button:0});
  expect(tab.getAttribute('aria-selected')).toBe('true');
}

it('keeps the comment draft and Jira choice while inspecting task history', async () => {
  const {ui, requests} = await openTask({changes:{jira_issue_key:'PODW-413'}});
  selectDetailTab(ui, /Comments/);
  const field = ui.getByPlaceholderText('What did this stage accomplish?');
  fireEvent.change(field, {target:{value:'Ready for review'}});
  fireEvent.click(ui.getByRole('checkbox', {name:/Also post to Jira/}));
  selectDetailTab(ui, /Run history/);
  selectDetailTab(ui, /Comments/);
  expect(ui.getByPlaceholderText('What did this stage accomplish?').value).toBe('Ready for review');
  expect(ui.getByRole('checkbox', {name:/Also post to Jira/}).checked).toBe(true);
  expect(requests).toEqual([]);
});

it('opens an agent file from M3-D and returns to the same task on Escape', async () => {
  const change = {file:'src/login.py', kind:'modified'};
  const {ui, dialog} = await openTask({changes:{agent_results:{scrum:{status:'completed', changes:[change]}}}});
  selectDetailTab(ui, /Results/);
  const original = fetch.getMockImplementation();
  fetch.mockImplementation(async (url, opts) => url.endsWith('/results/scrum/changes/0')
    ? {ok:true, json:async () => ({...change, before:['old\n'], after:['new\n'], blocks:[['replace',0,1,0,1]]})}
    : original(url, opts));
  fireEvent.click(ui.getByRole('button',{name:/login.py/}));
  const comparison = await screen.findByRole('dialog',{name:'File comparison'});
  await within(comparison).findByText('Before');
  expect(comparison.querySelector('.ad-cell.add code').textContent).toBe('new');
  fireEvent.keyDown(document,{key:'Escape'});
  expect(comparison.isConnected).toBe(false);
  expect(dialog.isConnected).toBe(true);
});

it('uses the task project even in the all-projects view and offers only remaining destinations', async () => {
  const {dialog, ui, requests} = await openTask({changes:{sdlc_status:'stage_completed', completed_stages:['scrum']}});
  expect(ui.getByText('Awaiting handoff')).toBeTruthy();
  expect(dialog.querySelector('.task-stage-list [aria-current]').textContent).toBe('Sprint lead');
  expect(dialog.querySelector('.sdlc-agent-result-badge').textContent).toBe('Sprint lead');
  expect(dialog.querySelectorAll('.task-stage-list li')).toHaveLength(2);
  expect(ui.queryByText('Wrong team')).toBeNull();
  const handoff = ui.getByRole('button',{name:'Refer to Server'});
  fireEvent.click(handoff);
  expect(handoff.disabled).toBe(true);
  expect((await ui.findByRole('alert')).textContent).toBe('Task has changed');
  expect(handoff.disabled).toBe(false);
  expect(requests).toEqual([['/api/sdlc/tasks/T-8/transition',{task_id:'T-8',stage:'backend',force:false}]]);
});

it('does not offer reanalysis without analysis or a forced rerun on failed publication', async () => {
  const {ui, requests} = await openTask({changes:{split_task:true, part_push_failed:true}});
  expect(ui.queryByRole('button',{name:/refer to analysis/i})).toBeNull();
  expect(ui.queryByRole('button',{name:/Re-run stage/})).toBeNull();
  fireEvent.click(ui.getByRole('button',{name:'Retry publishing this part'}));
  await ui.findByRole('alert');
  expect(requests[0][1].force).toBe(false);
});

it('posts typed feedback to the analysis endpoint for an eligible project', async () => {
  const {ui, requests} = await openTask({analysis:true});
  fireEvent.click(ui.getByRole('button',{name:t('sdlc_issue_refer_to_analysis','en')}));
  const field = ui.getByLabelText(t('sdlc_issue_comment_label','en'));
  fireEvent.change(field, {target:{value:'  Check scope  '}});
  fireEvent.click(ui.getByRole('button',{name:t('sdlc_send_to_analyst','en')}));
  await ui.findByRole('alert');
  expect(requests).toEqual([['/api/sdlc/tasks/T-8/send-back',{feedback:'Check scope'}]]);
});

it('restricts task actions to the scope of the open project', async () => {
  const session = {token:'test', user:{id:'u'}, memberships:[
    {team_id:'a', membership_role:'team_admin'}, {team_id:'b', membership_role:'member'}],
    team_admin_projects:['alpha'], team_projects:{a:['alpha'],b:['beta']},
    access:[{team_id:'b', project_id:'beta', permissions:['sdlc.view']}]};
  const {ui, dialog} = await openTask({analysis:true, session});
  expect(ui.queryByRole('button',{name:/refer to analysis/i})).toBeNull();
  expect(ui.queryByText('Repository actions')).toBeNull();
  expect(dialog.querySelector('.task-status-actions button')).toBeNull();
});

it('keeps the assigned review role distinct from the project-specific stage label', async () => {
  const {dialog, ui} = await openTask({analysis:true, changes:{sdlc_status:'human_review',
    stage_review:{id:'r',stage:'scrum',role:'scrum',member_id:'u',decision:'pending'}}});
  expect(dialog.querySelector('.sdlc-send-back').textContent).toContain('Sprint lead · Scrum');
  expect(ui.queryByRole('button',{name:/refer to analysis/i})).toBeNull();
});

it('shows GitLab actions using the shared monorepo and omits the GitHub credentials form', async () => {
  const project = {repository_strategy:'monorepo', monorepo:{
    repository:{mode:'existing', provider:'gitlab',url:'https://gitlab.example/team/app'}}};
  const {ui, dialog} = await openTask({project});
  selectDetailTab(ui, /Repositories/);
  expect(ui.getByText('Repository actions')).toBeTruthy();
  expect(dialog.querySelector('.sdlc-stage-repos').textContent).toContain(t('sdlc_mono_repo_heading','en'));
  expect(ui.queryByText(t('sdlc_github_settings','en'))).toBeNull();
  expect(ui.getAllByRole('button',{name:t('sdlc_merge_request','en')})).toHaveLength(1);
});

it('only enables splitting for analysis-first projects and clears the choice on project change', async () => {
  const projects = [
    {id:'p1',name:'With analysis',workflow:{stages:['analysis','scrum']}},
    {id:'p2',name:'Planning',workflow:{stages:['analysis','scrum']},agents:{analysis:{enabled:false},scrum:{stage_name:'Facilitator'}}},
    {id:'p3',name:'Empty',workflow:{stages:[]}},
  ].map(row => ({...row,enabled:true,sdlc_enabled:true}));
  let submitted;
  vi.stubGlobal('fetch', vi.fn(async (url, opts = {}) => {
    if (opts.method === 'POST') submitted = JSON.parse(opts.body);
    return {ok:true, json:async () => url.endsWith('/projects') ? projects : []};
  }));
  render(<TranslationProvider><Theme><SDLCDashboard/></Theme></TranslationProvider>);
  const create = await screen.findByRole('button',{name:'Create New Task'});
  fireEvent.click(create);
  const select = document.querySelector('#new-task-project');
  expect(within(select).queryByText('Empty')).toBeNull();
  fireEvent.change(select,{target:{value:'p1'}});
  const split = document.querySelector('.task-split-option input');
  expect(split.disabled).toBe(false);
  fireEvent.click(split);
  expect(split.checked).toBe(true);
  fireEvent.change(select,{target:{value:'p2'}});
  expect(split.disabled).toBe(true);
  expect(split.checked).toBe(false);
  expect(document.querySelector('.sdlc-pipeline-chips').textContent).toBe('Facilitator');
  fireEvent.change(document.querySelector('#new-task-title'),{target:{value:'Test'}});
  fireEvent.change(document.querySelector('#new-task-description'),{target:{value:'Draft a plan'}});
  fireEvent.click(screen.getByRole('button',{name:'Create task'}));
  expect(submitted).toMatchObject({project_id:'p2', split_task:false});
  await screen.findByRole('button',{name:'Create New Task'});
});

it('exposes the dashboard sections as an accessible tablist with keyboard navigation', async () => {
  const projects = [{id:'p1',name:'With analysis',workflow:{stages:['analysis','scrum']},enabled:true,sdlc_enabled:true}];
  vi.stubGlobal('fetch', vi.fn(async (url) => ({ok:true, json:async () => url.endsWith('/projects') ? projects : []})));
  render(<TranslationProvider><Theme><SDLCDashboard session={{token:'x', user:{id:'u1'}, memberships:[]}}/></Theme></TranslationProvider>);
  const tablist = await screen.findByRole('tablist', {name: t('sdlc_tabs_label','en')});
  const tabs = within(tablist).getAllByRole('tab');
  expect(tabs.map(tab => tab.id)).toEqual(['sdlc-tab-pipeline','sdlc-tab-tasks','sdlc-tab-interventions','sdlc-tab-reviews','sdlc-tab-projects','sdlc-tab-metrics']);
  expect(tabs[0].getAttribute('aria-selected')).toBe('true');
  expect(tabs[0].getAttribute('tabindex')).toBe('0');
  expect(tabs[1].getAttribute('tabindex')).toBe('-1');
  expect(document.getElementById(tabs[0].getAttribute('aria-controls'))).toBeTruthy();
  tabs[0].focus();
  fireEvent.keyDown(tabs[0], {key:'ArrowRight'});
  expect(document.getElementById('sdlc-tab-tasks').getAttribute('aria-selected')).toBe('true');
  expect(document.activeElement).toBe(document.getElementById('sdlc-tab-tasks'));
  expect(document.getElementById('sdlc-panel-tasks')).toBeTruthy();
  fireEvent.keyDown(document.activeElement, {key:'End'});
  expect(document.getElementById('sdlc-tab-metrics').getAttribute('aria-selected')).toBe('true');
  fireEvent.keyDown(document.activeElement, {key:'ArrowRight'});
  expect(document.getElementById('sdlc-tab-pipeline').getAttribute('aria-selected')).toBe('true');
  fireEvent.keyDown(document.activeElement, {key:'ArrowLeft'});
  expect(document.getElementById('sdlc-tab-metrics').getAttribute('aria-selected')).toBe('true');
});

it('shows counts for every stage and status, including zeros, and drills into the chosen tasks', async () => {
  const projects = [
    {id:'p', name:'Demo', workflow:{stages:['analysis', 'backend', 'frontend']}},
    {id:'q', name:'Ops', workflow:{stages:['qa']}},
  ];
  const tasks = ['created', 'backend_running', 'stage_running', 'human_review', 'failed', 'done'].map((status, i) => ({
    base_task:{id:String(i), task_id:'T-' + i}, title:'Ticket ' + i,
    project_config_id:i === 5 ? 'q' : 'p', current_stage:i === 5 ? 'qa' : 'backend',
    sdlc_status:status, updated_at:'2026-01-02T10:00:00Z',
  }));
  vi.stubGlobal('fetch', vi.fn(async url => {
    const data = url.endsWith('/projects') ? projects : url.endsWith('/stages') ? DEFAULT_STAGE_CATALOG
      : url.endsWith('/tasks?project=p') ? tasks.slice(0, 5) : url.endsWith('/tasks') ? tasks : [];
    return {ok:true, json:async () => data};
  }));
  render(<TranslationProvider><Theme><SDLCDashboard/></Theme></TranslationProvider>);
  const table = await screen.findByRole('table', {name:'Tasks by current stage'});
  const counts = row => Array.from(row.querySelectorAll('td'), cell => cell.textContent);
  expect(counts(table.rows[1])).toEqual(['0','0','0','0','0','0']);
  expect(counts(table.rows[2])).toEqual(['5','1','2','1','0','1']);
  expect(counts(table.tFoot.rows[0])).toEqual(['6','1','2','1','1','1']);
  const active = within(table).getByRole('button', {name:'Backend · In progress · 2'});
  fireEvent.click(active);
  expect(screen.getByText('Ticket 1')).toBeTruthy();
  expect(screen.queryByText('Ticket 4')).toBeNull();
  fireEvent.click(screen.getByRole('button', {name:'Next'}));
  expect(screen.getByText('Ticket 2')).toBeTruthy();
  const total = within(table).getByRole('button', {name:'Backend · Total Tasks · 5'});
  fireEvent.click(total);
  expect(table.querySelectorAll('.sdlc-stage-group')).toHaveLength(4);
  expect(screen.getByText('Ticket 4')).toBeTruthy();
  expect(screen.getByText('Ticket 2')).toBeTruthy();
  fireEvent.click(total);
  expect(table.querySelector('.pipeline-detail')).toBeNull();
  fireEvent.change(screen.getByRole('combobox', {name:t('project', 'en')}), {target:{value:'p'}});
  const filtered = await screen.findByRole('table', {name:'Tasks by current stage'});
  expect(filtered.tBodies[0].rows.length).toBe(3);
  expect(counts(filtered.tFoot.rows[0])).toEqual(['5','1','2','1','0','1']);
  fireEvent.click(screen.getByRole('tab', {name:t('all_tasks', 'en')}));
  fireEvent.change(screen.getByPlaceholderText(t('search_tasks', 'en')), {target:{value:'unrelated'}});
  fireEvent.click(screen.getByRole('tab', {name:t('pipeline', 'en')}));
  expect(counts(screen.getByRole('table').tFoot.rows[0])).toEqual(['5','1','2','1','0','1']);
});

it('renders Persian stage counts and includes configured stages without tasks', async () => {
  setLanguage('fa');
  const projects = [{id:'p', name:'Demo', workflow:{stages:['analysis', 'backend_review']}}];
  const tasks = [{project_config_id:'p', sdlc_status:'created', base_task:{id:'t', task_id:'T-8'}}];
  vi.stubGlobal('fetch', vi.fn(async url => ({
    ok:true, json:async () => url.endsWith('/projects') ? projects : url.endsWith('/tasks') ? tasks : [],
  })));
  render(<TranslationProvider><Theme><SDLCDashboard/></Theme></TranslationProvider>);
  const table = await screen.findByRole('table', {name:'تسک‌ها بر اساس مرحله جاری'});
  expect(table.closest('[dir]').dir).toBe('rtl');
  expect(within(table).getByRole('button', {name:'تحلیل · تسک جدید · ۱'})).toBeTruthy();
  const empty = within(table).getByRole('rowheader', {name:'کد ریویو توسعه بک‌اند'}).closest('tr');
  expect(Array.from(empty.querySelectorAll('td'), cell => cell.textContent)).toEqual(Array(6).fill('۰'));
  expect(empty.querySelector('button')).toBeNull();
});

it('posts a scoped stage comment without publishing to Jira by default', async () => {
  const {ui, requests} = await openTask({changes:{jira_issue_key:'PODW-202'}});
  const field = ui.getByPlaceholderText('What did this stage accomplish?');
  fireEvent.change(field, {target:{value:'  Reviewed scope  '}});
  fireEvent.click(ui.getByRole('button',{name:'Add comment'}));
  await ui.findByRole('alert');
  expect(requests).toEqual([['/api/sdlc/tasks/T-8/comments',{stage:'scrum',body:'Reviewed scope',jira:false}]]);
  expect(field.value).toBe('  Reviewed scope  ');
});

it('keeps the stage owner notice inside the padded status section', async () => {
  const {dialog} = await openTask({
    session:{token:'test',user:{id:'u1'},memberships:[],permissions:['sdlc.view']},
    owners:[{project_id:'beta',stage_id:'scrum',user_id:'u1',display_name:'Sprint owner'}],
  });
  const note=dialog.querySelector('.task-status-panel > .sdlc-owner-note[role="note"]');
  expect(note?.textContent).toContain('Sprint owner');
});
