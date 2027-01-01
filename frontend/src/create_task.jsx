
import VoiceInput from './voice_input.jsx';
import VoiceCall from './voice_call.jsx';
import Skeleton from './skeleton.jsx';
import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertTriangle, Archive, ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronDown, ClipboardCheck, Clock, Copy, Cpu, Folder,
  History, Link2, MessageCircle, Plus, RefreshCw, Send, Sparkles, Ticket, X,
} from 'lucide-react';
import { useTranslation } from './translation_context';
import { taskDiscoveryApi } from './create_task.js';
import { isSuperAdmin, isTeamAdmin, loadSession } from './auth.js';
import { stageLabel } from './sdlc_automation.js';
import ConversationInspector from './conversation_inspector.jsx';
import { DEFAULT_STAGE_CATALOG, projectCatalog, enabledStages, canSplitTask } from './workflow_stages.js';
import PrioritySelect from './priority_select.jsx';
import JiraProjectPicker from './jira_project_picker.jsx';
import { ModalShell } from './ui.jsx';

const STEPS = ['project', 'jira', 'runner', 'chat', 'review'];
const STEP_LABEL = {
  project: 'create_task_step_project',
  jira: 'create_task_step_jira',
  runner: 'create_task_step_runner',
  chat: 'create_task_step_chat',
  review: 'create_task_step_review',
};

function StepBar({ step, t, steps }) {
  const index = steps.indexOf(step);
  return <ol className="create-task-steps" aria-label={t('create_task_steps')}>
    {steps.map((item, position) => <li key={item} className={position < index ? 'done' : position === index ? 'active' : ''}>
      <span>{position + 1}</span>{t(STEP_LABEL[item])}
    </li>)}
  </ol>;
}

async function copyToClipboard(content) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(content);
    return;
  }
  const textarea = document.createElement('textarea');
  textarea.value = content;
  textarea.style.cssText = 'position:fixed;opacity:0';
  document.body.append(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  textarea.remove();
  if (!ok) throw new Error('Copy failed');
}

function ChatMessage({ role, content, author, t }) {
  const [expanded, setExpanded] = useState(false);
  const [canExpand, setCanExpand] = useState(false);
  const [copied, setCopied] = useState(false);
  const textRef = useRef(null);
  const copiedTimer = useRef(null);

  useEffect(() => {
    const node = textRef.current;
    if (!node || expanded) return undefined;
    const measure = () => setCanExpand(node.scrollHeight > node.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [content, expanded]);

  useEffect(() => () => window.clearTimeout(copiedTimer.current), []);

  async function copyMessage() {
    try {
      await copyToClipboard(content);
      setCopied(true);
      window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  const copyLabel = t('main_copy_message_named').replace('{0}', author);
  return <article className={role}>
    <div className="create-task-chat-head">
      <b>{author}</b>
      <button type="button" className="create-task-chat-copy" onClick={copyMessage}
        aria-label={copied ? t('main_copied') : copyLabel} title={copied ? t('main_copied') : copyLabel}>
        {copied ? t('main_copied') : <Copy size={13} aria-hidden="true" />}
      </button>
    </div>
    <p ref={textRef} dir="auto" className={expanded ? '' : 'clamped'}>{content}</p>
    {canExpand && <button type="button" className="create-task-chat-toggle" aria-expanded={expanded}
      onClick={() => setExpanded(value => !value)}>
      {expanded ? t('create_task_show_less') : t('create_task_show_more')}
    </button>}
  </article>;
}

function normalizeJiraAuthMode(mode) {
  if (mode === 'basic') return 'basic';
  if (mode === 'cookie' || mode === 'session') return 'cookie';
  return 'token';
}

const DISCOVERY_STATUS_LABEL = {
  jira_pending: 'discovery_status_jira_pending',
  runner_pending: 'discovery_status_runner_pending',
  chat_ready: 'discovery_status_chat_ready',
  reviewing: 'discovery_status_reviewing',
};

function formatHistoryTime(value, direction) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(direction === 'rtl' ? 'fa-IR-u-nu-latn' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

export default function CreateTaskPage({ onCreated }) {
  const { t, direction } = useTranslation();
  const authSession = loadSession();
  const canCreateProject = !authSession || (isTeamAdmin(authSession) && !isSuperAdmin(authSession));
  const ForwardArrow = direction === 'rtl' ? ArrowLeft : ArrowRight;
  const BackArrow = direction === 'rtl' ? ArrowRight : ArrowLeft;
  const [step, setStep] = useState('project');
  const [projects, setProjects] = useState([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [projectId, setProjectId] = useState('');
  const [sources, setSources] = useState([]);
  const [sourcesLoading, setSourcesLoading] = useState(false);
  const [selectedSources, setSelectedSources] = useState([]);
  const [priority, setPriority] = useState('medium');
  const [history, setHistory] = useState([]);
  const [jiraPending, setJiraPending] = useState(true);
  const [historyPending, setHistoryPending] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyRevision, setHistoryRevision] = useState(0);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archivedHistory, setArchivedHistory] = useState([]);
  const [archivePending, setArchivePending] = useState(false);
  const [archiveError, setArchiveError] = useState('');
  const historyPanelId = useId();
  const [session, setSession] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [jira, setJira] = useState({ url: '', auth_mode: 'token', username: '', secret: '' });
  const [jiraStatus, setJiraStatus] = useState(null);
  const [jiraConnectionOpen, setJiraConnectionOpen] = useState(null);
  const jiraPanelId = useId();
  const jiraToggleRef = useRef(null);
  const [jiraMode, setJiraMode] = useState('');
  const [jiraRelevant, setJiraRelevant] = useState('');
  const [issueQuery, setIssueQuery] = useState('');
  const [issues, setIssues] = useState([]);
  const [issuesSearched, setIssuesSearched] = useState(false);
  const [issuesLoading, setIssuesLoading] = useState(false);
  const [newRequest, setNewRequest] = useState('');
  const [selectedJiraProject, setSelectedJiraProject] = useState(null);
  const targetProject = selectedJiraProject?.key || '';
  const [issueTypes, setIssueTypes] = useState([]);
  const [issueTypesLoading, setIssueTypesLoading] = useState(false);
  const [issueType, setIssueType] = useState('');

  const [catalogWarning, setCatalogWarning] = useState("");
  const [combos, setCombos] = useState([]);
  const [combosLoading, setCombosLoading] = useState(false);
  const [comboId, setComboId] = useState('');
  const [dictating, setDictating] = useState(false);
  const [calling, setCalling] = useState(false);
  const composer = useRef(null);
  const [message, setMessage] = useState('');
  const [pendingMessage, setPendingMessage] = useState('');
  const chatRef = useRef(null);
  const [splitTask, setSplitTask] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftText, setDraftText] = useState('');
  const [done, setDone] = useState(false);
  const [jiraPromptTarget, setJiraPromptTarget] = useState('description');
  const [createJiraAtApprove, setCreateJiraAtApprove] = useState(false);
  const [reviewJiraProject, setReviewJiraProject] = useState(null);
  const [reviewIssueTypes, setReviewIssueTypes] = useState([]);
  const [reviewIssueTypesLoading, setReviewIssueTypesLoading] = useState(false);
  const [reviewIssueType, setReviewIssueType] = useState('');

  const selectedProject = projects.find(project => project.id === projectId);
  const splitAllowed = canSplitTask(selectedProject);
  const stageCatalog = projectCatalog(DEFAULT_STAGE_CATALOG, selectedProject);
  const canCreate = selectedProject?.can_create_task !== false;
  const selectedCombo = combos.find(combo => combo.id === comboId);
  const availableSources = sources.filter(source => source.available !== false);
  const allSourcesSelected = availableSources.length > 0 && availableSources.every(source => selectedSources.includes(source.id));
  const jiraSavedMode = jiraStatus ? normalizeJiraAuthMode(jiraStatus.auth_mode) : '';
  const jiraConnected = Boolean(jiraStatus?.connected && jiraSavedMode === jira.auth_mode);
  const jiraConnectionExpanded = jiraConnectionOpen ?? !jiraConnected;
  const jiraSavedSecret = jiraConnected && (jira.auth_mode === 'basic' ? Boolean(jiraStatus?.password_saved) : jira.auth_mode === 'cookie' ? Boolean(jiraStatus?.cookie_saved) : Boolean(jiraStatus?.token_saved));

  useEffect(() => {
    let cancelled = false;
    setLoadingProjects(true);
    taskDiscoveryApi.projects()
      .then(rows => { if (!cancelled) setProjects(rows); })
      .catch(err => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoadingProjects(false); });
    let changed = false;
    function connectionChanged({detail}) {
      changed = true;
      const mode = normalizeJiraAuthMode(detail.auth_mode);
      setJiraStatus(detail);
      setJira({url: detail.url || '', username: detail.username || '', secret: '', auth_mode: mode});
      setJiraConnectionOpen(!detail.connected);
      setIssues([]);
      setIssuesSearched(false);
      setSelectedJiraProject(null);
      setIssueTypes([]);
      setIssueType('');
      setError('');
      setJiraPending(false);
    }
    window.addEventListener('taskloom-jira-changed', connectionChanged);
    taskDiscoveryApi.jiraStatus()
      .then(status => {
        if (cancelled || changed) return;
        const mode = normalizeJiraAuthMode(status?.auth_mode);
        setJiraStatus(status);
        setJira(current => ({
          ...current,
          url: status?.url || current.url,
          username: mode === 'basic' ? (status?.username || '') : current.username,
          auth_mode: mode,
        }));
      })
      .catch(() => {}).finally(() => { if (!cancelled) setJiraPending(false); });
    return () => { cancelled = true; window.removeEventListener('taskloom-jira-changed', connectionChanged); };
  }, []);

  useEffect(() => {
    if (step !== 'jira' || jiraRelevant !== 'yes') return undefined;
    let cancelled = false;
    taskDiscoveryApi.jiraStatus(true)
      .then(status => {
        if (cancelled) return;
        const mode = normalizeJiraAuthMode(status?.auth_mode);
        setJiraStatus(status);
        setJira(current => ({
          ...current,
          url: status?.url || current.url,
          username: mode === 'basic' ? (status?.username || '') : current.username,
          auth_mode: mode,
        }));
        setJiraConnectionOpen(!status?.connected);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [step, jiraRelevant]);

  useEffect(() => {
    if (step !== 'runner' || combos.length) return;
    setCombosLoading(true);
    taskDiscoveryApi.combos()
      .then(data => {
        const rows = data?.combos || [];
        setCatalogWarning(data?.notes?.find(note => note.startsWith("AIFA:")) || "");
        const isChatModel = combo => !/^aifa-(?:asr|stt|tts|esr|text-to-image|edit-image|embed)(?:-|$)/i.test(combo.model || '');
        const choices = rows.map(combo => isChatModel(combo) ? combo : { ...combo, available: false });
        setCombos(choices);
        const preferred = choices.find(combo => combo.available);
        setComboId(current => choices.some(combo => combo.id === current && combo.available)
          ? current : preferred?.id || '');
      })
      .catch(err => setError(err.message))
      .finally(() => setCombosLoading(false));
  }, [step, combos.length]);

  useEffect(() => {
    if (step !== 'jira' || jiraMode !== 'existing' || !jiraConnected) return;
    if (issues.length || issuesLoading) return;
    searchIssues();
  }, [step, jiraMode, jiraConnected]);

  useEffect(() => {
    if (step !== 'jira' || jiraMode !== 'new' || !targetProject) { setIssueTypesLoading(false); setIssueTypes([]); return undefined; }
    let cancelled = false;
    setIssueTypesLoading(true);
    taskDiscoveryApi.jiraIssueTypes(targetProject)
      .then(rows => {
        if (cancelled) return;
        const list = Array.isArray(rows) ? rows.filter(item => item?.name) : [];
        setIssueTypes(list);
        setIssueType(current => {
          if (current && list.some(item => item.name === current)) return current;
          const preferred = list.find(item => !item.subtask && item.name.toLowerCase() === 'task');
          return (preferred || list.find(item => !item.subtask) || list[0])?.name || '';
        });
      })
      .catch(err => {
        if (cancelled) return;
        setIssueTypes([]);
        setError(err.message);
      })
      .finally(() => { if (!cancelled) setIssueTypesLoading(false); });
    return () => { cancelled = true; };
  }, [step, jiraMode, targetProject]);

  useEffect(() => {
    const node = chatRef.current;
    if (node && step === 'chat') node.scrollTop = node.scrollHeight;
  }, [step, session?.messages?.length, pendingMessage, busy]);

  const reviewJiraTarget = reviewJiraProject?.key || '';

  useEffect(() => {
    if (step !== 'review' || !createJiraAtApprove || !reviewJiraTarget) {
      setReviewIssueTypesLoading(false);
      setReviewIssueTypes([]);
      return undefined;
    }
    let cancelled = false;
    setReviewIssueTypesLoading(true);
    taskDiscoveryApi.jiraIssueTypes(reviewJiraTarget)
      .then(rows => {
        if (cancelled) return;
        const list = Array.isArray(rows) ? rows.filter(item => item?.name) : [];
        setReviewIssueTypes(list);
        setReviewIssueType(current => {
          if (current && list.some(item => item.name === current)) return current;
          const preferred = list.find(item => !item.subtask && item.name.toLowerCase() === 'task');
          return (preferred || list.find(item => !item.subtask) || list[0])?.name || '';
        });
      })
      .catch(err => {
        if (cancelled) return;
        setReviewIssueTypes([]);
        setError(err.message);
      })
      .finally(() => { if (!cancelled) setReviewIssueTypesLoading(false); });
    return () => { cancelled = true; };
  }, [step, createJiraAtApprove, reviewJiraTarget]);


  useEffect(() => {
    resizeComposer(composer.current);
  }, [message, step]);
  useEffect(() => {
    if (!projectId) { setSourcesLoading(false); setSources([]); setSelectedSources([]); return undefined; }
    let cancelled = false;
    const fallback = () => (projects.find(project => project.id === projectId)?.workflow?.stages || [])
      .map(id => ({ id, kind: 'documentation', available: true }));
    setSourcesLoading(true);
    taskDiscoveryApi.projectSources(projectId)
      .then(data => {
        if (cancelled) return;
        const list = Array.isArray(data?.sources) ? data.sources : [];
        setSources(list);
        setSelectedSources(list.filter(source => source.available !== false).map(source => source.id));
      })
      .catch(() => {
        if (cancelled) return;
        const list = fallback();
        setSources(list);
        setSelectedSources(list.map(source => source.id));
      })
      .finally(() => { if (!cancelled) setSourcesLoading(false); });
    return () => { cancelled = true; };
  }, [projectId, projects]);

  function toggleSource(id) {
    setSelectedSources(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  }

  function toggleAllSources() {
    setSelectedSources(allSourcesSelected ? [] : availableSources.map(source => source.id));
  }

  function chooseTargetProject(project) {
    if (project?.key === targetProject) return;
    setSelectedJiraProject(project);
    setIssueTypes([]);
    setIssueType('');
    setError('');
  }

  function markJiraModeDisconnected(mode) {
    setJiraStatus(current => (
      current && normalizeJiraAuthMode(current.auth_mode) === mode
        ? { ...current, connected: false, token_saved: false, password_saved: false, cookie_saved: false, account: '' }
        : current
    ));
  }

  function chooseJiraAuthMode(mode) {
    setError('');
    setJira(current => ({ ...current, auth_mode: mode, secret: '' }));
  }

  async function connectJira(event) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const status = await taskDiscoveryApi.connectJira({
        url: jira.url,
        auth_mode: jira.auth_mode,
        username: jira.auth_mode === 'basic' ? jira.username : '',
        secret: jira.secret,
      });
      const mode = normalizeJiraAuthMode(status?.auth_mode);
      setJiraStatus(status);
      setIssues([]);
      setIssuesSearched(false);
      setJira(current => ({
        ...current,
        auth_mode: mode,
        secret: '',
        username: mode === 'basic' ? (status?.username || current.username) : current.username,
      }));
      chooseTargetProject(null);
      setJiraConnectionOpen(false);
      jiraToggleRef.current?.focus();
    } catch (err) {
      setError(err.message);
      markJiraModeDisconnected(jira.auth_mode);
    } finally { setBusy(false); }
  }

  async function startSession() {
    if (!projectId) return;
    setBusy(true); setError('');
    try {
      setSplitTask(false);
      const created = await taskDiscoveryApi.createSession({ project_id: projectId, priority, knowledge_sources: selectedSources });
      setSession(canCreate ? created : await taskDiscoveryApi.skipJira(created.id));
      setStep(canCreate ? 'jira' : 'runner');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function searchIssues(event) {
    event?.preventDefault();
    setIssuesLoading(true); setError(''); setIssuesSearched(false);
    try {
      const data = await taskDiscoveryApi.jiraIssues(issueQuery);
      setIssues(data?.items || []);
      setIssuesSearched(true);
    } catch (err) { setError(err.message); }
    finally { setIssuesLoading(false); }
  }

  async function chooseIssue(issue) {
    setBusy(true); setError('');
    try {
      setSession(await taskDiscoveryApi.selectJiraIssue(session.id, issue.key));
      setStep('runner');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function continueWithoutIssue() {
    if (!newRequest.trim()) return;
    setBusy(true); setError('');
    try {
      setSession(await taskDiscoveryApi.useNewJiraIssue(session.id, {
        request: newRequest.trim(),
        project_key: targetProject,
        issue_type: issueType || 'Task',
      }));
      setStep('runner');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function skipJiraStep() {
    setBusy(true); setError('');
    try {
      setSession(await taskDiscoveryApi.skipJira(session.id));
      setStep('runner');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  function chooseJiraRelevant(value) {
    setJiraRelevant(value);
    if (value === 'no') skipJiraStep();
  }

  useEffect(() => {
    setHistory([]);
    setHistoryPending(Boolean(projectId && step === 'project'));
    if (!projectId || step !== 'project') return;
    let active = true;
    taskDiscoveryApi.history(projectId)
      .then(rows => { if (active) setHistory(rows); })
      .catch(err => { if (active) setError(err.message); }).finally(() => { if (active) setHistoryPending(false); });
    return () => { active = false; };
  }, [projectId, step, historyRevision]);

  useEffect(() => {
    if (!archiveOpen) return;
    let active = true;
    taskDiscoveryApi.history(projectId, true)
      .then(rows => { if (active) setArchivedHistory(rows); })
      .catch(err => { if (active) setArchiveError(err.message); })
      .finally(() => { if (active) setArchivePending(false); });
    return () => { active = false; };
  }, [archiveOpen, projectId]);

  function openArchive() {
    setArchivedHistory([]);
    setArchiveError('');
    setArchivePending(true);
    setArchiveOpen(true);
  }

  async function changeArchive(id, archived) {
    const reportError = archived ? setError : setArchiveError;
    setBusy(true);
    reportError('');
    try {
      await taskDiscoveryApi.setArchived(id, archived);
      if (!archived) setArchivedHistory(rows => rows.filter(row => row.id !== id));
      setHistoryRevision(value => value + 1);
    } catch (err) {
      reportError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function resumeDraft(id) {
    setBusy(true);
    setError('');
    try {
      const draft = await taskDiscoveryApi.session(id);
      const next = {jira_pending: 'jira', runner_pending: 'runner', chat_ready: 'chat', reviewing: 'review'}[draft.status];
      if (!next || draft.project_id !== projectId) throw Error(t('create_task_err_load_session'));
      setSplitTask(false);
      setSession(draft);
      setMessage('');
      setDraftTitle(draft.draft?.title || '');
      setDraftText(draft.draft?.final_text || '');
      setPriority(draft.priority);
      setStep(!canCreate && ['jira', 'review'].includes(next) ? 'runner' : next);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function continueWithRunner() {
    if (!selectedCombo) return;
    setBusy(true); setError('');
    try {
      let updated = await taskDiscoveryApi.selectRunner(session.id, {
        runner: selectedCombo.runtime,
        provider: selectedCombo.provider,
        model: selectedCombo.model,
        ...(selectedCombo.codex_profile && {codex_profile: selectedCombo.codex_profile}),
      });
      setSession(updated);
      setStep('chat');
      if (!(updated.messages || []).some(item => item.role === 'assistant')) {
        updated = await taskDiscoveryApi.startChat(session.id);
        setSession(updated);
      }
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  function sendMessage(event) {
    event.preventDefault();
    const text = message.trim();
    if (!text || busy || dictating) return;
    setMessage('');
    return postMessage(text);
  }

  async function postMessage(text, fromCall = false) {
    setBusy(true); setError('');
    setPendingMessage(text);
    try {
      const updated = await taskDiscoveryApi.chat(session.id, text);
      setSession(updated);
      const last = updated.messages?.at(-1);
      return last?.role === 'assistant' ? last.content : '';
    } catch (err) {
      setError(err.message);
      if (fromCall) setMessage(current => [current, text].filter(Boolean).join(' '));
      else setMessage(text);
      return null;
    } finally {
      setPendingMessage('');
      setBusy(false);
    }
  }

  function resizeComposer(node) {
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, 240)}px`;
  }

  function handleMessageChange(event) {
    const node = event.target;
    setMessage(node.value);
    resizeComposer(node);
  }

  function handleMessageKeyDown(event) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    sendMessage(event);
  }

  async function generateFinal() {
    setBusy(true); setError('');
    try {
      const updated = await taskDiscoveryApi.finalize(session.id);
      setSession(updated);
      setDraftTitle(updated.draft?.title || '');
      setDraftText(updated.draft?.final_text || '');
      setStep('review');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function approve() {
    if (!draftTitle.trim() || !draftText.trim()) return;
    setBusy(true); setError('');
    try {
      await taskDiscoveryApi.updateDraft(session.id, { title: draftTitle.trim(), final_text: draftText.trim() });
      const options = { split_task: splitAllowed && splitTask };
      if (session?.jira_mode === 'existing' || session?.jira_mode === 'new') {
        options.jira_prompt_target = jiraPromptTarget;
      }
      if (session?.jira_mode === 'skip' && createJiraAtApprove) {
        options.create_jira_issue = true;
        options.jira_project_key = reviewJiraTarget;
        options.jira_issue_type = reviewIssueType;
      }
      const updated = await taskDiscoveryApi.approve(session.id, options);
      setSession(updated);
      setDone(true);
      setStep('review');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  const stages = enabledStages(selectedProject);
  const canGoBack = ['jira', 'runner', 'chat', 'review'].includes(step) && !done;
  const noProjects = step === 'project' && !loadingProjects && projects.length === 0;
  const [showInspector,setShowInspector] = useState(()=>window.innerWidth>900);
  const chatLayout = step === 'chat' && !done;

  return <main className={`create-task-page${chatLayout ? ' create-task-page-chat' : ''}`}>
    <header className="page-hero">
      <div className="page-hero-main">
        <div className="page-hero-meta">
          <span className="page-hero-kicker">{t('create_task_kicker')}</span>
          <span className="page-hero-pill"><Plus size={12} aria-hidden="true" />{t('create_task')}</span>
        </div>
        <h1>{t('create_task')}</h1>
        <p>{t('create_task_subtitle')}</p>
      </div>
    </header>
    {!done && <StepBar steps={canCreate ? STEPS : ['project', 'runner', 'chat']} step={step} t={t} />}
    {error && <p role="alert" className="create-task-error"><AlertTriangle size={15} /> {error}</p>}
    {done && session ? <section className="create-task-card create-task-done" role="status">
      <CheckCircle2 size={36} />
      <h2>{t('create_task_done')}</h2>
      <p>{t('create_task_done_hint')}</p>
      <p className="create-task-muted">{t('create_task_waits_for_start')}</p>
      <dl>
        {session.jira_issue?.key && <>
        <dt>{t('create_task_jira_issue')}</dt>
        <dd>{session.jira_issue?.url ? <a href={session.jira_issue.url} target="_blank" rel="noreferrer">{session.jira_issue.key}</a> : session.jira_issue?.key}</dd>
        </>}
        <dt>{t('create_task_pipeline_task')}</dt>
        <dd>{session.pipeline_task_id}</dd>
      </dl>
      <button type="button" className="create-task-submit" onClick={() => onCreated?.()}>{t('create_task_open_pipeline')} <ForwardArrow size={15} /></button>
    </section> : noProjects && error ? null : <section className="create-task-card" aria-busy={busy}>
      {noProjects && (
        <div className="create-task-empty-projects" role="status">
          <Folder size={24} aria-hidden="true" />
          <div>
            <strong>{t('create_task_empty_projects_title')}</strong>
            <p>{t(canCreateProject ? 'create_task_no_projects' : 'create_task_no_projects_member')}</p>
          </div>
        </div>
      )}
      {step === 'project' && !noProjects && <>
        {historyPending && <Skeleton />}
        {projectId && <section className="create-task-history" aria-label={t('discovery_recent')}>
          <div className="create-task-history-actions">
            {history.length > 0 && <button type="button" className="create-task-history-head" aria-expanded={historyOpen} aria-controls={historyPanelId}
            onClick={() => setHistoryOpen(open => !open)}>
            <History size={15} aria-hidden="true" />
            <strong>{t('discovery_recent')}</strong>
            <span className="create-task-history-count">{history.length}</span>
            <ChevronDown className="create-task-history-chevron" size={16} aria-hidden="true" />
            </button>}
            <button type="button" className="create-task-archive-button" onClick={openArchive} disabled={busy} aria-haspopup="dialog">
              <Archive size={15} aria-hidden="true" />{t('discovery_archive_list')}
            </button>
          </div>
          {history.length > 0 && <div id={historyPanelId} className="create-task-history-panel" hidden={!historyOpen}>
            <ul className="create-task-history-list">
              {history.map(row => {
                const statusKey = DISCOVERY_STATUS_LABEL[row.status];
                const timeText = formatHistoryTime(row.updated_at, direction);
                return <li key={row.id}>
                  <button type="button" className="create-task-history-card" disabled={busy} onClick={() => resumeDraft(row.id)} title={t('discovery_resume')}>
                    <span className="create-task-history-card-body">
                      <strong>{row.title || t('discovery_resume')}</strong>
                      <span className="create-task-history-meta">
                        {statusKey && <span className={`create-task-history-status status-${row.status}`}>{t(statusKey)}</span>}
                        {timeText && <time className="create-task-history-time" dateTime={row.updated_at}><Clock size={11} aria-hidden="true" />{timeText}</time>}
                      </span>
                    </span>
                    <ForwardArrow className="create-task-history-go" size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className="create-task-archive-button" disabled={busy}
                    onClick={() => changeArchive(row.id, true)}
                    aria-label={t('discovery_archive_named').replace('{0}', row.title || t('discovery_resume'))}>
                    <Archive size={15} aria-hidden="true" />{t('discovery_archive')}
                  </button>
                </li>;
              })}
            </ul>
          </div>}
        </section>}
        {archiveOpen && <ModalShell label={t('discovery_archive_list')} onClose={() => { if (!busy) setArchiveOpen(false); }}>
          <section className="create-task-archive-modal" aria-busy={archivePending || busy}>
            <header>
              <h2>{t('discovery_archive_list')}</h2>
              <button type="button" className="create-task-archive-button" disabled={busy} onClick={() => setArchiveOpen(false)} aria-label={t('close')}>
                <X size={18} aria-hidden="true" />
              </button>
            </header>
            {archiveError && <p role="alert" className="create-task-error">{archiveError}</p>}
            {archivePending ? <Skeleton /> : archivedHistory.length > 0 ?
              <ul className="create-task-history-list">
                {archivedHistory.map(row => <li key={row.id} className="create-task-history-card">
                  <span className="create-task-history-card-body"><strong dir="auto">{row.title || t('discovery_resume')}</strong></span>
                  <button type="button" className="create-task-archive-button" disabled={busy}
                    onClick={() => changeArchive(row.id, false)}
                    aria-label={t('discovery_restore_named').replace('{0}', row.title || t('discovery_resume'))}>
                    {t('discovery_restore')}
                  </button>
                </li>)}
              </ul> : !archiveError && <p className="create-task-muted">{t('discovery_archive_empty')}</p>}
          </section>
        </ModalShell>}
        <h2><Folder size={16} /> {t('create_task_select_project_hint')}</h2>
        <div className="create-task-row">
          <div>
            <label htmlFor="new-task-project">{t('project')}</label>
            {loadingProjects ? <Skeleton variant="field" /> : <select id="new-task-project" value={projectId} disabled={loadingProjects || busy} onChange={event => setProjectId(event.target.value)}>
              <option value="">{t('select_project')}</option>
              {projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select>}
          </div>
          <div>
            <label htmlFor="new-task-priority">{t('create_task_priority')}</label>
            <PrioritySelect id="new-task-priority" value={priority} onChange={setPriority} disabled={busy} />
          </div>
        </div>
        {stages.length > 0 && <div className="create-task-pipeline"><small>{t('create_task_stages')}</small><div className="create-task-pipeline-stages">{stages.map((stage, index) => <span key={stage}>{index > 0 && <i aria-hidden="true"><ArrowRight size={12} /></i>}{stageLabel(stage, t, stageCatalog)}</span>)}</div></div>}
        {projectId && <div className="create-task-sources">
          <div className="create-task-sources-head">
            <small>{t('create_task_knowledge_sources')}</small>
            {availableSources.length > 0 && <button type="button" className="create-task-source-all" onClick={toggleAllSources} aria-pressed={allSourcesSelected}>{allSourcesSelected ? t('create_task_all_sources_selected') : t('create_task_use_all_sources')}</button>}
          </div>
          {sourcesLoading ? <Skeleton variant="cards" /> : availableSources.length === 0 ? <p className="create-task-muted">{t('create_task_no_sources')}</p> : <div className="create-task-source-list">
            {availableSources.map(source => <label key={source.id} className={selectedSources.includes(source.id) ? 'selected' : ''}>
              <input type="checkbox" checked={selectedSources.includes(source.id)} onChange={() => toggleSource(source.id)} />
              <span><b>{stageLabel(source.id, t, stageCatalog)}</b><small dir="ltr">{source.id} · {source.kind === 'documentation' ? 'docs' : 'repository'}</small></span>
            </label>)}
          </div>}
          <p className="create-task-muted">{t('create_task_knowledge_sources_hint')}</p>
        </div>}
        <button type="button" className="create-task-submit" disabled={busy || !projectId || sourcesLoading} onClick={startSession}>{t('create_task_continue')} <ForwardArrow size={15} /></button>
      </>}

      {step === 'jira' && jiraPending && <Skeleton variant="form" />}
      {canCreate && step === 'jira' && !jiraPending && <>
        <h2><Link2 size={16} /> {t('create_task_jira_relevant_question')}</h2>
        <p className="create-task-muted">{t('create_task_jira_relevant_hint')}</p>
        <div className="create-task-modes" role="radiogroup" aria-label={t('create_task_jira_relevant_question')}>
          <label className={jiraRelevant === 'yes' ? 'selected' : ''}><input type="radio" name="jira-relevant" checked={jiraRelevant === 'yes'} disabled={busy} onChange={() => setJiraRelevant('yes')} /> {t('create_task_jira_relevant_yes')}</label>
          <label className={jiraRelevant === 'no' ? 'selected' : ''}><input type="radio" name="jira-relevant" checked={jiraRelevant === 'no'} disabled={busy} onChange={() => chooseJiraRelevant('no')} /> {t('create_task_jira_relevant_no')}</label>
        </div>
        {jiraRelevant === 'no' && <button type="button" className="create-task-submit" disabled={busy} onClick={skipJiraStep}>{t('create_task_continue')} <ForwardArrow size={15} /></button>}
        {jiraRelevant === 'yes' && <>
        <section className="create-task-jira-connection" aria-label={t('create_task_jira_connection')}>
        <button type="button" className="create-task-jira-heading" ref={jiraToggleRef}
          aria-expanded={jiraConnectionExpanded} aria-controls={jiraPanelId}
          onClick={() => setJiraConnectionOpen(!jiraConnectionExpanded)}>
          <Link2 size={16} aria-hidden="true" />
          <strong>{t('create_task_jira_connection')}</strong>
          {jiraConnected && <span className="create-task-jira-connected" role="status">
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>{jiraStatus?.account ? <>{t('create_task_jira_connected').replace('{account}', '')}<bdi>{jiraStatus.account}</bdi></> : t('create_task_jira_saved')}</span>
          </span>}
          <ChevronDown className="create-task-jira-chevron" size={16} aria-hidden="true" />
        </button>
        {!jiraConnected && jiraStatus?.error && <p role="alert" className="create-task-muted">{jiraStatus.error}</p>}
        <div id={jiraPanelId} className="create-task-jira-panel" hidden={!jiraConnectionExpanded}>
        <form className="create-task-jira-form" onSubmit={connectJira}>
          <label htmlFor="jira-url">{t('create_task_jira_url')}</label>
          <input id="jira-url" type="url" readOnly={jiraStatus?.server_managed} value={jira.url} onChange={event => setJira(current => ({ ...current, url: event.target.value }))} placeholder="https://your-domain.atlassian.net" required />
          <div className="create-task-modes" role="radiogroup" aria-label={t('create_task_jira_auth_mode')}>
            <label className={jira.auth_mode === 'token' ? 'selected' : ''}><input type="radio" name="jira-auth-mode" checked={jira.auth_mode === 'token'} onChange={() => chooseJiraAuthMode('token')} /> {t('create_task_jira_auth_token')}</label>
            <label className={jira.auth_mode === 'basic' ? 'selected' : ''}><input type="radio" name="jira-auth-mode" checked={jira.auth_mode === 'basic'} onChange={() => chooseJiraAuthMode('basic')} /> {t('create_task_jira_auth_basic')}</label>
            <label className={jira.auth_mode === 'cookie' ? 'selected' : ''}><input type="radio" name="jira-auth-mode" checked={jira.auth_mode === 'cookie'} onChange={() => chooseJiraAuthMode('cookie')} /> {t('create_task_jira_auth_cookie')}</label>
          </div>
          {jiraStatus?.connected && !jiraConnected && <p className="create-task-muted">{t('create_task_jira_other_mode_connected')}</p>}
          {jira.auth_mode === 'basic' ? <div className="create-task-row">
            <div>
              <label htmlFor="jira-username">{t('create_task_jira_username')}</label>
              <input id="jira-username" type="text" autoComplete="username" value={jira.username} onChange={event => setJira(current => ({ ...current, username: event.target.value }))} />
            </div>
            <div>
              <label htmlFor="jira-secret">{t('create_task_jira_password')}</label>
              <input id="jira-secret" type="password" autoComplete="current-password" value={jira.secret} onChange={event => setJira(current => ({ ...current, secret: event.target.value }))} placeholder={jiraSavedSecret ? t('create_task_jira_password_saved') : ''} />
            </div>
          </div> : jira.auth_mode === 'cookie' ? <>
            <label htmlFor="jira-secret">{t('create_task_jira_cookie')}</label>
            <input id="jira-secret" type="password" dir="ltr" autoComplete="off" value={jira.secret} onChange={event => setJira(current => ({ ...current, secret: event.target.value }))} placeholder={jiraSavedSecret ? t('create_task_jira_cookie_saved') : t('create_task_jira_cookie_placeholder')} />
          </> : <>
            <label htmlFor="jira-secret">{t('create_task_jira_token')}</label>
            <input id="jira-secret" type="password" autoComplete="off" value={jira.secret} onChange={event => setJira(current => ({ ...current, secret: event.target.value }))} placeholder={jiraSavedSecret ? t('create_task_jira_token_saved') : ''} />
          </>}
          {jira.auth_mode === 'basic' && <p className="create-task-muted">{t('create_task_jira_basic_hint')}</p>}
          {jira.auth_mode === 'cookie' && <p className="create-task-muted">{t('create_task_jira_cookie_hint')}</p>}
          <button type="submit" className="create-task-secondary" disabled={busy || !jira.url.trim() || (jira.auth_mode === 'basic' && !jira.username.trim()) || (!jira.secret.trim() && !jiraSavedSecret)}><RefreshCw size={14} /> {t('create_task_jira_test')}</button>
        </form>
        </div>
        </section>

        <h2><Ticket size={16} /> {t('create_task_jira_question')}</h2>
        <div className="create-task-modes" role="radiogroup" aria-label={t('create_task_jira_question')}>
          <label className={jiraMode === 'existing' ? 'selected' : ''}><input type="radio" name="jira-mode" checked={jiraMode === 'existing'} onChange={() => setJiraMode('existing')} /> {t('create_task_jira_yes')}</label>
          <label className={jiraMode === 'new' ? 'selected' : ''}><input type="radio" name="jira-mode" checked={jiraMode === 'new'} onChange={() => setJiraMode('new')} /> {t('create_task_jira_no')}</label>
        </div>

        {jiraMode === 'existing' && <div className="create-task-jira-search">
          <form onSubmit={searchIssues}><input value={issueQuery} onChange={event => setIssueQuery(event.target.value)} placeholder={t('create_task_jira_search_placeholder')} /><button type="submit" disabled={issuesLoading || !jiraConnected}>{issuesLoading ? t('create_task_loading') : t('create_task_jira_search')}</button></form>
          {issuesLoading ? <Skeleton /> : issues.length > 0 && <ul>{issues.map(issue => <li key={issue.id || issue.key}><button type="button" disabled={busy} onClick={() => chooseIssue(issue)}><b>{issue.key}</b><span>{issue.summary}</span><small>{issue.status}</small></button></li>)}</ul>}
          {!issuesLoading && issuesSearched && issues.length === 0 && <p className="create-task-muted">{t('create_task_jira_no_results')}</p>}
          {!jiraConnected && <p className="create-task-muted">{t('create_task_jira_required')}</p>}
        </div>}

        {jiraMode === 'new' && <div className="create-task-new-jira">
          <div className="create-task-row">
            <JiraProjectPicker connection={jiraStatus} disabled={!jiraConnected}
              selected={selectedJiraProject} onChange={chooseTargetProject} />
            <div>
              <label htmlFor="jira-issue-type">{t('create_task_jira_issue_type')}</label>
              {issueTypesLoading && <Skeleton variant="field" />}
              <select hidden={issueTypesLoading} id="jira-issue-type" value={issueType} onChange={event => setIssueType(event.target.value)} disabled={!targetProject || issueTypesLoading || issueTypes.length === 0}>
                {issueTypes.length === 0
                  ? <option value="">{issueTypesLoading ? t('create_task_loading') : t('create_task_jira_issue_type_placeholder')}</option>
                  : issueTypes.map(type => <option key={type.id || type.name} value={type.name}>{type.name}</option>)}
              </select>
            </div>
          </div>
          <label htmlFor="discovery-request">{t('create_task_initial_request')}</label>
          <textarea id="discovery-request" rows={7} value={newRequest} onChange={event => setNewRequest(event.target.value)} placeholder={t('create_task_initial_request_placeholder')} />
          {!jiraConnected && <p className="create-task-muted">{t('create_task_jira_required')}</p>}
          <button type="button" className="create-task-submit" disabled={busy || !newRequest.trim() || !targetProject || !issueType || !jiraConnected} onClick={continueWithoutIssue}>{t('create_task_continue')} <ForwardArrow size={15} /></button>
        </div>}
        </>}
      </>}

      {step === 'runner' && <>
        <h2><Cpu size={16} /> {t('create_task_step_runner')}</h2>
        <p className="create-task-muted">{t('create_task_runner_hint')}</p>
        {catalogWarning && <p role="status">{direction === 'rtl'
          ? (catalogWarning.includes('429') ? 'محدودیت مصرف AIFA (۴۲۹). فقط پروفایل‌های نصب‌شده نمایش داده می‌شوند.' : 'فهرست مدل‌های AIFA در دسترس نیست.')
          : catalogWarning}</p>}
        {combosLoading ? <Skeleton /> : combos.length === 0 ? <p className="create-task-muted">{t('create_task_no_runner')}</p> : <div className="create-task-row">
          <div>
            <label htmlFor="discovery-runner">{t('create_task_runner')}</label>
            <select id="discovery-runner" value={comboId} onChange={event => setComboId(event.target.value)}>
              {combos.map(combo => <option key={combo.id} value={combo.id} disabled={!combo.available}>{combo.label}{combo.available ? '' : ` — ${t('create_task_runner_unavailable')}`}</option>)}
            </select>
          </div>
          <div className="create-task-combo-summary"><small>{t('create_task_combo_runtime')}</small><b>{selectedCombo?.runtime || '—'}</b><small>{t('provider')}</small><b>{selectedCombo?.provider || '—'}</b><small>{t('model')}</small><b>{selectedCombo?.model || '—'}</b></div>
        </div>}
        <button type="button" className="create-task-submit" disabled={busy || !selectedCombo || !selectedCombo.available} onClick={continueWithRunner}>{t('create_task_continue')} <ForwardArrow size={15} /></button>
      </>}

      {step === 'chat' && session && <div className="create-task-workspace" data-inspector={showInspector}>
        <div className="create-task-workspace-main">
        <div className="tl-chat-bar">
          <h2><MessageCircle size={16} /> {t('create_task_analyst')}</h2>
          {selectedCombo?.model && <bdi dir="ltr">{selectedCombo.model}</bdi>}
          <button type="button" className="tl-btn" aria-expanded={showInspector} onClick={()=>setShowInspector(value=>!value)}>{t('ci_title')}</button>
        </div>
        <p className="create-task-muted">{t('create_task_chat_hint')}</p>
        <div className="create-task-context">
          <span>{t('project')}: <b>{session.project_name || projectId}</b></span>
          {(session.knowledge_sources || []).length > 0 && <span>{t('create_task_knowledge_sources')}: <b>{(session.knowledge_sources || []).map(id => stageLabel(id, t, stageCatalog)).join(t('create_task_list_separator'))}</b></span>}
          {session.jira_issue?.key && <span>{t('create_task_jira_issue')}: <b dir="ltr">{session.jira_issue.key}</b></span>}
        </div>
        <div className="create-task-chat" ref={chatRef}>
          {(session.messages || []).map((item, index) => <ChatMessage key={index} role={item.role} content={item.content} author={item.role === 'user' ? t('you') : t('create_task_analyst')} t={t} />)}
          {pendingMessage && <ChatMessage role="user" content={pendingMessage} author={t('you')} t={t} />}
          {busy && <div className="create-task-chat-pending" role="status" aria-live="polite">
            <b>{t('create_task_analyst_thinking')}</b>
            <span className="typing-dots" aria-hidden="true"><i /><i /><i /></span>
          </div>}
        </div>
        <form className="create-task-chat-form" onSubmit={sendMessage}>
          <textarea ref={composer} rows={1} value={message} onChange={handleMessageChange} onKeyDown={handleMessageKeyDown} placeholder={t('create_task_chat_placeholder')} disabled={busy || calling} />
          <VoiceCall key={'call-' + session.id} sessionId={session.id} disabled={busy || dictating}
            onActive={active => { setCalling(active); setDictating(active); }}
            onSend={text => postMessage(text, true)} />
          {!calling && <VoiceInput key={session.id} sessionId={session.id} disabled={busy} onActive={setDictating}
            onText={text => {
              setMessage(current => current + (current && !/\s$/.test(current) ? ' ' : '') + text);
              composer.current?.focus();
            }} />}
          <button type="submit" className="create-task-submit" disabled={busy || dictating || !message.trim()}><Send size={14} /> {t('create_task_send')}</button>
        </form>
        {canCreate && <button type="button" className="create-task-secondary" disabled={busy || dictating || !(session.messages || []).some(item => item.role === 'assistant')} onClick={generateFinal}><Sparkles size={14} /> {busy ? t('create_task_loading') : t('create_task_generate_final')}</button>}
        </div>
        {showInspector && <ConversationInspector session={session} projectId={projectId} selectedCombo={selectedCombo} stageCatalog={stageCatalog} stageLabel={stageLabel} stages={stages} />}
      </div>}

      {canCreate && step === 'review' && <>
        <h2><ClipboardCheck size={16} /> {t('create_task_step_review')}</h2>
        <p className="create-task-muted">{t('create_task_review_hint')}</p>
        <label htmlFor="discovery-title">{t('create_task_final_title')}</label>
        <input id="discovery-title" maxLength={200} value={draftTitle} onChange={event => setDraftTitle(event.target.value)} />
        <label htmlFor="discovery-final-text">{t('create_task_final_text')}</label>
        <textarea id="discovery-final-text" className="create-task-final-text" rows={18} value={draftText} onChange={event => setDraftText(event.target.value)} />
        <label className="task-split-option">
          <input type="checkbox" aria-label={t('split_task_option')} checked={splitAllowed && splitTask} disabled={busy || !splitAllowed} onChange={event => setSplitTask(event.target.checked)} />
          <span className="task-split-option-body">
            <strong>{t('split_task_option_title')}</strong>
            <small>{t(splitAllowed ? 'split_task_option' : 'split_task_requirements')}</small>
          </span>
        </label>
        {(session?.jira_mode === 'existing' || session?.jira_mode === 'new') && <div className="create-task-jira-prompt-target">
          <h2>{t('create_task_jira_prompt_target')}</h2>
          <p className="create-task-muted">{t('create_task_jira_prompt_target_hint')}</p>
          <div className="create-task-modes" role="radiogroup" aria-label={t('create_task_jira_prompt_target')}>
            <label className={jiraPromptTarget === 'description' ? 'selected' : ''}><input type="radio" name="jira-prompt-target" checked={jiraPromptTarget === 'description'} disabled={busy} onChange={() => setJiraPromptTarget('description')} /> {t('create_task_jira_prompt_target_description')}</label>
            <label className={jiraPromptTarget === 'comment' ? 'selected' : ''}><input type="radio" name="jira-prompt-target" checked={jiraPromptTarget === 'comment'} disabled={busy} onChange={() => setJiraPromptTarget('comment')} /> {t('create_task_jira_prompt_target_comment')}</label>
          </div>
        </div>}
        {session?.jira_mode === 'skip' && jiraConnected && <div className="create-task-approve-jira">
          <label className="task-split-option">
            <input type="checkbox" aria-label={t('create_task_create_jira_on_approve')} checked={createJiraAtApprove} disabled={busy} onChange={event => setCreateJiraAtApprove(event.target.checked)} />
            <span className="task-split-option-body">
              <strong>{t('create_task_create_jira_on_approve')}</strong>
              <small>{t('create_task_create_jira_on_approve_hint')}</small>
            </span>
          </label>
          {createJiraAtApprove && <div className="create-task-new-jira">
            <div className="create-task-row">
              <JiraProjectPicker connection={jiraStatus} disabled={busy}
                selected={reviewJiraProject} onChange={setReviewJiraProject} />
              <div>
                <label htmlFor="review-jira-issue-type">{t('create_task_jira_issue_type')}</label>
                {reviewIssueTypesLoading && <Skeleton variant="field" />}
                <select hidden={reviewIssueTypesLoading} id="review-jira-issue-type" value={reviewIssueType} onChange={event => setReviewIssueType(event.target.value)} disabled={!reviewJiraTarget || reviewIssueTypesLoading || reviewIssueTypes.length === 0}>
                  {reviewIssueTypes.length === 0
                    ? <option value="">{reviewIssueTypesLoading ? t('create_task_loading') : t('create_task_jira_issue_type_placeholder')}</option>
                    : reviewIssueTypes.map(type => <option key={type.id || type.name} value={type.name}>{type.name}</option>)}
                </select>
              </div>
            </div>
            {!reviewJiraTarget && <p className="create-task-muted">{t('create_task_jira_project_required')}</p>}
          </div>}
        </div>}
        <button type="button" className="create-task-submit" disabled={busy || !draftTitle.trim() || draftText.trim().length < 10 || (session?.jira_mode === 'skip' && createJiraAtApprove && (!reviewJiraTarget || !reviewIssueType))} onClick={approve}>
          {busy ? t('create_task_approving') : t('create_task_approve')}
        </button>
      </>}

      {canGoBack && <button type="button" className="create-task-back" disabled={busy || dictating} onClick={() => setStep(step === 'review' ? 'chat' : step === 'chat' ? 'runner' : step === 'runner' && canCreate ? 'jira' : 'project')}><BackArrow size={13} /> {t('create_task_back')}</button>}
    </section>}
  </main>;
}
