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

/** i18next plural forms: "key_one", "key_other"... Languages need different forms, so compare the base key. */
const PLURAL = /_(zero|one|two|few|many|other)$/;
const baseKeys = (m: Map<string, string>) => [...new Set([...m.keys()].map((k) => k.replace(PLURAL, '')))].sort();

describe('i18n key parity (I18N-05)', () => {
  for (const ns of NAMESPACES) {
    const en = flatten(resources.en[ns] as Tree);
    const zh = flatten(resources['zh-CN'][ns] as Tree);

    it(`${ns}: same keys in en and zh-CN`, () => {
      expect(baseKeys(zh)).toEqual(baseKeys(en));
    });

    it(`${ns}: no empty translations`, () => {
      for (const [key, value] of [...en, ...zh]) {
        expect(value.trim(), `${ns}:${key}`).not.toBe('');
      }
    });

    it(`${ns}: same {{placeholders}} in both languages`, () => {
      for (const [key, value] of en) {
        const other = zh.get(key) ?? zh.get(key.replace(PLURAL, '_other')) ?? '';
        expect(placeholders(other), `${ns}:${key}`).toEqual(placeholders(value));
      }
    });

    it(`${ns}: every plural key has an "_other" form`, () => {
      for (const m of [en, zh]) {
        for (const key of m.keys()) if (PLURAL.test(key)) expect(m.has(key.replace(PLURAL, '_other')), `${ns}:${key}`).toBe(true);
      }
    });
  }
});
