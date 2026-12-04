import React, { useState } from 'react';
import { FolderTree, ChevronRight } from 'lucide-react';
import { t } from './i18n';

/**
 * Repository strategy selector: Monorepo vs Multi-Repo
 */
export default function RepositoryStrategy({ specification, onUpdate, language = 'en' }) {
  const [strategy, setStrategy] = useState(specification.repository_strategy || 'monorepo');
  
  const isRTL = language === 'fa';
  
  const handleContinue = () => {
    const updatedSpec = {
      ...specification,
      repository_strategy: strategy
    };
    onUpdate(updatedSpec);
  };
  
  const projectId = specification.project_id || 'project';
  const stages = specification.enabled_stages || [];
  
  return (
    <div className="repository-strategy" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="strategy-header">
        <FolderTree size={20} />
        <h3>
          {isRTL ? 'انتخاب استراتژی مخزن' : 'Choose Repository Strategy'}
        </h3>
      </div>
      
      <div className="strategy-description">
        {isRTL 
          ? 'آیا می‌خواهید همه مراحل در یک مخزن Git باشند یا هر مرحله مخزن جداگانه‌ای داشته باشد؟'
          : 'Do you want all stages in one Git repository, or separate repositories for each stage?'
        }
      </div>
      
      <div className="strategy-options">
        <label 
          className={`strategy-option ${strategy === 'monorepo' ? 'selected' : ''}`}
          onClick={() => setStrategy('monorepo')}
        >
          <input
            type="radio"
            value="monorepo"
            checked={strategy === 'monorepo'}
            onChange={() => setStrategy('monorepo')}
          />
          
          <div className="option-content">
            <div className="option-title">
              {isRTL ? '🗂️ مخزن واحد (Monorepo)' : '🗂️ Single Repository (Monorepo)'}
            </div>
            <div className="option-description">
              {isRTL 
                ? 'همه مراحل در یک مخزن Git قرار می‌گیرند'
                : 'All stages in one Git repository'
              }
            </div>
            <div className="repository-structure">
              <code>{projectId}/</code>
              <div className="structure-tree">
                {stages.map(stage => (
                  <div key={stage} className="structure-item">
                    <span className="structure-icon">📁</span>
                    <code>{stage}/</code>
                  </div>
                ))}
              </div>
            </div>
            <div className="option-benefits">
              <strong>{isRTL ? 'مزایا:' : 'Benefits:'}</strong>
              <ul>
                <li>{isRTL ? 'مدیریت ساده‌تر' : 'Simpler management'}</li>
                <li>{isRTL ? 'یک تاریخچه Git مشترک' : 'Single Git history'}</li>
                <li>{isRTL ? 'اشتراک‌گذاری آسان کد' : 'Easy code sharing'}</li>
              </ul>
            </div>
          </div>
        </label>
        
        <label 
          className={`strategy-option ${strategy === 'multirepo' ? 'selected' : ''}`}
          onClick={() => setStrategy('multirepo')}
        >
          <input
            type="radio"
            value="multirepo"
            checked={strategy === 'multirepo'}
            onChange={() => setStrategy('multirepo')}
          />
          
          <div className="option-content">
            <div className="option-title">
              {isRTL ? '📚 مخازن متعدد (Multi-Repo)' : '📚 Multiple Repositories (Multi-Repo)'}
            </div>
            <div className="option-description">
              {isRTL 
                ? 'هر مرحله مخزن Git جداگانه‌ای دارد'
                : 'Each stage gets its own Git repository'
              }
            </div>
            <div className="repository-structure">
              {stages.map(stage => (
                <div key={stage} className="structure-item">
                  <span className="structure-icon">📦</span>
                  <code>{projectId}-{stage}/</code>
                </div>
              ))}
            </div>
            <div className="option-benefits">
              <strong>{isRTL ? 'مزایا:' : 'Benefits:'}</strong>
              <ul>
                <li>{isRTL ? 'استقلال هر مرحله' : 'Stage independence'}</li>
                <li>{isRTL ? 'دسترسی جداگانه' : 'Separate access control'}</li>
                <li>{isRTL ? 'مناسب تیم‌های بزرگ' : 'Better for large teams'}</li>
              </ul>
            </div>
          </div>
        </label>
      </div>
      
      <div className="strategy-actions">
        <button 
          onClick={handleContinue}
          className="btn-primary"
        >
          {isRTL ? 'ادامه به تنظیمات هوش مصنوعی' : 'Continue to AI Configuration'}
          <ChevronRight size={16} />
        </button>
      </div>
      
      <style jsx>{`
        .repository-strategy {
          padding: 24px;
          background: white;
          border-radius: 8px;
          border: 1px solid #e5e7eb;
        }
        
        .strategy-header {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 8px;
        }
        
        .strategy-header h3 {
          margin: 0;
          font-size: 18px;
          font-weight: 600;
        }
        
        .strategy-description {
          color: #6b7280;
          font-size: 14px;
          margin-bottom: 24px;
          line-height: 1.6;
        }
        
        .strategy-options {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 16px;
          margin-bottom: 24px;
        }
        
        @media (max-width: 768px) {
          .strategy-options {
            grid-template-columns: 1fr;
          }
        }
        
        .strategy-option {
          position: relative;
          border: 2px solid #e5e7eb;
          border-radius: 12px;
          padding: 20px;
          cursor: pointer;
          transition: all 0.2s;
          background: white;
        }
        
        .strategy-option:hover {
          border-color: #3b82f6;
          box-shadow: 0 4px 12px rgba(59, 130, 246, 0.15);
        }
        
        .strategy-option.selected {
          border-color: #3b82f6;
          background: #eff6ff;
          box-shadow: 0 4px 12px rgba(59, 130, 246, 0.2);
        }
        
        .strategy-option input[type="radio"] {
          position: absolute;
          top: 16px;
          right: 16px;
          width: 20px;
          height: 20px;
          cursor: pointer;
        }
        
        [dir="rtl"] .strategy-option input[type="radio"] {
          right: auto;
          left: 16px;
        }
        
        .option-content {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        
        .option-title {
          font-size: 16px;
          font-weight: 600;
          color: #111827;
          padding-right: 32px;
        }
        
        [dir="rtl"] .option-title {
          padding-right: 0;
          padding-left: 32px;
        }
        
        .option-description {
          font-size: 14px;
          color: #6b7280;
        }
        
        .repository-structure {
          background: #f9fafb;
          border: 1px solid #e5e7eb;
          border-radius: 6px;
          padding: 12px;
          font-family: 'Courier New', monospace;
          font-size: 13px;
        }
        
        .structure-tree {
          margin-top: 8px;
          margin-left: 16px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        
        [dir="rtl"] .structure-tree {
          margin-left: 0;
          margin-right: 16px;
        }
        
        .structure-item {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        
        .structure-icon {
          font-size: 14px;
        }
        
        .option-benefits {
          font-size: 13px;
        }
        
        .option-benefits strong {
          color: #374151;
        }
        
        .option-benefits ul {
          margin: 8px 0 0 0;
          padding-left: 20px;
          list-style-type: disc;
        }
        
        [dir="rtl"] .option-benefits ul {
          padding-left: 0;
          padding-right: 20px;
        }
        
        .option-benefits li {
          color: #6b7280;
          margin-bottom: 4px;
        }
        
        .strategy-actions {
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
        
        .btn-primary:hover {
          background: #059669;
        }
      `}</style>
    </div>
  );
}
