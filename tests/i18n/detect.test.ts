import { describe, expect, it } from 'vitest';
import { detectLanguage } from '../../src/i18n/detect';

describe('detectLanguage (SET-01)', () => {
  it.each([
    [['en-US'], 'en'],
    [['zh-CN'], 'zh-CN'],
    [['zh-Hans-CN', 'en'], 'zh-CN'],
    [['zh-TW'], 'zh-CN'],
    [['ZH'], 'zh-CN'],
    [['fr-FR', 'zh-CN'], 'zh-CN'],
    [['fr-FR', 'de'], 'en'],
    [['en-GB', 'zh-CN'], 'en'],
    [[], 'en'],
  ] as const)('%j -> %s', (prefs, expected) => {
    expect(detectLanguage(prefs)).toBe(expected);
  });
});
