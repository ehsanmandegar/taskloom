import React from 'react';
import { t as translate } from './i18n';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ProjectStageReviews, ReviewQueue, StageReviewDecision } from './stage_reviews.jsx';
import { canAccessProject, hasPermission } from './auth.js';

const catalog = [
  { id: 'n8n', name: 'n8n' },
  { id: 'backend', name: 'Backend' },
  { id: 'pm', name: 'PM' },
];
const t = key => ({ stage_name_n8n: 'n8n', stage_name_backend: 'Backend' })[key] || translate(key, 'fa');

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('lets a project route the n8n stage to its assigned Backend reviewer', () => {
  const onChange = vi.fn();
  const workflow = {
    stages: ['n8n', 'pm'],
    stage_review_roles: { n8n: 'n8n' },
    review_role_members: {},
  };
  const page = render(<ProjectStageReviews workflow={workflow} agents={{}} catalog={catalog}
    members={[{ id: 'ehsan', name: 'احسان' }]} t={t} onChange={onChange} />);

  const role = screen.getByRole('combobox', { name: /نقش بازبین n8n/ });
  fireEvent.change(role, { target: { value: 'backend' } });
  expect(onChange).toHaveBeenLastCalledWith({ stage_review_roles: { n8n: 'backend' } });
  page.rerender(<ProjectStageReviews workflow={{...workflow, stage_review_roles: {n8n: 'backend'}}}
    agents={{}} catalog={catalog} members={[{ id: 'ehsan', name: 'احسان' }]} t={t} onChange={onChange} />);
  expect(screen.getAllByRole('combobox')).toHaveLength(2);
  fireEvent.change(screen.getByRole('combobox', { name: /^Backend$/ }), { target: { value: 'ehsan' } });
  expect(onChange).toHaveBeenLastCalledWith({ review_role_members: { backend: 'ehsan' } });
});

it('groups pending reviews for the same member by project and opens the selected task', async () => {
  const onOpen = vi.fn();
  const member = { id: 'ehsan', name: 'احسان' };
  const tasks = [
    { id: 'dws-1', title: 'Workflow', project_id: 'dws', review: { id: 'r1', stage: 'n8n', role: 'backend' } },
    { id: 'crm-1', title: 'Sign-off', project_id: 'crm', review: { id: 'r2', stage: 'pm', role: 'pm', final: true } },
  ];
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ member, tasks }) })));
  render(<ReviewQueue token="review-key" onToken={vi.fn()} onMember={vi.fn()} onOpen={onOpen}
    projects={[{ id: 'dws', name: 'DWS' }, { id: 'crm', name: 'CRM' }]} catalog={catalog} t={t} />);

  const dws = (await screen.findByRole('heading', { name: 'DWS' })).closest('section');
  const crm = screen.getByRole('heading', { name: 'CRM' }).closest('section');
  expect(within(dws).getByText(/n8n.*Backend/)).toBeTruthy();
  expect(within(crm).getByText('تأیید کل فرایند')).toBeTruthy();
  fireEvent.click(within(crm).getByRole('button', { name: 'مشاهدهٔ تسک' }));
  expect(onOpen).toHaveBeenCalledWith({ base_task: { task_id: 'crm-1' } });
});

it('shows approve controls when the signed-in member has the scoped review permission', () => {
  const review = { id: 'r1', stage: 'backend', role: 'backend', member_id: 'legacy', decision: 'pending' };
  const { rerender } = render(
    <StageReviewDecision taskId="t1" review={review} member={{ id: 'mine', name: 'عضو' }}
      members={[{ id: 'legacy', name: 'بازبین قدیمی' }]} catalog={catalog} t={t} onDecision={vi.fn()} />,
  );
  expect(screen.queryByRole('button', { name: 'تأیید و ادامه' })).toBeNull();

  rerender(
    <StageReviewDecision taskId="t1" review={review} member={{ id: 'mine', name: 'عضو' }}
      members={[{ id: 'legacy', name: 'بازبین قدیمی' }]} catalog={catalog} t={t} onDecision={vi.fn()} canDecide />,
  );
  expect(screen.getByRole('button', { name: 'تأیید و ادامه' })).toBeTruthy();
});

it('mirrors project and stage RBAC scopes in the session helper', () => {
  const session = {
    user: { id: 'u1', is_super_admin: false },
    memberships: [{ team_id: 'team-a', membership_role: 'member' }],
    access: [{ team_id: 'team-a', project_id: 'demo', stage_id: 'qa', permissions: ['sdlc.view', 'human_review.respond'] }],
    team_projects: { 'team-a': ['demo'] },
    team_admin_projects: [],
  };
  expect(hasPermission(session, 'human_review.respond', { projectId: 'demo', stageId: 'qa' })).toBe(true);
  expect(hasPermission(session, 'human_review.respond', { projectId: 'demo', stageId: 'backend' })).toBe(false);
  expect(hasPermission(session, 'human_review.respond', { projectId: 'other', stageId: 'qa' })).toBe(false);
  expect(canAccessProject(session, 'demo')).toBe(true);
  expect(canAccessProject(session, 'other')).toBe(false);
});
