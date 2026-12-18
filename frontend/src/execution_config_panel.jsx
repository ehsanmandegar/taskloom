import { t } from './i18n';
import React, { useState } from 'react';
import RuntimeSelector from './runtime_selector.jsx';
import ProfileSelector from './profile_selector.jsx';
import RuntimeStatus from './runtime_status.jsx';
import ConfigViewer from './config_viewer.jsx';

/**
 * Execution Configuration Panel
 * Integrated panel combining all Phase 3 components
 * Example of how to use the components together
 * 
 * @param {Object} props
 * @param {Object} props.project - Current project
 * @param {function} props.onProjectUpdate - Callback when project is updated
 */
export default function ExecutionConfigPanel({ project, onProjectUpdate }) {
  const [selectedRuntime, setSelectedRuntime] = useState(project?.runtime || '');
  const [showAdvanced, setShowAdvanced] = useState(false);

  function handleRuntimeChange(runtimeId) {
    setSelectedRuntime(runtimeId);
    if (onProjectUpdate && project) {
      onProjectUpdate({
        ...project,
        runtime: runtimeId
      });
    }
  }

  function handleProfileApply(updatedProject) {
    if (onProjectUpdate) {
      onProjectUpdate(updatedProject);
    }
  }

  return (
    <div style={{ padding: '16px' }}>
      {/* Header with Status */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '16px'
      }}>
        <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: '#111827' }}>{t('execution_config_title')}</h2>
        <RuntimeStatus compact={true} autoRefresh={true} refreshInterval={30000} />
      </div>

      {/* Quick Profile Selection */}
      <div style={{ marginBottom: '16px' }}>
        <ProfileSelector
          project={project}
          onApply={handleProfileApply}
        />
      </div>

      {/* Runtime Selection */}
      <div style={{ marginBottom: '16px' }}>
        <RuntimeSelector
          value={selectedRuntime}
          onChange={handleRuntimeChange}
          scope="project"
        />
      </div>

      {/* Advanced Options Toggle */}
      <div style={{ marginBottom: '12px' }}>
        <button
          onClick={() => setShowAdvanced(!showAdvanced)}
          style={{
            width: '100%',
            padding: '8px',
            fontSize: '12px',
            background: '#f3f4f6',
            color: '#374151',
            border: '1px solid #d1d5db',
            borderRadius: '6px',
            cursor: 'pointer',
            fontWeight: 500
          }}
        >
          {showAdvanced ? t('execution_config_hide_advanced') : t('execution_config_show_advanced')}
        </button>
      </div>

      {/* Advanced: Configuration Viewer */}
      {showAdvanced && (
        <div style={{ marginBottom: '16px' }}>
          <ConfigViewer project={project} />
        </div>
      )}

      {/* Advanced: Runtime Status (Full) */}
      {showAdvanced && (
        <div>
          <RuntimeStatus compact={false} autoRefresh={true} />
        </div>
      )}
    </div>
  );
}
