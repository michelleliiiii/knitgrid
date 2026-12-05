import enCommon from './en/common.json';
import enLibrary from './en/library.json';
import enDesign from './en/design.json';
import enKnit from './en/knit.json';
import enSettings from './en/settings.json';
import zhCommon from './zh-CN/common.json';
import zhLibrary from './zh-CN/library.json';
import zhDesign from './zh-CN/design.json';
import zhKnit from './zh-CN/knit.json';
import zhSettings from './zh-CN/settings.json';

export const NAMESPACES = ['common', 'library', 'design', 'knit', 'settings'] as const;
export type Namespace = (typeof NAMESPACES)[number];

// Bundled with the app so translations work offline (plan 4.4: no network).
export const resources = {
  en: { common: enCommon, library: enLibrary, design: enDesign, knit: enKnit, settings: enSettings },
  'zh-CN': { common: zhCommon, library: zhLibrary, design: zhDesign, knit: zhKnit, settings: zhSettings },
} as const;
