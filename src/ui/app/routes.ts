/** Owner 2026-12-06: Design and Knit side by side first, then Library (yarns, gauges), then Settings. */
export const TABS = ['design', 'knit', 'library', 'settings'] as const;
export type Tab = (typeof TABS)[number];
export const DEFAULT_TAB: Tab = 'design';

/** "#/knit" -> "knit". Unknown or empty hashes fall back to the Design tab. */
export function parseTab(hash: string): Tab {
  const name = hash.replace(/^#\/?/, '').split(/[/?]/)[0] ?? '';
  return (TABS as readonly string[]).includes(name) ? (name as Tab) : DEFAULT_TAB;
}

export function tabHash(tab: Tab): string {
  return `#/${tab}`;
}

/** Second part of the hash: "#/library/yarns" -> "yarns" (or "" when absent). */
export function parseSub(hash: string): string {
  return hash.replace(/^#\/?/, '').split(/[?]/)[0]?.split('/')[1] ?? '';
}
