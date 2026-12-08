/** The common graphic representation: engines produce it, exporters serialize it. */

export interface Style {
  stroke?: string;
  fill?: string;
  width?: number;
  dash?: number[];
}

export type Cmd =
  | ['M', number, number]
  | ['L', number, number]
  | ['C', number, number, number, number, number, number]
  | ['Z'];

export interface Transform {
  x?: number;
  y?: number;
  rotate?: number;
  scale?: number;
}

export type Node =
  | { type: 'group'; id?: string; layer?: string; transform?: Transform; children: Node[] }
  | { type: 'poly'; points: [number, number][]; closed?: boolean; style: Style }
  | { type: 'path'; cmds: Cmd[]; style: Style }
  | { type: 'rect'; x: number; y: number; w: number; h: number; rx?: number; style: Style }
  | { type: 'circle'; cx: number; cy: number; r: number; style: Style }
  | {
      type: 'text';
      x: number;
      y: number;
      text: string;
      size: number;
      color: string;
      anchor?: 'start' | 'middle' | 'end';
      bold?: boolean;
      rotate?: number;
    };

export interface Scene {
  width: number;
  height: number;
  background: string | null;
  nodes: Node[];
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const group = (children: Node[], extra: { id?: string; layer?: string; transform?: Transform } = {}): Node => ({
  type: 'group',
  children,
  ...extra,
});
export const poly = (points: [number, number][], style: Style, closed = false): Node => ({ type: 'poly', points, style, closed });
export const line = (x1: number, y1: number, x2: number, y2: number, style: Style): Node => poly([[x1, y1], [x2, y2]], style);
export const rect = (x: number, y: number, w: number, h: number, style: Style, rx = 0): Node => ({ type: 'rect', x, y, w, h, rx, style });
export const circle = (cx: number, cy: number, r: number, style: Style): Node => ({ type: 'circle', cx, cy, r, style });
export const path = (cmds: Cmd[], style: Style): Node => ({ type: 'path', cmds, style });
export function text(
  x: number,
  y: number,
  value: string,
  size: number,
  color: string,
  extra: { anchor?: 'start' | 'middle' | 'end'; bold?: boolean; rotate?: number } = {},
): Node {
  return { type: 'text', x, y, text: value, size, color, ...extra };
}

/** Circular arc as cubic Béziers. Angles in degrees, clockwise on screen (y grows down). */
export function arcCmds(cx: number, cy: number, r: number, from: number, to: number, move = true): Cmd[] {
  const cmds: Cmd[] = [];
  const steps = Math.max(1, Math.ceil(Math.abs(to - from) / 90));
  const step = ((to - from) / steps) * (Math.PI / 180);
  const k = (4 / 3) * Math.tan(step / 4);
  let a = (from * Math.PI) / 180;
  if (move) cmds.push(['M', cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  for (let i = 0; i < steps; i++) {
    const b = a + step;
    cmds.push([
      'C',
      cx + r * (Math.cos(a) - k * Math.sin(a)),
      cy + r * (Math.sin(a) + k * Math.cos(a)),
      cx + r * (Math.cos(b) + k * Math.sin(b)),
      cy + r * (Math.sin(b) - k * Math.cos(b)),
      cx + r * Math.cos(b),
      cy + r * Math.sin(b),
    ]);
    a = b;
  }
  return cmds;
}

export function arrowHead(x: number, y: number, angleRad: number, size: number, color: string): Node {
  const a = angleRad + Math.PI - 0.38;
  const b = angleRad + Math.PI + 0.38;
  return poly(
    [[x, y], [x + size * Math.cos(a), y + size * Math.sin(a)], [x + size * Math.cos(b), y + size * Math.sin(b)]],
    { fill: color },
    true,
  );
}

export function unionBox(boxes: Box[]): Box {
  if (!boxes.length) return { x: 0, y: 0, w: 0, h: 0 };
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return {
    x,
    y,
    w: Math.max(...boxes.map((b) => b.x + b.w)) - x,
    h: Math.max(...boxes.map((b) => b.y + b.h)) - y,
  };
}

export const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
