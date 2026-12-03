// Assembles dist/renderer: compiled renderer modules (built separately as ES modules so they do not
// overwrite the CommonJS output of the main process) plus HTML, CSS and plain JavaScript files.
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const to = join(root, 'dist', 'renderer');
mkdirSync(to, { recursive: true });
const src = join(root, 'src', 'renderer');
for (const f of readdirSync(src)) if (/\.(html|css|svg|js)$/.test(f)) cpSync(join(src, f), join(to, f));
const compiled = join(root, 'out', 'renderer-tsc', 'renderer');
if (existsSync(compiled)) for (const f of readdirSync(compiled)) if (f.endsWith('.js')) cpSync(join(compiled, f), join(to, f));
