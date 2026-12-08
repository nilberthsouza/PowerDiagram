import { arrowHead, circle, group, line, poly, rect, text, type Node } from '../core/scene.ts';
import { textWidth } from '../core/text.ts';
import type { Theme } from '../core/theme.ts';
import { err, info, warn, type Diagnostic, type Engine, type Item, type RenderContext, type RenderResult } from '../core/types.ts';
import { compile } from './expr.ts';
import { curveError, operateTime, type ProtectionCurve } from './curves.ts';

export type XY = [number, number];

export interface Axis {
  label?: string;
  unit?: string;
  scale?: 'linear' | 'log';
  min?: number;
  max?: number;
}
export interface Series {
  label?: string;
  points?: XY[];
  expr?: string;
  xExpr?: string;
  yExpr?: string;
  params?: Record<string, number>;
  domain?: [number, number];
  samples?: number;
  curve?: ProtectionCurve;
  markers?: boolean;
}
export interface Phasor {
  label: string;
  magnitude: number;
  angle: number;
  unit?: string;
  group?: string;
}
export interface ChartIR {
  type?: 'cartesian' | 'phasor';
  title?: string;
  width?: number;
  height?: number;
  x?: Axis;
  y?: Axis;
  equalAspect?: boolean;
  series?: Series[];
  regions?: { label?: string; points: XY[] }[];
  vectors?: { label?: string; from?: XY; to: XY }[];
  markers?: { x: number; y: number; label?: string }[];
  lines?: { x?: number; y?: number; label?: string }[];
  annotations?: { x: number; y: number; text: string }[];
  phasors?: Phasor[];
  legend?: boolean;
}

/** Points of a series; non-finite values split the curve. */
export function samplePoints(s: Series, ir: ChartIR): XY[] {
  if (s.points) return s.points;
  const count = Math.min(Math.max(s.samples ?? 240, 2), 5000);
  const params = s.params ?? {};
  if (s.curve) {
    const c = s.curve;
    const [lo, hi] = s.domain ?? [c.pickup * 1.03, ir.x?.max ?? c.pickup * 30];
    // Logarithmic spacing: most of the shape is near the pickup.
    return Array.from({ length: count }, (_, i) => {
      const x = lo * (hi / lo) ** (i / (count - 1));
      return [x, operateTime(c, x)] as XY;
    });
  }
  const variable = s.expr ? 'x' : 't';
  const domain = s.domain ?? (s.expr && ir.x?.min !== undefined && ir.x.max !== undefined ? [ir.x.min, ir.x.max] : undefined);
  if (!domain) throw new Error('informe "domain"');
  const [lo, hi] = domain;
  const names = [variable, ...Object.keys(params)];
  const fx = s.expr ? undefined : compile(s.xExpr ?? '', names);
  const fy = compile(s.expr ?? s.yExpr ?? '', names);
  const log = s.expr && ir.x?.scale === 'log' && lo > 0;
  return Array.from({ length: count }, (_, i) => {
    const k = i / (count - 1);
    const v = log ? lo * (hi / lo) ** k : lo + (hi - lo) * k;
    const vars = { ...params, [variable]: v };
    return [fx ? fx(vars) : v, fy(vars)] as XY;
  });
}

function validate(ir: ChartIR): Diagnostic[] {
  const out: Diagnostic[] = [];
  if (ir.type === 'phasor') {
    if (!ir.phasors?.length) out.push(err('CH_NO_SERIES', 'Diagrama fasorial sem fasores.'));
    const units = new Map<string, string>();
    for (const p of ir.phasors ?? []) {
      if (!Number.isFinite(p.magnitude) || p.magnitude < 0 || !Number.isFinite(p.angle)) out.push(err('CH_BAD_DATA', `Fasor ${p.label}: módulo ou ângulo inválido.`, p.label));
      const g = p.group ?? '';
      const u = p.unit ?? '';
      if (units.has(g) && units.get(g) !== u) out.push(err('CH_UNIT_MISMATCH', `Grupo "${g || 'padrão'}" mistura unidades (${units.get(g)} e ${u}); separe em grupos.`, p.label));
      units.set(g, u);
    }
    return out;
  }
  const hasContent = ir.series?.length || ir.regions?.length || ir.vectors?.length;
  if (!hasContent) out.push(err('CH_NO_SERIES', 'Gráfico sem séries, regiões ou vetores.'));
  for (const [name, a] of [['x', ir.x], ['y', ir.y]] as const) {
    if (a?.min !== undefined && a.max !== undefined && a.min >= a.max) out.push(err('CH_BAD_RANGE', `Eixo ${name}: min deve ser menor que max.`));
    if (a?.scale === 'log' && ((a.min !== undefined && a.min <= 0) || (a.max !== undefined && a.max <= 0))) out.push(err('CH_LOG_NONPOSITIVE', `Eixo ${name} logarítmico exige limites positivos.`));
    if (!a?.label || !a.unit) out.push(info('CH_NO_UNIT', `Eixo ${name} sem rótulo ou unidade (correto apenas se a grandeza for adimensional).`));
  }
  (ir.series ?? []).forEach((s, i) => {
    const ref = s.label ?? `série ${i + 1}`;
    if (s.curve) {
      const e = curveError(s.curve);
      if (e) {
        out.push(err('CH_CURVE', `${ref}: ${e}.`, ref));
        return;
      }
    }
    if (!s.points && !s.expr && !s.curve && !(s.xExpr && s.yExpr)) {
      out.push(err('CH_EMPTY_SERIES', `${ref}: série sem dados.`, ref));
      return;
    }
    let points: XY[];
    try {
      points = samplePoints(s, ir);
    } catch (e) {
      out.push(err('CH_EXPR', `${ref}: ${(e as Error).message}.`, ref));
      return;
    }
    if (!points.length) out.push(err('CH_EMPTY_SERIES', `${ref}: série sem dados.`, ref));
    if (s.points && s.points.some((p) => !Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) out.push(err('CH_BAD_DATA', `${ref}: há pontos não numéricos.`, ref));
    if (s.points && ((ir.x?.scale === 'log' && s.points.some((p) => p[0] <= 0)) || (ir.y?.scale === 'log' && s.points.some((p) => p[1] <= 0)))) {
      out.push(err('CH_LOG_NONPOSITIVE', `${ref}: valor não positivo em eixo logarítmico.`, ref));
    }
  });
  return out;
}

export interface Scale {
  min: number;
  max: number;
  log: boolean;
  ticks: number[];
  to: (v: number) => number;
}

function niceStep(span: number, count: number): number {
  const raw = span / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

function extent(values: number[], axis: Axis): [number, number] {
  const log = axis.scale === 'log';
  const usable = values.filter((v) => Number.isFinite(v) && (!log || v > 0));
  let lo = axis.min ?? (usable.length ? Math.min(...usable) : log ? 1 : 0);
  let hi = axis.max ?? (usable.length ? Math.max(...usable) : log ? 10 : 1);
  if (log) {
    if (axis.min === undefined) lo = 10 ** Math.floor(Math.log10(lo));
    if (axis.max === undefined) hi = 10 ** Math.ceil(Math.log10(hi));
    if (hi <= lo) hi = lo * 10;
    return [lo, hi];
  }
  if (hi <= lo) [lo, hi] = [lo - 1, hi + 1];
  const step = niceStep(hi - lo, 6);
  if (axis.min === undefined) lo = Math.floor(lo / step - 1e-9) * step;
  if (axis.max === undefined) hi = Math.ceil(hi / step + 1e-9) * step;
  return [lo, hi];
}

function scale(min: number, max: number, log: boolean, from: number, to: number): Scale {
  const t = (v: number) => (log ? Math.log10(v) : v);
  const ticks: number[] = [];
  if (log) {
    for (let d = Math.ceil(Math.log10(min) - 1e-9); d <= Math.log10(max) + 1e-9; d++) ticks.push(10 ** d);
  } else {
    const step = niceStep(max - min, 6);
    for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step * 1e-9; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  }
  return { min, max, log, ticks, to: (v) => from + ((t(v) - t(min)) / (t(max) - t(min))) * (to - from) };
}

export function formatNumber(v: number): string {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 10000 && Math.abs(v / 1000 - Math.round(v / 1000)) < 1e-9) return `${(v / 1000).toLocaleString('pt-BR')}k`;
  return Number(v.toPrecision(6)).toString().replace('.', ',');
}

/** Liang–Barsky clipping of a segment to [x0,x1]×[y0,y1]. */
function clip(a: XY, b: XY, x0: number, y0: number, x1: number, y1: number): [XY, XY] | null {
  let t0 = 0;
  let t1 = 1;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  for (const [p, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]] as const) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
  }
  if (t0 > t1) return null;
  return [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]];
}

const axisTitle = (a?: Axis) => [a?.label, a?.unit ? `(${a.unit})` : ''].filter(Boolean).join(' ');

interface Entry {
  label: string;
  color: string;
  dash: number[];
  fill?: boolean;
}

function legendNodes(entries: Entry[], theme: Theme, x: number, y: number, width: number): { nodes: Node[]; height: number } {
  const nodes: Node[] = [];
  let cx = x;
  let cy = y;
  const row = theme.small * 1.7;
  for (const e of entries) {
    const w = 30 + textWidth(e.label, theme.small) + 14;
    if (cx + w > x + width && cx > x) {
      cx = x;
      cy += row;
    }
    nodes.push(
      e.fill
        ? rect(cx, cy - 4, 22, 8, { fill: theme.mono ? '#d9d9d9' : theme.surface, stroke: e.color, width: 1 })
        : line(cx, cy, cx + 22, cy, { stroke: e.color, width: theme.stroke * 1.2, dash: e.dash }),
      text(cx + 28, cy + theme.small * 0.35, e.label, theme.small, theme.ink),
    );
    cx += w;
  }
  return { nodes, height: entries.length ? cy - y + row : 0 };
}

function renderCartesian(ir: ChartIR, theme: Theme): RenderResult {
  const width = ir.width ?? 640;
  const series = (ir.series ?? []).map((s) => ({ s, points: samplePoints(s, ir) }));
  const allX = [
    ...series.flatMap((s) => s.points.filter((p) => Number.isFinite(p[1])).map((p) => p[0])),
    ...(ir.regions ?? []).flatMap((r) => r.points.map((p) => p[0])),
    ...(ir.vectors ?? []).flatMap((v) => [v.from?.[0] ?? 0, v.to[0]]),
    ...(ir.markers ?? []).map((m) => m.x),
  ];
  const allY = [
    ...series.flatMap((s) => s.points.map((p) => p[1])),
    ...(ir.regions ?? []).flatMap((r) => r.points.map((p) => p[1])),
    ...(ir.vectors ?? []).flatMap((v) => [v.from?.[1] ?? 0, v.to[1]]),
    ...(ir.markers ?? []).map((m) => m.y),
  ];
  let [xMin, xMax] = extent(allX, ir.x ?? {});
  let [yMin, yMax] = extent(allY, ir.y ?? {});

  const left = 30 + theme.small * 3 + (axisTitle(ir.y) ? theme.font : 0);
  const titleH = ir.title ? theme.font * 2 : 8;
  const right = 20;
  const plotW = width - left - right;
  const bottomPad = theme.small * 2 + (axisTitle(ir.x) ? theme.font * 1.8 : 6);
  let plotH = (ir.height ?? 440) - titleH - bottomPad;
  if (ir.equalAspect && ir.x?.scale !== 'log' && ir.y?.scale !== 'log') {
    // Same units per pixel on both axes (impedance planes): widen the tighter range.
    const unit = Math.max((xMax - xMin) / plotW, (yMax - yMin) / plotH);
    const grow = (lo: number, hi: number, span: number): [number, number] => [(lo + hi - span) / 2, (lo + hi + span) / 2];
    [xMin, xMax] = grow(xMin, xMax, unit * plotW);
    [yMin, yMax] = grow(yMin, yMax, unit * plotH);
  }
  const top = titleH;
  const sx = scale(xMin, xMax, ir.x?.scale === 'log', left, left + plotW);
  const sy = scale(yMin, yMax, ir.y?.scale === 'log', top + plotH, top);
  const inside = (x: number, y: number) => x >= left - 0.5 && x <= left + plotW + 0.5 && y >= top - 0.5 && y <= top + plotH + 0.5;
  const px = (p: XY): XY => [sx.to(p[0]), sy.to(p[1])];

  const grid: Node[] = [];
  const axes: Node[] = [];
  const thin = { stroke: theme.grid, width: 0.8 };
  const faint = { stroke: theme.grid, width: 0.4, dash: [2, 3] };
  for (const [s, vertical] of [[sx, true], [sy, false]] as const) {
    if (s.log) {
      for (const d of [s.ticks[0]! / 10, ...s.ticks]) {
        for (let k = 2; k <= 9; k++) {
          const v = d * k;
          if (v < s.min || v > s.max) continue;
          grid.push(vertical ? line(s.to(v), top, s.to(v), top + plotH, faint) : line(left, s.to(v), left + plotW, s.to(v), faint));
        }
      }
    }
    for (const v of s.ticks) {
      const p = s.to(v);
      grid.push(vertical ? line(p, top, p, top + plotH, thin) : line(left, p, left + plotW, p, thin));
      axes.push(
        vertical
          ? text(p, top + plotH + theme.small * 1.5, formatNumber(v), theme.small, theme.ink, { anchor: 'middle' })
          : text(left - 6, p + theme.small * 0.35, formatNumber(v), theme.small, theme.ink, { anchor: 'end' }),
      );
    }
  }
  const zero = { stroke: theme.muted, width: 1.2 };
  if (!sx.log && xMin < 0 && xMax > 0) axes.push(line(sx.to(0), top, sx.to(0), top + plotH, zero));
  if (!sy.log && yMin < 0 && yMax > 0) axes.push(line(left, sy.to(0), left + plotW, sy.to(0), zero));
  axes.push(rect(left, top, plotW, plotH, { stroke: theme.ink, width: 1.2 }));
  if (axisTitle(ir.x)) axes.push(text(left + plotW / 2, top + plotH + theme.small * 1.5 + theme.font * 1.5, axisTitle(ir.x), theme.font, theme.ink, { anchor: 'middle' }));
  if (axisTitle(ir.y)) axes.push(text(theme.font, top + plotH / 2, axisTitle(ir.y), theme.font, theme.ink, { anchor: 'middle', rotate: -90 }));
  if (ir.title) axes.push(text(left + plotW / 2, theme.font * 1.2, ir.title, theme.font * 1.15, theme.ink, { anchor: 'middle', bold: true }));

  const data: Node[] = [];
  const entries: Entry[] = [];
  const color = (i: number) => theme.palette[i % theme.palette.length]!;
  const dash = (i: number) => theme.dashes[i % theme.dashes.length]!;
  let index = 0;

  const polyline = (points: XY[], style: Parameters<typeof poly>[1]) => {
    let run: XY[] = [];
    const flush = () => {
      if (run.length > 1) data.push(poly(run, style));
      run = [];
    };
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1]!, points[i]!];
      if (![...a, ...b].every(Number.isFinite)) {
        flush();
        continue;
      }
      const c = clip(a, b, left, top, left + plotW, top + plotH);
      if (!c) {
        flush();
        continue;
      }
      const last = run.at(-1);
      if (!last || Math.abs(last[0] - c[0][0]) > 0.01 || Math.abs(last[1] - c[0][1]) > 0.01) {
        flush();
        run.push(c[0]);
      }
      run.push(c[1]);
    }
    flush();
  };

  for (const r of ir.regions ?? []) {
    const c = color(index);
    const points = r.points.map(px).map(([x, y]) => [Math.min(Math.max(x, left), left + plotW), Math.min(Math.max(y, top), top + plotH)] as XY);
    data.push(poly(points, { fill: theme.mono ? undefined : theme.surface }, true));
    polyline([...points, points[0]!], { stroke: c, width: theme.stroke, dash: dash(index) });
    if (r.label) entries.push({ label: r.label, color: c, dash: dash(index), fill: true });
    index++;
  }
  for (const { s, points } of series) {
    const c = color(index);
    polyline(points.map(px), { stroke: c, width: theme.stroke * 1.2, dash: dash(index) });
    if (s.markers) for (const p of points.map(px)) if (inside(...p)) data.push(circle(p[0], p[1], 3, { fill: c }));
    if (s.label) entries.push({ label: s.label, color: c, dash: dash(index) });
    index++;
  }
  for (const v of ir.vectors ?? []) {
    const c = color(index++);
    const a = px(v.from ?? [0, 0]);
    const b = px(v.to);
    polyline([a, b], { stroke: c, width: theme.stroke * 1.2 });
    if (inside(...b)) data.push(arrowHead(b[0], b[1], Math.atan2(b[1] - a[1], b[0] - a[0]), 10, c));
    if (v.label) data.push(text(b[0] + 6, b[1] - 6, v.label, theme.font, theme.ink, { bold: true }));
  }
  for (const l of ir.lines ?? []) {
    const style = { stroke: theme.muted, width: 1, dash: [5, 4] };
    if (l.x !== undefined) {
      const x = sx.to(l.x);
      polyline([[x, top], [x, top + plotH]], style);
      if (l.label) data.push(text(x - 4, top + 6, l.label, theme.small, theme.muted, { anchor: 'end', rotate: -90 }));
    }
    if (l.y !== undefined) {
      const y = sy.to(l.y);
      polyline([[left, y], [left + plotW, y]], style);
      if (l.label) data.push(text(left + plotW - 4, y - 4, l.label, theme.small, theme.muted, { anchor: 'end' }));
    }
  }
  const diagnostics: Diagnostic[] = [];
  for (const m of ir.markers ?? []) {
    const [x, y] = px([m.x, m.y]);
    if (!inside(x, y)) {
      diagnostics.push(warn('CH_MARKER_OUTSIDE', `Marcador ${m.label ?? ''} fora dos limites dos eixos.`));
      continue;
    }
    data.push(circle(x, y, 4, { fill: theme.ink }));
    if (m.label) data.push(text(x + 7, y - 6, m.label, theme.small, theme.ink));
  }
  for (const a of ir.annotations ?? []) {
    const [x, y] = px([a.x, a.y]);
    data.push(text(x, y, a.text, theme.small, theme.ink));
  }

  const legendTop = top + plotH + bottomPad + 6;
  const legend = ir.legend === false ? { nodes: [], height: 0 } : legendNodes(entries, theme, left, legendTop, plotW);
  const height = legendTop + legend.height;
  const item = (id: string, label: string, x: number, y: number, w: number, h: number): Item => ({ id, layer: id, label, box: { x, y, w, h }, x, y, rotate: 0, movable: false });
  return {
    scene: {
      width,
      height,
      background: theme.background,
      nodes: [
        group(grid, { id: 'grid', layer: 'grid' }),
        group(data, { id: 'data', layer: 'data' }),
        group(axes, { id: 'axes', layer: 'axes' }),
        group(legend.nodes, { id: 'legend', layer: 'legend' }),
      ],
    },
    items: [item('data', 'Área de dados', left, top, plotW, plotH), item('legend', 'Legenda', left, legendTop - 10, plotW, legend.height)],
    diagnostics,
  };
}

function renderPhasor(ir: ChartIR, theme: Theme): RenderResult {
  const width = ir.width ?? 520;
  const titleH = ir.title ? theme.font * 2 : 0;
  const r = Math.min(width, ir.height ?? width) / 2 - theme.font * 4.5;
  const cx = width / 2;
  const cy = titleH + r + theme.font * 2.5;
  const nodes: Node[] = [];
  if (ir.title) nodes.push(text(cx, theme.font * 1.2, ir.title, theme.font * 1.15, theme.ink, { anchor: 'middle', bold: true }));
  const thin = { stroke: theme.grid, width: 0.8 };
  for (const k of [0.25, 0.5, 0.75, 1]) nodes.push(circle(cx, cy, r * k, thin));
  for (let a = 0; a < 360; a += 30) {
    const rad = (a * Math.PI) / 180;
    nodes.push(line(cx, cy, cx + r * Math.cos(rad), cy - r * Math.sin(rad), thin));
    nodes.push(text(cx + (r + 14) * Math.cos(rad), cy - (r + 14) * Math.sin(rad) + 3, `${a > 180 ? a - 360 : a}°`, theme.small * 0.85, theme.muted, { anchor: 'middle' }));
  }
  const phasors = ir.phasors ?? [];
  const groups = [...new Set(phasors.map((p) => p.group ?? ''))];
  const max = new Map(groups.map((g) => [g, Math.max(...phasors.filter((p) => (p.group ?? '') === g).map((p) => p.magnitude), 1e-12)]));
  const items: Item[] = [];
  const entries: Entry[] = [];
  phasors.forEach((p, i) => {
    const g = groups.indexOf(p.group ?? '');
    // Each group has its own scale; later groups are drawn shorter so they stay distinguishable.
    const length = (p.magnitude / max.get(p.group ?? '')!) * r * Math.max(0.4, 1 - 0.3 * g) * 0.82;
    const rad = (p.angle * Math.PI) / 180;
    const x = cx + length * Math.cos(rad);
    const y = cy - length * Math.sin(rad);
    const color = theme.palette[i % theme.palette.length]!;
    const dash = g ? theme.dashes[g % theme.dashes.length]! : [];
    const label = text(cx + (length + 16) * Math.cos(rad), cy - (length + 16) * Math.sin(rad) + theme.font * 0.35, p.label, theme.font, theme.mono ? theme.ink : color, {
      anchor: Math.cos(rad) > 0.3 ? 'start' : Math.cos(rad) < -0.3 ? 'end' : 'middle',
      bold: true,
    });
    nodes.push(group([line(cx, cy, x, y, { stroke: color, width: theme.stroke * 1.5, dash }), arrowHead(x, y, -rad, 12, color), label], { id: `phasor:${p.label}`, layer: 'data' }));
    entries.push({ label: `${p.label} = ${formatNumber(p.magnitude)}${p.unit ? ' ' + p.unit : ''} ∠ ${formatNumber(p.angle)}°`, color, dash });
    items.push({ id: `phasor:${p.label}`, layer: 'data', label: p.label, box: { x: Math.min(cx, x), y: Math.min(cy, y), w: Math.abs(x - cx) || 2, h: Math.abs(y - cy) || 2 }, x, y, rotate: 0, movable: false });
  });
  nodes.push(circle(cx, cy, 3, { fill: theme.ink }));
  const legendTop = cy + r + theme.font * 3;
  const legend = ir.legend === false ? { nodes: [], height: 0 } : legendNodes(entries, theme, 12, legendTop, width - 24);
  nodes.push(group(legend.nodes, { id: 'legend', layer: 'legend' }));
  return { scene: { width, height: legendTop + legend.height, background: theme.background, nodes }, items, diagnostics: [] };
}

export function renderChart(ir: ChartIR, ctx: RenderContext): RenderResult {
  return ir.type === 'phasor' ? renderPhasor(ir, ctx.theme) : renderCartesian(ir, ctx.theme);
}

export const chartEngine: Engine<ChartIR> = { kind: 'chart', validate, render: renderChart };
