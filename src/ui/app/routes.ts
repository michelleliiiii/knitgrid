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
