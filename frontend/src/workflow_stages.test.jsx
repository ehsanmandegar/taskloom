import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { t } from './i18n';
import SdlcRoles from './sdlc_roles.jsx';
import WorkflowStagePicker from './workflow_stages.jsx';
import { DEFAULT_STAGE_CATALOG } from './workflow_stages.js';

afterEach(cleanup);
beforeEach(() => vi.stubGlobal('fetch', vi.fn()));
const pm = { id: 'pm', name: 'PM', description: 'Plan priorities', report_only: true, builtin: false };

function Form({ includePM = false }) {
  const [stages, setStages] = useState(['analysis', 'backend']);
  const [catalog, setCatalog] = useState(includePM ? [...DEFAULT_STAGE_CATALOG, pm] : DEFAULT_STAGE_CATALOG);
  return <>
    <button onClick={() => setStages(['backend'])}>پروژهٔ دیگر</button>
    <WorkflowStagePicker stages={stages} catalog={catalog} t={key => t(key, 'fa')}
      onChange={setStages} onCreate={stage => setCatalog(current => [...current, stage])} />
  </>;
}

describe('shared workflow stages', () => {
  it('creates PM once and offers it in another project dropdown', async () => {
    fetch.mockResolvedValue({ ok: true, json: async () => pm });
    render(<Form />);
    fireEvent.click(screen.getByRole('button', { name: 'تعریف مرحلهٔ مشترک جدید' }));
    fireEvent.change(screen.getByLabelText('نام نمایشی'), { target: { value: 'PM' } });
    expect(screen.getByLabelText('شناسهٔ انگلیسی').value).toBe('pm');
    fireEvent.click(screen.getByRole('button', { name: 'ثبت مشترک و افزودن به این پروژه' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'حذف PM از این پروژه' })).toBeTruthy());
    expect(JSON.parse(fetch.mock.calls[0][1].body).id).toBe('pm');
    fireEvent.click(screen.getByRole('button', { name: 'پروژهٔ دیگر' }));
    expect(screen.getByRole('option', { name: 'PM' })).toBeTruthy();
  });

  it('adds a shared stage, prevents duplicates and reorders it', () => {
    render(<Form includePM />);
    fireEvent.change(screen.getByLabelText('مراحل اجرایی'), { target: { value: 'pm' } });
    fireEvent.click(screen.getByRole('button', { name: 'افزودن به پروژه' }));
    expect(screen.queryByRole('option', { name: 'PM' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'انتقال PM به قبل' }));
    const items = screen.getAllByRole('listitem');
    expect(items[1].textContent).toContain('PM');
    fireEvent.click(screen.getByRole('button', { name: 'حذف PM از این پروژه' }));
    expect(screen.getByRole('option', { name: 'PM' })).toBeTruthy();
  });

  it('keeps the existing workflow intact when shared-stage creation fails', async () => {
    fetch.mockResolvedValue({ ok: false, json: async () => ({ detail: 'مرحله تکراری است' }) });
    render(<Form />);
    fireEvent.click(screen.getByRole('button', { name: 'تعریف مرحلهٔ مشترک جدید' }));
    fireEvent.change(screen.getByLabelText('نام نمایشی'), { target: { value: 'PM' } });
    fireEvent.click(screen.getByRole('button', { name: 'ثبت مشترک و افزودن به این پروژه' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('تکراری'));
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });
});

describe('SDLC roles page', () => {
  it('creates a shared role and displays it after reopening the page', async () => {
    const english = key => t(key, 'en');
    const saved = [...DEFAULT_STAGE_CATALOG];
    fetch.mockImplementation(async (url, options) => {
      expect(url).toBe('/api/sdlc/stages');
      if (options?.method === 'POST') {
        const role = { ...JSON.parse(options.body), builtin: false };
        saved.push(role);
        return { ok: true, json: async () => role };
      }
      return { ok: true, json: async () => [...saved] };
    });

    const page = render(<SdlcRoles t={english} />);
    await screen.findByRole('heading', { name: english('stage_name_analysis') });
    fireEvent.click(screen.getByRole('button', { name: 'Add role' }));
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Design Review' } });
    fireEvent.change(screen.getByLabelText('English identifier'), { target: { value: 'design-review' } });
    fireEvent.change(screen.getByLabelText('Responsibilities and default agent instructions'), {
      target: { value: 'Review design changes' },
    });
    fireEvent.change(screen.getByLabelText('Output type'), { target: { value: 'code' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save role' }));

    await screen.findByRole('heading', { name: 'Design Review' });
    expect(saved.at(-1)).toEqual({
      id: 'design-review', name: 'Design Review', description: 'Review design changes', report_only: false, builtin: false,
    });
    expect(screen.getByRole('status').textContent).toContain('Design Review');
    page.unmount();
    render(<SdlcRoles t={english} />);
    await screen.findByRole('heading', { name: 'Design Review' });
  });
});
