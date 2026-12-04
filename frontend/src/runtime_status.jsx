import React, { useState, useEffect, useRef } from 'react';
import { ExecutionAPI } from './api_client.js';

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
        return 'موجود';
      case 'not_installed':
        return 'نصب نشده';
      case 'unavailable':
        return 'در دسترس نیست';
      default:
        return 'نامشخص';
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
      title={`${availableCount} از ${totalCount} runtime موجود است`}
      onClick={loadRuntimes}
      >
        <span style={{ marginLeft: '4px' }}>
          {runtimes.map(r => getStatusIcon(r.status)).join('')}
        </span>
        <span style={{ fontWeight: 600 }}>
          {availableCount}/{totalCount}
        </span>
      </div>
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
        <div style={{ fontSize: '13px', fontWeight: 600, color: '#374151' }}>
          وضعیت Runtime
        </div>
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
          {loading ? 'در حال بارگذاری...' : 'بروزرسانی'}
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
        }}>
          خطا: {error}
        </div>
      )}

      {loading && runtimes.length === 0 ? (
        <div style={{ textAlign: 'center', color: '#6b7280', fontSize: '12px', padding: '12px' }}>
          در حال بارگذاری...
        </div>
      ) : runtimes.length === 0 ? (
        <div style={{ textAlign: 'center', color: '#6b7280', fontSize: '12px', padding: '12px' }}>
          هیچ runtime یافت نشد
        </div>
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
                    <div style={{ fontSize: '10px', color: '#6b7280' }}>
                      نسخه {runtime.version}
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
            }}>
              آخرین بروزرسانی: {lastRefresh.toLocaleTimeString('fa-IR')}
            </div>
          )}
        </>
      )}
    </div>
  );
}
