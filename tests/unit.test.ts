import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compile } from '../src/chart/expr.ts';
import { operateTime, curveError } from '../src/chart/curves.ts';
import { chartEngine } from '../src/chart/index.ts';
import { toPdf, textRuns } from '../src/core/pdf.ts';
import { Router } from '../src/core/router.ts';
import { toSvg } from '../src/core/svg.ts';
import { textWidth, wrap } from '../src/core/text.ts';
import { PRESETS, resolveSettings } from '../src/core/theme.ts';
import { functionalEngine } from '../src/functional/index.ts';
import { illustrationEngine, contrast } from '../src/illustration/index.ts';
import { buildProject, newProject, validateProject } from '../src/engine.ts';
import { validateSchematic } from '../src/schematic/validate.ts';
import { SYMBOLS } from '../src/symbols/library.ts';
import { serve } from '../src/cli/serve.ts';
import { text } from '../src/core/scene.ts';

const codes = (d: { code: string }[]) => d.map((x) => x.code);

test('symbol library integrity: unique ids, terminals on grid and inside the box', () => {
  assert.equal(new Set(SYMBOLS.map((s) => s.id)).size, SYMBOLS.length);
  const { theme } = resolveSettings();
  for (const s of SYMBOLS) {
    assert.equal(new Set(s.terminals.map((t) => t.name)).size, s.terminals.length, s.id);
    for (const t of s.terminals) {
      assert.ok(t.x % 10 === 0 && t.y % 10 === 0, `${s.id}.${t.name} off grid`);
      assert.ok(t.x >= s.box.x && t.x <= s.box.x + s.box.w && t.y >= s.box.y && t.y <= s.box.y + s.box.h, `${s.id}.${t.name} outside box`);
    }
    if (s.id !== 'busbar') assert.ok(s.draw({ theme }).length > 0, s.id);
  }
});

test('schematic validation finds structural errors', () => {
  const d = validateSchematic({
    equipment: [{ id: 'a', type: 'breaker', tag: 'X' }, { id: 'a', type: 'breaker', tag: 'X' }, { id: 'b', type: 'nope' }],
    connections: [{ from: 'a.9', to: 'zz.1' }, { from: 'a.1', to: '' }],
  });
  for (const code of ['EQ_DUP_ID', 'EQ_DUP_TAG', 'EQ_UNKNOWN_SYMBOL', 'EQ_NO_TAG', 'CN_UNKNOWN_TERMINAL', 'CN_UNKNOWN_EQUIPMENT', 'CN_NO_END']) {
    assert.ok(codes(d).includes(code), code);
  }
});

test('router goes around obstacles with orthogonal segments', () => {
  const router = new Router([{ x: -20, y: 40, w: 40, h: 20 }], { x: -50, y: 0, w: 100, h: 100 });
  const path = router.route('n', { points: [[0, 0]], dir: 1 }, { points: [[0, 100]], dir: 3 })!;
  assert.ok(path.length > 2);
  for (let i = 1; i < path.length; i++) assert.ok(path[i]![0] === path[i - 1]![0] || path[i]![1] === path[i - 1]![1]);
});

test('junction dot only where three branches of one net meet', () => {
  const router = new Router([], { x: 0, y: 0, w: 100, h: 100 });
  router.route('a', { points: [[0, 50]] }, { points: [[100, 50]] });
  router.route('b', { points: [[50, 0]] }, { points: [[50, 100]] });
  assert.deepEqual(router.junctions(), [], 'crossing has no dot');
});

test('moving a component keeps the topology', () => {
  const p = newProject('schematic');
  p.ir.equipment = [{ id: 'q', type: 'breaker', tag: 'Q' }, { id: 's', type: 'disconnector', tag: 'S' }];
  p.ir.connections = [{ from: 'q.2', to: 's.1' }];
  p.layout = { positions: { s: { x: 300, y: 300 } } };
  const built = buildProject(p);
  assert.ok(!codes(built.diagnostics).includes('ROUTE_FAILED'));
  assert.equal((toSvg(built.page.scene).match(/data-id="wire:c1"/g) ?? []).length, 1);
});

test('expression compiler', () => {
  assert.equal(compile('-2^2 + 3*(x+1)', ['x'])({ x: 1 }), 2);
  assert.equal(compile('max(a, 2) * cos(0)', ['a'])({ a: 5 }), 5);
  assert.throws(() => compile('y+1', ['x']), /parâmetro sem valor/);
  assert.throws(() => compile('constructor(1)', []), /função desconhecida/);
  assert.throws(() => compile('x x', ['x']));
});

test('inverse-time curves', () => {
  // IEC standard inverse at M = 10 and TMS = 1 is about 2.97 s.
  assert.ok(Math.abs(operateTime({ standard: 'IEC', type: 'SI', pickup: 100, tms: 1 }, 1000) - 2.971) < 0.001);
  assert.equal(operateTime({ standard: 'IEC', type: 'SI', pickup: 100, tms: 1 }, 100), Infinity);
  assert.ok(Math.abs(operateTime({ standard: 'IEEE', type: 'VI', pickup: 1, tms: 1 }, 2) - (19.61 / 3 + 0.491)) < 1e-12);
  assert.ok(curveError({ standard: 'IEC', type: 'toString', pickup: 1, tms: 1 }));
});

test('chart validation', () => {
  const d = chartEngine.validate({ x: { scale: 'log' }, series: [{ points: [[0, 1]] }, { expr: 'k*x', domain: [0, 1] }, {}] });
  for (const code of ['CH_LOG_NONPOSITIVE', 'CH_EXPR', 'CH_EMPTY_SERIES']) assert.ok(codes(d).includes(code), code);
});

test('functional validation', () => {
  const d = functionalEngine.validate({
    blocks: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'g', type: 'and' }],
    signals: [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }, { from: 'a', to: 'g', type: 'analog' }, { from: 'a', to: 'zz' }],
  });
  for (const code of ['FN_CYCLE', 'FN_TYPE_MISMATCH', 'FN_GATE_INPUTS', 'FN_UNKNOWN_BLOCK']) assert.ok(codes(d).includes(code), code);
});

test('illustration validation and contrast', () => {
  const d = illustrationEngine.validate({ body: [{ type: 'legend', entries: [{ label: 'x', ref: 'no' }] }, { type: 'zzz' }, { type: 'canvas', width: 10, height: 10, elements: [{ type: 'rect', x: 0, y: 0, w: 50, h: 5 }] }] });
  for (const code of ['IL_LEGEND_REF', 'IL_UNKNOWN_BLOCK', 'IL_OUT_OF_CANVAS']) assert.ok(codes(d).includes(code), code);
  assert.ok(Math.abs(contrast('#000000', '#ffffff') - 21) < 0.01);
});

test('malformed input is reported, not thrown', () => {
  assert.ok(codes(validateProject({} as never)).includes('PRJ_FORMAT'));
  const p = newProject('schematic');
  p.ir = { equipment: [null], connections: [] };
  assert.ok(codes(buildProject(p).diagnostics).includes('IR_SHAPE'));
});

test('every preset renders every kind of empty project', () => {
  for (const preset of Object.keys(PRESETS)) {
    for (const kind of ['schematic', 'functional', 'chart', 'illustration'] as const) {
      const p = newProject(kind);
      p.settings = { preset };
      const { page } = buildProject(p);
      assert.ok(Number.isFinite(page.widthMm) && Number.isFinite(page.heightMm), `${preset}/${kind}`);
    }
  }
});

test('text is escaped in SVG and PDF', () => {
  const scene = { width: 100, height: 100, background: null, nodes: [text(0, 10, '<script>(a\\b) Ω ∠', 10, '#000000')] };
  assert.ok(!toSvg(scene).includes('<script>'));
  const pdf = Buffer.from(toPdf([{ scene, widthMm: 50 }])).toString('latin1');
  assert.ok(pdf.includes('\\(a\\\\b\\)'));
  assert.equal(textRuns('Ω', false)[0]!.symbol, true);
  assert.ok(wrap('palavraenormesemespacos', 30, 10).every((l) => textWidth(l, 10) <= 30));
});

test('editor server only serves loopback requests carrying the token', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pd-'));
  const project = join(dir, 'p.json');
  const editor = join(dir, 'editor.html');
  await writeFile(project, JSON.stringify(newProject('chart')));
  await writeFile(editor, '<script>const s = /*__SERVER__*/null;</script>');
  const { server, url, token } = await serve(project, editor, 0);
  try {
    assert.ok((await (await fetch(url)).text()).includes(token));
    assert.equal((await fetch(`${url}project`)).status, 403);
    const headers = { 'x-powerdiagram-token': token };
    assert.equal((await fetch(`${url}project`, { headers })).status, 200);
    assert.equal((await fetch(`${url}project`, { method: 'PUT', headers, body: '{"a":1}' })).status, 400);
    const next = { ...newProject('chart'), meta: { title: 'salvo' } };
    assert.equal((await fetch(`${url}project`, { method: 'PUT', headers, body: JSON.stringify(next) })).status, 200);
    assert.equal(JSON.parse(await readFile(project, 'utf8')).meta.title, 'salvo');
  } finally {
    server.close();
    await rm(dir, { recursive: true, force: true });
  }
});
