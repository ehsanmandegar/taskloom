import React from 'react';
import {Theme} from '@radix-ui/themes';
import {afterEach, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import {setLanguage} from './i18n';
import AgentChanges from './agent_changes.jsx';

const changes = [
  {file:'src/main.py', kind:'modified'},
  {file:'new.py', kind:'created'},
  {file:'old.py', kind:'deleted'},
];
function show(response, lang='en') {
  setLanguage(lang);
  vi.stubGlobal('fetch', vi.fn(async url => ({ok:true, json:async () => response(Number(url.split('/').pop()))})));
  render(<Theme><AgentChanges changes={changes} stage="backend" taskId="T-1"/></Theme>);
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  setLanguage('en');
});

it('loads only the clicked file, aligns edits and switches to unified mode', async () => {
  const common = Array.from({length:10}, (_, i) => 'line ' + i + '\n');
  show(() => ({...changes[0], before:[...common, 'a = 1\n'], after:[...common, 'a = 2\n'],
    blocks:[['equal',0,10,0,10], ['replace',10,11,10,11]]}));
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:/main.py/}));
  const dialog = await screen.findByRole('dialog',{name:'File comparison'});
  await screen.findByText('Before');
  expect(fetch.mock.calls[0][0]).toBe('/api/sdlc/tasks/T-1/results/backend/changes/0');
  expect(dialog.querySelector('.ad-row .del mark').textContent).toBe('1');
  expect(dialog.querySelector('.ad-row .add mark').textContent).toBe('2');
  fireEvent.click(screen.getByText('Show 7 unchanged lines'));
  expect(dialog.querySelectorAll('.ad-row')).toHaveLength(11);
  fireEvent.click(screen.getByText('Unified'));
  expect(dialog.querySelectorAll('.ad-row')).toHaveLength(0);
  expect(dialog.querySelectorAll('.ad-cell')).toHaveLength(12);
  fireEvent.keyDown(document,{key:'Escape'});
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('distinguishes missing sides, navigates files and handles unavailable previews', async () => {
  show(i => [
    {reason:'protected'},
    {...changes[1], before:[], after:['hello\n'], blocks:[['insert',0,0,0,1]]},
    {...changes[2], before:['bye\n'], after:[], blocks:[['delete',0,1,0,0]], source:'git'},
  ][i]);
  fireEvent.click(screen.getByRole('button',{name:/new.py/}));
  await screen.findByText('hello');
  expect(document.querySelector('.ad-captions > :first-child small').textContent).toBe('File does not exist');
  fireEvent.click(screen.getByRole('button',{name:'Next file'}));
  await screen.findByText('bye');
  expect(document.querySelector('.ad-captions > :last-child small').textContent).toBe('File does not exist');
  expect(screen.getByText(/whole task/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Close'}));
  fireEvent.click(screen.getByRole('button',{name:/main.py/}));
  await screen.findByText(/protected path/);
});

it('keeps code left-to-right in the Persian dialog', async () => {
  show(() => ({...changes[0], before:[], after:[], blocks:[]}), 'fa');
  fireEvent.click(screen.getByRole('button',{name:/main.py/}));
  await screen.findByText('بعد');
  expect(screen.getByRole('dialog').dir).toBe('rtl');
  expect(document.querySelector('.ad-lines').dir).toBe('ltr');
});
