/** Project file format and the pipeline: validate → render → compose page. */
import { chartEngine } from './chart/index.ts';
import { composePage, type Meta, type Page } from './core/page.ts';
import { resolveSettings, type Settings } from './core/theme.ts';
import { err, hasErrors, warn, type Diagnostic, type Engine, type FigureKind, type Item, type LayoutState, type RenderResult } from './core/types.ts';
import { functionalEngine } from './functional/index.ts';
import { illustrationEngine } from './illustration/index.ts';
import { schematicEngine } from './schematic/render.ts';

export const ENGINES: Record<FigureKind, Engine> = {
  schematic: schematicEngine,
  functional: functionalEngine,
  chart: chartEngine,
  illustration: illustrationEngine,
};

export interface Interpretation {
  request?: string;
  explicit?: string[];
  inferred?: string[];
  unknown?: string[];
  needsConfirmation?: { question: string; blocking?: boolean }[];
}

export interface Project {
  format: 'powerdiagram';
  version: 1;
  kind: FigureKind;
  meta?: Meta;
  interpretation?: Interpretation;
  settings?: Settings;
  ir: any;
  layout?: LayoutState;
}

export const DISCLAIMER = 'A validação é estrutural: não garante que o sistema esteja eletricamente correto.';

export function newProject(kind: FigureKind, title = 'Sem título'): Project {
  const ir = {
    schematic: { drawingType: 'single-line', equipment: [], connections: [] },
    functional: { blocks: [], signals: [] },
    chart: { type: 'cartesian', series: [] },
    illustration: { body: [] },
  }[kind];
  return { format: 'powerdiagram', version: 1, kind, meta: { title }, settings: { preset: 'minimal' }, ir, layout: {} };
}

export function validateProject(project: Project): Diagnostic[] {
  if (project?.format !== 'powerdiagram' || project.version !== 1) return [err('PRJ_FORMAT', 'Arquivo não é um projeto PowerDiagram versão 1.')];
  const engine = ENGINES[project.kind];
  if (!engine) return [err('PRJ_KIND', `Categoria desconhecida: ${project.kind}.`)];
  if (!project.ir || typeof project.ir !== 'object') return [err('IR_SHAPE', 'Projeto sem representação intermediária ("ir").')];
  const out: Diagnostic[] = [];
  for (const q of project.interpretation?.needsConfirmation ?? []) {
    out.push((q.blocking ? err : warn)('INTERP_UNCONFIRMED', `Confirmação pendente: ${q.question}`));
  }
  try {
    out.push(...engine.validate(project.ir));
  } catch (e) {
    out.push(err('IR_SHAPE', `IR malformada: ${(e as Error).message}`));
  }
  return out;
}

export interface Built {
  diagnostics: Diagnostic[];
  page: Page;
  content: RenderResult;
  /** Items in page coordinates. */
  items: Item[];
}

/** Renders even with errors (so the editor can show them); exporters decide whether to refuse. */
export function buildProject(project: Project): Built {
  const diagnostics = validateProject(project);
  const { settings, theme, minPt } = resolveSettings(project.settings);
  const engine = ENGINES[project.kind];
  let content: RenderResult = { scene: { width: 400, height: 200, background: theme.background, nodes: [] }, items: [], diagnostics: [] };
  if (engine && project.ir) {
    try {
      content = engine.render(project.ir, { theme, layout: project.layout ?? {} });
    } catch (e) {
      if (!hasErrors(diagnostics)) diagnostics.push(err('RENDER_FAILED', `Falha ao desenhar: ${(e as Error).message}`));
    }
  }
  const meta = { ...project.meta };
  // Illustrations draw their own heading.
  if (project.kind === 'illustration' && project.ir?.title) meta.title = undefined;
  if (project.kind === 'chart' && project.ir?.title) meta.title = undefined;
  const page = composePage(content.scene, settings, theme, meta, minPt);
  const hidden = project.layout?.hiddenLayers ?? [];
  if (hidden.length) page.scene.nodes = hideLayers(page.scene.nodes, new Set(hidden));
  const { x, y, scale } = page.offset;
  const items = content.items.map((i) => ({
    ...i,
    box: { x: x + i.box.x * scale, y: y + i.box.y * scale, w: i.box.w * scale, h: i.box.h * scale },
    terminals: i.terminals?.map((t) => ({ ...t, x: x + t.x * scale, y: y + t.y * scale })),
  }));
  return { diagnostics: [...diagnostics, ...content.diagnostics, ...page.diagnostics], page, content, items };
}

function hideLayers(nodes: Page['scene']['nodes'], hidden: Set<string>): Page['scene']['nodes'] {
  return nodes
    .filter((n) => !(n.type === 'group' && n.layer && hidden.has(n.layer)))
    .map((n) => (n.type === 'group' ? { ...n, children: hideLayers(n.children, hidden) } : n));
}
