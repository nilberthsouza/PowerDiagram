#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { PRESETS } from '../core/theme.ts';
import { hasErrors, type Diagnostic, type FigureKind } from '../core/types.ts';
import { buildProject, DISCLAIMER, ENGINES, newProject, type Project } from '../engine.ts';
import { SYMBOLS } from '../symbols/library.ts';

const HELP = `powerdiagram <comando>

  validate <projeto.json...>                 valida e lista diagnósticos
  export <projeto.json...> -o <arquivo>      .svg | .png | .pdf (PDF aceita várias folhas)
         [--preset id] [--dpi 300] [--force]
  edit <projeto.json> [--port 4173]          abre o editor local (requer "npm run build")
  new <schematic|functional|chart|illustration> <arquivo.json>
  symbols                                    lista a biblioteca de símbolos
  presets                                    lista os presets visuais`;

async function load(path: string): Promise<Project> {
  try {
    return JSON.parse((await readFile(path, 'utf8')).replace(/^﻿/, ''));
  } catch (e) {
    throw new Error(`${path}: ${(e as Error).message}`);
  }
}

function report(path: string, diagnostics: Diagnostic[]) {
  const count = (s: string) => diagnostics.filter((d) => d.severity === s).length;
  console.log(`${path}: ${count('ERROR')} erro(s), ${count('WARNING')} aviso(s), ${count('INFO')} nota(s)`);
  for (const d of diagnostics) console.log(`  ${d.severity} ${d.code}: ${d.message}`);
}

export async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      out: { type: 'string', short: 'o' },
      preset: { type: 'string' },
      dpi: { type: 'string' },
      port: { type: 'string' },
      force: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  const [command, ...rest] = positionals;
  if (!command || values.help) {
    console.log(HELP);
    return command ? 0 : 1;
  }
  switch (command) {
    case 'symbols':
      for (const s of SYMBOLS) console.log(`${s.id.padEnd(26)} ${s.name} [${s.category}] terminais: ${s.terminals.map((t) => t.name).join(', ') || '(barra)'}`);
      return 0;
    case 'presets':
      for (const [id, p] of Object.entries(PRESETS)) console.log(`${id.padEnd(16)} ${p.label} — ${p.use}`);
      return 0;
    case 'new': {
      const [kind, path] = rest;
      if (!kind || !path || !(kind in ENGINES)) throw new Error('uso: new <schematic|functional|chart|illustration> <arquivo.json>');
      if (existsSync(path)) throw new Error(`${path} já existe`);
      await writeFile(path, JSON.stringify(newProject(kind as FigureKind), null, 2) + '\n');
      console.log(`criado ${path}`);
      return 0;
    }
    case 'validate': {
      if (!rest.length) throw new Error('informe ao menos um projeto');
      let failed = false;
      for (const path of rest) {
        const { diagnostics } = buildProject(await load(path));
        report(path, diagnostics);
        failed ||= hasErrors(diagnostics);
      }
      console.log(DISCLAIMER);
      return failed ? 1 : 0;
    }
    case 'export': {
      if (!rest.length || !values.out) throw new Error('uso: export <projeto.json...> -o <arquivo.svg|png|pdf>');
      const format = extname(values.out).toLowerCase();
      if (!['.svg', '.png', '.pdf'].includes(format)) throw new Error('a saída deve terminar em .svg, .png ou .pdf');
      if (format !== '.pdf' && rest.length > 1) throw new Error('somente o PDF aceita várias folhas');
      if (values.preset && !PRESETS[values.preset]) throw new Error(`preset desconhecido: ${values.preset}`);
      const dpi = Number(values.dpi ?? 300);
      if (!(dpi >= 30 && dpi <= 1200)) throw new Error('--dpi deve estar entre 30 e 1200');
      const pages = [];
      for (const path of rest) {
        const project = await load(path);
        if (values.preset) project.settings = { ...project.settings, preset: values.preset };
        const built = buildProject(project);
        report(path, built.diagnostics);
        if (hasErrors(built.diagnostics) && !values.force) {
          console.error('Exportação recusada: corrija os erros (ou use --force).');
          return 1;
        }
        pages.push(built.page);
      }
      const { exportSvg, exportPng, exportPdf } = await import('./export.ts');
      const data = format === '.svg' ? exportSvg(pages[0]!) : format === '.png' ? exportPng(pages[0]!, dpi) : exportPdf(pages);
      await mkdir(dirname(resolve(values.out)), { recursive: true });
      await writeFile(values.out, data);
      console.log(`gravado ${values.out} (${pages[0]!.widthMm.toFixed(0)}×${pages[0]!.heightMm.toFixed(0)} mm)`);
      console.log(DISCLAIMER);
      return 0;
    }
    case 'edit': {
      const [path] = rest;
      if (!path || !existsSync(path)) throw new Error('informe um projeto existente');
      const editor = resolve(dirname(fileURLToPath(import.meta.url)), '../../dist/editor.html');
      if (!existsSync(editor)) throw new Error('editor não compilado: rode "npm run build"');
      const { serve } = await import('./serve.ts');
      const { url } = await serve(path, editor, Number(values.port ?? 4173));
      console.log(`Editor em ${url} (Ctrl+C para encerrar)`);
      return await new Promise<number>(() => {});
    }
    default:
      console.log(HELP);
      return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => (process.exitCode = code),
    (e) => {
      console.error(`erro: ${(e as Error).message}`);
      process.exitCode = 1;
    },
  );
}
