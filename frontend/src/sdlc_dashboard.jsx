import React, { useState, useEffect, useRef } from 'react';
import { 
  BarChart3, ClipboardList, RefreshCw, Users, Play, Pause, Check, CheckCircle, XCircle,
  Clock, AlertCircle, FileCode, GitBranch, GitCommit, GitPullRequest, MessageCircle, Eye,
  ChevronRight, ChevronDown, Filter, Gauge, Search, Download, Upload, Settings, Plus, X, Square, Send, ArrowRight
} from 'lucide-react';
import { canSendBack, stageLabel } from './sdlc_automation.js';
import ProjectBuilder from './project_builder.jsx';
import AIProviderConfig from './ai_provider_config.jsx';
import { UiTag } from './ui_tag';
import { ModalShell, confirmDialog, InfoHint } from './ui.jsx';
import PrioritySelect from './priority_select.jsx';
import { AutonomyFields, MetricsPanel, RiskBadge, Timeline } from './sdlc_automation.jsx';
import { withAutonomyDefaults, approvalMode } from './sdlc_automation.js';
import { GitPanel } from './release_management.jsx';
import { storedAdminHeaders } from './releases.js';
import { useTranslation } from './translation_context';
import { t, tf, getDirection, formatNumber } from "./i18n";
import { authHeaders, authJson, canAccessProject, hasAnyPermission, hasPermission, isSuperAdmin, isTeamAdmin, loadSession, saveSession } from './auth.js';
import RuntimeStatus from './runtime_status.jsx';
import { GitHubConnection, GitLabConnection, GitLabProjectPicker, useGitHubConnection, useGitLabConnection } from './gitlab.jsx';
import AgentSettingsFields from './agent_settings_fields.jsx';
import WorkflowStagePicker, { loadSharedStages } from './workflow_stages.jsx';
import WorkflowFlow from './workflow_flow.jsx';
import { ProjectStageReviews, ReviewDirectory, ReviewQueue, StageReviewDecision } from './stage_reviews.jsx';
import { DEFAULT_STAGE_CATALOG, pipelineStages, pipelineStatus, selectedStageAgent } from './workflow_stages.js';

const API = import.meta.env.VITE_API_URL || '';

// Parse a JSON response and turn HTTP errors into exceptions carrying the server's message
async function readJsonOrThrow(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || data.message || `HTTP ${response.status}`);
  return data;
}

const DEFAULT_REPOSITORY = { mode: 'none', provider: 'github', url: '', name: '', local_path: '', default_branch: 'main', private: true, github_token: '', token_saved: false, clear_token: false, gitlab_url: 'https://gitlab.com', gitlab_project_id: null, prepare_on_save: false, install_on_prepare: false, start_after_prepare: false };

export default function SDLCDashboard() {
  const { t, direction, language } = useTranslation();
  const [session, setSession] = useState(loadSession);
  const superAdmin = isSuperAdmin(session);
  const teamAdmin = isTeamAdmin(session) && !superAdmin;

  useEffect(() => {
    if (!session?.token) return;
    let active = true;
    authJson('/api/auth/me').then(fresh => {
      if (!active) return;
      const next = { ...fresh, token: session.token };
      saveSession(next);
      setSession(next);
    }).catch(() => {});
    return () => { active = false; };
  }, [session?.token]);
  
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
    { id: 'done', label: t('stage_done'), color: 'bg-green-200', icon: CheckCircle },
    { id: 'failed', label: t('stage_failed'), color: 'bg-red-200', icon: XCircle },
    { id: 'blocked', label: t('stage_blocked'), color: 'bg-gray-300', icon: Pause }
  ];
  
  const getAgentTypes = () => ({
    analysis: { label: t('agent_analyst'), color: 'bg-blue-500' },
    backend: { label: t('agent_backend_developer'), color: 'bg-purple-500' },
    n8n: { label: t('agent_n8n_engineer'), color: 'bg-indigo-500' },
    frontend: { label: t('agent_frontend_developer'), color: 'bg-pink-500' },
    qa: { label: t('agent_qa_tester'), color: 'bg-orange-500' }
  });
  
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [stageCatalog, setStageCatalog] = useState(DEFAULT_STAGE_CATALOG);
  const [stageCatalogError, setStageCatalogError] = useState('');
  const [reviewMembers, setReviewMembers] = useState([]);
  const [reviewMembersError, setReviewMembersError] = useState('');
  const [reviewToken, setReviewToken] = useState(() => sessionStorage.getItem('taskloom.reviewerToken') || '');
  const [reviewMember, setReviewMember] = useState(null);
  const [reviewRevision, setReviewRevision] = useState(0);
  const [pendingInterventions, setPendingInterventions] = useState([]);
  const [submittingInterventionId, setSubmittingInterventionId] = useState('');
  const [interventionErrors, setInterventionErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [projectNotice, setProjectNotice] = useState('');
  const [activeTab, setActiveTab] = useState('pipeline');
  // Per-stage visible task (by task id) in the pipeline view; index is derived so polling/filtering cannot make it jump.
  const [stageCursor, setStageCursor] = useState({});
  // "Report a problem" box in the task dialog (M3-A): the human's opinion that goes back to the analyst.
  const [problemText, setProblemText] = useState(null); // null = closed
  const [problemBusy, setProblemBusy] = useState(false);
  const [selectedProject, setSelectedProject] = useState('');
  const sdlcStages = pipelineStages(getSdlcStages(), projects, selectedProject, stageCatalog, tasks);
  const hasSession = Boolean(session?.token);
  const canManageProjects = !hasSession || teamAdmin;
  const adminTeams = (session?.memberships || []).filter(m => m.membership_role === 'team_admin' && m.is_active !== false);
  const [creationTeam, setCreationTeam] = useState('');
  const manages = id => !hasSession || (teamAdmin && session.team_admin_projects?.includes(id));
  const canViewAllProjects = !hasSession || superAdmin;
  const canAccessProjectById = projectId => !hasSession || canAccessProject(session, projectId);
  const canCreateTaskForProject = projectId => !hasSession
    || hasPermission(session, 'sdlc.create_tasks', { projectId });
  const canTransitionTask = projectId => !hasSession
    || hasPermission(session, 'sdlc.transition_tasks', { projectId });
  const visibleProjects = (Array.isArray(projects) ? projects : []).filter(project =>
    canViewAllProjects || canAccessProject(session, project.id)
  );
  const canCreateTask = !hasSession || visibleProjects.some(p => canCreateTaskForProject(p.id));
  const agentTypes = { ...getAgentTypes(), ...Object.fromEntries(stageCatalog.filter(row => !row.builtin)
    .map(row => [row.id, { label: row.name, color: 'bg-purple-500' }])) };
  const [selectedStatus, setSelectedStatus] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [savingProject, setSavingProject] = useState(false);
  const [projectSaveStatus, setProjectSaveStatus] = useState('');
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [creatingTask, setCreatingTask] = useState(false);
  const [newProject, setNewProject] = useState({
    id: '',
    name: '',
    description: '',
    enabled: true,
    sdlc_enabled: true,
    workflow: {
      stages: ['analysis', 'backend', 'n8n', 'frontend', 'qa'],
      sequential: true,
      allow_parallel: false,
      max_revision_attempts: 3,
      require_analysis_approval: false,
      require_final_human_approval: false
    },
    agents: {
      analysis: { 
        enabled: true, 
        knowledge_path: '',
        project_path: '',
        system_prompt: '',
        test_instructions: {},
        timeout_seconds: 300,
        max_retries: 2,
        github_config: {
          repository_url: '',
          github_token: '',
          branch: 'main',
          auto_commit: false,
          auto_push: false,
          auto_pr: false
        }
      },
      backend: { 
        enabled: true, 
        knowledge_path: '',
        project_path: '',
        system_prompt: '',
        test_instructions: {},
        timeout_seconds: 300,
        max_retries: 2,
        github_config: {
          repository_url: '',
          github_token: '',
          branch: 'main',
          auto_commit: false,
          auto_push: false,
          auto_pr: false
        }
      },
      n8n: { 
        enabled: true, 
        knowledge_path: '',
        project_path: '',
        system_prompt: '',
        test_instructions: {},
        timeout_seconds: 300,
        max_retries: 2,
        github_config: {
          repository_url: '',
          github_token: '',
          branch: 'main',
          auto_commit: false,
          auto_push: false,
          auto_pr: false
        }
      },
      frontend: { 
        enabled: true, 
        knowledge_path: '',
        project_path: '',
        system_prompt: '',
        test_instructions: {},
        timeout_seconds: 300,
        max_retries: 2,
        github_config: {
          repository_url: '',
          github_token: '',
          branch: 'main',
          auto_commit: false,
          auto_push: false,
          auto_pr: false
        }
      },
      qa: { 
        enabled: true, 
        knowledge_path: '',
        project_path: '',
        system_prompt: '',
        test_instructions: {},
        timeout_seconds: 300,
        max_retries: 2,
        github_config: {
          repository_url: '',
          github_token: '',
          branch: 'main',
          auto_commit: false,
          auto_push: false,
          auto_pr: false
        }
      }
    },
    ai_settings: {
      default_provider: 'ollama',
      default_model: 'qwen3.5:0.8b',
      stage_providers: {},
      ollama_endpoint: 'http://localhost:11434',
      codex_endpoint: '',
      claude_endpoint: ''
    }
  });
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
      setStageCatalog(current => [...definitions, ...current.filter(row => !definitions.some(item => item.id === row.id))]);
      setStageCatalogError('');
    } catch { setStageCatalogError(t('sdlc_load_stages_failed')); }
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
    fetch(`${API}/api/sdlc/review-members`, { headers: authHeaders() }).then(readJsonOrThrow).then(members => {
      if (active) {
        setReviewMembers(members);
        setReviewMembersError('');
      }
    }).catch(err => { if (active) setReviewMembersError(err.message); });
    return () => { active = false; };
  }, [activeTab, showProjectForm, canManageProjects]);
  useEffect(() => { if (showProjectForm && projectFormStep === 2) loadStageCatalog(); }, [showProjectForm, projectFormStep]);
  useEffect(() => {
    if (!newProject.workflow.stages.includes(activeAgentTab)) setActiveAgentTab(newProject.workflow.stages[0] || 'analysis');
  }, [newProject.workflow.stages, activeAgentTab]);
  const changeWorkflowStages = (stages, created) => setNewProject(current => {
    const agents = { ...current.agents };
    for (const stage of stages) {
      if (current.workflow.stages.includes(stage) && agents[stage]) continue;
      const definition = (created?.id === stage ? created : stageCatalog.find(row => row.id === stage))
        || { id: stage, name: stage, report_only: true };
      agents[stage] = selectedStageAgent(definition, agents[stage]);
    }
    const stage_review_roles = Object.fromEntries(
      Object.entries(current.workflow.stage_review_roles || {}).filter(([stage]) => stages.includes(stage))
    );
    return { ...current, agents, workflow: { ...current.workflow, stages, stage_review_roles } };
  });
  const [selectedTask, setSelectedTask] = useState(null);
  function changeReviewToken(token) {
    setReviewToken(token);
    setReviewMember(null);
    if (token) sessionStorage.setItem('taskloom.reviewerToken', token);
    else sessionStorage.removeItem('taskloom.reviewerToken');
  }

  function updateReviewedTask(task) {
    setSelectedTask(task);
    setReviewRevision(current => current + 1);
    loadSDLCData({ quiet: true });
  }
  // The polling interval is created once, so it reads the open task through a ref.
  const selectedTaskIdRef = useRef(null);
  const pollingRef = useRef(false);
  useEffect(() => { selectedTaskIdRef.current = selectedTask?.base_task?.task_id ?? null; }, [selectedTask]);
  const [githubCredentials, setGithubCredentials] = useState({
    backend: { url: '', token: '', showToken: false },
    n8n: { url: '', token: '', showToken: false },
    frontend: { url: '', token: '', showToken: false }
  });
  const [agentGithubDialogs, setAgentGithubDialogs] = useState({
    backend: false,
    n8n: false,
    frontend: false
  });
  
  // Load SDLC data
  useEffect(() => {
    loadSDLCData();
    const poll = () => {
      if (!document.hidden && !pollingRef.current) loadSDLCData({ quiet: true, includeProjects: false });
    };
    const interval = setInterval(poll, 15000);
    document.addEventListener('visibilitychange', poll);
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', poll); };
  }, [selectedStatus, selectedProject]);
  
  async function loadSDLCData({ quiet = false, includeProjects = true } = {}) {
    if (quiet && pollingRef.current) return;
    if (quiet) pollingRef.current = true;
    try {
      if (!quiet) setLoading(true);
      
      // Load tasks with filters
      let tasksUrl = `${API}/api/sdlc/tasks`;
      const params = [];
      if (selectedStatus) params.push(`status=${selectedStatus}`);
      if (selectedProject) params.push(`project=${selectedProject}`);
      if (params.length > 0) {
        tasksUrl += '?' + params.join('&');
      }
      
      const tasksResponse = await fetch(tasksUrl, { headers: authHeaders() });
      if (!tasksResponse.ok) throw new Error(t('sdlc_error_loading_tasks'));
      const tasksData = await tasksResponse.json();
      
      // Load projects
      let projectsData;
      if (includeProjects) {
        const projectsResponse = await fetch(`${API}/api/sdlc/projects`, { headers: authHeaders() });
        if (!projectsResponse.ok) throw new Error(t('sdlc_error_loading_projects'));
        projectsData = await projectsResponse.json();
      }
      
      // Load pending interventions
      const interventionsResponse = await fetch(`${API}/api/sdlc/human-inbox/pending`, { headers: authHeaders() });
      if (interventionsResponse.ok) {
        const interventionsData = await interventionsResponse.json();
        setPendingInterventions(interventionsData);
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
  
  const filteredTasks = safeTasks.filter(task => {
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
  
  // Group tasks by status for pipeline view
  const tasksByStatus = sdlcStages.reduce((acc, stage) => {
    acc[stage.id] = filteredTasks.filter(task => pipelineStatus(task) === stage.id);
    return acc;
  }, {});
  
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
    return sdlcStages.find(stage => stage.id === stageId) || sdlcStages[0];
  };
  
  // Get agent info
  const getAgentInfo = (agentType) => {
    return agentTypes[agentType] || { label: t('unknown'), color: 'bg-gray-500' };
  };
  
  // Handle task transition
  const handleTransition = async (taskId, stage) => {
    try {
      const response = await fetch(`${API}/api/sdlc/tasks/${taskId}/transition`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ task_id: taskId, stage, force: false })
      });
      
      if (!response.ok) throw new Error(t('sdlc_error_stage_transition'));
      
      await loadSDLCData();
    } catch (err) {
      setError(err.message);
    }
  };
  
  // Final human sign-off for a task that finished every stage
  const handleApprove = async (taskId) => {
    try {
      // The server merges the task branch into develop first; a conflict or Git failure comes back as 409 and the
      // task stays "waiting for final approval".
      const response = await fetch(`${API}/api/sdlc/tasks/${taskId}/approve`, { method: 'POST', headers: authHeaders(storedAdminHeaders()) });
      const updated = await readJsonOrThrow(response);
      setSelectedTask(current => (current && current.base_task.task_id === taskId ? updated : current));
      await loadSDLCData();
    } catch (err) {
      setError(err.message);
    }
  };

  // Re-run the stage a failed task stopped in ("restore" the task to work).
  const handleRetryStage = async (task) => {
    const taskId = task.base_task.task_id;
    try {
      const response = await fetch(`${API}/api/sdlc/tasks/${taskId}/transition`, {
        method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ task_id: taskId, stage: task.current_stage, force: true }),
      });
      const updated = await readJsonOrThrow(response);
      setSelectedTask(current => (current && current.base_task.task_id === taskId ? updated : current));
      await loadSDLCData();
    } catch (err) {
      setError(tf('sdlc_rerun_stage_error', err.message));
    }
  };

  // The human wrote that the result has a problem: the analyst runs again with that opinion, then a human re-approves.
  const handleSendBack = async (task) => {
    const taskId = task.base_task.task_id;
    setProblemBusy(true);
    try {
      const response = await fetch(`${API}/api/sdlc/tasks/${taskId}/send-back`, {
        method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ feedback: problemText }),
      });
      const updated = await readJsonOrThrow(response);
      setSelectedTask(current => (current && current.base_task.task_id === taskId ? updated : current));
      setProblemText(null);
      await loadSDLCData();
    } catch (err) {
      setError(tf('sdlc_refer_to_analysis_error', err.message));
    } finally {
      setProblemBusy(false);
    }
  };

  // Delete one task (refused by the server while one of its stages is running).
  const handleDeleteTask = async (task) => {
    const taskId = task.base_task.task_id;
    if (!await confirmDialog(tf('sdlc_delete_task_confirm', task.title || taskId))) return;
    try {
      await readJsonOrThrow(await fetch(`${API}/api/sdlc/tasks/${taskId}`, { method: 'DELETE', headers: authHeaders() }));
      setSelectedTask(null);
      await loadSDLCData();
    } catch (err) {
      setError(tf('sdlc_delete_task_error', err.message));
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
  
  // Create new SDLC task
  const handleCreateTask = async () => {
    if (creatingTask) return;
    if (!newTask.title.trim() || !newTask.project_id.trim() || !newTask.description.trim()) {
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
          split_task: Boolean(newTask.split_task),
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

      await loadSDLCData();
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
          throw Error(tf('sdlc_review_stage_must_be_enabled', stageLabel(stage, t, stageCatalog)));
        if (!newProject.workflow.review_role_members?.[role])
          throw Error(tf('sdlc_reviewer_role_and_member_required', stageLabel(stage, t, stageCatalog)));
      }
      for (const [stage, agent] of Object.entries(newProject.agents || {})) {
        const repo = agent.repository;
        if (!agent.enabled || repo?.provider !== 'gitlab' || repo.mode === 'none') continue;
        if (!repo.url || !repo.gitlab_project_id) throw Error(tf('sdlc_stage_gitlab_repo_required', stage));
        if (repo.prepare_on_save && repo.install_on_prepare && !agent.setup_command?.trim())
          throw Error(tf('sdlc_stage_install_command_required', stage));
        if (repo.prepare_on_save && repo.start_after_prepare && !agent.run_command?.trim())
          throw Error(tf('sdlc_stage_run_command_required', stage));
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
        const updated = { ...await authJson('/api/auth/me'), token: session.token };
        setSession(updated);
        saveSession(updated);
      }
      setNewProject(saved);
      setProjects(current => [...current.filter(project => project.id !== saved.id), saved]);
      for (const [stage, agent] of Object.entries(saved.agents || {})) {
        const repo = agent.repository;
        if (!agent.enabled || repo?.mode === 'none' || !repo?.prepare_on_save) continue;
        setProjectSaveStatus(tf('sdlc_project_saved_preparing', stage));
        try {
          await readJsonOrThrow(await fetch(`${API}/api/sdlc/projects/${encodeURIComponent(saved.id)}/agents/${stage}/repository/prepare`, {
            method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ install: !!repo.install_on_prepare, start: !!repo.start_after_prepare }),
          }));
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
      setNewProject({
        id: '',
        name: '',
        description: '',
        enabled: true,
        sdlc_enabled: true,
        workflow: {
          stages: ['analysis', 'backend', 'n8n', 'frontend', 'qa'],
          sequential: true,
          allow_parallel: false,
          max_revision_attempts: 3,
          require_analysis_approval: false,
          require_final_human_approval: false
        },
        agents: {
          analysis: { 
            enabled: true, 
            knowledge_path: '',
            project_path: '',
            system_prompt: '',
            test_instructions: {},
            timeout_seconds: 300,
            max_retries: 2
          },
          backend: { 
            enabled: true, 
            knowledge_path: '',
            project_path: '',
            system_prompt: '',
            test_instructions: {},
            timeout_seconds: 300,
            max_retries: 2
          },
          n8n: { 
            enabled: true, 
            knowledge_path: '',
            project_path: '',
            system_prompt: '',
            test_instructions: {},
            timeout_seconds: 300,
            max_retries: 2
          },
          frontend: { 
            enabled: true, 
            knowledge_path: '',
            project_path: '',
            system_prompt: '',
            test_instructions: {},
            timeout_seconds: 300,
            max_retries: 2
          },
          qa: { 
            enabled: true, 
            knowledge_path: '',
            project_path: '',
            system_prompt: '',
            test_instructions: {},
            timeout_seconds: 300,
            max_retries: 2
          }
        },
        ai_settings: {
          default_provider: 'ollama',
          default_model: 'qwen3.5:0.8b',
          stage_providers: {},
          ollama_endpoint: 'http://localhost:11434',
          codex_endpoint: '',
          claude_endpoint: ''
        }
      });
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
      workflow: project.workflow || {
        stages: ['analysis', 'backend', 'n8n', 'frontend', 'qa'],
        sequential: true,
        allow_parallel: false,
        max_revision_attempts: 3,
        require_analysis_approval: false,
        require_final_human_approval: false
      },
      agents: processedAgents,
      ai_settings: project.ai_settings || {
        default_provider: 'ollama',
        default_model: project.model_settings?.default_model || 'qwen3.5:0.8b',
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
    setShowProjectForm(true);
  };

  // Load full task details with agent results
  const handleViewTask = async (task) => {
    try {
      const response = await fetch(`${API}/api/sdlc/tasks/${task.base_task.task_id}`, { headers: authHeaders() });
      if (!response.ok) throw new Error(t('sdlc_error_loading_task'));
      const fullTask = await response.json();
      setProblemText(null);
      setSelectedTask(fullTask);
    } catch (err) {
      setError(err.message);
    }
  };

  // Handle create task from project
  const handleCreateTaskFromProject = (project) => {
    if (!canCreateTaskForProject(project.id)) return;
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
  
  return (
    <div className="sdlc-dashboard" dir={direction}>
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
              onClick={() => setShowTaskForm(true)}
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
                <small style={{fontSize:'11px', color:'#899087'}}>{t('task_enters_analysis')}</small>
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
                  onChange={(e) => setNewTask({...newTask, project_id: e.target.value})}
                >
                  <option value="">{t('select_project_placeholder')}</option>
                  {visibleProjects.filter(p => p.enabled && p.sdlc_enabled).map(project => (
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
                <input type="checkbox" aria-label={t('split_task_option')} checked={Boolean(newTask.split_task)} onChange={e => setNewTask({...newTask, split_task: e.target.checked})} />
                <span className="task-split-option-body">
                  <strong>{t('split_task_option_title')}</strong>
                  <small>{t('split_task_option')}</small>
                </span>
              </label>
              {newTask.project_id && (() => {
                const proj = visibleProjects.find(p => p.id === newTask.project_id);
                if (!proj) return null;
                const stages = proj.workflow?.stages || [];
                return (
                  <div className="sdlc-task-pipeline-preview">
                    <small>{t('execution_stages_in_project')}</small>
                    <div className="sdlc-pipeline-chips">
                      {stages.map((stage, i) => (
                        <span key={stage} className="sdlc-pipeline-chip">
                          {i > 0 && <span className="sdlc-chip-arrow" aria-hidden="true"><ArrowRight size={12} /></span>}
                          {stageLabel(stage, t, stageCatalog)}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })()}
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
                disabled={creatingTask || !newTask.title.trim() || !newTask.project_id.trim() || !newTask.description.trim()}
              >
                <Play size={14} />
                {creatingTask ? t('sdlc_creating') : t('create_and_start_analysis')}
              </button>
            </div>
          </div>
        </ModalShell>
      )}
      
      {/* Stats cards */}
      <div className="sdlc-stats-grid">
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
      </div>
      
      {/* Navigation tabs */}
      <div className="sdlc-tabs">
        <button 
          className={`sdlc-tab ${activeTab === 'pipeline' ? 'active' : ''}`}
          onClick={() => setActiveTab('pipeline')}
        >
          <BarChart3 size={16} />
          {t('pipeline')}
        </button>
        
        <button 
          className={`sdlc-tab ${activeTab === 'tasks' ? 'active' : ''}`}
          onClick={() => setActiveTab('tasks')}
        >
          <ClipboardList size={16} />
          {t('all_tasks')}
        </button>
        
        <button 
          className={`sdlc-tab ${activeTab === 'interventions' ? 'active' : ''}`}
          onClick={() => setActiveTab('interventions')}
        >
          <MessageCircle size={16} />
          {t('human_requests')}
          {pendingInterventions.length + orphanedReviews.length > 0 && (
            <span className="sdlc-badge">{pendingInterventions.length + orphanedReviews.length}</span>
          )}
        </button>
        <button className={`sdlc-tab ${activeTab === 'reviews' ? 'active' : ''}`} onClick={() => setActiveTab('reviews')}>
          <Eye size={16} /> {t('stage_reviews_title')}</button>
        {!hasSession && canManageProjects && (
          <button className={`sdlc-tab ${activeTab === 'review-members' ? 'active' : ''}`} onClick={() => setActiveTab('review-members')}>
            <Users size={16} /> {t('team_members_and_roles')}</button>
        )}
        
        <button 
          className={`sdlc-tab ${activeTab === 'projects' ? 'active' : ''}`}
          onClick={() => setActiveTab('projects')}
        >
          <Settings size={16} />
          {t('projects')}
        </button>

        <button
          className={`sdlc-tab ${activeTab === 'metrics' ? 'active' : ''}`}
          onClick={() => setActiveTab('metrics')}
        >
          <Gauge size={16} />
          {t('metrics')}
        </button>
      </div>
      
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
          <select 
            value={selectedProject}
            onChange={(e) => setSelectedProject(e.target.value)}
          >
            <option value="">{t('all_projects')}</option>
            {visibleProjects.map(project => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
          
          <select 
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
          >
            <option value="">{t('all_statuses')}</option>
            {sdlcStages.map(stage => (
              <option key={stage.id} value={stage.id}>
                {stage.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      )}
      
      {/* Pipeline view */}
      {activeTab === 'pipeline' && (
        <div className="sdlc-pipeline">
          <div className="sdlc-pipeline-header">
            <h2>{t('sdlc_pipeline')}</h2>
            <p>{t('tasks_by_stage')}</p>
          </div>
          
          <div className="sdlc-pipeline-stages">
            {sdlcStages.map(stage => {
              const stageTasks = tasksByStatus[stage.id] || [];
              const StageIcon = stage.icon;
              const foundIndex = stageTasks.findIndex(t => t.base_task.id === stageCursor[stage.id]);
              const currentIndex = foundIndex >= 0 ? foundIndex : 0;
              const currentTask = stageTasks[currentIndex];
              const moveStage = (event, offset) => {
                event.stopPropagation();
                const target = stageTasks[currentIndex + offset];
                if (target) setStageCursor(prev => ({ ...prev, [stage.id]: target.base_task.id }));
              };

              return (
                <div key={stage.id} className="sdlc-pipeline-stage">
                  <div className={`sdlc-stage-header ${stage.color}`}>
                    <StageIcon size={18} />
                    <h3>{stage.label}</h3>
                    <span className="sdlc-stage-count">
                      {formatNumber(stageTasks.length, language)}
                    </span>
                  </div>
                  
                  <div className="sdlc-stage-tasks">
                    {stageTasks.length === 0 ? (
                      <div className="sdlc-empty-stage">{t('no_tasks_in_stage')}</div>
                    ) : (
                      [currentTask].map(task => (
                        <div key={task.base_task.id} className="sdlc-pipeline-task" onClick={() => handleViewTask(task)} style={{cursor: 'pointer'}}>
                          <div className="sdlc-task-header">
                            <span className="sdlc-task-id">{task.base_task.task_id}</span>
                            <span className={`sdlc-priority-dot sdlc-priority-${task.priority || 'medium'}`} title={task.priority}></span>
                          </div>
                          <p className="sdlc-task-title">{task.title || task.base_task.session_name}</p>
                          {task.stage_review && <span className="sdlc-badge">{t('stage_revision')} {stageLabel(task.stage_review.stage, t, stageCatalog)} · {stageLabel(task.stage_review.role, t, stageCatalog)}
                          </span>}
                          <div className="sdlc-task-meta">
                            <span className="sdlc-task-project">{task.project_config_id}</span>
                            {task.current_agent && (
                              <span className="sdlc-task-agent-badge">
                                {getAgentInfo(task.current_agent).label}
                              </span>
                            )}
                          </div>
                          <div className="sdlc-task-footer">
                            <span className="sdlc-task-time">{formatDate(task.updated_at)}</span>
                            {task.revision_count > 0 && (
                              <span className="sdlc-task-revisions">
                                <RefreshCw size={10} />
                                {task.revision_count}
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                    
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
            })}
          </div>
        </div>
      )}
      
      {/* Tasks list view */}
      {activeTab === 'tasks' && (
        <div className="sdlc-tasks-list">
          <div className="sdlc-tasks-header">
            <h2>{t('all_sdlc_tasks')}</h2>
            <p>{t('all_tasks_full_details')}</p>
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
                            <span>{stage.label}</span>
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
          <ReviewDirectory members={reviewMembers} catalog={stageCatalog} t={t}
            onCreated={member => setReviewMembers(current => [...current, member])} />
        </>
      )}

      {/* Human interventions view */}
      {activeTab === 'interventions' && (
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
                    <button className="sdlc-btn sdlc-btn-primary" onClick={() => handleRetryStage(task)}>
                      <RefreshCw size={14} /> {t('sdlc_recover_and_rerun_stage')}</button>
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
      {selectedTask && (
        <ModalShell label={t('sdlc_task_details')} onClose={() => { setSelectedTask(null); }}>
          <div className="sdlc-task-detail-modal" data-ui="M3">
            <div className="sdlc-form-header">
              <div>
                <h3>{selectedTask.title || selectedTask.base_task.session_name} <UiTag id="M3" name="TaskDetail"/></h3>
                <small style={{fontSize:'11px', color:'#899087'}}>
                  {selectedTask.base_task.task_id} · {projects.find(project => project.id === selectedTask.project_config_id)?.name || selectedTask.project_config_id}
                </small>
              </div>
              <button type="button" className="sdlc-form-close" onClick={() => setSelectedTask(null)}>
                <X size={20} />
              </button>
            </div>

            <div className="sdlc-form-body">
              {/* Status badges */}
              <div style={{display:'flex', gap:'8px', flexWrap:'wrap', marginBottom:'12px'}}>
                <UiTag id="M3-A" name="Status"/>
                {(() => {
                  const stage = getStageInfo(pipelineStatus(selectedTask));
                  const StageIcon = stage.icon;
                  return (
                    <span className="sdlc-stage-badge">
                      <StageIcon size={13} />
                      {stage.label}
                    </span>
                  );
                })()}
                <span className={`sdlc-badge ${selectedTask.sdlc_status === 'done' ? 'green' : selectedTask.sdlc_status === 'failed' ? 'gray' : 'blue'}`}>
                  {selectedTask.sdlc_status}
                </span>
                {selectedTask.priority && (
                  <span style={{fontSize:'11px', fontWeight:600, color: {low:'#6b8d72',medium:'#d97706',high:'#ea580c',critical:'#dc2626'}[selectedTask.priority]}}>{t('priority_colon')} {{low:t('low_priority'),medium:t('risk_medium'),high:t('high_priority'),critical:t('critical_priority')}[selectedTask.priority]}
                  </span>
                )}
                {selectedTask.jira_issue_key && (
                  <a className="sdlc-jira-link" href={selectedTask.jira_issue_url || '#'} target="_blank" rel="noreferrer" title={t('create_task_jira_issue')}>
                    {selectedTask.jira_issue_key}
                  </a>
                )}
                {canTransitionTask(selectedTask.project_config_id) && selectedTask.sdlc_status === 'created' && selectedTask.current_stage && (
                  <button type="button" className="sdlc-btn sdlc-btn-primary" onClick={() => handleRetryStage(selectedTask)}>
                    <Play size={14} /> {t('sdlc_start_stage')} {selectedTask.current_stage}
                  </button>
                )}
                {manages(selectedTask.project_config_id) && selectedTask.sdlc_status === 'pending_approval' && (
                  <button type="button" className="sdlc-btn sdlc-btn-primary" onClick={() => handleApprove(selectedTask.base_task.task_id)}>
                    <CheckCircle size={14} /> {t('approve_and_merge')}</button>
                )}
                {canTransitionTask(selectedTask.project_config_id) && selectedTask.sdlc_status === 'failed' && (
                  <>
                    {selectedTask.part_push_failed && (
                      <button type="button" className="sdlc-btn sdlc-btn-primary" onClick={() => handleTransition(selectedTask.base_task.task_id, selectedTask.current_stage)}>
                        <RefreshCw size={14} /> {t('split_task_retry')}
                      </button>
                    )}
                    {selectedTask.current_stage && (
                      <button type="button" className="sdlc-btn sdlc-btn-primary" onClick={() => handleRetryStage(selectedTask)}>
                        <RefreshCw size={14} /> {t('sdlc_rerun_stage')} {selectedTask.current_stage}
                      </button>
                    )}
                    <button type="button" className="sdlc-btn sdlc-btn-secondary" onClick={() => handleDeleteTask(selectedTask)}>
                      <X size={14} /> {t('sdlc_delete_task')}</button>
                  </>
                )}
                {!selectedTask.stage_review && canSendBack(selectedTask) && problemText === null && (
                  <button type="button" className="sdlc-btn sdlc-btn-secondary" onClick={() => setProblemText('')}>
                    <MessageCircle size={14} /> {t('sdlc_issue_refer_to_analysis')}</button>
                )}
              </div>

              {!selectedTask.stage_review && canSendBack(selectedTask) && problemText !== null && (
                <div className="sdlc-send-back" role="group" aria-label={t('sdlc_refer_to_analysis')}>
                  <label htmlFor="sdlc-send-back-text">{t('sdlc_issue_comment_label')}</label>
                  <textarea id="sdlc-send-back-text" className="sdlc-send-back-text" rows={4} dir="auto" autoFocus
                    maxLength={4000} value={problemText} onChange={event => setProblemText(event.target.value)}
                    placeholder={t('sdlc_issue_comment_placeholder')} />
                  <div className="sdlc-send-back-actions">
                    <button type="button" className="sdlc-btn sdlc-btn-primary" disabled={problemBusy || !problemText.trim()}
                      onClick={() => handleSendBack(selectedTask)}>
                      <Send size={14} /> {problemBusy ? t('sdlc_sending') : t('sdlc_send_to_analyst')}
                    </button>
                    <button type="button" className="sdlc-btn sdlc-btn-secondary" disabled={problemBusy} onClick={() => setProblemText(null)}>{t('cancel')}</button>
                    <small>{t('sdlc_reanalysis_approval_note')}</small>
                  </div>
                </div>
              )}

              {Object.entries(selectedTask.repos || {}).map(([path, repo]) => (
                <GitPanel key={path} taskId={selectedTask.base_task.task_id} repoPath={path} branch={repo.branch}
                  baseBranch={repo.base_branch || 'sandbox'} commitSha={repo.commit_sha} integration={repo.integration} />
              ))}

              <RiskBadge risk={selectedTask.risk} />

              {(selectedTask.transition_reason || selectedTask.revision_count > 0) && (
                <div className="sdlc-detail-section sdlc-detail-status">
                  {selectedTask.transition_reason && <p>{selectedTask.transition_reason}</p>}
                  {selectedTask.revision_count > 0 && <p>{t('sdlc_review_count')} {selectedTask.revision_count}</p>}
                </div>
              )}

              <Timeline events={selectedTask.timeline} />

              {/* Questions stages asked the analyst (and the human, through the analyst) */}
              {(selectedTask.stage_questions || []).length > 0 && (
                <div className="sdlc-detail-section">
                  <h4>{t('sdlc_stage_qa')}{selectedTask.stage_questions.length}) <UiTag id="M3-Q" name="StageQuestions"/></h4>
                  {selectedTask.stage_questions.map(q => (
                    <div key={q.id} className="sdlc-agent-result-card">
                      <div className="sdlc-agent-result-header">
                        <span className="sdlc-agent-result-badge">{stageLabel(q.asking_stage, t, stageCatalog)} {t('stage_question_to_analysis')}</span>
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
                  <h4>{t('sdlc_live_agent_output')} {selectedTask.current_stage} <UiTag id="M3-B" name="LiveOutput"/></h4>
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
              {selectedTask.description && (
                <div className="sdlc-detail-section">
                  <h4>{t('task_description_field')}<UiTag id="M3-C" name="Description"/></h4>
                  <p className="sdlc-detail-text" dir="auto">{selectedTask.description}</p>
                </div>
              )}

              {/* Agent results */}
              {Object.keys(selectedTask.agent_results || {}).length > 0 && (
                <div className="sdlc-detail-section">
                  <h4>{t('agent_results')} ({Object.keys(selectedTask.agent_results).length}) <UiTag id="M3-D" name="AgentResults"/></h4>
                  {Object.entries(selectedTask.agent_results).map(([agentKey, result]) => (
                    <div key={agentKey} className="sdlc-agent-result-card">
                      <div className="sdlc-agent-result-header">
                        <span className={`sdlc-agent-result-badge ${result.status}`}>{agentKey}</span>
                        <span className="sdlc-agent-result-status">{result.status}</span>
                      </div>
                      {result.summary && (
                        <p className="sdlc-agent-result-summary" dir="auto">{result.summary}</p>
                      )}
                      {result.changes && result.changes.length > 0 && (
                        <div className="sdlc-agent-changes">
                          <small>{t('sdlc_changes_count')}{result.changes.length}):</small>
                          <ul>
                            {result.changes.map((c, i) => (
                              <li key={i}>
                                <div className="sdlc-change-file" dir="ltr"><code>{c.file}</code>{c.kind ? <em className="sdlc-change-kind">{c.kind}</em> : null}</div>
                                {c.description ? <div className="sdlc-change-desc" dir="auto">{c.description}</div> : null}
                              </li>
                            ))}
                          </ul>
                        </div>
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

              {selectedTask.stage_review && (
                <StageReviewDecision key={selectedTask.stage_review.id} taskId={selectedTask.base_task.task_id}
                  review={selectedTask.stage_review} member={reviewMember} members={reviewMembers} catalog={stageCatalog}
                  token={reviewToken} t={t} onDecision={updateReviewedTask}
                  canDecide={hasPermission(session, 'human_review.respond', {
                    projectId: selectedTask.project_config_id, stageId: selectedTask.stage_review.stage,
                  })} />
              )}

              {/* Metadata */}
              <div className="sdlc-detail-section">
                <h4>{t('sdlc_run_info')} <UiTag id="M3-E" name="RunInfo"/></h4>
                <div className="sdlc-review-row"><span>{t('current_stage')}</span><span>{selectedTask.current_stage}</span></div>
                <div className="sdlc-review-row"><span>{t('sdlc_current_agent')}</span><span>{selectedTask.current_agent}</span></div>
                <div className="sdlc-review-row"><span>{t('revision_count')}</span><span>{selectedTask.revision_count}</span></div>
                <div className="sdlc-review-row"><span>{t('release_history_col_created')}</span><span>{formatDate(selectedTask.created_at)}</span></div>
                <div className="sdlc-review-row"><span>{t('sdlc_last_update')}</span><span>{formatDate(selectedTask.updated_at)}</span></div>
              </div>

              {/* GitHub Integration for agents */}
              {canManageProjects && (
              <div className="sdlc-detail-section">
                <h4>{t('github_operations')} <UiTag id="M3-F" name="GitHub"/></h4>
                <div style={{padding: '12px 14px', fontSize: '12px', color: '#384239'}}>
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
                  <StageRepoActions task={selectedTask} project={projects.find(p => p.id === selectedTask.project_config_id)} onDone={loadSDLCData} />
                  <p className="sdlc-intervention-hint">{t('sdlc_github_blank_uses_agent')} <code dir="ltr">github_config</code> {t('sdlc_github_blank_agent_project')} <code dir="ltr">GITHUB_TOKEN</code> {t('sdlc_github_token_not_stored')}</p>
                  {['backend', 'n8n', 'frontend'].map(agent => (
                    <div key={agent} style={{marginBottom: '16px', borderBottom: '1px solid #e2e3dd', paddingBottom: '12px'}}>
                      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px'}}>
                        <strong>{stageLabel(agent, t, stageCatalog)} ({t('agent')})</strong>
                        <button
                          onClick={() => setAgentGithubDialogs({...agentGithubDialogs, [agent]: !agentGithubDialogs[agent]})}
                          style={{padding: '4px 12px', fontSize: '11px', background: '#173f2b', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer'}}
                        >
                          {agentGithubDialogs[agent] ? t('close') : t('sdlc_github_settings')}
                        </button>
                      </div>
                      
                      {agentGithubDialogs[agent] && (
                        <div style={{background: '#f5f7f4', padding: '12px', borderRadius: '6px', marginTop: '8px'}}>
                          <div style={{marginBottom: '10px'}}>
                            <label style={{display: 'block', fontSize: '11px', fontWeight: 600, marginBottom: '4px', color: '#50574f'}}>{t('sdlc_github_repository_url')}</label>
                            <input
                              type="text"
                              placeholder="https://github.com/user/repo"
                              dir="ltr"
                              value={githubCredentials[agent].url}
                              onChange={(e) => setGithubCredentials({
                                ...githubCredentials,
                                [agent]: {...githubCredentials[agent], url: e.target.value}
                              })}
                              style={{width: '100%', padding: '8px', fontSize: '12px', border: '1px solid #d9dcd4', borderRadius: '6px', fontFamily: 'monospace'}}
                            />
                          </div>
                          
                          <div style={{marginBottom: '10px'}}>
                            <label style={{display: 'block', fontSize: '11px', fontWeight: 600, marginBottom: '4px', color: '#50574f'}}>{t('github_token_pat')}</label>
                            <div style={{display: 'flex', gap: '8px'}}>
                              <input
                                type={githubCredentials[agent].showToken ? "text" : "password"}
                                placeholder="ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                                dir="ltr"
                                value={githubCredentials[agent].token}
                                onChange={(e) => setGithubCredentials({
                                  ...githubCredentials,
                                  [agent]: {...githubCredentials[agent], token: e.target.value}
                                })}
                                style={{flex: 1, padding: '8px', fontSize: '12px', border: '1px solid #d9dcd4', borderRadius: '6px', fontFamily: 'monospace'}}
                              />
                              <button
                                onClick={() => setGithubCredentials({
                                  ...githubCredentials,
                                  [agent]: {...githubCredentials[agent], showToken: !githubCredentials[agent].showToken}
                                })}
                                style={{padding: '8px 10px', fontSize: '11px', background: '#e8ede4', border: 'none', borderRadius: '6px', cursor: 'pointer'}}
                              >
                                {githubCredentials[agent].showToken ? '🙈' : '👁️'}
                              </button>
                            </div>
                            <small style={{display: 'block', color: '#899087', marginTop: '4px'}}>
                              {t('sdlc_github_token_create_hint')}
                            </small>
                          </div>
                          
                          <div style={{display: 'flex', gap: '8px'}}>
                            <button
                              onClick={() => {
                                // Save credentials and validate
                                setError('');
                                setProjectNotice('');
                                fetch(`${API}/api/sdlc/tasks/${selectedTask.base_task.task_id}/github/validate`, {
                                  method: 'POST',
                                  headers: authHeaders({'Content-Type': 'application/json'}),
                                  body: JSON.stringify({
                                    agent: agent,
                                    repo_url: githubCredentials[agent].url,
                                    github_token: githubCredentials[agent].token
                                  })
                                })
                                .then(readJsonOrThrow)
                                .then(data => {
                                  if (data.status === 'valid') {
                                    setProjectNotice(tf('sdlc_github_validated_log', data.owner, data.repo));
                                  } else {
                                    setError(tf('sdlc_github_validate_error_log', data.message));
                                  }
                                })
                                .catch(err => setError(tf('sdlc_github_validate_error_log', err.message)));
                              }}
                              style={{flex: 1, padding: '8px 12px', fontSize: '11px', background: '#173f2b', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer'}}
                            >{t('sdlc_check_access')}</button>
                            <button
                              onClick={() => {
                                // Commit and push
                                setError('');
                                setProjectNotice('');
                                fetch(`${API}/api/sdlc/tasks/${selectedTask.base_task.task_id}/github/commit-push`, {
                                  method: 'POST',
                                  headers: authHeaders({'Content-Type': 'application/json'}),
                                  body: JSON.stringify({
                                    agent: agent,
                                    repo_url: githubCredentials[agent].url,
                                    github_token: githubCredentials[agent].token
                                  })
                                })
                                .then(readJsonOrThrow)
                                .then(data => {
                                  setProjectNotice(`[A4 CommitPush] ${data.message}\n\nCommit: ${data.commit_sha}\nBranch: ${data.branch}`);
                                  loadSDLCData();
                                })
                                .catch(err => setError(tf('sdlc_commit_push_error_log', err.message)));
                              }}
                              style={{flex: 1, padding: '8px 12px', fontSize: '11px', background: '#6b8d72', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer'}}
                            >{t('sdlc_commit_and_push')}</button>
                            <button
                              onClick={() => {
                                // Create PR
                                setError('');
                                setProjectNotice('');
                                fetch(`${API}/api/sdlc/tasks/${selectedTask.base_task.task_id}/github/create-pr`, {
                                  method: 'POST',
                                  headers: authHeaders({'Content-Type': 'application/json'}),
                                  body: JSON.stringify({
                                    agent: agent,
                                    repo_url: githubCredentials[agent].url,
                                    github_token: githubCredentials[agent].token
                                  })
                                })
                                .then(readJsonOrThrow)
                                .then(data => {
                                  setProjectNotice(`[A5 PullRequest] ${data.message}\n\nPR #${data.pr_number}\nURL: ${data.pr_url}`);
                                  loadSDLCData();
                                })
                                .catch(err => setError(tf('sdlc_pull_request_error_log', err.message)));
                              }}
                              style={{flex: 1, padding: '8px 12px', fontSize: '11px', background: '#d97706', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer'}}
                            >
                              🔀 {t('pull_request')}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              )}
            </div>

            <div className="sdlc-form-actions">
              <button className="sdlc-btn sdlc-btn-primary" onClick={() => setSelectedTask(null)}>{t('close')}</button>
            </div>
          </div>
        </ModalShell>
      )}

      {/* Projects view */}
      {activeTab === 'metrics' && <MetricsPanel project={selectedProject} stageCatalog={stageCatalog} />}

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
                setNewProject({
                  id: '',
                  name: '',
                  description: '',
                  enabled: true,
                  sdlc_enabled: true,
                  workflow: {
                    stages: ['analysis', 'backend', 'n8n', 'frontend', 'qa'],
                    sequential: true,
                    allow_parallel: false,
                    max_revision_attempts: 3,
                    require_analysis_approval: false,
                    require_final_human_approval: false
                  },
                  agents: {
                    analysis: { 
                      enabled: true, 
                      knowledge_path: '',
                      project_path: '',
                      system_prompt: '',
                      test_instructions: {},
                      timeout_seconds: 300,
                      max_retries: 2
                    },
                    backend: { 
                      enabled: true, 
                      knowledge_path: '',
                      project_path: '',
                      system_prompt: '',
                      test_instructions: {},
                      timeout_seconds: 300,
                      max_retries: 2
                    },
                    n8n: { 
                      enabled: true, 
                      knowledge_path: '',
                      project_path: '',
                      system_prompt: '',
                      test_instructions: {},
                      timeout_seconds: 300,
                      max_retries: 2
                    },
                    frontend: { 
                      enabled: true, 
                      knowledge_path: '',
                      project_path: '',
                      system_prompt: '',
                      test_instructions: {},
                      timeout_seconds: 300,
                      max_retries: 2
                    },
                    qa: { 
                      enabled: true, 
                      knowledge_path: '',
                      project_path: '',
                      system_prompt: '',
                      test_instructions: {},
                      timeout_seconds: 300,
                      max_retries: 2
                    }
                  }
                });
                setIsEditingProject(false);
                setEditingProjectId('');
                setAiOnlyEdit(false);
                setProjectFormStep(1);
                setProjectSaveStatus('');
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
                  <>
                    <WorkflowStagePicker stages={newProject.workflow.stages} catalog={stageCatalog} t={t} canManage={canManageProjects}
                      onChange={changeWorkflowStages} onCreate={stage => setStageCatalog(current => [...current.filter(row => row.id !== stage.id), stage])}
                      loadError={stageCatalogError} onRefresh={loadStageCatalog} />
                    {reviewMembersError && <p className="sdlc-error" role="alert">{reviewMembersError}</p>}
                    <ProjectStageReviews workflow={newProject.workflow} agents={newProject.agents}
                      catalog={stageCatalog} members={reviewMembers} t={t}
                      onChange={patch => setNewProject(current => ({
                        ...current, workflow: { ...current.workflow, ...patch },
                      }))} />

                    <div className="sdlc-form-row">
                      <label className="sdlc-form-toggle">
                        <input
                          type="checkbox"
                          checked={newProject.workflow.sequential}
                          onChange={(e) => setNewProject({...newProject, workflow: {...newProject.workflow, sequential: e.target.checked}})}
                        />
                        <span>{t('sequential_execution')}</span>
                      </label>
                      <label className="sdlc-form-toggle">
                        <input
                          type="checkbox"
                          checked={newProject.workflow.allow_parallel}
                          onChange={(e) => setNewProject({...newProject, workflow: {...newProject.workflow, allow_parallel: e.target.checked}})}
                        />
                        <span>{t('sdlc_parallel_execution')}</span>
                      </label>
                    </div>

                    <div className="sdlc-form-row">
                      <div className="sdlc-form-group">
                        <label>{t('sdlc_max_revision_attempts')}</label>
                        <input
                          type="number" min="1" max="10"
                          value={newProject.workflow.max_revision_attempts}
                          onChange={(e) => setNewProject({...newProject, workflow: {...newProject.workflow, max_revision_attempts: parseInt(e.target.value) || 3}})}
                        />
                      </div>
                    </div>

                    <AutonomyFields
                      workflow={withAutonomyDefaults(newProject.workflow)}
                      agents={newProject.agents}
                      onChange={(patch) => setNewProject({...newProject, workflow: {...withAutonomyDefaults(newProject.workflow), ...patch}})}
                    />
                    <WorkflowFlow workflow={newProject.workflow} agents={newProject.agents} catalog={stageCatalog} t={t} />
                  </>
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
                  const agentDefs = newProject.workflow.stages.map(key => builtinAgentDefs.find(row => row.key === key)
                    || { key, label: stageLabel(key, t, stageCatalog), icon: '📋', color: '#8b5cf6' });
                  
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

                  return (
                    <>
                      <GitLabConnection state={gitlab} />
                      <GitHubConnection state={github} />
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
                                onChange={(e) => updateAgent(key, { enabled: e.target.checked })}
                              />
                              <span>{t('enabled')}</span>
                            </label>
                          </div>

                          {newProject.agents[key]?.enabled && (
                            <div className="sdlc-agent-panel-body">
                              <RepositorySettings
                                gitlab={gitlab}
                                project={newProject}
                                stage={key}
                                repository={newProject.agents[key]?.repository}
                                onChange={patch => updateRepository(key, patch)}
                                canPrepare={isEditingProject}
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
                      stageCatalog={stageCatalog}
                      project={newProject}
                      aiSettings={newProject.ai_settings || {
                        default_provider: 'ollama',
                        default_model: 'qwen3.5:0.8b',
                        stage_providers: {},
                        ollama_endpoint: 'http://localhost:11434',
                        codex_endpoint: '',
                        claude_endpoint: ''
                      }}
                      onSettingsChange={(settings) => {
                        setNewProject(current => ({...current, ai_settings: settings}));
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
                      <div className="sdlc-review-row"><span>{t('sdlc_stages')}</span><span>{newProject.workflow.stages.map(s => stageLabel(s, t, stageCatalog)).join(' → ')}</span></div>
                      <div className="sdlc-review-row"><span>{t('sequential_execution')}</span><span>{newProject.workflow.sequential ? t('yes') : t('no')}</span></div>
                      <div className="sdlc-review-row"><span>{t('max_revisions')}</span><span>{newProject.workflow.max_revision_attempts}</span></div>
                      {['analysis', 'final'].map(stage => (
                        <div className="sdlc-review-row" key={stage}><span>{t(`approval_${stage}_label`)}</span><span>{t(`approval_mode_${approvalMode(newProject.workflow, stage)}`)}</span></div>
                      ))}
                      {approvalMode(newProject.workflow, 'final') === 'conditional' && (
                        <div className="sdlc-review-row"><span>{t('max_risk_for_auto_approval')}</span><span>{t(`risk_${newProject.workflow.auto_approval_max_risk || 'low'}`)}</span></div>
                      )}
                      <div className="sdlc-review-row"><span>{t('auto_retry_failed_stage')}</span><span>{newProject.workflow.auto_retry_failed_stages ?? 0}</span></div>
                      <div className="sdlc-review-row"><span>{t('auto_release_label')}</span><span>{newProject.workflow.auto_release ? `${t('yes')} (${newProject.workflow.auto_release_min_tasks ?? 2})` : t('no')}</span></div>
                    </div>

                    <div className="sdlc-review-section">
                      <h4>{t('agents')}</h4>
                      {newProject.workflow.stages.map(key => (
                        <div key={key} className="sdlc-review-row">
                          <span>{stageLabel(key, t, stageCatalog)}</span>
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
                          disabled={projectFormStep === 1 && (!newProject.id.trim() || !newProject.name.trim())}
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
          
          {visibleProjects.length === 0 ? (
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
                        {Object.values(project.agents).filter(agent => agent.enabled).length} {t('agent')}</span>
                    </div>
                  </div>
                  
                  {manages(project.id) && <ProjectRunControls project={project} />}

                  <div className="sdlc-project-actions">
                    {manages(project.id) && <button className="sdlc-action-btn" onClick={() => handleEditProject(project)}>{t('edit')}</button>}
                    {manages(project.id) && <RunGuideButton project={project} />}
                    {canCreateTaskForProject(project.id) && (
                      <button className="sdlc-action-btn" onClick={() => handleCreateTaskFromProject(project)}>{t('create_task')}</button>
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
  );
}

// M5: "Run" dialog — edit RUN_TEST.md / RUN_REAL.md of the backend/frontend stages, then let Claude Code follow it.
function RunGuideButton({ project }) {
  const [open, setOpen] = useState(false);
  const stages = ['backend', 'frontend'].filter(s => project.agents?.[s]?.enabled);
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
    const timer = setInterval(poll, 2000);
    return () => { alive = false; clearInterval(timer); };
  }, [stage]);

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
          {run.log !== undefined && run.log !== '' && (
            <pre className="sdlc-live-output" dir="ltr" style={{ maxHeight: 260, overflow: 'auto' }}>{run.log}</pre>
          )}
        </div>
      </div>
    </ModalShell>
  );
}

// M4-3C: ▶ / ■ buttons for the stages of a project that have a run command (dev servers etc.).
function ProjectRunControls({ project }) {
  const stages = Object.entries(project.agents || {}).filter(([, a]) => a.enabled && ((a.run_command || '').trim() || (a.setup_command || '').trim()));
  const [runs, setRuns] = useState({});   // stage -> status from the server
  const [busy, setBusy] = useState({});
  const [openLog, setOpenLog] = useState('');
  const [runError, setRunError] = useState('');
  const stageKey = stages.map(([s]) => s).join(',');

  useEffect(() => {
    if (!stageKey) return undefined;
    let alive = true;
    let inFlight = false;
    const poll = async () => {
      if (!alive || document.hidden || inFlight) return;
      inFlight = true;
      for (const stage of stageKey.split(',')) {
        try {
          const data = await readJsonOrThrow(await fetch(`${API}/api/sdlc/projects/${project.id}/agents/${stage}/run`, { headers: authHeaders() }));
          if (alive) setRuns(current => ({ ...current, [stage]: data }));
        } catch { /* backend briefly unavailable */ }
      }
      inFlight = false;
    };
    poll();
    const timer = setInterval(poll, 15000);
    document.addEventListener('visibilitychange', poll);
    return () => { alive = false; clearInterval(timer); document.removeEventListener('visibilitychange', poll); };
  }, [project.id, stageKey]);

  if (stages.length === 0) return null;

  const act = async (stage, action) => {
    setRunError('');
    setBusy(current => ({ ...current, [stage]: true }));
    try {
      const data = await readJsonOrThrow(await fetch(`${API}/api/sdlc/projects/${project.id}/agents/${stage}/run/${action}`, { method: 'POST', headers: authHeaders() }));
      setRuns(current => ({ ...current, [stage]: data }));
      if (action === 'start') setOpenLog(stage);
    } catch (err) {
      setRunError(`[M4-3C Run] ❌ ${err.message}`);
    } finally {
      setBusy(current => ({ ...current, [stage]: false }));
    }
  };

  return (
    <div className="sdlc-run-controls" data-ui="M4-3C">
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
              <code dir="ltr" style={{ fontSize: 11, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{run.command || agent.run_command || agent.setup_command}</code>
              <span className={`sdlc-badge ${run.running ? 'green' : 'gray'}`}>
                {run.running ? t('dashboard_stats_running') : run.exit_code != null ? tf('sdlc_finished_named', run.exit_code) : t('sdlc_stopped')}
              </span>
              {run.log !== undefined && (
                <button className="sdlc-action-btn" onClick={() => setOpenLog(openLog === stage ? '' : stage)}>{t('sdlc_log')}</button>
              )}
            </div>
            {openLog === stage && (
              <pre className="sdlc-live-output" dir="ltr" style={{ maxHeight: 180, overflow: 'auto' }}>{run.log || t('sdlc_no_output')}</pre>
            )}
          </div>
        );
      })}
    </div>
  );
}

// M4-3R: where one stage's code lives on GitHub and on disk (each stage can have its own repo).
function RepositorySettings({ project, stage, repository, onChange, canPrepare, gitlab, children }) {
  const [preparing, setPreparing] = useState(false);
  const [prepareResult, setPrepareResult] = useState('');
  const [workspace, setWorkspace] = useState(null);
  const [openingWorkspace, setOpeningWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');
  const repo = { ...DEFAULT_REPOSITORY, ...(repository || {}) };
  const agent = project.agents?.[stage] || {};
  const agentUrl = `${API}/api/sdlc/projects/${encodeURIComponent(project.id)}/agents/${encodeURIComponent(stage)}`;
  const defaultFolder = agent.project_path || `~/taskloom-workspaces/${project.id || '<project-id>'}/${stage}`;
  const defaultName = `${project.id || 'project'}-${stage}`;
  useEffect(() => {
    if (!canPrepare) return;
    const controller = new AbortController();
    fetch(`${agentUrl}/workspace`, { signal: controller.signal, headers: authHeaders() }).then(readJsonOrThrow).then(data => {
      if (!controller.signal.aborted) setWorkspace(current => current || data);
    }).catch(() => { /* An unsaved or unprepared folder has no workspace yet. */ });
    return () => controller.abort();
  }, [agentUrl, canPrepare]);

  const prepare = async () => {
    setPreparing(true); setPrepareResult('');
    setWorkspaceError('');
    try {
      await readJsonOrThrow(await fetch(`${API}/api/sdlc/projects/${encodeURIComponent(project.id)}`, {
        method: 'PUT', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(project),
      }));
      const data = await readJsonOrThrow(await fetch(`${agentUrl}/repository/prepare`, {
        method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ install: !!repo.install_on_prepare, start: !!repo.start_after_prepare }),
      }));
      setWorkspace({ ...data, prepared: true });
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
      <h4>{t('sdlc_repo_label_prefix')} {stage} <UiTag id="M4-3R" name={`${stage} Repository`} /></h4>
      <div className="sdlc-form-group">
        <label htmlFor={`repo-provider-${stage}`}>{t('sdlc_git_service')}</label>
        <select id={`repo-provider-${stage}`} value={repo.provider} onChange={event => onChange({
          ...DEFAULT_REPOSITORY, local_path: repo.local_path, provider: event.target.value,
          mode: event.target.value === 'gitlab' ? 'existing' : 'none',
          gitlab_url: gitlab?.connection.url || 'https://gitlab.com',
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
              reportOnly={project.agents?.[stage]?.report_only ?? ['analysis', 'qa'].includes(stage)} />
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
            <input dir="ltr" value={repo.local_path} onChange={e => onChange({ local_path: e.target.value })} placeholder={defaultFolder} />
          </div>
          {repo.provider !== 'gitlab' && <div className="sdlc-form-group">
            <label>{t('sdlc_base_branch')}</label>
            <input dir="ltr" value={repo.default_branch} onChange={e => onChange({ default_branch: e.target.value })} placeholder="main" />
          </div>}
          {repo.provider === 'gitlab' && (
            <label className="sdlc-checkbox-label">
              <input type="checkbox" checked={!!repo.prepare_on_save} onChange={event => onChange({ prepare_on_save: event.target.checked })} />{t('sdlc_clone_after_save')}</label>
          )}
        </div>
      )}
      <div className="sdlc-agent-fields">{children}</div>
      {repo.mode !== 'none' && canPrepare && (
        <button type="button" className="sdlc-btn sdlc-btn-secondary" disabled={preparing} onClick={prepare}>
          {preparing ? t('sdlc_preparing') : t('sdlc_save_and_prepare_repo')}
        </button>
      )}
      {prepareResult && <p className="sdlc-form-hint" role="status">{prepareResult}</p>}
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
function StageRepoActions({ task, project, onDone }) {
  const [actionNotice, setActionNotice] = useState('');
  const stages = Object.entries(project?.agents || {}).filter(([, agent]) => agent.repository && agent.repository.mode !== 'none');
  if (!stages.length) return null;
  const call = (stage, action, label, show) => {
    setActionNotice('');
    fetch(`${API}/api/sdlc/tasks/${task.base_task.task_id}/github/${action}`, {
      method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ agent: stage }),
    })
      .then(readJsonOrThrow)
      .then(data => { setActionNotice(`[${label} · ${stage}] ${show(data)}`); onDone && onDone(); })
      .catch(err => setActionNotice(`[${label} · ${stage}] ❌ ${err.message}`));
  };
  return (
    <div className="sdlc-stage-repos">
      {actionNotice && <p className="sdlc-form-hint" role="status">{actionNotice}</p>}
      {stages.map(([stage, agent]) => (
        <div key={stage} className="sdlc-project-repo-actions">
          <div className="sdlc-stage-repo-head">
            <strong>{stage}</strong>
            <span dir="ltr" className="sdlc-project-repo-target">
              {agent.repository.url
                ? <a href={agent.repository.url} target="_blank" rel="noreferrer">{agent.repository.url}</a>
                : <>{t('new_repo_message')}{agent.repository.private ? ` (${t('private')})` : ''}</>}
            </span>
          </div>
          <div className="sdlc-project-repo-buttons">
            <button type="button" className="sdlc-btn sdlc-btn-secondary" onClick={() => call(stage, 'validate', 'A3 GitHubValidate', d => d.status === 'valid'
              ? tf('sdlc_access_verified', d.owner, d.repo, d.will_create ? t('sdlc_created_on_first_push') : '')
              : `❌ ${d.message}`)}>{t('sdlc_check_access_plain')}</button>
            <button type="button" className="sdlc-btn sdlc-btn-secondary" onClick={() => call(stage, 'commit-push', 'A4 CommitPush', d => `✅ ${d.message}\n\nCommit: ${d.commit_sha}\nBranch: ${d.branch}\nRepo: ${d.repository_url}`)}>{t('sdlc_commit')} {t('and')} {t('sdlc_push')}</button>
            <button type="button" className="sdlc-btn sdlc-btn-primary" onClick={() => call(stage, 'create-pr', 'A5 PullRequest', d => `✅ ${d.message}\n\n#${d.pr_number}\nURL: ${d.pr_url}`)}>{agent.repository.provider === 'gitlab' ? t('sdlc_merge_request') : t('pull_request')}</button>
          </div>
        </div>
      ))}
    </div>
  );
}
