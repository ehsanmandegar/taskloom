import { Theme } from '@radix-ui/themes';
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { t } from './i18n';
import { AutonomyFields } from './sdlc_automation.jsx';
import SdlcRoles from './sdlc_roles.jsx';
import WorkflowStagePicker from './workflow_stages.jsx';
import { DEFAULT_STAGE_CATALOG, needsFinalPolicy, toggleDraftStage, addProjectStage, moveProjectStage, projectCatalog } from './workflow_stages.js';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
beforeEach(() => vi.stubGlobal('fetch', vi.fn()));
const fa = key => t(key, 'fa');

const scrum = {id: 'scrum', name: 'Scrum', builtin: false, description: 'Plan the sprint', report_only: true};
function Form() {
  const [draft, setDraft] = useState({
    project: { workflow: { stages: ['analysis', 'backend', 'qa'], stage_review_roles: { backend: 'qa' } },
      agents: { qa: { enabled: false } } },
    removed: [],
  });
  const toggle = stage => setDraft(toggleDraftStage(draft.project, draft.removed, stage));
  return <WorkflowStagePicker stages={draft.project.workflow.stages} agents={draft.project.agents}
    onAdd={row => setDraft({...draft, project: addProjectStage(draft.project, row)})}
    onMove={(index, delta) => setDraft({...draft, project: moveProjectStage(draft.project, index, delta)})}
    removed={draft.removed} catalog={[...DEFAULT_STAGE_CATALOG, scrum, {...scrum, id:'old', name:'Old', archived:true}]} t={fa} onRemove={toggle} onRestore={toggle} />;
}

describe('project workflow', () => {
  it('keeps the last enabled stage and restores removed stages in their saved order', () => {
    render(<Form />);
    const rows = () => screen.getAllByRole('listitem');
    const before = rows().map(item => item.textContent);
    fireEvent.click(rows()[1].querySelector(':scope > button'));
    expect(rows()[0].querySelector(':scope > button').disabled).toBe(true);
    fireEvent.click(rows()[1].querySelector(':scope > button'));
    fireEvent.click(screen.getAllByRole('button', {name: /بازگردانی/})[1]);
    expect(rows()[0].querySelector(':scope > button').disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', {name: /بازگردانی/}));
    expect(rows().map(item => item.textContent)).toEqual(before);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('adds and orders a shared role and keeps it when another removal is undone', () => {
    render(<Form/>);
    const rows = () => screen.getAllByRole('listitem');
    fireEvent.click(rows()[1].querySelector(':scope > button'));
    expect(screen.queryByRole('option', {name:'Old'})).toBeNull();
    fireEvent.change(screen.getByRole('combobox'), {target:{value:'scrum'}});
    fireEvent.click(screen.getByRole('button', {name:fa('workflow_stages_add_to_project')}));
    expect(screen.queryByRole('option', {name:'Scrum'})).toBeNull();
    fireEvent.click(rows().at(-1).querySelector('.wf-position button'));
    fireEvent.click(screen.getByRole('button', {name:/بازگردانی/}));
    expect(rows()).toHaveLength(4);
    expect(rows()[1].textContent).toContain('Scrum');
    expect(rows()[2].textContent).toContain(fa('stage_name_backend'));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('isolates project-specific settings and keeps historical roles', () => {
    const base = {workflow:{stages:['legacy']}, agents:{}};
    const one = addProjectStage(base, scrum);
    const two = addProjectStage(base, scrum);
    one.agents.scrum.stage_name = 'Planner';
    expect(two.agents.scrum.stage_name).toBe('Scrum');
    expect(two.agents.scrum.system_prompt).toBe(scrum.description);
    expect(projectCatalog([scrum], one).find(row => row.id === 'legacy').archived).toBe(true);
    expect(addProjectStage(base, {...scrum, archived:true})).toBe(base);
  });

  it('restores a reviewer without losing edits to other stages', () => {
    const project = { workflow: { stages: ['analysis', 'backend'], stage_review_roles: { backend: 'qa' } },
      agents: { backend: { enabled: true, system_prompt: 'keep' } } };
    const draft = toggleDraftStage(project, [], 'backend');
    expect(draft.project.workflow.stage_review_roles).toEqual({});
    draft.project.workflow.stage_review_roles.analysis = 'analysis';
    const restored = toggleDraftStage(draft.project, draft.removed, 'backend');
    expect(restored.project.agents).toEqual(project.agents);
    expect(restored.project.workflow.stage_review_roles).toEqual({analysis: 'analysis', backend: 'qa'});
  });

  it('shows only applicable automation options and sends the restart setting', () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    const onChange = vi.fn();
    const workflow = {stages: ['backend'], stage_review_roles: {backend: 'qa'}};
    const page = render(<AutonomyFields workflow={workflow} onChange={onChange} />, {wrapper: Theme});
    expect(screen.queryByLabelText('approval_analysis_label')).toBeNull();
    expect(screen.queryByLabelText('approval_final_label')).toBeNull();
    expect(screen.queryByLabelText('min_tasks_for_release')).toBeNull();
    fireEvent.click(screen.getByLabelText('workflow_resume'));
    expect(onChange).toHaveBeenCalledWith({auto_resume_interrupted: true});
    page.rerender(<AutonomyFields workflow={{stages: ['backend'], auto_release: true,
      require_final_human_approval: true, auto_final_approval: true}} onChange={onChange} />);
    expect(screen.getByLabelText('approval_final_label')).toBeTruthy();
    expect(screen.getByLabelText('max_risk_for_auto_approval')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('min_tasks_for_release'), {target: {value: '99'}});
    expect(onChange).toHaveBeenLastCalledWith({auto_release_min_tasks: 50});
  });

  it('keeps the fallback final policy when another stage could finish last', () => {
    const workflow = {stages: ['analysis', 'backend', 'qa'], stage_review_roles: {qa: 'qa'}};
    expect(needsFinalPolicy({workflow})).toBe(true);
    expect(needsFinalPolicy({workflow, agents: {backend: {enabled: false}}})).toBe(false);
  });
});

describe('SDLC roles page', () => {
  it('allows the system admin to create and archive Scrum', async () => {
    fetch.mockResolvedValueOnce({ok:true, json:async () => DEFAULT_STAGE_CATALOG})
      .mockResolvedValueOnce({ok:true, json:async () => scrum})
      .mockResolvedValueOnce({ok:true, json:async () => ({...scrum, archived:true})});
    render(<SdlcRoles t={fa} canManage/>);
    fireEvent.click(await screen.findByRole('button', {name:fa('sdlc_roles_add')}));
    fireEvent.change(screen.getByLabelText(fa('shared_stage_display_name')), {target:{value:'Scrum'}});
    fireEvent.change(screen.getByLabelText(fa('shared_stage_id')), {target:{value:'scrum'}});
    fireEvent.click(screen.getByRole('button', {name:fa('sdlc_roles_save')}));
    await screen.findByRole('heading', {name:'Scrum'});
    expect(fetch.mock.calls[1][1].method).toBe('POST');
    fireEvent.click(screen.getByRole('button', {name:fa('role_archive')}));
    await screen.findByText(fa('role_archived'));
    expect(fetch.mock.calls[2][0]).toBe('/api/sdlc/stages/scrum');
    expect(fetch.mock.calls[2][1].method).toBe('PUT');
  });

  it('shows the read-only catalog for team admins', async () => {
    fetch.mockResolvedValue({ok: true, json: async () => DEFAULT_STAGE_CATALOG});
    render(<SdlcRoles t={fa} />);
    await screen.findByRole('heading', {name: fa('stage_name_analysis')});
    expect(screen.queryByRole('button')).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
