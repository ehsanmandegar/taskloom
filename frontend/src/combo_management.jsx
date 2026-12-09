import React, { useState, useEffect } from 'react';
import { RefreshCw, AlertCircle, CheckCircle, Database } from 'lucide-react';
import ComboSelector from './combo_selector.jsx';

const API = import.meta.env.VITE_API_URL || '';

export default function ComboManagement() {
  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [combos, setCombos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    loadProjects();
    loadCombos();
  }, []);

  async function loadProjects() {
    try {
      const response = await fetch(`${API}/api/sdlc/projects`);
      if (response.ok) {
        const data = await response.json();
        setProjects(data);
      }
    } catch (err) {
      console.error('Failed to load projects:', err);
      setError(`Failed to load projects: ${err.message}`);
    }
  }

  async function loadCombos() {
    setLoading(true);
    try {
      const response = await fetch(`${API}/api/execution/combo-models`);
      if (response.ok) {
        const data = await response.json();
        setCombos(data.combos || []);
      } else {
        throw new Error('Failed to load combos');
      }
    } catch (err) {
      console.error('Failed to load combos:', err);
      setError(`Failed to load combos: ${err.message}`);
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
            Execution Combo Management
          </h1>
        </div>
        <p style={{ color: '#6b7280', fontSize: '14px', margin: 0 }}>
          Manage runtime and model combinations for your projects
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

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h2 style={{ fontSize: '16px', fontWeight: 600, margin: 0 }}>
              Available Combinations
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
              Refresh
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
              gap: '16px',
              justifyContent: 'space-around',
            }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#3b82f6' }}>
                  {combos.length}
                </div>
                <div style={{ fontSize: '11px', color: '#6b7280' }}>Total</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#16a34a' }}>
                  {availableCount}
                </div>
                <div style={{ fontSize: '11px', color: '#6b7280' }}>Available</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#dc2626' }}>
                  {unavailableCount}
                </div>
                <div style={{ fontSize: '11px', color: '#6b7280' }}>Needs Config</div>
              </div>
            </div>
            {loading ? (
              <div style={{ textAlign: 'center', padding: '24px', color: '#6b7280' }}>
                Loading combos...
              </div>
            ) : combos.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px', color: '#6b7280' }}>
                No combos found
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
                        Missing: {combo.requires}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div>
          <h2 style={{ fontSize: '16px', fontWeight: 600', marginBottom: '12px' }}>
            Apply to Project
          </h2>
          
          <select
            value={selectedProject?.id || ''}
            onChange={(e) => {
              const proj = projects.find(p => p.id === e.target.value);
              setSelectedProject(proj);
            }}
            style={{
              width: '100%',
              padding: '10px',
              marginBottom: '16px',
              border: '1px solid #d1d5db',
              borderRadius: '6px',
              fontSize: '13px',
              background: '#fff',
              cursor: 'pointer',
            }}
          >
            <option value="">انتخاب پروژه...</option>
            {projects.map(proj => (
              <option key={proj.id} value={proj.id}>
                {proj.name || proj.id}
              </option>
            ))}
          </select>

          {selectedProject ? (
            <ComboSelector
              project={selectedProject}
              onApply={(result) => {
                alert(`✅ Applied ${result.combo.label} to ${selectedProject.name || selectedProject.id}`);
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
                Select a project to apply a combo
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
