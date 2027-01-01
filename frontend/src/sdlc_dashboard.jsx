import { Tabs } from '@radix-ui/themes';
import AgentChanges from './agent_changes.jsx';
import Skeleton from './skeleton.jsx';
import { usePreparation, RunInput } from './preparation_console.jsx';
import {useLive} from './use_live.jsx';
import React, { useState, useEffect, useRef } from 'react';
import { 
  BarChart3, ClipboardList, Trash2, Flag, RefreshCw, Users, Play, Pause, Check, CheckCircle, XCircle,
  Clock, AlertCircle, FileCode, GitBranch, GitCommit, GitPullRequest, MessageCircle, Eye, EyeOff,
  ChevronRight, ChevronDown, Filter, Gauge, Search, Download, Upload, Settings, Plus, X, Square, Send, ArrowRight
} from 'lucide-react';
import { canSendBack, stageLabel } from './sdlc_automation.js';
import ProjectBuilder from './project_builder.jsx';
import AIProviderConfig, { TaskStageModel } from './ai_provider_config.jsx';
import { UiTag } from './ui_tag';
import { ModalShell, confirmDialog, InfoHint } from './ui.jsx';
import PrioritySelect from './priority_select.jsx';
import { AutonomyFields, MetricsPanel, RiskBadge, Timeline } from './sdlc_automation.jsx';
import { withAutonomyDefaults, approvalMode } from './sdlc_automation.js';
import { GitPanel } from './release_management.jsx';
import { storedAdminHeaders } from './releases.js';
import { useTranslation } from './translation_context';
import { t, tf, getDirection, formatNumber } from "./i18n";
import { authHeaders, canAccessProject, hasAnyPermission, hasPermission, isSuperAdmin, isTeamAdmin } from './auth.js';
import RuntimeStatus from './runtime_status.jsx';
import { GitHubConnection, GitLabConnection, GitLabProjectPicker, useGitHubConnection, useGitLabConnection } from './gitlab.jsx';
import AgentSettingsFields from './agent_settings_fields.jsx';
import { loadSharedStages } from './workflow_stages.jsx';
import { workflowFlow } from './workflow_flow.js';
import WorkflowFlow from './workflow_flow.jsx';
import SDLCPipelineView from './sdlc_pipeline_view.jsx';
import StageRuns from './stage_runs.jsx';
import StageRail from './stage_rail.jsx';
import { useToast } from './ui_kit.jsx';
import { ProjectStageReviews, ReviewDirectory, ReviewQueue, StageReviewDecision } from './stage_reviews.jsx';
import { DEFAULT_STAGE_CATALOG, FIXED_STAGES, enabledStages, canSplitTask, needsFinalPolicy, toggleDraftStage, addProjectStage, moveProjectStage, projectCatalog, selectedStageAgent, PIPELINE_COLUMNS, pipelineColumn, pipelineRows, pipelineStages, pipelineStatus, pipelineTaskStage } from './workflow_stages.js';

const API = import.meta.env.VITE_API_URL || '';

// Parse a JSON response and turn HTTP errors into exceptions carrying the server's message
async function readJsonOrThrow(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || data.message || `HTTP ${response.status}`);
  return data;
}

const DEFAULT_REPOSITORY = { mode: 'none', provider: 'github', url: '', name: '', local_path: '', default_branch: 'main', private: true, github_token: '', token_saved: false, clear_token: false, gitlab_url: 'https://gp.devpod.ir', gitlab_project_id: null, prepare_on_save: false, install_on_prepare: false, start_after_prepare: false };

function blankProject(catalog) {
  const defaults = catalog.filter(row => row.builtin && !row.archived);
  return {
    id: '', name: '', description: '', enabled: true, sdlc_enabled: true,
    repository_strategy: 'multi_repository',
    monorepo: { repository: { ...DEFAULT_REPOSITORY }, workspace_root: '', worktrees_root: '', stages: {} },
    workflow: {
      stages: defaults.map(row => row.id), sequential: true, allow_parallel: false,
      max_revision_attempts: 3, require_analysis_approval: false, require_final_human_approval: false,
    },
    agents: Object.fromEntries(defaults.map(row => [row.id, selectedStageAgent(row)])),
    ai_settings: {
      default_provider: 'ollama', default_model: '', stage_providers: {},
      ollama_endpoint: 'http://localhost:11434', codex_endpoint: '', claude_endpoint: '',
    },
  };
}

function StageComments({ task, busy, label, fa, stages, submit }) {
  const comments = task.stage_comments || [];
  async function send(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const body = data.get('body').trim();
    if (body && await submit({ stage: data.get('stage'), body, jira: data.has('jira') })) form.reset();
  }
  return <section className="sdlc-detail-section task-discussion">
    <h4>{fa ? 'گزارش و دیدگاه بخش‌ها' : 'Stage reports and comments'}</h4>
    {comments.map((comment, index) => <article key={index} className="sdlc-agent-result-card">
      <strong>{label(comment.stage)} · {comment.automatic ? (fa ? 'گزارش خودکار' : 'Automatic report') : comment.author}</strong>
      <small> · {new Date(comment.created_at).toLocaleString(fa ? 'fa-IR' : 'en')} {comment.jira && '· Jira'}</small>
      <p dir="auto" className="sdlc-detail-text">{comment.body}</p>
    </article>)}
    {stages.length > 0 && <form onSubmit={send} className="sdlc-form-group">
      <select name="stage" aria-label={fa ? 'بخش' : 'Stage'} disabled={busy}>
        {stages.map(stage => <option key={stage} value={stage}>{label(stage)}</option>)}
      </select>
      <textarea name="body" dir="auto" required maxLength={8000} disabled={busy}
        placeholder={fa ? 'در این بخش چه کاری انجام شد؟' : 'What did this stage accomplish?'} />
      {task.jira_issue_key && <label className="stage-comment-jira">
        <input type="checkbox" name="jira" disabled={busy} />
        <span>{fa ? 'دیدگاه در جیرا هم ثبت شود' : 'Also post to Jira'}</span>
        <bdi dir="ltr">{task.jira_issue_key}</bdi>
      </label>}
      <button className="sdlc-btn sdlc-btn-primary" disabled={busy}><Send size={15} />{fa ? 'ثبت دیدگاه' : 'Add comment'}</button>
    </form>}
  </section>;
}

export default function SDLCDashboard({session, refreshSession, initialProject = '', initialTab = '', focusTask = '', onFocusTaskDone}) {
  const { t, direction, language } = useTranslation();
  const toast = useToast();
  const superAdmin = isSuperAdmin(session);
  const teamAdmin = isTeamAdmin(session) && !superAdmin;


  
  // SDLC stage configuration - will be translated dynamically
  const getSdlcStages = () => [
    { id: 'created', label: t('stage_created'), color: 'bg-gray-200', icon: FileCode },
    { id: 'analyzing', label: t('stage_analyzing'), color: 'bg-blue-100', icon: MessageCircle },
    { id: 'human_review', label: t('stage_human_review'), color: 'bg-yellow-100', icon: Eye },
    { id: 'analysis_approved', label: t('stage_analysis_approved'), color: 'bg-green-100', icon: CheckCircle },
    { id: 'backend_running', label: t('stage_backend_running'), color: 'bg-purple-100', icon: FileCode },
    { id: 'n8n_running', label: t('stage_n8n_running'), color: 'bg-indigo-100', icon: GitBranch },
    { id: 'frontend_running', label: t('stage_frontend_running'), color: 'bg-pink-100', icon: FileCode },
    { id: 'testing', label: t('stage_testing'), color: 'bg-orange-100', icon: AlertCircle },
    { id: 'human_qa', label: t('stage_human_qa'), color: 'bg-yellow-100', icon: Eye },
    { id: 'revision', label: t('stage_revision'), color: 'bg-red-100', icon: RefreshCw },
    { id: 'pending_approval', label: t('stage_pending_approval'), color: 'bg-yellow-200', icon: Eye },
    { id: 'stage_completed', label: t('cell_complete'), color: 'bg-green-100', icon: CheckCircle },
    { id: 'done', label: t('stage_done'), color: 'bg-green-200', icon: CheckCircle },
    { id: 'failed', label: t('stage_failed'), color: 'bg-red-200', icon: XCircle },
    { id: 'blocked', label: t('stage_blocked'), color: 'bg-gray-300', icon: Pause }
  ];
  
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [sharedCatalog, setStageCatalog] = useState(DEFAULT_STAGE_CATALOG);
  const [stageCatalogError, setStageCatalogError] = useState('');
  const [reviewMembers, setReviewMembers] = useState([]);
  const [reviewMembersError, setReviewMembersError] = useState('');
  const [reviewToken, setReviewToken] = useState(() => sessionStorage.getItem('taskloom.reviewerToken') || '');
  const [reviewMember, setReviewMember] = useState(null);
  const [reviewRevision, setReviewRevision] = useState(0);
  const [pendingInterventions, setPendingInterventions] = useState([]);
  const [stageOwners, setStageOwners] = useState([]);
  const [submittingInterventionId, setSubmittingInterventionId] = useState('');
  const [interventionErrors, setInterventionErrors] = useState({});
  const [detailPending, setDetailPending] = useState(false);
  const detailRequest = useRef(0);
  const [membersPending, setMembersPending] = useState(false);
  const [catalogPending, setCatalogPending] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [projectNotice, setProjectNotice] = useState('');
  const [activeTab, setActiveTab] = useState(initialTab || 'pipeline');
  useEffect(() => {
    if (initialProject) setSelectedProject(initialProject);
    if (initialTab) setActiveTab(initialTab);
  }, [initialProject, initialTab]);

  // Per-stage visible task (by task id) in the pipeline view; index is derived so polling/filtering cannot make it jump.
  const [stageCursor, setStageCursor] = useState({});
  // "Report a problem" box in the task dialog (M3-A): the human's opinion that goes back to the analyst.
  const [problemText, setProblemText] = useState(null); // null = closed
  const [pendingAction, setPendingAction] = useState(null);
  const [taskError, setTaskError] = useState('');
  const [gitNotice, setGitNotice] = useState('');
  const [gitRepoPath, setGitRepoPath] = useState('');
  const [selectedProject, setSelectedProject] = useState(initialProject || '');
  const statusDefinitions = getSdlcStages();
  const stageCatalog = projectCatalog(sharedCatalog, projects.find(row => row.id === selectedProject));
  const sdlcStages = pipelineStages(statusDefinitions, projects, selectedProject, stageCatalog, tasks);
  const hasSession = Boolean(session?.token);
  const canManageProjects = !hasSession || teamAdmin;
  const adminTeams = (session?.memberships || []).filter(m => m.membership_role === 'team_admin' && m.is_active !== false);
  const [creationTeam, setCreationTeam] = useState('');
  const manages = id => !hasSession || (teamAdmin && session.team_admin_projects?.includes(id));
  const canViewAllProjects = !hasSession || superAdmin;
  const canAccessProjectById = projectId => !hasSession || canAccessProject(session, projectId);
  // Roles & Members can bind a stage to explicit owners (an assignment scoped to one stage).
  // When a stage has owners, only they may act on it; the server enforces the same rule.
  const stageOwnerRows = (projectId, stageId, permission) => (Array.isArray(stageOwners) ? stageOwners : [])
    .filter(owner => owner.project_id === projectId && owner.stage_id === stageId
      && (!permission || (owner.permissions || []).includes(permission)));
  const stageExplicitOwners = (projectId, stageId) => Array.from(new Map(
    stageOwnerRows(projectId, stageId, null).map(owner => [owner.user_id, owner])
  ).values());
  const canActOnStage = (projectId, stageId, permission) => {
    if (!hasSession) return true;
    if (projectId && stageId) {
      const owners = stageOwnerRows(projectId, stageId, permission);
      if (owners.length > 0) return owners.some(owner => owner.user_id === session.user?.id);
    }
    return hasPermission(session, permission, { projectId, stageId });
  };
  const canTransitionTask = (projectId, stageId) => canActOnStage(projectId, stageId, 'sdlc.transition_tasks');
  const visibleProjects = (Array.isArray(projects) ? projects : []).filter(project =>
    canViewAllProjects || canAccessProject(session, project.id)
  );
  const taskProjects = visibleProjects.filter(project => project.enabled && project.sdlc_enabled
    && (!hasSession || project.can_create_task) && enabledStages(project).length > 0);
  const canCreateTask = taskProjects.length > 0;
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedStage, setSelectedStage] = useState('');
  const [taskSort,setTaskSort] = useState('');
  const filterKey = 'taskloom.filters.' + JSON.stringify([session?.user?.id, (session?.memberships || []).filter(m=>m.is_active!==false).map(m=>m.team_id).sort(), selectedProject]);
  function savedFilters() {
    try { return JSON.parse(localStorage.getItem(filterKey)) } catch { return null }
  }
  const [saved,setSaved] = useState(savedFilters);
  useEffect(()=>setSaved(savedFilters()),[filterKey]);
  function saveFilters() {
    const next = {selectedStatus, selectedStage, searchQuery, taskSort};
    try {
      localStorage.setItem(filterKey,JSON.stringify(next));
      setSaved(next);
      toast.success(t('view_saved'));
    } catch { toast.error(t('view_error')) }
  }
  function applyFilters() {
    if (!saved || !Object.values(saved).every(value=>typeof value==='string')) return;
    setSelectedStatus(saved.selectedStatus||'');
    setSelectedStage(saved.selectedStage||'');
    setSearchQuery(saved.searchQuery||'');
    setTaskSort(saved.taskSort||'');
  }
  const [searchQuery, setSearchQuery] = useState('');
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [savingProject, setSavingProject] = useState(false);
  const preparation = usePreparation();
  const preparedStages = useRef(new Map());
  const preparationKey = (project, stage) => {
    const agent = project.agents[stage];
    const repo = agent.repository || {};
    return JSON.stringify([project.id, stage, repo.mode, repo.url, repo.default_branch, repo.local_path,
      agent.project_path, agent.setup_command, repo.start_after_prepare, agent.run_command]);
  };
  const prepareManually = (project, stage, start) => {
    const key = preparationKey(project, stage);
    const operation = preparation.track(project.id, stage, start);
    preparedStages.current.set(key, operation);
    operation.catch(() => preparedStages.current.delete(key));
    return operation;
  };
  const [projectSaveStatus, setProjectSaveStatus] = useState('');
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [creatingTask, setCreatingTask] = useState(false);
  const [newProject, setNewProject] = useState(() => blankProject(DEFAULT_STAGE_CATALOG));
  const [newTask, setNewTask] = useState({
    title: '',
    description: '',
    project_id: '',
    priority: 'medium',
    tags: []
  });
  const [isEditingProject, setIsEditingProject] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState('');
  const [aiOnlyEdit, setAiOnlyEdit] = useState(false);
  const [projectFormStep, setProjectFormStep] = useState(1);
  const gitlab = useGitLabConnection(showProjectForm && projectFormStep === 3);
  const github = useGitHubConnection(showProjectForm && projectFormStep === 3);
  const [activeAgentTab, setActiveAgentTab] = useState('analysis');
  const loadStageCatalog = async () => {
    try {
      const definitions = await loadSharedStages();
      setStageCatalog(definitions);
      setStageCatalogError('');
    } catch { setStageCatalogError(t('sdlc_load_stages_failed')); }
    setCatalogPending(false);
  };
  useEffect(() => { loadStageCatalog(); }, []);
  useEffect(() => {
    if (!canManageProjects) {
      setReviewMembers([]);
      setReviewMembersError('');
      return undefined;
    }
    if (activeTab !== 'review-members' && activeTab !== 'reviews' && !showProjectForm) return;
    let active = true;
    setMembersPending(true);
    fetch(`${API}/api/sdlc/review-members`, { headers: authHeaders() }).then(readJsonOrThrow).then(members => {
      if (active) {
        setReviewMembers(members);
        setReviewMembersError('');
      }
    }).catch(err => { if (active) setReviewMembersError(err.message); }).finally(() => { if (active) setMembersPending(false); });
    return () => { active = false; };
  }, [activeTab, showProjectForm, canManageProjects]);
  useEffect(() => { if (showProjectForm && projectFormStep === 2) loadStageCatalog(); }, [showProjectForm, projectFormStep]);
  useEffect(() => {
    if (!newProject.workflow.stages.includes(activeAgentTab)) setActiveAgentTab(newProject.workflow.stages[0] || 'analysis');
  }, [newProject.workflow.stages, activeAgentTab]);
  const [removedStages, setRemovedStages] = useState([]);
  const draftCatalog = projectCatalog(sharedCatalog, newProject);
  const activeStages = enabledStages(newProject);
  const reviewNodes = workflowFlow(newProject.workflow, newProject.agents).nodes.filter(node => node.kind === 'review');
  if (needsFinalPolicy(newProject) && !reviewNodes.some(node => node.id === 'final-review')) {
    reviewNodes.push({ id: 'final-review', mode: approvalMode(newProject.workflow, 'final') });
  }
  const incompleteReview = reviewNodes.find(node => node.stage && (!node.role || !newProject.workflow.review_role_members?.[node.role]));

  function toggleWorkflowStage(stage) {
    const draft = toggleDraftStage(newProject, removedStages, stage);
    setRemovedStages(draft.removed);
    setNewProject(draft.project);
  }
  const [selectedTask, setSelectedTask] = useState(null);
  function changeReviewToken(token) {
    setReviewToken(token);
    setReviewMember(null);
    if (token) sessionStorage.setItem('taskloom.reviewerToken', token);
    else sessionStorage.removeItem('taskloom.reviewerToken');
  }

  function updateReviewedTask(task) {
    setSelectedTask(current => current?.base_task.task_id === task.base_task.task_id ? task : current);
    setReviewRevision(current => current + 1);
    loadSDLCData({ quiet: true });
  }
  // The polling interval is created once, so it reads the open task through a ref.
  const selectedTaskIdRef = useRef(null);
  const pollingRef = useRef(false);
  useEffect(() => { selectedTaskIdRef.current = selectedTask?.base_task?.task_id ?? null; }, [selectedTask]);
  const [githubCredentials, setGithubCredentials] = useState({});
  const [agentGithubDialogs, setAgentGithubDialogs] = useState({});
  useEffect(() => {
    setGithubCredentials({});
    setAgentGithubDialogs({});
  }, [selectedTask?.project_config_id]);

  // Load SDLC data
  useEffect(() => {
    loadSDLCData();
  }, [selectedProject]);

  useLive('sdlc projects stage-output', async changes => {
    if (changes.size === 1 && changes.has('stage-output')) {
      const id = selectedTaskIdRef.current;
      if (!id) return;
      const response = await fetch(API + '/api/sdlc/tasks/' + id, {headers: authHeaders()});
      if (response.ok) {
        const fresh = await response.json();
        setSelectedTask(current => current?.base_task.task_id === id ? fresh : current);
      }
      return;
    }
    await loadSDLCData({ quiet: true, includeProjects: changes.size !== 1 || !changes.has('sdlc') });
  });

  async function loadSDLCData({ quiet = false, includeProjects = true } = {}) {
    if (quiet && pollingRef.current) return;
    if (quiet) pollingRef.current = true;
    try {
      if (!quiet) setLoading(true);
      
      // Load tasks with filters
      let tasksUrl = `${API}/api/sdlc/tasks`;
      const params = [];
      if (selectedProject) params.push(`project=${encodeURIComponent(selectedProject)}`);
      if (params.length > 0) {
        tasksUrl += '?' + params.join('&');
      }
      
      const tasksResponse = await fetch(tasksUrl, { headers: authHeaders() });
      if (!tasksResponse.ok) throw new Error(t('sdlc_error_loading_tasks'));
      const tasksData = await tasksResponse.json();
      
      // Load projects
      let projectsData;
      if (includeProjects) {
        const projectsResponse = await fetch(`${API}/api/task-discovery/projects`, { headers: authHeaders() });
        if (!projectsResponse.ok) throw new Error(t('sdlc_error_loading_projects'));
        projectsData = await projectsResponse.json();
      }
      
      // Load pending interventions
      const interventionsResponse = await fetch(`${API}/api/sdlc/human-inbox/pending`, { headers: authHeaders() });
      if (interventionsResponse.ok) {
        const interventionsData = await interventionsResponse.json();
        setPendingInterventions(interventionsData);
      }
      if (hasSession) {
        const ownersResponse = await fetch(`${API}/api/sdlc/stage-owners`, { headers: authHeaders() });
        if (ownersResponse.ok) {
          const ownersData = await ownersResponse.json();
          if (Array.isArray(ownersData)) setStageOwners(ownersData);
        }
      }
      
      setTasks(tasksData);
      if (includeProjects) setProjects(projectsData);
      if (!quiet) setError('');

      // Keep the open task detail (status, results, live agent output) current
      const openTaskId = selectedTaskIdRef.current;
      if (openTaskId) {
        const detailResponse = await fetch(`${API}/api/sdlc/tasks/${openTaskId}`, { headers: authHeaders() });
        if (detailResponse.ok) {
          const fresh = await detailResponse.json();
          setSelectedTask(current => (current && current.base_task.task_id === openTaskId ? fresh : current));
        } else if ([401, 403, 404].includes(detailResponse.status)) {
          setSelectedTask(current => current?.base_task?.task_id === openTaskId ? null : current);
        }
      }
    } catch (err) {
      if (!quiet) setError(err.message);
      console.error('Error loading SDLC data:', err);
    } finally {
      if (!quiet) setLoading(false);
      if (quiet) pollingRef.current = false;
    }
  }
  
  // Filter tasks based on search query
  // Ensure tasks is an array
  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const orphanedReviews = safeTasks.filter(task =>
    task.sdlc_status === 'human_review' &&
    !pendingInterventions.some(item => item.task_id === task.base_task?.task_id) &&
    task.human_interventions?.some(item => item.status === 'responded') &&
    task.transition_reason?.startsWith('Human answered ')
  );
  
  const searchedTasks = safeTasks.filter(task => {
    if (!searchQuery) return true;
    
    const query = searchQuery.toLowerCase();
    return (
      task.base_task?.task_id?.toLowerCase().includes(query) ||
      task.base_task?.session_name?.toLowerCase().includes(query) ||
      task.base_task?.summary?.toLowerCase().includes(query) ||
      task.project_config_id?.toLowerCase().includes(query)
    );
  });
  
  // Calculate statistics
  const stats = {
    total: safeTasks.length,
    active: safeTasks.filter(t => ['analyzing', 'backend_running', 'n8n_running', 'frontend_running', 'testing', 'stage_running'].includes(t.sdlc_status)).length,
    pendingHuman: safeTasks.filter(t => ['human_review', 'human_qa', 'pending_approval'].includes(t.sdlc_status)).length,
    completed: safeTasks.filter(t => t.sdlc_status === 'done').length,
    failed: safeTasks.filter(t => t.sdlc_status === 'failed').length,
    revisions: safeTasks.reduce((sum, task) => sum + (task.revision_count || 0), 0)
  };
  
  const rows = pipelineRows(visibleProjects, selectedProject, safeTasks);
  const filteredTasks = searchedTasks.filter(task =>
    (!selectedStatus || pipelineColumn(task) === selectedStatus) &&
    (!selectedStage || pipelineTaskStage(task, projects) === selectedStage)
  );
  if (taskSort==='recent') filteredTasks.sort((a,b)=>Date.parse(b.updated_at)-Date.parse(a.updated_at));
  if (taskSort==='priority') {
    const rank = {critical:4,high:3,medium:2,low:1};
    filteredTasks.sort((a,b)=>(rank[b.priority]||2)-(rank[a.priority]||2));
  }
  const projectsById = new Map(visibleProjects.map(project => [project.id, project]));
  const taskProject = projectsById.get(selectedTask?.project_config_id);
  const projectStageLabel = (task, id) => projectsById.get(task.project_config_id)?.agents?.[id]?.stage_name?.trim()
    || stageLabel(id, t, sharedCatalog);
  const taskCatalog = projectCatalog(sharedCatalog, taskProject);
  const taskLabel = id => id ? stageLabel(id, t, taskCatalog) : '—';
  const taskStages = enabledStages(taskProject);
  const completedStages = new Set(selectedTask?.completed_stages || []);
  const stageRepository = id => taskProject.repository_strategy === 'monorepo'
    ? taskProject.monorepo?.repository : taskProject.agents?.[id]?.repository;
  const monorepoProject = taskProject?.repository_strategy === 'monorepo';
  const managedRepos = (monorepoProject
    ? (taskStages.length ? [[taskStages[0], taskProject.monorepo?.repository]] : [])
    : taskStages.map(id => [id, stageRepository(id)]))
    .filter(([, repo]) => repo?.mode && repo.mode !== 'none');
  const githubStages = implementationStages(taskProject).filter(id => stageRepository(id)?.provider !== 'gitlab');
  const commentStages = Object.keys(selectedTask?.agent_results || {}).filter(stage =>
    stage !== 'analysis_consult' && selectedTask.agent_results[stage]?.status === 'completed'
    && canActOnStage(selectedTask.project_config_id, stage, 'sdlc.view'));
  const hasDiscussion = !!(commentStages.length || selectedTask?.stage_comments?.length);
  const hasRepos = Object.keys(selectedTask?.repos || {}).length > 0;
  const showRepoActions = selectedTask && manages(selectedTask.project_config_id)
    && (githubStages.length > 0 || managedRepos.length > 0 || hasRepos);
  const resultCount = Object.keys(selectedTask?.agent_results || {}).length;
  const faDetail = direction === 'rtl';
  const taskBusy = !!pendingAction && pendingAction.id === selectedTask?.base_task.task_id;
  const mayTransition = selectedTask && canTransitionTask(selectedTask.project_config_id, selectedTask.current_stage);
  const mayStart = mayTransition && !selectedTask.stage_review && !selectedTask.part_push_failed
    && taskStages.includes(selectedTask.current_stage);
  const maySendBack = mayTransition && taskStages.includes('analysis') && canSendBack(selectedTask);
  const destinations = taskStages
    .filter(stage => stage !== selectedTask?.current_stage && !completedStages.has(stage));
  const selectedActiveStage = selectedTask ? (selectedTask.stage_review?.stage || selectedTask.current_stage) : '';
  const selectedStageOwners = selectedTask && hasSession
    ? stageExplicitOwners(selectedTask.project_config_id, selectedActiveStage) : [];
  const selectedStageOwnerNames = Array.from(new Set(
    selectedStageOwners.map(owner => owner.display_name || owner.username || owner.user_id)
  ));
  const currentUserOwnsStage = selectedStageOwners.length === 0
    || selectedStageOwners.some(owner => owner.user_id === session?.user?.id);
  const stageOwnerNotice = selectedStageOwnerNames.length === 0 ? ''
    : currentUserOwnsStage
      ? tf('sdlc_stage_owner_is', selectedStageOwnerNames.join(', '))
      : selectedTask && manages(selectedTask.project_config_id) && selectedTask.sdlc_status === 'pending_approval'
        ? tf('sdlc_stage_owner_final_approval', selectedStageOwnerNames.join(', '))
        : tf('sdlc_stage_owner_only', selectedStageOwnerNames.join(', '));

  // Format date for display
  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat(language === 'fa' ? 'fa-IR-u-nu-latn' : 'en-US', {
      dateStyle: 'short',
      timeStyle: 'short'
    }).format(date);
  };
  
  // Get stage info
  const getStageInfo = (stageId) => {
    const direct = sdlcStages.find(stage => stage.id === stageId) || statusDefinitions.find(stage => stage.id === stageId);
    if (direct) return direct;
    if (typeof stageId === 'string' && stageId.startsWith('stage:')) {
      return { id: stageId, label: taskLabel(stageId.slice(6)), color: 'bg-purple-100', icon: RefreshCw };
    }
    return statusDefinitions.find(stage => stage.id === 'blocked') || sdlcStages[0];
  };
  
  // The dialog may close or switch tasks while a server action is pending.
  async function submitTaskAction(id, action, body, errorKey) {
    if (pendingAction?.id === id) return;
    const pending = { id, action };
    setPendingAction(pending);
    setTaskError('');
    try {
      const updated = await readJsonOrThrow(await fetch(`${API}/api/sdlc/tasks/${encodeURIComponent(id)}/${action}`, {
        method: 'POST',
        headers: authHeaders(action === 'approve' ? storedAdminHeaders() : {'Content-Type': 'application/json'}),
        ...(body && {body: JSON.stringify(body)}),
      }));
      setSelectedTask(current => current?.base_task.task_id === id ? updated : current);
      if (action === 'send-back' && selectedTaskIdRef.current === id) setProblemText(null);
      await loadSDLCData({quiet:true});
      return true;
    } catch (err) {
      const message = errorKey ? tf(errorKey, err.message) : err.message;
      if (selectedTaskIdRef.current === id) setTaskError(message);
      else if (!selectedTask) setError(message);
    } finally {
      setPendingAction(current => current === pending ? null : current);
    }
  }

  const handleTransition = (id, stage) =>
    submitTaskAction(id, 'transition', {task_id: id, stage, force: false});
  const handleApprove = id => submitTaskAction(id, 'approve');
  const handleRetryStage = (task, model_override) => submitTaskAction(task.base_task.task_id, 'transition', {
    task_id: task.base_task.task_id, stage: task.current_stage, force: true, model_override,
  }, 'sdlc_rerun_stage_error');
  const handleSendBack = task => submitTaskAction(task.base_task.task_id, 'send-back',
    {feedback: problemText.trim()}, 'sdlc_refer_to_analysis_error');

  const handleDeleteTask = async task => {
    const id = task.base_task.task_id;
    if (!await confirmDialog(tf('sdlc_delete_task_confirm', task.title || id))) return;
    const pending = { id, action: 'delete' };
    setPendingAction(pending);
    setTaskError('');
    try {
      await readJsonOrThrow(await fetch(`${API}/api/sdlc/tasks/${encodeURIComponent(id)}`, { method: 'DELETE', headers: authHeaders() }));
      setSelectedTask(current => current?.base_task.task_id === id ? null : current);
      await loadSDLCData({quiet:true});
    } catch (err) {
      if (selectedTaskIdRef.current === id) setTaskError(tf('sdlc_delete_task_error', err.message));
    } finally {
      setPendingAction(current => current === pending ? null : current);
    }
  };

  // Handle human intervention response
  const handleInterventionResponse = async (interventionId, response) => {
    if (submittingInterventionId) return;
    setSubmittingInterventionId(interventionId);
    setInterventionErrors(current => ({ ...current, [interventionId]: '' }));
    try {
      const res = await fetch(`${API}/api/sdlc/human-intervention/${interventionId}/respond`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ intervention_id: interventionId, response })
      });
      
      await readJsonOrThrow(res);
      
      await loadSDLCData();
    } catch (err) {
      const message = err.message.includes('Another Taskloom server')
        ? t('sdlc_other_server_sdlc_owner')
        : err.message;
      setInterventionErrors(current => ({ ...current, [interventionId]: message }));
      setError(message);
    } finally {
      setSubmittingInterventionId('');
    }
  };

  const interventionHints = {
    analysis_approval: t('hint_analysis_approval'),
    agent_question: t('hint_agent_question'),
    revision_limit: t('hint_revision_limit'),
    interrupted: t('hint_interrupted'),
  };

  const responseOptionLabels = {
    approve: t('option_approve'),
    stop: t('option_stop'),
    resume: t('option_resume'),
  };
  
  const newTaskProject = taskProjects.find(project => project.id === newTask.project_id);
  const newTaskStages = enabledStages(newTaskProject);
  const splitAllowed = canSplitTask(newTaskProject);
  const newTaskCatalog = projectCatalog(sharedCatalog, newTaskProject);

  // Create new SDLC task
  const handleCreateTask = async () => {
    if (creatingTask) return;
    if (!newTask.title.trim() || !newTaskProject || !newTask.description.trim()) {
      setError(t('sdlc_project_required'));
      return;
    }

    setCreatingTask(true);
    try {
      const response = await fetch(`${API}/api/sdlc/tasks`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          title: newTask.title.trim(),
          description: newTask.description.trim(),
          project_id: newTask.project_id,
          priority: newTask.priority,
          split_task: splitAllowed && Boolean(newTask.split_task),
          tags: newTask.tags
        })
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        if (String(err.detail || '').includes('Another Taskloom server')) {
          throw new Error(t('sdlc_other_server_sdlc_owner_form'));
        }
        throw new Error(err.detail || t('sdlc_error_creating_task'));
      }

      if (selectedProject && selectedProject !== newTask.project_id) setSelectedProject(newTask.project_id);
      else await loadSDLCData();
      setShowTaskForm(false);
      setNewTask({ title: '', description: '', project_id: '', priority: 'medium', tags: [] });
      setError('');
      // Switch to pipeline tab so user sees the new task
      setActiveTab('pipeline');
    } catch (err) {
      setError(err.message);
    } finally {
      setCreatingTask(false);
    }
  };
  
  // Create or update SDLC project
  const handleSaveProject = async () => {
    if (savingProject) return;
    const onlyAi = aiOnlyEdit && isEditingProject;
    setSavingProject(true);
    setProjectSaveStatus(t('sdlc_saving_project'));
    setError('');
    setProjectNotice('');
    try {
      if (onlyAi) {
        const response = await fetch(`${API}/api/sdlc/projects/${encodeURIComponent(editingProjectId)}/ai-settings`, {
          method: 'PUT',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify(newProject.ai_settings || {}),
        });
        const savedSettings = await readJsonOrThrow(response);
        setProjects(current => current.map(project =>
          project.id === editingProjectId ? { ...project, ai_settings: savedSettings } : project
        ));
        setShowProjectForm(false);
        setIsEditingProject(false);
        setEditingProjectId('');
        setAiOnlyEdit(false);
        setProjectFormStep(1);
        setProjectNotice(tf('sdlc_ai_settings_saved', newProject.name || editingProjectId));
        await loadSDLCData({ quiet: true, includeProjects: false });
        return;
      }
      for (const [stage, role] of Object.entries(newProject.workflow.stage_review_roles || {})) {
        if (newProject.agents[stage]?.enabled === false)
          throw Error(tf('sdlc_review_stage_must_be_enabled', stageLabel(stage, t, draftCatalog)));
        if (!newProject.workflow.review_role_members?.[role])
          throw Error(tf('sdlc_reviewer_role_and_member_required', stageLabel(stage, t, draftCatalog)));
      }
      if (newProject.repository_strategy === 'monorepo') {
        const repo = { ...DEFAULT_REPOSITORY, ...(newProject.monorepo?.repository || {}) };
        if (repo.mode !== 'none' && repo.provider === 'gitlab' && (!repo.url || !repo.gitlab_project_id))
          throw Error(tf('sdlc_stage_gitlab_repo_required', t('sdlc_mono_repo_heading')));
      } else {
        for (const [stage, agent] of Object.entries(newProject.agents || {})) {
          const repo = agent.repository;
          if (!agent.enabled || !repo || repo.mode === 'none') continue;
          if (repo.provider === 'gitlab' && (!repo.url || !repo.gitlab_project_id)) throw Error(tf('sdlc_stage_gitlab_repo_required', stage));
          if (repo.prepare_on_save && repo.install_on_prepare && !agent.setup_command?.trim() && !preparedStages.current.has(preparationKey(newProject, stage)))
            throw Error(tf('sdlc_stage_install_command_required', stage));
          if (repo.prepare_on_save && repo.start_after_prepare && !agent.run_command?.trim())
            throw Error(tf('sdlc_stage_run_command_required', stage));
        }
      }
      const url = isEditingProject 
        ? `${API}/api/sdlc/projects/${editingProjectId}`
        : `${API}/api/sdlc/projects`;
      
      const method = isEditingProject ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: authHeaders({ ...storedAdminHeaders(), ...(!editingProjectId && creationTeam ? {'X-Taskloom-Team': creationTeam} : {}) }),
        body: JSON.stringify(newProject)
      });
      
      const saved = await readJsonOrThrow(response);
      // Keep the saved identity if a later clone fails, so retry uses PUT rather than duplicate POST.
      setIsEditingProject(true);
      setEditingProjectId(saved.id);
      if (!isEditingProject && hasSession) {
        await refreshSession();
      }
      setRemovedStages([]);
      setNewProject(saved);
      setProjects(current => [...current.filter(project => project.id !== saved.id), saved]);
      const monorepoRepo = saved.repository_strategy === 'monorepo'
        ? { ...DEFAULT_REPOSITORY, ...(saved.monorepo?.repository || {}) } : null;
      const prepareStages = monorepoRepo
        ? (monorepoRepo.mode !== 'none' && monorepoRepo.prepare_on_save ? [enabledStages(saved)[0]].filter(Boolean) : [])
        : Object.entries(saved.agents || {})
          .filter(([, agent]) => agent.enabled && agent.repository?.mode !== 'none' && agent.repository?.prepare_on_save)
          .map(([stage]) => stage);
      for (const stage of prepareStages) {
        const agent = saved.agents?.[stage] || {};
        const repo = monorepoRepo || agent.repository;
        setProjectSaveStatus(tf('sdlc_project_saved_preparing', stage));
        try {
          const manual = preparedStages.current.get(preparationKey(newProject, stage));
          if (manual) {
            const result = await manual;
            if (result.install_missing && repo.install_on_prepare) throw Error(tf('sdlc_manual_install_missing', stage));
            continue;
          }
          await preparation.track(saved.id, stage, async () => readJsonOrThrow(await fetch(`${API}/api/sdlc/projects/${encodeURIComponent(saved.id)}/agents/${stage}/repository/prepare`, {
            method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ install: !monorepoRepo && !!repo.install_on_prepare, start: !monorepoRepo && !!repo.start_after_prepare }),
          })));
        } catch (err) {
          throw Error(tf('sdlc_project_saved_prepare_failed', stage, err.message));
        }
      }
      
      await loadSDLCData();
      setShowProjectForm(false);
      setIsEditingProject(false);
      setEditingProjectId('');
      setAiOnlyEdit(false);
      setProjectFormStep(1);
      setNewProject(blankProject(sharedCatalog));
      setError('');
    } catch (err) {
      setError(onlyAi ? `${t('sdlc_ai_settings_save_failed')} ${err.message}` : err.message);
    } finally {
      setSavingProject(false);
      setProjectSaveStatus('');
    }
  };

  const closeProjectForm = () => {
    if (savingProject) return;
    setShowProjectForm(false);
    setIsEditingProject(false);
    setEditingProjectId('');
    setProjectFormStep(1);
    setAiOnlyEdit(false);
    setProjectSaveStatus('');
    setError('');
  };

  // Handle edit project
  const handleEditProject = (project, aiOnly = false) => {
    preparedStages.current.clear();
    const onlyAi = aiOnly || !manages(project.id);
    if (!canManageProjects && !canAccessProject(session, project.id)) {
      setError(t('sdlc_no_project_access'));
      return;
    }
    setProjectSaveStatus('');
    setError('');
    setProjectNotice('');
    // Ensure all required agent fields exist
    const processedAgents = {};
    const agentTypes = [...new Set([...(project.workflow?.stages || []), ...Object.keys(project.agents || {})])];
    
    agentTypes.forEach(agentType => {
      if (project.agents && project.agents[agentType]) {
        const agent = project.agents[agentType];
        processedAgents[agentType] = {
          ...agent,  // keep runner, cli timeout, github_config, ... (the PUT replaces the whole config)
          enabled: agent.enabled ?? true,
          knowledge_path: agent.knowledge_path ?? '',
          project_path: agent.project_path ?? '',
          system_prompt: agent.system_prompt ?? '',
          test_instructions: agent.test_instructions ?? {},
          timeout_seconds: agent.timeout_seconds ?? 300,
          max_retries: agent.max_retries ?? 2,
          repository: { ...DEFAULT_REPOSITORY, ...(agent.repository || {}), github_token: '', clear_token: false },
        };
      } else {
        processedAgents[agentType] = {
          enabled: true,
          knowledge_path: '',
          project_path: '',
          system_prompt: '',
          test_instructions: {},
          timeout_seconds: 300,
          max_retries: 2
        };
      }
    });
    
    setNewProject({
      id: project.id,
      name: project.name,
      description: project.description,
      enabled: project.enabled ?? true,
      sdlc_enabled: project.sdlc_enabled ?? true,
      repository_strategy: project.repository_strategy || 'multi_repository',
      monorepo: {
        repository: { ...DEFAULT_REPOSITORY, ...(project.monorepo?.repository || {}), github_token: '', clear_token: false },
        workspace_root: project.monorepo?.workspace_root || '',
        worktrees_root: project.monorepo?.worktrees_root || '',
        stages: project.monorepo?.stages || {},
      },
      workflow: project.workflow || {
        stages: [...FIXED_STAGES],
        sequential: true,
        allow_parallel: false,
        max_revision_attempts: 3,
        require_analysis_approval: false,
        require_final_human_approval: false
      },
      agents: processedAgents,
      ai_settings: project.ai_settings || {
        default_provider: 'ollama',
        default_model: project.model_settings?.default_model || '',
        stage_providers: {},
        ollama_endpoint: project.model_settings?.ollama_endpoint || 'http://localhost:11434',
        codex_endpoint: '',
        claude_endpoint: ''
      }
    });
    setIsEditingProject(true);
    setEditingProjectId(project.id);
    setAiOnlyEdit(onlyAi);
    setProjectFormStep(onlyAi ? 4 : 1);
    setRemovedStages([]);
    setShowProjectForm(true);
  };

  // Load full task details with agent results
  const handleViewTask = async (task) => {
    const request = ++detailRequest.current;
    setDetailPending(true);
    try {
      const response = await fetch(`${API}/api/sdlc/tasks/${task.base_task.task_id}`, { headers: authHeaders() });
      if (!response.ok) throw new Error(t('sdlc_error_loading_task'));
      const fullTask = await response.json();
      if (request !== detailRequest.current) return;
      setProblemText(null);
      setTaskError('');
      setGitNotice('');
      setSelectedTask(fullTask);
    } catch (err) {
      if (request === detailRequest.current) setError(err.message);
    } finally {
      if (request === detailRequest.current) setDetailPending(false);
    }
  };

  // A notification click asks for one task's detail modal; open it once the task list has loaded.
  // handleViewTask is declared above this effect on purpose (it is a const arrow).
  useEffect(() => {
    if (!focusTask || !Array.isArray(tasks) || tasks.length === 0) return;
    const match = tasks.find(task => task.base_task?.task_id === focusTask);
    if (!match) return;
    handleViewTask(match);
    onFocusTaskDone?.();
  }, [focusTask, tasks]);

  // Handle create task from project
  const handleCreateTaskFromProject = (project) => {
    if (!taskProjects.includes(project)) return;
    setError('');
    setNewTask({
      title: '',
      description: '',
      project_id: project.id,
      priority: 'medium',
      tags: []
    });
    setShowTaskForm(true);
  };

  // Handle delete project
  const handleDeleteProject = async (projectId) => {
    setProjectNotice('');
    let taskCount = 0;
    try {
      taskCount = (await readJsonOrThrow(await fetch(`${API}/api/sdlc/projects/${projectId}/tasks/count`, { headers: authHeaders() }))).count;
    } catch (err) { /* the confirmation still works without the count */ }
    const confirmDelete = await confirmDialog(
      tf('sdlc_delete_project_confirm', projectId) +
      (taskCount ? tf('sdlc_delete_project_tasks_note', taskCount) : '') +
      t('sdlc_delete_project_irreversible')
    );
    if (!confirmDelete) return;

    try {
      const result = await readJsonOrThrow(await fetch(`${API}/api/sdlc/projects/${projectId}`, { method: 'DELETE', headers: authHeaders() }));
      await loadSDLCData();
      setError('');
      setProjectNotice(tf('sdlc_project_deleted_log', projectId, result.deleted_tasks.length));
    } catch (err) {
      setError(tf('sdlc_delete_project_error', err.message));
    }
  };
  
  const projectFilter = (
    <select aria-label={t('project')} value={selectedProject} onChange={event => {
      setSelectedProject(event.target.value);
      setSelectedStage('');
    }}>
      <option value="">{t('all_projects')}</option>
      {visibleProjects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
    </select>
  );

  function renderPipelineGroup(stage) {
    const stageTasks = stage.tasks;
    const { icon: StageIcon } = statusDefinitions.find(item => item.id === ({
      new: 'created', active: 'backend_running', waiting: 'human_review',
      complete: 'stage_completed', failed: 'failed'
    }[stage.key]));
    const foundIndex = stageTasks.findIndex(t => t.base_task.id === stageCursor[stage.id]);
    const currentIndex = foundIndex >= 0 ? foundIndex : 0;
    const currentTask = stageTasks[currentIndex];
    const moveStage = (event, offset) => {
      event.stopPropagation();
      const target = stageTasks[currentIndex + offset];
      if (target) setStageCursor(prev => ({ ...prev, [stage.id]: target.base_task.id }));
    };

    return (
      <div key={stage.id} className={`sdlc-stage-group sdlc-group-${stage.key}`}>
        <div className="sdlc-stage-header">
          <StageIcon size={18} />
          <h3>{t('cell_' + stage.key)}</h3>
          <span className="sdlc-stage-count">
            {formatNumber(stageTasks.length, language)}
          </span>
        </div>

        <div className="sdlc-stage-tasks">
          {[currentTask].map(task => (
              <button type="button" key={task.base_task.id} className="sdlc-pipeline-task" draggable
                onDragStart={event => { event.dataTransfer.setData('text/task-id', task.base_task.task_id); event.dataTransfer.effectAllowed = 'move'; }}
                onClick={() => handleViewTask(task)}>
                <span className="sdlc-task-header">
                  <span className="sdlc-task-id">{task.base_task.task_id}</span>
                  <span className={`sdlc-priority-dot sdlc-priority-${task.priority || 'medium'}`} title={task.priority}></span>
                </span>
                <span className="sdlc-task-title" title={task.title || task.base_task.session_name}>
                  {task.title || task.base_task.session_name}
                </span>
                {task.stage_review && <span className="sdlc-badge">{t('stage_revision')} {projectStageLabel(task, task.stage_review.stage)} · {stageLabel(task.stage_review.role, t, sharedCatalog)}
                </span>}
                <span className="sdlc-task-meta">
                  <span className="sdlc-task-project">{task.project_config_id}</span>
                  {task.current_agent && (
                    <span className="sdlc-task-agent-badge">
                      {projectStageLabel(task, task.current_agent)}
                    </span>
                  )}
                </span>
                <span className="sdlc-task-footer">
                  <span className="sdlc-task-time">{formatDate(task.updated_at)}</span>
                  {task.revision_count > 0 && (
                    <span className="sdlc-task-revisions">
                      <RefreshCw size={10} />
                      {task.revision_count}
                    </span>
                  )}
                </span>
              </button>
          ))}

          {stageTasks.length > 1 && (
            <div className="sdlc-stage-nav">
              <button
                type="button"
                className="sdlc-stage-nav-btn"
                onClick={event => moveStage(event, -1)}
                disabled={currentIndex === 0}
              >{t('previous')}</button>
              <span className="sdlc-stage-nav-pos">
                {formatNumber(currentIndex + 1, language)} / {formatNumber(stageTasks.length, language)}
              </span>
              <button
                type="button"
                className="sdlc-stage-nav-btn"
                onClick={event => moveStage(event, 1)}
                disabled={currentIndex === stageTasks.length - 1}
              >{t('next')}</button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const sdlcTabs = [
    { id: 'pipeline', icon: BarChart3, label: t('pipeline') },
    { id: 'tasks', icon: ClipboardList, label: t('all_tasks') },
    { id: 'interventions', icon: MessageCircle, label: t('human_requests'), badge: pendingInterventions.length + orphanedReviews.length },
    { id: 'reviews', icon: Eye, label: t('stage_reviews_title') },
    ...(!hasSession && canManageProjects ? [{ id: 'review-members', icon: Users, label: t('team_members_and_roles') }] : []),
    { id: 'projects', icon: Settings, label: t('projects') },
    { id: 'metrics', icon: Gauge, label: t('metrics') },
  ];
  const tabRefs = useRef({});
  const handleTabKeyDown = (event, index) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const rtl = direction === 'rtl';
    const step = event.key === 'ArrowRight' ? (rtl ? -1 : 1) : event.key === 'ArrowLeft' ? (rtl ? 1 : -1) : 0;
    const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? sdlcTabs.length - 1
      : (index + step + sdlcTabs.length) % sdlcTabs.length;
    const nextId = sdlcTabs[nextIndex].id;
    setActiveTab(nextId);
    tabRefs.current[nextId]?.focus();
  };

  return (
    <div className="sdlc-dashboard" dir={direction}>
      {!showProjectForm && preparation.panel}
      {/* Header */}
      <header className="page-hero">
        <div className="page-hero-main">
          <div className="page-hero-meta">
            <span className="page-hero-kicker">{t('sdlc_kicker')}</span>
            <span className="page-hero-pill"><BarChart3 size={12} aria-hidden="true" />{t('sdlc_platform')}</span>
          </div>
          <h1>{t('sdlc_platform')}</h1>
          <p>{t('sdlc_complete_cycle')}</p>
        </div>
        <div className="page-heading-actions">
          <RuntimeStatus compact={true} autoRefresh={false} />
          {canCreateTask && (
            <button
              className="sdlc-btn sdlc-btn-primary"
              onClick={() => {
                setError('');
                setNewTask(current => ({...current, project_id: taskProjects.find(p => p.id === selectedProject)?.id || '', split_task:false}));
                setShowTaskForm(true);
              }}
              disabled={loading}
            >
              <Plus size={16} />
              {t('create_new_task')}
            </button>
          )}
        </div>
      </header>
      
      {/* Error display */}
      {error && (
        <div className="sdlc-error" role="alert">
          <AlertCircle size={16} />
          {error}
        </div>
      )}
      {projectNotice && (
        <div className="sdlc-success" role="status">
          <CheckCircle size={16} />
          {projectNotice}
        </div>
      )}
      
      {/* Task creation form modal */}
      {showTaskForm && (
        <ModalShell label={t('create_new_task_dialog')} onClose={() => { setShowTaskForm(false); setError(''); setNewTask({ title:'', description:'', project_id:'', priority:'medium', tags:[] }); }}>
          <div className="sdlc-project-form" style={{width: 'min(560px, 100%)'}}>
            <div className="sdlc-form-header">
              <div>
                <h3>{t('create_new_task_dialog')} <UiTag id="M2" name="NewTask"/></h3>
                <small style={{fontSize:'11px', color:'#899087'}}>{t('task_manual_start_hint')}</small>
              </div>
              <button type="button" className="sdlc-form-close" onClick={() => {
                setShowTaskForm(false);
                setError('');
                setNewTask({ title:'', description:'', project_id:'', priority:'medium', tags:[] });
              }}>
                <X size={20} />
              </button>
            </div>

            <div className="sdlc-form-body">
              {error && (
                <div className="sdlc-error" role="alert" style={{margin: '0 0 4px'}}>
                  <AlertCircle size={14} />
                  {error}
                </div>
              )}

              <div className="sdlc-form-group">
                <label htmlFor="new-task-title">{t('task_title_field')}</label>
                <input
                  id="new-task-title"
                  type="text"
                  value={newTask.title}
                  onChange={(e) => setNewTask({...newTask, title: e.target.value})}
                  placeholder={t('task_title_placeholder')}
                  autoFocus
                />
              </div>

              <div className="sdlc-form-group">
                <label htmlFor="new-task-project">{t('project')} *</label>
                <select
                  id="new-task-project"
                  value={newTask.project_id}
                  onChange={(e) => setNewTask({...newTask, project_id: e.target.value, split_task: false})}
                >
                  <option value="">{t('select_project_placeholder')}</option>
                  {taskProjects.map(project => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sdlc-form-group">
                <label htmlFor="new-task-description">{t('task_description_field')}</label>
                <textarea
                  id="new-task-description"
                  value={newTask.description}
                  onChange={(e) => setNewTask({...newTask, description: e.target.value})}
                  placeholder={t('sdlc_task_description_placeholder')}
                  rows={6}
                />
              </div>

              <div className="sdlc-form-row">
                <div className="sdlc-form-group" style={{flex:1}}>
                  <label htmlFor="new-task-priority">{t('priority_field')}</label>
                  <PrioritySelect
                    id="new-task-priority"
                    value={newTask.priority}
                    onChange={(priority) => setNewTask(current => ({...current, priority}))}
                  />
                </div>
              </div>

              <label className="task-split-option">
                <input type="checkbox" aria-label={t('split_task_option')} disabled={!splitAllowed} checked={splitAllowed && Boolean(newTask.split_task)} onChange={e => setNewTask({...newTask, split_task: e.target.checked})} />
                <span className="task-split-option-body">
                  <strong>{t('split_task_option_title')}</strong>
                  <small>{t(splitAllowed ? 'split_task_option' : 'split_task_requirements')}</small>
                </span>
              </label>
              {newTaskProject && (
                  <div className="sdlc-task-pipeline-preview">
                    <small>{t('execution_stages_in_project')}</small>
                    <div className="sdlc-pipeline-chips">
                      {newTaskStages.map((stage, i) => (
                        <span key={stage} className="sdlc-pipeline-chip">
                          {i > 0 && <span className="sdlc-chip-arrow" aria-hidden="true"><ArrowRight size={12} /></span>}
                          {stageLabel(stage, t, newTaskCatalog)}
                        </span>
                      ))}
                    </div>
                  </div>
              )}
            </div>

            <div className="sdlc-form-actions">
              <button
                className="sdlc-btn sdlc-btn-secondary"
                onClick={() => {
                  setShowTaskForm(false);
                  setError('');
                  setNewTask({ title:'', description:'', project_id:'', priority:'medium', tags:[] });
                }}
              >
                {t('cancel')}
              </button>
              <button
                className="sdlc-btn sdlc-btn-primary"
                onClick={handleCreateTask}
                disabled={creatingTask || !newTask.title.trim() || !newTaskProject || !newTask.description.trim()}
              >
                <Play size={14} />
                {creatingTask ? t('sdlc_creating') : t('task_submit_new')}
              </button>
            </div>
          </div>
        </ModalShell>
      )}
      
      {/* Stats cards */}
      {loading ? <Skeleton variant="cards" count={6} /> : <div className="sdlc-stats-grid">
        <div className="sdlc-stat-card">
          <ClipboardList size={24} />
          <div>
            <span>{t('dashboard_stats_total')}</span>
            <strong>{formatNumber(stats.total, language)}</strong>
          </div>
        </div>
        
        <div className="sdlc-stat-card">
          <Play size={24} />
          <div>
            <span>{t('dashboard_stats_running')}</span>
            <strong>{formatNumber(stats.active, language)}</strong>
          </div>
        </div>
        
        <div className="sdlc-stat-card">
          <Eye size={24} />
          <div>
            <span>{t('needs_approval')}</span>
            <strong>{formatNumber(stats.pendingHuman, language)}</strong>
          </div>
        </div>
        
        <div className="sdlc-stat-card">
          <CheckCircle size={24} />
          <div>
            <span>{t('approval_completed')}</span>
            <strong>{formatNumber(stats.completed, language)}</strong>
          </div>
        </div>
        
        <div className="sdlc-stat-card">
          <XCircle size={24} />
          <div>
            <span>{t('failed_count')}</span>
            <strong>{formatNumber(stats.failed, language)}</strong>
          </div>
        </div>
        
        <div className="sdlc-stat-card">
          <RefreshCw size={24} />
          <div>
            <span>{t('revisions_count')}</span>
            <strong>{formatNumber(stats.revisions, language)}</strong>
          </div>
        </div>
      </div>}
      
      {/* Navigation tabs */}
      <div className="sdlc-tabs" role="tablist" aria-label={t('sdlc_tabs_label')}>
        {sdlcTabs.map((tab, index) => {
          const TabIcon = tab.icon;
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={element => { tabRefs.current[tab.id] = element; }}
              type="button"
              role="tab"
              id={`sdlc-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`sdlc-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              className={`sdlc-tab ${selected ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={event => handleTabKeyDown(event, index)}
            >
              <TabIcon size={16} aria-hidden="true" />
              {tab.label}
              {tab.badge > 0 && <span className="sdlc-badge">{tab.badge}</span>}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`sdlc-panel-${activeTab}`} aria-labelledby={`sdlc-tab-${activeTab}`} tabIndex={0} className="sdlc-tabpanel">
      {/* Filters (tasks tab only) */}
      {activeTab === 'tasks' && (
      <div className="sdlc-filters">
        <div className="sdlc-search">
          <Search size={16} />
          <input 
            type="text" 
            placeholder={t('search_tasks')} 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        
        <div className="sdlc-filter-group">
          {projectFilter}
          
          <select 
            aria-label={t('all_statuses')}
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
          >
            <option value="">{t('all_statuses')}</option>
            {PIPELINE_COLUMNS.map(column => (
              <option key={column} value={column}>{t('cell_' + column)}</option>
            ))}
          </select>
          <select aria-label={t('stage')} value={selectedStage} onChange={e => setSelectedStage(e.target.value)}>
            <option value="">{t('all_stages')}</option>
            {selectedStage && !rows.some(row => row.stage === selectedStage) && (
              <option value={selectedStage}>{stageLabel(selectedStage, t, stageCatalog)}</option>
            )}
            {rows.map(({ stage }) => (
              <option key={stage} value={stage}>{stageLabel(stage, t, stageCatalog)}</option>
            ))}
          </select>
        </div>
      </div>
      )}
      
      {/* Pipeline view */}
      {loading && ['pipeline', 'tasks', 'interventions'].includes(activeTab) && (
        <Skeleton variant={activeTab === 'pipeline' ? 'form' : 'table'} count={5} />
      )}
      {!loading && activeTab === 'pipeline' && (
        <div className="sdlc-pipeline">
          <div className="sdlc-pipeline-header">
            <div>
              <h2>{t('sdlc_pipeline')}</h2>
              <p>{t('pipeline_counts_hint')}</p>
            </div>
            {projectFilter}
          </div>
          <StageRail rows={rows} catalog={stageCatalog} onPick={stage => {setSelectedStage(stage);setSelectedStatus('');setSearchQuery('');setActiveTab('tasks')}} onDropTask={async (taskId, stage) => { const ok = await handleTransition(taskId, stage); if (ok) toast.success(t('dnd_moved')); else toast.error(t('dnd_failed')); }} />
          <SDLCPipelineView rows={rows} catalog={stageCatalog} renderGroup={renderPipelineGroup} />
        </div>
      )}
      
      {/* Tasks list view */}
      {!loading && activeTab === 'tasks' && (
        <div className="sdlc-tasks-list">
          <div className="sdlc-tasks-header">
            <h2>{t('all_sdlc_tasks')}</h2>
            <p>{t('all_tasks_full_details')}</p>
          </div>
          
          <div className="tl-task-tools">
            <select className="tl-btn" aria-label={t('sort_tasks')} value={taskSort} onChange={event=>setTaskSort(event.target.value)}>
              <option value="">{t('sort_default')}</option>
              <option value="recent">{t('sort_recent')}</option>
              <option value="priority">{t('sort_priority')}</option>
            </select>
            {session?.user?.id && <>
              <button type="button" className="tl-btn" onClick={saveFilters}>{t('view_save')}</button>
              {saved && <button type="button" className="tl-btn" onClick={applyFilters}>{t('view_apply')}</button>}
            </>}
          </div>
          {filteredTasks.length === 0 ? (
            <div className="sdlc-empty-list">
              <ClipboardList size={48} />
              <h3>{t('no_tasks')}</h3>
              <p>{t('try_changing_filters')}</p>
            </div>
          ) : (
            <div className="sdlc-tasks-table">
              <table>
                <thead>
                  <tr>
                    <th>{t('table_header_id')}</th>
                    <th>{t('table_header_title')}</th>
                    <th>{t('project')}</th>
                    <th>{t('stage')}</th>
                    <th>{t('priority')}</th>
                    <th>{t('table_header_last_update')}</th>
                    <th>{t('stage_revision')}</th>
                    <th>{t('table_header_actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTasks.map(task => {
                    const stage = getStageInfo(pipelineStatus(task));
                    const StageIcon = stage.icon;
                    const priorityColors = { low:'#6b8d72', medium:'#d97706', high:'#ea580c', critical:'#dc2626' };
                    const priorityLabels = { low:t('low_priority'), medium:t('risk_medium'), high:t('high_priority'), critical:t('critical_priority') };
                    const pri = task.priority || 'medium';

                    return (
                      <tr key={task.base_task.id}>
                        <td><code style={{fontSize:'11px'}}>{task.base_task.task_id}</code></td>
                        <td>
                          <strong>{task.title || task.base_task.session_name}</strong>
                          {task.description && (
                            <p className="sdlc-task-summary">
                              {task.description.substring(0, 80)}{task.description.length > 80 ? '…' : ''}
                            </p>
                          )}
                        </td>
                        <td>{task.project_config_id}</td>
                        <td>
                          <div className="sdlc-stage-badge">
                            <StageIcon size={13} />
                            <span>{projectStageLabel(task, pipelineTaskStage(task, projects))} · {t('cell_' + pipelineColumn(task))}</span>
                          </div>
                        </td>
                        <td>
                          <span style={{fontSize:'11px', fontWeight:600, color: priorityColors[pri]}}>
                            {priorityLabels[pri]}
                          </span>
                        </td>
                        <td style={{fontSize:'11px', color:'#899087'}}>{formatDate(task.updated_at)}</td>
                        <td>
                          {task.revision_count > 0
                            ? <span className="sdlc-revision-count">{task.revision_count}</span>
                            : <span style={{color:'#c5c8c0'}}>—</span>
                          }
                        </td>
                        <td>
                          <button className="sdlc-action-btn" onClick={() => handleViewTask(task)}>{t('sdlc_view')}</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      
      {activeTab === 'reviews' && (
        <ReviewQueue token={reviewToken} onToken={changeReviewToken} onMember={setReviewMember}
          projects={visibleProjects} catalog={stageCatalog} t={t} onOpen={handleViewTask} revision={reviewRevision}
          authenticated={Boolean(session?.token)} />
      )}
      {activeTab === 'review-members' && canManageProjects && (
        <>
          {reviewMembersError && <p className="sdlc-error" role="alert">{reviewMembersError}</p>}
          {membersPending ? <Skeleton /> : <ReviewDirectory members={reviewMembers} catalog={stageCatalog} t={t}
            onCreated={member => setReviewMembers(current => [...current, member])} />}
        </>
      )}

      {/* Human interventions view */}
      {!loading && activeTab === 'interventions' && (
        <div className="sdlc-interventions">
          <div className="sdlc-interventions-header">
            <h2>{t('human_requests')}</h2>
            <p>{t('approvals_needed_to_continue')}</p>
          </div>
          
          {pendingInterventions.length === 0 && orphanedReviews.length === 0 ? (
            <div className="sdlc-empty-list">
              <CheckCircle size={48} />
              <h3>{t('no_pending_approvals')}</h3>
              <p>{t('all_requests_answered')}</p>
            </div>
          ) : (
            <div className="sdlc-interventions-list">
              {orphanedReviews.map(task => (
                <div key={task.base_task.task_id} className="sdlc-intervention-card">
                  <div className="sdlc-intervention-header"><strong>{t('task')}: {task.base_task.task_id}</strong></div>
                  <div className="sdlc-intervention-body">
                    <h4>{t('sdlc_answer_saved_no_rerun')}</h4>
                    <p>{t('sdlc_answer_saved_rerun_hint')} {task.current_stage || 'analysis'} {t('sdlc_rerun_stage_action')}</p>
                    {canTransitionTask(task.project_config_id, task.current_stage) && (
                      <button className="sdlc-btn sdlc-btn-primary" onClick={() => handleRetryStage(task)}>
                        <RefreshCw size={14} /> {t('sdlc_recover_and_rerun_stage')}</button>
                    )}
                  </div>
                </div>
              ))}
              {(Array.isArray(pendingInterventions) ? pendingInterventions : []).map(intervention => (
                <div key={intervention.id} className="sdlc-intervention-card">
                  <div className="sdlc-intervention-header">
                    <div>
                      <strong>{t('task')}: {intervention.task_id}</strong>
                      <span className="sdlc-intervention-agent">
                        {t('from')}: {intervention.requesting_agent}
                      </span>
                    </div>
                    <span className="sdlc-intervention-time">
                      {formatDate(intervention.created_at)}
                    </span>
                  </div>
                  
                  <div className="sdlc-intervention-body">
                    <h4>{intervention.reason}</h4>
                    <p style={{whiteSpace:'pre-wrap'}}>{intervention.description}</p>
                    {interventionHints[intervention.context?.kind] && (
                      <p className="sdlc-intervention-hint">{interventionHints[intervention.context?.kind]}</p>
                    )}

                    {intervention.response_options && intervention.response_options.length > 0 && (
                      <div className="sdlc-response-options">
                        <p>{t('response_options')}:</p>
                        <div className="sdlc-options-grid">
                          {intervention.response_options.map((option, index) => (
                            <button
                              key={index}
                              className="sdlc-option-btn"
                              disabled={!!submittingInterventionId}
                              onClick={() => handleInterventionResponse(intervention.id, option)}
                            >
                              {responseOptionLabels[option] || option}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    <div className="sdlc-custom-response">
                      <textarea
                        placeholder={t('enter_custom_response')}
                        rows={2}
                        id={`response-${intervention.id}`}
                        disabled={submittingInterventionId === intervention.id}
                      />
                      <button
                        className="sdlc-btn sdlc-btn-primary"
                        disabled={!!submittingInterventionId}
                        onClick={() => {
                          const response = document.getElementById(`response-${intervention.id}`).value;
                          if (response.trim()) {
                            handleInterventionResponse(intervention.id, response);
                          }
                        }}
                      >
                        {submittingInterventionId === intervention.id ? t('sdlc_sending') : t('send_response')}
                      </button>
                    </div>
                    {interventionErrors[intervention.id] && <p className="sdlc-error" role="alert">{interventionErrors[intervention.id]}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Task detail modal */}
      {detailPending && (
        <ModalShell label={t('sdlc_task_details')} onClose={() => { detailRequest.current++; setDetailPending(false); }}>
          <div className="sdlc-task-detail-modal"><Skeleton variant="form" /></div>
        </ModalShell>
      )}
      {selectedTask && (
        <ModalShell label={t('sdlc_task_details')} onClose={() => { setSelectedTask(null); }}>
          <div className="sdlc-task-detail-modal" data-ui="M3">
            <div className="sdlc-form-header">
              <div>
                <h3><bdi>{selectedTask.title || selectedTask.base_task.session_name}</bdi> <UiTag id="M3" name="TaskDetail"/></h3>
                <small className="sdlc-detail-subline">
                  <bdi dir="ltr">{selectedTask.base_task.task_id}</bdi> · {taskProject?.name || selectedTask.project_config_id}
                </small>
              </div>
              <button type="button" className="sdlc-form-close" aria-label={t('close')} onClick={() => setSelectedTask(null)}>
                <X size={20} />
              </button>
            </div>

            <div className="task-status-summary" data-state={pipelineColumn(selectedTask)}>
              {(() => {
                const status = getStageInfo(pipelineStatus(selectedTask));
                const StatusIcon = status.icon;
                return (
                  <span className="task-status-pill" role="status">
                    <StatusIcon size={16} aria-hidden="true" />
                    {selectedTask.sdlc_status === 'stage_completed' ? t('awaiting_handoff')
                      : selectedTask.sdlc_status === 'stage_running' ? t('cell_active') : status.label}
                  </span>
                );
              })()}
              <span className="task-status-field">
                {t('stage')} <bdi>{taskLabel(pipelineTaskStage(selectedTask, projects))}</bdi>
              </span>
              {selectedTask.base_task.step && /(_running|analyzing|testing)$/.test(selectedTask.sdlc_status || '') && (
                <span className="task-status-field task-status-step" aria-live="polite">
                  <RefreshCw size={14} aria-hidden="true" />
                  <bdi>{selectedTask.base_task.step}</bdi>
                </span>
              )}
              {selectedTask.priority && (
                <span className="task-status-field" data-priority={selectedTask.priority}>
                  <Flag size={14} aria-hidden="true" />
                  {t('priority')} <strong>{t('priority_' + selectedTask.priority)}</strong>
                </span>
              )}
              {selectedTask.jira_issue_key && (
                <a className="sdlc-jira-link" dir="ltr" href={selectedTask.jira_issue_url || '#'} target="_blank" rel="noreferrer" title={t('create_task_jira_issue')}>
                  {selectedTask.jira_issue_key}
                </a>
              )}
              <UiTag id="M3-A" name="Status"/>
            </div>
            {taskError && <p role="alert" className="sdlc-error">{taskError}</p>}
            <Tabs.Root className="task-detail-tabs" dir={direction} defaultValue="overview" key={selectedTask.base_task.task_id}>
              <Tabs.List aria-label={t('sdlc_task_details')}>
                <Tabs.Trigger value="overview"><ClipboardList size={16}/>{faDetail ? 'نمای کلی' : 'Overview'}</Tabs.Trigger>
                {hasDiscussion && <Tabs.Trigger value="discussion"><MessageCircle size={16}/>{faDetail ? 'دیدگاه‌ها' : 'Comments'}
                  {!!selectedTask.stage_comments?.length && <span className="task-tab-count">{selectedTask.stage_comments.length}</span>}
                </Tabs.Trigger>}
                {resultCount > 0 && <Tabs.Trigger value="results"><FileCode size={16}/>{faDetail ? 'نتایج' : 'Results'}<span className="task-tab-count">{resultCount}</span></Tabs.Trigger>}
                <Tabs.Trigger value="history"><Clock size={16}/>{faDetail ? 'تاریخچه اجرا' : 'Run history'}</Tabs.Trigger>
                {(hasRepos || showRepoActions) && <Tabs.Trigger value="repos"><GitBranch size={16}/>{faDetail ? 'مخزن‌ها' : 'Repositories'}</Tabs.Trigger>}
              </Tabs.List>
              <Tabs.Content value="overview" className="sdlc-form-body" forceMount>
                <section className="task-status-panel" aria-label={t('status')} data-state={pipelineColumn(selectedTask)}>
                  {taskStages.length > 0 && (
                    <ul className="task-stage-list" aria-label={t('workflow_stages_title')}>
                      {taskStages.map((stage, index) => (
                        <li key={stage} aria-current={stage === selectedTask.current_stage ? 'step' : undefined}>
                          {completedStages.has(stage) ? <CheckCircle size={16} aria-label={t('timeline_stage_completed')} />
                            : <span aria-hidden="true">{index + 1}</span>}
                          <bdi>{taskLabel(stage)}</bdi>
                        </li>
                      ))}
                    </ul>
                  )}
                  {mayStart && ['created', 'failed'].includes(selectedTask.sdlc_status) && (
                    <TaskStageModel key={JSON.stringify([selectedTask.base_task.task_id, selectedTask.current_stage, selectedTask.sdlc_status])}
                      task={selectedTask} project={taskProject} label={taskLabel(selectedTask.current_stage)}
                      busy={taskBusy} onStart={handleRetryStage} />
                  )}
                  <div className="task-status-actions" aria-busy={taskBusy}>
                    {selectedTask.sdlc_status === 'stage_completed' &&
                      mayTransition && !selectedTask.stage_review &&
                      destinations.map(stage => (
                        <button disabled={taskBusy} key={stage} type="button" className="sdlc-btn sdlc-btn-primary"
                          onClick={() => handleTransition(selectedTask.base_task.task_id, stage)}>
                          {t('handoff')} {taskLabel(stage)}
                        </button>
                      ))}
                    {manages(selectedTask.project_config_id) && !selectedTask.stage_review && selectedTask.sdlc_status === 'pending_approval' && (
                      <button disabled={taskBusy} type="button" className="sdlc-btn sdlc-btn-primary" onClick={() => handleApprove(selectedTask.base_task.task_id)}>
                        <CheckCircle size={14} /> {t('approve_and_merge')}</button>
                    )}
                    {mayTransition && selectedTask.sdlc_status === 'failed' && selectedTask.split_task && selectedTask.part_push_failed && (
                      <button disabled={taskBusy} type="button" className="sdlc-btn sdlc-btn-primary" onClick={() => handleTransition(selectedTask.base_task.task_id, selectedTask.current_stage)}>
                        <RefreshCw size={14} /> {t('split_task_retry')}
                      </button>
                    )}
                    {maySendBack && problemText === null && (
                      <button disabled={taskBusy} type="button" className="sdlc-btn sdlc-btn-secondary" onClick={() => setProblemText('')}>
                        <MessageCircle size={14} /> {t('sdlc_issue_refer_to_analysis')}</button>
                    )}
                    {mayTransition && selectedTask.sdlc_status === 'failed' && (
                      <button disabled={taskBusy} type="button" className="sdlc-btn task-status-delete" onClick={() => handleDeleteTask(selectedTask)}>
                        <Trash2 size={15} /> {t('sdlc_delete_task')}</button>
                    )}
                  </div>
                  {stageOwnerNotice && <p className="sdlc-intervention-hint sdlc-owner-note" role="note">{stageOwnerNotice}</p>}
                  {selectedTask.base_task.error && (
                    <p role="alert" className="sdlc-error sdlc-run-error"><strong>{t('sdlc_run_error')}:</strong> {String(selectedTask.base_task.error).slice(0, 2000)}</p>
                  )}
                </section>

                {maySendBack && problemText !== null && (
                  <div className="sdlc-send-back" role="group" aria-label={t('sdlc_refer_to_analysis')}>
                    <label htmlFor="sdlc-send-back-text">{t('sdlc_issue_comment_label')}</label>
                    <textarea id="sdlc-send-back-text" className="sdlc-send-back-text" rows={4} dir="auto" autoFocus
                      maxLength={4000} value={problemText} onChange={event => setProblemText(event.target.value)}
                      placeholder={t('sdlc_issue_comment_placeholder')} />
                    <div className="sdlc-send-back-actions">
                      <button type="button" className="sdlc-btn sdlc-btn-primary" disabled={taskBusy || !problemText.trim()}
                        onClick={() => handleSendBack(selectedTask)}>
                        <Send size={14} /> {taskBusy && pendingAction.action === 'send-back' ? t('sdlc_sending') : t('sdlc_send_to_analyst')}
                      </button>
                      <button type="button" className="sdlc-btn sdlc-btn-secondary" disabled={taskBusy} onClick={() => setProblemText(null)}>{t('cancel')}</button>
                      <small>{t('sdlc_reanalysis_approval_note')}</small>
                    </div>
                  </div>
                )}

                {selectedTask.stage_review && (
                  <StageReviewDecision key={selectedTask.stage_review.id} taskId={selectedTask.base_task.task_id}
                    review={selectedTask.stage_review} member={reviewMember} members={reviewMembers} catalog={taskCatalog} roleCatalog={sharedCatalog}
                    token={reviewToken} t={t} onDecision={updateReviewedTask}
                    canDecide={canActOnStage(selectedTask.project_config_id, selectedTask.stage_review.stage,
                      'human_review.respond')} />
                )}

                {selectedTask.description && (
                  <div className="sdlc-detail-section">
                    <h4>{faDetail ? 'شرح تسک' : 'Task description'}<UiTag id="M3-C" name="Description"/></h4>
                    <p className="sdlc-detail-text" dir="auto">{selectedTask.description}</p>
                  </div>
                )}

                <RiskBadge risk={selectedTask.risk} />

                {(selectedTask.transition_reason || selectedTask.revision_count > 0) && (
                  <div className="sdlc-detail-section sdlc-detail-status">
                    {selectedTask.transition_reason && <p><strong>{t('sdlc_transition_reason')}:</strong> {selectedTask.transition_reason}</p>}
                    {selectedTask.revision_count > 0 && <p>{t('sdlc_review_count')} {selectedTask.revision_count}</p>}
                  </div>
                )}

                {/* Questions stages asked the analyst (and the human, through the analyst) */}
                {(selectedTask.stage_questions || []).length > 0 && (
                  <div className="sdlc-detail-section">
                    <h4>{t('sdlc_stage_qa')}{selectedTask.stage_questions.length}) <UiTag id="M3-Q" name="StageQuestions"/></h4>
                    {selectedTask.stage_questions.map(q => (
                      <div key={q.id} className="sdlc-agent-result-card">
                        <div className="sdlc-agent-result-header">
                          <span className="sdlc-agent-result-badge">{taskLabel(q.asking_stage)} {t('stage_question_to_analysis')}</span>
                          <span className="sdlc-agent-result-status">
                            {q.status === 'answered' ? (q.answered_by === 'human' ? t('sdlc_operator_answer') : t('sdlc_analyst_answer')) : t('sdlc_awaiting_answer')}
                          </span>
                        </div>
                        <p className="sdlc-agent-result-summary" dir="auto"><b>{t('sdlc_question_label')}</b> {q.question}</p>
                        {q.answer && <p className="sdlc-agent-result-summary" dir="auto"><b>{t('reply_colon')}</b> {q.answer}</p>}
                      </div>
                    ))}
                  </div>
                )}

                {/* Live output of the agent that is running right now */}
                {selectedTask.base_task?.live_output && (
                  <div className="sdlc-detail-section">
                    <h4>{t('sdlc_live_agent_output')} {taskLabel(selectedTask.current_stage)} <UiTag id="M3-B" name="LiveOutput"/></h4>
                    <pre className="sdlc-live-output" dir="ltr">{selectedTask.base_task.live_output.slice(-6000)}</pre>
                  </div>
                )}

                {/* Analyst-planned parts, each published on the same task branch */}
                {selectedTask.parts?.length > 0 && (() => {
                  const parts = selectedTask.parts;
                  const pushed = Math.min(selectedTask.part_index, parts.length);
                  const percent = Math.round((pushed / parts.length) * 100);
                  const isDone = selectedTask.sdlc_status === 'done';
                  return (
                    <div className="sdlc-detail-section sdlc-parts">
                      <h4>
                        {t('split_task_progress')} <span className="sdlc-parts-count">{pushed}/{parts.length}</span>
                        <UiTag id="M3-P" name="TaskParts"/>
                      </h4>
                      <div className="sdlc-parts-body">
                        <div className="sdlc-parts-progress" role="progressbar" aria-label={t('split_task_progress')}
                          aria-valuemin={0} aria-valuemax={parts.length} aria-valuenow={pushed}>
                          <span style={{width: `${percent}%`}} />
                        </div>
                        <ol className="sdlc-parts-list">
                          {parts.map((part, i) => {
                            const done = i < pushed;
                            const failed = i === pushed && selectedTask.part_push_failed;
                            const current = i === pushed && !failed && !isDone;
                            const key = failed ? 'split_task_part_failed' : done ? 'split_task_part_done' : current ? 'split_task_part_current' : 'split_task_part_waiting';
                            const state = failed ? 'failed' : done ? 'done' : current ? 'current' : 'waiting';
                            const commits = [...new Set(Object.values(part.commits || {}).filter(Boolean))];
                            return (
                              <li key={i} className={`sdlc-part sdlc-part-${state}`} aria-current={current ? 'step' : undefined}>
                                <span className="sdlc-part-marker" aria-hidden="true">{done ? <Check size={14}/> : failed ? <X size={14}/> : i + 1}</span>
                                <div className="sdlc-part-content">
                                  <div className="sdlc-part-head">
                                    <strong>{part.title}</strong>
                                    <span className="sdlc-part-state">{t(key)}</span>
                                  </div>
                                  <p dir="auto">{part.description}</p>
                                  {commits.length > 0 && <div className="sdlc-part-commits">
                                    <GitCommit size={13} aria-hidden="true"/>
                                    {commits.map(sha => <code key={sha} dir="ltr">{sha.slice(0, 10)}</code>)}
                                  </div>}
                                </div>
                              </li>
                            );
                          })}
                        </ol>
                      </div>
                    </div>
                  );
                })()}
              </Tabs.Content>
              <Tabs.Content value="discussion" className="sdlc-form-body" forceMount>
                <StageComments key={selectedTask.base_task.task_id} task={selectedTask} busy={taskBusy}
                  label={taskLabel} fa={direction === 'rtl'}
                  stages={commentStages}
                  submit={body => submitTaskAction(selectedTask.base_task.task_id, 'comments', body)} />

              </Tabs.Content>
              <Tabs.Content value="results" className="sdlc-form-body" forceMount>
                {/* Agent results */}
                {Object.keys(selectedTask.agent_results || {}).length > 0 && (
                  <div className="sdlc-detail-section">
                    <h4>{t('agent_results')} ({Object.keys(selectedTask.agent_results).length}) <UiTag id="M3-D" name="AgentResults"/></h4>
                    {Object.entries(selectedTask.agent_results).map(([agentKey, result]) => (
                      <div key={agentKey} className="sdlc-agent-result-card">
                        <div className="sdlc-agent-result-header">
                          <span className={`sdlc-agent-result-badge ${result.status}`}>{taskLabel(agentKey)}</span>
                          <span className="sdlc-agent-result-status">{result.status}</span>
                        </div>
                        {result.summary && (
                          <p className="sdlc-agent-result-summary" dir="auto">{result.summary}</p>
                        )}
                        {result.changes && result.changes.length > 0 && (
                          <AgentChanges key={selectedTask.base_task.task_id} taskId={selectedTask.base_task.task_id}
                            stage={agentKey} changes={result.changes}/>
                        )}
                        {result.issues && result.issues.length > 0 && (
                          <div className="sdlc-agent-issues">
                            <small>{t('sdlc_open_issues_count')}{result.issues.length}):</small>
                            <ul>{result.issues.map((issue, i) => <li key={i} dir="auto">{issue}</li>)}</ul>
                          </div>
                        )}
                        {result.raw_output && result.raw_output.length > 10 && (
                          <details style={{marginTop:'8px'}}>
                            <summary style={{cursor:'pointer', fontSize:'11px', color:'#6b8d72'}}>{t('sdlc_full_output')}</summary>
                            <pre className="sdlc-raw-output">{result.raw_output}</pre>
                          </details>
                        )}
                      </div>
                    ))}
                  </div>
                )}

              </Tabs.Content>
              <Tabs.Content value="history" className="sdlc-form-body">
                {/* Metadata */}
                <div className="sdlc-detail-section">
                  <h4>{t('sdlc_run_info')} <UiTag id="M3-E" name="RunInfo"/></h4>
                  <div className="sdlc-review-row"><span>{t('current_stage')}</span><span>{taskLabel(selectedTask.current_stage)}</span></div>
                  {selectedTask.current_agent && selectedTask.current_agent !== selectedTask.current_stage && (
                    <div className="sdlc-review-row"><span>{t('sdlc_current_agent')}</span><span>{taskLabel(selectedTask.current_agent)}</span></div>
                  )}
                  {selectedTask.base_task.step && (
                    <div className="sdlc-review-row"><span>{t('sdlc_current_step')}</span><span dir="auto">{selectedTask.base_task.step}</span></div>
                  )}
                  {selectedTask.base_task.status && (
                    <div className="sdlc-review-row"><span>{t('sdlc_run_status')}</span><span><code dir="ltr">{selectedTask.base_task.status}</code></span></div>
                  )}
                  <div className="sdlc-review-row"><span>{t('revision_count')}</span><span>{selectedTask.revision_count}</span></div>
                  <div className="sdlc-review-row"><span>{t('release_history_col_created')}</span><span>{formatDate(selectedTask.created_at)}</span></div>
                  <div className="sdlc-review-row"><span>{t('sdlc_last_update')}</span><span>{formatDate(selectedTask.updated_at)}</span></div>
                </div>

                <StageRuns task={selectedTask} stages={taskStages} label={taskLabel}/>
                <Timeline events={selectedTask.timeline} />

              </Tabs.Content>
              <Tabs.Content value="repos" className="sdlc-form-body" forceMount>
                {(() => {
                  const repos = Object.entries(selectedTask.repos || {});
                  if (repos.length === 0) return null;
                  const activePath = repos.some(([path]) => path === gitRepoPath) ? gitRepoPath : repos[0][0];
                  const activeRepo = repos.find(([path]) => path === activePath)[1];
                  const repoName = path => path.split(/[\\/]/).filter(Boolean).pop() || path;
                  return (
                    <div className="sdlc-task-git">
                      {repos.length > 1 && (
                        <div className="sdlc-task-git-tabs" role="tablist" aria-label={t('sdlc_task_git_repos')}>
                          {repos.map(([path, repo]) => (
                            <button key={path} type="button" role="tab" aria-selected={path === activePath}
                              className={`sdlc-task-git-tab ${path === activePath ? 'active' : ''}`}
                              title={path} onClick={() => setGitRepoPath(path)}>
                              <bdi>{repoName(path)}</bdi>
                              <small dir="ltr">{repo.branch}</small>
                            </button>
                          ))}
                        </div>
                      )}
                      <GitPanel key={activePath} taskId={selectedTask.base_task.task_id} repoPath={activePath} branch={activeRepo.branch}
                        baseBranch={activeRepo.base_branch || 'sandbox'} commitSha={activeRepo.commit_sha} integration={activeRepo.integration} />
                    </div>
                  );
                })()}

                {/* GitHub Integration for agents */}
                {showRepoActions && (
                <div className="sdlc-detail-section">
                  <h4>{t('task_repository_actions')} <UiTag id="M3-F" name="GitHub"/></h4>
                  <div style={{padding: '12px 14px', fontSize: '12px', color: 'var(--gray-12)'}}>
                    {Object.values(selectedTask.repos || {}).length > 0 ? (
                      <div className="sdlc-task-repos">
                        {Object.values(selectedTask.repos).map(repo => (
                          <div key={repo.path} className="sdlc-task-repo" dir="ltr">
                            <code>{repo.worktree_path || repo.path}</code>
                            <span>{repo.branch} ← {repo.base_branch}</span>
                            {repo.commit_sha && <span>commit {repo.commit_sha.slice(0, 8)}{repo.pushed ? ` (${t('sdlc_pushed')})` : ''}</span>}
                            {repo.pr_url && <a href={repo.pr_url} target="_blank" rel="noreferrer">PR #{repo.pr_number}</a>}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="sdlc-intervention-hint">{t('sdlc_task_no_git_folder')} <code dir="ltr">sdlc/&lt;task-id&gt;</code> {t('sdlc_branch_created_on_first_stage')}</p>
                    )}
                    <StageRepoActions key={selectedTask.base_task.task_id} task={selectedTask} stages={managedRepos} catalog={taskCatalog} monorepo={monorepoProject} onDone={() => loadSDLCData({quiet:true})} />
                    {githubStages.length > 0 && hasSession && <p className="sdlc-intervention-hint">{t('personal_git_hint')}</p>}
                    {githubStages.length > 0 && !hasSession && <p className="sdlc-intervention-hint">{t('sdlc_github_blank_uses_agent')} <code dir="ltr">github_config</code> {t('sdlc_github_blank_agent_project')} <code dir="ltr">GITHUB_TOKEN</code> {t('sdlc_github_token_not_stored')}</p>}
                    {gitNotice && <p role="status" className="sdlc-form-hint">{gitNotice}</p>}
                    {githubStages.map(agent => (
                      <div key={agent} className="sdlc-github-agent">
                        <div className="sdlc-github-header">
                          <strong>{taskLabel(agent)} ({t('agent')})</strong>
                          <button
                            type="button"
                            className="sdlc-github-button"
                            onClick={() => setAgentGithubDialogs({...agentGithubDialogs, [agent]: !agentGithubDialogs[agent]})}
                          >
                            {agentGithubDialogs[agent] ? t('close') : t('sdlc_github_settings')}
                          </button>
                        </div>
                      
                        {agentGithubDialogs[agent] && (
                          <div className="sdlc-github-form">
                            <div className="sdlc-github-form-group">
                              <label className="sdlc-github-form-label">{t('sdlc_github_repository_url')}</label>
                              <input
                                className="sdlc-github-form-input"
                                type="text"
                                placeholder="https://github.com/user/repo"
                                dir="ltr"
                                value={githubCredentials[agent]?.url ?? ''}
                                onChange={(e) => setGithubCredentials({
                                  ...githubCredentials,
                                  [agent]: {...githubCredentials[agent], url: e.target.value}
                                })}
                              />
                            </div>
                          
                            {!hasSession && <div className="sdlc-github-form-group">
                              <label className="sdlc-github-form-label">{t('github_token_pat')}</label>
                              <div className="sdlc-github-input-group">
                                <input
                                  className="sdlc-github-form-input"
                                  type={githubCredentials[agent]?.showToken ? "text" : "password"}
                                  placeholder="ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                                  dir="ltr"
                                  value={githubCredentials[agent]?.token ?? ''}
                                  onChange={(e) => setGithubCredentials({
                                    ...githubCredentials,
                                    [agent]: {...githubCredentials[agent], token: e.target.value}
                                  })}
                                />
                                <button
                                  type="button"
                                  className="sdlc-github-toggle-btn"
                                  aria-label={githubCredentials[agent]?.showToken ? t('sdlc_hide_token') : t('sdlc_show_token')}
                                  onClick={() => setGithubCredentials({
                                    ...githubCredentials,
                                    [agent]: {...githubCredentials[agent], showToken: !githubCredentials[agent]?.showToken}
                                  })}
                                >
                                  {githubCredentials[agent]?.showToken ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                              </div>
                              <small className="sdlc-github-hint">
                                {t('sdlc_github_token_create_hint')}
                              </small>
                            </div>}

                            <div className="sdlc-github-actions">
                              <button
                                type="button"
                                className="sdlc-github-action-btn sdlc-github-action-save"
                                onClick={() => {
                                  // Save credentials and validate
                                  setGitNotice('');
                                  fetch(`${API}/api/sdlc/tasks/${selectedTask.base_task.task_id}/github/validate`, {
                                    method: 'POST',
                                    headers: authHeaders({'Content-Type': 'application/json'}),
                                    body: JSON.stringify({
                                      agent: agent,
                                      repo_url: githubCredentials[agent]?.url ?? '',
                                      github_token: githubCredentials[agent]?.token ?? ''
                                    })
                                  })
                                  .then(readJsonOrThrow)
                                  .then(data => {
                                    if (data.status === 'valid') {
                                      setGitNotice(tf('sdlc_github_validated_log', data.owner, data.repo));
                                    } else {
                                      setGitNotice(tf('sdlc_github_validate_error_log', data.message));
                                    }
                                  })
                                  .catch(err => setGitNotice(tf('sdlc_github_validate_error_log', err.message)));
                                }}
                              >{t('sdlc_check_access')}</button>
                              <button
                                type="button"
                                className="sdlc-github-action-btn sdlc-github-action-commit"
                                onClick={() => {
                                  // Commit and push
                                  setGitNotice('');
                                  fetch(`${API}/api/sdlc/tasks/${selectedTask.base_task.task_id}/github/commit-push`, {
                                    method: 'POST',
                                    headers: authHeaders({'Content-Type': 'application/json'}),
                                    body: JSON.stringify({
                                      agent: agent,
                                      repo_url: githubCredentials[agent]?.url ?? '',
                                      github_token: githubCredentials[agent]?.token ?? ''
                                    })
                                  })
                                  .then(readJsonOrThrow)
                                  .then(data => {
                                    setGitNotice(`[A4 CommitPush] ${data.message}\n\nCommit: ${data.commit_sha}\nBranch: ${data.branch}`);
                                    loadSDLCData();
                                  })
                                  .catch(err => setGitNotice(tf('sdlc_commit_push_error_log', err.message)));
                                }}
                              >{t('sdlc_commit_and_push')}</button>
                              <button
                                type="button"
                                className="sdlc-github-action-btn sdlc-github-action-pr"
                                onClick={() => {
                                  // Create PR
                                  setGitNotice('');
                                  fetch(`${API}/api/sdlc/tasks/${selectedTask.base_task.task_id}/github/create-pr`, {
                                    method: 'POST',
                                    headers: authHeaders({'Content-Type': 'application/json'}),
                                    body: JSON.stringify({
                                      agent: agent,
                                      repo_url: githubCredentials[agent]?.url ?? '',
                                      github_token: githubCredentials[agent]?.token ?? ''
                                    })
                                  })
                                  .then(readJsonOrThrow)
                                  .then(data => {
                                    setGitNotice(`[A5 PullRequest] ${data.message}\n\nPR #${data.pr_number}\nURL: ${data.pr_url}`);
                                    loadSDLCData();
                                  })
                                  .catch(err => setGitNotice(tf('sdlc_pull_request_error_log', err.message)));
                                }}
                              >
                                <GitPullRequest size={14} /> {t('pull_request')}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
                )}
              </Tabs.Content>
            </Tabs.Root>
          </div>
        </ModalShell>
      )}

      {/* Projects view */}
      {activeTab === 'metrics' && <MetricsPanel key={selectedProject} project={selectedProject} stageCatalog={stageCatalog} />}

      {activeTab === 'projects' && (
        <div className="sdlc-projects">
          <div className="sdlc-projects-header">
            <div>
              <h2>{t('sdlc_projects_title')}</h2>
              <p>{t('sdlc_projects_subtitle')}</p>
            </div>
            <div className="sdlc-projects-header-actions">
            {!canManageProjects && <span className="sdlc-readonly-note">{t('sdlc_ai_only_edit_hint')}</span>}
            {!editingProjectId && adminTeams.length > 1 && <label>{t('team_team_name')}
              <select value={creationTeam} required onChange={event => setCreationTeam(event.target.value)}>
                <option value="">—</option>
                {adminTeams.map(m => <option key={m.team_id} value={m.team_id}>{m.team_name}</option>)}
              </select>
            </label>}
            {canManageProjects && <ProjectBuilder onCreated={() => loadSDLCData()} disabled />}
            {canManageProjects && (
            <button
              className="sdlc-btn sdlc-btn-primary"
              onClick={() => {
                setNewProject(blankProject(sharedCatalog));
                setIsEditingProject(false);
                setEditingProjectId('');
                setAiOnlyEdit(false);
                setProjectFormStep(1);
                setProjectSaveStatus('');
                setRemovedStages([]);
                setShowProjectForm(true);
              }}
            >
              <Plus size={16} />{t('new_project')}</button>
            )}
            </div>
          </div>
          
          {/* Project form modal */}
          {showProjectForm && (
            <ModalShell label={t('sdlc_project_form')} onClose={closeProjectForm}>
            <div className={`sdlc-project-form sdlc-project-wizard${aiOnlyEdit ? ' sdlc-ai-only' : ''}`} data-ui="M4">
              <div className="sdlc-form-header">
                <h3>{aiOnlyEdit ? t('sdlc_edit_ai_settings') : isEditingProject ? t('sdlc_edit_project') : t('sdlc_create_project')} <UiTag id="M4" name="ProjectForm"/></h3>
                <button type="button" className="sdlc-form-close" disabled={savingProject} onClick={closeProjectForm}>
                  <X size={20} />
                </button>
              </div>
              
              {/* Wizard Steps */}
              {!aiOnlyEdit && (
              <div className="sdlc-wizard-steps">
                {[
                  { step: 1, label: t('project_info') },
                  { step: 2, label: t('workflow_settings') },
                  { step: 3, label: t('agents_settings') },
                  { step: 4, label: t('ai_provider_settings') },
                  { step: 5, label: t('final_approval') }
                ].map(({ step, label }) => (
                  <div
                    key={step}
                    className={`sdlc-wizard-step ${projectFormStep === step ? 'active' : ''} ${projectFormStep > step ? 'done' : ''}`}
                    onClick={() => { if (!savingProject && projectFormStep > step) setProjectFormStep(step); }}
                  >
                    <div className="sdlc-wizard-step-num">
                      {projectFormStep > step ? <CheckCircle size={14} /> : step}
                    </div>
                    <span>{label}</span>
                  </div>
                ))}
              </div>
              )}
              
              <div className="sdlc-form-body">
                <UiTag id={`M4-${projectFormStep}`} name={['', 'ProjectInfo', 'Workflow', 'Agents', 'AIProvider', 'Review'][projectFormStep]}/>
                {aiOnlyEdit && (
                  <div className="sdlc-ai-only-intro">
                    <h4>{t('sdlc_project_ai_settings_title')}</h4>
                    <p className="sdlc-form-hint">{t('sdlc_ai_only_edit_hint')}</p>
                  </div>
                )}

                {/* ── Step 1: Project Info ── */}
                {projectFormStep === 1 && (
                  <>
                    <div className="sdlc-form-group">
                      <label htmlFor="new-project-id">{t('project_id')}{!isEditingProject && <small> {t('sdlc_slug_immutable_hint')}</small>}
                      </label>
                      <input
                        id="new-project-id"
                        type="text"
                        value={newProject.id}
                        onChange={(e) => setNewProject({...newProject, id: e.target.value.toLowerCase().replace(/\s+/g, '-')})}
                        placeholder="my-project-id"
                        disabled={isEditingProject}
                      />
                    </div>

                    <div className="sdlc-form-group">
                      <label htmlFor="new-project-name">{t('sdlc_project_name_required_label')}</label>
                      <input
                        id="new-project-name"
                        type="text"
                        value={newProject.name}
                        onChange={(e) => setNewProject({...newProject, name: e.target.value})}
                        placeholder={t('sdlc_project_display_name')}
                      />
                    </div>

                    <div className="sdlc-form-group">
                      <label htmlFor="new-project-description">{t('description')}</label>
                      <textarea
                        id="new-project-description"
                        value={newProject.description}
                        onChange={(e) => setNewProject({...newProject, description: e.target.value})}
                        placeholder={t('sdlc_project_description')}
                        rows={4}
                      />
                    </div>

                    <div className="sdlc-form-row">
                      <div className="sdlc-project-option">
                        <label className="sdlc-form-toggle">
                          <input
                            type="checkbox"
                            checked={newProject.enabled}
                            onChange={(e) => setNewProject({...newProject, enabled: e.target.checked})}
                          />
                          <span>{t('sdlc_project_active')}</span>
                        </label>
                        <InfoHint id="project-enabled-help" label={t('sdlc_project_active_hint')}>{t('sdlc_project_active_explain')}</InfoHint>
                        </div>
                      <div className="sdlc-project-option">
                      <label className="sdlc-form-toggle">
                        <input
                          type="checkbox"
                          checked={newProject.sdlc_enabled}
                          onChange={(e) => setNewProject({...newProject, sdlc_enabled: e.target.checked})}
                        />
                        <span>{t('sdlc_enabled_field')}</span>
                      </label>
                      <InfoHint id="project-sdlc-help" label={t('sdlc_sdlc_enabled_hint')}>{t('sdlc_sdlc_enabled_explain')}</InfoHint>
                      </div>
                    </div>
                  </>
                )}

                {/* ── Step 2: جریان کار ── */}
                {projectFormStep === 2 && (
                  <div className="wf-editor">
                    {stageCatalogError && <div role="alert">{stageCatalogError} <button type="button" onClick={loadStageCatalog}>{t('retry')}</button></div>}
                    {reviewMembersError && <p className="sdlc-error" role="alert">{reviewMembersError}</p>}
                    {catalogPending ? <Skeleton /> : <ProjectStageReviews workflow={newProject.workflow} agents={newProject.agents}
                      onAdd={row => setNewProject(project => addProjectStage(project, row))}
                      onMove={(index, delta) => setNewProject(project => moveProjectStage(project, index, delta))}
                      removed={removedStages} onRemove={toggleWorkflowStage} onRestore={toggleWorkflowStage}
                      catalog={draftCatalog} members={reviewMembers} t={t}
                      onChange={patch => setNewProject(current => ({
                        ...current, workflow: { ...current.workflow, ...patch },
                      }))} />}
                    {incompleteReview && <div role="alert">{tf('sdlc_reviewer_role_and_member_required', stageLabel(incompleteReview.stage, t, draftCatalog))}</div>}
                    <AutonomyFields
                      workflow={withAutonomyDefaults(newProject.workflow)}
                      agents={newProject.agents}
                      onChange={(patch) => setNewProject({...newProject, workflow: {...withAutonomyDefaults(newProject.workflow), ...patch}})}
                    />
                    <details>
                      <summary>{t('workflow_flow_chart_map_title')}</summary>
                      <WorkflowFlow workflow={newProject.workflow} agents={newProject.agents} catalog={draftCatalog} t={t} />
                    </details>
                  </div>
                )}

                {/* ── Step 3: Agents ── */}
                {projectFormStep === 3 && (() => {
                  const builtinAgentDefs = [
                    { key: 'analysis',  label: t('stage_name_analysis'), icon: '🔍', color: '#3b82f6' },
                    { key: 'backend',   label: t('stage_name_backend'),  icon: '⚙️', color: '#8b5cf6' },
                    { key: 'n8n',       label: t('stage_name_n8n'),      icon: '🔗', color: '#6366f1' },
                    { key: 'frontend',  label: t('stage_name_frontend'), icon: '🎨', color: '#ec4899' },
                    { key: 'qa',        label: t('stage_name_qa'),       icon: '✅', color: '#f97316' },
                  ];
                  const agentDefs = newProject.workflow.stages.map(key => ({
                    key, icon: '📋', color: '#8b5cf6', ...builtinAgentDefs.find(row => row.key === key),
                    label: stageLabel(key, t, draftCatalog),
                  }));

                  const updateAgent = (key, patch, original) => {
                    setNewProject(current => {
                      const agent = current.agents[key];
                      if (!agent) return current;
                      const changes = original
                        ? Object.fromEntries(Object.entries(patch).filter(([field]) => agent[field] === original[field]))
                        : patch;
                      return { ...current, agents: { ...current.agents, [key]: { ...agent, ...changes } } };
                    });
                  };

                  const updateRepository = (key, patch) => setNewProject(current => {
                    const agent = current.agents[key];
                    if (!agent) return current;
                    return { ...current, agents: { ...current.agents, [key]: {
                      ...agent, repository: { ...DEFAULT_REPOSITORY, ...agent.repository, ...patch },
                    } } };
                  });

                  const monorepo = newProject.repository_strategy === 'monorepo';
                  const monorepoStage = activeStages[0] || newProject.workflow.stages[0] || 'analysis';
                  const updateMonorepoRepository = patch => setNewProject(current => {
                    const config = current.monorepo || {};
                    const next = { ...config, repository: { ...DEFAULT_REPOSITORY, ...config.repository, ...patch } };
                    if (Object.hasOwn(patch, 'local_path')) next.workspace_root = patch.local_path;
                    return { ...current, monorepo: next };
                  });

                  return (
                    <>
                      <GitLabConnection state={gitlab} />
                      <GitHubConnection state={github} />
                      <div className="sdlc-strategy">
                        <h4>{t('sdlc_repository_strategy')} <UiTag id="M4-3S" name="RepositoryStrategy" /></h4>
                        <div className="sdlc-repo-modes">
                          {[
                            ['multi_repository', t('sdlc_strategy_multi'), t('sdlc_strategy_multi_hint')],
                            ['monorepo', t('sdlc_strategy_mono'), t('sdlc_strategy_mono_hint')],
                          ].map(([value, label, help]) => (
                            <label key={value} className={`sdlc-repo-mode ${(newProject.repository_strategy || 'multi_repository') === value ? 'active' : ''}`}>
                              <input type="radio" name="repository-strategy" checked={(newProject.repository_strategy || 'multi_repository') === value}
                                onChange={() => setNewProject(current => ({ ...current, repository_strategy: value }))} />
                              <span><b>{label}</b><small>{help}</small></span>
                            </label>
                          ))}
                        </div>
                      </div>
                      {monorepo && (
                        <RepositorySettings
                          gitlab={gitlab}
                          project={newProject}
                          stage={monorepoStage}
                          heading={t('sdlc_mono_repo_heading')}
                          repository={newProject.monorepo?.repository}
                          onChange={updateMonorepoRepository}
                          canPrepare={isEditingProject}
                          onPrepare={prepareManually}
                          pending={preparation.busy(newProject.id, monorepoStage)}
                        >
                          <p className="sdlc-form-hint">{t('sdlc_mono_repo_hint')}</p>
                        </RepositorySettings>
                      )}
                      <div className="sdlc-agent-tabs">
                        {agentDefs.map(({ key, label, icon, color }) => (
                          <button
                            key={key}
                            type="button"
                            className={`sdlc-agent-tab ${activeAgentTab === key ? 'active' : ''} ${!newProject.agents[key]?.enabled ? 'disabled' : ''}`}
                            style={activeAgentTab === key ? { borderBottomColor: color, color } : {}}
                            onClick={() => setActiveAgentTab(key)}
                          >
                            <span>{icon}</span>
                            {label}
                            {!newProject.agents[key]?.enabled && <span className="sdlc-tab-off-badge">{t('sdlc_agent_off')}</span>}
                          </button>
                        ))}
                      </div>

                      {agentDefs.filter(a => a.key === activeAgentTab).map(({ key, label, color }) => (
                        <div key={key} className="sdlc-agent-panel">
                          <div className="sdlc-agent-panel-header" style={{ borderRightColor: color }}>
                            <div>
                              <h4>{tf('sdlc_agent_heading', label)}</h4>
                              <small>{t('sdlc_agent_custom_settings')}</small>
                            </div>
                            <label className="sdlc-form-toggle">
                              <input
                                type="checkbox"
                                checked={newProject.agents[key]?.enabled ?? true}
                                disabled={activeStages.includes(key) && (activeStages.length === 1 || Object.hasOwn(newProject.workflow.stage_review_roles || {}, key))}
                                onChange={(e) => updateAgent(key, { enabled: e.target.checked })}
                              />
                              <span>{t('enabled')}</span>
                            </label>
                          </div>

                          {newProject.agents[key]?.enabled && (
                            <div className="sdlc-agent-panel-body">
                              <div className="sdlc-form-row">
                                <label className="sdlc-form-group">{t('role_project_name')}
                                  <input maxLength={80} value={newProject.agents[key].stage_name || ''}
                                    placeholder={stageLabel(key, t, sharedCatalog)}
                                    onChange={event => updateAgent(key, {stage_name: event.target.value})}/>
                                </label>
                                <label className="sdlc-form-group">{t('shared_stage_output')}
                                  <select value={(newProject.agents[key].report_only ?? draftCatalog.find(row => row.id === key)?.report_only) ? 'report' : 'code'}
                                    onChange={event => updateAgent(key, {report_only: event.target.value === 'report'})}>
                                    <option value="report">{t('shared_stage_output_report')}</option>
                                    <option value="code">{t('shared_stage_output_code')}</option>
                                  </select>
                                </label>
                              </div>
                              {monorepo ? (
                                <div className="sdlc-agent-fields">
                                  <AgentSettingsFields
                                    api={API}
                                    project={newProject}
                                    stage={key}
                                    label={label}
                                    repo={{ ...DEFAULT_REPOSITORY, ...newProject.monorepo?.repository }}
                                    onApply={(patch, original) => updateAgent(key, patch, original)}
                                    onRepositoryChange={updateMonorepoRepository}
                                    t={t}
                                  />
                                </div>
                              ) : (
                                <RepositorySettings
                                  gitlab={gitlab}
                                  project={newProject}
                                  stage={key}
                                  repository={newProject.agents[key]?.repository}
                                  onChange={patch => updateRepository(key, patch)}
                                  canPrepare={isEditingProject}
                                  onPrepare={prepareManually}
                                  pending={preparation.busy(newProject.id, key)}
                                >
                                  <AgentSettingsFields
                                    api={API}
                                    project={newProject}
                                    stage={key}
                                    label={label}
                                    repo={{ ...DEFAULT_REPOSITORY, ...newProject.agents[key].repository }}
                                    onApply={(patch, original) => updateAgent(key, patch, original)}
                                    onRepositoryChange={patch => updateRepository(key, patch)}
                                    t={t}
                                  />
                                </RepositorySettings>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </>
                  );
                })()}

                {/* ── Step 4: ارائه‌دهنده هوش مصنوعی ── */}
                {projectFormStep === 4 && (
                  <div className="sdlc-ai-config">
                    <h4>{t('ai_provider_settings')}</h4>
                    <p className="sdlc-form-hint">{t('sdlc_agent_custom_settings_hint')}</p>
                    
                    <AIProviderConfig
                      stages={newProject.workflow.stages}
                      stageCatalog={draftCatalog}
                      project={newProject}
                      aiSettings={newProject.ai_settings || {
                        default_provider: 'ollama',
                        default_model: '',
                        stage_providers: {},
                        ollama_endpoint: 'http://localhost:11434',
                        codex_endpoint: '',
                        claude_endpoint: ''
                      }}
                      onSettingsChange={(settings, changedStages = []) => {
                        setNewProject(current => {
                          const agents = { ...current.agents };
                          for (const stage of changedStages) {
                            if (agents[stage]) agents[stage] = { ...agents[stage], runner: 'auto',
                              provider_override: null, model_override: null, codex_profile: '', reasoning_effort: '' };
                          }
                          return { ...current, agents, ai_settings: settings };
                        });
                      }}
                    />
                  </div>
                )}

                {/* ── Step 5: Review ── */}
                {projectFormStep === 5 && (
                  <div className="sdlc-review">
                    <div className="sdlc-review-section">
                      <h4>{t('project_info')}</h4>
                      <div className="sdlc-review-row"><span>{t('table_header_id')}</span><code>{newProject.id || '—'}</code></div>
                      <div className="sdlc-review-row"><span>{t('sdlc_name')}</span><strong>{newProject.name || '—'}</strong></div>
                      <div className="sdlc-review-row"><span>{t('description')}</span><span>{newProject.description || '—'}</span></div>
                      <div className="sdlc-review-row">
                        <span>{t('status')}</span>
                        <span>
                          {newProject.enabled ? <span className="sdlc-badge green">{t('enabled')}</span> : <span className="sdlc-badge gray">{t('disabled')}</span>}
                          {' '}
                          {newProject.sdlc_enabled ? <span className="sdlc-badge blue">{t('sdlc_enabled_field')}</span> : <span className="sdlc-badge gray">{t('sdlc_disabled')}</span>}
                        </span>
                      </div>
                    </div>

                    <div className="sdlc-review-section">
                      <h4>{t('workflow')}</h4>
                      <div className="sdlc-review-row"><span>{t('sdlc_stages')}</span><span>{activeStages.map(s => stageLabel(s, t, draftCatalog)).join(' · ')}</span></div>
                      <div className="sdlc-review-row"><span>{t('sequential_execution')}</span><span>{newProject.workflow.sequential ? t('yes') : t('no')}</span></div>
                      <div className="sdlc-review-row"><span>{t('max_revisions')}</span><span>{newProject.workflow.max_revision_attempts}</span></div>
                      {reviewNodes.map(node => {
                        const gate = node.id === 'analysis-review' ? 'analysis' : 'final';
                        const member = reviewMembers.find(item => item.id === newProject.workflow.review_role_members?.[node.role]);
                        return <div className="sdlc-review-row" key={node.id}>
                          <span>{node.stage ? stageLabel(node.stage, t, draftCatalog) : t(`approval_${gate}_label`)}</span>
                          <span>{node.stage ? [stageLabel(node.role, t, draftCatalog), member?.name].filter(Boolean).join(' · ') : t(`approval_mode_${node.mode}`)}</span>
                        </div>;
                      })}
                      {reviewNodes.some(node => node.id === 'final-review' && node.mode === 'conditional') && (
                        <div className="sdlc-review-row"><span>{t('max_risk_for_auto_approval')}</span><span>{t(`risk_${newProject.workflow.auto_approval_max_risk || 'low'}`)}</span></div>
                      )}
                      <div className="sdlc-review-row"><span>{t('workflow_resume')}</span><span>{t(newProject.workflow.auto_resume_interrupted ? 'yes' : 'no')}</span></div>
                      <div className="sdlc-review-row"><span>{t('auto_retry_failed_stage')}</span><span>{newProject.workflow.auto_retry_failed_stages ?? 0}</span></div>
                      <div className="sdlc-review-row"><span>{t('auto_release_label')}</span><span>{newProject.workflow.auto_release ? `${t('yes')} (${newProject.workflow.auto_release_min_tasks ?? 2})` : t('no')}</span></div>
                    </div>

                    <div className="sdlc-review-section">
                      <h4>{t('agents')}</h4>
                      {newProject.workflow.stages.map(key => (
                        <div key={key} className="sdlc-review-row">
                          <span>{stageLabel(key, t, draftCatalog)}</span>
                          {newProject.agents[key]?.enabled
                            ? <span className="sdlc-badge green">{t('enabled')}</span>
                            : <span className="sdlc-badge gray">{t('disabled')}</span>
                          }
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Wizard navigation */}
                {error && <p className="sdlc-error" role="alert">{error}</p>}
                {projectSaveStatus && <p className="sdlc-form-hint" role="status">{projectSaveStatus}</p>}
                <div className="sdlc-wizard-nav">
                  {preparation.panel}
                  {aiOnlyEdit ? (
                    <>
                      <button className="sdlc-btn sdlc-btn-secondary" disabled={savingProject} onClick={closeProjectForm}>{t('cancel')}</button>
                      <button className="sdlc-btn sdlc-btn-primary" onClick={handleSaveProject} disabled={savingProject}>
                        {savingProject ? t('sdlc_saving_and_preparing') : t('sdlc_save_ai_settings')}
                      </button>
                    </>
                  ) : (
                    <>
                      {projectFormStep > 1 ? (
                        <button className="sdlc-btn sdlc-btn-secondary" disabled={savingProject} onClick={() => setProjectFormStep(s => s - 1)}>{t('previous')}</button>
                      ) : (
                        <button className="sdlc-btn sdlc-btn-secondary" onClick={closeProjectForm}>{t('cancel')}</button>
                      )}

                      {projectFormStep < 5 ? (
                        <button
                          className="sdlc-btn sdlc-btn-primary"
                          onClick={() => setProjectFormStep(s => s + 1)}
                          disabled={(projectFormStep === 1 && (!newProject.id.trim() || !newProject.name.trim()))
                            || (projectFormStep === 2 && !!incompleteReview)
                            || (projectFormStep === 3 && !activeStages.length)}
                        >{t('next')}</button>
                      ) : (
                        <button
                          className="sdlc-btn sdlc-btn-primary"
                          onClick={handleSaveProject}
                          disabled={savingProject || !newProject.id.trim() || !newProject.name.trim()}
                        >
                          {savingProject ? t('sdlc_saving_and_preparing') : isEditingProject ? t('sdlc_update_project') : t('sdlc_create_project_submit')}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
            </ModalShell>
          )}
          
          {loading ? <Skeleton variant="cards" /> : visibleProjects.length === 0 ? (
            <div className="sdlc-empty-list">
              <Settings size={48} />
              <h3>{t('sdlc_no_projects')}</h3>
              <p>{t(canManageProjects ? 'sdlc_no_projects_hint' : 'sdlc_no_projects_member_hint')}</p>
            </div>
          ) : (
            <div className="sdlc-projects-grid">
              {visibleProjects.map(project => (
                <div key={project.id} className="sdlc-project-card">
                  <div className="sdlc-project-header">
                    <h3>{project.name}</h3>
                    <span className={`sdlc-project-status ${project.enabled ? 'enabled' : 'disabled'}`}>
                      {project.enabled ? t('enabled') : t('disabled')}
                    </span>
                  </div>
                  
                  <p className="sdlc-project-description">{project.description}</p>
                  
                  <div className="sdlc-project-details">
                    <div className="sdlc-project-detail">
                      <span>{t('id_colon')}</span>
                      <code>{project.id}</code>
                    </div>
                    
                    <div className="sdlc-project-detail">
                      <span>{t('sdlc_sdlc_status_label')}</span>
                      <span className={`sdlc-sdlc-status ${project.sdlc_enabled ? 'enabled' : 'disabled'}`}>
                        {project.sdlc_enabled ? t('enabled') : t('disabled')}
                      </span>
                    </div>
                    
                    <div className="sdlc-project-detail">
                      <span>{t('sdlc_stages_label')}</span>
                      <span>{project.workflow.stages.length} {t('dashboard_stage_label')}</span>
                    </div>
                    
                    <div className="sdlc-project-detail">
                      <span>{t('sdlc_active_agents_label')}</span>
                      <span>
                        {enabledStages(project).length} {t('agent')}</span>
                    </div>
                  </div>
                  
                  {manages(project.id) && <ProjectRunControls key={project.id} project={project} tasks={safeTasks} />}

                  <div className="sdlc-project-actions">
                    {manages(project.id) && <button className="sdlc-action-btn" onClick={() => handleEditProject(project)}>{t('edit')}</button>}
                    {manages(project.id) && <RunGuideButton project={project} />}
                    {taskProjects.includes(project) && (
                      <button className="sdlc-action-btn" onClick={() => handleCreateTaskFromProject(project)}>{t('create_new_task')}</button>
                    )}
                    {!manages(project.id) && canAccessProjectById(project.id) && (
                      <button className="sdlc-action-btn" onClick={() => handleEditProject(project, true)}>{t('sdlc_edit_ai_settings')}</button>
                    )}
                    {manages(project.id) && <button className="sdlc-action-btn sdlc-action-btn-danger" onClick={() => handleDeleteProject(project.id)}>{t('delete')}</button>}
                    {!manages(project.id) && !canAccessProjectById(project.id) && (
                      <span className="sdlc-readonly-note">{t('sdlc_no_project_access')}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      </div>
      

    </div>
  );
}

function implementationStages(project) {
  return enabledStages(project).filter(id => !(project.agents?.[id]?.report_only
    ?? DEFAULT_STAGE_CATALOG.find(row => row.id === id)?.report_only));
}

function RunGuideButton({ project }) {
  const [open, setOpen] = useState(false);
  const stages = implementationStages(project);
  if (stages.length === 0) return null;
  return (
    <>
      <button className="sdlc-action-btn" onClick={() => setOpen(true)}><Play size={12} /> {t('sdlc_run_tab')}</button>
      {open && <RunGuideDialog project={project} stages={stages} onClose={() => setOpen(false)} />}
    </>
  );
}

function RunGuideDialog({ project, stages, onClose }) {
  const [stage, setStage] = useState(stages[0]);
  const [mode, setMode] = useState('test');
  const [drafts, setDrafts] = useState({});      // `${stage}:${mode}` -> edited text
  const [guides, setGuides] = useState({});      // stage -> { folder, guides } as saved on disk
  const [run, setRun] = useState({});
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const base = `${API}/api/sdlc/projects/${project.id}/agents/${stage}`;
  const draftKey = `${stage}:${mode}`;
  const saved = guides[stage]?.guides?.[mode];
  const text = drafts[draftKey] ?? saved?.content ?? '';
  const dirty = saved && text !== saved.content;

  useEffect(() => {
    setLoadError('');
    fetch(`${base}/run-guide`, { headers: authHeaders() }).then(readJsonOrThrow)
      .then(data => { setGuides(current => ({ ...current, [stage]: data })); })
      .catch(err => setLoadError(err.message));
  }, [stage]);

  useEffect(() => {
    let alive = true;
    const poll = () => fetch(`${base}/run`, { headers: authHeaders() }).then(readJsonOrThrow).then(d => { if (alive) setRun(d); }).catch(() => {});
    setRun({});
    poll();
    return () => { alive = false; };
  }, [base]);
  useLive('runs log', async (_, current) => {
    const data = await readJsonOrThrow(await fetch(base + '/run', {headers: authHeaders()}));
    if (current()) setRun(data);
  }, true, project.id, 1000);

  const save = async () => {
    await readJsonOrThrow(await fetch(`${base}/run-guide/${mode}`, {
      method: 'PUT', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ content: text }),
    }));
    setGuides(current => {
      const entry = current[stage];
      return { ...current, [stage]: { ...entry, guides: { ...entry.guides, [mode]: { ...entry.guides[mode], exists: true, content: text } } } };
    });
  };
  const guarded = async (fn) => {
    setBusy(true);
    setLoadError('');
    try { await fn(); } catch (err) { setLoadError(`[M5 Run] ❌ ${err.message}`); } finally { setBusy(false); }
  };
  const saveOnly = () => guarded(save);
  const saveAndStart = () => guarded(async () => {
    await save();
    setRun(await readJsonOrThrow(await fetch(`${base}/run/start`, {
      method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ mode }),
    })));
  });
  const stop = () => guarded(async () => setRun(await readJsonOrThrow(await fetch(`${base}/run/stop`, { method: 'POST', headers: authHeaders() }))));
  const setupCommand = (project.agents?.[stage]?.setup_command || '').trim();
  const install = () => guarded(async () => {
    setRun(await readJsonOrThrow(await fetch(`${base}/run/start`, {
      method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ mode: 'setup' }),
    })));
  });

  return (
    <ModalShell label={t('details')} onClose={() => { onClose(); }}>
      <div className="sdlc-task-detail-modal" data-ui="M5">
        <div className="sdlc-form-header">
          <div>
            <h3>{t('sdlc_project_run_title')} {project.name} <UiTag id="M5" name="RunGuide" /></h3>
            <small style={{ fontSize: 11, color: '#899087' }}>{t('sdlc_project_run_hint')}</small>
          </div>
          <button type="button" className="sdlc-form-close" onClick={onClose}><X size={20} /></button>
        </div>
        <div className="sdlc-form-body">
          <div className="sdlc-agent-tabs">
            {stages.map(s => (
              <button key={s} className={`sdlc-agent-tab ${stage === s ? 'active' : ''}`} onClick={() => setStage(s)}>{s}</button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, margin: '10px 0' }}>
            {[['test', t('sdlc_run_mode_test')], ['real', t('sdlc_run_mode_real')]].map(([m, label]) => (
              <button key={m} className={`sdlc-btn ${mode === m ? 'sdlc-btn-primary' : 'sdlc-btn-secondary'}`} onClick={() => setMode(m)}>{label}</button>
            ))}
          </div>
          {!guides[stage] && !loadError && <Skeleton variant="form" />}
          {loadError && <p className="sdlc-error">{loadError}</p>}
          {saved && (
            <>
              <small className="sdlc-intervention-hint" dir="ltr">
                {guides[stage].folder}\{saved.file} {saved.exists ? '' : t('sdlc_run_guide_unsaved')}
              </small>
              <textarea
                dir="ltr" rows={14} value={text} spellCheck={false}
                style={{ width: '100%', fontFamily: 'monospace', fontSize: 12 }}
                onChange={e => setDrafts(current => ({ ...current, [draftKey]: e.target.value }))}
              />
            </>
          )}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '10px 0', flexWrap: 'wrap' }}>
            <button className="sdlc-btn sdlc-btn-secondary" disabled={busy || !dirty} onClick={saveOnly}>{t('save')}</button>
            <button className="sdlc-btn sdlc-btn-secondary" disabled={busy || run.running || !setupCommand} onClick={install}
              title={setupCommand || t('sdlc_project_install_command_hint')}>{t('sdlc_install')}{setupCommand ? `: ${setupCommand}` : ''}
            </button>
            {run.running ? (
              <button className="sdlc-btn sdlc-btn-secondary" disabled={busy} onClick={stop}><Square size={14} /> {t('main_stop')}</button>
            ) : (
              <button className="sdlc-btn sdlc-btn-primary" disabled={busy || !saved} onClick={saveAndStart}><Play size={14} /> {t('sdlc_save_and_run')}</button>
            )}
            <span className={`sdlc-badge ${run.running ? 'green' : 'gray'}`}>
              {run.running
                ? (run.agent_running ? tf('sdlc_agent_running', run.mode) : tf('sdlc_servers_running', (run.detached_pids || []).join(', ')))
                : run.exit_code != null ? tf('sdlc_finished_exit_code', run.exit_code) : t('sdlc_stopped')}
            </span>
          </div>
          <small>{t('run_guide_target')}</small>
          <RunLocation run={run}/>
          {run.log !== undefined && run.log !== '' && (
            <pre className="sdlc-live-output" dir="ltr" style={{ maxHeight: 260, overflow: 'auto' }}>{run.log}</pre>
          )}
          {run.interactive && <div className="prep-console"><RunInput key={run.started_at} url={base} run={run}/></div>}
        </div>
      </div>
    </ModalShell>
  );
}

// M4-3C: ▶ / ■ buttons for the stages of a project that have a run command (dev servers etc.).
function RunLocation({run}) {
  if (!run?.cwd) return null;
  return <div style={{fontSize: 12, overflowWrap: 'anywhere', marginBlock: 5}}>
    <bdi dir="ltr">{[run.task_id, run.branch || (run.commit && 'HEAD'), run.commit?.slice(0, 10)].filter(Boolean).join(' · ')}</bdi>
    {run.port && <> · {t(run.port_explicit ? 'run_fixed_port' : 'run_requested_port')} <bdi dir="ltr">{run.port}</bdi></>}
    <div dir="ltr">{run.cwd}</div>
  </div>;
}

export function ProjectRunControls({ project, tasks = [] }) {
  const [taskId, setTaskId] = useState('');
  const choices = tasks.filter(task => task.project_config_id === project.id &&
    Object.values(task.repos || {}).some(repo => repo.worktree_path));
  const stages = enabledStages(project).map(id => [id, project.agents?.[id]])
    .filter(([, agent]) => agent?.run_command?.trim() || agent?.setup_command?.trim() || agent?.repository?.install_on_prepare);
  const [runs, setRuns] = useState({});   // stage -> status from the server
  const [busy, setBusy] = useState({});
  const [openLog, setOpenLog] = useState('');
  const [runError, setRunError] = useState('');
  const stageKey = stages.map(([s]) => s).join(',');

  async function loadRuns(_, current) {
    const url = API + '/api/sdlc/projects/' + project.id + '/run?details=true';
    const data = await readJsonOrThrow(await fetch(url, {headers: authHeaders()}));
    if (!current()) return;
    if (data.stages) setRuns(data.stages);
    else {
      // During a rolling upgrade older servers return only the running stage names.
      setRuns(previous => Object.fromEntries(stageKey.split(',').map(stage => [
        stage, {...previous[stage], running: (data.running || []).includes(stage)}
      ])));
    }
  }
  const [runsPending, setRunsPending] = useState(true);
  useEffect(() => {
    if (!stageKey) return;
    setRunsPending(true);
    let alive = true;
    loadRuns(null, () => alive).catch(() => {}).finally(() => { if (alive) setRunsPending(false); });
    return () => { alive = false; };
  }, [project.id, stageKey]);
  useLive(openLog ? 'runs log' : 'runs', loadRuns, !!stageKey, project.id, 1000);

  if (runsPending && stages.length) return <Skeleton count={stages.length} />;
  if (stages.length === 0) return null;

  const act = async (stage, action) => {
    setRunError('');
    setBusy(current => ({ ...current, [stage]: true }));
    try {
      const base = API + '/api/sdlc/projects/' + encodeURIComponent(project.id) + '/agents/' + encodeURIComponent(stage) + '/run/';
      let path = 'start';
      const options = {method: 'POST', headers: authHeaders({'Content-Type': 'application/json'})};
      if (action === 'stop') {
        path = 'stop?started_at=' + encodeURIComponent(runs[stage].started_at);
      } else {
        const target = await readJsonOrThrow(await fetch(base + 'target?task_id=' + encodeURIComponent(taskId), {headers: authHeaders()}));
        const label = action === 'setup' ? t('sdlc_install') : t('sdlc_run_tab');
        const details = [target.task_id, target.branch || (target.commit && 'HEAD'), target.commit?.slice(0, 10), target.cwd].filter(Boolean).join(' · ');
        if (!await confirmDialog(details, {title: label + ' · ' + stage, confirmText: label})) return;
        options.body = JSON.stringify({task_id: taskId, expected_branch: target.branch, expected_commit: target.commit,
          mode: action === 'setup' ? 'setup' : null});
      }
      const data = await readJsonOrThrow(await fetch(base + path, options));
      setRuns(current => ({ ...current, [stage]: data }));
      if (action !== 'stop') setOpenLog(stage);
    } catch (err) {
      setRunError(`[M4-3C Run] ❌ ${err.message}`);
    } finally {
      setBusy(current => ({ ...current, [stage]: false }));
    }
  };

  return (
    <div className="sdlc-run-controls" data-ui="M4-3C">
      <label style={{display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBlock: 8}}>
        {t('run_location')}
        <select value={taskId} onChange={event => setTaskId(event.target.value)} disabled={Object.values(busy).some(Boolean)}>
          <option value="">{t('run_workspace')}</option>
          {choices.map(task => <option key={task.base_task.task_id} value={task.base_task.task_id}>{task.base_task.task_id}</option>)}
          {taskId && !choices.some(task => task.base_task.task_id === taskId) && <option value={taskId} disabled>{taskId}</option>}
        </select>
      </label>
      {runError && <p className="sdlc-error" role="alert">{runError}</p>}
      {stages.map(([stage, agent]) => {
        const run = runs[stage] || {};
        return (
          <div key={stage} className="sdlc-run-row" style={{ marginBottom: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {run.running ? (
                <button className="sdlc-btn sdlc-btn-secondary" disabled={busy[stage]} onClick={() => act(stage, 'stop')} title={t('main_stop')}>
                  <Square size={14} /> {stage}
                </button>
              ) : (
                <button className="sdlc-btn sdlc-btn-primary" disabled={busy[stage] || !agent.run_command?.trim()} onClick={() => act(stage, 'start')} title={t('sdlc_run_tab')}>
                  <Play size={14} /> {stage}
                </button>
              )}
              {!run.running && agent.setup_command?.trim() &&
                <button className="sdlc-btn sdlc-btn-secondary" disabled={busy[stage]} onClick={() => act(stage, 'setup')}>{t('sdlc_install')}</button>}
              <code dir="ltr" style={{ fontSize: 11, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{(run.running && run.command) || agent.run_command || agent.setup_command}</code>
              <span className={`sdlc-badge ${run.running ? 'green' : 'gray'}`}>
                {run.running ? t('dashboard_stats_running') : run.exit_code != null ? tf('sdlc_finished_named', run.exit_code) : t('sdlc_stopped')}
              </span>
              {run.log !== undefined && (
                <button className="sdlc-action-btn" onClick={() => setOpenLog(openLog === stage ? '' : stage)}>{t('sdlc_log')}</button>
              )}
            </div>
            {(run.running || openLog === stage) && <RunLocation run={run}/>}
            {openLog === stage && (
              <pre className="sdlc-live-output" dir="ltr" style={{ maxHeight: 180, overflow: 'auto' }}>{run.log || t('sdlc_no_output')}</pre>
            )}
            {openLog === stage && run.interactive && <div className="prep-console">
              <RunInput key={run.started_at} url={API + '/api/sdlc/projects/' + encodeURIComponent(project.id) + '/agents/' + encodeURIComponent(stage)} run={run}/>
            </div>}
          </div>
        );
      })}
    </div>
  );
}

// M4-3R: where one stage's code lives on GitHub and on disk (each stage can have its own repo).
export function RepositorySettings({ project, stage, repository, onChange, canPrepare, gitlab, children, onPrepare, pending, heading }) {
  const [starting, setPreparing] = useState(false);
  const preparing = starting || pending;
  const [prepareResult, setPrepareResult] = useState('');
  const [workspace, setWorkspace] = useState(null);
  const [openingWorkspace, setOpeningWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');
  const repo = { ...DEFAULT_REPOSITORY, ...(repository || {}) };
  const monorepo = project.repository_strategy === 'monorepo';
  const agent = project.agents?.[stage] || {};
  const agentUrl = `${API}/api/sdlc/projects/${encodeURIComponent(project.id)}/agents/${encodeURIComponent(stage)}`;
  const defaultFolder = monorepo
    ? (project.monorepo?.workspace_root || `~/taskloom-workspaces/${project.id || '<project-id>'}/repository`)
    : (agent.project_path || `~/taskloom-workspaces/${project.id || '<project-id>'}/${stage}`);
  const defaultName = monorepo ? `${project.id || 'project'}-repo` : `${project.id || 'project'}-${stage}`;
  const folderValue = monorepo ? (project.monorepo?.workspace_root || '') : repo.local_path;
  const [workspacePending, setWorkspacePending] = useState(false);
  useEffect(() => {
    if (!canPrepare) return;
    setWorkspacePending(true);
    const controller = new AbortController();
    fetch(`${agentUrl}/workspace`, { signal: controller.signal, headers: authHeaders() }).then(readJsonOrThrow).then(data => {
      if (!controller.signal.aborted) setWorkspace(current => current || data);
    }).catch(() => { /* An unsaved or unprepared folder has no workspace yet. */ }).finally(() => { if (!controller.signal.aborted) setWorkspacePending(false); });
    return () => controller.abort();
  }, [agentUrl, canPrepare]);

  const prepare = async () => {
    setPreparing(true); setPrepareResult('');
    setWorkspaceError('');
    try {
      const start = async () => {
        await readJsonOrThrow(await fetch(`${API}/api/sdlc/projects/${encodeURIComponent(project.id)}`, {
          method: 'PUT', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(project),
        }));
        return readJsonOrThrow(await fetch(`${agentUrl}/repository/prepare`, {
          method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify(monorepo ? { install: false, start: false }
            : { install: true, detect_install: true, start: !!repo.start_after_prepare }),
        }));
      };
      const data = await (onPrepare ? onPrepare(project, stage, start) : start());
      setWorkspace({ ...data, prepared: true });
      if (data.install_missing) setPrepareResult(tf('sdlc_manual_install_missing', stage));
    } catch (err) { setPrepareResult(tf('sdlc_prepare_failed', err.message)); }
    finally { setPreparing(false); }
  };
  const openWorkspace = async target => {
    setOpeningWorkspace(true);
    setWorkspaceError('');
    try {
      await readJsonOrThrow(await fetch(`${agentUrl}/workspace/open`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ target }),
      }));
    } catch (error) {
      setWorkspaceError(error.message);
    } finally {
      setOpeningWorkspace(false);
    }
  };
  return (
    <div className="sdlc-repo-settings">
      <h4>{heading || `${t('sdlc_repo_label_prefix')} ${stage}`} <UiTag id="M4-3R" name={monorepo ? 'monorepo Repository' : `${stage} Repository`} /></h4>
      <div className="sdlc-form-group">
        <label htmlFor={`repo-provider-${stage}`}>{t('sdlc_git_service')}</label>
        <select id={`repo-provider-${stage}`} value={repo.provider} onChange={event => onChange({
          ...DEFAULT_REPOSITORY, local_path: repo.local_path, provider: event.target.value,
          mode: event.target.value === 'gitlab' ? 'existing' : 'none',
          gitlab_url: gitlab?.connection.url || 'https://gp.devpod.ir',
        })}>
          <option value="github">GitHub</option>
          <option value="gitlab">GitLab</option>
        </select>
      </div>
      <div className="sdlc-repo-modes">
        {[
          ['none', t('sdlc_no_repo'), t('sdlc_agent_works_in_project_path')],
          ['create', t('sdlc_repo_new'), t('sdlc_repo_new_hint')],
          ['existing', t('sdlc_repo_existing'), t('sdlc_repo_existing_hint')],
        ].filter(([mode]) => repo.provider !== 'gitlab' || mode !== 'create').map(([mode, label, help]) => (
          <label key={mode} className={`sdlc-repo-mode ${repo.mode === mode ? 'active' : ''}`}>
            <input type="radio" name={`repo-mode-${stage}`} checked={repo.mode === mode} onChange={() => onChange({ mode })} />
            <span><b>{label}</b><small>{help}</small></span>
          </label>
        ))}
      </div>
      {repo.mode !== 'none' && (
        <div className="sdlc-repo-fields">
          {repo.mode === 'existing' && repo.provider === 'gitlab' && gitlab && (
            <GitLabProjectPicker state={gitlab} repo={repo} stage={stage} onChange={onChange}
              reportOnly={project.agents?.[stage]?.report_only ?? DEFAULT_STAGE_CATALOG.find(row => row.id === stage)?.report_only} />
          )}
          {repo.mode === 'existing' && repo.provider !== 'gitlab' && (
            <div className="sdlc-form-group">
              <label>{t('github_repo_url')}</label>
              <input dir="ltr" value={repo.url} onChange={e => onChange({ url: e.target.value })} placeholder="https://github.com/owner/repo" />
            </div>
          )}
          {repo.mode === 'create' && (
            <>
              <div className="sdlc-form-group">
                <label>{t('sdlc_repo_name_github')}</label>
                <input dir="ltr" value={repo.name} onChange={e => onChange({ name: e.target.value })} placeholder={defaultName} />
                {repo.url && <small className="sdlc-intervention-hint">{t('sdlc_repo_created_prefix')} <a href={repo.url} target="_blank" rel="noreferrer" dir="ltr">{repo.url}</a></small>}
              </div>
              <label className="sdlc-checkbox-label">
                <input type="checkbox" checked={repo.private} onChange={e => onChange({ private: e.target.checked })} /> {t('sdlc_repo_private')}</label>
            </>
          )}
          {repo.provider !== 'gitlab' && <div className="sdlc-form-group">
            <label>{t('github_token')}</label>
            <input
              type="password" dir="ltr" autoComplete="off" value={repo.github_token}
              onChange={e => onChange({ github_token: e.target.value })}
              placeholder={repo.token_saved ? t('sdlc_token_saved_replace_hint') : t('sdlc_token_placeholder')}
            />
            <small className="sdlc-intervention-hint">{t('sdlc_token_storage_note')} <code dir="ltr">repo</code>{t('sdlc_token_scope_or')}{t('contents_pull_requests')}{repo.mode === 'create' ? tf('sdlc_token_scope_repo_create', t('administration')) : ''}.
            </small>
            {repo.token_saved && (
              <label className="sdlc-checkbox-label">
                <input type="checkbox" checked={!!repo.clear_token} onChange={e => onChange({ clear_token: e.target.checked })} /> {t('sdlc_remove_saved_token')}</label>
            )}
          </div>}
          <div className="sdlc-form-group">
            <label>{t('sdlc_local_repo_folder')}</label>
            <input dir="ltr" value={folderValue} onChange={e => onChange({ local_path: e.target.value })} placeholder={defaultFolder} />
          </div>
          {repo.provider !== 'gitlab' && <div className="sdlc-form-group">
            <label>{t('sdlc_base_branch')}</label>
            <input dir="ltr" value={repo.default_branch} onChange={e => onChange({ default_branch: e.target.value })} placeholder="main" />
          </div>}
          <label className="sdlc-checkbox-label">
            <input type="checkbox" checked={!!repo.prepare_on_save} onChange={event => onChange({ prepare_on_save: event.target.checked })} />{t('sdlc_clone_after_save')}</label>
        </div>
      )}
      <div className="sdlc-agent-fields">{children}</div>
      {repo.mode !== 'none' && canPrepare && (
        <button type="button" className="sdlc-btn sdlc-btn-secondary" disabled={preparing} onClick={prepare}>
          {preparing ? t('sdlc_preparing') : t('sdlc_save_and_prepare_repo')}
        </button>
      )}
      {prepareResult && <p className="sdlc-form-hint" role="status">{prepareResult}</p>}
      {canPrepare && workspacePending && !workspace && <Skeleton count={1} />}
      {workspace?.path && (
        <div className="sdlc-repo-workspace">
          <div className="sdlc-form-hint" role="status">
            {workspace.prepared ? t('sdlc_repo_ready') : t('sdlc_project_folder')}
            {workspace.branch && <> · <bdi dir="ltr">{workspace.branch}</bdi></>}
          </div>
          <button type="button" className="sdlc-repo-path" dir="ltr"
            title={t('sdlc_open_folder')} aria-label={tf('sdlc_open_folder_named', workspace.path)}
            disabled={openingWorkspace || preparing} onClick={() => openWorkspace('folder')}>
            {workspace.path}
          </button>
          <div className="sdlc-repo-workspace-actions">
            <button type="button" className="sdlc-btn sdlc-btn-secondary"
              disabled={openingWorkspace || preparing} onClick={() => openWorkspace('vscode')}>{t('sdlc_open_in_vscode')}</button>
            <button type="button" className="sdlc-btn sdlc-btn-secondary"
              disabled={openingWorkspace || preparing} onClick={() => openWorkspace('pycharm')}>{t('sdlc_open_in_pycharm')}</button>
          </div>
          {workspace.process && <small className="sdlc-form-hint">{t('sdlc_install_run_status_hint')}</small>}
          {workspaceError && <p className="sdlc-error" role="alert">{workspaceError}</p>}
        </div>
      )}
    </div>
  );
}

// Top of M3-F: one-click validate / publish / PR for every stage that has its own repository.
function StageRepoActions({ task, stages, catalog, onDone, monorepo = false }) {
  const [actionNotice, setActionNotice] = useState('');
  const [busy, setBusy] = useState(false);
  if (!stages.length) return null;
  const call = (stage, action, label, show) => {
    if (busy) return;
    const stageName = monorepo ? t('sdlc_mono_repo_heading') : stage;
    setBusy(true);
    setActionNotice('');
    fetch(`${API}/api/sdlc/tasks/${task.base_task.task_id}/github/${action}`, {
      method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ agent: stage }),
    })
      .then(readJsonOrThrow)
      .then(data => { setActionNotice(`[${label} · ${stageName}] ${show(data)}`); onDone && onDone(); })
      .catch(err => setActionNotice(`[${label} · ${stageName}] ❌ ${err.message}`))
      .finally(() => setBusy(false));
  };
  return (
    <div className="sdlc-stage-repos">
      {actionNotice && <p className="sdlc-form-hint" role="status">{actionNotice}</p>}
      {stages.map(([stage, repository]) => (
        <div key={stage} className="sdlc-project-repo-actions">
          <div className="sdlc-stage-repo-head">
            <strong>{monorepo ? t('sdlc_mono_repo_heading') : stageLabel(stage, t, catalog)}</strong>
            <span dir="ltr" className="sdlc-project-repo-target">
              {repository.url
                ? <a href={repository.url} target="_blank" rel="noreferrer">{repository.url}</a>
                : <>{t('new_repo_message')}{repository.private ? ` (${t('private')})` : ''}</>}
            </span>
          </div>
          <div className="sdlc-project-repo-buttons">
            <button disabled={busy} type="button" className="sdlc-btn sdlc-btn-secondary" onClick={() => call(stage, 'validate', 'A3 GitHubValidate', d => d.status === 'valid'
              ? tf('sdlc_access_verified', d.owner, d.repo, d.will_create ? t('sdlc_created_on_first_push') : '')
              : `❌ ${d.message}`)}>{t('sdlc_check_access_plain')}</button>
            <button disabled={busy} type="button" className="sdlc-btn sdlc-btn-secondary" onClick={() => call(stage, 'commit-push', 'A4 CommitPush', d => `✅ ${d.message}\n\nCommit: ${d.commit_sha}\nBranch: ${d.branch}\nRepo: ${d.repository_url}`)}>{t('sdlc_commit')} {t('and')} {t('sdlc_push')}</button>
            <button disabled={busy} type="button" className="sdlc-btn sdlc-btn-primary" onClick={() => call(stage, 'create-pr', 'A5 PullRequest', d => `✅ ${d.message}\n\n#${d.pr_number}\nURL: ${d.pr_url}`)}>{repository.provider === 'gitlab' ? t('sdlc_merge_request') : t('pull_request')}</button>
          </div>
        </div>
      ))}
    </div>
  );
}
