// I18N-05: every key in en exists in zh-CN and vice versa; empty strings fail.
import { describe, expect, it } from 'vitest';
import { NAMESPACES, resources } from '../../src/i18n/resources';

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(tree)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out.set(key, v);
    else for (const [kk, vv] of flatten(v, key)) out.set(kk, vv);
  }
  return out;
}

function placeholders(s: string): string[] {
  return [...s.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1] ?? '').sort();
}

describe('i18n key parity (I18N-05)', () => {
  for (const ns of NAMESPACES) {
    const en = flatten(resources.en[ns] as Tree);
    const zh = flatten(resources['zh-CN'][ns] as Tree);

    it(`${ns}: same keys in en and zh-CN`, () => {
      expect([...zh.keys()].sort()).toEqual([...en.keys()].sort());
    });

    it(`${ns}: no empty translations`, () => {
      for (const [key, value] of [...en, ...zh]) {
        expect(value.trim(), `${ns}:${key}`).not.toBe('');
      }
    });

    it(`${ns}: same {{placeholders}} in both languages`, () => {
      for (const [key, value] of en) {
        expect(placeholders(zh.get(key) ?? ''), `${ns}:${key}`).toEqual(placeholders(value));
      }
    });
  }
});
