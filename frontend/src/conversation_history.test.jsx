import React from 'react';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import ConversationHistory from './conversation_history.jsx';
import {authJson} from './auth.js';
import {t} from './i18n';

vi.mock('./auth.js', () => ({authJson: vi.fn()}));
const sessions = [
  {id:'one', task_id:'A', messages:[{content:'طراحي صفحه'}]},
  {id:'two', task_id:'B', shared_team_id:'team', messages:[]},
];
const renderHistory = () => render(<ConversationHistory active task={sessions[0]} sessions={sessions} onSelect={vi.fn()}/>);
beforeEach(() => {
  authJson.mockResolvedValueOnce({two:{favorite:true, category:'QA'}});
  renderHistory();
  fireEvent.click(screen.getByText(t('history_tools')));
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it('searches Persian message text and filters personal categories and shared conversations', async () => {
  await screen.findByText('QA');
  const search = screen.getByLabelText(t('history_search'));
  const filter = screen.getByLabelText(t('history_filter'));
  const picker = screen.getByLabelText(t('main_recent_conversations'));
  const ids = () => Array.from(picker.options).filter(o => !o.hidden && o.value).map(o => o.value);
  fireEvent.change(search,{target:{value:'طراحی'}});
  expect(ids()).toEqual(['one']);
  fireEvent.change(search,{target:{value:''}});
  for (const value of ['star','shared','cat:QA']) {
    fireEvent.change(filter,{target:{value}});
    expect(ids()).toEqual(['two']);
  }
});
it('saves categories and favorites together and leaves the last state on failure', async () => {
  await screen.findByText('QA');
  const input = screen.getByLabelText(t('history_category'));
  authJson.mockResolvedValueOnce({category:'Planning', favorite:false});
  fireEvent.change(input, {target:{value:' Planning '}});
  fireEvent.click(screen.getByRole('button',{name:t('save')}));
  await waitFor(() => expect(input.value).toBe('Planning'));
  const button = screen.getByRole('button',{name:t('history_favorites')});
  authJson.mockRejectedValueOnce(Error('offline'));
  fireEvent.click(button);
  await screen.findByRole('alert');
  expect(authJson).toHaveBeenLastCalledWith('/api/conversation-preferences/one',
    expect.objectContaining({method:'PUT',body:JSON.stringify({category:'Planning',favorite:true})}));
  expect(button.getAttribute('aria-pressed')).toBe('false');
});
