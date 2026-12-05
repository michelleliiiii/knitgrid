import { describe, expect, it } from 'vitest';
import { createFolder } from '../../../src/core/model/factories';
import { checkFolderName, isFolderNameTaken } from '../../../src/core/model/folders';
import { at, uid } from '../../fixtures/example';

const folders = [createFolder({ id: uid(1), now: at(0) }, 'Scarf'), createFolder({ id: uid(2), now: at(0) }, 'Hats')];

describe('folder names (owner decision: case-sensitive, no exact duplicates)', () => {
  it('forbids an exactly equal name', () => {
    expect(isFolderNameTaken('Scarf', folders)).toBe(true);
    expect(checkFolderName('Scarf', folders)).toBe('taken');
  });

  it('ignores spaces at the start and end only', () => {
    expect(checkFolderName('  Scarf ', folders)).toBe('taken');
    expect(checkFolderName('Sc arf', folders)).toBeNull();
  });

  it('is case-sensitive: "scarf" and "SCARF" are allowed next to "Scarf"', () => {
    expect(checkFolderName('scarf', folders)).toBeNull();
    expect(checkFolderName('SCARF', folders)).toBeNull();
  });

  it('renaming a folder to its own name is fine; to another folder\'s name is not', () => {
    expect(checkFolderName('Scarf', folders, uid(1))).toBeNull();
    expect(checkFolderName('Hats', folders, uid(1))).toBe('taken');
  });

  it('refuses an empty name', () => {
    expect(checkFolderName('   ', folders)).toBe('empty');
  });
});

describe('uniqueFolderName', () => {
  it('returns the name when free, else the first free "(n)"', async () => {
    const { uniqueFolderName } = await import('../../../src/core/model/folders');
    expect(uniqueFolderName('Socks', folders)).toBe('Socks');
    expect(uniqueFolderName('Scarf', folders)).toBe('Scarf (2)');
    const more = [...folders, createFolder({ id: uid(3), now: at(0) }, 'Scarf (2)')];
    expect(uniqueFolderName('Scarf', more)).toBe('Scarf (3)');
  });
});
