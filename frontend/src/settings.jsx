import React from 'react';
import {Keyboard, Moon, Sun, Languages, Palette} from 'lucide-react';
import {useTranslation} from './translation_context';
import {SectionLabel} from './ui_kit.jsx';
import {nextTheme} from './theme.js';
import {getAvailableLanguages} from './i18n';
import './settings.css';

export default function SettingsPage({theme, onToggleTheme, onLanguage, accentColor = 'orange', onAccent}) {
  const {t, language} = useTranslation();
  const languages = getAvailableLanguages();
  const ACCENTS = ['orange', 'red', 'blue', 'green', 'purple'];

  const shortcuts = [
    ['Ctrl K', t('shell_shortcut_search')],
    ['Ctrl B', t('shell_shortcut_sidebar')],
    ['Ctrl J', t('shell_shortcut_theme')],
  ];

  return <main className="tl-page-headless settings-page" aria-label={t('settings')}>
    <header className="tl-page-head">
      <div>
        <SectionLabel>{t('settings_kicker')}</SectionLabel>
        <h1>{t('settings')}</h1>
        <p>{t('settings_description')}</p>
      </div>
    </header>

    <div className="settings-grid">
      <section className="tl-panel settings-card" aria-label={t('settings_appearance')}>
        <header className="tl-panel-head"><h2>{t('settings_appearance')}</h2></header>
        <div className="settings-row">
          <span className="settings-row-icon" aria-hidden="true">{theme === 'dark' ? <Moon size={16}/> : <Sun size={16}/>}</span>
          <div className="settings-row-body">
            <strong>{t('settings_theme')}</strong>
            <small>{theme === 'dark' ? t('settings_theme_dark') : t('settings_theme_light')}</small>
          </div>
          <button type="button" className="tl-btn" onClick={onToggleTheme}>{t('settings_toggle_theme')}</button>
        </div>
        <div className="settings-row">
          <span className="settings-row-icon" aria-hidden="true"><Palette size={16}/></span>
          <div className="settings-row-body">
            <strong>{t('appearance_accent')}</strong>
            <small>{t('appearance_accent_hint')}</small>
          </div>
          <div className="tl-accent-swatches">
            {ACCENTS.map(color => <button key={color} type="button"
              className={`tl-accent-swatch ${accentColor === color ? 'active' : ''}`}
              style={{background: `var(--${color}-9)`}}
              onClick={() => onAccent && onAccent(color)}
              title={t(`theme_${color}`)} aria-label={t(`theme_${color}`)} aria-pressed={accentColor === color}/>)}
          </div>
        </div>
      </section>

      <section className="tl-panel settings-card" aria-label={t('settings_language')}>
        <header className="tl-panel-head"><h2>{t('settings_language')}</h2></header>
        <div className="settings-row">
          <span className="settings-row-icon" aria-hidden="true"><Languages size={16}/></span>
          <div className="settings-row-body">
            <strong>{t('settings_ui_language')}</strong>
            <small>{t('settings_language_hint')}</small>
          </div>
          <div className="settings-lang">
            {languages.map(item => <button key={item.code} type="button"
              className={`tl-btn ${language === item.code ? 'tl-btn-primary' : ''}`}
              onClick={() => onLanguage && onLanguage(item.code)}>{item.name}</button>)}
          </div>
        </div>
      </section>

      <section className="tl-panel settings-card" aria-label={t('shell_shortcuts')}>
        <header className="tl-panel-head"><h2>{t('shell_shortcuts')}</h2></header>
        <ul className="settings-shortcuts">
          {shortcuts.map(([key, label]) => <li key={key}>
            <span>{label}</span>
            <kbd className="tl-kbd">{key}</kbd>
          </li>)}
        </ul>
      </section>
    </div>
  </main>;
}
