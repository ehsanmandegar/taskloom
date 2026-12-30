import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, RefreshCw, X } from 'lucide-react';
import { useTranslation } from './translation_context';
import { taskDiscoveryApi } from './create_task.js';
import { AudioFile, micError } from './voice_device.jsx';

function release(job) {
  clearTimeout(job.timer);
  job.stream?.getTracks().forEach(track => track.stop());
  job.controller.abort();
  job.recognition?.abort();
}

export default function VoiceInput({ sessionId, disabled, onActive, onText }) {
  const { t, direction } = useTranslation();
  const [phase, setPhase] = useState('');
  const current = useRef(null);
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  useEffect(() => () => {
    const job = current.current;
    current.current = null;
    if (job) release(job);
  }, []);

  function finish(job, error = '', text = '') {
    if (current.current !== job) return;
    current.current = null;
    if (job) release(job);
    onActive(false);
    setPhase(error);
    if (text) onText(text);
  }

  function stop(job) {
    if (current.current !== job) return;
    clearTimeout(job.timer);
    setPhase('voice_processing');
    if (job.recognition) job.recognition.stop();
    else if (job.recorder?.state === 'recording') job.recorder.stop();
    job.stream?.getTracks().forEach(track => track.stop());
  }

  async function transcribe(job, audio) {
    setPhase('voice_processing');
    try {
      const text = await taskDiscoveryApi.transcribe(sessionId, audio, job.controller.signal);
      finish(job, text?.trim() ? '' : 'voice_empty', text?.trim());
    } catch (error) {
      finish(job, error.message.startsWith('voice_') ? error.message : 'voice_failed');
    }
  }

  async function begin(browser, file) {
    if (current.current || disabled) return;
    const job = {controller: new AbortController()};
    current.current = job;
    onActive(true);
    if (file) return transcribe(job, file);
    setPhase('voice_wait');
    try {
      if (browser) {
        const recognition = job.recognition = new Recognition();
        recognition.lang = direction === 'rtl' ? 'fa-IR' : 'en-US';
        recognition.continuous = true;
        let words = '';
        recognition.onstart = () => {
          if (current.current === job) setPhase('voice_recording');
        };
        recognition.onresult = event => {
          words = Array.from(event.results, result => result[0].transcript.trim()).join(' ').trim();
        };
        recognition.onerror = event => finish(job, event.error === 'not-allowed' ? 'voice_permission'
          : event.error === 'audio-capture' ? 'voice_device'
          : event.error === 'no-speech' ? 'voice_empty' : 'voice_failed');
        recognition.onend = () => finish(job, words ? '' : 'voice_empty', words);
        recognition.start();
      } else {
        if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return finish(job, 'voice_format');
        const stream = await navigator.mediaDevices.getUserMedia({audio: true});
        if (current.current !== job) return stream.getTracks().forEach(track => track.stop());
        job.stream = stream;
        const recorder = job.recorder = new MediaRecorder(stream);
        const chunks = [];
        recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
        recorder.onerror = () => finish(job, 'voice_failed');
        recorder.onstop = async () => {
          if (current.current !== job) return;
          clearTimeout(job.timer);
          stream.getTracks().forEach(track => track.stop());
          if (!chunks.length) return finish(job, 'voice_empty');
          const audio = new Blob(chunks, {type: recorder.mimeType || chunks[0].type});
          await transcribe(job, audio);
        };
        recorder.start();
        setPhase('voice_recording');
      }
      job.timer = setTimeout(() => stop(job), 120000);
    } catch (error) {
      finish(job, micError(error));
    }
  }

  const recording = phase === 'voice_recording';
  const waiting = phase === 'voice_wait' || phase === 'voice_processing';
  const label = t(recording ? 'voice_stop' : waiting ? phase : 'voice_start');
  return <>
    <button type="button" className={'voice-mic' + (recording ? ' recording' : '')}
      title={label} aria-label={label} disabled={disabled || waiting}
      onClick={() => recording ? stop(current.current) : setPhase(phase === 'voice_choice' ? '' : 'voice_choice')}>
      {recording ? <Square size={15} fill="currentColor"/> : waiting ? <RefreshCw size={17}/> : <Mic size={18}/>}
    </button>
    {phase && <div className="voice-panel">
      <span role="status">{t(phase)}</span>
      {!recording && !waiting && <AudioFile disabled={disabled} onFile={file => begin(false, file)}/>}
      {phase === 'voice_choice' && <>
        <button type="button" disabled={disabled} onClick={() => begin(false)}>AIFA</button>
        {Recognition && <button type="button" disabled={disabled} onClick={() => begin(true)}>{t('voice_browser')}</button>}
      </>}
      <button type="button" aria-label={t('cancel')} onClick={() => finish(current.current)}><X size={15}/></button>
    </div>}
  </>;
}
