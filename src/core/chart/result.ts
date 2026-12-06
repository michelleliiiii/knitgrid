// Result of a chart operation that can be refused. Error codes are stable ids
// for translated messages in the UI.

import type { ChartContent } from './edits';

export type OpError =
  | 'tooLarge' | 'tooSmall' | 'outOfRange'
  | 'paletteFull' | 'paletteTooSmall' | 'duplicateHex' | 'invalidHex' | 'unknownColor'
  | 'isBackground' | 'needsReplacement' | 'backgroundInUse' | 'doubleKnittingFixedPalette'
  | 'missingInDoubleKnitting' | 'invalidMapping' | 'notAllowed'
  | 'hasMissingStitches' | 'tooManyObjects' | 'objectLocked' | 'unknownObject';

export type OpResult = { ok: true; content: ChartContent } | { ok: false; error: OpError };

export const ok = (content: ChartContent): OpResult => ({ ok: true, content });
export const fail = (error: OpError): OpResult => ({ ok: false, error });
