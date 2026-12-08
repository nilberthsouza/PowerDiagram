import { Router, GRID, type Dir, type Point } from '../core/router.ts';
import { circle, group, line, overlaps, poly, text, unionBox, type Box, type Node } from '../core/scene.ts';
import { textWidth } from '../core/text.ts';
import { warn, type Diagnostic, type Engine, type Item, type RenderContext, type RenderResult } from '../core/types.ts';
import { SYMBOL_MAP, type SymbolDef } from '../symbols/library.ts';
import { computeNets, connectionId, parseRef, type Equipment, type SchematicIR } from './ir.ts';
import { autoLayout, labelLines } from './layout.ts';
import { validateSchematic } from './validate.ts';

const PHASE_COLORS = { A: '#c0392b', B: '#1e8449', C: '#1f5fa8', N: '#6b7280' } as const;
const snap = (v: number) => Math.round(v / GRID) * GRID;

interface Placed {
  e: Equipment;
  symbol: SymbolDef;
  x: number;
  y: number;
  rotate: number;
  scale: number;
  box: Box;
  terminals: Map<string, { x: number; y: number; dir: Dir }>;
}

function rotatePoint(x: number, y: number, deg: number): Point {
  const turns = ((Math.round(deg / 90) % 4) + 4) % 4;
  for (let i = 0; i < turns; i++) [x, y] = [-y, x];
  return [x, y];
}

function place(e: Equipment, x: number, y: number, rotate: number, scale: number): Placed {
  const symbol = SYMBOL_MAP[e.type] ?? SYMBOL_MAP['generic']!;
  const terminals = new Map<string, { x: number; y: number; dir: Dir }>();
  for (const t of symbol.terminals) {
    const [dx, dy] = rotatePoint(t.x * scale, t.y * scale, rotate);
    terminals.set(t.name, { x: snap(x + dx), y: snap(y + dy), dir: ((t.dir + Math.round(rotate / 90) + 4) % 4) as Dir });
  }
  const b = symbol.box;
  const a = rotatePoint(b.x * scale, b.y * scale, rotate);
  const c = rotatePoint((b.x + b.w) * scale, (b.y + b.h) * scale, rotate);
  return {
    e, symbol, x, y, rotate, scale, terminals,
    box: { x: x + Math.min(a[0], c[0]), y: y + Math.min(a[1], c[1]), w: Math.abs(c[0] - a[0]), h: Math.abs(c[1] - a[1]) },
  };
}

function render(ir: SchematicIR, ctx: RenderContext): RenderResult {
  const { theme, layout } = ctx;
  const diagnostics: Diagnostic[] = [];
  const auto = autoLayout(ir, theme);
  const placed = new Map<string, Placed>();
  for (const e of ir.equipment) {
    if (e.type === 'busbar') continue;
    const o = layout.positions?.[e.id];
    const p = auto.get(e.id)!;
    placed.set(e.id, place(e, snap(o?.x ?? p.x), snap(o?.y ?? p.y), o?.rotate ?? e.rotate ?? 0, o?.scale ?? 1));
  }

  // Buses stretch to cover everything connected to them.
  const buses = new Map<string, { e: Equipment; y: number; x0: number; x1: number }>();
  for (const e of ir.equipment) {
    if (e.type !== 'busbar') continue;
    const xs: number[] = [];
    for (const c of ir.connections) {
      const a = parseRef(c.from);
      const b = parseRef(c.to);
      const other = a.equipment === e.id ? b : b.equipment === e.id ? a : undefined;
      const t = other && placed.get(other.equipment)?.terminals.get(other.terminal ?? '');
      if (t) xs.push(t.x);
    }
    const o = layout.positions?.[e.id];
    const p = auto.get(e.id)!;
    const dx = (o?.x ?? p.x) - p.x;
    const x0 = xs.length ? Math.min(...xs, p.x) - 40 + Math.min(0, dx) : p.x - 80 + dx;
    const x1 = xs.length ? Math.max(...xs, p.x) + 40 + Math.max(0, dx) : p.x + 80 + dx;
    buses.set(e.id, { e, y: snap(o?.y ?? p.y), x0: snap(x0), x1: snap(x1) });
  }

  const obstacles: Box[] = [...placed.values()].map((p) => ({ x: p.box.x - 2, y: p.box.y + 2, w: p.box.w + 4, h: p.box.h - 4 }));
  const all = unionBox([...placed.values()].map((p) => p.box).concat([...buses.values()].map((b) => ({ x: b.x0, y: b.y, w: b.x1 - b.x0, h: 1 }))));
  const router = new Router(obstacles, all);
  const nets = computeNets(ir);
  const wires: Node[] = [];
  const wireLabels: Node[] = [];
  const stubs: { net: string; at: Point; branches: number }[] = [];
  const extents: Box[] = [];

  const endpoint = (ref: string, otherRef: string) => {
    const r = parseRef(ref);
    const bus = buses.get(r.equipment);
    if (bus) {
      const o = parseRef(otherRef);
      const t = placed.get(o.equipment)?.terminals.get(o.terminal ?? '');
      if (t && t.x > bus.x0 && t.x < bus.x1) return { points: [[t.x, bus.y]] as Point[], dir: (t.y < bus.y ? 3 : 1) as Dir, bus: true };
      const points: Point[] = [];
      for (let x = bus.x0 + 10; x < bus.x1; x += 10) points.push([x, bus.y]);
      return { points, dir: undefined, bus: true };
    }
    const t = placed.get(r.equipment)?.terminals.get(r.terminal ?? '');
    return t ? { points: [[t.x, t.y]] as Point[], dir: t.dir, bus: false } : undefined;
  };

  // Short, straight links first; signals last so they go around the power path.
  const order = ir.connections
    .map((c, i) => ({ c, id: connectionId(c, i) }))
    .sort((a, b) => Number(a.c.kind === 'signal') - Number(b.c.kind === 'signal'));
  const seenStub = new Set<string>();
  for (const { c, id } of order) {
    const from = endpoint(c.from, c.to);
    const to = endpoint(c.to, c.from);
    if (!from || !to) continue;
    const net = c.kind === 'signal' ? `signal:${id}` : nets.get(c.from)!;
    const route = router.route(net, from, to);
    if (!route) {
      diagnostics.push(warn('ROUTE_FAILED', `Não foi possível rotear ${c.from} → ${c.to}; afaste os componentes.`, id));
      continue;
    }
    const color = c.phase && !theme.mono ? PHASE_COLORS[c.phase] : theme.ink;
    const signal = c.kind === 'signal';
    wires.push(group([poly(route, { stroke: color, width: signal ? theme.stroke * 0.75 : theme.stroke, dash: signal ? [6, 4] : undefined })], { id: `wire:${id}`, layer: signal ? 'signals' : 'wires' }));
    extents.push(unionBox(route.map(([x, y]) => ({ x, y, w: 0, h: 0 }))));
    for (const [end, point] of [[from, route[0]!], [to, route.at(-1)!]] as const) {
      const k = `${net}|${point}`;
      if (c.kind === 'signal' || seenStub.has(k)) continue;
      seenStub.add(k);
      // A terminal counts as one branch (the device); a bus tap as two (the bar both ways).
      stubs.push({ net, at: point, branches: end.bus ? 2 : 1 });
    }
    if (c.label) {
      let best = 0;
      let length = -1;
      for (let i = 1; i < route.length; i++) {
        const l = Math.abs(route[i]![0] - route[i - 1]![0]) + Math.abs(route[i]![1] - route[i - 1]![1]);
        if (l > length) [best, length] = [i, l];
      }
      const [a, b] = [route[best - 1]!, route[best]!];
      const horizontal = a[1] === b[1];
      const x = (a[0] + b[0]) / 2 + (horizontal ? 0 : -4);
      const y = (a[1] + b[1]) / 2 + (horizontal ? -4 : 0);
      wireLabels.push(text(x, y, c.label, theme.small, theme.muted, horizontal ? { anchor: 'middle' } : { anchor: 'middle', rotate: -90 }));
      const w = textWidth(c.label, theme.small);
      extents.push({ x: x - w / 2, y: y - theme.small, w, h: theme.small });
    }
  }
  if (router.overlapped) diagnostics.push(warn('WIRE_OVERLAP', 'Há condutores de redes diferentes sobrepostos; cruzamento ambíguo. Ajuste as posições.'));

  const items: Item[] = [];
  const symbols: Node[] = [];
  const labels: Node[] = [];
  const labelBoxes: { id: string; box: Box }[] = [];

  for (const b of buses.values()) {
    const net = theme.ink;
    symbols.push(group([line(b.x0, b.y, b.x1, b.y, { stroke: net, width: theme.busStroke })], { id: b.e.id, layer: 'equipment' }));
    const lines = labelLines(b.e);
    lines.forEach((l, i) => {
      const y = b.y + theme.font * 0.35 + (i - (lines.length - 1) / 2) * theme.font * 1.2;
      labels.push(text(b.x0 - 8, y, l, i ? theme.small : theme.font, i ? theme.muted : theme.ink, { anchor: 'end', bold: !i }));
      const w = textWidth(l, theme.font, !i);
      extents.push({ x: b.x0 - 8 - w, y: y - theme.font, w, h: theme.font });
    });
    const box = { x: b.x0, y: b.y - 6, w: b.x1 - b.x0, h: 12 };
    extents.push(box);
    items.push({ id: b.e.id, layer: 'equipment', label: b.e.tag ?? b.e.id, box, x: layout.positions?.[b.e.id]?.x ?? auto.get(b.e.id)!.x, y: b.y, rotate: 0, movable: true });
  }

  for (const p of placed.values()) {
    const { e, symbol } = p;
    const inside = e.type === 'relay' ? [...(e.functions?.length ? [e.functions.join('/')] : []), e.tag ?? e.name ?? ''] : e.type === 'generic' || !SYMBOL_MAP[e.type] ? [e.tag ?? e.type] : e.type === 'breaker-ansi' ? ['52'] : undefined;
    symbols.push(group(symbol.draw({ theme, label: inside?.filter(Boolean) }), { id: e.id, layer: 'equipment', transform: { x: p.x, y: p.y, rotate: p.rotate, scale: p.scale } }));
    extents.push(p.box);
    const lines = e.type === 'relay' || e.type === 'generic' ? (e.ratings ?? []) : labelLines(e);
    const sideways = Math.round(p.rotate / 90) % 2 !== 0;
    lines.forEach((l, i) => {
      const size = i ? theme.small : theme.font;
      const w = textWidth(l, size, !i);
      const x = sideways ? p.x : p.box.x - 6;
      const y = sideways ? p.box.y - 6 - (lines.length - 1 - i) * theme.font * 1.2 : p.y + size * 0.35 + (i - (lines.length - 1) / 2) * theme.font * 1.2;
      labels.push(text(x, y, l, size, i ? theme.muted : theme.ink, { anchor: sideways ? 'middle' : 'end', bold: !i }));
      const box = { x: sideways ? x - w / 2 : x - w, y: y - size * 0.8, w, h: size };
      labelBoxes.push({ id: e.id, box });
      extents.push(box);
    });
    items.push({
      id: e.id, layer: 'equipment', label: e.tag ?? e.id, box: p.box, x: p.x, y: p.y, rotate: p.rotate, movable: true,
      terminals: [...p.terminals].map(([name, t]) => ({ ref: `${e.id}.${name}`, x: t.x, y: t.y })),
    });
  }

  const list = [...placed.values()];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      if (overlaps(list[i]!.box, list[j]!.box)) diagnostics.push(warn('SYMBOL_OVERLAP', `Símbolos sobrepostos: ${list[i]!.e.id} e ${list[j]!.e.id}.`, list[i]!.e.id));
    }
    for (const l of labelBoxes) {
      if (l.id !== list[i]!.e.id && overlaps(l.box, list[i]!.box)) diagnostics.push(warn('LABEL_OVERLAP', `Identificação de ${l.id} sobre o símbolo ${list[i]!.e.id}.`, l.id));
    }
  }

  const dots = router.junctions(stubs).map(([x, y]) => circle(x, y, theme.stroke * 2.1, { fill: theme.ink }));

  const notes: Node[] = [];
  let noteY = unionBox(extents).y + unionBox(extents).h + 28;
  for (const a of ir.annotations ?? []) {
    const near = a.near ? items.find((i) => i.id === a.near) : undefined;
    const x = near ? near.box.x + near.box.w + 8 : unionBox(extents).x;
    const y = near ? near.box.y + theme.small : (noteY += theme.small * 1.5);
    notes.push(text(x, y, a.text, theme.small, theme.muted));
    extents.push({ x, y: y - theme.small, w: textWidth(a.text, theme.small), h: theme.small });
  }

  // Shift everything so the content starts at a margin of 16 units.
  const bounds = unionBox(extents);
  const dx = 16 - bounds.x;
  const dy = 16 - bounds.y;
  const move = (b: Box) => ({ ...b, x: b.x + dx, y: b.y + dy });
  return {
    scene: {
      width: bounds.w + 32,
      height: bounds.h + 32,
      background: theme.background,
      nodes: [group([...wires, ...symbols, group(dots, { layer: 'wires' }), group([...labels, ...wireLabels], { layer: 'labels' }), group(notes, { layer: 'notes' })], { id: '__origin', transform: { x: dx, y: dy } })],
    },
    items: items.map((i) => ({ ...i, box: move(i.box), terminals: i.terminals?.map((t) => ({ ...t, x: t.x + dx, y: t.y + dy })) })),
    diagnostics,
  };
}

export const schematicEngine: Engine<SchematicIR> = { kind: 'schematic', validate: validateSchematic, render };
