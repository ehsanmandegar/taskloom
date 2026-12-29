import Skeleton from './skeleton.jsx';
import { t, tf, getLanguage } from './i18n';
import React, { useState, useEffect, useRef } from 'react';
import { ExecutionAPI } from './api_client.js';
import { ModalShell } from './ui.jsx';
import './runtime_status.css';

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
        <div
          role="button"
          tabIndex={0}
          className="runtime-badge"
          title={tf('runtime_status_summary', availableCount, totalCount)}
          onClick={() => setShowModal(true)}
          onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setShowModal(true); } }}
        >
          <span className="runtime-dots" aria-hidden="true">
            {runtimes.map(r => <span key={r.id} className={`runtime-dot runtime-${r.status}`} />)}
          </span>
          <span className="runtime-count">{availableCount}/{totalCount}</span>
        </div>

        {showModal && (
          <ModalShell onClose={() => setShowModal(false)}>
            <div className="runtime-panel">
              <div className="runtime-panel-head">
                <div>
                  <h2>{t('runtime_status_title')}</h2>
                  <p>{availableCount} {t('runtime_status_of')} {totalCount} {t('runtime_status_available_suffix')}</p>
                </div>
                <button type="button" className="runtime-btn runtime-btn-primary" onClick={loadRuntimes} disabled={loading}>
                  {loading ? t('loading') : t('runtime_refresh')}
                </button>
              </div>

              {error && <div className="runtime-error" role="alert">{t('error_colon')} {error}</div>}

              {loading && runtimes.length === 0 ? (
                <Skeleton />
              ) : runtimes.length === 0 ? (
                <div className="runtime-empty">{t('runtime_none_found')}</div>
              ) : (
                <>
                  <div className="runtime-list">
                    {runtimes.map(runtime => (
                      <div key={runtime.id} className="runtime-row">
                        <div className="runtime-row-main">
                          <span className={`runtime-dot runtime-dot-lg runtime-${runtime.status}`} aria-hidden="true" />
                          <div>
                            <strong>{runtime.name}</strong>
                            {runtime.version && <small>{t('release')} {runtime.version}</small>}
                            {runtime.supported_providers && runtime.supported_providers.length > 0 && (
                              <small>{runtime.supported_providers.join(', ')}</small>
                            )}
                          </div>
                        </div>
                        <span className={`runtime-status-pill runtime-${runtime.status}`}>{getStatusText(runtime.status)}</span>
                      </div>
                    ))}
                  </div>

                  {lastRefresh && (
                    <div className="runtime-timestamp">
                      {t('last_update_colon')} {lastRefresh.toLocaleTimeString(getLanguage() === 'fa' ? 'fa-IR-u-nu-latn' : 'en-US')}
                    </div>
                  )}
                </>
              )}

              <div className="runtime-panel-actions">
                <button type="button" className="runtime-btn" onClick={() => setShowModal(false)}>{t('agent_suggest_dismiss')}</button>
              </div>
            </div>
          </ModalShell>
        )}
      </>
    );
  }

  return (
    <div className="runtime-panel runtime-panel-inline">
      <div className="runtime-panel-head">
        <div className="runtime-title">{t('runtime_status_header')}</div>
        <button type="button" className="runtime-btn runtime-btn-primary" onClick={loadRuntimes} disabled={loading}>
          {loading ? t('loading') : t('runtime_refresh')}
        </button>
      </div>

      {error && <div className="runtime-error" role="alert">{t('error_colon')} {error}</div>}

      {loading && runtimes.length === 0 ? (
        <Skeleton />
      ) : runtimes.length === 0 ? (
        <div className="runtime-empty">{t('runtime_none_found')}</div>
      ) : (
        <>
          <div className="runtime-list">
            {runtimes.map(runtime => (
              <div key={runtime.id} className="runtime-row runtime-row-compact">
                <div className="runtime-row-main">
                  <span className={`runtime-dot runtime-dot-lg runtime-${runtime.status}`} aria-hidden="true" />
                  <div>
                    <strong>{runtime.name}</strong>
                    {runtime.version && <small>{t('release')} {runtime.version}</small>}
                  </div>
                </div>
                <span className={`runtime-status-pill runtime-${runtime.status}`}>{getStatusText(runtime.status)}</span>
              </div>
            ))}
          </div>

          {lastRefresh && (
            <div className="runtime-timestamp">
              {t('last_update_colon')} {lastRefresh.toLocaleTimeString(getLanguage() === 'fa' ? 'fa-IR-u-nu-latn' : 'en-US')}
            </div>
          )}
        </>
      )}
    </div>
  );
}
