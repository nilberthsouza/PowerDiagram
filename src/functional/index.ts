/** Functional / logic / block diagrams: left-to-right layered layout with typed signals. */
import { Router, GRID, type Point } from '../core/router.ts';
import { arrowHead, circle, group, path, poly, rect, text, unionBox, type Box, type Node } from '../core/scene.ts';
import { textWidth, wrap } from '../core/text.ts';
import type { Theme } from '../core/theme.ts';
import { err, warn, type Diagnostic, type Engine, type Item, type RenderContext, type RenderResult } from '../core/types.ts';

export type BlockType = 'block' | 'input' | 'output' | 'and' | 'or' | 'not' | 'timer' | 'decision' | 'state' | 'start' | 'end';
export type SignalType = 'binary' | 'analog' | 'data';

export interface Block {
  id: string;
  type?: BlockType;
  label?: string;
  group?: string;
  /** Signal types accepted and produced; checked when declared. */
  accepts?: SignalType;
  emits?: SignalType;
}
export interface Signal {
  from: string;
  to: string;
  label?: string;
  type?: SignalType;
  negated?: boolean;
  feedback?: boolean;
}
export interface FunctionalIR {
  blocks: Block[];
  signals: Signal[];
  groups?: { id: string; label: string }[];
}

const GATES = ['and', 'or', 'not'];

function validate(ir: FunctionalIR): Diagnostic[] {
  if (!Array.isArray(ir?.blocks) || !Array.isArray(ir?.signals)) return [err('IR_SHAPE', 'A IR precisa das listas "blocks" e "signals".')];
  const out: Diagnostic[] = [];
  const blocks = new Map<string, Block>();
  const groups = new Set((ir.groups ?? []).map((g) => g.id));
  for (const b of ir.blocks) {
    if (blocks.has(b.id)) out.push(err('FN_DUP_ID', `Id de bloco duplicado: ${b.id}.`, b.id));
    blocks.set(b.id, b);
    if (!b.label && !GATES.includes(b.type ?? 'block')) out.push(err('FN_NO_LABEL', `Bloco ${b.id} sem identificação.`, b.id));
    if (b.group && !groups.has(b.group)) out.push(err('FN_UNKNOWN_GROUP', `Grupo inexistente: ${b.group}.`, b.id));
  }
  ir.signals.forEach((s, i) => {
    const ref = `s${i + 1}`;
    const a = blocks.get(s.from);
    const b = blocks.get(s.to);
    if (!a || !b) {
      out.push(err('FN_UNKNOWN_BLOCK', `Sinal ${ref}: bloco inexistente "${a ? s.to : s.from}".`, ref));
      return;
    }
    const type = s.type ?? 'binary';
    const gate = GATES.includes(a.type ?? '') || GATES.includes(b.type ?? '');
    if (gate && type !== 'binary') out.push(err('FN_TYPE_MISMATCH', `Sinal ${ref}: porta lógica só opera sinais binários.`, ref));
    if (a.emits && a.emits !== type) out.push(err('FN_TYPE_MISMATCH', `Sinal ${ref}: ${a.id} produz ${a.emits}, não ${type}.`, ref));
    if (b.accepts && b.accepts !== type) out.push(err('FN_TYPE_MISMATCH', `Sinal ${ref}: ${b.id} aceita ${b.accepts}, não ${type}.`, ref));
  });
  for (const b of ir.blocks) {
    const inputs = ir.signals.filter((s) => s.to === b.id).length;
    const outputs = ir.signals.filter((s) => s.from === b.id).length;
    if (!inputs && !outputs) out.push(warn('FN_ISOLATED', `Bloco ${b.id} sem sinais.`, b.id));
    if ((b.type === 'and' || b.type === 'or') && inputs < 2) out.push(err('FN_GATE_INPUTS', `Porta ${b.id} precisa de ao menos duas entradas.`, b.id));
    if (b.type === 'not' && inputs !== 1) out.push(err('FN_GATE_INPUTS', `Porta NÃO ${b.id} precisa de exatamente uma entrada.`, b.id));
  }
  // Cycles that are not declared as feedback.
  const state = new Map<string, number>();
  const visit = (id: string) => {
    state.set(id, 1);
    for (const s of ir.signals) {
      if (s.from !== id || s.feedback || !blocks.has(s.to)) continue;
      if (state.get(s.to) === 1) out.push(warn('FN_CYCLE', `Ciclo entre ${id} e ${s.to}; marque "feedback": true se for intencional.`, id));
      else if (!state.get(s.to)) visit(s.to);
    }
    state.set(id, 2);
  };
  for (const b of ir.blocks) if (!state.get(b.id)) visit(b.id);
  return out;
}

const snap = (v: number) => Math.ceil(v / GRID) * GRID;
const even = (v: number) => Math.ceil(v / (GRID * 2)) * GRID * 2;

function size(b: Block, theme: Theme): { w: number; h: number; lines: string[] } {
  const type = b.type ?? 'block';
  if (GATES.includes(type)) return { w: 60, h: 60, lines: [type === 'and' ? '&' : type === 'or' ? '≥1' : '1', ...(b.label ? [b.label] : [])] };
  const lines = wrap(b.label ?? b.id, 150, theme.font, true);
  const w = Math.max(100, ...lines.map((l) => textWidth(l, theme.font, true) + 28));
  const h = Math.max(40, lines.length * theme.font * 1.3 + 20);
  return type === 'decision' ? { w: even(w * 1.35), h: even(h * 1.5), lines } : { w: even(w), h: even(h), lines };
}

function render(ir: FunctionalIR, ctx: RenderContext): RenderResult {
  const { theme, layout } = ctx;
  const diagnostics: Diagnostic[] = [];
  const ids = new Set(ir.blocks.map((b) => b.id));
  const signals = ir.signals.filter((s) => ids.has(s.from) && ids.has(s.to));

  const back = new Set<Signal>(signals.filter((s) => s.feedback));
  const state = new Map<string, number>();
  const visit = (id: string) => {
    state.set(id, 1);
    for (const s of signals) {
      if (s.from !== id || back.has(s)) continue;
      if (state.get(s.to) === 1) back.add(s);
      else if (!state.get(s.to)) visit(s.to);
    }
    state.set(id, 2);
  };
  ir.blocks.forEach((b) => !state.get(b.id) && visit(b.id));
  const rank = new Map<string, number>();
  const rankOf = (id: string): number => {
    if (rank.has(id)) return rank.get(id)!;
    const preds = signals.filter((s) => s.to === id && !back.has(s));
    const r = preds.length ? Math.max(...preds.map((s) => rankOf(s.from))) + 1 : 0;
    rank.set(id, r);
    return r;
  };
  ir.blocks.forEach((b) => rankOf(b.id));

  const columns: Block[][] = [];
  for (const b of ir.blocks) (columns[rank.get(b.id)!] ??= []).push(b);
  const sizes = new Map(ir.blocks.map((b) => [b.id, size(b, theme)]));
  const centre = new Map<string, { x: number; y: number }>();
  let x = 0;
  const groupOrder = (b: Block) => (ir.groups ?? []).findIndex((g) => g.id === b.group);
  columns.forEach((column, c) => {
    // Order by the average height of the predecessors to reduce crossings.
    const weight = (b: Block) => {
      const ys = signals.filter((s) => s.to === b.id && !back.has(s)).map((s) => centre.get(s.from)?.y ?? 0);
      return ys.length ? ys.reduce((a, v) => a + v, 0) / ys.length : ir.blocks.indexOf(b) * 80;
    };
    column.sort((a, b) => groupOrder(a) - groupOrder(b) || weight(a) - weight(b));
    const w = Math.max(...column.map((b) => sizes.get(b.id)!.w));
    const labels = signals.filter((s) => rank.get(s.to) === c && s.label).map((s) => textWidth(s.label!, theme.small));
    if (c) x += snap(Math.max(70, ...labels.map((l) => l + 40)));
    let y = -Infinity;
    for (const b of column) {
      const s = sizes.get(b.id)!;
      const wanted = snap(c ? weight(b) : 0);
      const cy = snap(Math.max(wanted, y === -Infinity ? wanted : y + s.h / 2));
      centre.set(b.id, { x: x + w / 2, y: cy });
      y = cy + s.h / 2 + 30;
    }
    x += w;
  });
  for (const b of ir.blocks) {
    const c = centre.get(b.id)!;
    const o = layout.positions?.[b.id];
    centre.set(b.id, { x: snap(o?.x ?? c.x), y: snap(o?.y ?? c.y) });
  }

  const boxes = new Map<string, Box>(ir.blocks.map((b) => {
    const c = centre.get(b.id)!;
    const s = sizes.get(b.id)!;
    return [b.id, { x: c.x - s.w / 2, y: c.y - s.h / 2, w: s.w, h: s.h }];
  }));
  const router = new Router([...boxes.values()].map((b) => ({ x: b.x - 4, y: b.y - 4, w: b.w + 8, h: b.h + 8 })), unionBox([...boxes.values()]));

  const wires: Node[] = [];
  const labels: Node[] = [];
  const extents: Box[] = [...boxes.values()];
  const stubs: { net: string; at: Point; branches: number }[] = [];
  const seen = new Set<string>();
  const snapped = (v: number) => Math.round(v / GRID) * GRID;

  for (const s of signals) {
    const a = boxes.get(s.from)!;
    const b = boxes.get(s.to)!;
    const incoming = signals.filter((q) => q.to === s.to && !back.has(q)).sort((p, q) => centre.get(p.from)!.y - centre.get(q.from)!.y);
    const slot = incoming.indexOf(s);
    const isBack = slot < 0 || b.x < a.x + a.w;
    const start: Point = isBack ? [snapped(a.x + a.w / 2), snapped(a.y + a.h + GRID)] : [snapped(a.x + a.w + GRID), snapped(a.y + a.h / 2)];
    const step = Math.min(20, (b.h - 10) / Math.max(incoming.length - 1, 1));
    const endY = snapped(b.y + b.h / 2 + (isBack ? 0 : (slot - (incoming.length - 1) / 2) * step));
    const end: Point = isBack ? [snapped(b.x + b.w / 2), snapped(b.y + b.h + GRID)] : [snapped(b.x - GRID), endY];
    const route = router.route(s.from, { points: [start], dir: isBack ? 1 : 0 }, { points: [end], dir: isBack ? 1 : 2 });
    if (!route) {
      diagnostics.push(warn('ROUTE_FAILED', `Não foi possível rotear ${s.from} → ${s.to}.`));
      continue;
    }
    const first: Point = isBack ? [start[0], a.y + a.h] : [a.x + a.w, start[1]];
    const last: Point = isBack ? [end[0], b.y + b.h] : [b.x, end[1]];
    const points: Point[] = [first, ...route, last];
    const type = s.type ?? 'binary';
    const style = { stroke: theme.ink, width: type === 'data' ? theme.stroke * 1.8 : theme.stroke, dash: type === 'analog' ? [7, 4] : undefined };
    wires.push(poly(points, style), arrowHead(last[0], last[1], isBack ? -Math.PI / 2 : 0, 9, theme.ink));
    if (s.negated) wires.push(circle(last[0] - (isBack ? 0 : 5), last[1] + (isBack ? 5 : 0), 4, { stroke: theme.ink, width: theme.stroke, fill: theme.background ?? '#ffffff' }));
    extents.push(unionBox(points.map(([px, py]) => ({ x: px, y: py, w: 0, h: 0 }))));
    if (!seen.has(`${s.from}|${start}`)) {
      stubs.push({ net: s.from, at: start, branches: 1 });
      seen.add(`${s.from}|${start}`);
    }
    if (s.label) {
      // Above the horizontal stretch closest to the destination that is long enough for the text.
      const corners = points.filter((p, i) => i === 0 || i === points.length - 1 || !((points[i - 1]![1] === p[1] && points[i + 1]![1] === p[1]) || (points[i - 1]![0] === p[0] && points[i + 1]![0] === p[0])));
      const flat = corners.slice(1).map((p, i) => [corners[i]!, p] as const).filter(([p, q]) => p[1] === q[1]);
      const length = ([p, q]: readonly [Point, Point]) => Math.abs(q[0] - p[0]);
      const need = textWidth(s.label, theme.small) + 12;
      const chosen = [...flat].reverse().find((seg) => length(seg) >= need) ?? flat.sort((p, q) => length(q) - length(p))[0] ?? [first, last];
      labels.push(text((chosen[0][0] + chosen[1][0]) / 2, chosen[0][1] - 5, s.label, theme.small, theme.muted, { anchor: 'middle' }));
    }
  }
  const dots = router.junctions(stubs).map(([px, py]) => circle(px, py, theme.stroke * 2, { fill: theme.ink }));

  const shapes: Node[] = [];
  const items: Item[] = [];
  const fill = theme.background ?? '#ffffff';
  for (const b of ir.blocks) {
    const box = boxes.get(b.id)!;
    const { lines } = sizes.get(b.id)!;
    const c = centre.get(b.id)!;
    const type = b.type ?? 'block';
    const style = { stroke: type === 'start' || type === 'end' ? theme.accent : theme.ink, width: theme.stroke, fill: type === 'block' || type === 'timer' || type === 'state' ? theme.surface : fill };
    const nodes: Node[] = [];
    if (type === 'decision') nodes.push(poly([[c.x, box.y], [box.x + box.w, c.y], [c.x, box.y + box.h], [box.x, c.y]], style, true));
    else if (type === 'input' || type === 'output') nodes.push(poly([[box.x + 10, box.y], [box.x + box.w, box.y], [box.x + box.w - 10, box.y + box.h], [box.x, box.y + box.h]], style, true));
    else nodes.push(rect(box.x, box.y, box.w, box.h, style, type === 'start' || type === 'end' ? box.h / 2 : type === 'state' ? 10 : 0));
    if (type === 'timer') nodes.push(circle(box.x + box.w - 10, box.y + 10, 5, { stroke: theme.ink, width: 1 }), path([['M', box.x + box.w - 10, box.y + 7], ['L', box.x + box.w - 10, box.y + 10], ['L', box.x + box.w - 7, box.y + 10]], { stroke: theme.ink, width: 1 }));
    if (GATES.includes(type)) {
      nodes.push(text(c.x, c.y + theme.font * 0.5, lines[0]!, theme.font * 1.5, theme.ink, { anchor: 'middle', bold: true }));
      if (b.label) nodes.push(text(c.x, box.y - 5, b.label, theme.small, theme.muted, { anchor: 'middle' }));
    } else {
      lines.forEach((l, i) => nodes.push(text(c.x, c.y + theme.font * 0.35 + (i - (lines.length - 1) / 2) * theme.font * 1.3, l, theme.font, theme.ink, { anchor: 'middle', bold: true })));
    }
    shapes.push(group(nodes, { id: b.id, layer: 'blocks' }));
    items.push({ id: b.id, layer: 'blocks', label: b.label ?? b.id, box, x: c.x, y: c.y, rotate: 0, movable: true });
  }

  const frames: Node[] = [];
  for (const g of ir.groups ?? []) {
    const members = ir.blocks.filter((b) => b.group === g.id).map((b) => boxes.get(b.id)!);
    if (!members.length) continue;
    const u = unionBox(members);
    const frame = { x: u.x - 16, y: u.y - 16 - theme.font * 1.5, w: u.w + 32, h: u.h + 32 + theme.font * 1.5 };
    frames.push(rect(frame.x, frame.y, frame.w, frame.h, { stroke: theme.muted, width: 1, dash: [6, 4] }, 6), text(frame.x + 10, frame.y + theme.font * 1.3, g.label, theme.font, theme.muted, { bold: true }));
    extents.push(frame);
    for (const other of ir.blocks.filter((b) => b.group !== g.id)) {
      const o = boxes.get(other.id)!;
      if (o.x < frame.x + frame.w && frame.x < o.x + o.w && o.y < frame.y + frame.h && frame.y < o.y + o.h) {
        diagnostics.push(warn('FN_GROUP_OVERLAP', `Bloco ${other.id} aparece dentro do grupo ${g.id} sem pertencer a ele.`, other.id));
      }
    }
  }

  const bounds = unionBox(extents);
  const dx = 16 - bounds.x;
  const dy = 16 - bounds.y;
  return {
    scene: {
      width: bounds.w + 32,
      height: bounds.h + 32,
      background: theme.background,
      nodes: [group([group(frames, { layer: 'groups' }), group(wires, { layer: 'wires' }), ...shapes, group(dots, { layer: 'wires' }), group(labels, { layer: 'labels' })], { id: '__origin', transform: { x: dx, y: dy } })],
    },
    items: items.map((i) => ({ ...i, box: { ...i.box, x: i.box.x + dx, y: i.box.y + dy } })),
    diagnostics,
  };
}

export const functionalEngine: Engine<FunctionalIR> = { kind: 'functional', validate, render };
