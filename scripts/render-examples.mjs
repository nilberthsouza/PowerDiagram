// Exports every example to out/ in SVG, PNG and PDF.
import { readdirSync } from 'node:fs';
import { main } from '../src/cli/main.ts';

for (const file of readdirSync('examples').filter((f) => f.endsWith('.json') && !f.includes('ambiguo'))) {
  for (const format of ['svg', 'png', 'pdf']) {
    const code = await main(['export', `examples/${file}`, '-o', `out/${file.replace('.json', '')}.${format}`, '--dpi', '110']);
    if (code) process.exitCode = code;
  }
}
