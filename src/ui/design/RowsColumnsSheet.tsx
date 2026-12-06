import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { contentOf } from '../../core/chart/edits';
import { deleteColumns, deleteRows, insertColumns, insertRows } from '../../core/chart/structure';
import { xForColumn, yForRow } from '../../core/knit/coords';
import type { Chart } from '../../core/model/types';
import { Segmented, TextField, Toggle } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useApply } from './EditMenu';

type What = 'rows' | 'columns';
type Action = 'before' | 'after' | 'delete';
const digits = (v: string) => v.replace(/\D/g, '').slice(0, 4);

/**
 * Insert or delete rows and columns (ED-11), using knitting numbers: row 1 is
 * the bottom row, column 1 is on the start side. New cells are background, or
 * missing stitches on request in Simple charts (A-20).
 */
export function RowsColumnsSheet({ chart, onClose }: { chart: Chart; onClose: () => void }) {
  const { t } = useTranslation('design');
  const apply = useApply(chart);
  const [what, setWhat] = useState<What>('rows');
  const [action, setAction] = useState<Action>('before');
  const [at, setAt] = useState('1');
  const [count, setCount] = useState('1');
  const [to, setTo] = useState('1');
  const [missing, setMissing] = useState(false);

  const size = what === 'rows' ? chart.height : chart.width;
  const n = Number(at), k = Number(count), m = Number(to);
  const inRange = (v: number) => Number.isInteger(v) && v >= 1 && v <= size;
  const valid = action === 'delete' ? inRange(n) && inRange(m) : inRange(n) && k >= 1;

  const run = () => {
    const c = contentOf(chart);
    const opts = { fillMissing: missing };
    if (what === 'rows') {
      if (action === 'delete') {
        const lo = Math.min(n, m), hi = Math.max(n, m);
        return apply(deleteRows(c, yForRow(hi, chart.height), hi - lo + 1));
      }
      const y = yForRow(n, chart.height);
      return apply(insertRows(c, action === 'before' ? y : y + 1, k, opts));
    }
    if (action === 'delete') {
      const a = xForColumn(n, chart.width, chart.startSide), b = xForColumn(m, chart.width, chart.startSide);
      return apply(deleteColumns(c, Math.min(a, b), Math.abs(a - b) + 1));
    }
    const x = xForColumn(n, chart.width, chart.startSide);
    return apply(insertColumns(c, action === 'before' ? x : x + 1, k, opts));
  };

  const actionLabels: Record<What, Record<Action, string>> = {
    rows: { before: t('rows.above'), after: t('rows.below'), delete: t('rows.delete') },
    columns: { before: t('rows.leftOf'), after: t('rows.rightOf'), delete: t('rows.delete') },
  };

  return (
    <Sheet open title={t('edit.rowsColumns')} onClose={onClose} submitLabel={t('rows.apply')} submitDisabled={!valid}
      onSubmit={() => { if (run()) onClose(); }}>
      <Segmented label={t('rows.what')} hideLabel value={what} onChange={setWhat}
        options={[{ value: 'rows', label: t('rows.rows') }, { value: 'columns', label: t('rows.columns') }]} />
      <Segmented label={t('rows.action')} hideLabel value={action} onChange={setAction}
        options={(['before', 'after', 'delete'] as const).map((a) => ({ value: a, label: actionLabels[what][a] }))} />
      {action === 'delete' ? (
        <div className="kg-field-row">
          <TextField label={what === 'rows' ? t('rows.fromRow') : t('rows.fromColumn')} value={at} onChange={setAt}
            normalize={digits} inputMode="decimal" maxLength={4} />
          <TextField label={what === 'rows' ? t('rows.toRow') : t('rows.toColumn')} value={to} onChange={setTo}
            normalize={digits} inputMode="decimal" maxLength={4} />
        </div>
      ) : (
        <div className="kg-field-row">
          <TextField label={what === 'rows' ? t('rows.row') : t('rows.column')} value={at} onChange={setAt}
            normalize={digits} inputMode="decimal" maxLength={4} />
          <TextField label={t('rows.count')} value={count} onChange={setCount} normalize={digits} inputMode="decimal" maxLength={4} />
        </div>
      )}
      <p className="kg-note">{what === 'rows' ? t('rows.rowHint', { max: size }) : t('rows.columnHint', { max: size })}</p>
      {action !== 'delete' && chart.type === 'simple' && (
        <Toggle label={t('rows.fillMissing')} checked={missing} onChange={setMissing} />
      )}
    </Sheet>
  );
}
