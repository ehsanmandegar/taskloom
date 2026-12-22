import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Loader2, Square, Terminal, X } from 'lucide-react';
import { t, tf } from './i18n';
import { authHeaders } from './auth.js';
import './preparation_console.css';

const API = import.meta.env.VITE_API_URL || '';
const keyOf = (id, stage) => id + '/' + stage;

async function request(url, body, signal) {
  const response = await fetch(url, {
    signal, headers: authHeaders(body ? {'Content-Type':'application/json'} : {}),
    ...(body && { method:'POST', body:JSON.stringify(body) }),
  });
  const result = await response.json();
  if (!response.ok) throw Error(typeof result.detail === 'string' ? result.detail : response.statusText);
  return result;
}

// Keep preparation above the wizard steps so changing steps cannot cancel or hide a run.
export function usePreparation() {
  const [jobs, setJobs] = useState([]);
  const [expanded, setExpanded] = useState('');
  const pending = useRef(new Map());

  function track(id, stage, prepare) {
    const key = keyOf(id, stage);
    if (pending.current.has(key)) return pending.current.get(key);
    const job = {key, id, stage, pending:true};
    setJobs(old => [...old.filter(item => item.key !== key), job]);
    setExpanded(key);
    const finish = patch => setJobs(old => old.map(item => item === job ? {...job, pending:false, ...patch} : item));
    const operation = Promise.resolve().then(prepare).then(data => {
      finish({run:data.process, missing:data.install_missing, path:data.path});
      return data;
    }, error => {
      finish({error:error.message});
      throw error;
    }).finally(() => pending.current.delete(key));
    pending.current.set(key, operation);
    return operation;
  }

  return {
    track,
    busy: (id, stage) => jobs.some(job => job.key === keyOf(id, stage) && job.pending),
    panel: jobs.length ? <aside className="prep-console" aria-label={t('prep_console')}>
      {jobs.map(job => <Preparation key={job.key} job={job} open={expanded === job.key}
        toggle={() => setExpanded(expanded === job.key ? '' : job.key)}
        dismiss={() => setJobs(old => old.filter(item => item !== job))} />)}
    </aside> : null
  };
}

function Preparation({job, open, toggle, dismiss}) {
  const {id, stage, pending, path, missing} = job;
  const url = API + '/api/sdlc/projects/' + encodeURIComponent(id) + '/agents/' + encodeURIComponent(stage);
  const [latest, setLatest] = useState(null);
  const [error, setError] = useState('');
  const [disconnected, setDisconnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const output = useRef(null);
  const stick = useRef(true);
  const run = latest?.started_at && latest.started_at === job.run?.started_at ? latest : job.run;
  const running = run?.running;
  const installing = running && run.phase === 'install';
  const failed = !!job.error || missing || (!running && !!run?.exit_code && !run.stopped);
  const status = pending ? t('sdlc_preparing') : job.error ? t('prep_failed') :
    missing ? tf('sdlc_manual_install_missing', stage) : disconnected ? t('prep_disconnected') :
    installing ? t('prep_installing') : running ? t('prep_running') :
    run?.stopped ? t('sdlc_stopped') : run ? tf('sdlc_finished_named', run.exit_code) : t('sdlc_repo_ready');

  useEffect(() => {
    setError(''); setDisconnected(false); stick.current = true;
    if (!job.run?.started_at) return;
    const controller = new AbortController();
    const {signal} = controller;
    let timer;
    async function poll() {
      try {
        const next = await request(url + '/run', null, signal);
        if (signal.aborted) return;
        if (next.started_at !== job.run.started_at) {
          setLatest(prev => ({...(prev || job.run), running:false, interactive:false, stopped:true}));
          return;
        }
        setLatest(next);
        setDisconnected(false);
        if (!next.running && next.finished !== false) return;
      } catch {
        if (signal.aborted) return;
        setDisconnected(true);
      }
      timer = setTimeout(poll, 1200);
    }
    poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [job, url]);

  useEffect(() => {
    const el = output.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [run?.log, open]);

  async function act(action) {
    if (busy) return;
    setBusy(true); setError('');
    try {
      if (action === 'cmd') await request(url + '/workspace/open', {target:'cmd'});
      if (action === 'stop') setLatest(await request(url + '/run/stop?started_at=' + encodeURIComponent(run.started_at), {}));
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  return <section className="prep-job">
    <div className="prep-heading">
      <button type="button" onClick={toggle} aria-expanded={open}>
        {pending || installing ? <Loader2 className="prep-spin" size={16}/> : <Terminal size={16}/>}
        <bdi dir="ltr">{job.key}</bdi>
        <span role="status" className={failed || disconnected ? 'prep-error' : ''}>{status}</span>
        <ChevronDown size={16}/>
      </button>
      {!pending && <button type="button" onClick={dismiss} aria-label={t('close')}><X size={15}/></button>}
    </div>
    {open && <div className="prep-body">
      <pre ref={output} dir="ltr" tabIndex={0} aria-label={t('sdlc_log')}
        onScroll={e => {const el=e.currentTarget; stick.current=el.scrollHeight-el.scrollTop-el.clientHeight < 24;}}>
        {path && path + '\n'}{run?.command && '> ' + run.command + '\n'}
        {job.error || run?.log || status}
      </pre>
      {run?.interactive && <RunInput key={run.started_at} url={url} run={run} disabled={disconnected || busy}/>}
      {path && <div className="prep-actions">
        <button type="button" disabled={busy} onClick={() => act('cmd')}>{t('prep_open_cmd')}</button>
        {running && <button type="button" disabled={busy} onClick={() => act('stop')}><Square size={12}/>{t('prep_stop')}</button>}
      </div>}
      {error && <div role="alert" className="prep-error">{error}</div>}
    </div>}
  </section>;
}

export function RunInput({url, run, disabled = false}) {
  const [line, setLine] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function send() {
    if (busy || disabled) return;
    setBusy(true);
    setError('');
    try {
      await request(url + '/run/input', {started_at:run.started_at, line});
      setLine('');
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <>
    <div className="prep-entry" dir="ltr">
      <span>&gt;</span>
      <input value={line} onChange={e => setLine(e.target.value)} autoComplete="off" maxLength={1024}
        readOnly={busy} spellCheck={false} aria-label={t('prep_input')} placeholder={t('prep_input')}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault(); e.stopPropagation(); send();
          }
        }}/>
      <button type="button" disabled={busy || disabled} onClick={send}>{t('create_task_send')}</button>
    </div>
    {error && <div role="alert" className="prep-error">{error}</div>}
  </>;
}
