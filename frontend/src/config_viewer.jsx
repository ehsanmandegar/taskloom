import React, { useState, useEffect } from 'react';
import { ExecutionAPI } from './api_client.js';

/**
 * Configuration Viewer Component
 * Displays resolved configuration hierarchy
 * 
 * @param {Object} props
 * @param {Object} props.project - Project configuration
 * @param {string} props.taskId - Optional task ID
 * @param {string} props.agentName - Optional agent name
 * @param {string} props.stageName - Optional stage name
 */
export default function ConfigViewer({ project, taskId = null, agentName = null, stageName = null }) {
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    if (project) {
      loadConfiguration();
    }
  }, [project, taskId, agentName, stageName]);

  async function loadConfiguration() {
    try {
      setLoading(true);
      setError(null);
      const data = await ExecutionAPI.resolveConfiguration(project, taskId, agentName, stageName);
      setConfig(data);
    } catch (err) {
      setError(err.message);
      console.error('Failed to resolve configuration:', err);
    } finally {
      setLoading(false);
    }
  }

  function copyToClipboard() {
    if (config) {
      navigator.clipboard.writeText(JSON.stringify(config, null, 2));
      alert('پیکربندی کپی شد');
    }
  }

  if (!project) {
    return (
      <div style={{ padding: '12px', color: '#6b7280', fontSize: '12px', textAlign: 'center' }}>
        هیچ پروژه‌ای انتخاب نشده است
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{ padding: '12px', textAlign: 'center', color: '#6b7280' }}>
        در حال بارگذاری پیکربندی...
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: '12px' }}>
        <div style={{ color: '#dc2626', fontSize: '12px', marginBottom: '8px' }}>
          خطا در بارگذاری پیکربندی: {error}
        </div>
        <button
          onClick={loadConfiguration}
          style={{
            padding: '4px 8px',
            fontSize: '11px',
            background: '#3b82f6',
            color: '#fff',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer'
          }}
        >
          تلاش مجدد
        </button>
      </div>
    );
  }

  if (!config) {
    return (
      <div style={{ padding: '12px', color: '#6b7280', fontSize: '12px', textAlign: 'center' }}>
        پیکربندی یافت نشد
      </div>
    );
  }

  const hierarchy = config.hierarchy || [];
  const finalConfig = config.final_config || {};

  return (
    <div style={{
      padding: '12px',
      border: '1px solid #e5e7eb',
      borderRadius: '8px',
      background: '#fff'
    }}>
      {/* Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '12px'
      }}>
        <div style={{ fontSize: '13px', fontWeight: 600, color: '#374151' }}>
          پیکربندی تفکیک‌شده
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={loadConfiguration}
            style={{
              padding: '4px 8px',
              fontSize: '11px',
              background: '#3b82f6',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer'
            }}
          >
            بروزرسانی
          </button>
          <button
            onClick={copyToClipboard}
            style={{
              padding: '4px 8px',
              fontSize: '11px',
              background: '#10b981',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer'
            }}
          >
            کپی JSON
          </button>
          <button
            onClick={() => setExpanded(!expanded)}
            style={{
              padding: '4px 8px',
              fontSize: '11px',
              background: '#6b7280',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer'
            }}
          >
            {expanded ? '−' : '+'}
          </button>
        </div>
      </div>

      {/* Hierarchy */}
      {expanded && hierarchy.length > 0 && (
        <div style={{ marginBottom: '12px' }}>
          {hierarchy.map((level, index) => {
            const isApplied = level.applied;
            return (
              <div
                key={index}
                style={{
                  padding: '10px',
                  marginBottom: '8px',
                  borderRadius: '6px',
                  background: isApplied ? '#d1fae5' : '#f3f4f6',
                  border: `1px solid ${isApplied ? '#6ee7b7' : '#e5e7eb'}`,
                  opacity: isApplied ? 1 : 0.7
                }}
              >
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '6px'
                }}>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: '#111827' }}>
                    {index + 1}. {level.level}
                  </div>
                  <div style={{ fontSize: '10px', fontWeight: 600, color: isApplied ? '#065f46' : '#dc2626' }}>
                    {isApplied ? '✓ اعمال شد' : '✗ نادیده گرفته شد'}
                  </div>
                </div>

                {level.provider && (
                  <div style={{ fontSize: '11px', color: '#374151', marginBottom: '2px' }}>
                    <strong>ارائه‌دهنده:</strong> {level.provider}
                  </div>
                )}

                {level.runtime && (
                  <div style={{ fontSize: '11px', color: '#374151', marginBottom: '2px' }}>
                    <strong>Runtime:</strong> {level.runtime}
                  </div>
                )}

                {level.model && (
                  <div style={{ fontSize: '11px', color: '#374151' }}>
                    <strong>مدل:</strong> {level.model}
                  </div>
                )}

                {!isApplied && level.overridden_by && (
                  <div style={{ fontSize: '10px', color: '#dc2626', marginTop: '4px' }}>
                    نادیده گرفته شده توسط: {level.overridden_by}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Final Configuration */}
      <div style={{
        padding: '12px',
        background: '#eff6ff',
        borderRadius: '6px',
        border: '1px solid #3b82f6'
      }}>
        <div style={{ fontSize: '12px', fontWeight: 600, color: '#1e40af', marginBottom: '8px' }}>
          پیکربندی نهایی:
        </div>

        {finalConfig.provider && (
          <div style={{ fontSize: '11px', color: '#1e3a8a', marginBottom: '4px' }}>
            <strong>ارائه‌دهنده:</strong> {finalConfig.provider}
            {finalConfig.source && (
              <span style={{ fontSize: '10px', color: '#6b7280', marginRight: '6px' }}>
                ({finalConfig.source})
              </span>
            )}
          </div>
        )}

        {finalConfig.runtime && (
          <div style={{ fontSize: '11px', color: '#1e3a8a', marginBottom: '4px' }}>
            <strong>Runtime:</strong> {finalConfig.runtime}
          </div>
        )}

        {finalConfig.model && (
          <div style={{ fontSize: '11px', color: '#1e3a8a' }}>
            <strong>مدل:</strong> {finalConfig.model}
          </div>
        )}

        {!finalConfig.provider && !finalConfig.runtime && !finalConfig.model && (
          <div style={{ fontSize: '11px', color: '#6b7280' }}>
            پیکربندی پیش‌فرض
          </div>
        )}
      </div>
    </div>
  );
}
