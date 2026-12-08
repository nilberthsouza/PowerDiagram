/** Visual presets. Page dimensions are in millimetres; scene units are CSS px (96 dpi). */

export interface Theme {
  ink: string;
  muted: string;
  grid: string;
  surface: string;
  background: string | null;
  accent: string;
  palette: string[];
  /** Series dash patterns; lets monochrome figures stay readable. */
  dashes: number[][];
  mono: boolean;
  stroke: number;
  busStroke: number;
  font: number;
  small: number;
  title: number;
}

export interface Settings {
  preset?: string;
  /** "transparent", "white", "black" or #rrggbb */
  background?: string;
  mono?: boolean;
  page?: string; // A0..A4, 1:1, 4:5, 16:9, 9:16, auto, ieee-1col, ieee-2col
  orientation?: 'portrait' | 'landscape';
  widthMm?: number;
  heightMm?: number;
  marginMm?: number;
  fontScale?: number;
  lineScale?: number;
  palette?: string[];
  showTitle?: boolean;
  titleBlock?: boolean;
}

interface Preset {
  label: string;
  use: string;
  settings: Settings;
  theme: Partial<Theme>;
  /** Below this size (pt on the final page) text is reported as hard to read. */
  minPt: number;
}

const COLORS = ['#1f5fa8', '#c0392b', '#1e8449', '#8e44ad', '#b9770e', '#117a8b'];
const GRAYS = ['#000000', '#333333', '#555555', '#000000', '#333333', '#555555'];
const DASHES = [[], [7, 4], [2, 3], [10, 3, 2, 3], [14, 4], [4, 2]];

const BASE: Theme = {
  ink: '#111827', muted: '#4b5563', grid: '#d1d5db', surface: '#f8fafc', background: '#ffffff', accent: '#1f5fa8',
  palette: COLORS, dashes: DASHES, mono: false, stroke: 1.6, busStroke: 5, font: 12, small: 10, title: 18,
};

export const PRESETS: Record<string, Preset> = {
  'minimal': { label: 'Minimal Technical', use: 'Figuras limpas e objetivas', settings: { page: 'auto', marginMm: 5 }, theme: {}, minPt: 6 },
  'ieee-paper': {
    label: 'IEEE Paper', use: 'Artigos científicos',
    settings: { page: 'ieee-1col', marginMm: 1, mono: true, showTitle: false },
    theme: { stroke: 1.4, busStroke: 4, font: 13, small: 11.5 }, minPt: 6,
  },
  'academic': {
    label: 'Academic', use: 'TCC, dissertações e teses',
    settings: { page: 'auto', widthMm: 160, marginMm: 4, mono: true, showTitle: false },
    theme: { font: 13, small: 11 }, minPt: 7,
  },
  'iec-technical': {
    label: 'IEC Technical', use: 'Diagramas elétricos',
    settings: { page: 'A3', orientation: 'landscape', marginMm: 10, mono: true, titleBlock: true },
    theme: { stroke: 1.5 }, minPt: 6,
  },
  'educational': {
    label: 'Educational', use: 'Apostilas e aulas',
    settings: { page: 'auto', widthMm: 180, marginMm: 6 },
    theme: { font: 14, small: 12, stroke: 2, busStroke: 6 }, minPt: 8,
  },
  'linkedin': {
    label: 'LinkedIn', use: 'Publicações profissionais',
    settings: { page: '4:5', widthMm: 190, marginMm: 9 },
    theme: { font: 17, small: 15, title: 30, stroke: 2.2, busStroke: 7, accent: '#0a66c2' }, minPt: 8,
  },
  'presentation': {
    label: 'Presentation', use: 'Slides',
    settings: { page: '16:9', widthMm: 338, marginMm: 12 },
    theme: { font: 20, small: 18, title: 30, stroke: 2.2, busStroke: 7 }, minPt: 11,
  },
  'infographic': {
    label: 'Infographic', use: 'Infográficos técnicos',
    settings: { page: 'auto', widthMm: 210, marginMm: 8 },
    theme: { font: 13, small: 11.5, title: 28, surface: '#f1f5f9' }, minPt: 7,
  },
};

export const PAGE_SIZES: Record<string, [number, number]> = {
  A4: [210, 297], A3: [297, 420], A2: [420, 594], A1: [594, 841], A0: [841, 1189],
};
export const RATIOS: Record<string, number> = { '1:1': 1, '4:5': 4 / 5, '16:9': 16 / 9, '9:16': 9 / 16 };
export const COLUMN_WIDTHS: Record<string, number> = { 'ieee-1col': 88, 'ieee-2col': 181 };

export function resolveSettings(settings: Settings = {}): { settings: Settings; theme: Theme; minPt: number } {
  const preset = PRESETS[settings.preset ?? 'minimal'] ?? PRESETS['minimal']!;
  const merged: Settings = { ...preset.settings, ...settings };
  const theme: Theme = { ...BASE, ...preset.theme };
  if (merged.palette?.length) theme.palette = merged.palette;
  if (merged.mono) {
    theme.mono = true;
    theme.palette = GRAYS;
    theme.accent = theme.ink = '#000000';
    theme.muted = '#333333';
    theme.surface = '#ffffff';
  }
  const bg = merged.background;
  if (bg === 'transparent') theme.background = null;
  else if (bg === 'black') {
    Object.assign(theme, { background: '#000000', ink: '#f3f4f6', muted: '#cbd5e1', grid: '#374151', surface: '#111827' });
    theme.palette = theme.mono ? Array(6).fill('#f3f4f6') : ['#60a5fa', '#f87171', '#4ade80', '#c084fc', '#fbbf24', '#22d3ee'];
    theme.accent = theme.palette[0]!;
  } else if (bg && bg !== 'white') theme.background = bg;
  const f = merged.fontScale ?? 1;
  const l = merged.lineScale ?? 1;
  theme.font *= f;
  theme.small *= f;
  theme.title *= f;
  theme.stroke *= l;
  theme.busStroke *= l;
  return { settings: merged, theme, minPt: preset.minPt };
}
