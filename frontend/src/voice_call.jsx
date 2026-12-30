import React, { useEffect, useRef, useState } from 'react';
import { Phone, PhoneOff, Send, Volume2, Mic, X } from 'lucide-react';
import { useTranslation } from './translation_context';
import { taskDiscoveryApi } from './create_task.js';
import { AudioFile, micError } from './voice_device.jsx';

function* sections(reply) {
  let text = reply.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*#`]+/g, '').trim();
  while (text) {
    let end = Math.min(350, text.length);
    if (text.length > end) {
      const prefix = text.slice(0, end);
      const boundary = Math.max(...['.', '؟', '?', '!', '\n'].map(c => prefix.lastIndexOf(c)));
      end = boundary > 70 ? boundary + 1 : prefix.lastIndexOf(' ') > 0 ? prefix.lastIndexOf(' ') : end;
    }
    yield text.slice(0, end);
    text = text.slice(end).trim();
  }
}

function releaseMic(call) {
  clearInterval(call.timer);
  call.input?.disconnect();
  call.stream?.getTracks().forEach(track => track.stop());
  call.stream = null;
}

function dispose(call) {
  if (!call) return;
  call.controller.abort();
  releaseMic(call);
  call.player?.stop();
  call.context?.close();
}

export default function VoiceCall({ sessionId, disabled, onActive, onSend }) {
  const { t } = useTranslation();
  const current = useRef(null);
  const [phase, setPhase] = useState('');
  const [error, setError] = useState('');

  useEffect(() => () => {
    const call = current.current;
    current.current = null;
    dispose(call);
  }, []);

  function end(call, message = '') {
    if (current.current !== call) return;
    current.current = null;
    dispose(call);
    setPhase('');
    setError(message);
    onActive(false);
  }

  async function answer(call, audio) {
    const { signal } = call.controller;
    let fallback = 'voice_failed';
    try {
      setPhase('voice_processing');
      const text = (await taskDiscoveryApi.transcribe(sessionId, audio, signal))?.trim();
      if (signal.aborted) return;
      if (!text) return end(call, 'voice_empty');
      setPhase('create_task_analyst_thinking');
      const reply = await onSend(text);
      if (signal.aborted) return;
      if (reply == null) return end(call);
      fallback = 'voice_playback';
      if (!reply.trim()) return end(call, fallback);
      for (const section of sections(reply)) {
        setPhase('voice_synth');
        const bytes = await taskDiscoveryApi.speak(sessionId, section, signal);
        if (signal.aborted) return;
        const buffer = await call.context.decodeAudioData(bytes);
        if (signal.aborted) return;
        const player = call.player = call.context.createBufferSource();
        player.buffer = buffer;
        player.connect(call.context.destination);
        setPhase('voice_speaking');
        await new Promise(resolve => {
          player.onended = resolve;
          player.start();
        });
        if (signal.aborted) return;
        call.player = null;
      }
      if (call.fileOnly) end(call);
      else await listen(call);
    } catch (err) {
      end(call, err.message?.startsWith('voice_') ? err.message : fallback);
    }
  }

  function submit(call) {
    if (call.recorder?.state !== 'recording') return;
    setPhase('voice_processing');
    call.recorder.stop();
    releaseMic(call);
  }

  async function listen(call) {
    setPhase('voice_wait');
    try {
      await call.context.resume();
      if (call.controller.signal.aborted) return;
      const stream = await navigator.mediaDevices.getUserMedia({audio: {
        echoCancellation: true, noiseSuppression: true, autoGainControl: true,
      }});
      if (current.current !== call) return stream.getTracks().forEach(track => track.stop());
      call.stream = stream;
      const input = call.input = call.context.createMediaStreamSource(stream);
      const analyser = call.context.createAnalyser();
      analyser.fftSize = 2048;
      input.connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      const recorder = call.recorder = new MediaRecorder(stream);
      const chunks = [];
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder.onerror = () => end(call, 'voice_failed');
      recorder.onstop = () => {
        if (current.current !== call) return;
        releaseMic(call);
        if (!chunks.length) return end(call, 'voice_empty');
        answer(call, new Blob(chunks, {type: recorder.mimeType || chunks[0].type}));
      };
      recorder.start();
      setPhase('voice_recording');
      const start = Date.now();
      let voiced = 0, lastSound = 0;
      call.timer = setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((sum, x) => sum + x*x, 0) / samples.length);
        const now = Date.now();
        if (rms > 0.018) {
          voiced++;
          lastSound = now;
        }
        if (voiced >= 3 && (now - lastSound >= 1500 || now - start >= 120000)) submit(call);
        else if (voiced < 3 && now - start >= 30000) end(call, 'voice_empty');
      }, 100);
    } catch (err) {
      end(call, micError(err));
    }
  }

  function start(file) {
    if (current.current || disabled) return;
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context || (!file && (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder))) return setError('voice_format');
    const call = current.current = { controller: new AbortController(), fileOnly: !!file };
    setError('');
    onActive(true);
    try {
      call.context = new Context();
      if (file) {
        call.context.resume().then(() => {
          if (current.current === call) answer(call, file);
        }).catch(() => end(call, 'voice_playback'));
      } else listen(call);
    } catch {
      end(call, 'voice_format');
    }
  }

  const recording = phase === 'voice_recording';
  return <>
    {!phase && <button type="button" className="voice-mic" onClick={() => start()} disabled={disabled}
      title={t('voice_call')} aria-label={t('voice_call')}><Phone size={17}/></button>}
    {phase && <div className="voice-panel voice-call">
      {recording ? <Mic size={17}/> : <Volume2 size={17}/>}
      <span role="status">{t(phase)} {recording && t('voice_auto')}</span>
      {recording && <button type="button" onClick={() => submit(current.current)}><Send size={14}/>{t('voice_now')}</button>}
      <button type="button" className="hangup" onClick={() => end(current.current)}><PhoneOff size={15}/>{t('voice_end')}</button>
    </div>}
    {error && <div className="voice-panel"><span role="alert">{t(error)}</span>
      {['voice_device', 'voice_missing', 'voice_permission', 'voice_format'].includes(error) &&
        <AudioFile send disabled={disabled} onFile={start}/>}
      <button type="button" aria-label={t('close')} onClick={() => setError('')}><X size={15}/></button>
    </div>}
  </>;
}
