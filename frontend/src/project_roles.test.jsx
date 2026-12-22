import React from 'react';
import { Theme } from '@radix-ui/themes';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TranslationProvider } from './translation_context';
import { setLanguage } from './i18n';
import SDLCDashboard from './sdlc_dashboard.jsx';
import { DEFAULT_STAGE_CATALOG } from './workflow_stages.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('carries a custom role through the project wizard and saves only the chosen stages', async () => {
  setLanguage('en');
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  const catalog = [...DEFAULT_STAGE_CATALOG, {id:'scrum', name:'Scrum', description:'Plan sprints', report_only:true, builtin:false}];
  let submitted;
  vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
    const save = url.endsWith('/api/sdlc/projects') && options.method === 'POST';
    if (save) submitted = JSON.parse(options.body);
    const data = save ? submitted : url.endsWith('/api/sdlc/stages') ? catalog : [];
    return {ok:true, json:async () => data};
  }));
  render(<TranslationProvider><Theme><SDLCDashboard/></Theme></TranslationProvider>);
  const click = selector => fireEvent.click(document.querySelector(selector));
  const next = () => click('.sdlc-wizard-nav .sdlc-btn-primary');
  await waitFor(() => expect(document.querySelector('.sdlc-tab')).toBeTruthy());
  fireEvent.click([...document.querySelectorAll('.sdlc-tab')].find(button => button.textContent.includes('Projects')));
  click('.sdlc-projects-header-actions > button.sdlc-btn-primary:last-child');
  fireEvent.change(document.querySelector('#new-project-id'), {target:{value:'scrum-check'}});
  fireEvent.change(document.querySelector('#new-project-name'), {target:{value:'Scrum check'}});
  next();
  await screen.findByRole('option', {name:'Scrum'});
  fireEvent.change(document.querySelector('.wf-add select'), {target:{value:'scrum'}});
  click('.wf-add button');
  click('.wf-stages li:last-child .wf-position button');
  click('.wf-stages li:last-child > button');
  next();
  fireEvent.click([...document.querySelectorAll('.sdlc-agent-tab')].find(button => button.textContent.includes('Scrum')));
  fireEvent.change(screen.getByLabelText('Name in this project'), {target:{value:'Facilitator'}});
  next();
  next();
  expect(document.querySelector('.sdlc-review-section').parentElement.textContent).toContain('Facilitator');
  next();
  await waitFor(() => expect(submitted).toBeTruthy());
  expect(submitted.workflow.stages).toEqual(['analysis','backend','backend_review','frontend','frontend_review','scrum']);
  expect(submitted.agents.scrum).toMatchObject({stage_name:'Facilitator', report_only:true, system_prompt:'Plan sprints'});
  expect(submitted.agents.qa.enabled).toBe(false);
  expect(submitted.agents.n8n).toBeUndefined();
}, 20000);
