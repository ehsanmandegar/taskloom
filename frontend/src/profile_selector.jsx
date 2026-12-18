import { t } from './i18n';
import React, { useState, useEffect } from 'react';
import { ExecutionAPI } from './api_client.js';

/**
 * Profile Selector Component
 * Allows users to select and apply execution profiles
 * 
 * @param {Object} props
 * @param {Object} props.project - Current project configuration
 * @param {function} props.onApply - Callback when profile is applied (updatedProject) => void
 * @param {boolean} props.disabled - Whether the selector is disabled
 */
export default function ProfileSelector({ project, onApply, disabled = false, draftOnly = false }) {
  const [profiles, setProfiles] = useState([]);
  const [selectedProfileId, setSelectedProfileId] = useState('');
  const [selectedProfile, setSelectedProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    loadProfiles();
  }, []);

  useEffect(() => {
    if (selectedProfileId) {
      const profile = profiles.find(p => p.id === selectedProfileId);
      setSelectedProfile(profile || null);
    } else {
      setSelectedProfile(null);
    }
  }, [selectedProfileId, profiles]);

  async function loadProfiles() {
    try {
      setLoading(true);
      setError(null);
      const data = await ExecutionAPI.getProfiles();
      setProfiles(data.profiles || []);
      
      // Auto-select first profile
      if (data.profiles && data.profiles.length > 0) {
        setSelectedProfileId(data.profiles[0].id);
      }
    } catch (err) {
      setError(err.message);
      console.error('Failed to load profiles:', err);
    } finally {
      setLoading(false);
    }
  }

  async function handleApplyProfile() {
    if (!selectedProfileId || !project) {
      return;
    }

    try {
      setApplying(true);
      setError(null);
      setSuccess(false);
      
      const response = draftOnly
        ? await ExecutionAPI.applyProfile(selectedProfileId, project, { persist: false, replace_overrides: true })
        : await ExecutionAPI.applyProfile(selectedProfileId, project);
      const updatedProject = response.project;
      
      setSuccess(true);
      
      if (onApply) {
        onApply(updatedProject);
      }
      
      // Clear success message after 3 seconds
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      setError(err.message);
      console.error('Failed to apply profile:', err);
    } finally {
      setApplying(false);
    }
  }

  if (loading) {
    return (
      <div style={{ padding: '12px', textAlign: 'center', color: '#6b7280' }}>{t('profile_loading_profiles')}</div>
    );
  }

  if (error && profiles.length === 0) {
    return (
      <div style={{ padding: '12px', color: '#dc2626', fontSize: '12px' }}>{t('profile_load_error')} {error}
        <button
          type="button"
          onClick={loadProfiles}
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
      <div style={{ marginBottom: '12px', fontSize: '13px', fontWeight: 600, color: '#374151' }}>{t('profile_preset_hint')}</div>

      {draftOnly && (
        <p style={{ fontSize: '12px', color: '#4b5563' }}>{t('profile_preset_consequences')}</p>
      )}
      {profiles.length === 0 ? (
        <div style={{ color: '#6b7280', fontSize: '12px' }}>{t('profile_none_available')}</div>
      ) : (
        <>
          {/* Profile Dropdown */}
          <select
            value={selectedProfileId}
            onChange={(e) => { setSelectedProfileId(e.target.value); setSuccess(false); }}
            disabled={disabled || applying}
            style={{
              width: '100%',
              padding: '8px',
              fontSize: '12px',
              border: '1px solid #d1d5db',
              borderRadius: '6px',
              background: '#fff',
              cursor: disabled || applying ? 'not-allowed' : 'pointer',
              opacity: disabled || applying ? 0.6 : 1
            }}
          >
            {profiles.map(profile => (
              <option key={profile.id} value={profile.id}>
                {profile.name} - {profile.description}
              </option>
            ))}
          </select>

          {/* Profile Details */}
          {selectedProfile && (
            <div style={{
              marginTop: '12px',
              padding: '12px',
              background: '#f9fafb',
              borderRadius: '6px',
              border: '1px solid #e5e7eb'
            }}>
              <div style={{ marginBottom: '8px' }}>
                <div style={{ fontSize: '12px', fontWeight: 600, color: '#111827', marginBottom: '4px' }}>
                  {selectedProfile.name}
                </div>
                <div style={{ fontSize: '11px', color: '#6b7280', marginBottom: '8px' }}>
                  {selectedProfile.description}
                </div>
              </div>

              {/* Provider/Model Info */}
              <div style={{ marginBottom: '8px' }}>
                <div style={{ fontSize: '11px', color: '#374151', marginBottom: '2px' }}>
                  <strong>{t('provider_colon')}</strong> {selectedProfile.provider}
                </div>
                <div style={{ fontSize: '11px', color: '#374151' }}>
                  <strong>{t('model_colon')}</strong> {selectedProfile.model}
                </div>
              </div>

              {/* Stage Configuration (if available) */}
              {selectedProfile.timeout_seconds && (
                <div style={{ fontSize: '11px', color: '#374151' }}>
                  <strong>{t('profile_stage_timeout_label')}</strong> {selectedProfile.timeout_seconds} {t('second')}</div>
              )}
              {selectedProfile.stages && Object.keys(selectedProfile.stages).length > 0 && (
                <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid #e5e7eb' }}>
                  <div style={{ fontSize: '11px', fontWeight: 600, color: '#374151', marginBottom: '4px' }}>{t('profile_stage_config_label')}</div>
                  {Object.entries(selectedProfile.stages).map(([stage, config]) => (
                    <div key={stage} style={{ fontSize: '10px', color: '#6b7280', marginBottom: '2px' }}>
                      • {stage}: {config.provider} ({config.model})
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Success Message */}
          {success && (
            <div style={{
              marginTop: '12px',
              padding: '8px',
              background: '#d1fae5',
              border: '1px solid #6ee7b7',
              borderRadius: '6px',
              color: '#065f46',
              fontSize: '11px',
              textAlign: 'center'
            }}>
              {draftOnly ? t('profile_applied_save_hint') : t('profile_applied_success')}
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div style={{
              marginTop: '12px',
              padding: '8px',
              background: '#fee2e2',
              border: '1px solid #fca5a5',
              borderRadius: '6px',
              color: '#dc2626',
              fontSize: '11px',
              textAlign: 'center'
            }}>{t('error_colon')} {error}
            </div>
          )}

          {/* Apply Button */}
          <button
            type="button"
            onClick={handleApplyProfile}
            disabled={disabled || applying || !selectedProfileId || !project}
            style={{
              marginTop: '12px',
              width: '100%',
              padding: '10px',
              fontSize: '12px',
              fontWeight: 600,
              background: disabled || applying ? '#d1d5db' : '#3b82f6',
              color: '#fff',
              border: 'none',
              borderRadius: '6px',
              cursor: disabled || applying ? 'not-allowed' : 'pointer',
              opacity: disabled || applying ? 0.6 : 1
            }}
          >
            {applying ? t('combo_applying') : t('profile_apply')}
          </button>
        </>
      )}
    </div>
  );
}
