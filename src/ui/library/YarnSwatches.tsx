import type { Yarn } from '../../core/model/types';

/** A yarn's colors as a small row of swatches (several colors per yarn, owner 2026-12-06). */
export function YarnSwatches({ yarn, max = 6, small = false }: { yarn: Yarn; max?: number; small?: boolean }) {
  const shown = yarn.colors.slice(0, max);
  return (
    <span className="kg-yarn-swatches" aria-hidden="true">
      {shown.map((c) => <span key={c.id} className={`kg-swatch${small ? ' kg-swatch--small' : ''}`} style={{ background: c.hex }} />)}
      {yarn.colors.length > max && <span className="kg-yarn-swatches__more">+{yarn.colors.length - max}</span>}
    </span>
  );
}
