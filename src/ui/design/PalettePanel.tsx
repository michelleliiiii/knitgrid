import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { stateEdit } from '../../core/chart/edits';
import { addColor, changeBackground, editColor, isColorUsed, removeColor } from '../../core/chart/palette';
import type { OpResult } from '../../core/chart/result';
import { isHexColor } from '../../core/model/color';
import type { Chart, PaletteColor } from '../../core/model/types';
import { useEditor } from '../../state/editorStore';
import { choiceKey, findChoice, paletteChoiceKey, paletteLink, useYarnColorChoices } from '../library/yarnChoice';
import { ColorField, SelectField } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';

type Mode = { kind: 'list' } | { kind: 'edit'; color: PaletteColor } | { kind: 'remove'; color: PaletteColor } | { kind: 'add' };
const NO_YARN = '__none__';

/**
 * Palette panel (ED-14, plan §5.4): add a color (from a yarn or a hex value),
 * edit a color, make a color the background, remove a color (with a
 * replacement when cells use it). Each change is one undo step.
 */
export function PalettePanel({ chart, onClose }: { chart: Chart; onClose: () => void }) {
  const { t } = useTranslation('design');
  const choices = useYarnColorChoices();
  const toast = useToast((s) => s.show);
  const [mode, setMode] = useState<Mode>({ kind: 'list' });
  const [hex, setHex] = useState('#2F8FD8');
  const [yarnId, setYarnId] = useState(NO_YARN);
  const [replacement, setReplacement] = useState('');
  /** A refusal shown inside the open sheet, where the user is looking (owner 2026-12-09), not behind it. */
  const [sheetError, setSheetError] = useState<string | null>(null);
  const dk = chart.type === 'double-knitting';

  const apply = (r: OpResult) => {
    if (!r.ok) { toast(t(`palette.errors.${r.error}`), 'error'); return false; }
    useEditor.getState().perform(stateEdit(chart, r.content));
    return true;
  };

  // Each color of each yarn is a choice, "Merino · Red" (owner 2026-12-06).
  const yarn = findChoice(choices, yarnId);
  const link = yarn ? paletteLink(yarn) : {};
  const chosenHex = yarn ? yarn.color.hex : hex;
  const yarnOptions = [{ value: NO_YARN, label: t('palette.customColor') },
    ...choices.map((c) => ({ value: choiceKey(c.yarn.id, c.color.id), label: c.label }))];

  if (mode.kind === 'edit' || mode.kind === 'add') {
    const editing = mode.kind === 'edit';
    const editId = editing ? mode.color.id : null;
    // A color already in the palette is refused (plan §5.4); say so right here, in the sheet.
    const duplicate = (yarn || isHexColor(hex))
      && chart.palette.some((p) => p.id !== editId && p.hex.toUpperCase() === chosenHex.toUpperCase());
    const shownError = duplicate ? t('palette.errors.duplicateHex') : sheetError;
    const close = () => { setSheetError(null); setMode({ kind: 'list' }); };
    return (
      <Sheet open title={editing ? t('palette.editTitle') : t('palette.addTitle')} onClose={close}
        submitDisabled={(!yarn && !isHexColor(hex)) || duplicate}
        onSubmit={() => {
          const r = editing ? editColor(chart, mode.color.id, chosenHex, link) : addColor(chart, chosenHex, link);
          if (!r.ok) { setSheetError(t(`palette.errors.${r.error}`)); return; }
          useEditor.getState().perform(stateEdit(chart, r.content));
          close();
        }}>
        <SelectField label={t('palette.fromYarn')} value={yarnId} onChange={(v) => { setYarnId(v); setSheetError(null); }} options={yarnOptions} />
        {!yarn && <ColorField label={t('palette.hex')} value={hex} onChange={(v) => { setHex(v); setSheetError(null); }} pickLabel={t('palette.pick')} />}
        {shownError && <p className="kg-field__error" role="alert">{shownError}</p>}
        {editing && <p className="kg-note">{t('palette.editNote')}</p>}
      </Sheet>
    );
  }

  if (mode.kind === 'remove') {
    const used = isColorUsed(chart, mode.color.id);
    const others = chart.palette.filter((p) => p.id !== mode.color.id);
    return (
      <Sheet open title={t('palette.removeTitle')} onClose={() => setMode({ kind: 'list' })}
        submitLabel={t('palette.remove')} submitDisabled={used && replacement === ''}
        onSubmit={() => {
          const r = removeColor(chart, mode.color.id, used ? Number(replacement) : undefined);
          if (!r.ok) { setSheetError(t(`palette.errors.${r.error}`)); return; }
          useEditor.getState().perform(stateEdit(chart, r.content));
          setSheetError(null);
          setMode({ kind: 'list' });
        }}>
        <p>{used ? t('palette.removeUsed') : t('palette.removeUnused')}</p>
        {sheetError && <p className="kg-field__error" role="alert">{sheetError}</p>}
        {used && (
          <SelectField label={t('palette.replaceWith')} value={replacement} onChange={setReplacement}
            options={[{ value: '', label: t('palette.choose') }, ...others.map((p) => ({ value: String(p.id), label: p.name ?? p.hex }))]} />
        )}
      </Sheet>
    );
  }

  return (
    <Sheet open title={t('palette.title')} onClose={onClose}>
      <ul className="kg-list">
        {chart.palette.map((p) => {
          const bg = p.id === chart.backgroundColorId;
          const used = isColorUsed(chart, p.id);
          return (
            <li key={p.id} className="kg-row kg-row--static kg-palette-row">
              <span className="kg-swatch" style={{ background: p.hex }} aria-hidden="true" />
              <span className="kg-row__main">
                <span className="kg-row__title">{p.name ?? p.hex}</span>
                <span className="kg-row__sub">{[p.hex, bg ? t('palette.isBackground') : null].filter(Boolean).join(' · ')}</span>
              </span>
              <span className="kg-palette-row__actions">
                <button type="button" className="kg-btn kg-btn--small"
                  onClick={() => { setHex(p.hex); setYarnId(paletteChoiceKey(p) || NO_YARN); setMode({ kind: 'edit', color: p }); }}>
                  {t('palette.edit')}
                </button>
                {!bg && (
                  <button type="button" className="kg-btn kg-btn--small" disabled={used}
                    title={used ? t('palette.backgroundNeedsUnused') : undefined}
                    onClick={() => apply(changeBackground(chart, p.id))}>
                    {t('palette.makeBackground')}
                  </button>
                )}
                {!bg && !dk && (
                  <button type="button" className="kg-btn kg-btn--small kg-btn--danger-plain"
                    onClick={() => { setReplacement(''); setMode({ kind: 'remove', color: p }); }}>
                    {t('palette.remove')}
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {dk ? (
        <p className="kg-note">{t('palette.dkFixed')}</p>
      ) : (
        <button type="button" className="kg-btn kg-btn--primary kg-palette-add"
          onClick={() => { setHex('#2F8FD8'); setYarnId(NO_YARN); setMode({ kind: 'add' }); }}>
          {t('palette.add')}
        </button>
      )}
      <p className="kg-note">{t('palette.backgroundRule')}</p>
    </Sheet>
  );
}
