import { useState } from 'react';
import { findYarnColor, yarnColorLabel } from '../../core/library/yarns';
import { useTranslation } from 'react-i18next';
import type { Chart } from '../../core/model/types';
import { pngFileName, type PngOptions } from '../../core/view/pngLayout';
import { useLibrary } from '../../state/libraryStore';
import { useSettings } from '../../state/settingsStore';
import { Toggle } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { renderChartPng, shareOrDownload } from './exportPng';

/** ED-22: PNG of the flattened chart with optional grid, guide lines, numbers and color key. */
export function ExportPngSheet({ chart, onClose }: { chart: Chart; onClose: () => void }) {
  const { t } = useTranslation('design');
  const yarns = useLibrary((s) => s.yarns);
  const guideThickness = useSettings((s) => s.settings?.guideThickness ?? 2);
  const toast = useToast((s) => s.show);
  const [o, setO] = useState<PngOptions>({ grid: true, guides: true, numbers: true, key: true });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof PngOptions) => (v: boolean) => setO((x) => ({ ...x, [k]: v }));

  const run = async () => {
    setBusy(true);
    try {
      const canvas = renderChartPng(chart, o, guideThickness, (id, colorId) => { const { yarn, color } = findYarnColor(yarns, id, colorId); return yarn ? yarnColorLabel(yarn, color) : undefined; },
        { stitches: (n) => t('stats.stitchCount', { count: n }) });
      const result = await shareOrDownload(canvas, pngFileName(chart.name));
      if (result !== 'cancelled') { toast(t(result === 'shared' ? 'png.shared' : 'png.saved')); onClose(); }
    } catch (e) {
      console.error(e);
      toast(t('png.failed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open title={t('png.title')} onClose={onClose} onSubmit={() => void run()} submitLabel={t('png.export')} submitDisabled={busy}>
      <Toggle label={t('png.grid')} checked={o.grid} onChange={set('grid')} />
      <Toggle label={t('png.guides')} checked={o.guides} onChange={set('guides')} />
      <Toggle label={t('png.numbers')} checked={o.numbers} onChange={set('numbers')} />
      <Toggle label={t('png.key')} checked={o.key} onChange={set('key')} />
      <p className="kg-muted">{t('png.note')}</p>
    </Sheet>
  );
}
