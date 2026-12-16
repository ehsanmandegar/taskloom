import React, { useEffect, useState } from 'react';
import { storedAdminHeaders } from './releases.js';
import { stageLabel } from './sdlc_automation.js';

const API = import.meta.env.VITE_API_URL || '';
const reviewerHeaders = token => ({
  'Content-Type': 'application/json',
  'X-Taskloom-Reviewer-Token': token,
});

async function reviewRequest(path, options) {
  const response = await fetch(`${API}/api/sdlc/${path}`, options);
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : `HTTP ${response.status}`);
  return data;
}

export function ProjectStageReviews({ workflow, agents, catalog, members, t, onChange }) {
  const { stage_review_roles: gates = {}, review_role_members: assignments = {} } = workflow;
  const label = stage => stageLabel(stage, t, catalog);
  const lastStage = workflow.stages.filter(stage => agents[stage]?.enabled !== false).at(-1);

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

  return (
    <section className="sdlc-workflow-stages" aria-label="تأیید انسانی مراحل">
      <h4>تأیید انسانی مراحل</h4>
      {workflow.stages.map(stage => {
        const checked = Object.hasOwn(gates, stage);
        return (
          <div className="sdlc-form-row" key={stage}>
            <label className="sdlc-form-toggle">
              <input type="checkbox" checked={checked} disabled={!checked && agents[stage]?.enabled === false}
                onChange={event => changeGate(stage, event.target.checked ? (catalog.some(role => role.id === stage) ? stage : '') : undefined)} />
              <span>{label(stage)} · نیاز به تأیید انسانی دارد</span>
            </label>
            {checked && (
              <label className="sdlc-form-group">
                <span>نقش بازبین {label(stage)}</span>
                <select value={gates[stage]} onChange={event => changeGate(stage, event.target.value)}>
                  <option value="">انتخاب نقش</option>
                  {catalog.map(role => <option key={role.id} value={role.id}>{label(role.id)}</option>)}
                </select>
                {stage === lastStage && <small className="sdlc-form-hint">با تأیید این مرحله، کل فرایند تأیید و تغییرات تسک در develop ادغام می‌شوند.</small>}
              </label>
            )}
          </div>
        );
      })}
      <h4>تخصیص نقش به عضو در این پروژه</h4>
      {members.length === 0 && <p className="sdlc-form-hint">برای تخصیص بازبین، از زبانهٔ «اعضا و نقش‌ها» عضو اضافه کنید.</p>}
      {catalog.map(role => (
        <label className="sdlc-form-group" key={role.id}>
          <span>{label(role.id)}</span>
          <select value={assignments[role.id] || ''} onChange={event => assign(role.id, event.target.value)}>
            <option value="">انتخاب عضو</option>
            {members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
          </select>
        </label>
      ))}
    </section>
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
      <h2>اعضا و نقش‌ها</h2>
      <form className="sdlc-form-row" onSubmit={create}>
        <label className="sdlc-form-group">نام عضو
          <input value={name} onChange={event => setName(event.target.value)} maxLength={80} required />
        </label>
        <button className="sdlc-btn sdlc-btn-primary" disabled={busy || !name.trim()}>افزودن عضو</button>
      </form>
      {error && <p className="sdlc-error" role="alert">{error}</p>}
      {issued && (
        <label className="sdlc-form-group">کلید بازبینی {issued.name} · همین حالا آن را بردارید
          <input readOnly dir="ltr" value={issued.token} onFocus={event => event.target.select()} />
        </label>
      )}
      <h3>اعضا</h3>
      <ul>{members.map(member => <li key={member.id}>{member.name}</li>)}</ul>
      <h3>نقش‌ها</h3>
      <ul>{catalog.map(role => <li key={role.id}>{stageLabel(role.id, t, catalog)}</li>)}</ul>
    </section>
  );
}

export function ReviewQueue({ token, onToken, onMember, projects, catalog, t, onOpen, revision }) {
  const [draft, setDraft] = useState('');
  const [queue, setQueue] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    if (!token) return;
    let active = true;
    async function refresh() {
      try {
        const result = await reviewRequest('reviews', { headers: reviewerHeaders(token) });
        if (!active) return;
        setQueue({ ...result, token });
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
    const timer = setInterval(refresh, 5000);
    return () => { active = false; clearInterval(timer); };
  }, [token, onMember, revision]);

  const currentQueue = token && queue?.token === token ? queue : null;
  const byProject = new Map();
  for (const task of currentQueue?.tasks || []) {
    if (!byProject.has(task.project_id)) byProject.set(task.project_id, []);
    byProject.get(task.project_id).push(task);
  }

  return (
    <section className="sdlc-interventions">
      <h2>بازبینی‌های من</h2>
      {currentQueue ? (
        <>
          <div className="sdlc-form-row">
            <strong>{currentQueue.member.name}</strong>
            <button type="button" className="sdlc-btn sdlc-btn-secondary" onClick={() => onToken('')}>خروج از داشبورد بازبینی</button>
          </div>
          {byProject.size === 0 && <p>بازبینی در انتظار ندارید.</p>}
          {[...byProject].map(([projectId, tasks]) => (
            <section key={projectId}>
              <h3>{projects.find(project => project.id === projectId)?.name || projectId}</h3>
              <div className="sdlc-interventions-list">
                {tasks.map(task => (
                  <article key={task.review.id} className="sdlc-intervention-card">
                    <h4>{task.title || task.id}</h4>
                    <p>مرحلهٔ {stageLabel(task.review.stage, t, catalog)} · نقش {stageLabel(task.review.role, t, catalog)}</p>
                    {task.review.final && <span className="sdlc-badge">تأیید کل فرایند</span>}
                    <button type="button" className="sdlc-btn sdlc-btn-secondary"
                      onClick={() => onOpen({ base_task: { task_id: task.id } })}>مشاهدهٔ تسک</button>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </>
      ) : token && !error ? (
        <p role="status">در حال دریافت بازبینی‌ها…</p>
      ) : (
        <form className="sdlc-form-row" onSubmit={event => { event.preventDefault(); onToken(draft.trim()); setDraft(''); }}>
          <label className="sdlc-form-group">کلید بازبینی
            <input type="password" dir="ltr" value={draft} onChange={event => setDraft(event.target.value)} required />
          </label>
          <button className="sdlc-btn sdlc-btn-primary" disabled={!draft.trim()}>نمایش بازبینی‌های من</button>
        </form>
      )}
      {error && <p className="sdlc-error" role="alert">{error}</p>}
    </section>
  );
}

export function StageReviewDecision({ taskId, review, member, members, catalog, t, token, onDecision }) {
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
      <span className="sdlc-badge">
        بازبین {stageLabel(review.stage, t, catalog)} · {stageLabel(review.role, t, catalog)}
        {' · '}{members.find(row => row.id === review.member_id)?.name ||
          (member?.id === review.member_id ? member.name : 'عضو تعیین‌شده')}
      </span>
      {review.decision === 'pending' && member?.id === review.member_id && (
        <>
          <label className="sdlc-form-group">توضیح برای درخواست اصلاح
            <textarea value={feedback} onChange={event => setFeedback(event.target.value)} maxLength={4000} rows={3} />
          </label>
          <div className="sdlc-form-row">
            <button type="button" className="sdlc-btn sdlc-btn-primary" disabled={busy} onClick={() => decide('approve')}>
              {review.final ? 'تأیید کل فرایند' : 'تأیید و ادامه'}
            </button>
            <button type="button" className="sdlc-btn sdlc-btn-secondary" disabled={busy || !feedback.trim()}
              onClick={() => decide('revise')}>درخواست اصلاح</button>
          </div>
        </>
      )}
      {error && <p className="sdlc-error" role="alert">{error}</p>}
    </section>
  );
}
