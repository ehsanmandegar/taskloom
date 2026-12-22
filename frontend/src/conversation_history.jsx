import Skeleton from './skeleton.jsx';
import {useLive} from './use_live.jsx';
import React, {useEffect, useId, useState} from 'react';
import {Search, Star} from 'lucide-react';
import {authJson} from './auth.js';
import {t} from './i18n';
import './conversation_history.css';

const endpoint = '/api/conversation-preferences';
const normalize = text => String(text || '').toLocaleLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').trim();

export default function ConversationHistory({active, task, sessions, busy, onSelect}) {
  const listId = useId();
  const [prefs, setPrefs] = useState({});
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('');
  const [category, setCategory] = useState('');
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const selected = prefs[task?.id];
  const savedCategory = selected?.category || '';

  useEffect(() => {
    if (!active) return;
    let live = true;
    setReady(false);
    setError('');
    authJson(endpoint).then(data => {
      if (live) { setPrefs(data); setReady(true); }
    }).catch(() => { if (live) setError(t('history_load_error')); });
    return () => { live = false; };
  }, [active]);
  useLive('preferences', async (_, current) => {
    const data = await authJson(endpoint);
    if (current()) { setPrefs(data); setReady(true); }
  }, active);
  useEffect(() => { setCategory(savedCategory); }, [task?.id, savedCategory]);

  const categories = [...new Set(sessions.map(s => prefs[s.id]?.category).filter(Boolean))].sort();
  const needle = normalize(search);
  const matches = sessions.filter(item => {
    const pref = prefs[item.id];
    if (group === 'star' && !pref?.favorite) return false;
    if (group === 'shared' && !item.shared_team_id) return false;
    if (group.startsWith('cat:') && group.slice(4) !== pref?.category) return false;
    if (!needle) return true;
    return [item.session_name, item.task_id, item.branch, pref?.category].some(x => normalize(x).includes(needle))
      || item.messages?.some(msg => normalize(msg.content).includes(needle));
  });
  const selectedHidden = task && !matches.some(s => s.id === task.id);
  async function save(values) {
    const id = task.id;
    setSaving(true);
    setError('');
    try {
      const row = await authJson(endpoint + '/' + encodeURIComponent(id), {
        method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(values),
      });
      setPrefs(current => ({...current, [id]: row}));
      setGroup('');
    } catch { setError(t('history_save_error')); }
    finally { setSaving(false); }
  }

  return <div className="conversation-history">
    <label className="session-picker">{t('main_recent_conversations')}
      {active && !ready && !error ? <Skeleton variant="field" /> : <select aria-label={t('main_recent_conversations')} value={task?.id || ''} disabled={busy || saving}
        onChange={event => onSelect(event.target.value)}>
        <option value="">{t('main_new_session_ellipsis')}</option>
        {selectedHidden && <option hidden value={task.id}>{task.session_name || task.task_id}</option>}
        {matches.map(item => <option key={item.id} value={item.id}>
          {prefs[item.id]?.favorite ? '★ ' : ''}{item.session_name || item.task_id} — {item.step}
        </option>)}
      </select>}
    </label>
    <details>
      <summary><Search size={14}/>{t('history_tools')}{group || search ? ' (' + matches.length + ')' : ''}</summary>
      <div className="history-fields">
        <input type="search" aria-label={t('history_search')} placeholder={t('history_search')}
          value={search} onChange={e => setSearch(e.target.value)}/>
        <select aria-label={t('history_filter')} value={group} onChange={e => setGroup(e.target.value)}>
          <option value="">{t('history_all')}</option>
          <option value="star">{t('history_favorites')}</option>
          <option value="shared">{t('history_shared')}</option>
          {categories.map(name => <option key={name} value={'cat:' + name}>{name}</option>)}
        </select>
      </div>
      {!matches.length && <small role="status">{t('history_empty')}</small>}
      {task && <div className="history-fields">
        <button type="button" disabled={!ready || saving || busy} aria-label={t('history_favorites')}
          aria-pressed={!!selected?.favorite} onClick={() => save({category: savedCategory, favorite: !selected?.favorite})}>
          <Star size={16} fill={selected?.favorite ? 'currentColor' : 'none'}/>
        </button>
        <input maxLength={60} list={listId} disabled={!ready || saving} value={category}
          placeholder={t('history_category')} aria-label={t('history_category')} onChange={e => setCategory(e.target.value)}/>
        <datalist id={listId}>{categories.map(name => <option key={name} value={name}/>)}</datalist>
        <button type="button" disabled={!ready || saving || busy || category.trim() === savedCategory}
          onClick={() => save({category: category.trim(), favorite: !!selected?.favorite})}>{t('save')}</button>
      </div>}
    </details>
    {error && <small role="alert">{error}</small>}
  </div>;
}
