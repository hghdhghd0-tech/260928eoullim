import React from 'react';
import { EMBLEM_BLUE, EMBLEM_D } from '../world/schoolEmblem';

/** 영천중학교 교표 (화면용 SVG) */
export const SchoolEmblem: React.FC<{ className?: string; color?: string; title?: string }> = ({ className, color = EMBLEM_BLUE, title }) => (
  <svg viewBox="0 0 100 100" className={className} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
    <path d={EMBLEM_D} fill={color} fillRule="evenodd" />
  </svg>
);
