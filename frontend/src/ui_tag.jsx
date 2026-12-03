import React from 'react';
import { t } from './i18n';

// A small visible label on every modal / section so a problem can be reported by name
// ("M3-D looks wrong"). The full list is in docs/ui-map.md.
export function UiTag({ id, name }) {
  const tooltip = t('ui_tag_tooltip').replace('{id}', id).replace('{name}', name);
  return (
    <span className="ui-tag" data-ui={id} dir="ltr" title={tooltip}>
      {id} · {name}
    </span>
  );
}
