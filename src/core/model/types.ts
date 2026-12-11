// Entity types (plan §5.2). Field names and meanings are normative.
// Agreed additions: KnitProject.lastOpenedAt, AppSettings.autoAdvance.

export type UUID = string;
/** ISO 8601 UTC timestamp, e.g. "2026-12-04T22:00:00.000Z". */
export type IsoDate = string;

export interface Base {
  id: UUID;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

/** One color of a yarn (owner 2026-12-06, schema 2). id is unique within the yarn. */
export interface YarnColor {
  id: UUID;
  /** "#RRGGBB" */
  hex: string;
  name?: string;
}

export interface Yarn extends Base {
  name: string;
  /** Free text or picker value: "fingering", "DK", "worsted"... */
  weight: string;
  /**
   * The colors this yarn comes in, at least one (owner 2026-12-06; schema 1 had
   * one colorHex / colorName per yarn — migrated to one color whose id = the yarn id).
   */
  colors: YarnColor[];
  notes?: string;
  /**
   * Length and weight from the yarn label, e.g. 380 m per 100 g (owner addition,
   * optional). Either all three fields are present or none.
   */
  skeinLength?: number;
  skeinLengthUnit?: SkeinLengthUnit;
  skeinGrams?: number;
}

export const SKEIN_LENGTH_UNITS = ['m', 'yd'] as const;
export type SkeinLengthUnit = (typeof SKEIN_LENGTH_UNITS)[number];

export const STITCH_TYPES = ['stockinette', 'double-knitting', 'other'] as const;
export type StitchType = (typeof STITCH_TYPES)[number];

export interface Gauge extends Base {
  yarnId: UUID | null;
  stitchType: StitchType;
  /** Used when stitchType === 'other'. */
  stitchTypeLabel?: string;
  /** Free text, e.g. "3.5 mm". */
  needleSize: string;
  /** Double knitting: stitch PAIRS per 10 cm. */
  stitchesPer10cm: number;
  rowsPer10cm: number;
}

/** Single level, no nesting (A-06). */
export interface Folder extends Base {
  name: string;
  /**
   * Which list the folder belongs to (owner 2026-12-06): absent = a chart folder
   * (Design), 'project' = a project folder (Knit). Optional, no schema bump.
   */
  scope?: FolderScope;
  /** The folder it is in (owner 2026-12-06: folders inside folders, at most 10 levels). Absent = top level. Optional, no schema bump. */
  parentId?: UUID;
}

export const FOLDER_SCOPES = ['project'] as const;
export type FolderScope = (typeof FOLDER_SCOPES)[number];

export const CHART_TYPES = ['simple', 'double-knitting'] as const;
export type ChartType = (typeof CHART_TYPES)[number];

export const START_SIDES = ['right', 'left'] as const;
export type StartSide = (typeof START_SIDES)[number];

export interface PaletteColor {
  /** 0..63, stable for the life of the chart, never reused while cells use it. */
  id: number;
  hex: string;
  yarnId?: UUID;
  /** Which color of the linked yarn (schema 2). */
  yarnColorId?: UUID;
  name?: string;
}

export interface GaugeSnapshot {
  stitchesPer10cm: number;
  rowsPer10cm: number;
  sourceGaugeId?: UUID;
  label?: string;
}

export interface ReferenceImage {
  /** Content hash of the image bytes (= Asset.id). */
  assetId: string;
  /** Size of the stored image in pixels (after the 2048 px downscale, REF-01). */
  pixelWidth: number;
  pixelHeight: number;
  /** Top-left of the image as shown (after its rotation), in cell units (fractions allowed). */
  x: number;
  y: number;
  /** 1 = one image pixel equals one cell width. */
  scale: number;
  /** Quarter turns clockwise, applied after the mirror (owner addition). Absent = 0. */
  rotation?: 0 | 90 | 180 | 270;
  /** Mirrored left-right before rotating (owner addition). Absent = false. */
  mirrored?: boolean;
  /** 0..1 */
  opacity: number;
  visible: boolean;
}

/** An "object": a copy of a small chart placed on a larger chart. */
export interface PlacedChart {
  id: UUID;
  name: string;
  /** Top-left in host cell coordinates (may be partly outside). */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Host palette ids, or TRANSPARENT (255). Never NO_STITCH. */
  cells: Uint8Array;
  visible: boolean;
  locked: boolean;
  /** Informational only, never used for syncing. */
  sourceChartId?: UUID;
}

export interface Chart extends Base {
  schemaVersion: number;
  name: string;
  folderId: UUID | null;
  type: ChartType;
  /** 1..500 x 1..2000 */
  width: number;
  height: number;
  gauge: GaugeSnapshot;
  /** Double knitting: exactly 2. */
  palette: PaletteColor[];
  /** Id of a palette color. */
  backgroundColorId: number;
  /** length = width*height, row-major, y=0 is the TOP row. */
  cells: Uint8Array;
  /** Numbering origin, default 'right'. */
  startSide: StartSide;
  /** Default 5. */
  guideInterval: number;
  referenceImage: ReferenceImage | null;
  /** Bottom -> top stacking order. */
  objects: PlacedChart[];
  /** Set by Duplicate. */
  derivedFromId?: UUID;
}

export const CONSTRUCTIONS = ['flat', 'loop'] as const;
export type Construction = (typeof CONSTRUCTIONS)[number];

/** Rows are knitting row numbers (1 = bottom); range is inclusive. */
export interface RowTag {
  id: UUID;
  label: string;
  colorHex?: string;
  fromRow: number;
  /** Last row, inclusive. For an open tag this equals fromRow while it is open. */
  toRow: number;
  /** Started with "Start tag at current row" and not closed yet: it reaches the current row (KNT-17). */
  open?: boolean;
}

/**
 * A note pinned to one row (owner 2026-12-06, row-counter notes): shown when the
 * knitter is on that row, e.g. "change to 4 mm needles".
 */
export interface RowNote {
  id: UUID;
  row: number;
  text: string;
}

/** Frozen flattened chart used by a project (D-24). */
export interface ChartSnapshot {
  originChartId?: UUID;
  type: ChartType;
  width: number;
  height: number;
  palette: PaletteColor[];
  backgroundColorId: number;
  gauge: GaugeSnapshot;
  cells: Uint8Array;
}

export const VIEW_MODES = ['working', 'whole'] as const;
export type ViewMode = (typeof VIEW_MODES)[number];

export interface KnitProject extends Base {
  name: string;
  /** null = counter-only project (D-23). */
  chart: ChartSnapshot | null;
  yarnIds: UUID[];
  /** The chosen colors of those yarns (YarnColor ids; schema 2, optional). */
  yarnColorIds?: UUID[];
  gaugeId: UUID | null;
  gauge?: GaugeSnapshot;
  construction: Construction;
  startSide: StartSide;
  /** Default 5. */
  unitSize: number;
  /** Counter-only: optional. */
  totalRows?: number;
  /** 1-based, row 1 = bottom row. */
  currentRow: number;
  /** Unit indexes (0-based, knitting order) done in currentRow. */
  completedUnits: number[];
  /** Optional manual stitch counter for currentRow. */
  stitchInRow: number | null;
  /** The eye button (owner 2026-12-06): 'whole' = all rows shown, 'working' = only the current row. */
  viewMode: ViewMode;
  /** No longer used: the square-cell button was removed (owner 2026-12-06). */
  squareCells?: boolean;
  /** Units turned off in the project settings: the top shows the whole row, nothing to tick. */
  unitsOff?: boolean;
  tags: RowTag[];
  /** Project folder (owner 2026-12-06; optional, absent = no folder). */
  folderId?: UUID;
  /** Notes pinned to rows (optional, no schema bump; owner 2026-12-06). */
  rowNotes?: RowNote[];
  /** Notes for the whole project (project settings, and the question after finishing). */
  notes?: string;
  /** When the tracker was last opened (KNT-02). Not part of import comparisons. */
  lastOpenedAt?: IsoDate;
  /**
   * Double-sided project (owner 2026-12-11; optional, no schema bump): the front
   * and back charts it was made from. `chart` is then their combined chart
   * (core/knit/doubleSided.ts), which is what is knitted.
   */
  sides?: ProjectSides;
}

export interface ProjectSides {
  front: ChartSnapshot;
  /** As drawn (seen from the back), before reversing. */
  back: ChartSnapshot;
  /** The back chart's two colors were swapped (only for a two-color back chart). */
  reverseBack: boolean;
}

/** An image used as a chart's reference layer. id = SHA-256 of the bytes (hex). */
export interface Asset {
  id: string;
  mimeType: 'image/png' | 'image/jpeg';
  bytes: Uint8Array;
  createdAt: IsoDate;
}

export const ENTITY_KINDS = ['yarn', 'gauge', 'folder', 'chart', 'project'] as const;
export type EntityKind = (typeof ENTITY_KINDS)[number];

export interface EntityByKind {
  yarn: Yarn;
  gauge: Gauge;
  folder: Folder;
  chart: Chart;
  project: KnitProject;
}

/** What can go to the Recently deleted bin (owner 2026-12-06). Folders are not kept: their contents move up. */
export const TRASH_KINDS = ['chart', 'project', 'yarn', 'gauge'] as const;
export type TrashKind = (typeof TRASH_KINDS)[number];

/** A chart (or project snapshot) palette color that was linked to a deleted yarn. */
export interface TrashColorLink { paletteId: number; hex: string; yarnColorId?: UUID }

/** What pointed to a deleted yarn or gauge, so Restore can link it again (owner 2026-12-06). */
export interface TrashLinks {
  /** Yarn: chart palette colors linked to it. */
  charts?: { id: UUID; colors: TrashColorLink[] }[];
  /** Yarn: gauges made with it. */
  gauges?: UUID[];
  /** Yarn: projects that listed it, their snapshot colors and chosen colors. Gauge: projects using it. */
  projects?: { id: UUID; yarn?: boolean; colors?: TrashColorLink[]; yarnColorIds?: UUID[]; gaugeId?: boolean; snapshot?: boolean }[];
  /** Gauge: charts whose gauge numbers came from it. */
  gaugeCharts?: UUID[];
}

/** An item in the bin; removed for good TRASH_DAYS after deletedAt. Not part of backups. */
export interface TrashEntry<K extends TrashKind = TrashKind> {
  kind: K;
  entityId: UUID;
  deletedAt: IsoDate;
  data: EntityByKind[K];
  links?: TrashLinks;
}

/** One slot per entity id, overwritten each time (plan §5.6, BKP-03). */
export interface PreviousVersion<K extends EntityKind = EntityKind> {
  kind: K;
  entityId: UUID;
  savedAt: IsoDate;
  data: EntityByKind[K];
}

export const LANGUAGES = ['en', 'zh-CN'] as const;
export type AppLanguage = (typeof LANGUAGES)[number];
export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];
export const LENGTH_UNITS = ['cm', 'in'] as const;
export type LengthUnit = (typeof LENGTH_UNITS)[number];

/** Single record, not exported as an entity. */
export interface AppSettings {
  schemaVersion: number;
  language: AppLanguage;
  theme: Theme;
  lengthUnit: LengthUnit;
  guideThickness: number;
  keepAwake: boolean;
  /** 0 = reminder off. */
  backupReminderDays: number;
  lastBackupAt?: IsoDate;
  lastChangeAt?: IsoDate;
  /** When the app first ran on this device; the backup reminder counts from here until the first backup. */
  firstRunAt?: IsoDate;
  /** "Later" on the backup reminder; it counts from here again (BKP-04). */
  backupReminderDismissedAt?: IsoDate;
  screenLockEnabled: boolean;
  /** Tracker: go to the next row automatically when all units are done (KNT-09). Default off. */
  autoAdvance: boolean;
}
