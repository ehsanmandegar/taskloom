import React, {useState} from 'react';
import {AlertTriangle, CheckCircle2, Eye, FolderTree, Rocket, Sparkles, X, MessageSquare} from 'lucide-react';
import {ModalShell} from './ui.jsx';
import { t } from './i18n';
import {
  AUTONOMY_OPTIONS, EMPTY_FORM, MAX_IDEA, STACK_OPTIONS, buildRequestBody, ideaProblem, stageSummary,
} from './project_builder.js';
import ProfileSelector from './profile_selector.jsx';
import RuntimeStatus from './runtime_status.jsx';
import ProjectConversation from './project_conversation.jsx';
import TechnologySelector from './technology_selector.jsx';
import RepositoryStrategy from './repository_strategy.jsx';
import AIConfiguration from './ai_configuration.jsx';
import ProjectCreationReview from './project_creation_review.jsx';
import ProjectCreationProgress from './project_creation_progress.jsx';

const API = import.meta.env.VITE_API_URL || '';

async function call(body) {
  const response = await fetch(`${API}/api/sdlc/project-builder`, {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = Array.isArray(data.detail) ? data.detail.map(item => item.msg).join('; ') : data.detail;
    throw new Error(detail || `HTTP ${response.status}`);
  }
  return data;
}

/** "I want project X": describe it, preview the plan, and Taskloom creates folders, prompts, files and repositories. */
export default function ProjectBuilder({onCreated}) {
  const [mode, setMode] = useState('choice'); // choice, classic, enhanced
export default function ProjectBuilder({onCreated}) {
  const [mode, setMode] = useState('choice'); // choice, classic, enhanced
  const [open, setOpen] = useState(false);
  
  // Classic mode state
  const [form, setForm] = useState(EMPTY_FORM);
  const [plan, setPlan] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [projectForProfile, setProjectForProfile] = useState(null);
  
  // Enhanced mode state
  const [enhancedStep, setEnhancedStep] = useState('initial'); // initial, conversation, technologies, repository, ai, review, creating
  const [sessionId, setSessionId] = useState(null);
  const [specification, setSpecification] = useState(null);
  const [language, setLanguage] = useState('en');
  
  const set = patch => { setForm(current => ({...current, ...patch})); setPlan(null); };
  const problem = ideaProblem(form.idea);

  const close = () => { 
    if (busy) return; 
    setOpen(false); 
    setMode('choice');
    setForm(EMPTY_FORM); 
    setPlan(null); 
    setResult(null); 
    setError('');
    setEnhancedStep('initial');
    setSessionId(null);
    setSpecification(null);
  };

  const openClassic = () => {
    setMode('classic');
    setOpen(true);
  };
  
  const openEnhanced = () => {
    setMode('enhanced');
    setEnhancedStep('initial');
    setOpen(true);
  };
  
  // Classic mode functions
  const run = async (kind) => {
    setBusy(kind); setError('');
    try {
      const data = await call(buildRequestBody(form, kind === 'preview', projectForProfile));
      if (kind === 'preview') setPlan(data);
      else { setResult(data); onCreated?.(data.project.id); }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };
  
  // Enhanced mode functions
  const startEnhancedConversation = async (idea) => {
    setBusy('conversation');
    setError('');
    try {
      const response = await fetch(`${API}/api/project-creation/conversations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ initial_idea: idea, language })
      });
      
      if (!response.ok) throw new Error('Failed to start conversation');
      
      const data = await response.json();
      setSessionId(data.session_id);
      setSpecification(data.specification);
      setEnhancedStep('conversation');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };
  
  const finalizeAndCreate = async () => {
    setBusy('creating');
    setError('');
    setEnhancedStep('creating');
    
    try {
      const response = await fetch(`${API}/api/project-creation/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config: {
            specification,
            discovery_ai: null,
            initialization_ai: null,
            use_ai_discovery: true,
            use_ai_scaffolding: true,
            base_directory: '',
            warnings: [],
            errors: [],
            ready_to_create: true
          }
        })
      });
      
      if (!response.ok) throw new Error('Failed to create project');
      
      const data = await response.json();
      // Store session ID for progress tracking
      setSessionId(data.session_id);
    } catch (err) {
      setError(err.message);
      setEnhancedStep('review');
    } finally {
      setBusy('');
    }
  };
  
  const handleCreationComplete = (data) => {
    setResult({
      project: { id: data.created_project_id, name: specification.project_name },
      root: data.created_root_path,
      folders: data.created_repositories,
      files_written: 0,
      notes: []
    });
    onCreated?.(data.created_project_id);
    setEnhancedStep('done');
  };

  return (
    <>
      <button type="button" className="sdlc-btn sdlc-btn-secondary" onClick={() => setOpen(true)}>
        <Sparkles size={16} /> {t('project_builder_button')}
      </button>
      {open && (
        <ModalShell label={t('project_builder_title')} onClose={close}>
          <div className="sdlc-project-form sdlc-builder">
            <div className="sdlc-form-header">
              <h3><Sparkles size={18} /> {t('project_builder_title')}</h3>
              <button type="button" className="sdlc-form-close" onClick={close} aria-label={t('project_builder_close')}><X size={20} /></button>
            </div>

            {mode === 'choice' && (
              <div className="sdlc-form-body">
                <div className="mode-selection">
                  <h4>How would you like to create your project?</h4>
                  <div className="mode-options">
                    <button className="mode-option" onClick={openEnhanced}>
                      <MessageSquare size={32} />
                      <strong>AI-Assisted Creation</strong>
                      <p>Have a conversation with AI to design your project</p>
                      <span className="mode-badge new">New</span>
                    </button>
                    <button className="mode-option" onClick={openClassic}>
                      <Rocket size={32} />
                      <strong>Quick Create</strong>
                      <p>Fill a simple form and create project immediately</p>
                      <span className="mode-badge">Classic</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
            
            {mode === 'enhanced' && enhancedStep === 'initial' && (
              <div className="sdlc-form-body">
                <div className="enhanced-initial">
                  <h4>Tell me about your project idea</h4>
                  <textarea
                    rows={5}
                    dir="auto"
                    maxLength={MAX_IDEA}
                    placeholder="Describe your project in a few sentences..."
                    onChange={(e) => setForm({...form, idea: e.target.value})}
                  />
                  {problem && <small className="sdlc-builder-hint">{problem}</small>}
                  {error && <p className="sdlc-builder-error" role="alert"><AlertTriangle size={14} /> {error}</p>}
                  <div className="sdlc-form-actions">
                    <button type="button" className="sdlc-btn sdlc-btn-secondary" onClick={() => setMode('choice')}>
                      Back
                    </button>
                    <button 
                      type="button" 
                      className="sdlc-btn sdlc-btn-primary" 
                      disabled={!!problem || !!busy}
                      onClick={() => startEnhancedConversation(form.idea)}
                    >
                      {busy ? 'Starting...' : 'Start Conversation'}
                    </button>
                  </div>
                </div>
              </div>
            )}
            
            {mode === 'enhanced' && enhancedStep === 'conversation' && sessionId && (
              <div className="sdlc-form-body">
                <ProjectConversation
                  sessionId={sessionId}
                  language={language}
                  onSpecificationComplete={(spec) => {
                    setSpecification(spec);
                    setEnhancedStep('technologies');
                  }}
                />
              </div>
            )}
            
            {mode === 'enhanced' && enhancedStep === 'technologies' && specification && (
              <div className="sdlc-form-body">
                <TechnologySelector
                  specification={specification}
                  language={language}
                  onUpdate={(spec) => {
                    setSpecification(spec);
                    setEnhancedStep('repository');
                  }}
                />
              </div>
            )}
            
            {mode === 'enhanced' && enhancedStep === 'repository' && specification && (
              <div className="sdlc-form-body">
                <RepositoryStrategy
                  specification={specification}
                  language={language}
                  onUpdate={(spec) => {
                    setSpecification(spec);
                    setEnhancedStep('ai');
                  }}
                />
              </div>
            )}
            
            {mode === 'enhanced' && enhancedStep === 'ai' && specification && (
              <div className="sdlc-form-body">
                <AIConfiguration
                  specification={specification}
                  language={language}
                  onUpdate={(spec) => {
                    setSpecification(spec);
                    setEnhancedStep('review');
                  }}
                />
              </div>
            )}
            
            {mode === 'enhanced' && enhancedStep === 'review' && specification && (
              <div className="sdlc-form-body">
                <ProjectCreationReview
                  specification={specification}
                  language={language}
                  onApprove={finalizeAndCreate}
                  onEdit={(step) => setEnhancedStep(step)}
                />
              </div>
            )}
            
            {mode === 'enhanced' && enhancedStep === 'creating' && sessionId && (
              <div className="sdlc-form-body">
                <ProjectCreationProgress
                  sessionId={sessionId}
                  language={language}
                  onComplete={handleCreationComplete}
                />
              </div>
            )}
            
            {mode === 'enhanced' && enhancedStep === 'done' && result && (
                  <div className="sdlc-builder-done" role="status">
                    <CheckCircle2 size={22} />
                    <div>
                      <strong>{t('project_builder_done_title').replace('{name}', result.project.name)}</strong>
                      <p>{t('project_builder_done_description')
                        .replace('{filesCount}', result.files_written.toLocaleString('fa-IR'))
                        .replace('{foldersCount}', Object.keys(result.folders).length.toLocaleString('fa-IR'))}</p>
                    </div>
                    <p className="sdlc-builder-root" dir="ltr"><FolderTree size={14} /> {result.root}</p>
                    <div className="sdlc-form-actions">
                      <button type="button" className="sdlc-btn sdlc-btn-primary" onClick={close}>Close</button>
                    </div>
                  </div>
                )}
              </div>
            )}
            
            {mode === 'classic' && result ? (
              <div className="sdlc-form-body">
                <div className="sdlc-builder-done" role="status">
                  <CheckCircle2 size={22} />
                  <div>
                    <strong>{t('project_builder_done_title').replace('{name}', result.project.name)}</strong>
                    <p>{t('project_builder_done_description')
                      .replace('{filesCount}', result.files_written.toLocaleString('fa-IR'))
                      .replace('{foldersCount}', Object.keys(result.folders).length.toLocaleString('fa-IR'))}</p>
                  </div>
                </div>
                <p className="sdlc-builder-root" dir="ltr"><FolderTree size={14} /> {result.root}</p>
                <ul className="sdlc-builder-stages">
                  {Object.entries(result.folders).map(([stage, folder]) => (
                    <li key={stage}><span><b>{stage}</b> <small dir="ltr">{result.commits[stage]}</small></span><code dir="ltr">{folder}</code></li>
                  ))}
                </ul>
                {result.notes.map(note => <p key={note} className="sdlc-builder-note" dir="auto">{note}</p>)}
                <div className="sdlc-form-actions"><button type="button" className="sdlc-btn sdlc-btn-primary" onClick={close}>{t('project_builder_close')}</button></div>
              </div>
            ) : (
              <div className="sdlc-form-body">
                <div className="sdlc-form-group">
                  <label htmlFor="builder-idea">{t('project_builder_idea_label')}</label>
                  <textarea id="builder-idea" rows={5} dir="auto" maxLength={MAX_IDEA} value={form.idea} onChange={event => set({idea: event.target.value})}
                    placeholder={t('project_builder_idea_placeholder')} />
                  {form.idea.trim() && problem && <small className="sdlc-builder-hint">{problem}</small>}
                </div>
                <div className="sdlc-builder-grid">
                  <div className="sdlc-form-group">
                    <label htmlFor="builder-name">{t('project_builder_name_label')} <small>{t('project_builder_name_optional')}</small></label>
                    <input id="builder-name" type="text" dir="auto" value={form.name} onChange={event => set({name: event.target.value})} />
                  </div>
                  <div className="sdlc-form-group">
                    <label htmlFor="builder-stack">{t('project_builder_stack_label')}</label>
                    <select id="builder-stack" value={form.stack} onChange={event => set({stack: event.target.value})}>
                      {STACK_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                  </div>
                </div>
                
                {/* Execution Profile Selection */}
                <div style={{ marginBottom: '16px', padding: '12px', background: '#f9fafb', borderRadius: '8px', border: '1px solid #e5e7eb' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <label style={{ fontSize: '13px', fontWeight: 600, color: '#374151' }}>
                      {t('execution_profile')} (Execution Profile)
                    </label>
                    <RuntimeStatus compact={true} autoRefresh={false} />
                  </div>
                  <ProfileSelector
                    project={projectForProfile || { name: form.name || 'New Project' }}
                    onApply={(updatedProject) => {
                      setProjectForProfile(updatedProject);
                      // Profile is applied, can be used when building
                    }}
                  />
                  
                  <label style={{ display: 'block', marginTop: '12px', fontSize: '12px' }}>
                    <input 
                      type="checkbox" 
                      checked={showAdvanced} 
                      onChange={(e) => setShowAdvanced(e.target.checked)}
                      style={{ marginLeft: '6px' }}
                    />
                    <span>{t('show_advanced_options')} (تنظیمات پیشرفته)</span>
                  </label>
                </div>
                
                <fieldset className="sdlc-builder-autonomy">
                  <legend>{t('project_builder_autonomy_legend')}</legend>
                  {AUTONOMY_OPTIONS.map(option => (
                    <label key={option.value} className={form.autonomy === option.value ? 'selected' : ''}>
                      <input type="radio" name="builder-autonomy" value={option.value} checked={form.autonomy === option.value} onChange={() => set({autonomy: option.value})} />
                      <span><b>{option.label}</b><small>{option.hint}</small></span>
                    </label>
                  ))}
                </fieldset>
                <div className="sdlc-form-group">
                  <label htmlFor="builder-dir">{t('project_builder_dir_label')} <small>{t('project_builder_dir_optional')}</small></label>
                  <input id="builder-dir" type="text" dir="ltr" value={form.baseDir} onChange={event => set({baseDir: event.target.value})} placeholder={t('project_builder_dir_placeholder')} />
                </div>
                <label className="sdlc-builder-check">
                  <input type="checkbox" checked={form.useAi} onChange={event => set({useAi: event.target.checked})} />
                  <span>{t('project_builder_use_ai_label')}</span>
                </label>

                {error && <p className="sdlc-builder-error" role="alert"><AlertTriangle size={14} /> {error}</p>}

                {plan && (
                  <section className="sdlc-builder-plan" aria-label={t('project_builder_preview_button')}>
                    <h4><Eye size={14} /> {t('project_builder_preview_title').replace('{id}', plan.id)}</h4>
                    <p dir="ltr" className="sdlc-builder-root"><FolderTree size={14} /> {plan.root}</p>
                    {plan.problems.map(item => <p key={item} className="sdlc-builder-error" role="alert"><AlertTriangle size={14} /> {item}</p>)}
                    {plan.stages.map(stage => (
                      <details key={stage.stage}>
                        <summary>{stageSummary(stage)}</summary>
                        <p dir="ltr"><code>{stage.folder}</code></p>
                        <p dir="ltr" className="sdlc-builder-files">{stage.files.join('  ·  ')}</p>
                        <pre dir="ltr" className="sdlc-builder-prompt">{stage.system_prompt}</pre>
                      </details>
                    ))}
                  </section>
                )}

                <div className="sdlc-form-actions">
                  <button type="button" className="sdlc-btn sdlc-btn-secondary" disabled={!!problem || !!busy} onClick={() => run('preview')}>
                    <Eye size={14} /> {busy === 'preview' ? t('project_builder_preview_computing') : t('project_builder_preview_button')}
                  </button>
                  <button type="button" className="sdlc-btn sdlc-btn-primary" disabled={!!problem || !!busy || (plan?.problems.length > 0)} onClick={() => run('build')}>
                    <Rocket size={14} /> {busy === 'build' ? t('project_builder_build_building') : t('project_builder_build_button')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </ModalShell>
      )}
    </>
  );
}
