import { needsFinalPolicy } from './workflow_stages.js';
import Skeleton from './skeleton.jsx';
import { authHeaders } from './auth.js';
import React, {useCallback, useEffect, useState} from 'react';
import {Badge, Callout, Card, Flex, Grid, Select, Switch, Text, TextField} from '@radix-ui/themes';
import {Activity, AlertTriangle, Bot, CheckCircle2, Gauge, RefreshCw, ShieldCheck, Timer, User} from 'lucide-react';
import {
  EVENT_LABELS, RISK_LABELS, approvalMode, approvalModePatch, eventMessage, formatDuration, formatPercent, riskTone, stageLabel,
} from './sdlc_automation.js';
import { useTranslation } from './translation_context';

const API = import.meta.env.VITE_API_URL || '';

/** One policy per approval gate, mapped to the existing server workflow fields. */
export function AutonomyFields({workflow, agents = {}, onChange}) {
  const { t } = useTranslation();
  const stages = workflow.stages?.filter(stage => agents[stage]?.enabled !== false) || [];
  const assignedReviews = workflow.stage_review_roles || {};
  const finalAssigned = !needsFinalPolicy({ workflow, agents });
  const policyGates = ['analysis', 'final'].filter(gate => gate === 'final' ? !finalAssigned
    : stages.includes('analysis') && !Object.hasOwn(assignedReviews, 'analysis'));
  const rows = [
    ['auto_resume_interrupted', t('workflow_resume'), t('workflow_resume_hint')],
    ['auto_release', t('auto_release_label'), t('auto_release_hint')],
  ];
  return (
    <Card className="sdlc-autonomy" variant="surface" mt="3">
      <Flex align="center" gap="2" mb="2"><Bot size={16} /><Text weight="bold" size="2">{t('autonomy_header')}</Text></Flex>
      <Text size="1" color="gray" as="p" mb="3">{t('autonomy_description')}</Text>
      {policyGates.map(stage => {
        const mode = approvalMode(workflow, stage);
        const label = t(`approval_${stage}_label`);
        return (
          <div key={stage} style={{marginBottom: 16}}>
            <Text as="div" size="2" weight="medium" mb="1">{label}</Text>
            <Select.Root value={mode} onValueChange={value => onChange(approvalModePatch(stage, value))}>
              <Select.Trigger style={{width: '100%'}} aria-label={label} />
              <Select.Content>
                {['human', 'conditional', 'automatic'].map(value => (
                  <Select.Item key={value} value={value}>{t(`approval_mode_${value}`)}</Select.Item>
                ))}
              </Select.Content>
            </Select.Root>
            <Text size="1" color="gray" as="p" mt="1">{t(`approval_${stage}_${mode}_hint`)}</Text>
          </div>
        );
      })}
      {rows.map(([key, label, hint]) => (
        <Flex key={key} align="start" gap="3" mb="3">
          <Switch checked={!!workflow[key]} onCheckedChange={checked => onChange({[key]: checked})} aria-label={label} />
          <div><Text size="2" weight="medium">{label}</Text><Text size="1" color="gray" as="p">{hint}</Text></div>
        </Flex>
      ))}
      <Grid columns={{initial: '1', sm: '2'}} gap="3">
        <label><Text size="1" color="gray">{t('sdlc_max_revision_attempts')}</Text>
          <Select.Root value={String(workflow.max_revision_attempts ?? 3)} onValueChange={value => onChange({ max_revision_attempts: Number(value) })}>
            <Select.Trigger style={{width: '100%'}} aria-label={t('sdlc_max_revision_attempts')} />
            <Select.Content>{Array.from({length: 10}, (_, i) => <Select.Item key={i} value={String(i + 1)}>{i + 1}</Select.Item>)}</Select.Content>
          </Select.Root>
        </label>
        {!finalAssigned && approvalMode(workflow, 'final') === 'conditional' && <label><Text size="1" color="gray">{t('max_risk_for_auto_approval')}</Text>
          <Select.Root value={workflow.auto_approval_max_risk || 'low'} onValueChange={value => onChange({auto_approval_max_risk: value})}>
            <Select.Trigger style={{width: '100%'}} aria-label={t('max_risk_for_auto_approval')} />
            <Select.Content><Select.Item value="low">{t('risk_low')}</Select.Item><Select.Item value="medium">{t('risk_medium')}</Select.Item></Select.Content>
          </Select.Root>
        </label>}
        <label><Text size="1" color="gray">{t('auto_retry_failed_stage')}</Text>
          <TextField.Root type="number" min="0" max="5" value={workflow.auto_retry_failed_stages ?? 0}
            onChange={event => onChange({auto_retry_failed_stages: Math.max(0, Math.min(5, parseInt(event.target.value, 10) || 0))})} aria-label={t('retry_count')} />
        </label>
        {workflow.auto_release && <label><Text size="1" color="gray">{t('min_tasks_for_auto_release')}</Text>
          <TextField.Root type="number" min="1" max="50" value={workflow.auto_release_min_tasks ?? 2}
            onChange={event => onChange({auto_release_min_tasks: Math.min(50, Math.max(1, parseInt(event.target.value, 10) || 1))})} aria-label={t('min_tasks_for_release')} />
        </label>}
      </Grid>
    </Card>
  );
}

/** Risk of a finished task and why: shown in the task details. */
export function RiskBadge({risk}) {
  const { t } = useTranslation();
  if (!risk) return null;
  const riskLabel = t(`risk_${risk.level}`) || RISK_LABELS[risk.level] || risk.level;
  return (
    <Callout.Root color={riskTone(risk.level)} size="1" className="sdlc-risk" role="status">
      <Callout.Icon><Gauge size={16} /></Callout.Icon>
      <Callout.Text>
        {t('risk_score')} {riskLabel} ({risk.score})
        {risk.reasons.length === 0
          ? ` — ${t('risk_tested_small_change')}`
          : <ul className="sdlc-risk-reasons">{risk.reasons.map(reason => <li key={reason} dir="auto">{reason}</li>)}</ul>}
      </Callout.Text>
    </Callout.Root>
  );
}

/** Audit trail of a task: what the pipeline did on its own and where a human decided. */
export function Timeline({events}) {
  const { t, language } = useTranslation();
  if (!events?.length) return null;
  return (
    <section className="sdlc-timeline" aria-label={t('timeline_aria_label')}>
      <h4><Activity size={14} /> {t('timeline')} ({events.length})</h4>
      <ol>
        {events.map((event, index) => {
          const meta = EVENT_LABELS[event.kind] || {label: event.kind, tone: 'gray'};
          return (
            <li key={`${event.at}-${index}`}>
              <Badge color={meta.tone} size="1">{meta.label}</Badge>
              <Text size="1" as="span" dir="auto">{eventMessage(event, t)}</Text>
              <small>
                {event.actor === 'human' ? <User size={11} /> : <Bot size={11} />} {event.actor}
                {event.duration_seconds != null && <> · <Timer size={11} /> {formatDuration(event.duration_seconds, t)}</>}
                {' · '}{new Date(event.at).toLocaleTimeString(language === 'fa' ? 'fa-IR-u-nu-latn' : 'en-US')}
              </small>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Delivery and automation metrics. */
export function MetricsPanel({project, stageCatalog = []}) {
  const { t } = useTranslation();
  const [metrics, setMetrics] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const response = await fetch(`${API}/api/sdlc/metrics${project ? `?project=${encodeURIComponent(project)}` : ''}`, {headers: authHeaders()});
      if (!response.ok) throw new Error(t('server_error_status').replace('{status}', response.status));
      setMetrics(await response.json()); setError('');
    } catch (err) { setError(err.message); }
  }, [project, t]);
  useEffect(() => { load(); }, [load]);

  const cards = metrics ? [
    [t('metrics_tasks'), metrics.total, `${metrics.done} ${t('metrics_done_tasks')}`, <CheckCircle2 size={16} key="i1" />],
    [t('metrics_success_rate'), formatPercent(metrics.success_rate), t('metrics_success_rate_hint'), <ShieldCheck size={16} key="i2" />],
    [t('metrics_avg_cycle'), formatDuration(metrics.avg_cycle_seconds, t), t('metrics_avg_cycle_hint'), <Timer size={16} key="i3" />],
    [t('metrics_first_pass'), formatPercent(metrics.first_pass_rate), t('metrics_first_pass_hint'), <Gauge size={16} key="i4" />],
    [t('metrics_automation_rate'), formatPercent(metrics.automation_rate), t('metrics_automation_rate_hint'), <Bot size={16} key="i5" />],
    [t('metrics_auto_retries'), metrics.auto_retries, `${metrics.escalations} ${t('metrics_escalations_hint')}`, <RefreshCw size={16} key="i6" />],
  ] : [];
  return (
    <section className="sdlc-metrics" aria-label={t('metrics_automation')}>
      <Flex align="center" justify="between" mb="3">
        <Text size="4" weight="bold">{t('metrics_automation')}</Text>
        <button type="button" className="sdlc-btn sdlc-btn-secondary" onClick={load}><RefreshCw size={14} /> {t('metrics_automation_refresh')}</button>
      </Flex>
      {!metrics && !error && <Skeleton variant="cards" count={6} />}
      {error && <Callout.Root color="red" mb="3"><Callout.Icon><AlertTriangle size={16} /></Callout.Icon><Callout.Text>{error}</Callout.Text></Callout.Root>}
      {metrics && metrics.total === 0 && <Text color="gray" as="p">{t('metrics_no_tasks')}</Text>}
      {metrics && metrics.total > 0 && (
        <>
          <Grid columns={{initial: '2', md: '3'}} gap="3" mb="4">
            {cards.map(([label, value, hint, icon]) => (
              <Card key={label} variant="surface"><Flex align="center" gap="2" mb="1">{icon}<Text size="1" color="gray">{label}</Text></Flex>
                <Text size="6" weight="bold" as="div">{value}</Text><Text size="1" color="gray">{hint}</Text></Card>
            ))}
          </Grid>
          <Grid columns={{initial: '1', md: '2'}} gap="3">
            <Card variant="surface"><Text weight="bold" size="2" as="p" mb="2">{t('metrics_risk_distribution')}</Text>
              {['low', 'medium', 'high'].map(level => (
                <Flex key={level} align="center" gap="2" mb="1"><Badge color={riskTone(level)}>{t(`risk_${level}`)}</Badge><Text size="2">{metrics.risk[level] || 0}</Text></Flex>
              ))}
            </Card>
            <Card variant="surface"><Text weight="bold" size="2" as="p" mb="2">{t('metrics_avg_stage_time')}</Text>
              {Object.keys(metrics.stage_avg_seconds).length === 0 && <Text size="2" color="gray">{t('metrics_no_data')}</Text>}
              {Object.entries(metrics.stage_avg_seconds).map(([stage, seconds]) => (
                <Flex key={stage} justify="between" mb="1"><Text size="2">{stageLabel(stage, t, stageCatalog)}</Text><Text size="2">{formatDuration(seconds, t)}</Text></Flex>
              ))}
            </Card>
          </Grid>
        </>
      )}
    </section>
  );
}
