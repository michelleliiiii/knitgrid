import { useEffect, useRef, useState } from 'react';
import { clampRegion, type Region } from '../../core/importexport/pixelArt';
import type { DecodedImage } from './imageFile';

interface Props {
  image: DecodedImage;
  region: Region;
  onChange: (r: Region) => void;
  label: string;
}

type Grab = { kind: 'move' | 'nw' | 'ne' | 'sw' | 'se'; start: { x: number; y: number }; region: Region; el: HTMLElement; pointerId: number };

const HANDLE = 28;
/** Room around the picture so corner handles are fully visible even at the picture's edge. */
const PAD = HANDLE / 2 + 2;

/**
 * IMP-01: the picture with a rectangle over the artwork. Drag inside the
 * rectangle to move it, drag a corner handle to resize it. Works with one
 * finger or the mouse; coordinates are image pixels.
 */
export function RegionPicker({ image, region, onChange, label }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scale, setScale] = useState(1);
  const grab = useRef<Grab | null>(null);
  /** Fingers on the picker. With two, the drag stops and the browser's own pinch zoom takes over. */
  const touches = useRef(new Set<number>());

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    cv.width = image.width;
    cv.height = image.height;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
  }, [image]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const w = e!.contentRect.width;
      setScale(Math.max(0.01, Math.min((w - 2 * PAD) / image.width, 360 / image.height, 12)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [image]);

  const toImage = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  };

  /** Starts a drag; the element's data-kind says what is dragged (the frame or a corner). */
  const down = (e: React.PointerEvent<HTMLElement>) => {
    if (touches.current.size > 1) return; // second finger: a pinch, never a drag
    e.preventDefault();
    e.stopPropagation();
    const kind = (e.currentTarget.dataset.kind ?? 'move') as Grab['kind'];
    e.currentTarget.setPointerCapture?.(e.pointerId);
    grab.current = { kind, start: toImage(e), region, el: e.currentTarget, pointerId: e.pointerId };
  };
  const move = (e: React.PointerEvent) => {
    const g = grab.current;
    if (!g || touches.current.size > 1) return;
    const p = toImage(e);
    const dx = p.x - g.start.x, dy = p.y - g.start.y;
    const r = g.region;
    let next: Region;
    if (g.kind === 'move') {
      next = {
        x: Math.min(image.width - r.width, Math.max(0, r.x + dx)),
        y: Math.min(image.height - r.height, Math.max(0, r.y + dy)), width: r.width, height: r.height,
      };
    } else {
      let x0 = r.x, y0 = r.y, x1 = r.x + r.width, y1 = r.y + r.height;
      if (g.kind.includes('w')) x0 = Math.min(x1 - 1, Math.max(0, x0 + dx));
      if (g.kind.includes('e')) x1 = Math.max(x0 + 1, Math.min(image.width, x1 + dx));
      if (g.kind.includes('n')) y0 = Math.min(y1 - 1, Math.max(0, y0 + dy));
      if (g.kind.includes('s')) y1 = Math.max(y0 + 1, Math.min(image.height, y1 + dy));
      next = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    }
    onChange(clampRegion(image, next));
  };
  /** Two fingers: drop the drag and its pointer capture so the page can pinch-zoom in and out. */
  const stopDrag = () => {
    const g = grab.current;
    grab.current = null;
    try { g?.el.releasePointerCapture?.(g.pointerId); } catch { /* not captured */ }
  };
  const up = (e: React.PointerEvent) => { touches.current.delete(e.pointerId); grab.current = null; };

  const s = scale;
  return (
    <div ref={box} className="kg-region">
      {/* The handles sit in their own layer outside the clipped picture, so they are
          fully visible from the start, when the frame covers the whole picture. */}
      <div className="kg-region__outer" style={{ padding: PAD }} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onPointerDownCapture={(e) => {
          if (e.pointerType === 'touch') touches.current.add(e.pointerId);
          if (touches.current.size > 1) stopDrag();
        }}>
        <div className="kg-region__frame" style={{ width: image.width * s, height: image.height * s }}>
          <canvas ref={canvas} className="kg-region__img" style={{ width: image.width * s, height: image.height * s }} role="img" aria-label={label} />
          <div className="kg-region__rect" data-kind="move" onPointerDown={down}
            style={{ left: region.x * s, top: region.y * s, width: region.width * s, height: region.height * s }} />
        </div>
        {(['nw', 'ne', 'sw', 'se'] as const).map((k) => (
          <span key={k} className="kg-region__handle" data-kind={k} onPointerDown={down} aria-hidden="true"
            style={{
              width: HANDLE, height: HANDLE,
              left: PAD + (region.x + (k.includes('e') ? region.width : 0)) * s - HANDLE / 2,
              top: PAD + (region.y + (k.includes('s') ? region.height : 0)) * s - HANDLE / 2,
              cursor: k === 'nw' || k === 'se' ? 'nwse-resize' : 'nesw-resize',
            }} />
        ))}
      </div>
    </div>
  );
}
