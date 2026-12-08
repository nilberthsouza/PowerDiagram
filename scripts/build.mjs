// Bundles the editor into a single self-contained HTML file (works from file://).
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const result = await build({
  entryPoints: ['src/editor/app.ts'],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  minify: true,
  charset: 'utf8',
  write: false,
});
const [html, css] = await Promise.all([readFile('src/editor/index.html', 'utf8'), readFile('src/editor/style.css', 'utf8')]);
const script = result.outputFiles[0].text.replaceAll('</script', '<\/script');
await mkdir('dist', { recursive: true });
await writeFile('dist/editor.html', html.replace('/*__STYLE__*/', () => css).replace('/*__SCRIPT__*/', () => script));
console.log('dist/editor.html');
