import { useTranslation } from 'react-i18next';
import { buttonFor, TOOL_BUTTONS, type ToolButton } from '../../core/chart/tools';
import { centreAxes } from '../../core/chart/mirror';
import type { Size } from '../../core/chart/geometry';
import { useTools } from '../../state/toolStore';
import { PickIcon, TOOL_ICONS } from './toolIcons';

/**
 * The tool bar at the bottom, in the thumb zone (plan §4.6, §7.2). Six buttons
 * (owner's layout, 2026-12-05): Pen (the background color is the eraser),
 * Fill / Pick, Insert, Select, Mirror, Transform.
 */
export function Toolbar({ chart }: { chart: Size }) {
  const { t } = useTranslation('design');
  const tool = useTools((s) => s.tool);
  const mirror = useTools((s) => s.mirror);
  const active = buttonFor(tool);
  const choose = (id: ToolButton) => {
    const tools = useTools.getState();
    if (id === active) return;
    tools.setTool(id);
    // Opening Mirror with no axis on turns on the vertical axis through the middle.
    if (id === 'mirror' && tools.mirror.x2 === null && tools.mirror.y2 === null) {
      tools.setMirror({ x2: centreAxes(chart).x2, y2: null });
    }
  };
  return (
    <div className="kg-toolbar-tools" role="toolbar" aria-label={t('tools.label')}>
      {TOOL_BUTTONS.map((id) => {
        const pick = id === 'fill' && tool === 'eyedropper';
        const ToolIcon = pick ? PickIcon : TOOL_ICONS[id];
        const mirrorOn = id === 'mirror' && (mirror.x2 !== null || mirror.y2 !== null);
        return (
          <button key={id} type="button" className="kg-tool" aria-pressed={active === id} onClick={() => choose(id)}>
            <ToolIcon />
            <span className="kg-tool__label">{t(pick ? 'tools.eyedropper' : `tools.${id}`)}</span>
            {mirrorOn && <span className="kg-tool__dot" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}
