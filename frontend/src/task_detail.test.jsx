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

async function openTask({changes = {}, analysis = false, session, project = {}} = {}) {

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
    const data = url.endsWith('/projects') ? projects : url.endsWith('/stages') ? catalog
      : url.endsWith('/tasks/T-8') ? task : url.includes('/tasks') ? [task] : [];
    return {ok:true, json:async () => data};
  }));
  render(<TranslationProvider><Theme><SDLCDashboard session={session}/></Theme></TranslationProvider>);
  fireEvent.click(await screen.findByText('Plan the release'));
  const dialog = (await screen.findByRole('heading', {name:/Plan the release/})).closest('[role=dialog]');
  return {dialog, ui:within(dialog), requests};
}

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
  const field = ui.getByRole('textbox');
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
  expect(ui.getByText('Repository actions')).toBeTruthy();
  expect(dialog.querySelector('.sdlc-stage-repos').textContent).toContain('Sprint lead');
  expect(ui.queryByText(t('sdlc_github_settings','en'))).toBeNull();
  expect(ui.getAllByRole('button',{name:t('sdlc_merge_request','en')})).toHaveLength(2);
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
