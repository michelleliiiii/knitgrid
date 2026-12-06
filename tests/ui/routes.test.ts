import { describe, expect, it } from 'vitest';
import { parseTab, tabHash, TABS } from '../../src/ui/app/routes';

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
