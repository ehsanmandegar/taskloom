import React, { useId, useState } from 'react';
import { GitBranch, Info, RotateCcw } from 'lucide-react';
import { stageLabel } from './sdlc_automation.js';
import { workflowFlow } from './workflow_flow.js';
import './workflow_flow.css';

const REVIEW_NAMES = {
  'analysis-review': { human: 'بازبینی انسانی تحلیل', conditional: 'تأیید مشروط تحلیل', automatic: 'ادامهٔ خودکار پس از تحلیل' },
  'final-review': { human: 'تأیید نهایی انسانی', conditional: 'تأیید نهایی مشروط', automatic: 'پایان خودکار گردش کار' },
};

export default function WorkflowFlow({ workflow, agents, catalog = [], t }) {
  const uid = useId().replace(/:/g, '');
  const [selected, setSelected] = useState('analysis-review');
  const { nodes, edges } = workflowFlow(workflow, agents);
  const positions = Object.fromEntries(nodes.map((node, index) => [node.id, 58 + index * 108]));
  const label = node => node.kind === 'stage' ? stageLabel(node.stage, t, catalog)
    : node.kind === 'review' && node.stage ? (node.final ? 'تأیید کل فرایند' : `بازبینی ${stageLabel(node.stage, t, catalog)}`)
    : node.kind === 'review' ? REVIEW_NAMES[node.id][node.mode]
      : node.kind === 'start' ? 'ایجاد تسک' : 'تکمیل تسک';
  const description = node => {
    if (node.kind === 'review' && node.stage) {
      if (node.final && node.role) {
        return `بازبین با نقش ${stageLabel(node.role, t, catalog)} کل فرایند را تأیید می‌کند. پس از تأیید، تغییرات تسک در develop ادغام می‌شوند.`;
      }
      return node.role
        ? `بازبین با نقش ${stageLabel(node.role, t, catalog)} تصمیم می‌گیرد. درخواست اصلاح همان مرحله را دوباره اجرا می‌کند.`
        : 'نقش بازبین را در تنظیمات تأیید انسانی انتخاب کنید.';
    }
    if (node.kind === 'stage') return 'پس از تکمیل موفق، تسک به مرحلهٔ بعد می‌رود. درخواست اصلاح به مرحلهٔ مسئول برمی‌گردد؛ پس از اصلاح، گردش از همان مرحله ادامه پیدا می‌کند.';
    if (node.id === 'analysis-review') {
      if (node.mode === 'human') return 'انسان نتیجهٔ تحلیل را بررسی می‌کند. تأیید، مرحلهٔ بعد را شروع می‌کند؛ ثبت بازخورد، تحلیل را دوباره اجرا می‌کند. توقف نیز ممکن است.';
      if (node.mode === 'conditional') return 'تحلیل کامل و بدون مسئله یا سؤال باز، خودکار تأیید می‌شود؛ در غیر این صورت انسان بررسی می‌کند. اگر انسان قبلاً تحلیل را برگشت داده باشد، بازبینی مجدد حتماً انسانی است.';
      return 'توقف اجباری برای تأیید تحلیل غیرفعال است؛ پس از تکمیل تحلیل، مرحلهٔ بعد شروع می‌شود.';
    }
    if (node.id === 'final-review') {
      if (node.mode === 'human') return 'پس از پایان همهٔ مراحل، تسک منتظر تأیید انسان می‌ماند. تا پیش از ادغام، می‌توان مشکل را با بازخورد به تحلیل برگرداند.';
      if (node.mode === 'conditional') return 'تأیید خودکار به نتیجهٔ تست‌ها، سقف ریسک انتخاب‌شده و نبود درخواست انسانی باز وابسته است. اگر شرایط برقرار نباشد، انسان تصمیم می‌گیرد.';
      return 'تأیید انسانی نهایی الزامی نیست. تأیید خودکار همچنان نتیجهٔ تست‌ها را بررسی می‌کند؛ خطای تأیید خودکار می‌تواند تسک را منتظر رسیدگی نگه دارد.';
    }
    return node.kind === 'start' ? 'تسک از اولین مرحلهٔ فعال در ترتیب انتخاب‌شده شروع می‌شود.' : 'مراحل و تصمیم‌های لازم به پایان رسیده‌اند. انتشار نسخه مسیر جداگانه‌ای دارد.';
  };
  const active = nodes.find(node => node.id === selected) || nodes[0];
  return (
    <section className="workflow-flow" aria-label="نمودار گردش تسک">
      <div className="workflow-flow-heading">
        <h4><GitBranch size={17} /> نقشهٔ گردش تسک</h4>
        <span>پیش‌نمایش زنده</span>
      </div>
      <p className="sdlc-form-hint">با تغییر ترتیب مراحل یا شیوهٔ تأیید، نمودار به‌روز می‌شود. برای دیدن توضیح، روی هر گره بزنید.</p>
      <div className="workflow-flow-legend">
        <span><i className="workflow-flow-dot stage" /> اجرای مرحله</span>
        <span><i className="workflow-flow-dot review" /> تصمیم و تأیید</span>
        <span><i className="workflow-flow-dot feedback" /> برگشت با بازخورد</span>
      </div>
      <div className="workflow-flow-scroll" tabIndex={0} role="region" aria-label="چارت مراحل و مسیرهای بازگشت">
        <svg viewBox={`0 0 720 ${nodes.length * 108 + 8}`} className="workflow-flow-svg" role="group" aria-label="مسیر اجرای تسک از ایجاد تا تکمیل">
          <defs>
            {['next', 'feedback'].map(kind => <marker key={kind} id={`${uid}-${kind}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={kind === 'next' ? '#16a34a' : '#dc6060'} />
            </marker>)}
          </defs>
          {edges.map(edge => {
            const from = positions[edge.from], to = positions[edge.to];
            const returning = ['feedback', 'send-back'].includes(edge.kind);
            const lane = edge.kind === 'feedback' ? 100 : 640;
            const endX = edge.kind === 'feedback' ? 225 : 495;
            return <g key={`${edge.from}-${edge.to}`} className={returning ? 'workflow-flow-return' : 'workflow-flow-forward'}>
              <path d={returning ? `M ${endX} ${from} H ${lane} V ${to} H ${endX}` : `M 360 ${from + 33} V ${to - 36}`}
                markerEnd={`url(#${uid}-${returning ? 'feedback' : 'next'})`} />
              {returning ? <text x={lane} y={from - 14} textAnchor="middle" direction="rtl">
                {edge.kind === 'feedback' ? 'عدم تأیید / بازخورد' : 'مشکل؛ بازگشت به تحلیل'}
              </text> : edge.kind === 'approved' && <text x="400" y={from + 59} textAnchor="middle" direction="rtl">{nodes.find(node => node.id === edge.from).mode === 'automatic' ? 'ادامه' : 'تأیید'}</text>}
            </g>;
          })}
          {nodes.map(node => <g key={node.id} transform={`translate(360 ${positions[node.id]})`}
            className={`workflow-flow-node ${node.kind} ${active.id === node.id ? 'selected' : ''}`}
            role="button" tabIndex={0} aria-label={label(node)} aria-pressed={active.id === node.id}
            onClick={() => setSelected(node.id)} onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(node.id); }
            }}>
            {node.kind === 'review'
              ? <path d="M -111 -33 H 111 L 135 0 L 111 33 H -111 L -135 0 Z" />
              : <rect x="-135" y="-33" width="270" height="66" rx={node.kind === 'stage' ? 12 : 32} />}
            <text textAnchor="middle" direction="rtl" y="-3">{label(node)}</text>
            <text className="workflow-flow-subtitle" textAnchor="middle" direction="rtl" y="19">
              {node.kind === 'stage' ? 'اجرای عامل' : node.kind === 'review' ? ({ human: 'تصمیم با انسان', conditional: 'خودکار در صورت احراز شرایط؛ وگرنه انسان', automatic: 'بدون تأیید انسانی اجباری' })[node.mode] : node.kind === 'start' ? 'شروع گردش کار' : 'پایان گردش کار'}
            </text>
          </g>)}
        </svg>
      </div>
      <div className="workflow-flow-detail" aria-live="polite">
        <strong><Info size={15} /> {label(active)}</strong>
        <p>{description(active)}</p>
      </div>
      <div className="workflow-flow-revisions">
        <strong><RotateCcw size={15} /> مسیر اصلاح در هر مرحله</strong>
        <p>درخواست اصلاح ← اجرای دوبارهٔ مرحلهٔ مسئول ← ادامهٔ مراحل بعدی</p>
        <small>تا {workflow.max_revision_attempts ?? 3} دور اصلاح؛ پس از رسیدن به سقف، تصمیم با انسان است. خطای اجرا: {workflow.auto_retry_failed_stages > 0 ? `تا ${workflow.auto_retry_failed_stages} تلاش مجدد خودکار، سپس رسیدگی انسانی` : 'رسیدگی انسانی'}. توقف تسک نیز در بازبینی انسانی ممکن است.</small>
      </div>
    </section>
  );
}
