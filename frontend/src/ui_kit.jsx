import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {CheckCircle2, XCircle, Info, AlertTriangle} from 'lucide-react';
import './design_tokens.css';

/* ------------------------------------------------------------------ tones */

const TONE_ALIASES = {
  success: 'success', done: 'success', passed: 'success', ok: 'success', completed: 'success',
  warning: 'warning', pending: 'warning', queued: 'warning', waiting: 'warning', review: 'warning',
  danger: 'danger', error: 'danger', failed: 'danger', blocked: 'danger', stopped: 'danger',
  info: 'info', active: 'info', running: 'info', progress: 'info',
  brand: 'brand',
  idle: 'idle', neutral: 'idle', unknown: 'idle',
};

export function toneForStatus(status) {
  const key = String(status || '').toLowerCase();
  return TONE_ALIASES[key] || 'idle';
}

/* --------------------------------------------------------------- StatusDot */

/** Small coloured presence dot. `pulse` adds a gentle ring for live states. */
export function StatusDot({tone = 'idle', pulse = false, label, className = ''}) {
  return <span
    className={`tl-status-dot tl-tone-${toneForStatus(tone)} ${pulse ? 'is-pulse' : ''} ${className}`.trim()}
    role={label ? 'img' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : true}
  />;
}

/* ------------------------------------------------------------------- Badge */

/** Compact status/label chip in one of five tones. */
export function Badge({tone = 'idle', children, dot = false, className = '', ...rest}) {
  const resolved = toneForStatus(tone);
  return <span className={`tl-badge tl-tone-${resolved} ${className}`.trim()} {...rest}>
    {dot && <span className="tl-badge-dot" aria-hidden="true" />}
    {children}
  </span>;
}

/* ------------------------------------------------------------- SectionLabel */

/** Uppercase group label used in the sidebar and page headers. */
export function SectionLabel({children, className = ''}) {
  return <span className={`tl-section-label ${className}`.trim()}>{children}</span>;
}

/* ---------------------------------------------------------------------- Kbd */

export function Kbd({children}) {
  return <kbd className="tl-kbd">{children}</kbd>;
}

/* ------------------------------------------------------------------ Tooltip */

/** CSS-only tooltip: wraps a single interactive child. */
export function Tooltip({label, side = 'bottom', children}) {
  if (!label) return children;
  return <span className={`tl-tooltip tl-tooltip-${side}`} data-tooltip={label}>{children}</span>;
}

/* -------------------------------------------------------------------- Toast */

const ToastContext = createContext({push: () => {}});

export function useToast() {
  return useContext(ToastContext);
}

let toastSeq = 0;

/**
 * Toast host — mount once inside the Theme root.
 * `toast.success(msg)`, `toast.error(msg)`, `toast.info(msg)`, `toast.warning(msg)`.
 */
export function ToastProvider({children}) {
  const [items, setItems] = useState([]);

  const dismiss = useCallback(id => {
    setItems(current => current.filter(item => item.id !== id));
  }, []);

  const push = useCallback((message, tone = 'info', {timeout = 3600} = {}) => {
    const id = ++toastSeq;
    setItems(current => [...current.slice(-3), {id, message, tone}]);
    if (timeout > 0) window.setTimeout(() => dismiss(id), timeout);
    return id;
  }, [dismiss]);

  const toast = useMemo(() => ({
    push,
    success: (message, options) => push(message, 'success', options),
    error: (message, options) => push(message, 'danger', {...options, timeout: options?.timeout ?? 5200}),
    warning: (message, options) => push(message, 'warning', options),
    info: (message, options) => push(message, 'info', options),
  }), [push]);

  const IconFor = {success: CheckCircle2, danger: XCircle, warning: AlertTriangle, info: Info};

  return <ToastContext.Provider value={toast}>
    {children}
    <div className="tl-toast-region" role="region" aria-live="polite" aria-label="Notifications">
      {items.map(item => {
        const Icon = IconFor[item.tone] || Info;
        return <div key={item.id} className={`tl-toast tl-tone-${item.tone}`} role="status">
          <Icon size={16} aria-hidden="true" />
          <span className="tl-toast-message">{item.message}</span>
          <button type="button" className="tl-toast-close" onClick={() => dismiss(item.id)} aria-label="Dismiss">×</button>
        </div>;
      })}
    </div>
  </ToastContext.Provider>;
}

/* ------------------------------------------------------------- Micro-interaction */

export function useEscape(handler, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = event => { if (event.key === 'Escape') handler(event); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handler, enabled]);
}

/** Focuses the first focusable element in a container when it opens. */
export function useAutofocus(ref, enabled = true) {
  useEffect(() => {
    if (!enabled || !ref.current) return;
    const target = ref.current.querySelector('input:not([type=hidden]), textarea, [tabindex]');
    if (target) target.focus();
  }, [enabled, ref]);
}

export default {StatusDot, Badge, SectionLabel, Kbd, Tooltip, ToastProvider, useToast, toneForStatus};
