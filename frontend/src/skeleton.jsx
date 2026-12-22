import React from 'react';
import { t } from './i18n';
import './skeleton.css';

export default function Skeleton({ variant = 'list', count = 3, label = t('loading') }) {
  return (
    <div className={`tl-skeleton tl-skeleton--${variant}`} role="status" aria-busy="true">
      <span className="tl-skeleton-label">{label}</span>
      {Array.from({ length: variant === 'field' ? 1 : count }, (_, i) => (
        <div className="tl-skeleton-item" key={i} aria-hidden="true">
          {variant !== 'field' && <>
            {variant !== 'form' && variant !== 'chart' && <span className="tl-skeleton-icon" />}
            <span className="tl-skeleton-text">
              <span style={{ width: ['64%', '48%', '76%', '56%'][i % 4] }} />
              <span />
            </span>
            {variant === 'table' && <><span /><span /><span /></>}
          </>}
        </div>
      ))}
    </div>
  );
}
