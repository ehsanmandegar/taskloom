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
      <div style={{ padding: '12px', textAlign: 'center', color: '#6b7280' }}>
        در حال بارگذاری پروفایل‌ها...
      </div>
    );
  }

  if (error && profiles.length === 0) {
    return (
      <div style={{ padding: '12px', color: '#dc2626', fontSize: '12px' }}>
        خطا در بارگذاری پروفایل‌ها: {error}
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
        >
          تلاش مجدد
        </button>
      </div>
    );
  }

  return (
    <div style={{ padding: '12px', border: '1px solid #e5e7eb', borderRadius: '8px' }}>
      <div style={{ marginBottom: '12px', fontSize: '13px', fontWeight: 600, color: '#374151' }}>
        الگوی آمادهٔ تنظیمات هوش مصنوعی
      </div>

      {draftOnly && (
        <p style={{ fontSize: '12px', color: '#4b5563' }}>
          الگو، مدل پیش‌فرض، مدل‌های اختصاصی مراحل و زمان اجرای عامل‌ها را جایگزین می‌کند.
          سپس می‌توانید تنظیمات زیر را شخصی‌سازی کنید. تغییرات فقط با ذخیرهٔ پروژه ثبت می‌شوند.
          مدل انتخاب‌شده باید روی سیستم شما قابل استفاده باشد.
        </p>
      )}
      {profiles.length === 0 ? (
        <div style={{ color: '#6b7280', fontSize: '12px' }}>
          هیچ پروفایلی موجود نیست
        </div>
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
                  <strong>ارائه‌دهنده:</strong> {selectedProfile.provider}
                </div>
                <div style={{ fontSize: '11px', color: '#374151' }}>
                  <strong>مدل:</strong> {selectedProfile.model}
                </div>
              </div>

              {/* Stage Configuration (if available) */}
              {selectedProfile.timeout_seconds && (
                <div style={{ fontSize: '11px', color: '#374151' }}>
                  <strong>مهلت اجرای هر مرحله:</strong> {selectedProfile.timeout_seconds} ثانیه
                </div>
              )}
              {selectedProfile.stages && Object.keys(selectedProfile.stages).length > 0 && (
                <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid #e5e7eb' }}>
                  <div style={{ fontSize: '11px', fontWeight: 600, color: '#374151', marginBottom: '4px' }}>
                    پیکربندی مراحل:
                  </div>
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
              {draftOnly ? 'الگو روی فرم اعمال شد؛ برای ثبت، پروژه را ذخیره کنید.' : '✓ پروفایل با موفقیت اعمال شد'}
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
            }}>
              خطا: {error}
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
            {applying ? 'در حال اعمال...' : 'اعمال پروفایل'}
          </button>
        </>
      )}
    </div>
  );
}
