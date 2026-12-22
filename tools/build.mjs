import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const opts = [
  'src/main.js',
  '--bundle',
  '--minify',
  '--format=iife',
  '--target=es2022',
  '--legal-comments=inline',
];
const js = process.env.ESBUILD_BINARY_PATH
  ? execFileSync(process.env.ESBUILD_BINARY_PATH, opts, { encoding: 'utf-8', maxBuffer: 20000000 })
  : (
      await (
        await import('esbuild')
      ).build({
        entryPoints: ['src/main.js'],
        bundle: true,
        minify: true,
        format: 'iife',
        target: 'es2022',
        write: false,
        legalComments: 'inline',
      })
    ).outputFiles[0].text;
const load = (f) => fs.readFileSync(f, 'utf8');
const css = load('src/ui.css').replace(
  /vendor\/[\w-]+\.woff2/g,
  (f) => 'data:font/woff2;base64,' + fs.readFileSync(f).toString('base64'),
);
const html =
  load('src/template.html')
    .replace('/*css*/', () => css)
    .replace('/*inside*/', () =>
      ['inside', 'portfolio', 'live', 'chooser'].map((name) => load('src/' + name + '.css')).join('\n'),
    ) +
  '\n<!--\n' +
  load('vendor/LICENSE') +
  '\n' +
  load('vendor/manrope-license.txt') +
  '\n-->';
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', html);
fs.writeFileSync('dist/app.js', js);
console.log('Built Gulf Terminal Live, ' + (js.length / 1e6).toFixed(1) + ' MB JavaScript');
