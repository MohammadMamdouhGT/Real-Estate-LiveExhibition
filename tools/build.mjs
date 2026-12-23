import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const pages = process.argv.includes('--pages');
const opts = [
  'src/main.js',
  '--bundle',
  '--minify',
  '--format=iife',
  '--target=es2022',
  '--legal-comments=inline',
  '--define:__PAGES__=' + pages,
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
        define: { __PAGES__: String(pages) },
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
      ['inside', 'portfolio', 'live', 'chooser', 'settings', 'radar'].map((name) => load('src/' + name + '.css')).join('\n'),
    ) +
  '\n<!--\n' +
  load('vendor/LICENSE') +
  '\n' +
  load('vendor/manrope-license.txt') +
  '\n-->';
if (pages) {
  if (js.includes('/api/')) throw Error('Unexpected server API in the public bundle');
  const catalogue = JSON.parse(load('preview/catalogue.json'));
  if (catalogue.slots.length !== 38 || !catalogue.slots.every(Boolean))
    throw Error('Expected a full exhibition preview');
  // Publish only the public media and sample catalogue. Reproduce the local
  // server's merged assets route with ordinary files relative to index.html.
  const files = new Set();
  for (const root of ['assets', 'preview']) {
    for (const file of fs.readdirSync(root, { recursive: true })) {
      const source = path.join(root, file);
      if (!fs.lstatSync(source).isFile()) continue;
      if (!/\.(?:glb|gz|jpg|png|wav|mp3|mp4)$/.test(file) && source !== path.join('preview', 'catalogue.json'))
        continue;
      if (files.has(file)) throw Error('Duplicate asset ' + file);
      files.add(file);
      const target = path.join('_site/assets', file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(source, target);
      // Older WebKit builds with WebGL 2 can lack streaming gzip. Only clients
      // missing that API request the raw files, never both representations.
      if (file.endsWith('.gz')) {
        fs.writeFileSync(target + '.raw', gunzipSync(fs.readFileSync(source)));
        files.add(file + '.raw');
      }
    }
  }
  const version = createHash('sha256').update(js).digest('hex').slice(0, 12);
  const description = 'Walk through both halls, visit 38 booths and explore sample projects in English or Arabic.';
  const revision = process.env.GITHUB_SHA || '';
  const shareTags = [
    '<meta name="description" content="' + description + '">',
    '<meta property="og:title" content="Live Real Estate Exhibition">',
    '<meta property="og:description" content="' + description + '">',
    '<meta property="og:type" content="website">',
    '<meta property="og:image" content="https://mohammadmamdouhgt.github.io/Real-Estate-LiveExhibition/assets/skyline.jpg?v=2">',
    '<meta property="og:image:alt" content="Dubai skyline seen from the virtual exhibition terrace">',
    '<meta name="twitter:card" content="summary_large_image">',
    /^[a-f0-9]{40}$/.test(revision) ? '<meta name="revision" content="' + revision + '">' : '',
  ].join('\n');
  const page = html
    .replace('<title>', shareTags + '\n<title>')
    .replace('<script src="/app.js">', '<script src="./app.js?v=' + version + '">');
  if (!page.includes('./app.js?v=')) throw Error('Missing relative Pages script');
  fs.writeFileSync('_site/index.html', page);
  fs.writeFileSync('_site/app.js', js);
  fs.writeFileSync('_site/.nojekyll', '');
  console.log('Built GitHub Pages preview with ' + files.size + ' assets in _site');
} else {
  fs.mkdirSync('dist', { recursive: true });
  fs.writeFileSync('dist/index.html', html);
  fs.writeFileSync('dist/app.js', js);
}
console.log('Built Live Real Estate Exhibition, ' + (js.length / 1e6).toFixed(1) + ' MB JavaScript');
