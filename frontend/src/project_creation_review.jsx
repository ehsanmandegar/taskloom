import React from 'react';
import { CheckCircle2, Edit2, Rocket, AlertTriangle } from 'lucide-react';
import { t } from './i18n';

/**
 * Final review screen before project creation
 */
export default function ProjectCreationReview({ specification, onApprove, onEdit, language = 'en' }) {
  const isRTL = language === 'fa';
  
  const stageLabels = {
    'analysis': { en: 'Analysis', fa: 'تحلیل' },
    'backend': { en: 'Backend', fa: 'بک‌اند' },
    'frontend': { en: 'Frontend', fa: 'فرانت‌اند' },
    'qa': { en: 'QA', fa: 'تست و کیفیت' },
    'n8n': { en: 'Workflow', fa: 'گردش کار' }
  };
  
  const getStageLabel = (stage) => {
    return stageLabels[stage]?.[language] || stage;
  };
  
  const getTechnologyName = (techId) => {
    // Simple mapping - in real implementation, fetch from registry
    const techNames = {
      'react': 'React',
      'vue': 'Vue.js',
      'angular': 'Angular',
      'fastapi': 'FastAPI',
      'django': 'Django',
      'flask': 'Flask',
      'express': 'Express.js',
      'nestjs': 'NestJS',
      'postgresql': 'PostgreSQL',
      'mongodb': 'MongoDB',
      'mysql': 'MySQL'
    };
    return techNames[techId] || techId;
  };
  
  const warnings = [];
  const errors = [];
  
  // Validation
  if (!specification.project_name) {
    errors.push(isRTL ? 'نام پروژه الزامی است' : 'Project name is required');
  }
  if (!specification.enabled_stages || specification.enabled_stages.length === 0) {
    errors.push(isRTL ? 'حداقل یک مرحله باید فعال باشد' : 'At least one stage must be enabled');
  }
  if (!specification.repository_strategy) {
    errors.push(isRTL ? 'استراتژی مخزن انتخاب نشده است' : 'Repository strategy not selected');
  }
  
  // Check if all stages have technologies
  specification.enabled_stages.forEach(stage => {
    if (stage !== 'analysis' && (!specification.stage_technologies[stage] || specification.stage_technologies[stage].length === 0)) {
      warnings.push(
        isRTL 
          ? `مرحله ${getStageLabel(stage)} تکنولوژی انتخاب‌شده ندارد`
          : `Stage ${getStageLabel(stage)} has no technology selected`
      );
    }
  });
  
  const canProceed = errors.length === 0;
  
  return (
    <div className="creation-review" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="review-header">
        <CheckCircle2 size={24} />
        <div>
          <h3>
            {isRTL ? 'بازبینی نهایی' : 'Final Review'}
          </h3>
          <p>
            {isRTL 
              ? 'لطفاً پیکربندی پروژه را بررسی کنید. بعد از تأیید، پروژه ساخته خواهد شد.'
              : 'Please review your project configuration. After approval, the project will be created.'
            }
          </p>
        </div>
      </div>
      
      {errors.length > 0 && (
        <div className="error-messages">
          {errors.map((error, index) => (
            <div key={index} className="error-message">
              <AlertTriangle size={16} />
              <span>{error}</span>
            </div>
          ))}
        </div>
      )}
      
      {warnings.length > 0 && (
        <div className="warning-messages">
          {warnings.map((warning, index) => (
            <div key={index} className="warning-message">
              <AlertTriangle size={16} />
              <span>{warning}</span>
            </div>
          ))}
        </div>
      )}
      
      <div className="review-sections">
        {/* Project Information */}
        <section className="review-section">
          <div className="section-header">
            <h4>{isRTL ? '📋 اطلاعات پروژه' : '📋 Project Information'}</h4>
            <button onClick={() => onEdit('conversation')} className="btn-edit">
              <Edit2 size={14} />
              {isRTL ? 'ویرایش' : 'Edit'}
            </button>
          </div>
          <dl className="review-data">
            <dt>{isRTL ? 'نام:' : 'Name:'}</dt>
            <dd>{specification.project_name || '-'}</dd>
            
            <dt>{isRTL ? 'شناسه:' : 'ID:'}</dt>
            <dd dir="ltr">{specification.project_id || '-'}</dd>
            
            <dt>{isRTL ? 'توضیحات:' : 'Description:'}</dt>
            <dd>{specification.description || '-'}</dd>
          </dl>
        </section>
        
        {/* Enabled Stages */}
        <section className="review-section">
          <div className="section-header">
            <h4>{isRTL ? '🎯 مراحل فعال' : '🎯 Enabled Stages'}</h4>
            <button onClick={() => onEdit('conversation')} className="btn-edit">
              <Edit2 size={14} />
              {isRTL ? 'ویرایش' : 'Edit'}
            </button>
          </div>
          <div className="stage-list">
            {specification.enabled_stages.map(stage => (
              <div key={stage} className="stage-badge">
                {getStageLabel(stage)}
              </div>
            ))}
          </div>
        </section>
        
        {/* Technology Selection */}
        <section className="review-section">
          <div className="section-header">
            <h4>{isRTL ? '⚙️ انتخاب تکنولوژی' : '⚙️ Technology Selection'}</h4>
            <button onClick={() => onEdit('technologies')} className="btn-edit">
              <Edit2 size={14} />
              {isRTL ? 'ویرایش' : 'Edit'}
            </button>
          </div>
          <dl className="review-data">
            {specification.enabled_stages.map(stage => (
              <React.Fragment key={stage}>
                <dt>{getStageLabel(stage)}:</dt>
                <dd>
                  {specification.stage_technologies[stage]?.map(techId => 
                    getTechnologyName(techId)
                  ).join(', ') || (isRTL ? 'انتخاب نشده' : 'Not selected')}
                </dd>
              </React.Fragment>
            ))}
          </dl>
        </section>
        
        {/* Repository Strategy */}
        <section className="review-section">
          <div className="section-header">
            <h4>{isRTL ? '📦 استراتژی مخزن' : '📦 Repository Strategy'}</h4>
            <button onClick={() => onEdit('repository')} className="btn-edit">
              <Edit2 size={14} />
              {isRTL ? 'ویرایش' : 'Edit'}
            </button>
          </div>
          <div className="strategy-display">
            {specification.repository_strategy === 'monorepo' ? (
              <div className="strategy-info">
                <strong>{isRTL ? 'مخزن واحد (Monorepo)' : 'Single Repository (Monorepo)'}</strong>
                <p>{isRTL ? 'همه مراحل در یک مخزن Git' : 'All stages in one Git repository'}</p>
              </div>
            ) : (
              <div className="strategy-info">
                <strong>{isRTL ? 'مخازن متعدد (Multi-Repo)' : 'Multiple Repositories (Multi-Repo)'}</strong>
                <p>{isRTL ? 'هر مرحله مخزن جداگانه‌ای دارد' : 'Each stage gets its own repository'}</p>
              </div>
            )}
          </div>
        </section>
        
        {/* AI Configuration */}
        <section className="review-section">
          <div className="section-header">
            <h4>{isRTL ? '🤖 پیکربندی هوش مصنوعی' : '🤖 AI Configuration'}</h4>
            <button onClick={() => onEdit('ai')} className="btn-edit">
              <Edit2 size={14} />
              {isRTL ? 'ویرایش' : 'Edit'}
            </button>
          </div>
          <dl className="review-data">
            <dt>{isRTL ? 'عامل کاوش:' : 'Discovery Agent:'}</dt>
            <dd>{specification.discovery_provider} - {specification.discovery_model || 'default'}</dd>
            
            <dt>{isRTL ? 'عامل سازنده:' : 'Initialization Agent:'}</dt>
            <dd>{specification.initialization_provider} - {specification.initialization_model || 'default'}</dd>
          </dl>
        </section>
      </div>
      
      <div className="review-actions">
        <button 
          onClick={() => onEdit('conversation')}
          className="btn-secondary"
        >
          {isRTL ? 'برگشت' : 'Go Back'}
        </button>
        <button 
          onClick={onApprove}
          disabled={!canProceed}
          className="btn-primary"
        >
          <Rocket size={16} />
          {isRTL ? 'ساخت پروژه' : 'Create Project'}
        </button>
      </div>
      
      <style jsx>{`
        .creation-review {
          padding: 24px;
          background: white;
          border-radius: 8px;
          border: 1px solid #e5e7eb;
        }
        
        .review-header {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          margin-bottom: 24px;
          padding-bottom: 16px;
          border-bottom: 2px solid #e5e7eb;
        }
        
        .review-header h3 {
          margin: 0 0 4px 0;
          font-size: 20px;
          font-weight: 600;
        }
        
        .review-header p {
          margin: 0;
          font-size: 14px;
          color: #6b7280;
        }
        
        .error-messages, .warning-messages {
          margin-bottom: 16px;
        }
        
        .error-message, .warning-message {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 12px 16px;
          border-radius: 6px;
          font-size: 14px;
          margin-bottom: 8px;
        }
        
        .error-message {
          background: #fee2e2;
          border: 1px solid #ef4444;
          color: #991b1b;
        }
        
        .warning-message {
          background: #fef3c7;
          border: 1px solid #fbbf24;
          color: #92400e;
        }
        
        .review-sections {
          display: flex;
          flex-direction: column;
          gap: 16px;
          margin-bottom: 24px;
        }
        
        .review-section {
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          padding: 16px;
          background: #f9fafb;
        }
        
        .section-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 12px;
        }
        
        .section-header h4 {
          margin: 0;
          font-size: 15px;
          font-weight: 600;
        }
        
        .btn-edit {
          display: flex;
          align-items: center;
          gap: 4px;
          padding: 6px 12px;
          background: white;
          border: 1px solid #d1d5db;
          border-radius: 6px;
          cursor: pointer;
          font-size: 13px;
          color: #374151;
          transition: all 0.2s;
        }
        
        .btn-edit:hover {
          border-color: #3b82f6;
          color: #3b82f6;
        }
        
        .review-data {
          display: grid;
          grid-template-columns: auto 1fr;
          gap: 8px 16px;
          margin: 0;
        }
        
        .review-data dt {
          font-weight: 600;
          color: #374151;
        }
        
        .review-data dd {
          margin: 0;
          color: #6b7280;
        }
        
        .stage-list {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }
        
        .stage-badge {
          padding: 6px 12px;
          background: #dbeafe;
          border: 1px solid #3b82f6;
          border-radius: 6px;
          font-size: 13px;
          font-weight: 500;
          color: #1e40af;
        }
        
        .strategy-info strong {
          display: block;
          margin-bottom: 4px;
          color: #111827;
        }
        
        .strategy-info p {
          margin: 0;
          font-size: 13px;
          color: #6b7280;
        }
        
        .review-actions {
          display: flex;
          justify-content: space-between;
          gap: 12px;
        }
        
        .btn-secondary, .btn-primary {
          padding: 12px 24px;
          border: none;
          border-radius: 8px;
          cursor: pointer;
          font-weight: 500;
          display: flex;
          align-items: center;
          gap: 8px;
          transition: background 0.2s;
        }
        
        .btn-secondary {
          background: #f3f4f6;
          color: #374151;
        }
        
        .btn-secondary:hover {
          background: #e5e7eb;
        }
        
        .btn-primary {
          background: #10b981;
          color: white;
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
