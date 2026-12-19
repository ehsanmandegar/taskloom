import React from 'react';
import { t } from './i18n';
import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import WorkflowFlow from './workflow_flow.jsx';

afterEach(cleanup);
const workflow = { stages: ['analysis', 'backend'], require_analysis_approval: true, require_final_human_approval: true };

it('updates the chart when the approval settings and selected stages change', () => {
  const { rerender } = render(<WorkflowFlow workflow={workflow} t={key => key} />);
  expect(screen.getByRole('button', { name: 'بازبینی انسانی تحلیل' })).toBeTruthy();
  rerender(<WorkflowFlow workflow={{ ...workflow, require_analysis_approval: false, stages: ['analysis', 'pm'] }} catalog={[{ id: 'pm', name: 'برنامه‌ریزی' }]} t={key => key} />);
  expect(screen.queryByRole('button', { name: 'بازبینی انسانی تحلیل' })).toBeNull();
  expect(screen.getByRole('button', { name: 'ادامهٔ خودکار پس از تحلیل' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'برنامه‌ریزی' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'stage_name_backend' })).toBeNull();
});

it('lets mouse and keyboard users inspect each decision', () => {
  render(<WorkflowFlow workflow={workflow} t={key => key.startsWith('workflow_flow_') ? t(key, 'fa') : key} />);
  const finalReview = screen.getByRole('button', { name: 'تأیید نهایی انسانی' });
  fireEvent.keyDown(finalReview, { key: 'Enter' });
  expect(finalReview.getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByText(/تا پیش از ادغام/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'stage_name_backend' }));
  expect(screen.getByText(/پس از اصلاح، گردش از همان مرحله ادامه/)).toBeTruthy();
});
