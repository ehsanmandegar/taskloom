import { t } from './i18n';
import React, { useState, useEffect } from 'react';
import { ExecutionAPI } from './api_client.js';

/**
 * Runtime Selector Component
 * Allows users to select an AI runtime/provider
 * 
 * @param {Object} props
 * @param {string} props.value - Currently selected runtime ID
 * @param {function} props.onChange - Callback when runtime changes (runtimeId) => void
 * @param {string} props.scope - Selection scope: 'project', 'stage', 'agent', or 'task'
 * @param {boolean} props.disabled - Whether the selector is disabled
 */
export default function RuntimeSelector({ value, onChange, scope = 'project', disabled = false }) {
  const [runtimes, setRuntimes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedRuntime, setSelectedRuntime] = useState(value);

  useEffect(() => {
    loadRuntimes();
  }, []);

  useEffect(() => {
    setSelectedRuntime(value);
  }, [value]);

  async function loadRuntimes() {
    try {
      setLoading(true);
      setError(null);
      const data = await ExecutionAPI.getRuntimes();
      setRuntimes(data.runtimes || []);
    } catch (err) {
      setError(err.message);
      console.error('Failed to load runtimes:', err);
    } finally {
      setLoading(false);
    }
  }

  function handleRuntimeChange(runtimeId) {
    setSelectedRuntime(runtimeId);
    if (onChange) {
      onChange(runtimeId);
    }
  }

  function getStatusBadge(runtime) {
    const statusColors = {
      available: '#10b981',
      not_installed: '#ef4444',
      unavailable: '#f59e0b'
    };
    const color = statusColors[runtime.status] || '#6b7280';
    return (
      <span style={{
        fontSize: '10px',
        padding: '2px 6px',
        borderRadius: '4px',
        background: color,
        color: '#fff',
        fontWeight: 600
      }}>
        {runtime.status === 'available' ? t('runtime_available') : runtime.status === 'not_installed' ? t('runtime_not_installed') : t('runtime_unavailable')}
      </span>
    );
  }

  function getSelectedRuntimeInfo() {
    const runtime = runtimes.find(r => r.id === selectedRuntime);
    if (!runtime) return null;

    return (
      <div style={{
        marginTop: '12px',
        padding: '12px',
        background: '#f0f9ff',
        borderRadius: '6px',
        border: '1px solid #bae6fd',
        fontSize: '12px'
      }}>
        <div style={{ marginBottom: '4px', fontWeight: 600, color: '#0369a1' }}>{t('runtime_selected_label')} {runtime.name}
        </div>
        <div style={{ color: '#0c4a6e', marginBottom: '2px' }}>{t('status_colon')} {runtime.status === 'available' ? t('runtime_available') : t('runtime_unavailable')}
        </div>
        <div style={{ color: '#0c4a6e', marginBottom: '2px' }}>{t('provider_colon')} {runtime.supported_providers?.join(', ')}
        </div>
        {runtime.version && (
          <div style={{ color: '#0c4a6e' }}>{t('version_colon')} {runtime.version}
          </div>
        )}
        {runtime.error && (
          <div style={{ color: '#dc2626', marginTop: '4px', fontSize: '11px' }}>{t('error_colon')} {runtime.error}
          </div>
        )}
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{ padding: '12px', textAlign: 'center', color: '#6b7280' }}>{t('loading')}</div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: '12px', color: '#dc2626', fontSize: '12px' }}>{t('runtime_load_error')} {error}
        <button
          onClick={loadRuntimes}
          style={{
            marginRight: '8px',
            padding: '4px 8px',
            fontSize: '11px',
            background: '#3b82f6',
            color: '#fff',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer'
          }}
        >{t('retry')}</button>
      </div>
    );
  }

  return (
    <div style={{ padding: '12px', border: '1px solid #e5e7eb', borderRadius: '8px' }}>
      <div style={{ marginBottom: '12px', fontSize: '13px', fontWeight: 600, color: '#374151' }}>
        {t('runtime_selector_title')}
      </div>

      {runtimes.length === 0 ? (
        <div style={{ color: '#6b7280', fontSize: '12px' }}>{t('runtime_none_available')}</div>
      ) : (
        <div>
          {runtimes.map(runtime => (
            <div
              key={runtime.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                padding: '8px',
                marginBottom: '6px',
                borderRadius: '6px',
                background: selectedRuntime === runtime.id ? '#eff6ff' : 'transparent',
                border: `1px solid ${selectedRuntime === runtime.id ? '#3b82f6' : '#e5e7eb'}`,
                cursor: disabled ? 'not-allowed' : 'pointer',
                opacity: disabled ? 0.6 : 1
              }}
              onClick={() => !disabled && handleRuntimeChange(runtime.id)}
            >
              <input
                type="radio"
                name={`runtime-${scope}`}
                value={runtime.id}
                checked={selectedRuntime === runtime.id}
                onChange={() => handleRuntimeChange(runtime.id)}
                disabled={disabled}
                style={{ marginLeft: '8px', cursor: disabled ? 'not-allowed' : 'pointer' }}
              />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '12px', fontWeight: 500, color: '#111827' }}>
                  {runtime.name}
                  {runtime.supported_providers && (
                    <span style={{ fontSize: '11px', color: '#6b7280', marginRight: '6px' }}>
                      ({runtime.supported_providers.join(', ')})
                    </span>
                  )}
                </div>
              </div>
              {getStatusBadge(runtime)}
            </div>
          ))}
        </div>
      )}

      {selectedRuntime && getSelectedRuntimeInfo()}
    </div>
  );
}
