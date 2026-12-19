import React, { useState } from 'react';
import { RefreshCw, CheckCircle, XCircle, AlertCircle, ChevronDown, ChevronRight } from 'lucide-react';
import { t } from './i18n';
import { authHeaders } from './auth.js';
import ConfigViewer from './config_viewer.jsx';

const API = import.meta.env.VITE_API_URL || '';
const PROVIDERS_CACHE = 'taskloom-ai-providers-v1';
const MODELS_CACHE = 'taskloom-ai-models-v1';
const DEFAULT_PROVIDERS = [
  {id: 'ollama', name: 'Ollama'},
  {id: 'codex', name: 'Codex'},
  {id: 'claude', name: 'Claude'}
];

function readCache(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; }
  catch { return fallback; }
}

function saveCache(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { /* The current form still works when browser storage is unavailable. */ }
}

/**
 * AI Provider Configuration Component
 * 
 * This component provides UI for configuring AI providers and models
 * for a project at both project-level and stage-level.
 */
export default function AIProviderConfig({ project, aiSettings, onSettingsChange, stages, stageCatalog = [] }) {
  const [providers, setProviders] = useState(() => readCache(PROVIDERS_CACHE, DEFAULT_PROVIDERS));
  const [providerModels, setProviderModels] = useState(() => readCache(MODELS_CACHE, {}));
  const [listError, setListError] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeProviderTab, setActiveProviderTab] = useState('project');
  const [expandedStages, setExpandedStages] = useState({});
  
  // Agent-level overrides
  const [agentOverrides, setAgentOverrides] = useState({});

  async function loadProviders() {
    try {
      const response = await fetch(`${API}/api/ai/providers`, { headers: authHeaders() });
      if (!response.ok) throw new Error(t('ai_config_error_loading'));
      const data = await response.json();
      setProviders(data);
      saveCache(PROVIDERS_CACHE, data);
      setListError('');
    } catch (err) {
      console.error('Error loading providers:', err);
      setListError(t('ai_provider_refresh_providers_error'));
    }
  }

  async function loadProviderModels(providerId) {
    try {
      const response = await fetch(`${API}/api/ai/providers/${providerId}/models`, { headers: authHeaders() });
      if (!response.ok) throw new Error(t('ai_config_error_loading'));
      const data = await response.json();
      setProviderModels(prev => {
        const next = { ...prev, [providerId]: data };
        saveCache(MODELS_CACHE, next);
        return next;
      });
      setListError('');
    } catch (err) {
      console.error(`Error loading models for ${providerId}:`, err);
      setListError(t('ai_provider_refresh_models_error'));
    }
  }

  async function refreshProviderModels(providerId) {
    try {
      const response = await fetch(`${API}/api/ai/providers/${providerId}/refresh`, {
        method: 'POST',
        headers: authHeaders()
      });
      if (!response.ok) throw new Error(t('ai_config_error_refresh'));
      
      // Reload models
      await loadProviderModels(providerId);
    } catch (err) {
      console.error(`Error refreshing models for ${providerId}:`, err);
      setListError(t('ai_provider_refresh_models_error'));
    }
  }

  function updateProjectDefaults(field, value) {
    const updated = { ...aiSettings, stage_providers: { ...aiSettings.stage_providers } };
    updated[field] = value;
    
    // Keep the saved model until the user chooses another one.
    if (field === 'default_provider' && value !== aiSettings.default_provider) {
      // Also update stage providers that inherit from project
      Object.keys(updated.stage_providers || {}).forEach(stage => {
        if (updated.stage_providers[stage].inherit_from_project) {
          updated.stage_providers[stage] = {
            ...updated.stage_providers[stage], provider: value, model: updated.default_model
          };
        }
      });
    }
    
    onSettingsChange(updated);
  }

  function updateStageProvider(stage, field, value) {
    const updated = { ...aiSettings, stage_providers: { ...aiSettings.stage_providers } };
    
    // Ensure stage_providers exists
    if (!updated.stage_providers) {
      updated.stage_providers = {};
    }
    
    // Ensure stage config exists
    updated.stage_providers[stage] = updated.stage_providers[stage]
      ? { ...updated.stage_providers[stage] }
      : {
        provider: aiSettings.default_provider,
        model: aiSettings.default_model,
        inherit_from_project: true
      };
    
    // Update the field
    updated.stage_providers[stage][field] = value;
    
    // If inherit_from_project is set to false, ensure provider and model are set
    if (field === 'inherit_from_project' && value === false) {
      if (!updated.stage_providers[stage].provider) {
        updated.stage_providers[stage].provider = aiSettings.default_provider;
      }
      if (!updated.stage_providers[stage].model) {
        updated.stage_providers[stage].model = aiSettings.default_model;
      }
    }
    
    // A provider change does not discard the selected model.
    
    // If inherit_from_project is false and provider is set, set provider_override
    if (field === 'inherit_from_project' && value === false) {
      updated.stage_providers[stage].provider_override = updated.stage_providers[stage].provider;
    }
    
    onSettingsChange(updated);
  }

  function toggleStageExpansion(stage) {
    setExpandedStages(prev => ({
      ...prev,
      [stage]: !prev[stage]
    }));
  }

  // SDLC stages
  const sdlcStages = stages || ['analysis', 'backend', 'n8n', 'frontend', 'qa'];

  // Provider display names
  const providerDisplayNames = {
    ollama: t('ai_provider_ollama_local'),
    codex: t('ai_provider_codex'),
    claude: t('ai_provider_claude')
  };

  // Stage display names
  const stageDisplayNames = {
    analysis: t('ai_stage_analysis'),
    backend: t('ai_stage_backend'),
    n8n: t('ai_stage_n8n'),
    frontend: t('ai_stage_frontend'),
    qa: t('ai_stage_qa'),
    ...Object.fromEntries(stageCatalog.filter(stage => !stage.builtin).map(stage => [stage.id, stage.name]))
  };
  
  // Get all available models (union of all providers)
  const allAvailableModels = [...new Set(
    Object.values(providerModels).flat().map(m => m.name)
  )];

  return (
    <div className="ai-provider-config">
      {listError && <p role="alert" className="ai-status-error">{listError}</p>}
      <div className="ai-provider-tabs">
        <button
          type="button"
          className={`ai-provider-tab ${activeProviderTab === 'project' ? 'active' : ''}`}
          onClick={() => setActiveProviderTab('project')}
        >
          {t('ai_config_project_tab')}
        </button>
        <button
          type="button"
          className={`ai-provider-tab ${activeProviderTab === 'stages' ? 'active' : ''}`}
          onClick={() => setActiveProviderTab('stages')}
        >
          {t('ai_config_stages_tab')}
        </button>
      </div>

      {activeProviderTab === 'project' && (
        <div className="ai-project-config">
          <div className="ai-form-group">
            <label htmlFor="default-provider">{t('ai_config_default_provider')}</label>
            <div className="ai-model-selector">
              <select
                id="default-provider"
                value={aiSettings.default_provider || 'ollama'}
                onChange={(e) => updateProjectDefaults('default_provider', e.target.value)}
              >
                {!providers.some(p => p.id === aiSettings.default_provider) && aiSettings.default_provider &&
                  <option value={aiSettings.default_provider}>{aiSettings.default_provider}</option>}
                {providers.map(provider => (
                  <option key={provider.id} value={provider.id}>
                    {provider.name} {provider.available === true ? '✅' : provider.available === false ? '❌' : ''}
                  </option>
                ))}
              </select>
              <button type="button" className="ai-refresh-btn" onClick={loadProviders} title={t('ai_provider_refresh_providers')} aria-label={t('ai_provider_refresh_providers')}><RefreshCw size={14}/></button>
            </div>
            <div className="ai-provider-status">
              {providers.find(p => p.id === aiSettings.default_provider)?.available ? (
                <span className="ai-status-success">
                  <CheckCircle size={14} /> {t('ai_config_provider_available')}
                </span>
              ) : providers.find(p => p.id === aiSettings.default_provider)?.available === false ? (
                <span className="ai-status-error">
                  <XCircle size={14} /> {t('ai_config_provider_unavailable')}
                </span>
              ) : null}
            </div>
          </div>

          <div className="ai-form-group">
            <label htmlFor="default-model">{t('ai_config_default_model')}</label>
            <div className="ai-model-selector">
              <select
                id="default-model"
                value={aiSettings.default_model || ''}
                onChange={(e) => updateProjectDefaults('default_model', e.target.value)}
              >
                <option value="">{t('ai_config_select_model')}</option>
                {aiSettings.default_model && !(providerModels[aiSettings.default_provider] || []).some(model => model.name === aiSettings.default_model) &&
                  <option value={aiSettings.default_model}>{aiSettings.default_model}</option>}
                {(providerModels[aiSettings.default_provider] || []).map(model => (
                  <option key={model.name} value={model.name}>
                    {model.name} {model.family ? `(${model.family})` : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="ai-refresh-btn"
                onClick={() => refreshProviderModels(aiSettings.default_provider)}
                title={t('ai_config_refresh_models')}
              >
                <RefreshCw size={14} />
              </button>
            </div>
            <div className="ai-model-hint">
              {providerModels[aiSettings.default_provider]?.length === 0 && (
                <span className="ai-status-warning">
                  <AlertCircle size={14} /> {t('ai_config_no_models')}
                </span>
              )}
            </div>
          </div>

          {/* Provider-specific settings */}
          {aiSettings.default_provider === 'ollama' && (
            <div className="ai-form-group">
              <label htmlFor="ollama-endpoint">{t('ai_config_ollama_endpoint')}</label>
              <input
                id="ollama-endpoint"
                type="text"
                value={aiSettings.ollama_endpoint || 'http://localhost:11434'}
                onChange={(e) => updateProjectDefaults('ollama_endpoint', e.target.value)}
                placeholder="http://localhost:11434"
              />
            </div>
          )}

          {aiSettings.default_provider === 'codex' && aiSettings.codex_endpoint && (
            <div className="ai-form-group">
              <label htmlFor="codex-endpoint">{t('ai_config_codex_endpoint')}</label>
              <input
                id="codex-endpoint"
                type="text"
                value={aiSettings.codex_endpoint || ''}
                onChange={(e) => updateProjectDefaults('codex_endpoint', e.target.value)}
                placeholder={t('ai_config_codex_endpoint')}
              />
            </div>
          )}

          {aiSettings.default_provider === 'claude' && aiSettings.claude_endpoint && (
            <div className="ai-form-group">
              <label htmlFor="claude-endpoint">{t('ai_config_claude_endpoint')}</label>
              <input
                id="claude-endpoint"
                type="text"
                value={aiSettings.claude_endpoint || ''}
                onChange={(e) => updateProjectDefaults('claude_endpoint', e.target.value)}
                placeholder={t('ai_config_claude_endpoint')}
              />
            </div>
          )}
        </div>
      )}

      {activeProviderTab === 'stages' && (
        <div className="ai-stages-config">
          <div className="ai-stages-list">
            {sdlcStages.map(stage => {
              const stageConfig = aiSettings.stage_providers?.[stage] || {
                provider: aiSettings.default_provider,
                model: aiSettings.default_model,
                inherit_from_project: true
              };
              const isExpanded = expandedStages[stage] || false;

              return (
                <div key={stage} className="ai-stage-item">
                  <div 
                    className="ai-stage-header"
                    onClick={() => toggleStageExpansion(stage)}
                  >
                    <div className="ai-stage-toggle">
                      {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </div>
                    <div className="ai-stage-title">
                      <strong>{stageDisplayNames[stage] || stage}</strong>
                      <span className="ai-stage-summary">
                        {stageConfig.inherit_from_project ? (
                          <>
                            {t('ai_config_stage_use_project').replace('{provider}', providerDisplayNames[stageConfig.provider]).replace('{model}', stageConfig.model)}
                          </>
                        ) : (
                          <>
                            {t('ai_config_stage_custom').replace('{provider}', providerDisplayNames[stageConfig.provider]).replace('{model}', stageConfig.model)}
                          </>
                        )}
                      </span>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="ai-stage-config">
                      <div className="ai-form-group">
                        <label>
                          <input
                            type="checkbox"
                            checked={!stageConfig.inherit_from_project}
                            onChange={(e) => updateStageProvider(stage, 'inherit_from_project', !e.target.checked)}
                          />
                          {t('ai_config_stage_different')}
                        </label>
                      </div>

                      {!stageConfig.inherit_from_project && (
                        <>
                          <div className="ai-form-group">
                            <label>{t('ai_config_stage_provider')}</label>
                            <div className="ai-model-selector">
                              <select
                                value={stageConfig.provider || aiSettings.default_provider}
                                onChange={(e) => updateStageProvider(stage, 'provider', e.target.value)}
                              >
                                {!providers.some(p => p.id === stageConfig.provider) && stageConfig.provider &&
                                  <option value={stageConfig.provider}>{stageConfig.provider}</option>}
                                {providers.map(provider => (
                                  <option key={provider.id} value={provider.id}>
                                    {provider.name} {provider.available === true ? '✅' : provider.available === false ? '❌' : ''}
                                  </option>
                                ))}
                              </select>
                              <button type="button" className="ai-refresh-btn" onClick={loadProviders} title={t('ai_provider_refresh_providers')} aria-label={t('ai_provider_refresh_providers')}><RefreshCw size={14}/></button>
                            </div>
                          </div>

                          <div className="ai-form-group">
                            <label>{t('ai_config_stage_model')}</label>
                            <div className="ai-model-selector">
                              <select
                                value={stageConfig.model || ''}
                                onChange={(e) => updateStageProvider(stage, 'model', e.target.value)}
                              >
                                <option value="">{t('ai_config_stage_model_select').replace('{provider}', stageConfig.provider)}</option>
                                {stageConfig.model && !(providerModels[stageConfig.provider] || []).some(model => model.name === stageConfig.model) &&
                                  <option value={stageConfig.model}>{stageConfig.model}</option>}
                                {(providerModels[stageConfig.provider] || []).map(model => (
                                  <option key={model.name} value={model.name}>
                                    {model.name} {model.family ? `(${model.family})` : ''}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                className="ai-refresh-btn"
                                onClick={() => refreshProviderModels(stageConfig.provider)}
                                title={t('ai_config_refresh_models')}
                              >
                                <RefreshCw size={14} />
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
      
      <ConfigViewer project={project} aiSettings={aiSettings} stageCatalog={stageCatalog} />
    </div>
  );
}
