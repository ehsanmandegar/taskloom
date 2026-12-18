import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Theme } from '@radix-ui/themes';
import PrioritySelect from './priority_select.jsx';

if (!Element.prototype.hasPointerCapture) Element.prototype.hasPointerCapture = () => false;
if (!Element.prototype.setPointerCapture) Element.prototype.setPointerCapture = () => {};
if (!Element.prototype.releasePointerCapture) Element.prototype.releasePointerCapture = () => {};
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
if (!global.ResizeObserver) global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };

const openSelect = () => fireEvent.pointerDown(screen.getByRole('combobox'), {
  button: 0, ctrlKey: false, pointerType: 'mouse',
});
const renderSelect = props => render(<Theme><PrioritySelect {...props} /></Theme>);

afterEach(cleanup);

it('shows the selected priority with a colored dot in the trigger', () => {
  renderSelect({ id: 'new-task-priority', value: 'medium', onChange: vi.fn() });

  const trigger = screen.getByRole('combobox');
  expect(trigger.getAttribute('id')).toBe('new-task-priority');
  expect(trigger.querySelector('.priority-dot.priority-medium')).toBeTruthy();
});

it('renders one colored dot per priority option', () => {
  renderSelect({ id: 'new-task-priority', value: 'low', onChange: vi.fn() });

  openSelect();
  expect(screen.getAllByRole('option').map(option => option.querySelector('.priority-dot')?.className)).toEqual([
    'priority-dot priority-low',
    'priority-dot priority-medium',
    'priority-dot priority-high',
    'priority-dot priority-critical',
  ]);
});

it('reports the chosen priority to the parent form', () => {
  const onChange = vi.fn();
  renderSelect({ id: 'new-task-priority', value: 'low', onChange });

  openSelect();
  fireEvent.pointerUp(screen.getByRole('option', { name: 'priority_high' }));
  fireEvent.click(screen.getByRole('option', { name: 'priority_high' }));
  expect(onChange).toHaveBeenCalledWith('high');
});
