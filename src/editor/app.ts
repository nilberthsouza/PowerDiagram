import { toPdf } from '../core/pdf.ts';
import { toSvg, nodeToSvg } from '../core/svg.ts';
import { PRESETS, resolveSettings } from '../core/theme.ts';
import { hasErrors, type FigureKind, type Item, type Placement } from '../core/types.ts';
import { buildProject, DISCLAIMER, newProject, type Built, type Project } from '../engine.ts';
import { SYMBOLS, SYMBOL_MAP } from '../symbols/library.ts';
// Templates are the acceptance examples.
import t1 from '../../examples/01-unifilar-se.json' with { type: 'json' };
import t2 from '../../examples/02-protecao-sobrecorrente.json' with { type: 'json' };
import t3 from '../../examples/03-funcional-falha.json' with { type: 'json' };
import t4 from '../../examples/04-fasorial.json' with { type: 'json' };
import t5 from '../../examples/05-curvas-protecao.json' with { type: 'json' };
import t6 from '../../examples/06-infografico-mho-quad.json' with { type: 'json' };
import t9 from '../../examples/09-circuito-corrente-tc.json' with { type: 'json' };

const TEMPLATES: [string, unknown][] = [
  ['Unifilar de subestação', t1], ['Proteção 50/51', t2], ['Sequência funcional', t3], ['Diagrama fasorial', t4],
  ['Curvas de proteção', t5], ['Infográfico MHO × Quad', t6], ['Circuito de corrente', t9],
];

const server = (window as unknown as { POWERDIAGRAM_SERVER: { token: string } | null }).POWERDIAGRAM_SERVER;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const overlay = document.getElementById('overlay') as unknown as SVGSVGElement;
const viewport = $('viewport');
const stage = $('stage');

let project: Project = structuredClone(t1) as unknown as Project;
let built: Built;
let selection = new Set<string>();
let tab: 'element' | 'project' | 'json' = 'element';
let view = { x: 20, y: 20, zoom: 1 };
let connecting = false;
let pending: string | undefined;
let dirty = false;
const undoStack: string[] = [];
const redoStack: string[] = [];

// ---------- state ----------

function change(mutate: () => void) {
  const before = JSON.stringify(project);
  mutate();
  if (JSON.stringify(project) === before) return;
  undoStack.push(before);
  if (undoStack.length > 200) undoStack.shift();
  redoStack.length = 0;
  dirty = true;
  refresh();
}

function travel(from: string[], to: string[]) {
  const state = from.pop();
  if (state === undefined) return;
  to.push(JSON.stringify(project));
  project = JSON.parse(state);
  dirty = true;
  refresh();
}

function load(next: Project) {
  project = next;
  undoStack.length = redoStack.length = 0;
  selection = new Set();
  pending = undefined;
  dirty = false;
  refresh();
  fit();
}

const layoutState = () => (project.layout ??= {});
const positions = () => (layoutState().positions ??= {});
const itemById = (id: string) => built.items.find((i) => i.id === id);

// ---------- drawing ----------

function refresh() {
  built = buildProject(project);
  selection = new Set([...selection].filter((id) => built.items.some((i) => i.id === id)));
  $('drawing').innerHTML = toSvg(built.page.scene); // toSvg escapes every string
  const { width, height } = built.page.scene;
  stage.style.width = `${width}px`;
  stage.style.height = `${height}px`;
  stage.style.background = built.page.scene.background ?? 'repeating-conic-gradient(#fff 0 25%, #f3f4f6 0 50%) 0 0 / 16px 16px';
  overlay.setAttribute('width', String(width));
  overlay.setAttribute('height', String(height));
  drawOverlay();
  drawPanel();
  drawDiagnostics();
  ($('undo') as HTMLButtonElement).disabled = !undoStack.length;
  ($('redo') as HTMLButtonElement).disabled = !redoStack.length;
  ($('preset') as HTMLSelectElement).value = project.settings?.preset ?? 'minimal';
  document.title = `${dirty ? '• ' : ''}${project.meta?.title || 'PowerDiagram'}`;
}

function svgEl(name: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function drawOverlay(drag?: { dx: number; dy: number; guides: [number, number, number, number][] }) {
  overlay.replaceChildren();
  const { width, height } = built.page.scene;
  if (($('grid') as HTMLInputElement).checked) {
    const step = 20 * built.page.offset.scale;
    const { x, y } = built.page.offset;
    for (let gx = x % step; gx < width; gx += step) overlay.append(svgEl('line', { x1: gx, y1: 0, x2: gx, y2: height, class: 'gridline' }));
    for (let gy = y % step; gy < height; gy += step) overlay.append(svgEl('line', { x1: 0, y1: gy, x2: width, y2: gy, class: 'gridline' }));
  }
  // Larger boxes first, so nested blocks stay clickable.
  for (const item of [...built.items].sort((a, b) => b.box.w * b.box.h - a.box.w * a.box.h)) {
    const selected = selection.has(item.id);
    const offset = selected && drag ? drag : { dx: 0, dy: 0 };
    const rect = svgEl('rect', {
      x: item.box.x + offset.dx - 2, y: item.box.y + offset.dy - 2, width: item.box.w + 4, height: item.box.h + 4,
      class: selected ? 'hit selected' : 'hit',
    });
    rect.dataset['id'] = item.id;
    overlay.append(rect);
  }
  if (connecting) {
    for (const item of built.items) {
      const points = item.terminals ?? [{ ref: item.id, x: item.box.x + item.box.w / 2, y: item.box.y + item.box.h / 2 }];
      for (const t of points) {
        const c = svgEl('circle', { cx: t.x, cy: t.y, r: 5 / Math.min(view.zoom, 1.5), class: t.ref === pending ? 'terminal chosen' : 'terminal' });
        c.dataset['ref'] = t.ref;
        const title = svgEl('title', {});
        title.textContent = t.ref;
        c.append(title);
        overlay.append(c);
      }
    }
  }
  for (const [x1, y1, x2, y2] of drag?.guides ?? []) overlay.append(svgEl('line', { x1, y1, x2, y2, class: 'guide' }));
}

function drawDiagnostics() {
  const footer = $('diagnostics');
  footer.replaceChildren();
  const list = built.diagnostics;
  const head = document.createElement('div');
  head.className = 'muted';
  head.textContent = `${list.filter((d) => d.severity === 'ERROR').length} erro(s), ${list.filter((d) => d.severity === 'WARNING').length} aviso(s). ${DISCLAIMER}`;
  footer.append(head);
  for (const d of list) {
    const line = document.createElement('div');
    line.className = d.severity;
    line.textContent = `${d.severity} ${d.code}: ${d.message}`;
    if (d.ref) line.onclick = () => { selection = new Set([d.ref!]); drawOverlay(); drawPanel(); };
    footer.append(line);
  }
}

function applyView() {
  stage.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`;
}

function fit() {
  const { width, height } = built.page.scene;
  const r = viewport.getBoundingClientRect();
  view.zoom = Math.max(0.05, Math.min((r.width - 40) / width, (r.height - 40) / height, 2));
  view.x = (r.width - width * view.zoom) / 2;
  view.y = (r.height - height * view.zoom) / 2;
  applyView();
}

// ---------- editing ----------

const movable = () => [...selection].map(itemById).filter((i): i is Item => !!i && i.movable);

/** Moves items by a distance expressed in engine units. */
function moveBy(items: Item[], delta: (i: Item) => [number, number]) {
  change(() => {
    for (const item of items) {
      const [dx, dy] = delta(item);
      if (!dx && !dy) continue;
      const current: Placement = positions()[item.id] ?? {};
      positions()[item.id] = { ...current, x: Math.round(item.x + dx), y: Math.round(item.y + dy) };
    }
  });
}

function rotate() {
  if (project.kind !== 'schematic') return;
  change(() => {
    for (const item of movable()) positions()[item.id] = { ...positions()[item.id], x: item.x, y: item.y, rotate: (item.rotate + 90) % 360 };
  });
}

interface Block { id?: string; children?: Block[] }

function findBlock(id: string, blocks: Block[] = project.ir.body, prefix = 'b'): { list: Block[]; index: number } | undefined {
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]!;
    const own = b.id ?? `${prefix}${i + 1}`;
    if (own === id) return { list: blocks, index: i };
    const found = b.children && findBlock(id, b.children, `${own}.`);
    if (found) return found;
  }
  return undefined;
}

function remove() {
  if (!selection.size) return;
  change(() => {
    const ids = selection;
    const ir = project.ir;
    if (project.kind === 'schematic') {
      ir.equipment = ir.equipment.filter((e: { id: string }) => !ids.has(e.id));
      const keep = (ref: string) => ir.equipment.some((e: { id: string }) => ref === e.id || ref.startsWith(`${e.id}.`));
      ir.connections = ir.connections.filter((c: { from: string; to: string }) => keep(c.from) && keep(c.to));
      for (const a of ir.annotations ?? []) if (ids.has(a.near)) delete a.near;
    } else if (project.kind === 'functional') {
      ir.blocks = ir.blocks.filter((b: { id: string }) => !ids.has(b.id));
      ir.signals = ir.signals.filter((s: { from: string; to: string }) => !ids.has(s.from) && !ids.has(s.to));
    } else if (project.kind === 'illustration') {
      // Generated ids depend on position, so remove from the last to the first.
      for (const id of [...ids].sort().reverse()) {
        const found = findBlock(id);
        found?.list.splice(found.index, 1);
      }
    } else return;
    for (const id of ids) delete positions()[id];
  });
}

function uniqueId(base: string, used: string[]): string {
  let n = 1;
  while (used.includes(`${base}${n}`)) n++;
  return `${base}${n}`;
}

function viewCentre(): { x: number; y: number } {
  const r = viewport.getBoundingClientRect();
  const { offset } = built.page;
  const origin = built.content.scene.nodes.find((n) => n.type === 'group' && n.id === '__origin');
  const shift = origin?.type === 'group' ? origin.transform : undefined;
  const snap = (v: number) => Math.round(v / 10) * 10;
  return {
    x: snap(((r.width / 2 - view.x) / view.zoom - offset.x) / offset.scale - (shift?.x ?? 0)),
    y: snap(((r.height / 2 - view.y) / view.zoom - offset.y) / offset.scale - (shift?.y ?? 0)),
  };
}

function add(type: string) {
  change(() => {
    const ir = project.ir;
    if (project.kind === 'schematic') {
      const id = uniqueId(type, ir.equipment.map((e: { id: string }) => e.id));
      ir.equipment.push({ id, type, tag: id.toUpperCase() });
      positions()[id] = viewCentre();
      selection = new Set([id]);
    } else if (project.kind === 'functional') {
      const id = uniqueId(type, ir.blocks.map((b: { id: string }) => b.id));
      ir.blocks.push({ id, type, label: ['and', 'or', 'not'].includes(type) ? '' : 'Novo bloco' });
      positions()[id] = viewCentre();
      selection = new Set([id]);
    } else if (project.kind === 'illustration') {
      const id = uniqueId('novo', JSON.stringify(ir).match(/novo\d+/g) ?? []);
      const samples: Record<string, object> = {
        panel: { title: 'Painel', children: [{ type: 'text', text: 'Texto' }] },
        bullets: { items: ['Item'] },
        steps: { steps: [{ title: 'Etapa', text: 'Descrição' }] },
        table: { columns: ['Coluna A', 'Coluna B'], rows: [['', '']] },
        row: { children: [{ type: 'text', text: 'Esquerda' }, { type: 'text', text: 'Direita' }] },
        canvas: { width: 400, height: 160, elements: [{ type: 'rect', x: 20, y: 40, w: 120, h: 60, text: 'Forma' }, { type: 'arrow', points: [[140, 70], [260, 70]] }] },
      };
      ir.body.push({ id, type, ...(samples[type] ?? { text: 'Texto' }) });
      selection = new Set([id]);
    }
  });
}

function connect(ref: string) {
  if (!pending) {
    pending = ref;
    drawOverlay();
    return;
  }
  const from = pending;
  pending = undefined;
  if (from === ref) return drawOverlay();
  change(() => {
    if (project.kind === 'schematic') project.ir.connections.push({ id: uniqueId('w', project.ir.connections.map((c: { id?: string }) => c.id ?? '')), from, to: ref });
    else if (project.kind === 'functional') project.ir.signals.push({ from, to: ref });
  });
}

function align(mode: 'left' | 'centre' | 'right' | 'top' | 'middle' | 'bottom' | 'hspread' | 'vspread') {
  const items = movable();
  if (items.length < 2) return;
  const scale = built.page.offset.scale;
  const horizontal = ['left', 'centre', 'right', 'hspread'].includes(mode);
  const start = (i: Item) => (horizontal ? i.box.x : i.box.y);
  const size = (i: Item) => (horizontal ? i.box.w : i.box.h);
  let target: (i: Item) => number;
  if (mode === 'hspread' || mode === 'vspread') {
    const sorted = [...items].sort((a, b) => start(a) - start(b));
    const first = start(sorted[0]!) + size(sorted[0]!) / 2;
    const last = start(sorted.at(-1)!) + size(sorted.at(-1)!) / 2;
    target = (i) => first + ((last - first) * sorted.indexOf(i)) / (sorted.length - 1) - size(i) / 2;
  } else if (mode === 'left' || mode === 'top') {
    const v = Math.min(...items.map(start));
    target = () => v;
  } else if (mode === 'right' || mode === 'bottom') {
    const v = Math.max(...items.map((i) => start(i) + size(i)));
    target = (i) => v - size(i);
  } else {
    const v = items.reduce((s, i) => s + start(i) + size(i) / 2, 0) / items.length;
    target = (i) => v - size(i) / 2;
  }
  moveBy(items, (i) => {
    const d = (target(i) - start(i)) / scale;
    return horizontal ? [d, 0] : [0, d];
  });
}

const withGroups = (id: string) => project.layout?.groups?.find((g) => g.includes(id)) ?? [id];

function setGroup(on: boolean) {
  if (!selection.size) return;
  change(() => {
    const groups = (layoutState().groups ?? []).filter((g) => !g.some((id) => selection.has(id)));
    if (on && selection.size > 1) groups.push([...selection]);
    layoutState().groups = groups;
  });
}

// ---------- panels ----------

function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag) as HTMLElementTagNameMap[K];
  Object.assign(el as object, props);
  el.append(...children);
  return el;
}

function field(label: string, value: unknown, apply: (v: string) => void, options?: string[]) {
  const make = (tag: 'input' | 'select' | 'textarea') => document.createElement(tag) as HTMLInputElement;
  const input = make(options ? 'select' : String(value ?? '').includes('\n') ? 'textarea' : 'input');
  for (const o of options ?? []) input.append(new Option(o || '—', o));
  input.value = String(value ?? '');
  input.onchange = () => change(() => apply(input.value));
  return h('label', { className: 'field' }, label, input);
}

function check(label: string, value: boolean, apply: (v: boolean) => void) {
  const input = h('input', { type: 'checkbox', checked: value });
  input.onchange = () => change(() => apply(input.checked));
  return h('label', { className: 'field' }, label, input);
}

/** Assigns or removes a property depending on whether the field was left empty. */
function set(target: any, key: string, value: unknown) {
  if (value === '' || value === undefined || (Array.isArray(value) && !value.length)) delete target[key];
  else target[key] = value;
}

const list = (v: string) => v.split(';').map((s) => s.trim()).filter(Boolean);
const lines = (v: string) => v.split('\n').filter((s) => s.trim());

function elementPanel(): Node[] {
  const out: Node[] = [];
  const ids = [...selection];
  if (ids.length > 1) {
    const buttons: [string, Parameters<typeof align>[0]][] = [['⇤', 'left'], ['↔', 'centre'], ['⇥', 'right'], ['⤒', 'top'], ['↕', 'middle'], ['⤓', 'bottom'], ['Distribuir H', 'hspread'], ['Distribuir V', 'vspread']];
    out.push(h('h3', {}, `${ids.length} selecionados`));
    out.push(h('div', { className: 'row' }, ...buttons.map(([label, mode]) => h('button', { title: mode, onclick: () => align(mode) }, label))));
    out.push(h('div', { className: 'row' }, h('button', { onclick: () => setGroup(true) }, 'Agrupar'), h('button', { onclick: () => setGroup(false) }, 'Desagrupar'), h('button', { onclick: remove }, 'Excluir')));
    return out;
  }
  const item = ids[0] ? itemById(ids[0]) : undefined;
  if (!item) {
    out.push(h('p', { className: 'muted' }, project.kind === 'chart' ? 'Gráficos são definidos pelos dados: edite na aba JSON.' : 'Selecione um elemento no desenho.'));
  } else {
    out.push(h('h3', {}, item.label));
    if (item.movable) {
      const place = (key: keyof Placement) => (v: string) => {
        const n = Number(v.replace(',', '.'));
        if (Number.isFinite(n)) positions()[item.id] = { ...positions()[item.id], x: item.x, y: item.y, [key]: key === 'scale' ? Math.min(Math.max(n, 0.5), 3) : n };
      };
      out.push(field('X', item.x, place('x')), field('Y', item.y, place('y')));
      if (project.kind === 'schematic') out.push(field('Rotação', item.rotate, place('rotate'), ['0', '90', '180', '270']), field('Escala', positions()[item.id]?.scale ?? 1, place('scale')));
    }
    if (project.kind === 'schematic') {
      const e = project.ir.equipment.find((x: { id: string }) => x.id === item.id);
      if (e) {
        out.push(
          h('h3', {}, 'Dados'),
          field('Tipo', e.type, (v) => (e.type = v), SYMBOLS.map((s) => s.id)),
          field('Identificação', e.tag, (v) => set(e, 'tag', v)),
          field('Nome', e.name, (v) => set(e, 'name', v)),
          field('Valores (;)', e.ratings?.join('; '), (v) => set(e, 'ratings', list(v))),
          field('Funções (;)', e.functions?.join('; '), (v) => set(e, 'functions', list(v))),
          field('Fase', e.phase, (v) => set(e, 'phase', v), ['', 'A', 'B', 'C', 'N']),
          field('Fabricante', e.manufacturer, (v) => set(e, 'manufacturer', v)),
          field('Modelo', e.model, (v) => set(e, 'model', v)),
          h('h3', {}, 'Terminais e conexões'),
          h('div', { className: 'muted' }, (SYMBOL_MAP[e.type] ?? SYMBOL_MAP['generic'])!.terminals.map((t) => t.name).join(', ') || 'barramento'),
        );
        project.ir.connections.forEach((c: { from: string; to: string }, i: number) => {
          if (![c.from, c.to].some((r) => r === e.id || r.startsWith(`${e.id}.`))) return;
          out.push(h('div', { className: 'row' }, h('span', {}, `${c.from} → ${c.to}`), h('button', { title: 'Excluir conexão', onclick: () => change(() => project.ir.connections.splice(i, 1)) }, '×')));
        });
      }
    } else if (project.kind === 'functional') {
      const b = project.ir.blocks.find((x: { id: string }) => x.id === item.id);
      if (b) {
        out.push(
          field('Rótulo', b.label, (v) => set(b, 'label', v)),
          field('Tipo', b.type ?? 'block', (v) => (b.type = v), ['block', 'input', 'output', 'and', 'or', 'not', 'timer', 'decision', 'state', 'start', 'end']),
          field('Grupo', b.group, (v) => set(b, 'group', v), ['', ...(project.ir.groups ?? []).map((g: { id: string }) => g.id)]),
          h('h3', {}, 'Sinais'),
        );
        project.ir.signals.forEach((s: { from: string; to: string }, i: number) => {
          if (s.from !== b.id && s.to !== b.id) return;
          out.push(h('div', { className: 'row' }, h('span', {}, `${s.from} → ${s.to}`), h('button', { title: 'Excluir sinal', onclick: () => change(() => project.ir.signals.splice(i, 1)) }, '×')));
        });
      }
    } else if (project.kind === 'illustration') {
      const found = findBlock(item.id);
      const b = found?.list[found.index] as any;
      if (b) {
        if ('title' in b || b.type === 'panel') out.push(field('Título', b.title, (v) => set(b, 'title', v)));
        if ('text' in b) out.push(field('Texto', b.text, (v) => (b.text = v)));
        if (b.items) out.push(field('Itens', b.items.join('\n') + '\n', (v) => (b.items = lines(v))));
        out.push(field('Cor (0–5)', b.accent ?? 0, (v) => (b.accent = Math.max(0, Number(v) || 0))));
      }
    }
    if (item.movable) {
      out.push(h('div', { className: 'row' }, h('button', { onclick: rotate, hidden: project.kind !== 'schematic' }, 'Girar 90°'), h('button', { onclick: remove }, 'Excluir')));
    }
  }
  const layers = [...new Set(['equipment', 'blocks', 'wires', 'signals', 'labels', 'notes', 'groups', 'grid', 'data', 'axes', 'legend'])].filter((l) => $('drawing').querySelector(`[data-layer="${l}"]`) || project.layout?.hiddenLayers?.includes(l));
  if (layers.length) {
    out.push(h('h3', {}, 'Camadas'));
    for (const layer of layers) {
      out.push(check(layer, !project.layout?.hiddenLayers?.includes(layer), (on) => {
        const hidden = new Set(layoutState().hiddenLayers ?? []);
        if (on) hidden.delete(layer);
        else hidden.add(layer);
        layoutState().hiddenLayers = [...hidden];
      }));
    }
  }
  return out;
}

function projectPanel(): Node[] {
  const meta = (project.meta ??= {});
  const settings = (project.settings ??= {});
  const effective = resolveSettings(settings).settings;
  const metaField = (label: string, key: keyof typeof meta) => field(label, meta[key], (v) => set(meta, key, v));
  const number = (label: string, key: 'widthMm' | 'heightMm' | 'marginMm' | 'fontScale' | 'lineScale') =>
    field(label, settings[key], (v) => {
      const n = Number(v.replace(',', '.'));
      set(settings, key, v === '' || !(n >= 0) ? '' : n);
    });
  const out: Node[] = [
    h('h3', {}, 'Texto e carimbo'),
    metaField('Título', 'title'), metaField('Subtítulo', 'subtitle'), metaField('Legenda', 'caption'),
    metaField('Autor', 'author'), metaField('Organização', 'organization'), metaField('Desenho nº', 'drawingNumber'),
    metaField('Folha', 'sheet'), metaField('Revisão', 'revision'), metaField('Data', 'date'), metaField('Norma', 'standard'),
    h('h3', {}, 'Página'),
    field('Formato', effective.page ?? 'auto', (v) => (settings.page = v), ['auto', 'A4', 'A3', 'A2', 'A1', 'A0', '1:1', '4:5', '16:9', '9:16', 'ieee-1col', 'ieee-2col']),
    field('Orientação', effective.orientation ?? 'portrait', (v) => (settings.orientation = v as 'portrait'), ['portrait', 'landscape']),
    number('Largura mm', 'widthMm'), number('Altura mm', 'heightMm'), number('Margem mm', 'marginMm'),
    field('Fundo', settings.background ?? 'white', (v) => (settings.background = v), ['white', 'black', 'transparent']),
    number('Escala fonte', 'fontScale'), number('Escala linha', 'lineScale'),
    check('Monocromático', !!effective.mono, (v) => (settings.mono = v)),
    check('Título visível', effective.showTitle !== false, (v) => (settings.showTitle = v)),
    check('Carimbo', !!effective.titleBlock, (v) => (settings.titleBlock = v)),
  ];
  const questions = project.interpretation?.needsConfirmation ?? [];
  if (questions.length) {
    out.push(h('h3', {}, 'Confirmações pendentes'));
    questions.forEach((q, i) => {
      out.push(h('p', {}, q.question), h('button', { onclick: () => change(() => project.interpretation!.needsConfirmation!.splice(i, 1)) }, 'Marcar como confirmada'));
    });
  }
  for (const key of ['explicit', 'inferred', 'unknown'] as const) {
    const values = project.interpretation?.[key];
    if (values?.length) out.push(h('h3', {}, { explicit: 'Informado', inferred: 'Inferido', unknown: 'Desconhecido' }[key]), h('div', { className: 'muted' }, values.join('; ')));
  }
  return out;
}

function jsonPanel(): Node[] {
  const area = h('textarea', { className: 'json', spellcheck: false, value: JSON.stringify(project, null, 2) });
  const message = h('span', { className: 'ERROR' });
  const apply = h('button', {
    onclick: () => {
      try {
        const next = JSON.parse(area.value);
        if (next?.format !== 'powerdiagram') throw new Error('não é um projeto PowerDiagram');
        change(() => (project = next));
      } catch (e) {
        message.textContent = (e as Error).message;
      }
    },
  }, 'Aplicar');
  return [area, h('div', { className: 'row' }, apply, message)];
}

function drawPanel() {
  $('panel').replaceChildren(...(tab === 'element' ? elementPanel() : tab === 'project' ? projectPanel() : jsonPanel()));
}

const stored = (key: string): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(`powerdiagram.${key}`) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
const store = (key: string, value: string[]) => {
  try {
    localStorage.setItem(`powerdiagram.${key}`, JSON.stringify(value));
  } catch {
    // Storage may be unavailable on file:// pages.
  }
};

function paletteEntries(): { id: string; name: string; category: string }[] {
  if (project.kind === 'schematic') return SYMBOLS;
  const simple = (category: string, entries: [string, string][]) => entries.map(([id, name]) => ({ id, name, category }));
  if (project.kind === 'functional') return simple('Blocos', [['block', 'Bloco'], ['input', 'Entrada'], ['output', 'Saída'], ['and', 'Porta E'], ['or', 'Porta OU'], ['not', 'Porta NÃO'], ['timer', 'Temporizador'], ['decision', 'Decisão'], ['state', 'Estado'], ['start', 'Início'], ['end', 'Fim']]);
  if (project.kind === 'illustration') return simple('Elementos', [['heading', 'Título de seção'], ['text', 'Texto'], ['panel', 'Painel'], ['row', 'Colunas'], ['bullets', 'Lista'], ['steps', 'Etapas'], ['table', 'Tabela'], ['callout', 'Destaque'], ['canvas', 'Formas e setas']]);
  return [];
}

function drawPalette() {
  const query = ($('search') as HTMLInputElement).value.trim().toLowerCase();
  const entries = paletteEntries();
  const favourites = stored('favourites');
  const { theme } = resolveSettings();
  const entry = (e: { id: string; name: string }) => {
    const button = h('button', { className: 'add', onclick: () => { store('recent', [e.id, ...stored('recent').filter((r) => r !== e.id)].slice(0, 6)); add(e.id); drawPalette(); } });
    const symbol = project.kind === 'schematic' ? SYMBOL_MAP[e.id] : undefined;
    if (symbol && symbol.id !== 'busbar') {
      const icon = svgEl('svg', { viewBox: '-32 -34 64 68' });
      icon.innerHTML = symbol.draw({ theme, label: ['?'] }).map(nodeToSvg).join('');
      button.append(icon);
    }
    button.append(e.name);
    const star = h('button', {
      className: favourites.includes(e.id) ? 'star on' : 'star', title: 'Favorito', textContent: '★',
      onclick: () => { store('favourites', favourites.includes(e.id) ? favourites.filter((f) => f !== e.id) : [...favourites, e.id]); drawPalette(); },
    });
    return h('div', { className: 'entry' }, button, star);
  };
  const out: Node[] = [];
  const section = (title: string, items: typeof entries) => {
    if (items.length) out.push(h('h3', {}, title), ...items.map(entry));
  };
  const matches = entries.filter((e) => `${e.name} ${e.id}`.toLowerCase().includes(query));
  if (!query) {
    section('Favoritos', entries.filter((e) => favourites.includes(e.id)));
    section('Recentes', stored('recent').flatMap((id) => entries.filter((e) => e.id === id)));
  }
  for (const category of [...new Set(matches.map((e) => e.category))]) section(category, matches.filter((e) => e.category === category));
  out.push(h('h3', {}, 'Templates'));
  for (const [name, template] of TEMPLATES) {
    out.push(h('div', { className: 'entry' }, h('button', { className: 'add', onclick: () => { if (confirmDiscard()) { load(structuredClone(template) as Project); drawPalette(); } } }, name)));
  }
  $('palette').replaceChildren(...out);
}

// ---------- files ----------

const confirmDiscard = () => !dirty || confirm('Há alterações não salvas. Descartar?');
const fileName = () => (project.meta?.title || 'figura').normalize('NFD').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'figura';

function download(data: BlobPart, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function save() {
  const text = JSON.stringify(project, null, 2) + '\n';
  if (server) {
    const res = await fetch('/project', { method: 'PUT', headers: { 'x-powerdiagram-token': server.token }, body: text });
    if (!res.ok) return alert(`Não foi possível salvar: ${await res.text()}`);
  } else download(text, `${fileName()}.json`, 'application/json');
  dirty = false;
  refresh();
}

function exportable(): boolean {
  return !hasErrors(built.diagnostics) || confirm('A figura tem ERROS. Exportar mesmo assim?');
}

function exportPng() {
  if (!exportable()) return;
  const dpi = Number(($('dpi') as HTMLSelectElement).value);
  const width = Math.round((built.page.widthMm / 25.4) * dpi);
  const height = Math.round((built.page.heightMm / 25.4) * dpi);
  const url = URL.createObjectURL(new Blob([toSvg({ ...built.page.scene })], { type: 'image/svg+xml' }));
  const image = new Image();
  image.onload = () => {
    const canvas = h('canvas', { width, height });
    canvas.getContext('2d')!.drawImage(image, 0, 0, width, height);
    URL.revokeObjectURL(url);
    canvas.toBlob((blob) => (blob ? download(blob, `${fileName()}.png`, 'image/png') : alert('PNG grande demais; reduza a resolução.')), 'image/png');
  };
  image.src = url;
}

// ---------- events ----------

function pagePoint(e: MouseEvent) {
  const r = viewport.getBoundingClientRect();
  return { x: (e.clientX - r.left - view.x) / view.zoom, y: (e.clientY - r.top - view.y) / view.zoom };
}

viewport.addEventListener('pointerdown', (e) => {
  viewport.focus();
  const target = e.target as SVGElement;
  const ref = target.dataset?.['ref'];
  if (ref && connecting) return connect(ref);
  const id = target.dataset?.['id'];
  const start = pagePoint(e);
  const origin = { cx: e.clientX, cy: e.clientY, x: view.x, y: view.y };
  if (id && e.button === 0) {
    const group = withGroups(id);
    if (e.shiftKey) {
      const remove = selection.has(id);
      for (const g of group) remove ? selection.delete(g) : selection.add(g);
    } else if (!selection.has(id)) selection = new Set(group);
    tab = 'element';
    document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('active', (b as HTMLElement).dataset['tab'] === tab));
    drawOverlay();
    drawPanel();
  }
  const dragging = id && e.button === 0 && selection.has(id) && movable().length;
  const lead = dragging ? itemById(id) : undefined;
  let delta = { dx: 0, dy: 0 };
  const move = (m: PointerEvent) => {
    if (lead?.movable) {
      const p = pagePoint(m);
      const scale = built.page.offset.scale;
      let dx = (p.x - start.x) / scale;
      let dy = (p.y - start.y) / scale;
      if (($('snap') as HTMLInputElement).checked) {
        dx = Math.round(dx / 10) * 10;
        dy = Math.round(dy / 10) * 10;
      }
      delta = { dx, dy };
      const cx = lead.box.x + lead.box.w / 2 + dx * scale;
      const cy = lead.box.y + lead.box.h / 2 + dy * scale;
      const guides: [number, number, number, number][] = [];
      for (const other of built.items) {
        if (selection.has(other.id)) continue;
        if (Math.abs(other.box.x + other.box.w / 2 - cx) < 3) guides.push([cx, 0, cx, built.page.scene.height]);
        if (Math.abs(other.box.y + other.box.h / 2 - cy) < 3) guides.push([0, cy, built.page.scene.width, cy]);
      }
      drawOverlay({ dx: dx * scale, dy: dy * scale, guides });
    } else {
      viewport.classList.add('panning');
      view.x = origin.x + m.clientX - origin.cx;
      view.y = origin.y + m.clientY - origin.cy;
      applyView();
    }
  };
  const up = (u: PointerEvent) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    viewport.classList.remove('panning');
    if (lead?.movable && (delta.dx || delta.dy)) moveBy(movable(), () => [delta.dx, delta.dy]);
    else if (!id && Math.hypot(u.clientX - origin.cx, u.clientY - origin.cy) < 3) {
      selection = new Set();
      drawOverlay();
      drawPanel();
    }
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
});

viewport.addEventListener('wheel', (e) => {
  e.preventDefault();
  const p = pagePoint(e);
  const zoom = Math.min(8, Math.max(0.05, view.zoom * Math.exp(-e.deltaY * 0.0015)));
  view.x += p.x * (view.zoom - zoom);
  view.y += p.y * (view.zoom - zoom);
  view.zoom = zoom;
  applyView();
}, { passive: false });

window.addEventListener('keydown', (e) => {
  const typing = e.target instanceof Element && e.target.matches('input:not([type=checkbox]), textarea, select');
  const ctrl = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  if (ctrl && key === 's') {
    e.preventDefault();
    return void save();
  }
  if (typing) return;
  if (ctrl && key === 'z') travel(e.shiftKey ? redoStack : undoStack, e.shiftKey ? undoStack : redoStack);
  else if (ctrl && key === 'y') travel(redoStack, undoStack);
  else if (ctrl && key === 'g') setGroup(!e.shiftKey);
  else if (key === 'delete' || key === 'backspace') remove();
  else if (key === 'r' && !ctrl) rotate();
  else if (key === 'escape') {
    pending = undefined;
    selection = new Set();
    drawOverlay();
    drawPanel();
  } else if (key.startsWith('arrow')) {
    const step = e.shiftKey ? 50 : 10;
    const [dx, dy] = ({ arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] } as Record<string, [number, number]>)[key]!;
    moveBy(movable(), () => [dx, dy]);
  } else return;
  e.preventDefault();
});

window.addEventListener('beforeunload', (e) => {
  if (dirty) e.preventDefault();
});

const preset = $('preset') as HTMLSelectElement;
preset.append(...Object.entries(PRESETS).map(([id, p]) => h('option', { value: id }, p.label)));
// A preset replaces previous page and style choices.
preset.onchange = () => {
  change(() => (project.settings = { preset: preset.value }));
  fit();
};

($('new') as HTMLSelectElement).onchange = (e) => {
  const select = e.target as HTMLSelectElement;
  if (select.value && confirmDiscard()) {
    load(newProject(select.value as FigureKind));
    drawPalette();
  }
  select.value = '';
};
$('open').onclick = () => confirmDiscard() && $('file').click();
($('file') as HTMLInputElement).onchange = async (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const next = JSON.parse((await file.text()).replace(/^﻿/, ''));
    if (next?.format !== 'powerdiagram') throw new Error('não é um projeto PowerDiagram');
    load(next);
    drawPalette();
  } catch (err) {
    alert(`Não foi possível abrir: ${(err as Error).message}`);
  }
};
$('save').onclick = () => void save();
$('duplicate').onclick = () => download(JSON.stringify(project, null, 2) + '\n', `${fileName()}-copia.json`, 'application/json');
$('undo').onclick = () => travel(undoStack, redoStack);
$('redo').onclick = () => travel(redoStack, undoStack);
$('validate').onclick = () => {
  refresh();
  $('diagnostics').scrollTop = 0;
};
$('organize').onclick = () => change(() => (layoutState().positions = {}));
$('connect').onclick = () => {
  connecting = !connecting;
  pending = undefined;
  $('connect').setAttribute('aria-pressed', String(connecting));
  drawOverlay();
};
$('grid').onchange = () => drawOverlay();
$('fit').onclick = fit;
$('settings').onclick = () => document.querySelector<HTMLButtonElement>('nav [data-tab="project"]')!.click();
$('svg').onclick = () => exportable() && download(toSvg(built.page.scene, { physicalWidthMm: built.page.widthMm }), `${fileName()}.svg`, 'image/svg+xml');
$('png').onclick = exportPng;
$('pdf').onclick = () => exportable() && download(toPdf([{ scene: built.page.scene, widthMm: built.page.widthMm }], project.meta?.title) as BlobPart, `${fileName()}.pdf`, 'application/pdf');
$('search').oninput = drawPalette;
document.querySelectorAll<HTMLButtonElement>('nav button').forEach((b) => {
  b.onclick = () => {
    tab = b.dataset['tab'] as typeof tab;
    document.querySelectorAll('nav button').forEach((x) => x.classList.toggle('active', x === b));
    drawPanel();
  };
});

async function start() {
  if (server) {
    const res = await fetch('/project', { headers: { 'x-powerdiagram-token': server.token } });
    try {
      project = await res.json();
    } catch {
      alert('O arquivo do projeto não é um JSON válido.');
    }
  }
  load(project);
  drawPalette();
}
void start();
