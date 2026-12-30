import React, { useRef } from 'react';
import { useTranslation } from './translation_context';

export function micError(error) {
  switch (error.name) {
    case 'NotAllowedError':
    case 'SecurityError': return 'voice_permission';
    case 'NotFoundError':
    case 'OverconstrainedError': return 'voice_missing';
    case 'NotReadableError':
    case 'AbortError':
    case 'TrackStartError': return 'voice_device';
    default: return 'voice_format';
  }
}

export function AudioFile({ onFile, disabled, send = false }) {
  const { t } = useTranslation();
  const input = useRef(null);
  return <>
    <input ref={input} hidden type="file" accept=".wav,.mp3,.ogg,.webm,.m4a,.mp4"
      onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) onFile(file);
      }} />
    <button type="button" disabled={disabled} onClick={() => input.current.click()}>
      {t(send ? 'voice_send_file' : 'voice_file')}
    </button>
  </>;
}
