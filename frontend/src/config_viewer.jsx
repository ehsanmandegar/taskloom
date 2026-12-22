import Skeleton from './skeleton.jsx';
import React, { useEffect, useMemo, useState } from 'react';
import { Layers } from 'lucide-react';
import { ExecutionAPI } from './api_client.js';
import { t } from './i18n';
import { stageLabel } from './sdlc_automation.js';
import './config_viewer.css';

export default function ConfigViewer({ project, aiSettings = project?.ai_settings, stageCatalog = [] }) {
  const stages = project?.workflow?.stages;
  const agents = project?.agents;
  const draft = useMemo(() => ({
    stages: stages ?? Object.keys(agents ?? {}),
    agents: Object.fromEntries(Object.entries(agents ?? {}).map(([stage, agent]) => [stage, {
      enabled: agent.enabled,
      runner: agent.runner,
      provider_override: agent.provider_override,
      ...(agent.codex_profile && { codex_profile: agent.codex_profile }),
      ...(agent.reasoning_effort && { reasoning_effort: agent.reasoning_effort }),
      model_override: agent.model_override
    }])),
    ai_settings: aiSettings && {
      default_provider: aiSettings.default_provider,
      default_model: aiSettings.default_model,
      ...(aiSettings.codex_profile && { codex_profile: aiSettings.codex_profile }),
      ...(aiSettings.reasoning_effort && { reasoning_effort: aiSettings.reasoning_effort }),
      stage_providers: aiSettings.stage_providers
    }
  }), [stages, agents, aiSettings]);
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!draft.stages.length) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await ExecutionAPI.previewConfiguration(draft, controller.signal);
        if (!controller.signal.aborted) setResult({ draft, attempt, rows: data.stages });
      } catch {
        if (!controller.signal.aborted) setResult({ draft, attempt, failed: true });
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [draft, attempt]);

  if (!project) return null;

  const preview = result?.draft === draft && result.attempt === attempt ? result : null;

  return (
    <section className="execution-preview">
      <div className="execution-preview-header">
        <Layers size={19} aria-hidden="true" />
        <div>
          <h3>{t('execution_preview_title')}</h3>
          <p>{t('execution_preview_description')}</p>
        </div>
      </div>

      {!draft.stages.length && <p className="execution-preview-message">{t('execution_preview_empty')}</p>}
      {draft.stages.length > 0 && !preview && (
        <Skeleton variant="list" />
      )}
      {preview?.failed && (
        <div className="execution-preview-message" role="alert">
          {t('execution_preview_error')}{' '}
          <button type="button" onClick={() => setAttempt(current => current + 1)}>{t('execution_preview_retry')}</button>
        </div>
      )}
      {preview?.rows && (
        <>
          <div className="execution-preview-table">
            <table aria-label={t('execution_preview_title')}>
              <thead>
                <tr>
                  <th scope="col">{t('dashboard_stage_label')}</th>
                  <th scope="col">{t('execution_preview_runner')}</th>
                  <th scope="col">{t('ai_config_stage_model')}</th>
                  <th scope="col">{t('execution_preview_source')}</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map(row => (
                  <tr key={row.stage}>
                    <th scope="row">{stageLabel(row.stage, t, stageCatalog)}</th>
                    <td>{row.runner ? <bdi>{row.runner}</bdi> : '—'}</td>
                    <td>
                      {row.codex_profile && <bdi>{row.codex_profile} · </bdi>}
                      {row.model ? <bdi>{row.model}</bdi> : row.runner ? t('execution_preview_runner_default') : '—'}
                      {row.reasoning_effort && <bdi> · {row.reasoning_effort}</bdi>}
                      {row.runner === 'ollama' && !row.configured_model && (
                        <small>
                          {t('execution_preview_server_model')}
                        </small>
                      )}
                    </td>
                    <td><span className="execution-preview-source" data-source={row.source}>{t(`execution_preview_source_${row.source}`)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details className="execution-preview-guide">
            <summary>{t('execution_preview_guide')}</summary>
            <p>{t('execution_preview_inheritance')}</p>
            <p>{t('execution_preview_priority')}</p>
          </details>
        </>
      )}
    </section>
  );
}
