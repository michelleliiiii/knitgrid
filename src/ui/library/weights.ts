import type { TFunction } from 'i18next';
import { isWeightCode } from '../../core/library/yarns';

/** Picker codes are translated (I18N-03); free text is shown as typed. */
export function weightLabel(weight: string, t: TFunction<'library'>): string {
  return isWeightCode(weight) ? t(`yarns.weights.${weight}`) : weight;
}
