import React from 'react';
import { Select } from '@radix-ui/themes';
import { useTranslation } from './translation_context';

export const PRIORITY_VALUES = ['low', 'medium', 'high', 'critical'];

export default function PrioritySelect({ id, value, onChange, disabled = false }) {
  const { t } = useTranslation();

  return <Select.Root value={value} onValueChange={onChange} disabled={disabled}>
    <Select.Trigger id={id} className="priority-select-trigger" />
    <Select.Content className="priority-select-content" position="popper" sideOffset={4}>
      {PRIORITY_VALUES.map(priority => <Select.Item key={priority} value={priority}>
        <span className={`priority-dot priority-${priority}`} aria-hidden="true" />
        {t(`priority_${priority}`)}
      </Select.Item>)}
    </Select.Content>
  </Select.Root>;
}
