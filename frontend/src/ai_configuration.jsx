import React, { useState, useEffect } from 'react';
import { Brain, ChevronRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { t } from './i18n';
import { authHeaders } from './auth.js';

const API = import.meta.env.VITE_API_URL || '';

/**
 * AI Configuration panel for Discovery and Initialization
 */
export default function AIConfiguration({ specification, onUpdate, language = 'en' }) {
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const [discoveryProvider, setDiscoveryProvider] = useState(
    specification.discovery_provider || 'ollama'
  );
  const [discoveryModel, setDiscoveryModel] = useState(
    specification.discovery_model || 'qwen3.5:0.8b'
  );
  
  const [initProvider, setInitProvider] = useState(
    specification.initialization_provider || 'ollama'
  );
  const [initModel, setInitModel] = useState(
    specification.initialization_model || 'qwen3.5:0.8b'
  );
  
  const isRTL = language === 'fa';
  
  useEffect(() => {
    loadProviders();
  }, []);
  
  const loadProviders = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API}/api/ai/providers`, { headers: authHeaders() });
      if (response.ok) {
        const data = await response.json();
        setProviders(data);
        
        // Set intelligent defaults based on availability
        const availableProvider = data.find(p => p.available);
        if (availableProvider && !specification.discovery_provider) {
          setDiscoveryProvider(availableProvider.id);
          setInitProvider(availableProvider.id);
        }
      }
    } catch (error) {
      console.error('Failed to load providers:', error);
    } finally {
      setLoading(false);
    }
  };
  
  const handleContinue = () => {
    const updatedSpec = {
      ...specification,
      discovery_provider: discoveryProvider,
      discovery_model: discoveryModel,
      initialization_provider: initProvider,
      initialization_model: initModel
    };
    onUpdate(updatedSpec);
  };
  
  const getProviderStatus = (providerId) => {
    const provider = providers.find(p => p.id === providerId);
    return provider?.available || false;
  };
  
  const providerLabels = {
    'ollama': t('ai_config_provider_ollama', language),
    'codex': t('ai_config_provider_codex', language),
    'claude': t('ai_config_provider_claude', language)
  };
  
  const getProviderLabel = (providerId) => {
    return providerLabels[providerId] || providerId;
  };
  
  const isConfigValid = discoveryProvider && discoveryModel && initProvider && initModel;
  
  if (loading) {
    return (
      <div className="ai-configuration loading" dir={isRTL ? 'rtl' : 'ltr'}>
        <div className="loading-message">
          {t('ai_config_checking_providers')}
        </div>
      </div>
    );
  }
  
  return (
    <div className="ai-configuration" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="config-header">
        <Brain size={20} />
        <h3>
          {t('ai_config_configure_agents')}
        </h3>
      </div>
      
      <div className="config-description">
        {t('ai_config_agents_intro')
        }
      </div>
      
      <div className="ai-roles">
        {/* Discovery AI */}
        <div className="ai-role-section">
          <div className="role-header">
            <h4>{t('ai_config_discovery_title')}</h4>
            <p>{t('ai_config_discovery_hint')}</p>
          </div>
          
          <div className="role-config">
            <div className="config-field">
              <label>{t('provider')}</label>
              <div className="provider-select-wrapper">
                <select
                  value={discoveryProvider}
                  onChange={(e) => setDiscoveryProvider(e.target.value)}
                  className="config-select"
                >
                  {providers.map(provider => (
                    <option key={provider.id} value={provider.id}>
                      {getProviderLabel(provider.id)}
                      {!provider.available && ' (unavailable)'}
                    </option>
                  ))}
                </select>
                {getProviderStatus(discoveryProvider) ? (
                  <CheckCircle2 size={16} className="status-icon available" />
                ) : (
                  <AlertCircle size={16} className="status-icon unavailable" />
                )}
              </div>
            </div>
            
            <div className="config-field">
              <label>{t('model')}</label>
              <input
                type="text"
                value={discoveryModel}
                onChange={(e) => setDiscoveryModel(e.target.value)}
                placeholder={t('ai_config_model_name')}
                className="config-input"
              />
            </div>
          </div>
        </div>
        
        {/* Initialization AI */}
        <div className="ai-role-section">
          <div className="role-header">
            <h4>{t('ai_config_initialization_title')}</h4>
            <p>{t('ai_config_initialization_hint')}</p>
          </div>
          
          <div className="role-config">
            <div className="config-field">
              <label>{t('provider')}</label>
              <div className="provider-select-wrapper">
                <select
                  value={initProvider}
                  onChange={(e) => setInitProvider(e.target.value)}
                  className="config-select"
                >
                  {providers.map(provider => (
                    <option key={provider.id} value={provider.id}>
                      {getProviderLabel(provider.id)}
                      {!provider.available && ' (unavailable)'}
                    </option>
                  ))}
                </select>
                {getProviderStatus(initProvider) ? (
                  <CheckCircle2 size={16} className="status-icon available" />
                ) : (
                  <AlertCircle size={16} className="status-icon unavailable" />
                )}
              </div>
            </div>
            
            <div className="config-field">
              <label>{t('model')}</label>
              <input
                type="text"
                value={initModel}
                onChange={(e) => setInitModel(e.target.value)}
                placeholder={t('ai_config_model_name')}
                className="config-input"
              />
            </div>
          </div>
        </div>
      </div>
      
      {(!getProviderStatus(discoveryProvider) || !getProviderStatus(initProvider)) && (
        <div className="warning-message">
          <AlertCircle size={16} />
          <span>
            {t('ai_config_providers_unavailable')
            }
          </span>
        </div>
      )}
      
      <div className="config-actions">
        <button 
          onClick={handleContinue}
          disabled={!isConfigValid}
          className="btn-primary"
        >
          {t('ai_config_continue_review')}
          <ChevronRight size={16} />
        </button>
      </div>
      
      <style jsx>{`
        .ai-configuration {
          padding: 24px;
          background: white;
          border-radius: 8px;
          border: 1px solid #e5e7eb;
        }
        
        .ai-configuration.loading {
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 400px;
        }
        
        .loading-message {
          font-size: 14px;
          color: #6b7280;
        }
        
        .config-header {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 8px;
        }
        
        .config-header h3 {
          margin: 0;
          font-size: 18px;
          font-weight: 600;
        }
        
        .config-description {
          color: #6b7280;
          font-size: 14px;
          margin-bottom: 24px;
        }
        
        .ai-roles {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 16px;
          margin-bottom: 24px;
        }
        
        @media (max-width: 768px) {
          .ai-roles {
            grid-template-columns: 1fr;
          }
        }
        
        .ai-role-section {
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          padding: 16px;
          background: #f9fafb;
        }
        
        .role-header h4 {
          margin: 0 0 4px 0;
          font-size: 15px;
          font-weight: 600;
        }
        
        .role-header p {
          margin: 0 0 16px 0;
          font-size: 13px;
          color: #6b7280;
        }
        
        .role-config {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        
        .config-field {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        
        .config-field label {
          font-size: 13px;
          font-weight: 500;
          color: #374151;
        }
        
        .provider-select-wrapper {
          position: relative;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        
        .config-select {
          flex: 1;
          min-width: 0;
          padding-block: 8px;
          padding-inline: 10px 30px;
          border: 1px solid var(--gray-6);
          border-radius: 10px;
          font-size: 13px;
          background-color: var(--gray-2);
          color: var(--gray-12);
          cursor: pointer;
        }
        
        .config-select:focus {
          outline: none;
          border-color: var(--accent-9);
          background-color: var(--color-panel-solid);
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent-9) 20%, transparent);
        }
        
        .config-input {
          padding: 8px 10px;
          border: 1px solid #d1d5db;
          border-radius: 6px;
          font-size: 14px;
          background: white;
        }
        
        .config-input:focus {
          outline: none;
          border-color: #3b82f6;
          box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
        }
        
        .status-icon {
          flex-shrink: 0;
        }
        
        .status-icon.available {
          color: #10b981;
        }
        
        .status-icon.unavailable {
          color: #ef4444;
        }
        
        .warning-message {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 12px 16px;
          background: #fef3c7;
          border: 1px solid #fbbf24;
          border-radius: 6px;
          font-size: 14px;
          color: #92400e;
          margin-bottom: 16px;
        }
        
        .config-actions {
          display: flex;
          justify-content: flex-end;
        }
        
        .btn-primary {
          padding: 12px 24px;
          background: #10b981;
          color: white;
          border: none;
          border-radius: 8px;
          cursor: pointer;
          font-weight: 500;
          display: flex;
          align-items: center;
          gap: 8px;
          transition: background 0.2s;
        }
        
        .btn-primary:hover:not(:disabled) {
          background: #059669;
        }
        
        .btn-primary:disabled {
          background: #9ca3af;
          cursor: not-allowed;
        }
      `}</style>
    </div>
  );
}
