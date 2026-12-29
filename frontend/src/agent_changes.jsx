import React, {useEffect, useState} from 'react';
import {ArrowLeft, ArrowRight, ChevronsUpDown, Columns, FileCode, FileMinus, FilePlus, GitCompare, Rows, X} from 'lucide-react';
import {authHeaders} from './auth.js';
import {getDirection, t, tf} from './i18n';
import {ModalShell} from './ui.jsx';
import './agent_changes.css';

const API = import.meta.env.VITE_API_URL || '';
const icons = {created: FilePlus, modified: FileCode, deleted: FileMinus};

function Kind({kind}) {
  const Icon = icons[kind] || FileCode;
  return <span className="ad-kind" data-kind={kind} dir={getDirection()}>
    <Icon size={14}/>{t('agent_diff_' + kind)}
  </span>;
}

export default function AgentChanges({taskId, stage, changes}) {
  const [index, setIndex] = useState(null);
  const [split, setSplit] = useState(() => window.innerWidth > 680);
  const selected = changes[index];
  return <div className="sdlc-agent-changes">
    <small>{t('sdlc_changes_count')}{changes.length})</small>
    <ul>
      {changes.map((change, i) => <li key={i}>
        <button type="button" className="ad-link" dir="ltr" aria-haspopup="dialog" onClick={() => setIndex(i)}>
          <GitCompare size={15}/><code>{change.file}</code><Kind kind={change.kind}/>
        </button>
        {change.description && <div className="sdlc-change-desc" dir="auto">{change.description}</div>}
      </li>)}
    </ul>
    {selected && <ModalShell label={t('agent_diff_title')} onClose={() => setIndex(null)}>
      <section className="ad-dialog">
        <header className="ad-head">
          <GitCompare size={19}/>
          <strong>{t('agent_diff_title')}</strong>
          <div className="ad-files" dir="ltr">
            <button type="button" title={t('agent_diff_prev')} aria-label={t('agent_diff_prev')}
              disabled={!index} onClick={() => setIndex(index - 1)}><ArrowLeft size={16}/></button>
            <span>{index + 1} / {changes.length}</span>
            <button type="button" title={t('agent_diff_next')} aria-label={t('agent_diff_next')}
              disabled={index === changes.length - 1} onClick={() => setIndex(index + 1)}><ArrowRight size={16}/></button>
          </div>
          <button type="button" aria-label={t('close')} onClick={() => setIndex(null)}><X size={19}/></button>
        </header>
        <Comparison key={index + selected.file} change={selected} split={split} setSplit={setSplit}
          url={API + '/api/sdlc/tasks/' + encodeURIComponent(taskId) + '/results/' + encodeURIComponent(stage) + '/changes/' + index}/>
      </section>
    </ModalShell>}
  </div>;
}

function Comparison({url, change, split, setSplit}) {
  const [data, setData] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(url, {headers: authHeaders(), signal: controller.signal});
        if (!response.ok) throw new Error();
        const value = await response.json();
        if (!value.reason && (value.file !== change.file || value.kind !== change.kind)) throw new Error();
        if (!controller.signal.aborted) setData(value);
      } catch {
        if (!controller.signal.aborted) setData({reason:'error'});
      }
    }
    load();
    return () => controller.abort();
  }, [url, change.file, change.kind, retry]);
  const ready = data && !data.reason;
  return <>
    <div className="ad-toolbar" dir="ltr">
      <Kind kind={change.kind}/><code title={change.file}>{change.file}</code>
      {ready && <div className="ad-modes">
        <button type="button" aria-pressed={split} onClick={() => setSplit(true)}><Columns size={15}/>{t('agent_diff_split')}</button>
        <button type="button" aria-pressed={!split} onClick={() => setSplit(false)}><Rows size={15}/>{t('agent_diff_unified')}</button>
      </div>}
    </div>
    {!ready ? <div className="ad-message" role="status">
      {data ? t('agent_diff_' + data.reason) : t('loading')}
      {data?.reason === 'error' && <button type="button" onClick={() => {setData(null); setRetry(retry + 1);}}>{t('retry')}</button>}
    </div> : <>
      {data.source === 'git' && <div className="ad-note">{t('agent_diff_git')}</div>}
      <DiffLines data={data} split={split}/>
    </>}
  </>;
}

// Mark the differing middle of a replacement, preserving whitespace and Unicode code points.
function highlight(line, peer) {
  if (!line || !peer || line === peer || line.length + peer.length > 2000) return line;
  const a = Array.from(line), b = Array.from(peer);
  let start = 0, end = a.length, other = b.length;
  while (start < end && a[start] === b[start]) start++;
  while (end > start && other > start && a[end - 1] === b[other - 1]) { end--; other--; }
  return <>{a.slice(0, start).join('')}<mark>{a.slice(start, end).join('')}</mark>{a.slice(end).join('')}</>;
}

function Cell({line, peer, number, second, tone = ''}) {
  const text = line?.replace(/\n$/, '');
  return <div className={'ad-cell ' + (line == null ? 'blank' : tone)}>
    <span className="ad-num">{number}</span>
    {second !== undefined && <span className="ad-num">{second}</span>}
    <span className="ad-sign">{tone === 'add' ? '+' : tone === 'del' ? '−' : ''}</span>
    <code>{highlight(text, peer?.replace(/\n$/, ''))}
      {line != null && !line.endsWith('\n') && <span className="ad-eof" title={t('agent_diff_eof')}>↵̸</span>}
    </code>
  </div>;
}

function DiffLines({data, split}) {
  const {before, after, blocks, kind} = data;
  const [expanded, setExpanded] = useState([]);
  let plus = 0, minus = 0;
  const rows = [];
  blocks.forEach(([op, a, endA, b, endB], block) => {
    const equal = op === 'equal';
    if (!equal) { minus += endA - a; plus += endB - b; }
    if (!split && !equal) {
      for (let i = a; i < endA; i++) rows.push(<Cell key={'a'+i} number={i+1} second="" line={before[i]} tone="del"
        peer={b+i-a < endB ? after[b+i-a] : null}/>);
      for (let j = b; j < endB; j++) rows.push(<Cell key={'b'+j} number="" second={j+1} line={after[j]} tone="add"
        peer={a+j-b < endA ? before[a+j-b] : null}/>);
      return;
    }
    const length = Math.max(endA - a, endB - b);
    const start = block === 0 ? 0 : 3;
    const stop = block === blocks.length - 1 ? length : length - 3;
    for (let k = 0; k < length; k++) {
      if (equal && k === start && stop - start > 3 && !expanded.includes(block) && blocks.length > 1) {
        rows.push(<button type="button" className="ad-fold" dir={getDirection()} key={'f'+block}
          onClick={() => setExpanded([...expanded, block])}>
          <ChevronsUpDown size={14}/>{tf('agent_diff_expand', stop - start)}
        </button>);
        k = stop - 1;
        continue;
      }
      const i = a + k, j = b + k;
      const left = i < endA ? before[i] : null, right = j < endB ? after[j] : null;
      rows.push(split ? <div className="ad-row" key={block+'-'+k}>
        <Cell number={i < endA ? i+1 : ''} line={left} peer={right} tone={!equal && left != null ? 'del' : ''}/>
        <Cell number={j < endB ? j+1 : ''} line={right} peer={left} tone={!equal && right != null ? 'add' : ''}/>
      </div> : <Cell key={'e'+i} number={i+1} second={j+1} line={left}/>);
    }
  });
  return <>
    <div className="ad-captions" dir="ltr">
      <div>{t('agent_diff_before')} <b>−{minus}</b>{kind === 'created' && <small>{t('agent_diff_missing')}</small>}</div>
      <div>{t('agent_diff_after')} <b>+{plus}</b>{kind === 'deleted' && <small>{t('agent_diff_missing')}</small>}</div>
    </div>
    {!plus && !minus && <div className="ad-note">{t(kind === 'modified' ? 'agent_diff_same' : 'agent_diff_empty')}</div>}
    <div className="ad-lines" dir="ltr" tabIndex={0}>{rows}</div>
  </>;
}
