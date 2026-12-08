/**
 * Vector symbol library. Local coordinates, origin at the centre, terminal 1 on top.
 * "IEC" / "ANSI" name the drawing style; the shapes are not certified against the standards.
 */
import { arcCmds, circle, line, path, poly, rect, text, type Box, type Node, type Style } from '../core/scene.ts';
import type { Theme } from '../core/theme.ts';
import type { Dir } from '../core/router.ts';

export interface TerminalDef {
  name: string;
  x: number;
  y: number;
  dir: Dir;
}

export interface SymbolContext {
  theme: Theme;
  /** Text drawn inside the symbol (functions, tag of a generic element). */
  label?: string[];
}

export interface SymbolDef {
  id: string;
  name: string;
  category: string;
  standard: string;
  terminals: TerminalDef[];
  box: Box;
  /** Single-terminal or measuring element placed beside the main path. */
  shunt?: boolean;
  /** Number of text lines that fit inside; the box grows with its content. */
  boxed?: boolean;
  draw(ctx: SymbolContext): Node[];
}

const s = (t: Theme): Style => ({ stroke: t.ink, width: t.stroke });
const f = (t: Theme): Style => ({ stroke: t.ink, width: t.stroke, fill: t.background ?? '#ffffff' });
const top = (y = -30): TerminalDef => ({ name: '1', x: 0, y, dir: 3 });
const bottom = (y = 30): TerminalDef => ({ name: '2', x: 0, y, dir: 1 });
const two = [top(), bottom()];
const box = (w: number, h: number): Box => ({ x: -w / 2, y: -h / 2, w, h });
const mid = (t: Theme, value: string, y = 4, size = 11): Node => text(0, y, value, size, t.ink, { anchor: 'middle', bold: true });

const leads = (t: Theme, a: number, b: number): Node[] => [line(0, -30, 0, a, s(t)), line(0, b, 0, 30, s(t))];
const blade = (t: Theme): Node[] => [...leads(t, -12, 12), line(0, 12, -12, -12, s(t))];
const cross = (t: Theme, y: number): Node[] => [line(-4, y - 4, 4, y + 4, s(t)), line(-4, y + 4, 4, y - 4, s(t))];
const earthBars = (t: Theme, y: number): Node[] => [
  line(-11, y, 11, y, s(t)), line(-7, y + 5, 7, y + 5, s(t)), line(-3, y + 10, 3, y + 10, s(t)),
];
const arrow = (t: Theme, x1: number, y1: number, x2: number, y2: number): Node[] => {
  const a = Math.atan2(y2 - y1, x2 - x1);
  return [
    line(x1, y1, x2, y2, s(t)),
    poly([[x2, y2], [x2 - 7 * Math.cos(a - 0.4), y2 - 7 * Math.sin(a - 0.4)], [x2 - 7 * Math.cos(a + 0.4), y2 - 7 * Math.sin(a + 0.4)]], { fill: t.ink }, true),
  ];
};
const machine = (letter: string) => (c: SymbolContext) => [
  line(0, -30, 0, -17, s(c.theme)),
  circle(0, 0, 17, s(c.theme)),
  mid(c.theme, letter, 2, 14),
  path([['M', -8, 9], ['C', -4, 3, -3, 5, 0, 8], ['C', 3, 11, 4, 13, 8, 7]], s(c.theme)),
];
const twoWinding = (c: SymbolContext) => [
  line(0, -30, 0, -22, s(c.theme)), circle(0, -8, 14, s(c.theme)), circle(0, 8, 14, s(c.theme)), line(0, 22, 0, 30, s(c.theme)),
];
const capacitorPlates = (t: Theme, y: number): Node[] => [line(-11, y, 11, y, s(t)), line(-11, y + 7, 11, y + 7, s(t))];

function def(
  id: string,
  name: string,
  category: string,
  draw: SymbolDef['draw'],
  extra: Partial<SymbolDef> = {},
): SymbolDef {
  return { id, name, category, standard: 'IEC 60617 (estilo)', terminals: two, box: box(30, 60), draw, ...extra };
}

const SWITCHING = 'Manobra';
const TRANSFORMERS = 'Transformadores e medição';
const POWER = 'Potência';
const INFRA = 'Infraestrutura';
const CONTROL = 'Proteção e controle';

const sideTerminals: TerminalDef[] = [
  top(),
  bottom(),
  { name: 'S1', x: 20, y: -10, dir: 0 },
  { name: 'S2', x: 20, y: 10, dir: 0 },
];

const boxTerminals = (w: number, h: number): TerminalDef[] => [
  { name: '1', x: 0, y: -h / 2, dir: 3 },
  { name: '2', x: 0, y: h / 2, dir: 1 },
  { name: 'L', x: -w / 2, y: 0, dir: 2 },
  { name: 'R', x: w / 2, y: 0, dir: 0 },
  { name: 'A', x: -w / 2, y: -10, dir: 2 },
  { name: 'B', x: -w / 2, y: 10, dir: 2 },
];

export const SYMBOLS: SymbolDef[] = [
  // Switching
  def('breaker', 'Disjuntor', SWITCHING, (c) => [...blade(c.theme), ...cross(c.theme, -12)]),
  def('breaker-ansi', 'Disjuntor (ANSI)', SWITCHING, (c) => [...leads(c.theme, -14, 14), rect(-14, -14, 28, 28, s(c.theme)), mid(c.theme, c.label?.[0] ?? '52')], { standard: 'ANSI/IEEE (estilo)' }),
  def('disconnector', 'Seccionadora', SWITCHING, (c) => [...blade(c.theme), line(-6, -12, 6, -12, s(c.theme))]),
  def('earth-switch', 'Chave de aterramento', SWITCHING, (c) => [line(0, -30, 0, -14, s(c.theme)), line(-5, -14, 5, -14, s(c.theme)), line(0, 8, -12, -14, s(c.theme)), line(0, 8, 0, 14, s(c.theme)), ...earthBars(c.theme, 14)], { terminals: [top()], shunt: true }),
  def('load-break-switch', 'Chave sob carga', SWITCHING, (c) => [...blade(c.theme), line(-5, -12, 5, -12, s(c.theme)), circle(0, -16, 4, s(c.theme))]),
  def('recloser', 'Religador', SWITCHING, (c) => [...leads(c.theme, -16, 16), rect(-16, -16, 32, 32, s(c.theme)), mid(c.theme, 'R')]),
  def('fuse', 'Fusível', SWITCHING, (c) => [line(0, -30, 0, 30, s(c.theme)), rect(-7, -15, 14, 30, s(c.theme))]),
  def('contactor', 'Contator', SWITCHING, (c) => [...blade(c.theme), path(arcCmds(0, -16, 4, -90, 90), s(c.theme))]),

  // Transformers and instrument transformers
  def('transformer', 'Transformador de potência', TRANSFORMERS, twoWinding, { box: box(30, 60) }),
  def('aux-transformer', 'Transformador de serviços auxiliares', TRANSFORMERS, twoWinding),
  def('distribution-transformer', 'Transformador de distribuição', TRANSFORMERS, twoWinding),
  def('transformer-3w', 'Transformador de três enrolamentos', TRANSFORMERS, (c) => [
    line(0, -30, 0, -22, s(c.theme)), circle(0, -9, 13, s(c.theme)), circle(-8, 6, 13, s(c.theme)), circle(8, 6, 13, s(c.theme)),
    poly([[-10, 19], [-10, 30]], s(c.theme)), poly([[10, 19], [10, 30]], s(c.theme)),
  ], { terminals: [top(), { name: '2', x: -10, y: 30, dir: 1 }, { name: '3', x: 10, y: 30, dir: 1 }], box: box(44, 60) }),
  def('ct', 'Transformador de corrente', TRANSFORMERS, (c) => [
    line(0, -30, 0, 30, s(c.theme)), circle(0, 0, 10, s(c.theme)), line(9, -5, 20, -10, s(c.theme)), line(9, 5, 20, 10, s(c.theme)),
  ], { terminals: sideTerminals, box: { x: -12, y: -30, w: 32, h: 60 } }),
  def('vt', 'Transformador de potencial', TRANSFORMERS, (c) => [
    line(0, -30, 0, -18, s(c.theme)), circle(0, -7, 11, s(c.theme)), circle(0, 7, 11, s(c.theme)), line(0, 18, 0, 22, s(c.theme)), ...earthBars(c.theme, 22),
  ], { terminals: [top(), { name: 'S1', x: 20, y: 10, dir: 0 }], shunt: true, box: { x: -12, y: -30, w: 32, h: 62 } }),
  def('cvt', 'Transformador de potencial capacitivo', TRANSFORMERS, (c) => [
    line(0, -30, 0, -22, s(c.theme)), ...capacitorPlates(c.theme, -22), line(0, -15, 0, -6, s(c.theme)), ...capacitorPlates(c.theme, -6),
    line(0, 1, 0, 14, s(c.theme)), ...earthBars(c.theme, 14), line(0, -11, 14, -11, s(c.theme)), circle(18, -11, 5, s(c.theme)), circle(18, -3, 5, s(c.theme)),
  ], { terminals: [top(), { name: 'S1', x: 30, y: -10, dir: 0 }], shunt: true, box: { x: -12, y: -30, w: 42, h: 55 } }),

  // Power equipment
  def('generator', 'Gerador', POWER, (c) => [...machine('G')(c).slice(1), line(0, 17, 0, 30, s(c.theme))], { terminals: [{ name: '1', x: 0, y: 30, dir: 1 }], box: box(36, 60) }),
  def('motor', 'Motor', POWER, machine('M'), { terminals: [top()], box: box(36, 60) }),
  def('capacitor-bank', 'Banco de capacitores', POWER, (c) => [line(0, -30, 0, -6, s(c.theme)), ...capacitorPlates(c.theme, -6), line(0, 1, 0, 14, s(c.theme)), ...earthBars(c.theme, 14)], { terminals: [top()] }),
  def('reactor-bank', 'Banco de reatores', POWER, (c) => [
    line(0, -30, 0, -12, s(c.theme)), path(arcCmds(0, 0, 12, -90, 180), s(c.theme)), line(-12, 0, 0, 0, s(c.theme)), line(0, 0, 0, 14, s(c.theme)), ...earthBars(c.theme, 14),
  ], { terminals: [top()] }),
  def('surge-arrester', 'Para-raios', POWER, (c) => [line(0, -30, 0, -16, s(c.theme)), rect(-8, -16, 16, 28, s(c.theme)), ...arrow(c.theme, 0, -16, 0, 4), line(0, 12, 0, 16, s(c.theme)), ...earthBars(c.theme, 16)], { terminals: [top()], shunt: true }),
  def('voltage-regulator', 'Regulador de tensão', POWER, (c) => [line(0, -30, 0, -16, s(c.theme)), circle(0, 0, 16, s(c.theme)), line(0, 16, 0, 30, s(c.theme)), ...arrow(c.theme, -18, 18, 18, -18)], { box: box(40, 60) }),
  def('resistor', 'Resistor', POWER, (c) => [...leads(c.theme, -15, 15), rect(-8, -15, 16, 30, s(c.theme))]),

  // Infrastructure
  def('busbar', 'Barramento', INFRA, () => [], { terminals: [], box: { x: -80, y: -3, w: 160, h: 6 } }),
  def('line-entry', 'Entrada de linha', INFRA, (c) => [...arrow(c.theme, 0, -24, 0, 2), line(0, 2, 0, 30, s(c.theme))], { terminals: [{ name: '1', x: 0, y: 30, dir: 1 }], box: box(20, 60) }),
  def('feeder', 'Alimentador', INFRA, (c) => arrow(c.theme, 0, -30, 0, 20), { terminals: [top()], box: box(20, 60) }),
  def('ground', 'Aterramento', INFRA, (c) => [line(0, -20, 0, 0, s(c.theme)), ...earthBars(c.theme, 0)], { terminals: [top(-20)], shunt: true, box: box(24, 40) }),
  def('terminal', 'Borne', INFRA, (c) => [line(0, -30, 0, -5, s(c.theme)), circle(0, 0, 5, f(c.theme)), line(0, 5, 0, 30, s(c.theme))], { box: box(14, 60) }),
  def('connector', 'Conector', INFRA, (c) => [...leads(c.theme, -6, 6), path(arcCmds(0, 0, 6, 0, 180), s(c.theme)), circle(0, -3, 3, { fill: c.theme.ink })], { box: box(16, 60) }),

  // Protection and control
  def('relay', 'Relé / IED', CONTROL, (c) => {
    const lines = c.label?.length ? c.label : ['?'];
    return [rect(-30, -20, 60, 40, f(c.theme)), ...lines.slice(0, 3).map((l, i) => mid(c.theme, l, 4 + (i - (Math.min(lines.length, 3) - 1) / 2) * 12, 10))];
  }, { terminals: boxTerminals(60, 40), box: box(60, 40) }),
  def('contact-no', 'Contato NA', CONTROL, (c) => blade(c.theme)),
  def('contact-nc', 'Contato NF', CONTROL, (c) => [...leads(c.theme, -12, 12), line(0, -12, -9, -12, s(c.theme)), line(0, 12, -9, -16, s(c.theme))]),
  def('coil', 'Bobina', CONTROL, (c) => [...leads(c.theme, -10, 10), rect(-16, -10, 32, 20, s(c.theme))], { box: box(34, 60) }),
  def('digital-input', 'Entrada digital', CONTROL, (c) => [...leads(c.theme, -12, 12), rect(-18, -12, 36, 24, s(c.theme)), mid(c.theme, 'ED')], { box: box(36, 60) }),
  def('digital-output', 'Saída digital', CONTROL, (c) => [...leads(c.theme, -12, 12), rect(-18, -12, 36, 24, s(c.theme)), mid(c.theme, 'SD')], { box: box(36, 60) }),
  def('test-block', 'Bloco de teste', CONTROL, (c) => [...leads(c.theme, -9, 9), circle(0, -6, 3, f(c.theme)), circle(0, 6, 3, f(c.theme)), rect(-10, -13, 20, 26, { stroke: c.theme.ink, width: 1, dash: [3, 2] })]),
  def('selector-switch', 'Chave seletora', CONTROL, (c) => [...blade(c.theme), line(-6, 0, -20, 0, { ...s(c.theme), dash: [3, 2] }), line(-20, -6, -20, 6, s(c.theme))], { box: { x: -22, y: -30, w: 34, h: 60 } }),
  def('push-button', 'Botoeira NA', CONTROL, (c) => [...blade(c.theme), line(-6, 0, -18, 0, { ...s(c.theme), dash: [3, 2] }), poly([[-14, -6], [-18, -6], [-18, 6], [-14, 6]], s(c.theme))], { box: { x: -20, y: -30, w: 32, h: 60 } }),
  def('lamp', 'Sinalizador', CONTROL, (c) => [...leads(c.theme, -12, 12), circle(0, 0, 12, s(c.theme)), line(-8.5, -8.5, 8.5, 8.5, s(c.theme)), line(-8.5, 8.5, 8.5, -8.5, s(c.theme))]),
  def('dc-source', 'Fonte auxiliar CC', CONTROL, (c) => [...leads(c.theme, -6, 6), line(-14, -6, 14, -6, s(c.theme)), line(-7, 6, 7, 6, s(c.theme)), text(10, -11, '+', 12, c.theme.ink)]),

  def('generic', 'Elemento genérico', 'Genérico', (c) => [
    rect(-30, -20, 60, 40, { ...f(c.theme), dash: [5, 3] }), mid(c.theme, c.label?.[0] ?? '?', 4, 10),
  ], { terminals: boxTerminals(60, 40), box: box(60, 40), standard: 'não normatizado' }),
];

export const SYMBOL_MAP: Record<string, SymbolDef> = Object.fromEntries(SYMBOLS.map((d) => [d.id, d]));
