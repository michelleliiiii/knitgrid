export const TABS = ['library', 'design', 'knit', 'settings'] as const;
export type Tab = (typeof TABS)[number];
export const DEFAULT_TAB: Tab = 'library';

/** "#/knit" -> "knit". Unknown or empty hashes fall back to the Library tab. */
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
