import React from 'react';
import {Bot, Folder, Layers, Sparkles} from 'lucide-react';
import {useTranslation} from './translation_context';
import {SectionLabel} from './ui_kit.jsx';
import './conversation_inspector.css';

/**
 * Right-hand inspector for the analyst conversation: shows the active project,
 * knowledge sources, runner/model and the selected pipeline stages without
 * crowding the conversation stream.
 */
export default function ConversationInspector({session, projectId, selectedCombo, stageCatalog, stageLabel, stages}) {
  const {t} = useTranslation();
  const knowledge = session?.knowledge_sources || [];
  const stageList = Array.isArray(stages) ? stages : [];

  return <aside className="ci" aria-label={t('ci_title')}>
    <header className="ci-head">
      <SectionLabel>{t('ci_title')}</SectionLabel>
    </header>

    <section className="ci-block">
      <div className="ci-block-title"><Folder size={14} aria-hidden="true" /><span>{t('project')}</span></div>
      <p className="ci-value" dir="auto">{session?.project_name || projectId || '—'}</p>
    </section>

    <section className="ci-block">
      <div className="ci-block-title"><Bot size={14} aria-hidden="true" /><span>{t('create_task_runner')}</span></div>
      <dl className="ci-kv">
        <dt>{t('create_task_combo_runtime')}</dt><dd>{selectedCombo?.runtime || '—'}</dd>
        <dt>{t('provider')}</dt><dd>{selectedCombo?.provider || '—'}</dd>
        <dt>{t('model')}</dt><dd dir="ltr">{selectedCombo?.model || '—'}</dd>
      </dl>
    </section>

    <section className="ci-block">
      <div className="ci-block-title"><Layers size={14} aria-hidden="true" /><span>{t('create_task_knowledge_sources')}</span></div>
      {knowledge.length === 0
        ? <p className="ci-muted">{t('ci_no_knowledge')}</p>
        : <ul className="ci-chips">{knowledge.map(id => <li key={id}>{stageLabel ? stageLabel(id, t, stageCatalog) : id}</li>)}</ul>}
    </section>

    <section className="ci-block">
      <div className="ci-block-title"><Sparkles size={14} aria-hidden="true" /><span>{t('ci_stages')}</span></div>
      {stageList.length === 0
        ? <p className="ci-muted">{t('ci_no_stages')}</p>
        : <ol className="ci-stages">{stageList.map((stage, index) => <li key={stage}><span>{index + 1}</span>{stageLabel ? stageLabel(stage, t, stageCatalog) : stage}</li>)}</ol>}
    </section>

    {session?.jira_issue?.key && <section className="ci-block">
      <div className="ci-block-title"><span>{t('create_task_jira_issue')}</span></div>
      <p className="ci-value" dir="ltr">{session.jira_issue.key}</p>
    </section>}
  </aside>;
}
