import type { Node, Scene, Style, Transform, Cmd } from './scene.ts';

export const FONT_STACK = "Helvetica, Arial, 'Liberation Sans', sans-serif";

const n = (v: number) => String(Math.round(v * 100) / 100);
export const escapeXml = (s: string) =>
  String(s)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function style(s: Style): string {
  let out = ` fill="${escapeXml(s.fill ?? 'none')}"`;
  if (s.stroke) {
    out += ` stroke="${escapeXml(s.stroke)}" stroke-width="${n(s.width ?? 1)}" stroke-linecap="round" stroke-linejoin="round"`;
    if (s.dash?.length) out += ` stroke-dasharray="${s.dash.map(n).join(' ')}"`;
  }
  return out;
}

export function transformAttr(t?: Transform): string {
  if (!t) return '';
  const parts: string[] = [];
  if (t.x || t.y) parts.push(`translate(${n(t.x ?? 0)} ${n(t.y ?? 0)})`);
  if (t.rotate) parts.push(`rotate(${n(t.rotate)})`);
  if (t.scale !== undefined && t.scale !== 1) parts.push(`scale(${Math.round(Number(t.scale) * 10000) / 10000})`);
  return parts.length ? ` transform="${parts.join(' ')}"` : '';
}

const pathData = (cmds: Cmd[]) => cmds.map((c) => c[0] + c.slice(1).map((v) => n(v as number)).join(' ')).join('');

export function nodeToSvg(node: Node): string {
  switch (node.type) {
    case 'group': {
      const id = node.id ? ` data-id="${escapeXml(node.id)}"` : '';
      const layer = node.layer ? ` data-layer="${escapeXml(node.layer)}"` : '';
      return `<g${id}${layer}${transformAttr(node.transform)}>${node.children.map(nodeToSvg).join('')}</g>`;
    }
    case 'poly':
      return `<${node.closed ? 'polygon' : 'polyline'} points="${node.points.map((p) => `${n(p[0])},${n(p[1])}`).join(' ')}"${style(node.style)}/>`;
    case 'path':
      return `<path d="${pathData(node.cmds)}"${style(node.style)}/>`;
    case 'rect':
      return `<rect x="${n(node.x)}" y="${n(node.y)}" width="${n(node.w)}" height="${n(node.h)}"${node.rx ? ` rx="${n(node.rx)}"` : ''}${style(node.style)}/>`;
    case 'circle':
      return `<circle cx="${n(node.cx)}" cy="${n(node.cy)}" r="${n(node.r)}"${style(node.style)}/>`;
    case 'text': {
      const anchor = node.anchor && node.anchor !== 'start' ? ` text-anchor="${node.anchor}"` : '';
      const bold = node.bold ? ' font-weight="bold"' : '';
      const rotate = node.rotate ? ` transform="rotate(${n(node.rotate)} ${n(node.x)} ${n(node.y)})"` : '';
      return `<text x="${n(node.x)}" y="${n(node.y)}" font-size="${n(node.size)}" fill="${escapeXml(node.color)}"${anchor}${bold}${rotate}>${escapeXml(node.text)}</text>`;
    }
  }
}

export function toSvg(scene: Scene, options: { physicalWidthMm?: number } = {}): string {
  const mm = options.physicalWidthMm;
  const size = mm
    ? `width="${n(mm)}mm" height="${n((mm * scene.height) / scene.width)}mm"`
    : `width="${n(scene.width)}" height="${n(scene.height)}"`;
  const bg = scene.background ? `<rect width="100%" height="100%" fill="${escapeXml(scene.background)}"/>` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="0 0 ${n(scene.width)} ${n(scene.height)}" font-family="${FONT_STACK}">` +
    bg +
    scene.nodes.map(nodeToSvg).join('') +
    '</svg>'
  );
}
