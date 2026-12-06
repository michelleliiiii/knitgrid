import { useTranslation } from 'react-i18next';
import { stateEdit, type ChartContent } from '../../core/chart/edits';
import type { OpResult } from '../../core/chart/result';
import type { Chart } from '../../core/model/types';
import { useEditor } from '../../state/editorStore';
import { useSelection } from '../../state/selectionStore';
import { useToast } from '../components/Toast';

/** Apply a structural result as one undo step, or show why it was refused. */
export function useApply(chart: Chart) {
  const { t } = useTranslation('design');
  const toast = useToast((s) => s.show);
  return (r: OpResult | ChartContent): boolean => {
    const result: OpResult = 'ok' in r ? r : { ok: true, content: r };
    if (!result.ok) { toast(t(`palette.errors.${result.error}`), 'error'); return false; }
    useEditor.getState().perform(stateEdit(chart, result.content));
    useSelection.getState().setRect(null);
    return true;
  };
}
