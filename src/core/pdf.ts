/** Minimal vector PDF writer for Scene pages, using the standard Helvetica and Symbol fonts. */
import { arcCmds, type Cmd, type Node, type Scene, type Style } from './scene.ts';
import { charWidth } from './text.ts';

export interface PdfPage {
  scene: Scene;
  /** Physical page width; height follows the scene aspect ratio. */
  widthMm: number;
}

const n = (v: number) => String(Math.round(v * 1000) / 1000);

// Unicode → WinAnsi for the 0x80–0x9F block.
const WINANSI: Record<string, number> = {
  '€': 128, '‚': 130, '„': 132, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '™': 153, 'Œ': 140, 'œ': 156,
};
// Unicode → [Symbol font code, width].
const SYMBOL: Record<string, [number, number]> = {
  Ω: [87, 768], α: [97, 631], β: [98, 549], γ: [103, 411], δ: [100, 494], Δ: [68, 612], θ: [113, 521], λ: [108, 549],
  π: [112, 549], ρ: [114, 549], σ: [115, 603], Σ: [83, 592], τ: [116, 439], φ: [102, 521], Φ: [70, 763], ω: [119, 686],
  '≤': [163, 549], '≥': [179, 549], '≠': [185, 549], '≈': [187, 549], '∞': [165, 713], '→': [174, 987], '←': [172, 987],
  '∠': [208, 768], '√': [214, 549], '−': [45, 549], '×': [180, 549], '↑': [173, 603], '↓': [175, 603],
};

interface Run {
  symbol: boolean;
  bytes: number[];
  width: number;
}

export function textRuns(value: string, bold: boolean): Run[] {
  const runs: Run[] = [];
  for (const ch of value) {
    const code = ch.codePointAt(0)!;
    let symbol = false;
    let byte: number;
    let width = charWidth(ch, bold);
    if (code >= 32 && code < 127) byte = code;
    else if (ch in WINANSI) byte = WINANSI[ch]!;
    else if (code >= 160 && code < 256) byte = code;
    else if (ch in SYMBOL) {
      symbol = true;
      [byte, width] = SYMBOL[ch]!;
    } else byte = 63; // '?'
    const last = runs.at(-1);
    if (last && last.symbol === symbol) {
      last.bytes.push(byte);
      last.width += width;
    } else runs.push({ symbol, bytes: [byte], width });
  }
  return runs;
}

function pdfString(bytes: number[]): string {
  return (
    '(' +
    bytes
      .map((b) => (b === 40 || b === 41 || b === 92 ? '\\' + String.fromCharCode(b) : b < 32 || b > 126 ? '\\' + b.toString(8).padStart(3, '0') : String.fromCharCode(b)))
      .join('') +
    ')'
  );
}

function rgb(color: string): string {
  let hex = color.replace('#', '');
  if (hex.length === 3) hex = [...hex].map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(hex)) hex = color === 'white' ? 'ffffff' : '000000';
  return [0, 2, 4].map((i) => n(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ');
}

function paint(style: Style, body: string): string {
  const fill = style.fill && style.fill !== 'none';
  const stroke = style.stroke && style.stroke !== 'none';
  if (!fill && !stroke) return '';
  let out = 'q\n';
  if (fill) out += `${rgb(style.fill!)} rg\n`;
  if (stroke) out += `${rgb(style.stroke!)} RG ${n(style.width ?? 1)} w 1 J 1 j [${(style.dash ?? []).map(n).join(' ')}] 0 d\n`;
  return out + body + (fill && stroke ? 'B' : fill ? 'f' : 'S') + '\nQ\n';
}

function pathOps(cmds: Cmd[]): string {
  return cmds
    .map((c) => (c[0] === 'Z' ? 'h' : `${c.slice(1).map((v) => n(v as number)).join(' ')} ${c[0] === 'M' ? 'm' : c[0] === 'L' ? 'l' : 'c'}`))
    .join('\n') + '\n';
}

function matrix(angleDeg: number, scale: number, x: number, y: number): string {
  const a = (angleDeg * Math.PI) / 180;
  const c = Math.cos(a) * scale;
  const s = Math.sin(a) * scale;
  return `${n(c)} ${n(s)} ${n(-s)} ${n(c)} ${n(x)} ${n(y)} cm\n`;
}

function draw(node: Node): string {
  switch (node.type) {
    case 'group': {
      const t = node.transform;
      const inner = node.children.map(draw).join('');
      return t ? `q\n${matrix(t.rotate ?? 0, t.scale ?? 1, t.x ?? 0, t.y ?? 0)}${inner}Q\n` : inner;
    }
    case 'poly': {
      const cmds: Cmd[] = node.points.map((p, i) => [i ? 'L' : 'M', p[0], p[1]] as Cmd);
      if (node.closed) cmds.push(['Z']);
      return paint(node.style, pathOps(cmds));
    }
    case 'path':
      return paint(node.style, pathOps(node.cmds));
    case 'rect': {
      const r = Math.min(node.rx ?? 0, node.w / 2, node.h / 2);
      const { x, y, w, h } = node;
      if (!r) return paint(node.style, `${n(x)} ${n(y)} ${n(w)} ${n(h)} re\n`);
      const cmds: Cmd[] = [
        ['M', x + r, y], ['L', x + w - r, y], ...arcCmds(x + w - r, y + r, r, -90, 0, false),
        ['L', x + w, y + h - r], ...arcCmds(x + w - r, y + h - r, r, 0, 90, false),
        ['L', x + r, y + h], ...arcCmds(x + r, y + h - r, r, 90, 180, false),
        ['L', x, y + r], ...arcCmds(x + r, y + r, r, 180, 270, false), ['Z'],
      ];
      return paint(node.style, pathOps(cmds));
    }
    case 'circle':
      return paint(node.style, pathOps([...arcCmds(node.cx, node.cy, node.r, 0, 360), ['Z']]));
    case 'text': {
      const runs = textRuns(node.text, !!node.bold);
      const total = (runs.reduce((s, r) => s + r.width, 0) * node.size) / 1000;
      let x = node.anchor === 'middle' ? -total / 2 : node.anchor === 'end' ? -total : 0;
      let out = `q\n${matrix(node.rotate ?? 0, 1, node.x, node.y)}${rgb(node.color)} rg\n`;
      for (const run of runs) {
        const font = run.symbol ? '/F3' : node.bold ? '/F2' : '/F1';
        // The page is flipped to y-down, so text is flipped back.
        out += `BT ${font} ${n(node.size)} Tf 1 0 0 -1 ${n(x)} 0 Tm ${pdfString(run.bytes)} Tj ET\n`;
        x += (run.width * node.size) / 1000;
      }
      return out + 'Q\n';
    }
  }
}

export function toPdf(pages: PdfPage[], title = 'PowerDiagram'): Uint8Array {
  const objects: string[] = [];
  const add = (body: string) => objects.push(body);
  add(''); // 1: catalog
  add(''); // 2: page tree
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Symbol >>');
  const kids: string[] = [];
  for (const { scene, widthMm } of pages) {
    const pageW = (widthMm * 72) / 25.4;
    const k = pageW / scene.width;
    const pageH = scene.height * k;
    let content = `q\n${n(k)} 0 0 ${n(-k)} 0 ${n(pageH)} cm\n`;
    if (scene.background) content += paint({ fill: scene.background }, `0 0 ${n(scene.width)} ${n(scene.height)} re\n`);
    content += scene.nodes.map(draw).join('') + 'Q\n';
    const contentId = add(`<< /Length ${content.length} >>\nstream\n${content}endstream`);
    const pageId = add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(pageW)} ${n(pageH)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    kids.push(`${pageId} 0 R`);
  }
  objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;
  const hex = [...title].map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
  const infoId = add(`<< /Title <feff${hex}> /Producer (PowerDiagram) >>`);

  let out = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  // Every byte is ASCII (non-ASCII text is octal-escaped), so offsets equal string indexes.
  return new TextEncoder().encode(out);
}
