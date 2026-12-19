import React, { useState, useEffect, useRef } from 'react';
import { CheckCircle2, XCircle, Loader2, Circle, FolderTree, AlertTriangle } from 'lucide-react';
import { t } from './i18n';
import { authHeaders, loadSession } from './auth.js';

const API = import.meta.env.VITE_API_URL || '';

/**
 * Real-time progress visualization for project creation
 */
export default function ProjectCreationProgress({ sessionId, onComplete, language = 'en' }) {
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const eventSourceRef = useRef(null);
  const pollTimerRef = useRef(null);
  
  const isRTL = language === 'fa';
  
  useEffect(() => {
    if(loadSession()?.token){
      // EventSource cannot send the bearer header, so authenticated sessions use polling.
      startPolling();
      return () => stopPolling();
    }
    // Connect to SSE stream in open mode
    const eventSource = new EventSource(`${API}/api/project-creation/progress/${sessionId}/stream`);
    eventSourceRef.current = eventSource;

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        setProgress(data);

        // If completed, notify parent
        if (data.status === 'completed' && onComplete) {
          onComplete(data);
        }
      } catch (err) {
        console.error('Failed to parse progress data:', err);
      }
    };

    eventSource.onerror = (err) => {
      console.error('SSE error:', err);
      eventSource.close();

      // Fallback to polling
      startPolling();
    };

    return () => {
      eventSource.close();
      stopPolling();
    };
  }, [sessionId]);

  const stopPolling = () => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  const startPolling = () => {
    stopPolling();
    pollTimerRef.current = setInterval(async () => {
      try {
        const response = await fetch(`${API}/api/project-creation/progress/${sessionId}`, { headers: authHeaders() });
        if (response.ok) {
          const data = await response.json();
          setProgress(data);

          if (data.status === 'completed' || data.status === 'failed' || data.status === 'cancelled') {
            stopPolling();
            if (data.status === 'completed' && onComplete) {
              onComplete(data);
            }
          }
        }
      } catch (err) {
        console.error('Failed to poll progress:', err);
      }
    }, 1000);
  };
  
  const cancelCreation = async () => {
    try {
      await fetch(`${API}/api/project-creation/cancel/${sessionId}`, {
        method: 'POST',
        headers: authHeaders()
      });
      setError(t('project_creation_cancel_requested'));
    } catch (err) {
      setError(t('project_creation_cancel_failed'));
    }
  };
  
  const getStatusIcon = (status) => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 size={20} className="status-icon completed" />;
      case 'running':
        return <Loader2 size={20} className="status-icon running spinning" />;
      case 'failed':
        return <XCircle size={20} className="status-icon failed" />;
      case 'pending':
        return <Circle size={20} className="status-icon pending" />;
      case 'skipped':
        return <Circle size={20} className="status-icon skipped" />;
      default:
        return <Circle size={20} className="status-icon" />;
    }
  };
  
  const getStatusLabel = (status) => {
    if (isRTL) {
      return {
        'completed': t('project_creation_done'),
        'running': t('running'),
        'failed': t('failed_count'),
        'pending': t('pending'),
        'skipped': t('project_creation_rejected')
      }[status] || status;
    }
    return {
      'completed': 'Completed',
      'running': 'Running',
      'failed': 'Failed',
      'pending': 'Pending',
      'skipped': 'Skipped'
    }[status] || status;
  };
  
  if (!progress) {
    return (
      <div className="creation-progress loading" dir={isRTL ? 'rtl' : 'ltr'}>
        <Loader2 size={32} className="spinning" />
        <p>{t('loading')}</p>
      </div>
    );
  }
  
  const isInProgress = progress.status === 'executing' || progress.status === 'planning';
  const isCompleted = progress.status === 'completed';
  const isFailed = progress.status === 'failed';
  const isCancelled = progress.status === 'cancelled';
  
  return (
    <div className="creation-progress" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="progress-header">
        {isInProgress && (
          <>
            <Loader2 size={24} className="spinning" />
            <h3>{t('project_creation_creating')}</h3>
          </>
        )}
        {isCompleted && (
          <>
            <CheckCircle2 size={24} className="success-icon" />
            <h3>{t('project_creation_success')}</h3>
          </>
        )}
        {isFailed && (
          <>
            <XCircle size={24} className="error-icon" />
            <h3>{t('project_creation_failed')}</h3>
          </>
        )}
        {isCancelled && (
          <>
            <AlertTriangle size={24} className="warning-icon" />
            <h3>{t('project_creation_cancelled')}</h3>
          </>
        )}
      </div>
      
      {progress.current_step && isInProgress && (
        <div className="current-step">
          {progress.current_step}
        </div>
      )}
      
      <div className="progress-bar-container">
        <div className="progress-bar">
          <div 
            className="progress-fill"
            style={{ width: `${progress.progress_percentage || 0}%` }}
          />
        </div>
        <div className="progress-percentage">
          {Math.round(progress.progress_percentage || 0)}%
        </div>
      </div>
      
      <div className="steps-list">
        {progress.steps && progress.steps.map((step, index) => (
          <div 
            key={step.step_id} 
            className={`step step-${step.status}`}
          >
            <div className="step-icon">
              {getStatusIcon(step.status)}
            </div>
            <div className="step-content">
              <div className="step-header">
                <span className="step-number">{index + 1}.</span>
                <span className="step-description">{step.description}</span>
                <span className="step-status">{getStatusLabel(step.status)}</span>
              </div>
              {step.error && (
                <div className="step-error">
                  <AlertTriangle size={14} />
                  <span>{step.error}</span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      
      {progress.error && (
        <div className="error-message">
          <AlertTriangle size={16} />
          <span>{progress.error}</span>
        </div>
      )}
      
      {error && (
        <div className="error-message">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}
      
      {isCompleted && (
        <div className="completion-info">
          <div className="info-section">
            <h4>{t('project_creation_project_location')}</h4>
            <code dir="ltr">{progress.created_root_path}</code>
          </div>
          
          {progress.created_repositories && Object.keys(progress.created_repositories).length > 0 && (
            <div className="info-section">
              <h4>{t('project_creation_created_repos')}</h4>
              <ul className="repositories-list">
                {Object.entries(progress.created_repositories).map(([stage, path]) => (
                  <li key={stage}>
                    <strong>{stage}:</strong>
                    <code dir="ltr">{path}</code>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      
      <div className="progress-actions">
        {isInProgress && (
          <button onClick={cancelCreation} className="btn-danger">
            {t('cancel')}
          </button>
        )}
        {(isCompleted || isFailed || isCancelled) && (
          <button onClick={() => window.location.reload()} className="btn-primary">
            {t('agent_suggest_dismiss')}
          </button>
        )}
      </div>
      
      <style jsx>{`
        .creation-progress {
          padding: 24px;
          background: white;
          border-radius: 8px;
          border: 1px solid #e5e7eb;
          max-height: 80vh;
          overflow-y: auto;
        }
        
        .creation-progress.loading {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          min-height: 400px;
          gap: 16px;
        }
        
        .progress-header {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 16px;
          padding-bottom: 16px;
          border-bottom: 2px solid #e5e7eb;
        }
        
        .progress-header h3 {
          margin: 0;
          font-size: 18px;
          font-weight: 600;
        }
        
        .success-icon {
          color: #10b981;
        }
        
        .error-icon {
          color: #ef4444;
        }
        
        .warning-icon {
          color: #f59e0b;
        }
        
        .spinning {
          animation: spin 1s linear infinite;
        }
        
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        
        .current-step {
          padding: 12px 16px;
          background: #eff6ff;
          border: 1px solid #3b82f6;
          border-radius: 6px;
          margin-bottom: 16px;
          font-size: 14px;
          color: #1e40af;
          font-weight: 500;
        }
        
        .progress-bar-container {
          margin-bottom: 24px;
          display: flex;
          align-items: center;
          gap: 12px;
        }
        
        .progress-bar {
          flex: 1;
          height: 24px;
          background: #f3f4f6;
          border-radius: 12px;
          overflow: hidden;
          position: relative;
        }
        
        .progress-fill {
          height: 100%;
          background: linear-gradient(90deg, #3b82f6, #10b981);
          transition: width 0.3s ease;
          border-radius: 12px;
        }
        
        .progress-percentage {
          font-weight: 600;
          font-size: 14px;
          color: #374151;
          min-width: 45px;
          text-align: right;
        }
        
        [dir="rtl"] .progress-percentage {
          text-align: left;
        }
        
        .steps-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
          margin-bottom: 24px;
        }
        
        .step {
          display: flex;
          gap: 12px;
          padding: 12px;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          background: #f9fafb;
          transition: all 0.2s;
        }
        
        .step.step-running {
          border-color: #3b82f6;
          background: #eff6ff;
        }
        
        .step.step-completed {
          border-color: #10b981;
          background: #f0fdf4;
        }
        
        .step.step-failed {
          border-color: #ef4444;
          background: #fef2f2;
        }
        
        .step-icon {
          flex-shrink: 0;
        }
        
        .status-icon.completed {
          color: #10b981;
        }
        
        .status-icon.running {
          color: #3b82f6;
        }
        
        .status-icon.failed {
          color: #ef4444;
        }
        
        .status-icon.pending {
          color: #9ca3af;
        }
        
        .status-icon.skipped {
          color: #d1d5db;
        }
        
        .step-content {
          flex: 1;
          min-width: 0;
        }
        
        .step-header {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 14px;
        }
        
        .step-number {
          font-weight: 600;
          color: #6b7280;
        }
        
        .step-description {
          flex: 1;
          color: #374151;
        }
        
        .step-status {
          font-size: 12px;
          font-weight: 500;
          color: #6b7280;
        }
        
        .step-error {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-top: 8px;
          padding: 8px 12px;
          background: #fee2e2;
          border: 1px solid #ef4444;
          border-radius: 4px;
          font-size: 13px;
          color: #991b1b;
        }
        
        .error-message {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 12px 16px;
          background: #fee2e2;
          border: 1px solid #ef4444;
          border-radius: 6px;
          font-size: 14px;
          color: #991b1b;
          margin-bottom: 16px;
        }
        
        .completion-info {
          display: flex;
          flex-direction: column;
          gap: 16px;
          margin-bottom: 24px;
        }
        
        .info-section h4 {
          margin: 0 0 8px 0;
          font-size: 14px;
          font-weight: 600;
          color: #374151;
        }
        
        .info-section code {
          display: block;
          padding: 8px 12px;
          background: #f3f4f6;
          border: 1px solid #d1d5db;
          border-radius: 4px;
          font-size: 13px;
          font-family: 'Courier New', monospace;
          word-break: break-all;
        }
        
        .repositories-list {
          list-style: none;
          padding: 0;
          margin: 0;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        
        .repositories-list li {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 14px;
        }
        
        .repositories-list strong {
          color: #374151;
          min-width: 80px;
        }
        
        .repositories-list code {
          flex: 1;
          padding: 6px 10px;
          background: #f3f4f6;
          border: 1px solid #d1d5db;
          border-radius: 4px;
          font-size: 12px;
          font-family: 'Courier New', monospace;
        }
        
        .progress-actions {
          display: flex;
          justify-content: flex-end;
          gap: 12px;
        }
        
        .btn-danger, .btn-primary {
          padding: 10px 20px;
          border: none;
          border-radius: 6px;
          cursor: pointer;
          font-weight: 500;
          font-size: 14px;
          transition: background 0.2s;
        }
        
        .btn-danger {
          background: #ef4444;
          color: white;
        }
        
        .btn-danger:hover {
          background: #dc2626;
        }
        
        .btn-primary {
          background: #10b981;
          color: white;
        }
        
        .btn-primary:hover {
          background: #059669;
        }
      `}</style>
    </div>
  );
}
