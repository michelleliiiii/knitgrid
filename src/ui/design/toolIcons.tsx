import type { SVGProps } from 'react';
import type { ToolButton } from '../../core/chart/tools';
import type { Transform } from '../../core/chart/transform';

function Icon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props} />
  );
}

export const TOOL_ICONS: Record<ToolButton, () => React.ReactNode> = {
  pen: () => <Icon><path d="M4 20l4-1 11-11-3-3L5 16l-1 4z" /><path d="M14 6l3 3" /></Icon>,
  fill: () => <Icon><path d="M5 11l7-7 7 7-7 7-7-7z" /><path d="M19 15c0 1.5 1 2.2 1 3.2a1 1 0 01-2 0c0-1 1-1.7 1-3.2z" /></Icon>,
  insert: () => <Icon><rect x="3" y="11" width="9" height="9" /><circle cx="16" cy="8" r="5" /></Icon>,
  select: () => <Icon strokeDasharray="3 2.5"><rect x="4" y="4" width="16" height="16" /></Icon>,
  mirror: () => <Icon><path d="M12 3v18" strokeDasharray="2.5 2.5" /><path d="M9 7L4 17h5V7z" /><path d="M15 7l5 10h-5V7z" /></Icon>,
  transform: () => <Icon><path d="M20 12a8 8 0 11-2.3-5.6" /><path d="M20 4v5h-5" /></Icon>,
};

/** The Pick tool, shown on the shared Fill / Pick button while it is active. */
export const PickIcon = () => <Icon><path d="M14 4l6 6-2 2-6-6 2-2z" /><path d="M13 7l-8 8v4h4l8-8" /></Icon>;

export const TRANSFORM_ICONS: Record<Transform, () => React.ReactNode> = {
  rotateCW: () => <Icon><path d="M20 12a8 8 0 11-2.3-5.6" /><path d="M20 4v5h-5" /></Icon>,
  rotateCCW: () => <Icon><path d="M4 12a8 8 0 102.3-5.6" /><path d="M4 4v5h5" /></Icon>,
  rotate180: () => <Icon><path d="M8 20V10a4 4 0 018 0v6" /><path d="M13 13l3 3 3-3" /></Icon>,
  flipH: () => <Icon><path d="M12 3v18" strokeDasharray="2.5 2.5" /><path d="M9 7L4 17h5V7z" /><path d="M15 7l5 10h-5V7z" fill="currentColor" /></Icon>,
  flipV: () => <Icon><path d="M3 12h18" strokeDasharray="2.5 2.5" /><path d="M7 9L17 4v5H7z" /><path d="M7 15l10 5v-5H7z" fill="currentColor" /></Icon>,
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

// Layer list rows (owner's layout 2026-12-06).
export const EyeIcon = () => <Icon><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></Icon>;
export const EyeOffIcon = () => <Icon><path d="M3 3l18 18" /><path d="M10.6 5.1A10 10 0 0112 5c6.5 0 10 7 10 7a17 17 0 01-3.2 4.2M6.6 6.6A17 17 0 002 12s3.5 7 10 7a9.7 9.7 0 005.4-1.6" /><path d="M9.9 9.9a3 3 0 004.2 4.2" /></Icon>;
export const CopyIcon = () => <Icon><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2" /></Icon>;
export const TrashIcon = () => <Icon><path d="M4 7h16" /><path d="M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13" /><path d="M9 7V4h6v3" /></Icon>;
export const GripIcon = () => <Icon><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" strokeWidth="3" /></Icon>;
/** Tracker (KNT-05): square cells on/off. */
export const SquareCellsIcon = () => <Icon><rect x="4" y="4" width="7" height="7" /><rect x="13" y="4" width="7" height="7" /><rect x="4" y="13" width="7" height="7" /><rect x="13" y="13" width="7" height="7" /></Icon>;
