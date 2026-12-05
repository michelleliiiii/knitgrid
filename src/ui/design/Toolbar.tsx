import { useTranslation } from 'react-i18next';
import { TOOLS } from '../../core/chart/tools';
import { useTools } from '../../state/toolStore';
import { TOOL_ICONS } from './toolIcons';

/** The tool bar at the bottom, in the thumb zone (plan §4.6, §7.2). */
export function Toolbar() {
  const { t } = useTranslation('design');
  const tool = useTools((s) => s.tool);
  const setTool = useTools((s) => s.setTool);
  return (
    <div className="kg-toolbar-tools" role="toolbar" aria-label={t('tools.label')}>
      {TOOLS.map((id) => {
        const ToolIcon = TOOL_ICONS[id];
        return (
          <button key={id} type="button" className="kg-tool" aria-pressed={tool === id} onClick={() => setTool(id)}>
            <ToolIcon />
            <span className="kg-tool__label">{t(`tools.${id}`)}</span>
          </button>
        );
      })}
    </div>
  );
}
