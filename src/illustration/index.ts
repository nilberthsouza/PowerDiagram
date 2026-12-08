/** Conceptual illustrations and infographics: structured blocks, measured then placed. */
import { renderChart, chartEngine, type ChartIR } from '../chart/index.ts';
import { arrowHead, circle, group, line, path, poly, rect, text, type Cmd, type Node } from '../core/scene.ts';
import { textWidth, wrap } from '../core/text.ts';
import type { Theme } from '../core/theme.ts';
import { err, warn, type Diagnostic, type Engine, type Item, type LayoutState, type RenderContext, type RenderResult } from '../core/types.ts';

export interface CanvasElement {
  type: 'rect' | 'circle' | 'line' | 'arrow' | 'path' | 'label' | 'callout';
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  r?: number;
  points?: [number, number][];
  cmds?: Cmd[];
  text?: string;
  to?: [number, number];
  color?: number;
  fill?: boolean;
  dashed?: boolean;
  anchor?: 'start' | 'middle' | 'end';
}

export interface IllustrationBlock {
  id?: string;
  type: string;
  children?: IllustrationBlock[];
  weights?: number[];
  gap?: number;
  title?: string;
  accent?: number;
  text?: string;
  items?: string[];
  steps?: { title: string; text?: string }[];
  columns?: string[];
  rows?: string[][];
  entries?: { label: string; color?: number; ref?: string }[];
  chart?: ChartIR;
  height?: number;
  width?: number;
  elements?: CanvasElement[];
}

export interface IllustrationIR {
  title?: string;
  subtitle?: string;
  footer?: string;
  width?: number;
  body: IllustrationBlock[];
}

const TYPES = ['row', 'column', 'panel', 'heading', 'text', 'caption', 'bullets', 'steps', 'table', 'callout', 'legend', 'chart', 'canvas'];

function walk(blocks: IllustrationBlock[], visit: (b: IllustrationBlock, id: string) => void, prefix = 'b') {
  blocks.forEach((b, i) => {
    const id = b.id ?? `${prefix}${i + 1}`;
    visit(b, id);
    if (b.children) walk(b.children, visit, `${id}.`);
  });
}

function luminance(hex: string): number {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0]! + 0.7152 * v[1]! + 0.0722 * v[2]!;
}
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

function validate(ir: IllustrationIR): Diagnostic[] {
  if (!Array.isArray(ir?.body) || !ir.body.length) return [err('IL_EMPTY', 'A ilustração precisa de ao menos um bloco em "body".')];
  const out: Diagnostic[] = [];
  const ids = new Set<string>();
  walk(ir.body, (b, id) => {
    if (ids.has(id)) out.push(err('IL_DUP_ID', `Id de bloco duplicado: ${id}.`, id));
    ids.add(id);
  });
  walk(ir.body, (b, id) => {
    if (!TYPES.includes(b.type)) out.push(err('IL_UNKNOWN_BLOCK', `Tipo de bloco desconhecido: ${b.type}.`, id));
    if (b.type === 'table' && b.rows?.some((r) => r.length !== (b.columns?.length ?? 0))) out.push(err('IL_TABLE_SHAPE', `Tabela ${id}: linhas com número de células diferente do cabeçalho.`, id));
    for (const e of b.entries ?? []) {
      if (e.ref && !ids.has(e.ref)) out.push(err('IL_LEGEND_REF', `Legenda "${e.label}" referencia bloco inexistente: ${e.ref}.`, id));
    }
    if (b.type === 'chart') {
      if (!b.chart) out.push(err('IL_EMPTY', `Bloco ${id}: falta "chart".`, id));
      else out.push(...chartEngine.validate(b.chart).map((d) => ({ ...d, ref: id })));
    }
    if (b.type === 'canvas') {
      const w = b.width ?? 400;
      const h = b.height ?? 240;
      for (const e of b.elements ?? []) {
        const points: [number, number][] = [...(e.points ?? []), ...(e.x !== undefined ? [[e.x, e.y ?? 0] as [number, number]] : []), ...(e.to ? [e.to] : [])];
        if (e.x !== undefined && e.w !== undefined) points.push([e.x + e.w, (e.y ?? 0) + (e.h ?? 0)]);
        if (points.some(([px, py]) => px < 0 || py < 0 || px > w || py > h)) out.push(warn('IL_OUT_OF_CANVAS', `Canvas ${id}: elemento ${e.type} fora da área ${w}×${h}.`, id));
      }
    }
  });
  return out;
}

interface Drawn {
  nodes: Node[];
  height: number;
}

interface Env {
  theme: Theme;
  layout: LayoutState;
  items: Item[];
  diagnostics: Diagnostic[];
}

function paragraph(value: string, x: number, y: number, w: number, size: number, color: string, opts: { bold?: boolean; center?: boolean } = {}): Drawn {
  const lines = wrap(value, w, size, opts.bold);
  return {
    nodes: lines.map((l, i) => text(opts.center ? x + w / 2 : x, y + size + i * size * 1.35, l, size, color, { bold: opts.bold, anchor: opts.center ? 'middle' : 'start' })),
    height: lines.length * size * 1.35,
  };
}

function color(theme: Theme, i = 0): string {
  return theme.palette[i % theme.palette.length]!;
}

function canvasElement(e: CanvasElement, theme: Theme): Node[] {
  const c = e.color === undefined ? theme.ink : color(theme, e.color);
  const style = { stroke: c, width: theme.stroke, dash: e.dashed ? [6, 4] : undefined, fill: e.fill ? theme.surface : undefined };
  const x = e.x ?? 0;
  const y = e.y ?? 0;
  const label = (lx: number, ly: number, anchor: 'start' | 'middle' | 'end' = 'middle') =>
    e.text ? [text(lx, ly, e.text, theme.font, theme.ink, { anchor })] : [];
  switch (e.type) {
    case 'rect':
      return [rect(x, y, e.w ?? 80, e.h ?? 40, style, 4), ...label(x + (e.w ?? 80) / 2, y + (e.h ?? 40) / 2 + theme.font * 0.35)];
    case 'circle':
      return [circle(x, y, e.r ?? 20, style), ...label(x, y + theme.font * 0.35)];
    case 'line':
    case 'arrow': {
      const p = e.points ?? [[x, y], e.to ?? [x, y]];
      const nodes: Node[] = [poly(p, style)];
      if (e.type === 'arrow' && p.length > 1) {
        const [a, b] = [p.at(-2)!, p.at(-1)!];
        nodes.push(arrowHead(b[0], b[1], Math.atan2(b[1] - a[1], b[0] - a[0]), 10, c));
      }
      const m = p[Math.floor((p.length - 1) / 2)]!;
      const n = p[Math.ceil((p.length - 1) / 2)]!;
      return [...nodes, ...label((m[0] + n[0]) / 2, (m[1] + n[1]) / 2 - 6)];
    }
    case 'path':
      return [path(e.cmds ?? [], style)];
    case 'label':
      return label(x, y, e.anchor ?? 'start');
    case 'callout': {
      const [tx, ty] = e.to ?? [x, y];
      const w = textWidth(e.text ?? '', theme.font) + 16;
      return [
        line(x, y, tx, ty, { stroke: c, width: 1 }), circle(tx, ty, 3, { fill: c }),
        rect(x - w / 2, y - theme.font, w, theme.font * 2, { stroke: c, width: 1, fill: theme.background ?? '#ffffff' }, 4),
        ...label(x, y + theme.font * 0.35),
      ];
    }
  }
}

function drawBlock(b: IllustrationBlock, id: string, x: number, y: number, w: number, env: Env): Drawn {
  const offset = env.layout.positions?.[id];
  const dx = offset?.x ?? 0;
  const dy = offset?.y ?? 0;
  const result = blockContent(b, id, x, y, w, env);
  env.items.push({ id, layer: b.type, label: b.title ?? b.type, box: { x: x + dx, y: y + dy, w, h: result.height }, x: dx, y: dy, rotate: 0, movable: true });
  return { nodes: [group(result.nodes, { id, layer: 'blocks', transform: dx || dy ? { x: dx, y: dy } : undefined })], height: result.height };
}

function column(children: IllustrationBlock[], prefix: string, x: number, y: number, w: number, env: Env, gap: number): Drawn {
  const nodes: Node[] = [];
  let cy = y;
  children.forEach((c, i) => {
    if (i) cy += gap;
    const d = drawBlock(c, c.id ?? `${prefix}${i + 1}`, x, cy, w, env);
    nodes.push(...d.nodes);
    cy += d.height;
  });
  return { nodes, height: cy - y };
}

function blockContent(b: IllustrationBlock, id: string, x: number, y: number, w: number, env: Env): Drawn {
  const { theme } = env;
  const gap = b.gap ?? 14;
  switch (b.type) {
    case 'column':
      return column(b.children ?? [], `${id}.`, x, y, w, env, gap);
    case 'row': {
      const children = b.children ?? [];
      const weights = children.map((_, i) => b.weights?.[i] ?? 1);
      const total = weights.reduce((a, v) => a + v, 0) || 1;
      const free = w - gap * Math.max(0, children.length - 1);
      const nodes: Node[] = [];
      let cx = x;
      let height = 0;
      children.forEach((c, i) => {
        const cw = (free * weights[i]!) / total;
        const d = drawBlock(c, c.id ?? `${id}.${i + 1}`, cx, y, cw, env);
        nodes.push(...d.nodes);
        height = Math.max(height, d.height);
        cx += cw + gap;
      });
      // Panels side by side share the same height.
      const stretch = (list: Node[]) => {
        for (const n of list) {
          if (n.type !== 'group') continue;
          const first = n.children[0];
          if (first?.type === 'rect' && first.y === y && n.id) first.h = height;
        }
      };
      stretch(nodes);
      return { nodes, height };
    }
    case 'panel': {
      const pad = 14;
      const accent = color(theme, b.accent ?? 0);
      const nodes: Node[] = [];
      let cy = y + pad;
      if (b.title) {
        const t = paragraph(b.title, x + pad, cy, w - 2 * pad, theme.font * 1.3, theme.ink, { bold: true });
        nodes.push(...t.nodes);
        cy += t.height + 6;
        nodes.push(line(x + pad, cy, x + pad + 40, cy, { stroke: accent, width: 3 }));
        cy += 12;
      }
      const inner = column(b.children ?? [], `${id}.`, x + pad, cy, w - 2 * pad, env, b.gap ?? 10);
      const height = cy + inner.height + pad - y;
      return { nodes: [rect(x, y, w, height, { fill: theme.surface, stroke: theme.grid, width: 1 }, 8), ...nodes, ...inner.nodes], height };
    }
    case 'heading':
      return paragraph(b.text ?? '', x, y, w, theme.font * 1.35, theme.accent, { bold: true });
    case 'text':
      return paragraph(b.text ?? '', x, y, w, theme.font, theme.ink);
    case 'caption':
      return paragraph(b.text ?? '', x, y, w, theme.small, theme.muted, { center: true });
    case 'bullets': {
      const nodes: Node[] = [];
      let cy = y;
      for (const item of b.items ?? []) {
        const p = paragraph(item, x + 14, cy, w - 14, theme.font, theme.ink);
        nodes.push(circle(x + 4, cy + theme.font * 0.65, 2.5, { fill: theme.accent }), ...p.nodes);
        cy += p.height + 4;
      }
      return { nodes, height: cy - y };
    }
    case 'steps': {
      const nodes: Node[] = [];
      let cy = y;
      const steps = b.steps ?? [];
      steps.forEach((s, i) => {
        const title = paragraph(s.title, x + 40, cy + 3, w - 40, theme.font * 1.1, theme.ink, { bold: true });
        const body = s.text ? paragraph(s.text, x + 40, cy + 3 + title.height, w - 40, theme.font, theme.muted) : { nodes: [], height: 0 };
        const h = Math.max(34, 3 + title.height + body.height);
        nodes.push(circle(x + 14, cy + 14, 13, { fill: theme.accent }), text(x + 14, cy + 14 + theme.font * 0.35, String(i + 1), theme.font, theme.background ?? '#ffffff', { anchor: 'middle', bold: true }), ...title.nodes, ...body.nodes);
        if (i < steps.length - 1) nodes.push(line(x + 14, cy + 30, x + 14, cy + h + 12, { stroke: theme.grid, width: 2 }));
        cy += h + 14;
      });
      return { nodes, height: Math.max(0, cy - y - 14) };
    }
    case 'table': {
      const columns = b.columns ?? [];
      const cw = w / Math.max(columns.length, 1);
      const nodes: Node[] = [];
      let cy = y;
      [columns, ...(b.rows ?? [])].forEach((row, r) => {
        const cells = row.map((v, i) => paragraph(String(v), x + i * cw + 6, cy + 4, cw - 12, theme.small, theme.ink, { bold: r === 0 }));
        const h = Math.max(theme.small * 1.35, ...cells.map((c) => c.height)) + 10;
        if (r === 0) nodes.push(rect(x, cy, w, h, { fill: theme.surface }));
        cells.forEach((c) => nodes.push(...c.nodes));
        cy += h;
        nodes.push(line(x, cy, x + w, cy, { stroke: r === 0 ? theme.ink : theme.grid, width: 1 }));
      });
      return { nodes: [line(x, y, x + w, y, { stroke: theme.ink, width: 1 }), ...nodes], height: cy - y };
    }
    case 'callout': {
      const p = paragraph(b.text ?? '', x + 16, y + 10, w - 28, theme.font, theme.ink, { bold: true });
      const height = p.height + 20;
      return { nodes: [rect(x, y, w, height, { fill: theme.surface }), rect(x, y, 4, height, { fill: color(theme, b.accent ?? 0) }), ...p.nodes], height };
    }
    case 'legend': {
      const nodes: Node[] = [];
      let cx = x;
      let cy = y;
      for (const e of b.entries ?? []) {
        const ew = 20 + textWidth(e.label, theme.small) + 16;
        if (cx + ew > x + w && cx > x) {
          cx = x;
          cy += theme.small * 1.8;
        }
        nodes.push(rect(cx, cy + 1, 12, theme.small, { fill: color(theme, e.color ?? 0) }), text(cx + 18, cy + theme.small, e.label, theme.small, theme.ink));
        cx += ew;
      }
      return { nodes, height: cy - y + theme.small * 1.5 };
    }
    case 'chart': {
      if (!b.chart) return { nodes: [], height: 0 };
      const r = renderChart({ ...b.chart, width: w, height: b.height ?? b.chart.height ?? Math.round(w * 0.8) }, { theme, layout: {} });
      env.diagnostics.push(...r.diagnostics);
      return { nodes: [group(r.scene.nodes, { transform: { x, y } })], height: r.scene.height };
    }
    case 'canvas': {
      const cw = b.width ?? 400;
      const ch = b.height ?? 240;
      const k = Math.min(1.5, w / cw);
      const nodes = (b.elements ?? []).flatMap((e) => canvasElement(e, theme));
      for (const e of b.elements ?? []) {
        if (e.text && e.w !== undefined && textWidth(e.text, theme.font) > e.w) env.diagnostics.push(warn('IL_TEXT_OVERFLOW', `Texto "${e.text}" não cabe na forma.`, id));
      }
      return { nodes: [group(nodes, { transform: { x: x + (w - cw * k) / 2, y, scale: k } })], height: ch * k };
    }
    default:
      return { nodes: [], height: 0 };
  }
}

function render(ir: IllustrationIR, ctx: RenderContext): RenderResult {
  const { theme } = ctx;
  const width = ir.width ?? 900;
  const margin = 20;
  const env: Env = { theme, layout: ctx.layout, items: [], diagnostics: [] };
  const nodes: Node[] = [];
  let y = margin;
  if (ir.title) {
    const t = paragraph(ir.title, margin, y, width - 2 * margin, theme.title, theme.ink, { bold: true });
    nodes.push(...t.nodes);
    y += t.height + 4;
  }
  if (ir.subtitle) {
    const t = paragraph(ir.subtitle, margin, y, width - 2 * margin, theme.font * 1.15, theme.muted);
    nodes.push(...t.nodes);
    y += t.height;
  }
  if (ir.title || ir.subtitle) y += 18;
  const body = column(ir.body ?? [], 'b', margin, y, width - 2 * margin, env, 16);
  nodes.push(...body.nodes);
  y += body.height;
  if (ir.footer) {
    const t = paragraph(ir.footer, margin, y + 14, width - 2 * margin, theme.small, theme.muted);
    nodes.push(...t.nodes);
    y += t.height + 14;
  }
  for (const [name, c] of [['principal', theme.ink], ['secundário', theme.muted], ['destaque', theme.accent]] as const) {
    if (contrast(c, theme.background ?? '#ffffff') < 4.5) env.diagnostics.push(warn('IL_LOW_CONTRAST', `Contraste insuficiente do texto ${name} com o fundo.`));
  }
  const height = y + margin;
  for (const i of env.items) {
    if (i.box.x < 0 || i.box.y < 0 || i.box.x + i.box.w > width + 0.5 || i.box.y + i.box.h > height + 0.5) env.diagnostics.push(warn('IL_OUT_OF_PAGE', `Bloco ${i.id} fora da página.`, i.id));
  }
  return { scene: { width, height, background: theme.background, nodes }, items: env.items, diagnostics: env.diagnostics };
}

export const illustrationEngine: Engine<IllustrationIR> = { kind: 'illustration', validate, render };
