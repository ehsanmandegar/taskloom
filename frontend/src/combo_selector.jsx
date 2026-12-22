import Skeleton from './skeleton.jsx';
import { authHeaders } from './auth.js';
import { t, tf } from './i18n';
import React, { useState, useEffect } from 'react';
import { RefreshCw, AlertTriangle, CheckCircle } from 'lucide-react';

const API = import.meta.env.VITE_API_URL || '';

/**
 * Execution Combo Selector - "Who writes the code?"
 * 
 * Displays runtime+model combinations (codex/claude/opencode + local/cloud models)
 * and allows applying them to a project.
 */
export default function ComboSelector({ project, onApply }) {
  const [combos, setCombos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState('');
  const [selectedComboId, setSelectedComboId] = useState('');

  useEffect(() => {
    loadCombos();
  }, []);

  async function loadCombos(force = false) {
    setLoading(true);
    setError('');
    try {
      const url = `${API}/api/execution/combo-models${force ? '?force=1' : ''}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error(await response.text());
      const data = await response.json();
      setCombos(data.combos || []);
      
      // Auto-select first available combo
      const firstAvailable = data.combos.find(c => c.available);
      if (firstAvailable && !selectedComboId) {
        setSelectedComboId(firstAvailable.id);
      }
    } catch (err) {
      setError(tf('combo_load_failed_detail', err.message));
    } finally {
      setLoading(false);
    }
  }

  async function handleApply() {
    if (!selectedComboId || !project?.id) return;
    
    setApplying(true);
    setError('');
    try {
      const response = await fetch(`${API}/api/execution/combos/${selectedComboId}/apply`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ project_id: project.id }),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || t('combo_apply_failed'));
      }
      
      const result = await response.json();
      if (onApply) onApply(result);
      
    } catch (err) {
      setError(tf('combo_apply_failed_detail', err.message));
    } finally {
      setApplying(false);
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

  function getSourceBadge(combo) {
    const labels = {
      codex_profile: t('combo_source_profile'),
      codex_app_server: 'OpenAI',
      claude_builtin: 'Anthropic',
      claude_avalai: 'AvalAI',
      opencode_models: t('provider'),
      hermes_ollama: t('combo_source_local'),
      native_ollama: t('combo_source_local'),
    };
    return labels[combo.source] || combo.source;
  }

  if (loading) {
    return (
      <Skeleton variant="field" />
    );
  }

  return (
    <div style={{ padding: '16px', border: '1px solid #e5e7eb', borderRadius: '8px', background: '#fff' }}>
      {/* Header */}
      <div style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        marginBottom: '16px' 
      }}>
        <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: '#374151' }}>
          {t('combo_selection_title')}
        </h3>
        <button
          type="button"
          onClick={() => loadCombos(true)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            padding: '4px 8px',
            fontSize: '11px',
            background: '#f3f4f6',
            color: '#374151',
            border: '1px solid #d1d5db',
            borderRadius: '4px',
            cursor: 'pointer',
          }}
        >
          <RefreshCw size={12} />
          {t('refresh')}
        </button>
      </div>

      {/* Combo List */}
      {combos.length === 0 ? (
        <div style={{ color: '#6b7280', fontSize: '12px', padding: '12px', textAlign: 'center' }}>{t('combo_none_available')}</div>
      ) : (
        <div style={{ maxHeight: '300px', overflowY: 'auto', marginBottom: '12px' }}>
          {combos.map(combo => (
            <div
              key={combo.id}
              onClick={() => combo.available && setSelectedComboId(combo.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                marginBottom: '6px',
                borderRadius: '6px',
                background: selectedComboId === combo.id ? '#eff6ff' : '#fafafa',
                border: `1px solid ${selectedComboId === combo.id ? '#3b82f6' : '#e5e7eb'}`,
                cursor: combo.available ? 'pointer' : 'not-allowed',
                opacity: combo.available ? 1 : 0.6,
                transition: 'all 0.15s ease',
              }}
            >
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="radio"
                    name="combo"
                    checked={selectedComboId === combo.id}
                    disabled={!combo.available}
                    onChange={() => {}}
                    style={{ cursor: combo.available ? 'pointer' : 'not-allowed' }}
                  />
                  <span style={{ fontSize: '16px' }}>{getComboIcon(combo.runtime)}</span>
                  <span style={{ fontSize: '12px', fontWeight: 500, color: '#111827' }}>
                    {combo.label}
                  </span>
                </div>
                {combo.requires && (
                  <div style={{ 
                    marginTop: '4px', 
                    marginLeft: '32px',
                    fontSize: '10px', 
                    color: '#dc2626',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}>
                    <AlertTriangle size={10} />
                    {t('combo_missing')} {combo.requires}
                  </div>
                )}
              </div>
              <span style={{
                fontSize: '10px',
                padding: '2px 6px',
                borderRadius: '4px',
                background: combo.available ? '#f0fdf4' : '#fef2f2',
                color: combo.available ? '#16a34a' : '#dc2626',
                fontWeight: 500,
                border: `1px solid ${combo.available ? '#bbf7d0' : '#fecaca'}`,
              }}>
                {getSourceBadge(combo)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div style={{ 
          marginBottom: '12px',
          padding: '10px',
          background: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: '6px',
          fontSize: '11px',
          color: '#dc2626',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
        }}>
          <AlertTriangle size={14} />
          {error}
        </div>
      )}

      {/* Apply Button */}
      <button
        type="button"
        onClick={handleApply}
        disabled={!selectedComboId || applying || !project?.id}
        style={{
          width: '100%',
          padding: '10px',
          fontSize: '13px',
          fontWeight: 600,
          background: selectedComboId && !applying ? '#3b82f6' : '#d1d5db',
          color: '#fff',
          border: 'none',
          borderRadius: '6px',
          cursor: selectedComboId && !applying ? 'pointer' : 'not-allowed',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
          transition: 'background 0.15s ease',
        }}
      >
        {applying ? (
          <>
            <RefreshCw size={14} className="spin" />{t('combo_applying')}</>
        ) : (
          <>
            <CheckCircle size={14} />{t('combo_apply_all_agents')}</>
        )}
      </button>
    </div>
  );
}
