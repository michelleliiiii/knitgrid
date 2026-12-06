// Picking a yarn color (owner 2026-12-06: a yarn can have several colors).
// A choice is identified in selects and lists by "yarnId/colorId".

import { useMemo } from 'react';
import { yarnColorChoices, type YarnColorChoice } from '../../core/library/yarns';
import type { PaletteColor, UUID } from '../../core/model/types';
import { useLibrary } from '../../state/libraryStore';

export const choiceKey = (yarnId: UUID, colorId: UUID) => `${yarnId}/${colorId}`;

/** Every color of every yarn, yarns sorted by name ("Merino · Red", "Merino · White", …). */
export function useYarnColorChoices(): YarnColorChoice[] {
  const yarns = useLibrary((s) => s.yarns);
  return useMemo(() => yarnColorChoices([...yarns].sort((a, b) => a.name.localeCompare(b.name))), [yarns]);
}

export function findChoice(choices: readonly YarnColorChoice[], key: string): YarnColorChoice | undefined {
  return choices.find((c) => choiceKey(c.yarn.id, c.color.id) === key);
}

/** The key of the yarn color a palette color links to, or '' when it has none. */
export function paletteChoiceKey(p: Pick<PaletteColor, 'yarnId' | 'yarnColorId'>): string {
  return p.yarnId && p.yarnColorId ? choiceKey(p.yarnId, p.yarnColorId) : '';
}

/** The link stored on a palette color for a chosen yarn color. */
export function paletteLink(c: YarnColorChoice): { yarnId: UUID; yarnColorId: UUID; name: string } {
  return { yarnId: c.yarn.id, yarnColorId: c.color.id, name: c.label };
}
