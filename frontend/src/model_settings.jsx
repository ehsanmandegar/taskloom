import React, { useState, useEffect } from 'react';
import { RefreshCw, CheckCircle2, XCircle, Save, AlertCircle } from 'lucide-react';
import { t } from './i18n';
import RuntimeStatus from './runtime_status.jsx';
import ProfileSelector from './profile_selector.jsx';
import ComboSelector from './combo_selector.jsx';

const API = import.meta.env.VITE_API_URL || '';

export default function ModelSettings({ projectId, onClose }) {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [ollamaConnected, setOllamaConnected] = useState(false);
    const [models, setModels] = useState([]);
    const [settings, setSettings] = useState({
        default_model: 'qwen3.5:0.8b',
        stage_assignments: {},
        ollama_endpoint: 'http://localhost:11434'
    });
    
    const stages = ['analysis', 'backend', 'n8n', 'frontend', 'qa'];
    const stageLabels = {
        analysis: t('ai_stage_analysis'),
        backend: t('ai_stage_backend'),
        n8n: t('ai_stage_n8n'),
        frontend: t('ai_stage_frontend'),
        qa: t('ai_stage_qa')
    };

    useEffect(() => {
        loadData();
    }, [projectId]);

    async function loadData() {
        setLoading(true);
        setError('');
        try {
            const connectionRes = await fetch(`${API}/api/ollama/connection`);
            const connectionData = await connectionRes.json();
            setOllamaConnected(connectionData.connected);
            
            if (connectionData.connected) {
                const modelsRes = await fetch(`${API}/api/ollama/models`);
                if (modelsRes.ok) {
                    const modelsData = await modelsRes.json();
                    setModels(modelsData);
                }
            }
            
            const settingsRes = await fetch(`${API}/api/sdlc/projects/${projectId}/model-settings`);
            if (settingsRes.ok) {
                const settingsData = await settingsRes.json();
                setSettings(settingsData);
            }
        } catch (err) {
            setError(t('model_settings_error').replace('{message}', err.message));
        } finally {
            setLoading(false);
        }
    }

    async function refreshModels() {
        setError('');
        try {
            const res = await fetch(`${API}/api/ollama/models`);
            if (res.ok) {
                const data = await res.json();
                setModels(data);
                
                const connectionRes = await fetch(`${API}/api/ollama/connection`);
                const connectionData = await connectionRes.json();
                setOllamaConnected(connectionData.connected);
            }
        } catch (err) {
            setError(t('model_settings_error').replace('{message}', err.message));
        }
    }

    async function saveSettings() {
        setSaving(true);
        setError('');
        setSuccess('');
        try {
            const res = await fetch(`${API}/api/sdlc/projects/${projectId}/model-settings`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(settings)
            });
            
            if (res.ok) {
                setSuccess(t('model_settings_success'));
                setTimeout(() => setSuccess(''), 3000);
            } else {
                const errorData = await res.json();
                throw new Error(errorData.detail || t('model_settings_error_save').replace('{message}', ''));
            }
        } catch (err) {
            setError(t('model_settings_error_save').replace('{message}', err.message));
        } finally {
            setSaving(false);
        }
    }

    function updateDefaultModel(model) {
        setSettings(prev => ({ ...prev, default_model: model }));
    }

    function updateStageModel(stage, model) {
        setSettings(prev => ({
            ...prev,
            stage_assignments: {
                ...prev.stage_assignments,
                [stage]: model
            }
        }));
    }

    function getStageModel(stage) {
        return settings.stage_assignments[stage] || settings.default_model;
    }

    function getModelDisplayName(modelName) {
        const model = models.find(m => m.name === modelName);
        if (!model) return modelName;
        
        let displayName = modelName;
        if (model.family) {
            displayName = `${model.family} ${model.parameters || ''}`.trim();
            if (model.quantization) {
                displayName += ` (${model.quantization})`;
            }
        }
        return displayName;
    }

    if (loading) {
        return (
            <div className="model-settings" dir="rtl">
                <header>
                    <h2>{t('model_settings_title')}</h2>
                    <button type="button" onClick={onClose}>×</button>
                </header>
                <div className="loading">{t('model_settings_loading')}</div>
            </div>
        );
    }

    return (
        <div className="model-settings" dir="rtl">
            <header>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <h2>{t('model_settings_title')}</h2>
                    <RuntimeStatus compact={true} autoRefresh={true} />
                </div>
                <button type="button" onClick={onClose}>×</button>
            </header>
            
            <div className="model-settings-content">
                <section className="ollama-status">
                    <h3>{t('model_settings_ollama_status')}</h3>
                    <div className={`status-indicator ${ollamaConnected ? 'connected' : 'disconnected'}`}>
                        {ollamaConnected ? (
                            <>
                                <CheckCircle2 size={16} />
                                <span>{t('model_settings_ollama_connected')}</span>
                            </>
                        ) : (
                            <>
                                <XCircle size={16} />
                                <span>{t('model_settings_ollama_disconnected')}</span>
                            </>
                        )}
                    </div>
                    <div className="ollama-actions">
                        <button type="button" onClick={refreshModels} disabled={!ollamaConnected}>
                            <RefreshCw size={14} />
                            {t('model_settings_refresh_models')}
                        </button>
                        <small>{t('model_settings_endpoint').replace('{endpoint}', settings.ollama_endpoint)}</small>
                    </div>
                </section>

                <section className="available-models">
                    <h3>{t('model_settings_available_models').replace('{count}', models.length)}</h3>
                    {models.length > 0 ? (
                        <div className="model-list">
                            {models.map(model => (
                                <div key={model.name} className="model-item">
                                    <div className="model-name">{getModelDisplayName(model.name)}</div>
                                    <div className="model-details">
                                        {model.family && <span className="model-family">{model.family}</span>}
                                        {model.parameters && <span className="model-params">{model.parameters}</span>}
                                        {model.quantization && <span className="model-quant">{model.quantization}</span>}
                                        {model.supports_tool_calls && <span className="model-tool-calls">{t('model_settings_tool_calls')}</span>}
                                    </div>
                                    <div className="model-size">
                                        {t('model_settings_model_size').replace('{size}', (model.size / 1024 / 1024 / 1024).toFixed(2))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="no-models">
                            <AlertCircle size={24} />
                            <p>{t('model_settings_no_models_title')}</p>
                            <small dangerouslySetInnerHTML={{ __html: t('model_settings_no_models_hint') }} />
                        </div>
                    )}
                </section>

                <section className="default-model">
                    <h3>{t('model_settings_default_model')}</h3>
                    <p className="section-description">{t('model_settings_default_description')}</p>
                    <select 
                        value={settings.default_model}
                        onChange={(e) => updateDefaultModel(e.target.value)}
                        disabled={models.length === 0}
                    >
                        {models.length > 0 ? (
                            models.map(model => (
                                <option key={model.name} value={model.name}>
                                    {getModelDisplayName(model.name)}
                                </option>
                            ))
                        ) : (
                            <option value="qwen3.5:0.8b">{t('model_settings_default_fallback')}</option>
                        )}
                    </select>
                </section>

                <section className="stage-models">
                    <h3>{t('model_settings_stage_models')}</h3>
                    <p className="section-description">{t('model_settings_stage_description')}</p>
                    
                    <table className="stage-model-table">
                        <thead>
                            <tr>
                                <th>{t('model_settings_table_stage')}</th>
                                <th>{t('model_settings_table_role')}</th>
                                <th>{t('model_settings_table_model')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {stages.map(stage => (
                                <tr key={stage}>
                                    <td className="stage-name">
                                        <strong>{stageLabels[stage]}</strong>
                                        <small>{stage}</small>
                                    </td>
                                    <td className="stage-role">
                                        {t(`model_settings_role_${stage}`)}
                                    </td>
                                    <td className="stage-model">
                                        <select
                                            value={getStageModel(stage)}
                                            onChange={(e) => updateStageModel(stage, e.target.value)}
                                            disabled={models.length === 0}
                                        >
                                            <option value="">{t('model_settings_stage_use_default')}</option>
                                            {models.map(model => (
                                                <option key={`${stage}-${model.name}`} value={model.name}>
                                                    {getModelDisplayName(model.name)}
                                                </option>
                                            ))}
                                        </select>
                                        <small className="model-hint">
                                            {getStageModel(stage) === settings.default_model ? 
                                                t('model_settings_model_hint_default') : 
                                                t('model_settings_model_hint_custom').replace('{model}', getModelDisplayName(getStageModel(stage)))}
                                        </small>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>

                <section className="combo-selector-section">
                    <h3>🚀 Quick Model Selection (Runtime + Model)</h3>
                    <p className="section-description">
                        Choose who writes the code: select a runtime (codex, claude, opencode) 
                        combined with a model (OpenAI, local Ollama, AvalAI gateway).
                    </p>
                    <ComboSelector 
                        project={{ id: projectId, name: 'Current Project' }}
                        onApply={(result) => {
                            setSuccess(`Applied combo: ${result.combo.label}`);
                            setTimeout(() => {
                                setSuccess('');
                                loadData(); // Refresh settings
                            }, 2000);
                        }}
                    />
                </section>

                <section className="execution-profile">
                    <h3>Execution Profile</h3>
                    <p className="section-description">Configure runtime and model execution preferences for this project</p>
                    <div style={{ marginTop: '12px', padding: '12px', background: '#f9fafb', borderRadius: '8px', border: '1px solid #e5e7eb' }}>
                        <ProfileSelector
                            project={{ id: projectId, name: 'Current Project' }}
                            onApply={(updatedProject) => {
                                setSuccess('Profile configuration applied successfully');
                                setTimeout(() => setSuccess(''), 3000);
                            }}
                        />
                    </div>
                </section>

                {error && (
                    <div className="error-message">
                        <AlertCircle size={16} />
                        {error}
                    </div>
                )}
                {success && (
                    <div className="success-message">
                        <CheckCircle2 size={16} />
                        {success}
                    </div>
                )}

                <div className="action-buttons">
                    <button type="button" onClick={onClose} className="secondary">
                        {t('model_settings_cancel')}
                    </button>
                    <button 
                        type="button" 
                        onClick={saveSettings} 
                        disabled={saving || models.length === 0}
                        className="primary"
                    >
                        {saving ? (
                            <>
                                <RefreshCw size={14} className="spin" />
                                {t('model_settings_saving')}
                            </>
                        ) : (
                            <>
                                <Save size={14} />
                                {t('model_settings_save')}
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
