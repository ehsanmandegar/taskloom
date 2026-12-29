import Skeleton from './skeleton.jsx';
import React, { useState, useEffect } from 'react';
import { RefreshCw, AlertCircle, CheckCircle, Database } from 'lucide-react';
import ComboSelector from './combo_selector.jsx';
import { t, tf } from './i18n';
import { authHeaders } from './auth.js';

const API = import.meta.env.VITE_API_URL || '';

export default function ComboManagement() {
  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [combos, setCombos] = useState([]);
  const [projectsPending, setProjectsPending] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    loadProjects().finally(() => setProjectsPending(false));
    loadCombos();
  }, []);

  async function loadProjects() {
    try {
      const response = await fetch(`${API}/api/sdlc/projects`, { headers: authHeaders() });
      if (response.ok) {
        const data = await response.json();
        setProjects(data);
      }
    } catch (err) {
      console.error('Failed to load projects:', err);
      setError(tf('combo_load_projects_failed', err.message));
    }
  }

  async function loadCombos() {
    setLoading(true);
    try {
      const response = await fetch(`${API}/api/execution/combo-models`, { headers: authHeaders() });
      if (response.ok) {
        const data = await response.json();
        setCombos(data.combos || []);
      } else {
        throw new Error(t('combo_load_failed'));
      }
    } catch (err) {
      console.error('Failed to load combos:', err);
      setError(tf('combo_load_failed_detail', err.message));
    } finally {
      setLoading(false);
    }
  }

  function getComboIcon(runtime) {
    const icons = {
      codex: '🤖',
      claude: '🎭',
      opencode: '🔧',
      hermes: '🏛️',
      native: '⚙️',
    };
    return icons[runtime] || '•';
  }

  const availableCount = combos.filter(c => c.available).length;
  const unavailableCount = combos.length - availableCount;

  return (
    <div style={{ padding: '24px', maxWidth: '1200px', margin: '0 auto' }}>
      <div style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
          <Database size={28} />
          <h1 style={{ fontSize: '24px', fontWeight: 700, margin: 0 }}>
            {t('combo_management_title')}
          </h1>
        </div>
        <p style={{ color: '#6b7280', fontSize: '14px', margin: 0 }}>
          {t('combo_management_subtitle')}
        </p>
      </div>

      {error && (
        <div style={{
          padding: '12px',
          marginBottom: '24px',
          background: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: '8px',
          color: '#dc2626',
          fontSize: '13px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
        }}>
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '24px', overflowWrap: 'anywhere' }}>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h2 style={{ fontSize: '16px', fontWeight: 600, margin: 0 }}>
              {t('combo_available_combinations')}
            </h2>
            <button
              type="button"
              onClick={loadCombos}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 10px',
                fontSize: '12px',
                background: '#f3f4f6',
                color: '#374151',
                border: '1px solid #d1d5db',
                borderRadius: '6px',
                cursor: 'pointer',
              }}
            >
              <RefreshCw size={14} />
              {t('refresh')}
            </button>
          </div>

          <div style={{ 
            border: '1px solid #e5e7eb', 
            borderRadius: '8px',
            padding: '16px',
            background: '#fff',
          }}>
            <div style={{ 
              marginBottom: '16px', 
              padding: '12px',
              background: '#f9fafb',
              borderRadius: '6px',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '16px',
              justifyContent: 'space-around',
            }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#3b82f6' }}>
                  {combos.length}
                </div>
                <div style={{ fontSize: '11px', color: '#6b7280' }}>{t('combo_total')}</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#16a34a' }}>
                  {availableCount}
                </div>
                <div style={{ fontSize: '11px', color: '#6b7280' }}>{t('combo_available')}</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#dc2626' }}>
                  {unavailableCount}
                </div>
                <div style={{ fontSize: '11px', color: '#6b7280' }}>{t('combo_needs_config')}</div>
              </div>
            </div>
            {loading ? (
              <Skeleton variant="list" />
            ) : combos.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px', color: '#6b7280' }}>
                {t('combo_none_found')}
              </div>
            ) : (
              <div style={{ maxHeight: '500px', overflowY: 'auto' }}>
                {combos.map(combo => (
                  <div 
                    key={combo.id}
                    style={{
                      padding: '10px 12px',
                      marginBottom: '8px',
                      border: '1px solid #e5e7eb',
                      borderRadius: '6px',
                      background: combo.available ? '#f9fafb' : '#fef2f2',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                      <span style={{ fontSize: '16px' }}>{getComboIcon(combo.runtime)}</span>
                      <span style={{ fontSize: '12px', fontWeight: 500, color: '#111827' }}>
                        {combo.label}
                      </span>
                      {combo.available ? (
                        <CheckCircle size={12} color="#16a34a" />
                      ) : (
                        <AlertCircle size={12} color="#dc2626" />
                      )}
                    </div>
                    <div style={{ fontSize: '10px', color: '#6b7280', paddingLeft: '24px' }}>
                      {combo.runtime_name} · {combo.source}
                    </div>
                    {combo.requires && (
                      <div style={{ fontSize: '10px', color: '#dc2626', paddingLeft: '24px', marginTop: '4px' }}>
                        {t('combo_missing')} {combo.requires}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div>
          <h2 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '12px' }}>
            {t('combo_apply_to_project')}
          </h2>
          
          {projectsPending ? <Skeleton variant="field" /> : <select
            value={selectedProject?.id || ''}
            onChange={(e) => {
              const proj = projects.find(p => p.id === e.target.value);
              setSelectedProject(proj);
            }}
            className="combo-project-select"
          >
            <option value="">{t('combo_select_project')}</option>
            {projects.map(proj => (
              <option key={proj.id} value={proj.id}>
                {proj.name || proj.id}
              </option>
            ))}
          </select>}

          {selectedProject ? (
            <ComboSelector
              project={selectedProject}
              onApply={(result) => {
                alert(tf('combo_applied_alert', result.combo.label, selectedProject.name || selectedProject.id));
              }}
            />
          ) : (
            <div style={{
              padding: '48px 24px',
              textAlign: 'center',
              color: '#6b7280',
              border: '1px solid #e5e7eb',
              borderRadius: '8px',
              background: '#fafafa',
            }}>
              <Database size={48} style={{ margin: '0 auto 12px', opacity: 0.3 }} />
              <p style={{ margin: 0, fontSize: '13px' }}>
                {t('combo_select_project_hint')}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
