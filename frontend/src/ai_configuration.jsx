import React, { useState, useEffect } from 'react';
import { Brain, ChevronRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { t } from './i18n';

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
      const response = await fetch(`${API}/api/ai/providers`);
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
    'ollama': { en: 'Ollama (Local)', fa: 'اولاما (محلی)' },
    'codex': { en: 'Codex CLI', fa: 'کدکس CLI' },
    'claude': { en: 'Claude CLI', fa: 'کلود CLI' }
  };
  
  const getProviderLabel = (providerId) => {
    return providerLabels[providerId]?.[language] || providerId;
  };
  
  const isConfigValid = discoveryProvider && discoveryModel && initProvider && initModel;
  
  if (loading) {
    return (
      <div className="ai-configuration loading" dir={isRTL ? 'rtl' : 'ltr'}>
        <div className="loading-message">
          {isRTL ? 'در حال بررسی ارائه‌دهندگان...' : 'Checking providers...'}
        </div>
      </div>
    );
  }
  
  return (
    <div className="ai-configuration" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="config-header">
        <Brain size={20} />
        <h3>
          {isRTL ? 'پیکربندی عامل‌های هوش مصنوعی' : 'Configure AI Agents'}
        </h3>
      </div>
      
      <div className="config-description">
        {isRTL 
          ? 'دو عامل AI مختلف را برای گفتگو و ساخت پروژه انتخاب کنید.'
          : 'Choose different AI agents for conversation and project creation.'
        }
      </div>
      
      <div className="ai-roles">
        {/* Discovery AI */}
        <div className="ai-role-section">
          <div className="role-header">
            <h4>{isRTL ? '🔍 هوش مصنوعی کاوش (Discovery AI)' : '🔍 Discovery AI'}</h4>
            <p>{isRTL ? 'برای جمع‌آوری نیازمندی‌ها و گفتگو' : 'For requirements gathering and conversation'}</p>
          </div>
          
          <div className="role-config">
            <div className="config-field">
              <label>{isRTL ? 'ارائه‌دهنده' : 'Provider'}</label>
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
              <label>{isRTL ? 'مدل' : 'Model'}</label>
              <input
                type="text"
                value={discoveryModel}
                onChange={(e) => setDiscoveryModel(e.target.value)}
                placeholder={isRTL ? 'نام مدل' : 'Model name'}
                className="config-input"
              />
            </div>
          </div>
        </div>
        
        {/* Initialization AI */}
        <div className="ai-role-section">
          <div className="role-header">
            <h4>{isRTL ? '⚡ هوش مصنوعی سازنده (Initialization AI)' : '⚡ Initialization AI'}</h4>
            <p>{isRTL ? 'برای ساخت پروژه و فایل‌ها' : 'For project creation and scaffolding'}</p>
          </div>
          
          <div className="role-config">
            <div className="config-field">
              <label>{isRTL ? 'ارائه‌دهنده' : 'Provider'}</label>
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
              <label>{isRTL ? 'مدل' : 'Model'}</label>
              <input
                type="text"
                value={initModel}
                onChange={(e) => setInitModel(e.target.value)}
                placeholder={isRTL ? 'نام مدل' : 'Model name'}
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
            {isRTL 
              ? 'یک یا چند ارائه‌دهنده انتخاب شده در دسترس نیست. لطفاً قبل از ادامه، آن‌ها را راه‌اندازی کنید.'
              : 'One or more selected providers are unavailable. Please start them before continuing.'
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
          {isRTL ? 'ادامه به بازبینی نهایی' : 'Continue to Review'}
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
          padding: 8px 10px;
          border: 1px solid #d1d5db;
          border-radius: 6px;
          font-size: 14px;
          background: white;
          cursor: pointer;
        }
        
        .config-select:focus {
          outline: none;
          border-color: #3b82f6;
          box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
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
