import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, expect, it } from 'vitest';
import { Theme } from '@radix-ui/themes';
import { setLanguage } from './i18n';
import { InfoHint } from './ui.jsx';

beforeAll(() => setLanguage('en'));
afterEach(cleanup);

const renderHint = () => render(
  <Theme>
    <InfoHint label="Status">Disabling a member turns off their account.</InfoHint>
  </Theme>,
);

it('opens the explanation on keyboard focus and closes on Escape', () => {
  renderHint();
  const trigger = screen.getByRole('button', { name: 'More information: Status' });

  expect(screen.queryByRole('tooltip')).toBeNull();
  fireEvent.focus(trigger);
  expect(screen.getByRole('tooltip').textContent).toBe('Disabling a member turns off their account.');
  expect(trigger.getAttribute('aria-expanded')).toBe('true');

  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('tooltip')).toBeNull();
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
});

it('stays open after a click or tap and closes on an outside pointer press', () => {
  renderHint();
  const trigger = screen.getByRole('button', { name: 'More information: Status' });

  fireEvent.mouseEnter(trigger);
  expect(screen.getByRole('tooltip')).toBeTruthy();
  fireEvent.click(trigger);
  expect(screen.getByRole('tooltip')).toBeTruthy();

  fireEvent.pointerDown(document.body);
  expect(screen.queryByRole('tooltip')).toBeNull();
});
