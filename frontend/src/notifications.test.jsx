import React from 'react';
import {cleanup, render, screen, waitFor, fireEvent} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import NotificationsBell from './notifications.jsx';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function stubNotifications(items, {unread = 0, total = items.length, hasMore = false} = {}) {
  const calls = [];
  const fetchMock = vi.fn(async (url, options = {}) => {
    calls.push({url, method: options.method || 'GET'});
    if (String(url).includes('/api/notifications?')) {
      return {ok: true, json: async () => ({items, total, unread, page: 1, pageSize: 5, hasMore})};
    }
    return {ok: true, json: async () => ({ok: true})};
  });
  vi.stubGlobal('fetch', fetchMock);
  return {fetchMock, calls};
}

const row = (over = {}) => ({
  id: 'n1', kind: 'task_failed', tone: 'danger', title: 'Deploy fails',
  body: 'failed', taskId: 'T-1', projectId: 'p1', view: 'sdlc', stage: 'backend',
  createdAt: '2026-01-01T10:00:00Z', read: false, ...over,
});

describe('NotificationsBell', () => {
  it('loads one page of five notifications and shows the unread badge', async () => {
    const {calls} = stubNotifications([row()], {unread: 3, total: 12, hasMore: true});
    const {container} = render(<NotificationsBell />);
    fireEvent.click(container.querySelector('.tl-icon-btn'));
    await waitFor(() => expect(container.querySelectorAll('.tl-notice').length).toBe(1));
    expect(calls.some(c => c.url.includes('page=1') && c.url.includes('page_size=5'))).toBe(true);
    expect(container.querySelector('.tl-count-badge').textContent).toBe('3');
    expect(container.textContent).toContain('shell_notifications_page_of');
  });

  it('marks a notification read and opens the task on click', async () => {
    const onOpenTask = vi.fn();
    const {calls} = stubNotifications([row()]);
    const {container} = render(<NotificationsBell onOpenTask={onOpenTask} />);
    fireEvent.click(container.querySelector('.tl-icon-btn'));
    await waitFor(() => expect(container.querySelector('.tl-notice')).toBeTruthy());
    fireEvent.click(container.querySelector('.tl-notice-main'));
    await waitFor(() => expect(onOpenTask).toHaveBeenCalled());
    expect(calls.some(c => c.method === 'POST' && c.url.includes('/api/notifications/n1/read'))).toBe(true);
    expect(onOpenTask.mock.calls[0][0].taskId).toBe('T-1');
  });

  it('dismisses a notification with DELETE', async () => {
    const {calls} = stubNotifications([row()]);
    const {container} = render(<NotificationsBell />);
    fireEvent.click(container.querySelector('.tl-icon-btn'));
    await waitFor(() => expect(container.querySelector('.tl-notice')).toBeTruthy());
    fireEvent.click([...container.querySelectorAll('.tl-notice-act')].pop());
    await waitFor(() => expect(calls.some(c => c.method === 'DELETE' && c.url.includes('/api/notifications/n1'))).toBe(true));
    expect(container.querySelector('.tl-notice')).toBeNull();
  });

  it('shows an empty state when there is nothing to show', async () => {
    stubNotifications([], {unread: 0, total: 0});
    const {container} = render(<NotificationsBell />);
    fireEvent.click(container.querySelector('.tl-icon-btn'));
    await waitFor(() => expect(container.querySelector('.tl-popover-empty')).toBeTruthy());
  });
});
