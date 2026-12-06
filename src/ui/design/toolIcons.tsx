import type { SVGProps } from 'react';
import type { Tool } from '../../core/chart/tools';

function Icon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props} />
  );
}

export const TOOL_ICONS: Record<Tool, () => React.ReactNode> = {
  pen: () => <Icon><path d="M4 20l4-1 11-11-3-3L5 16l-1 4z" /><path d="M14 6l3 3" /></Icon>,
  eraser: () => <Icon><path d="M8 20h12" /><path d="M4 15l9-9 6 6-7 7H8l-4-4z" /></Icon>,
  fill: () => <Icon><path d="M5 11l7-7 7 7-7 7-7-7z" /><path d="M19 15c0 1.5 1 2.2 1 3.2a1 1 0 01-2 0c0-1 1-1.7 1-3.2z" /></Icon>,
  eyedropper: () => <Icon><path d="M14 4l6 6-2 2-6-6 2-2z" /><path d="M13 7l-8 8v4h4l8-8" /></Icon>,
  shape: () => <Icon><rect x="3" y="11" width="9" height="9" /><circle cx="16" cy="8" r="5" /></Icon>,
  select: () => <Icon strokeDasharray="3 2.5"><rect x="4" y="4" width="16" height="16" /></Icon>,
};

export const UndoIcon = () => <Icon><path d="M9 14L4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 010 11H11" /></Icon>;
export const RedoIcon = () => <Icon><path d="M15 14l5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 000 11H13" /></Icon>;
export const GearIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
  </Icon>
);
export const LockIcon = () => <Icon width="14" height="14"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></Icon>;
export const MoreIcon = () => <Icon><circle cx="5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="19" cy="12" r="1.3" /></Icon>;
