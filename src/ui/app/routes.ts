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

/**
 * Open folder in the hash: "#/design?folder=<id>" (owner 2026-12-11). Each folder
 * is its own history step, so the browser back button, Android back, the mouse
 * back button and Safari's edge swipe go up one folder.
 */
export function parseFolder(hash: string): string | null {
  const query = hash.split('?')[1];
  if (!query) return null;
  return new URLSearchParams(query).get('folder') || null;
}

export function folderHash(tab: Tab, folderId: string | null): string {
  return folderId ? `${tabHash(tab)}?folder=${encodeURIComponent(folderId)}` : tabHash(tab);
}
