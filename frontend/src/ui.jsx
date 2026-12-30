import React, {useEffect, useId, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import * as Dialog from '@radix-ui/react-dialog';
import {AlertDialog, Button, TextField} from '@radix-ui/themes';
import {Info} from 'lucide-react';
import { t, getDirection } from './i18n';

// Radix portals must render inside the Theme root, otherwise the design tokens (colours, radius) do not apply.
const themeRoot = () => (typeof document === 'undefined' ? undefined : document.querySelector('.radix-themes') || undefined);

/**
 * Accessible modal: focus is trapped and restored, Esc and outside-click close it, the page behind does not scroll,
 * and screen readers get a dialog with a label. The visual frame is whatever single element is passed as children.
 */
export function ModalShell({onClose, label, children}) {
  return (
    <Dialog.Root open onOpenChange={open => { if (!open) onClose(); }}>
      <Dialog.Portal container={themeRoot()}>
        <Dialog.Overlay className="sdlc-modal-overlay">
          <Dialog.Title className="sr-only">{label}</Dialog.Title>
          <Dialog.Description className="sr-only">{label}</Dialog.Description>
          <Dialog.Content asChild dir={getDirection()} onOpenAutoFocus={event => {
            // focus the first field when there is one, otherwise the dialog itself
            const field = event.currentTarget.querySelector(':is(input:not([type=hidden]),textarea,select):enabled:not([data-state="inactive"] *)');
            if (field) { event.preventDefault(); field.focus(); }
          }}>
            {children}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

// ------------------------------------------------------------------------- confirm / prompt (promise based)
let request = null;
let handler = null;

function ask(options) {
  return new Promise(resolve => {
    const entry = {...options, resolve};
    if (handler) handler(entry); else request = entry;  // before the host mounted: it picks the request up
  });
}

/** `if (!await confirmDialog('Delete?', {danger: true})) return;` — replaces window.confirm. */
export const confirmDialog = (message, {title = t('dialog_confirm_title'), confirmText = t('dialog_confirm_button'), cancelText = t('dialog_cancel_button'), danger = false} = {}) =>
  ask({kind: 'confirm', message, title, confirmText, cancelText, danger});

/** `const name = await promptDialog('Name?', 'default')` — replaces window.prompt; null when cancelled. */
export const promptDialog = (message, value = '', {title = t('dialog_input_title'), confirmText = t('dialog_submit_button'), cancelText = t('dialog_cancel_button')} = {}) =>
  ask({kind: 'prompt', message, value, title, confirmText, cancelText});

/** Mount once inside <Theme>. */
export function DialogHost() {
  const [current, setCurrent] = useState(null);
  const [text, setText] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    handler = entry => { setText(entry.value || ''); setCurrent(entry); };
    if (request) { handler(request); request = null; }
    return () => { handler = null; };
  }, []);

  function finish(result) {
    const entry = current;
    setCurrent(null);
    if (entry) entry.resolve(result);
  }

  const prompt = current?.kind === 'prompt';
  return (
    <AlertDialog.Root open={!!current} onOpenChange={open => { if (!open) finish(prompt ? null : false); }}>
      <AlertDialog.Content maxWidth="440px" dir={getDirection()} onOpenAutoFocus={event => { if (prompt && inputRef.current) { event.preventDefault(); inputRef.current.focus(); inputRef.current.select(); } }}>
        <AlertDialog.Title>{current?.title}</AlertDialog.Title>
        <AlertDialog.Description size="2" style={{whiteSpace: 'pre-line'}}>{current?.message}</AlertDialog.Description>
        {prompt && (
          <TextField.Root mt="3" ref={inputRef} value={text} onChange={event => setText(event.target.value)}
            onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); finish(text); } }} />
        )}
        <div className="ui-dialog-actions">
          <AlertDialog.Cancel><Button variant="soft" color="gray" onClick={() => finish(prompt ? null : false)}>{current?.cancelText}</Button></AlertDialog.Cancel>
          <AlertDialog.Action><Button color={current?.danger ? 'red' : undefined} onClick={() => finish(prompt ? text : true)}>{current?.confirmText}</Button></AlertDialog.Action>
        </div>
      </AlertDialog.Content>
    </AlertDialog.Root>
  );
}

/**
 * The single explanation pattern for the panel: an (i) button that reveals a
 * short help note on hover, keyboard focus or tap. The note is portalled into
 * the Radix theme root so card overflow can never clip it.
 */
export function InfoHint({label = '', children, id, className = ''}) {
  const generatedId = useId();
  const hintId = id || `${generatedId}-hint`;
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const wrapperRef = useRef(null);
  const closeTimer = useRef(null);
  const pinnedRef = useRef(false);

  function cancelClose() {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }

  function show() {
    cancelClose();
    setOpen(true);
  }

  function hideSoon() {
    cancelClose();
    closeTimer.current = setTimeout(() => {
      if (pinnedRef.current) return;
      setOpen(false);
      setPosition(null);
    }, 120);
  }

  function close() {
    pinnedRef.current = false;
    cancelClose();
    setOpen(false);
    setPosition(null);
  }

  useEffect(() => () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event) {
      if (wrapperRef.current?.contains(event.target) || popoverRef.current?.contains(event.target)) return;
      close();
    }
    function onKeyDown(event) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;
    function place() {
      const trigger = triggerRef.current;
      const popover = popoverRef.current;
      if (!trigger || !popover) return;
      const anchor = trigger.getBoundingClientRect();
      const size = popover.getBoundingClientRect();
      const margin = 12;
      const gap = 8;
      const above = anchor.top - size.height - gap;
      const top = above >= margin
        ? above
        : Math.max(margin, Math.min(anchor.bottom + gap, window.innerHeight - size.height - margin));
      const centered = anchor.left + anchor.width / 2 - size.width / 2;
      const left = Math.max(margin, Math.min(centered, window.innerWidth - size.width - margin));
      setPosition({left, top});
    }
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  const accessibleLabel = label ? `${t('help_more_info')}: ${label}` : t('help_more_info');

  return (
    <span ref={wrapperRef} className={`ui-hint ${className}`.trim()} onMouseEnter={show} onMouseLeave={hideSoon}>
      <button
        ref={triggerRef}
        type="button"
        className="ui-hint-trigger"
        aria-label={accessibleLabel}
        aria-expanded={open}
        aria-controls={open ? hintId : undefined}
        aria-describedby={open ? hintId : undefined}
        onClick={event => {
          event.preventDefault();
          event.stopPropagation();
          if (pinnedRef.current) { close(); return; }
          pinnedRef.current = true;
          show();
        }}
        onFocus={show}
        onBlur={hideSoon}
      >
        <Info size={15} strokeWidth={1.8} aria-hidden="true"/>
      </button>
      {open && createPortal(
        <div
          id={hintId}
          ref={popoverRef}
          role="tooltip"
          dir={getDirection()}
          className="ui-hint-popover"
          onMouseEnter={cancelClose}
          onMouseLeave={hideSoon}
          style={{left: position?.left ?? 0, top: position?.top ?? 0, visibility: position ? 'visible' : 'hidden'}}
        >
          {children}
        </div>,
        document.querySelector('.radix-themes') || document.body,
      )}
    </span>
  );
}
