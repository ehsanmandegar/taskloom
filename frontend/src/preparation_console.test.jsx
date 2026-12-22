import React, { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { usePreparation } from './preparation_console.jsx';
import { t } from './i18n';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Wizard({prepare}) {
  const console = usePreparation();
  const [step, setStep] = useState(3);
  return <>
    {step === 3 && <button onClick={() => console.track('demo','backend',prepare)}>Clone</button>}
    {step === 4 && <p>Settings</p>}
    {console.panel}
    <button onClick={() => setStep(4)}>Next</button>
  </>;
}

it('keeps a prompt live across Next and sends replies to the selected process', async () => {
  let complete;
  const prepare = vi.fn(() => new Promise(resolve => { complete = resolve; }));
  const run = { running:true, interactive:true, phase:'install', started_at:'now', log:'Continue?' };
  vi.stubGlobal('fetch', vi.fn(async () => ({ok:true, json:async () => run})));
  render(<Wizard prepare={prepare} />);
  fireEvent.click(screen.getByText('Clone'));
  expect(screen.getByRole('status').textContent).toBe(t('sdlc_preparing'));
  fireEvent.click(screen.getByText('Next'));
  expect(screen.getByText('Settings')).toBeTruthy();
  await waitFor(() => expect(prepare).toHaveBeenCalledOnce());
  complete({path:'test',process:run});
  const input = await screen.findByRole('textbox');
  expect(screen.getByLabelText(t('sdlc_log')).textContent).toContain('Continue?');
  fireEvent.change(input, {target:{value:'yes'}});
  fireEvent.keyDown(input, {key:'Enter'});
  await waitFor(() => expect(input.value).toBe(''));
  const [,options] = fetch.mock.calls.find(([url]) => url.endsWith('/run/input'));
  expect(JSON.parse(options.body)).toEqual({line:'yes',started_at:'now'});
  fireEvent.click(screen.getByText(t('prep_open_cmd')));
  expect(fetch.mock.calls.at(-1)[0]).toMatch(/workspace\/open$/);
  expect(JSON.parse(fetch.mock.calls.at(-1)[1].body)).toEqual({target:'cmd'});
});

it('shows final install failure and hides input when the process exits', async () => {
  const run = {running:false, exit_code:7, started_at:'now', finished:true, log:'install failed'};
  vi.stubGlobal('fetch', vi.fn(async () => ({ok:true, json:async () => run})));
  render(<Wizard prepare={async () => ({process:run})}/>);
  fireEvent.click(screen.getByText('Clone'));
  await screen.findByText('install failed');
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.getByRole('status').textContent).toContain('7');
});
