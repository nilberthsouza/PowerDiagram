import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exportPdf, exportPng, exportSvg } from '../src/cli/export.ts';
import { main } from '../src/cli/main.ts';
import { operateTime } from '../src/chart/curves.ts';
import { resolveSettings } from '../src/core/theme.ts';
import { hasErrors } from '../src/core/types.ts';
import { buildProject, type Project } from '../src/engine.ts';
import { computeNets } from '../src/schematic/ir.ts';

const load = (name: string): Project => JSON.parse(readFileSync(`examples/${name}.json`, 'utf8'));
const clean = (p: Project) => {
  const built = buildProject(p);
  assert.deepEqual(built.diagnostics.filter((d) => d.severity !== 'INFO'), []);
  return built;
};

test('every non-ambiguous example renders without errors or warnings', () => {
  for (const file of readdirSync('examples').filter((f) => !f.includes('ambiguo'))) clean(load(file.replace('.json', '')));
});

test('A1 single-line: all equipment drawn and identified, expected topology', () => {
  const p = load('01-unifilar-se');
  const { items } = clean(p);
  assert.equal(items.length, p.ir.equipment.length);
  const nets = computeNets(p.ir);
  assert.equal(nets.get('s2.2'), nets.get('tp1.1'), 'VT on the HV bus');
  assert.equal(nets.get('dj3.2'), nets.get('dj4.1'), 'LV bus');
  assert.notEqual(nets.get('tr.1'), nets.get('tr.2'), 'transformer does not short its windings');
  const y = (id: string) => items.find((i) => i.id === id)!.y;
  assert.ok(y('lt') < y('s1') && y('s1') < y('dj1') && y('dj1') < y('b1') && y('b1') < y('tr') && y('tr') < y('b2'));
  const x = (id: string) => items.find((i) => i.id === id)!.x;
  assert.equal(x('s1'), x('dj1'));
  assert.equal(x('dj1'), x('tc1'));
});

test('A2 protection: CT feeds the relay and the trip path runs between DC rails', () => {
  const p = load('02-protecao-sobrecorrente');
  clean(p);
  const nets = computeNets(p.ir);
  assert.equal(nets.get('tc.S1'), nets.get('rele.A'));
  assert.equal(nets.get('tc.S2'), nets.get('terra.1'));
  assert.notEqual(nets.get('cc+'), nets.get('cc-'));
  for (const ref of ['ct.1', 'bt.2']) assert.ok(nets.has(ref));
});

test('A3 functional: layout follows signal direction', () => {
  const p = load('03-funcional-falha');
  const { items } = clean(p);
  const x = (id: string) => items.find((i) => i.id === id)!.x;
  for (const s of p.ir.signals) assert.ok(x(s.from) < x(s.to), `${s.from} → ${s.to}`);
});

test('A4 phasor: angles and equal magnitudes', () => {
  const { content } = clean(load('04-fasorial'));
  const [a, b, c] = content.items;
  // Centre of an equilateral set of tips.
  const cx = (a!.x + b!.x + c!.x) / 3;
  const cy = (a!.y + b!.y + c!.y) / 3;
  const polar = (i: typeof a) => [Math.hypot(i!.x - cx, i!.y - cy), (Math.atan2(cy - i!.y, i!.x - cx) * 180) / Math.PI];
  assert.ok(Math.abs(polar(a)[1]!) < 0.01);
  assert.ok(Math.abs(polar(b)[1]! + 120) < 0.01);
  assert.ok(Math.abs(polar(c)[1]! - 120) < 0.01);
  assert.ok(Math.abs(polar(a)[0]! - polar(b)[0]!) < 0.01);
});

test('A5 protection curves match the IEC formula', () => {
  const p = load('05-curvas-protecao');
  const svg = exportSvg(clean(p).page);
  for (const label of ['Corrente (A)', 'Tempo (s)', 'TMS 0,3', '10k']) assert.ok(svg.includes(label), label);
  assert.ok(Math.abs(operateTime(p.ir.series[1].curve, 4000) - (0.3 * 0.14) / (10 ** 0.02 - 1)) < 1e-12);
  assert.equal(p.ir.x.scale, 'log');
});

test('A6 infographic: two panels side by side inside the page', () => {
  const { items, page } = clean(load('06-infografico-mho-quad'));
  const mho = items.find((i) => i.id === 'mho')!;
  const quad = items.find((i) => i.id === 'quad')!;
  assert.ok(mho.box.x + mho.box.w <= quad.box.x);
  assert.equal(mho.box.y, quad.box.y);
  for (const i of items) assert.ok(i.box.x >= 0 && i.box.x + i.box.w <= page.scene.width + 0.5 && i.box.y + i.box.h <= page.scene.height + 0.5, i.id);
});

test('A7 IEEE preset: 88 mm column and readable type', () => {
  const p = load('07-artigo-ieee');
  const { page } = clean(p);
  assert.ok(Math.abs(page.widthMm - 88) < 0.01);
  const { theme } = resolveSettings(p.settings);
  assert.ok(theme.small * page.offset.scale * 0.75 >= 5.95);
});

test('A8 LinkedIn preset: 4:5', () => {
  const { page } = clean(load('08-linkedin'));
  assert.ok(Math.abs(page.widthMm / page.heightMm - 0.8) < 0.001);
});

test('A9 export: SVG, PNG and PDF of the same figure', () => {
  const { page } = clean(load('01-unifilar-se'));
  const svg = exportSvg(page);
  assert.ok(svg.startsWith('<svg') && svg.includes('width="210mm"') && svg.includes('>52-1</text>'));
  const png = Buffer.from(exportPng(page, 100));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.equal(png.readUInt32BE(16), Math.round((210 / 25.4) * 100));
  const pdf = Buffer.from(exportPdf([page, page])).toString('latin1');
  assert.ok(pdf.startsWith('%PDF-1.4') && pdf.includes('/Count 2') && pdf.includes('(52-1) Tj'));
  assert.ok(pdf.includes('/MediaBox [0 0 595.276 841.89]'), 'A4 portrait in points');
  assert.ok(!pdf.includes('NaN') && !svg.includes('NaN'));
});

test('A10 ambiguity: blocking question prevents export', async () => {
  const p = load('10-ambiguo');
  assert.ok(hasErrors(buildProject(p).diagnostics));
  const dir = await mkdtemp(join(tmpdir(), 'pd-'));
  const log = console.log;
  const error = console.error;
  console.log = console.error = () => {};
  try {
    const out = join(dir, 'x.svg');
    assert.equal(await main(['export', 'examples/10-ambiguo.json', '-o', out]), 1);
    await assert.rejects(readFile(out));
  } finally {
    console.log = log;
    console.error = error;
    await rm(dir, { recursive: true, force: true });
  }
});
