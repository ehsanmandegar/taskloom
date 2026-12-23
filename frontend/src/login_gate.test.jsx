import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AdminLoginModal } from './team_admin.jsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('keeps the login form in the page and leaves the keyboard closed until a field is selected', async () => {
  const request = vi.fn(async () => new Response(JSON.stringify({ detail: 'Invalid credentials' }), { status: 401 }));
  vi.stubGlobal('fetch', request);
  const { container } = render(<div className="login-gate-page"><AdminLoginModal gate /></div>);
  const form = screen.getByRole('form');
  expect(container.querySelector('.login-gate-page > form')).toBe(form);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).not.toBe(form.querySelector('input'));
  expect(form.querySelectorAll('.team-admin-login-role')).toHaveLength(3);

  fireEvent.click(form.querySelector('.team-admin-login-role'));
  fireEvent.change(form.querySelector('[autocomplete=username]'), { target: { value: 'sample' } });
  fireEvent.change(form.querySelector('[type=password]'), { target: { value: 'invalid' } });
  fireEvent.submit(form);
  expect((await screen.findByText('Invalid credentials')).closest('form')).toBe(form);
  expect(request).toHaveBeenCalledTimes(1);
});

it('keeps the dismissible login dialog for callers outside the login page', () => {
  const close = vi.fn();
  render(<AdminLoginModal onClose={close} />);
  expect(screen.getByRole('dialog').tagName).toBe('FORM');
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(close).toHaveBeenCalledTimes(1);
});
