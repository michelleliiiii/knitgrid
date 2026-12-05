import { describe, expect, it } from 'vitest';
import { parseTab, tabHash, TABS } from '../../src/ui/app/routes';

describe('tab routes', () => {
  it.each([
    ['', 'library'],
    ['#', 'library'],
    ['#/', 'library'],
    ['#/knit', 'knit'],
    ['#knit', 'knit'],
    ['#/design/abc', 'design'],
    ['#/settings?x=1', 'settings'],
    ['#/nope', 'library'],
  ])('%s -> %s', (hash, tab) => {
    expect(parseTab(hash)).toBe(tab);
  });

  it('round-trips every tab', () => {
    for (const tab of TABS) expect(parseTab(tabHash(tab))).toBe(tab);
  });
});
