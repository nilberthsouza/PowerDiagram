/** Fits engine content into the page described by the preset (title, margins, title block). */
import { group, rect, line, text, type Node, type Scene } from './scene.ts';
import { textWidth, wrap } from './text.ts';
import { COLUMN_WIDTHS, PAGE_SIZES, RATIOS, type Settings, type Theme } from './theme.ts';
import { warn, type Diagnostic } from './types.ts';

export const PX_PER_MM = 96 / 25.4;

export interface Meta {
  title?: string;
  subtitle?: string;
  caption?: string;
  author?: string;
  organization?: string;
  drawingNumber?: string;
  sheet?: string;
  revision?: string;
  date?: string;
  standard?: string;
}

export interface Page {
  scene: Scene;
  widthMm: number;
  heightMm: number;
  /** content → page transform */
  offset: { x: number; y: number; scale: number };
  diagnostics: Diagnostic[];
}

export function composePage(content: Scene, settings: Settings, theme: Theme, meta: Meta, minPt: number): Page {
  const margin = (settings.marginMm ?? 5) * PX_PER_MM;
  const page = settings.page ?? 'auto';
  let width: number | undefined;
  let height: number | undefined;

  if (PAGE_SIZES[page]) {
    let [w, h] = PAGE_SIZES[page]!;
    if (settings.orientation === 'landscape') [w, h] = [h, w];
    width = w * PX_PER_MM;
    height = h * PX_PER_MM;
  } else if (RATIOS[page]) {
    width = (settings.widthMm ?? 200) * PX_PER_MM;
    height = width / RATIOS[page]!;
  } else if (COLUMN_WIDTHS[page]) {
    width = COLUMN_WIDTHS[page]! * PX_PER_MM;
  } else if (settings.widthMm) {
    width = settings.widthMm * PX_PER_MM;
  }
  if (settings.widthMm) width = settings.widthMm * PX_PER_MM;
  if (settings.heightMm) height = settings.heightMm * PX_PER_MM;
  width ??= content.width + 2 * margin;

  const inner = width - 2 * margin;
  const titleLines = settings.showTitle !== false && meta.title ? wrap(meta.title, inner, theme.title, true) : [];
  const subLines = settings.showTitle !== false && meta.subtitle ? wrap(meta.subtitle, inner, theme.font) : [];
  const captionLines = meta.caption ? wrap(meta.caption, inner, theme.small) : [];
  const head = titleLines.length * theme.title * 1.25 + subLines.length * theme.font * 1.35 + (titleLines.length ? 10 : 0);
  const block = settings.titleBlock ? 66 : 0;
  const foot = captionLines.length ? captionLines.length * theme.small * 1.35 + 8 : 0;

  // With a fixed height the content is fitted to both axes; otherwise it only shrinks to the width.
  let scale: number;
  if (height !== undefined) {
    scale = Math.min(inner / content.width, (height - 2 * margin - head - foot - block) / content.height, 2.5);
  } else {
    scale = Math.min(inner / content.width, 1.6);
  }
  scale = Math.max(scale, 0.01);
  const contentH = content.height * scale;
  height ??= contentH + 2 * margin + head + foot + block;

  const nodes: Node[] = [];
  let y = margin;
  for (const l of titleLines) {
    y += theme.title;
    nodes.push(text(margin, y, l, theme.title, theme.ink, { bold: true }));
    y += theme.title * 0.25;
  }
  for (const l of subLines) {
    y += theme.font;
    nodes.push(text(margin, y, l, theme.font, theme.muted));
    y += theme.font * 0.35;
  }
  const top = margin + head;
  const free = height - margin - foot - block - top;
  const offset = { x: margin + (inner - content.width * scale) / 2, y: top + Math.max(0, (free - contentH) / 2), scale };
  nodes.push(group(content.nodes, { id: '__content', transform: offset }));

  let cy = height - margin - block - foot + 8;
  for (const l of captionLines) {
    cy += theme.small;
    nodes.push(text(width / 2, cy, l, theme.small, theme.ink, { anchor: 'middle' }));
    cy += theme.small * 0.35;
  }
  if (block) nodes.push(titleBlock(meta, theme, margin, height - margin - 60, inner));

  const diagnostics: Diagnostic[] = [];
  const effectivePt = theme.small * scale * 0.75;
  if (effectivePt < minPt - 0.05) {
    diagnostics.push(
      warn('PAGE_SMALL_TEXT', `Texto com ${effectivePt.toFixed(1)} pt na página final (mínimo do preset: ${minPt} pt). Reduza o conteúdo ou aumente a página.`),
    );
  }
  return {
    scene: { width, height, background: theme.background, nodes },
    widthMm: width / PX_PER_MM,
    heightMm: height / PX_PER_MM,
    offset,
    diagnostics,
  };
}

function titleBlock(meta: Meta, theme: Theme, x: number, y: number, w: number): Node {
  const stroke = { stroke: theme.ink, width: 1 };
  const bw = Math.min(w, 620);
  const bx = x + w - bw;
  const cell = (cx: number, cy: number, cw: number, label: string, value = ''): Node[] => {
    let v = value;
    while (v && textWidth(v, 11) > cw - 10) v = v.slice(0, -2) + '…';
    return [rect(cx, cy, cw, 30, stroke), text(cx + 5, cy + 10, label, 7.5, theme.muted), text(cx + 5, cy + 24, v, 11, theme.ink)];
  };
  return group([
    ...cell(bx, y, bw * 0.55, 'TÍTULO', meta.title),
    ...cell(bx + bw * 0.55, y, bw * 0.25, 'DESENHO', meta.drawingNumber),
    ...cell(bx + bw * 0.8, y, bw * 0.2, 'FOLHA', meta.sheet),
    ...cell(bx, y + 30, bw * 0.3, 'ORGANIZAÇÃO', meta.organization),
    ...cell(bx + bw * 0.3, y + 30, bw * 0.25, 'AUTOR', meta.author),
    ...cell(bx + bw * 0.55, y + 30, bw * 0.17, 'DATA', meta.date),
    ...cell(bx + bw * 0.72, y + 30, bw * 0.08, 'REV.', meta.revision),
    ...cell(bx + bw * 0.8, y + 30, bw * 0.2, 'NORMA', meta.standard),
    line(bx, y, bx + bw, y, { stroke: theme.ink, width: 2 }),
  ]);
}
