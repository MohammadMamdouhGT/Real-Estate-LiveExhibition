// Optional self-contained demo built entirely from this project.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const load = (file) => fs.readFileSync(file, 'utf8');
const data = JSON.parse(load(path.join(root, 'preview/catalogue.json')));
const files = new Map();
for (const folder of ['assets', 'preview']) {
  const dir = path.join(root, folder);
  for (const file of fs.readdirSync(dir, { recursive: true })) {
    if (fs.statSync(path.join(dir, file)).isFile() && !file.endsWith('.json') &&
        !['skyline.jpg', 'exhibition-hall.jpg', 'exhibition.png'].includes(file))
      files.set(file.replaceAll('\\', '/'), path.join(dir, file));
  }
}
const inlineImage = (file, mime) =>
  'data:image/' + mime + ';base64,' + fs.readFileSync(path.join(root, 'assets', file)).toString('base64');
const template = load(path.join(root, 'dist/index.html'))
  .replace('./assets/exhibition-hall.jpg', inlineImage('exhibition-hall.jpg', 'jpeg'))
  .replaceAll('./assets/exhibition.png', inlineImage('exhibition.png', 'png'));
const split = template.split(/<script\s+src=["']\/app\.js["']\s*><\/script>/i);
if (split.length !== 2) throw Error('Expected one application script in dist/index.html.');
const js = load(path.join(root, 'dist/app.js')).replace(/<\/script/gi, (s) => '<\\/' + s.slice(2));
const safe = (value) =>
  JSON.stringify(value)
    .replaceAll('<', '\\u003c')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
const output = path.join(root, 'Live Real Estate Exhibition - Tour Preview.html');
const handle = fs.openSync(output, 'w');
const write = (str) => fs.writeFileSync(handle, str, 'utf8');
try {
  write(split[0]);
  write('<script>\nglobalThis.__previewCatalogue=' + safe(data) + ';\nglobalThis.__galleryAssets={\n');
  let first = true;
  // Write one base64 value at a time. Its alphabet cannot close the script.
  for (const [name, file] of files) {
    write((first ? '' : ',\n') + safe(name) + ':"');
    write(fs.readFileSync(file).toString('base64'));
    write('"');
    first = false;
  }
  write('\n};\n</script>\n<script>\n' + js + '\n</script>');
  write(split[1]);
} finally {
  fs.closeSync(handle);
}
console.log(
  'Packed ' +
    files.size +
    ' local assets, ' +
    data.total +
    ' sample companies and ' +
    data.slots.reduce((n, c) => n + c.projects.length, 0) +
    ' sample projects in ' +
    (fs.statSync(output).size / 1e6).toFixed(1) +
    ' MB.',
);
