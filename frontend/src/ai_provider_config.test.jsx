import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import AIProviderConfig, { TaskStageModel } from './ai_provider_config.jsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it('ignores stale Ollama availability and models', async () => {
  localStorage.setItem('taskloom-ai-providers-v1', JSON.stringify([{id:'ollama', available:true}]));
  localStorage.setItem('taskloom-ai-models-v1', JSON.stringify({ollama:[{name:'old-model'}]}));
  vi.stubGlobal('fetch', vi.fn(async () => ({ok:true, json:async () => ({available:false})})));
  render(<AIProviderConfig aiSettings={{default_provider:'ollama', default_model:''}} />);
  fireEvent.click(screen.getByRole('button', { name: /Ollama/ }));
  await screen.findByRole('status');
  await screen.findByLabelText(document.querySelector('label[for="default-model"]').textContent);
  expect(screen.queryByText(/old-model/)).toBeNull();
  expect(document.querySelector('.ai-status-success')).toBeNull();
  expect(document.querySelector('.ai-status-error')).toBeTruthy();
});

it('keeps same-model profiles distinct and clears the profile for a CLI model', async () => {
  const change = vi.fn();
  const rows = ['aifa','aifa-junior'].map(codex_profile => ({
    name:'developer-model', codex_profile, family:'company', source:'codex_profile'
  }));
  rows.push({name:'gpt-6-luna', source:'codex_cache'});
  vi.stubGlobal('fetch', vi.fn(async url => ({ok:true, json:async () =>
    ({available:true, models:rows})
  })));
  render(<AIProviderConfig aiSettings={{default_provider:'codex',default_model:''}} onSettingsChange={change} />);
  fireEvent.click(screen.getByRole('button', { name: /Codex/ }));
  const select = (await screen.findByRole('option',{name:/gpt-6-luna/})).parentElement;
  expect(screen.getAllByRole('option',{name:/developer-model/})).toHaveLength(2);
  fireEvent.change(select,{target:{value:'profile:aifa'}});
  expect(change.mock.calls[0][0]).toMatchObject({default_model:'developer-model',codex_profile:'aifa'});
  fireEvent.change(select,{target:{value:'gpt-6-luna'}});
  expect(change.mock.calls[1][0]).toMatchObject({default_model:'gpt-6-luna',codex_profile:''});
});

it('uses the stage default until a task-specific model and effort are chosen', async () => {
  const task = { current_stage:'backend', sdlc_status:'created' };
  const onStart = vi.fn();
  const project = {ai_settings:{default_provider:'claude',stage_providers:{backend:{
    provider:'codex', model:'sol', reasoning_effort:'medium', inherit_from_project:false
  }}}};
  const rows = [
    {name:'sol',reasoning_efforts:['medium','high']},
    {name:'developer-model',codex_profile:'aifa',reasoning_efforts:['low','high']}
  ];
  vi.stubGlobal('fetch', vi.fn(async url => ({ok:true,json:async () =>
    ({available:true, models:rows})
  })));
  render(<TaskStageModel task={task} project={project} label="Server" onStart={onStart}/>);
  const start = screen.getByRole('button',{name:/Server/});
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.click(start);
  expect(onStart).toHaveBeenLastCalledWith(task,{inherit_from_project:true});
  fireEvent.click(screen.getByRole('button',{name:/sol.*medium/}));
  fireEvent.click(screen.getByRole('checkbox'));
  const model = (await screen.findByRole('option',{name:/developer-model/})).parentElement;
  fireEvent.change(model,{target:{value:'profile:aifa'}});
  fireEvent.change(screen.getByRole('option',{name:'high'}).parentElement,{target:{value:'high'}});
  fireEvent.click(start);
  expect(onStart).toHaveBeenLastCalledWith(task,{provider:'codex', model:'developer-model',codex_profile:'aifa',
    reasoning_effort:'high', inherit_from_project:false});
  expect(project.ai_settings.stage_providers.backend.model).toBe('sol');
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(start);
  expect(onStart).toHaveBeenLastCalledWith(task,{inherit_from_project:true});
});
