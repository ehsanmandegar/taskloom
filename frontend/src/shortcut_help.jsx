import React, {useEffect} from 'react';
import {Keyboard, X} from 'lucide-react';
import {useTranslation} from './translation_context';
import './shortcut_help.css';

export default function ShortcutHelp({open, onClose}) {
  const {t} = useTranslation();
  useEffect(() => {
    if (!open) return;
    const onKey = e => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  const rows = [
    ['Ctrl K', t('shell_shortcut_search')],
    ['Ctrl B', t('shell_shortcut_sidebar')],
    ['Ctrl J', t('shell_shortcut_theme')],
    ['?', t('shell_shortcuts')],
  ];
  return <div className="sh-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose?.(); }}>
    <div className="sh-dialog" role="dialog" aria-modal="true" aria-label={t('shell_shortcuts')}>
      <header className="sh-head">
        <span className="sh-title"><Keyboard size={16} aria-hidden="true" />{t('shell_shortcuts')}</span>
        <button type="button" className="tl-icon-btn" onClick={onClose} aria-label={t('dialog_cancel_button')}><X size={14} /></button>
      </header>
      <ul className="sh-list">
        {rows.map(([key, label]) => <li key={key}><span>{label}</span><kbd className="tl-kbd">{key}</kbd></li>)}
      </ul>
    </div>
  </div>;
}
