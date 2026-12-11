import { describe, expect, it } from 'vitest';
import { folderHash, parseFolder, parseSub, parseTab, tabHash, TABS } from '../../src/ui/app/routes';

describe('tab routes', () => {
  it.each([
    ['', 'design'],
    ['#', 'design'],
    ['#/', 'design'],
    ['#/library/yarns', 'library'],
    ['#/knit', 'knit'],
    ['#knit', 'knit'],
    ['#/design/abc', 'design'],
    ['#/settings?x=1', 'settings'],
    ['#/nope', 'design'],
  ])('%s -> %s', (hash, tab) => {
    expect(parseTab(hash)).toBe(tab);
  });

  it('orders the tabs Design, Knit, Library, Settings', () => {
    expect([...TABS]).toEqual(['design', 'knit', 'library', 'settings']);
  });

  it('round-trips every tab', () => {
    for (const tab of TABS) expect(parseTab(tabHash(tab))).toBe(tab);
  });
});

describe('folder routes (owner 2026-12-11)', () => {
  it('keeps the open folder in the query part', () => {
    const h = folderHash('design', 'f-1');
    expect(h).toBe('#/design?folder=f-1');
    expect(parseTab(h)).toBe('design');
    expect(parseSub(h)).toBe('');
    expect(parseFolder(h)).toBe('f-1');
  });

  it('has no folder on the main list or an open chart', () => {
    expect(folderHash('knit', null)).toBe('#/knit');
    expect(parseFolder('#/knit')).toBeNull();
    expect(parseFolder('#/design/abc')).toBeNull();
    expect(parseFolder('#/design?folder=')).toBeNull();
  });
});
