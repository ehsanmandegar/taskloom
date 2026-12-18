import { t, tf, getLanguage } from './i18n';
import React, { useState, useEffect, useRef } from 'react';
import { ExecutionAPI } from './api_client.js';
import { ModalShell } from './ui.jsx';

/**
 * Runtime Status Component
 * Displays availability and status of all runtimes
 * 
 * @param {Object} props
 * @param {boolean} props.autoRefresh - Enable automatic refresh (default: true)
 * @param {number} props.refreshInterval - Refresh interval in milliseconds (default: 30000)
 * @param {boolean} props.compact - Compact mode for dashboard (default: false)
 */
export default function RuntimeStatus({ autoRefresh = true, refreshInterval = 30000, compact = false }) {
  const [runtimes, setRuntimes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastRefresh, setLastRefresh] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const intervalRef = useRef(null);

  useEffect(() => {
    loadRuntimes();

    if (autoRefresh) {
      intervalRef.current = setInterval(loadRuntimes, refreshInterval);
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [autoRefresh, refreshInterval]);

  async function loadRuntimes() {
    try {
      setLoading(true);
      setError(null);
      const data = await ExecutionAPI.getRuntimes();
      setRuntimes(data.runtimes || []);
      setLastRefresh(new Date());
    } catch (err) {
      setError(err.message);
      console.error('Failed to load runtime status:', err);
    } finally {
      setLoading(false);
    }
  }

  function getStatusIcon(status) {
    switch (status) {
      case 'available':
        return '✅';
      case 'not_installed':
        return '❌';
      case 'unavailable':
        return '⚠️';
      default:
        return '❓';
    }
  }

  function getStatusText(status) {
    switch (status) {
      case 'available':
        return t('runtime_available');
      case 'not_installed':
        return t('runtime_not_installed');
      case 'unavailable':
        return t('runtime_unavailable');
      default:
        return t('unknown');
    }
  }

  function getAvailableCount() {
    return runtimes.filter(r => r.status === 'available').length;
  }

  if (compact) {
    // Compact mode for dashboard
    const availableCount = getAvailableCount();
    const totalCount = runtimes.length;

    return (
      <>
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          padding: '4px 8px',
          background: availableCount > 0 ? '#d1fae5' : '#fee2e2',
          border: `1px solid ${availableCount > 0 ? '#6ee7b7' : '#fca5a5'}`,
          borderRadius: '6px',
          fontSize: '11px',
          cursor: 'pointer'
        }}
        title={tf('runtime_status_summary', availableCount, totalCount)}
        onClick={() => setShowModal(true)}
        >
          <span style={{ marginLeft: '4px' }}>
            {runtimes.map(r => getStatusIcon(r.status)).join('')}
          </span>
          <span style={{ fontWeight: 600 }}>
            {availableCount}/{totalCount}
          </span>
        </div>

        {showModal && (
          <ModalShell onClose={() => setShowModal(false)}>
            <div style={{
              background: '#fff',
              borderRadius: '12px',
              padding: '24px',
              maxWidth: '500px',
              width: '90vw',
              maxHeight: '80vh',
              overflow: 'auto',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)'
            }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '20px',
                paddingBottom: '12px',
                borderBottom: '2px solid #e5e7eb'
              }}>
                <div>
                  <h2 style={{ 
                    fontSize: '18px', 
                    fontWeight: 700, 
                    color: '#111827',
                    margin: 0,
                    marginBottom: '4px'
                  }}>{t('runtime_status_title')}</h2>
                  <p style={{
                    fontSize: '12px',
                    color: '#6b7280',
                    margin: 0
                  }}>
                    {availableCount} {t('runtime_status_of')} {totalCount} {t('runtime_status_available_suffix')}</p>
                </div>
                <button
                  onClick={loadRuntimes}
                  disabled={loading}
                  style={{
                    padding: '6px 12px',
                    fontSize: '12px',
                    background: loading ? '#d1d5db' : '#3b82f6',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: loading ? 'not-allowed' : 'pointer',
                    opacity: loading ? 0.6 : 1,
                    fontWeight: 500
                  }}
                >
                  {loading ? t('loading') : t('runtime_refresh')}
                </button>
              </div>

              {error && (
                <div style={{
                  marginBottom: '16px',
                  padding: '12px',
                  background: '#fee2e2',
                  border: '1px solid #fca5a5',
                  borderRadius: '8px',
                  color: '#dc2626',
                  fontSize: '12px'
                }}>{t('error_colon')} {error}
                </div>
              )}

              {loading && runtimes.length === 0 ? (
                <div style={{ 
                  textAlign: 'center', 
                  color: '#6b7280', 
                  fontSize: '13px', 
                  padding: '32px' 
                }}>{t('loading')}</div>
              ) : runtimes.length === 0 ? (
                <div style={{ 
                  textAlign: 'center', 
                  color: '#6b7280', 
                  fontSize: '13px', 
                  padding: '32px' 
                }}>{t('runtime_none_found')}</div>
              ) : (
                <>
                  <div style={{ marginBottom: '16px' }}>
                    {runtimes.map(runtime => (
                      <div
                        key={runtime.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '12px',
                          marginBottom: '8px',
                          borderRadius: '8px',
                          background: runtime.status === 'available' ? '#f0fdf4' : '#fef2f2',
                          border: `1px solid ${runtime.status === 'available' ? '#bbf7d0' : '#fecaca'}`
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
                          <span style={{ fontSize: '20px', marginLeft: '12px' }}>
                            {getStatusIcon(runtime.status)}
                          </span>
                          <div>
                            <div style={{ 
                              fontSize: '14px', 
                              fontWeight: 600, 
                              color: '#111827',
                              marginBottom: '2px'
                            }}>
                              {runtime.name}
                            </div>
                            {runtime.version && (
                              <div style={{ fontSize: '11px', color: '#6b7280' }}>{t('release')} {runtime.version}
                              </div>
                            )}
                            {runtime.supported_providers && runtime.supported_providers.length > 0 && (
                              <div style={{ fontSize: '11px', color: '#6b7280', marginTop: '2px' }}>
                                {runtime.supported_providers.join(', ')}
                              </div>
                            )}
                          </div>
                        </div>
                        <div style={{
                          fontSize: '11px',
                          padding: '4px 10px',
                          borderRadius: '6px',
                          background: runtime.status === 'available' ? '#22c55e' : runtime.status === 'not_installed' ? '#ef4444' : '#f59e0b',
                          color: '#fff',
                          fontWeight: 700,
                          whiteSpace: 'nowrap'
                        }}>
                          {getStatusText(runtime.status)}
                        </div>
                      </div>
                    ))}
                  </div>

                  {lastRefresh && (
                    <div style={{
                      marginTop: '16px',
                      paddingTop: '12px',
                      borderTop: '1px solid #e5e7eb',
                      textAlign: 'center',
                      fontSize: '11px',
                      color: '#9ca3af'
                    }}>{t('last_update_colon')} {lastRefresh.toLocaleTimeString(getLanguage() === 'fa' ? 'fa-IR-u-nu-latn' : 'en-US')}
                    </div>
                  )}
                </>
              )}

              <div style={{ 
                marginTop: '20px', 
                display: 'flex', 
                justifyContent: 'flex-end' 
              }}>
                <button
                  onClick={() => setShowModal(false)}
                  style={{
                    padding: '8px 16px',
                    fontSize: '13px',
                    background: '#f3f4f6',
                    color: '#374151',
                    border: '1px solid #d1d5db',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontWeight: 500
                  }}
                >{t('agent_suggest_dismiss')}</button>
              </div>
            </div>
          </ModalShell>
        )}
      </>
    );
  }

  return (
    <div style={{
      padding: '12px',
      border: '1px solid #e5e7eb',
      borderRadius: '8px',
      background: '#fff'
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '12px'
      }}>
        <div style={{ fontSize: '13px', fontWeight: 600, color: '#374151' }}>{t('runtime_status_header')}</div>
        <button
          onClick={loadRuntimes}
          disabled={loading}
          style={{
            padding: '4px 8px',
            fontSize: '11px',
            background: loading ? '#d1d5db' : '#3b82f6',
            color: '#fff',
            border: 'none',
            borderRadius: '4px',
            cursor: loading ? 'not-allowed' : 'pointer',
            opacity: loading ? 0.6 : 1
          }}
        >
          {loading ? t('loading') : t('runtime_refresh')}
        </button>
      </div>

      {error && (
        <div style={{
          marginBottom: '12px',
          padding: '8px',
          background: '#fee2e2',
          border: '1px solid #fca5a5',
          borderRadius: '6px',
          color: '#dc2626',
          fontSize: '11px'
        }}>{t('error_colon')} {error}
        </div>
      )}

      {loading && runtimes.length === 0 ? (
        <div style={{ textAlign: 'center', color: '#6b7280', fontSize: '12px', padding: '12px' }}>{t('loading')}</div>
      ) : runtimes.length === 0 ? (
        <div style={{ textAlign: 'center', color: '#6b7280', fontSize: '12px', padding: '12px' }}>{t('runtime_none_found')}</div>
      ) : (
        <>
          {runtimes.map(runtime => (
            <div
              key={runtime.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px',
                marginBottom: '6px',
                borderRadius: '6px',
                background: '#f9fafb',
                border: '1px solid #e5e7eb'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
                <span style={{ fontSize: '16px', marginLeft: '8px' }}>
                  {getStatusIcon(runtime.status)}
                </span>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 500, color: '#111827' }}>
                    {runtime.name}
                  </div>
                  {runtime.version && (
                    <div style={{ fontSize: '10px', color: '#6b7280' }}>{t('release')} {runtime.version}
                    </div>
                  )}
                </div>
              </div>
              <div style={{
                fontSize: '11px',
                padding: '2px 8px',
                borderRadius: '4px',
                background: runtime.status === 'available' ? '#d1fae5' : '#fee2e2',
                color: runtime.status === 'available' ? '#065f46' : '#dc2626',
                fontWeight: 600
              }}>
                {getStatusText(runtime.status)}
              </div>
            </div>
          ))}

          {lastRefresh && (
            <div style={{
              marginTop: '8px',
              textAlign: 'center',
              fontSize: '10px',
              color: '#9ca3af'
            }}>{t('last_update_colon')} {lastRefresh.toLocaleTimeString(getLanguage() === 'fa' ? 'fa-IR-u-nu-latn' : 'en-US')}
            </div>
          )}
        </>
      )}
    </div>
  );
}
