/** A small rectangle with the real cell proportion (width : height = aspect), for gauges. */
export function CellShape({ aspect, size = 28 }: { aspect: number; size?: number }) {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const w = a >= 1 ? size : size * a;
  const h = a >= 1 ? size / a : size;
  return (
    <span className="kg-cellshape" style={{ width: size, height: size }} aria-hidden="true">
      <span className="kg-cellshape__cell" style={{ width: w, height: h }} />
    </span>
  );
}
