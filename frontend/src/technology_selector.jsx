import React, { useState, useEffect } from 'react';
import { Wrench, ChevronRight, Info } from 'lucide-react';
import { t } from './i18n';
import { authHeaders } from './auth.js';

const API = import.meta.env.VITE_API_URL || '';

/**
 * Technology selection interface for each stage
 */
export default function TechnologySelector({ specification, onUpdate, language = 'en' }) {
  const [technologiesByStage, setTechnologiesByStage] = useState({});
  const [selectedTechnologies, setSelectedTechnologies] = useState(
    specification.stage_technologies || {}
  );
  const [loading, setLoading] = useState(true);
  const [hoveredTech, setHoveredTech] = useState(null);
  
  const isRTL = language === 'fa';
  
  // Load technologies for each enabled stage
  useEffect(() => {
    loadTechnologies();
  }, [specification.enabled_stages]);
  
  const loadTechnologies = async () => {
    setLoading(true);
    try {
      const techsByStage = {};
      
      for (const stage of specification.enabled_stages) {
        const response = await fetch(`${API}/api/project-creation/technologies/${stage}`, { headers: authHeaders() });
        if (response.ok) {
          const data = await response.json();
          techsByStage[stage] = data.technologies || [];
        }
      }
      
      setTechnologiesByStage(techsByStage);
    } catch (error) {
      console.error('Failed to load technologies:', error);
    } finally {
      setLoading(false);
    }
  };
  
  const handleTechnologyChange = (stage, techId) => {
    setSelectedTechnologies(prev => ({
      ...prev,
      [stage]: [techId] // Single selection per stage for now
    }));
  };
  
  const handleContinue = () => {
    const updatedSpec = {
      ...specification,
      stage_technologies: selectedTechnologies
    };
    onUpdate(updatedSpec);
  };
  
  // Check if all stages have technologies selected
  const allStagesConfigured = specification.enabled_stages.every(
    stage => selectedTechnologies[stage] && selectedTechnologies[stage].length > 0
  );
  
  const stageLabels = {
    'analysis': { en: 'Analysis', fa: t('stage_name_analysis') },
    'backend': { en: 'Backend', fa: t('stage_name_backend') },
    'frontend': { en: 'Frontend', fa: t('stage_name_frontend') },
    'qa': { en: 'QA', fa: t('ai_stage_qa') },
    'n8n': { en: 'Workflow', fa: t('release_table_col_workflow') }
  };
  
  const getStageLabel = (stage) => {
    return stageLabels[stage]?.[language] || stage;
  };
  
  if (loading) {
    return (
      <div className="technology-selector loading" dir={isRTL ? 'rtl' : 'ltr'}>
        <div className="loading-message">
          {t('technology_loading')}
        </div>
      </div>
    );
  }
  
  return (
    <div className="technology-selector" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="selector-header">
        <Wrench size={20} />
        <h3>
          {t('technology_title')}
        </h3>
      </div>
      
      <div className="selector-description">
        {t('technology_intro')
        }
      </div>
      
      <div className="stage-list">
        {specification.enabled_stages.map(stage => {
          const technologies = technologiesByStage[stage] || [];
          const selectedTech = selectedTechnologies[stage]?.[0];
          const selectedTechObj = technologies.find(t => t.id === selectedTech);
          
          return (
            <div key={stage} className="stage-technology-group">
              <label className="stage-label">
                {getStageLabel(stage)}
              </label>
              
              <select
                value={selectedTech || ''}
                onChange={(e) => handleTechnologyChange(stage, e.target.value)}
                className="technology-select"
              >
                <option value="">
                  {t('technology_select_placeholder')}
                </option>
                
                {technologies.map(tech => (
                  <option key={tech.id} value={tech.id}>
                    {tech.name}
                  </option>
                ))}
              </select>
              
              {selectedTechObj && (
                <div className="technology-info">
                  <Info size={14} />
                  <span>{selectedTechObj.description}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
      
      {!allStagesConfigured && (
        <div className="warning-message">
          {t('technology_select_all_warning')
          }
        </div>
      )}
      
      <div className="selector-actions">
        <button 
          onClick={handleContinue}
          disabled={!allStagesConfigured}
          className="btn-primary"
        >
          {t('technology_continue_repository')}
          <ChevronRight size={16} />
        </button>
      </div>
      
      <style jsx>{`
        .technology-selector {
          padding: 24px;
          background: white;
          border-radius: 8px;
          border: 1px solid #e5e7eb;
        }
        
        .technology-selector.loading {
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 400px;
        }
        
        .loading-message {
          font-size: 14px;
          color: #6b7280;
        }
        
        .selector-header {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 8px;
        }
        
        .selector-header h3 {
          margin: 0;
          font-size: 18px;
          font-weight: 600;
        }
        
        .selector-description {
          color: #6b7280;
          font-size: 14px;
          margin-bottom: 24px;
        }
        
        .stage-list {
          display: flex;
          flex-direction: column;
          gap: 20px;
          margin-bottom: 24px;
        }
        
        .stage-technology-group {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        
        .stage-label {
          font-weight: 600;
          font-size: 14px;
          color: #374151;
        }
        
        .technology-select {
          padding-block: 10px;
          padding-inline: 12px 34px;
          border: 1px solid var(--gray-6);
          border-radius: 10px;
          font-size: 13px;
          background-color: var(--color-panel-solid);
          color: var(--gray-12);
          cursor: pointer;
          transition: border-color 0.2s;
        }
        
        .technology-select:hover {
          border-color: var(--gray-8);
        }
        
        .technology-select:focus {
          outline: none;
          border-color: var(--accent-9);
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent-9) 20%, transparent);
        }
        
        .technology-info {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 8px 12px;
          background: #f0f9ff;
          border: 1px solid #bfdbfe;
          border-radius: 6px;
          font-size: 13px;
          color: #1e40af;
        }
        
        .warning-message {
          padding: 12px 16px;
          background: #fef3c7;
          border: 1px solid #fbbf24;
          border-radius: 6px;
          font-size: 14px;
          color: #92400e;
          margin-bottom: 16px;
        }
        
        .selector-actions {
          display: flex;
          justify-content: flex-end;
        }
        
        .btn-primary {
          padding: 12px 24px;
          background: #10b981;
          color: white;
          border: none;
          border-radius: 8px;
          cursor: pointer;
          font-weight: 500;
          display: flex;
          align-items: center;
          gap: 8px;
          transition: background 0.2s;
        }
        
        .btn-primary:hover:not(:disabled) {
          background: #059669;
        }
        
        .btn-primary:disabled {
          background: #9ca3af;
          cursor: not-allowed;
        }
      `}</style>
    </div>
  );
}
