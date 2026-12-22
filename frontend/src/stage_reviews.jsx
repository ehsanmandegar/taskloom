import WorkflowStagePicker from './workflow_stages.jsx';
import Skeleton from './skeleton.jsx';
import {useLive} from './use_live.jsx';
import { t } from './i18n';
import React, { useEffect, useState } from 'react';
import { storedAdminHeaders } from './releases.js';
import { authHeaders } from './auth.js';
import { stageLabel } from './sdlc_automation.js';

const API = import.meta.env.VITE_API_URL || '';
const reviewerHeaders = token => {
  const headers = authHeaders({'Content-Type': 'application/json'});
  if (token) headers['X-Taskloom-Reviewer-Token'] = token;
  return headers;
};

async function reviewRequest(path, options) {
  const response = await fetch(`${API}/api/sdlc/${path}`, options);
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : `HTTP ${response.status}`);
  return data;
}

export function ProjectStageReviews({ workflow, agents, catalog, members, t, onChange, ...picker }) {
  const { stage_review_roles: gates = {}, review_role_members: assignments = {} } = workflow;
  const label = stage => stageLabel(stage, t, catalog);
  const active = workflow.stages.filter(stage => agents[stage]?.enabled !== false);

  function changeGate(stage, role) {
    const updated = { ...gates };
    if (role === undefined) delete updated[stage];
    else updated[stage] = role;
    onChange({ stage_review_roles: updated });
  }

  function assign(role, member) {
    const updated = { ...assignments };
    if (member) updated[role] = member;
    else delete updated[role];
    onChange({ review_role_members: updated });
  }

  const roles = [...new Set(Object.values(gates).filter(Boolean))];
  return (
    <>
      <WorkflowStagePicker stages={workflow.stages} agents={agents} catalog={catalog} t={t} {...picker}>
        {stage => {
          const checked = Object.hasOwn(gates, stage);
          return <>
            <label>
              <input type="checkbox" checked={checked} disabled={!checked && agents[stage]?.enabled === false}
                aria-label={label(stage) + ' ' + t('stage_reviews_needs_human_approval')}
                onChange={event => changeGate(stage, event.target.checked ? (catalog.some(role => !role.archived && role.id === stage) ? stage : '') : undefined)} />
              {t('workflow_human_review')}
            </label>
            {checked && <>
              <select aria-label={t('stage_reviews_reviewer_role') + ' ' + label(stage)}
                value={gates[stage]} onChange={event => changeGate(stage, event.target.value)}>
                <option value="">{t('team_select_role')}</option>
                {catalog.filter(role => !role.archived || gates[stage] === role.id).map(role => <option key={role.id} value={role.id}>{label(role.id)}</option>)}
              </select>
              {(active.length === 1 || stage !== active[0]) && <small>{t('stage_reviews_approve_merge_note')}</small>}
            </>}
          </>;
        }}
      </WorkflowStagePicker>
      {roles.length > 0 && <section className="wf-members">
        <strong>{t('team_assign_role_to_member')}</strong>
        {members.length === 0 && <p>{t('stage_reviews_add_member_hint')}</p>}
        <div>{roles.map(role => (
          <label key={role}>{label(role)}
            <select value={assignments[role] || ''} onChange={event => assign(role, event.target.value)}>
              <option value="">{t('team_select_member')}</option>
              {members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
            </select>
          </label>
        ))}</div>
      </section>}
    </>
  );
}

export function ReviewDirectory({ members, catalog, t, onCreated }) {
  const [name, setName] = useState('');
  const [issued, setIssued] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function create(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { token, ...member } = await reviewRequest('review-members', {
        method: 'POST', headers: storedAdminHeaders(), body: JSON.stringify({ name: name.trim() }),
      });
      setIssued({ name: member.name, token });
      setName('');
      onCreated(member);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="sdlc-interventions">
      <h2>{t('team_members_and_roles')}</h2>
      <form className="sdlc-form-row" onSubmit={create}>
        <label className="sdlc-form-group">{t('stage_reviews_member_name')}<input value={name} onChange={event => setName(event.target.value)} maxLength={80} required />
        </label>
        <button className="sdlc-btn sdlc-btn-primary" disabled={busy || !name.trim()}>{t('stage_reviews_add_member')}</button>
      </form>
      {error && <p className="sdlc-error" role="alert">{error}</p>}
      {issued && (
        <label className="sdlc-form-group">{t('stage_reviews_review_key')} {issued.name} {t('stage_reviews_take_over_hint')}<input readOnly dir="ltr" value={issued.token} onFocus={event => event.target.select()} />
        </label>
      )}
      <h3>{t('team_members')}</h3>
      <ul>{members.map(member => <li key={member.id}>{member.name}</li>)}</ul>
      <h3>{t('roles')}</h3>
      <ul>{catalog.filter(role => !role.archived).map(role => <li key={role.id}>{stageLabel(role.id, t, catalog)}</li>)}</ul>
    </section>
  );
}

export function ReviewQueue({ token, onToken, onMember, projects, catalog, t, onOpen, revision, authenticated }) {
  const [draft, setDraft] = useState('');
  const [queue, setQueue] = useState(null);
  const [error, setError] = useState('');
  const requestKey = token || (authenticated ? 'session' : '');

  useEffect(() => {
    setError('');
    if (!requestKey) return;
    let active = true;
    async function refresh() {
      try {
        const result = await reviewRequest('reviews', { headers: reviewerHeaders(token) });
        if (!active) return;
        setQueue({ ...result, token: requestKey });
        onMember(result.member);
        setError('');
      } catch (err) {
        if (active) {
          setQueue(null);
          onMember(null);
          setError(err.message);
        }
      }
    }
    refresh();
    return () => { active = false; };
  }, [requestKey, token, onMember, revision]);

  useLive('sdlc projects', async (_, current) => {
    const result = await reviewRequest('reviews', { headers: reviewerHeaders(token) });
    if (current()) {
      setQueue({ ...result, token: requestKey });
      onMember(result.member);
      setError('');
    }
  }, !!requestKey);
  const currentQueue = requestKey && queue?.token === requestKey ? queue : null;
  const byProject = new Map();
  for (const task of currentQueue?.tasks || []) {
    if (!byProject.has(task.project_id)) byProject.set(task.project_id, []);
    byProject.get(task.project_id).push(task);
  }

  return (
    <section className="sdlc-interventions">
      <h2>{t('stage_reviews_title')}</h2>
      {currentQueue ? (
        <>
          <div className="sdlc-form-row">
            <strong>{currentQueue.member.name}</strong>
            {token && <button type="button" className="sdlc-btn sdlc-btn-secondary" onClick={() => onToken('')}>{t('stage_reviews_exit_dashboard')}</button>}
          </div>
          {byProject.size === 0 && <p>{t('stage_reviews_none_pending')}</p>}
          {[...byProject].map(([projectId, tasks]) => (
            <section key={projectId}>
              <h3>{projects.find(project => project.id === projectId)?.name || projectId}</h3>
              <div className="sdlc-interventions-list">
                {tasks.map(task => (
                  <article key={task.review.id} className="sdlc-intervention-card">
                    <h4>{task.title || task.id}</h4>
                    <p>{t('stage_reviews_stage_label')} {stageLabel(task.review.stage, t, catalog)} {t('stage_reviews_role_suffix')} {stageLabel(task.review.role, t, catalog)}</p>
                    {task.review.final && <span className="sdlc-badge">{t('stage_reviews_approve_flow')}</span>}
                    <button type="button" className="sdlc-btn sdlc-btn-secondary"
                      onClick={() => onOpen({ base_task: { task_id: task.id } })}>{t('stage_reviews_view_task')}</button>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </>
      ) : requestKey && !error ? (
        <Skeleton variant="table" />
      ) : !authenticated ? (
        <form className="sdlc-form-row" onSubmit={event => { event.preventDefault(); onToken(draft.trim()); setDraft(''); }}>
          <label className="sdlc-form-group">{t('stage_reviews_review_key')}<input type="password" dir="ltr" value={draft} onChange={event => setDraft(event.target.value)} required />
          </label>
          <button className="sdlc-btn sdlc-btn-primary" disabled={!draft.trim()}>{t('stage_reviews_show_mine')}</button>
        </form>
      ) : null}
      {error && <p className="sdlc-error" role="alert">{error}</p>}
    </section>
  );
}

export function StageReviewDecision({ taskId, review, member, members, catalog, roleCatalog = catalog, t, token, onDecision, canDecide = false }) {
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function decide(decision) {
    setBusy(true);
    setError('');
    try {
      const task = await reviewRequest(`tasks/${encodeURIComponent(taskId)}/reviews/${review.id}`, {
        method: 'POST', headers: reviewerHeaders(token), body: JSON.stringify({ decision, feedback: feedback.trim() }),
      });
      onDecision(task);
      if (task.stage_review?.id === review.id && task.stage_review.decision === 'pending') {
        setError(task.transition_reason);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="sdlc-send-back">
      <span className="sdlc-badge">{t('stage_reviews_reviewer')} {stageLabel(review.stage, t, catalog)} · {stageLabel(review.role, t, roleCatalog)}
        {' · '}{members.find(row => row.id === review.member_id)?.name ||
          (member?.id === review.member_id ? member.name : t('stage_reviews_assigned_member'))}
      </span>
      {review.decision === 'pending' && (member?.id === review.member_id || canDecide) && (
        <>
          <label className="sdlc-form-group">{t('stage_reviews_changes_note_label')}<textarea value={feedback} onChange={event => setFeedback(event.target.value)} maxLength={4000} rows={3} />
          </label>
          <div className="sdlc-form-row">
            <button type="button" className="sdlc-btn sdlc-btn-primary" disabled={busy} onClick={() => decide('approve')}>
              {review.final ? t('stage_reviews_approve_flow') : t('stage_reviews_approve_continue')}
            </button>
            <button type="button" className="sdlc-btn sdlc-btn-secondary" disabled={busy || !feedback.trim()}
              onClick={() => decide('revise')}>{t('stage_reviews_request_changes')}</button>
          </div>
        </>
      )}
      {error && <p className="sdlc-error" role="alert">{error}</p>}
    </section>
  );
}
