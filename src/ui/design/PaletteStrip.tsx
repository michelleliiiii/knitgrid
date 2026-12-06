import { useTranslation } from 'react-i18next';
import { paintsWithPen } from '../../core/chart/tools';
import { NO_STITCH } from '../../core/model/constants';
import type { Chart } from '../../core/model/types';
import { useTools } from '../../state/toolStore';
import { LockIcon } from './toolIcons';

/**
 * Palette strip (ED-14, D-05, NS-03): one tap selects the pen color. The
 * background swatch is locked (it cannot be removed) and is the eraser: the
 * pen with the background color. Simple charts also show a hatched Missing
 * swatch. Choosing a color while Pick, Mirror or Transform is active switches
 * to the pen.
 */
export function PaletteStrip({ chart, onEdit }: { chart: Chart; onEdit: () => void }) {
  const { t } = useTranslation('design');
  const { tool, pen, setPen, setTool } = useTools();
  const choose = (v: number) => { setPen(v); if (!paintsWithPen(tool)) setTool('pen'); };

  return (
    <div className="kg-palette" role="radiogroup" aria-label={t('palette.label')}>
      {chart.palette.map((p) => {
        const bg = p.id === chart.backgroundColorId;
        const name = bg ? t('palette.background', { name: p.name ?? p.hex }) : (p.name ?? p.hex);
        return (
          <button key={p.id} type="button" role="radio" aria-checked={pen === p.id}
            className={`kg-palette__swatch${bg ? ' kg-palette__swatch--bg' : ''}`}
            style={{ background: p.hex }} title={name} aria-label={name}
            onClick={() => choose(p.id)}>
            {bg && <span className="kg-palette__lock"><LockIcon /></span>}
          </button>
        );
      })}
      {chart.type === 'simple' && (
        <button type="button" role="radio" aria-checked={pen === NO_STITCH}
          className="kg-palette__swatch kg-palette__swatch--missing" aria-label={t('palette.missing')} title={t('palette.missing')}
          onClick={() => choose(NO_STITCH)} />
      )}
      <button type="button" className="kg-palette__edit" onClick={onEdit}>{t('palette.edit')}</button>
    </div>
  );
}
