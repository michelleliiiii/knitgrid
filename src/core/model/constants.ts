// Reserved values, limits and defaults (plan §5.2, §8, §13.1).

/** Current shape of all persisted data. Bump only together with a migration (plan §4.4). */
export const SCHEMA_VERSION = 2;

/** Cell value inside placed objects only: lower layers show through. */
export const TRANSPARENT = 255;
/** Cell value for a missing stitch: a chart's own cells, Simple charts only (D-32). */
export const NO_STITCH = 254;

/** Palette color ids are 0..63 (A-01). */
export const MIN_PALETTE_ID = 0;
export const MAX_PALETTE_ID = 63;
export const MIN_PALETTE_SIZE = 2;
export const MAX_PALETTE_SIZE = 64;
/** Double-knitting charts have exactly two colors (D-06). */
export const DK_PALETTE_SIZE = 2;

/** Maximum chart size 500 x 2000 cells (D-09). */
export const MIN_CHART_SIZE = 1;
export const MAX_CHART_WIDTH = 500;
export const MAX_CHART_HEIGHT = 2000;

export const MAX_OBJECTS = 200; // A-16
/** Folders inside folders: at most this many levels (owner 2026-12-06). */
export const MAX_FOLDER_DEPTH = 10;
export const MIN_UNIT_SIZE = 2; // A-16, also the guide interval range
export const MAX_UNIT_SIZE = 50;
export const DEFAULT_UNIT_SIZE = 5; // D-18, D-20
export const MIN_BRUSH_SIZE = 1;
export const MAX_BRUSH_SIZE = 9;
export const MAX_UNDO_STEPS = 200;
export const MAX_REFERENCE_IMAGE_SIDE = 2048; // REF-01

/** Default cell width:height when no gauge is known; shown as an estimate (A-11). */
export const DEFAULT_CELL_ASPECT = 1.25;

/** Default backup reminder interval in days (BKP-04). 0 = off. */
export const DEFAULT_BACKUP_REMINDER_DAYS = 7;
/** Default guide-line thickness in CSS pixels (SET-04). */
export const DEFAULT_GUIDE_THICKNESS = 2;
