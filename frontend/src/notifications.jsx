import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, BellOff, CheckCheck, ChevronLeft, ChevronRight, Trash2, X } from 'lucide-react';
import { useTranslation } from './translation_context';
import { authHeaders } from './auth.js';
import { StatusDot } from './ui_kit.jsx';
import './notifications.css';

const API = import.meta.env?.VITE_API_URL || '';
const PAGE_SIZE = 5;

function statusLabel(status) {
  const map = {
    failed: 'failed', blocked: 'blocked', human_review: 'human review',
    human_qa: 'human QA', pending_approval: 'waiting for approval',
  };
  return map[status] || status || '';
}

/**
 * Bell menu: DB-backed notifications, 5 per page, read/unread, dismiss, and a
 * click that opens the task the notification is about.
 */
export default function NotificationsBell({ onOpenTask }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ total: 0, unread: 0, page: 1, pageSize: PAGE_SIZE, hasMore: false });
  const [page, setPage] = useState(1);
  const [state, setState] = useState('idle');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const alive = useRef(true);

  const load = useCallback(async (nextPage = page) => {
    try {
      const res = await fetch(`${API}/api/notifications?page=${nextPage}&page_size=${PAGE_SIZE}`, { headers: authHeaders() });
      if (!res.ok) throw new Error('bad status');
      const data = await res.json();
      if (!alive.current) return;
      setItems(Array.isArray(data.items) ? data.items : []);
      setMeta({ total: data.total || 0, unread: data.unread || 0, page: data.page || nextPage,
        pageSize: data.pageSize || PAGE_SIZE, hasMore: Boolean(data.hasMore) });
      setState('ready');
    } catch {
      if (alive.current) setState('error');
    }
  }, [page]);

  useEffect(() => {
    alive.current = true;
    if (!open) return undefined;
    load(page);
    const timer = window.setInterval(() => load(page), 20000);
    return () => { alive.current = false; window.clearInterval(timer); };
  }, [open, page, load]);

  useEffect(() => {
    function onKey(event) { if (event.key === 'Escape') setOpen(false); }
    if (!open) return undefined;
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const visible = useMemo(() => (unreadOnly ? items.filter(item => !item.read) : items), [items, unreadOnly]);
  const pages = Math.max(1, Math.ceil(meta.total / PAGE_SIZE));

  async function act(path, method = 'POST') {
    const res = await fetch(`${API}${path}`, { method, headers: authHeaders() });
    return res.ok;
  }

  async function markRead(notification) {
    if (!notification.read && await act(`/api/notifications/${notification.id}/read`)) {
      setItems(current => current.map(item => item.id === notification.id ? { ...item, read: true } : item));
      setMeta(current => ({ ...current, unread: Math.max(0, current.unread - 1) }));
    }
    setOpen(false);
    onOpenTask?.(notification);
  }

  async function dismiss(notification) {
    if (await act(`/api/notifications/${notification.id}`, 'DELETE')) {
      setItems(current => current.filter(item => item.id !== notification.id));
      setMeta(current => ({ ...current, total: Math.max(0, current.total - 1),
        unread: Math.max(0, current.unread - (notification.read ? 0 : 1)) }));
    }
  }

  async function markAll() {
    if (await act('/api/notifications/read-all')) {
      setItems(current => current.map(item => ({ ...item, read: true })));
      setMeta(current => ({ ...current, unread: 0 }));
    }
  }

  async function clearAll() {
    if (await act('/api/notifications', 'DELETE')) {
      setItems([]);
      setMeta({ total: 0, unread: 0, page: 1, pageSize: PAGE_SIZE, hasMore: false });
      setPage(1);
    }
  }

  const rows = visible.length ? visible.map(item => (
    <div key={item.id} className={`tl-notice ${item.read ? 'is-read' : 'is-unread'}`} data-kind={item.kind}>
      <button type="button" className="tl-notice-main" onClick={() => markRead(item)}>
        <StatusDot tone={item.tone} pulse={!item.read && item.tone === 'warning'} />
        <span className="tl-notice-body">
          <strong dir="auto">{item.title}</strong>
          <small dir="auto">{statusLabel(item.body)}{item.stage ? ` · ${item.stage}` : ''}</small>
        </span>
        {!item.read && <span className="tl-notice-unread-dot" aria-label={t('shell_notifications_unread')} />}
      </button>
      <div className="tl-notice-actions">
        {!item.read && (
          <button type="button" className="tl-notice-act" title={t('shell_notifications_mark_read')}
            aria-label={t('shell_notifications_mark_read')}
            onClick={() => act(`/api/notifications/${item.id}/read`).then(ok => ok && setItems(current =>
              current.map(row => row.id === item.id ? { ...row, read: true } : row)))}>
            <CheckCheck size={14} />
          </button>
        )}
        <button type="button" className="tl-notice-act" title={t('shell_notifications_delete_one')}
          aria-label={t('shell_notifications_delete_one')} onClick={() => dismiss(item)}>
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  )) : (
    <div className="tl-popover-empty">
      {state === 'error' ? t('shell_notifications_error') : t('shell_notifications_empty')}
    </div>
  );

  return <div className="tl-popover-wrap">
    <button type="button" className="tl-icon-btn" aria-label={t('shell_notifications')}
      aria-expanded={open} onClick={() => setOpen(value => !value)}>
      <Bell size={16} />
      {meta.unread > 0 && <span className="tl-count-badge" aria-label={`${meta.unread}`}>{meta.unread > 99 ? '99+' : meta.unread}</span>}
    </button>
    {open && <>
      <div className="tl-popover-backdrop" onClick={() => setOpen(false)} />
      <div className="tl-popover tl-notifications" role="dialog" aria-label={t('shell_notifications')}>
        <div className="tl-popover-head">
          <span>{t('shell_notifications')}</span>
          <button type="button" className="tl-icon-btn" onClick={() => setOpen(false)}
            aria-label={t('dialog_cancel_button')}><X size={14} /></button>
        </div>
        <div className="tl-notice-tools">
          <button type="button" className={`tl-notice-tool ${unreadOnly ? 'active' : ''}`}
            aria-pressed={unreadOnly} onClick={() => setUnreadOnly(value => !value)}>
            <BellOff size={13} />{t('shell_notifications_unread_only')}
          </button>
          <button type="button" className="tl-notice-tool" onClick={markAll} disabled={!meta.unread}>
            <CheckCheck size={13} />{t('shell_notifications_mark_all_read')}
          </button>
          <button type="button" className="tl-notice-tool" onClick={clearAll} disabled={!meta.total}>
            <Trash2 size={13} />{t('shell_notifications_delete_all')}
          </button>
        </div>
        <div className="tl-popover-list">{rows}</div>
        {pages > 1 && <div className="tl-notice-pager">
          <button type="button" className="tl-notice-page-btn" disabled={page <= 1}
            aria-label={t('shell_notifications_prev')} onClick={() => setPage(value => Math.max(1, value - 1))}>
            <ChevronRight size={14} />
          </button>
          <span className="tl-notice-page-label">{t('shell_notifications_page_of').replace('{page}', page).replace('{pages}', pages)}</span>
          <button type="button" className="tl-notice-page-btn" disabled={!meta.hasMore}
            aria-label={t('shell_notifications_next')} onClick={() => setPage(value => value + 1)}>
            <ChevronLeft size={14} />
          </button>
        </div>}
      </div>
    </>}
  </div>;
}
