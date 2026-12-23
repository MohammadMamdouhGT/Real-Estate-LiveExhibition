import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLoading } from '../src/loading.js';

function fixture(arabic = false) {
  const elements = {};
  const doc = {
    getElementById(id) {
      return (elements[id] ??= {
        style: {},
        setAttribute(name, value) { this[name] = value; },
      });
    },
  };
  return { elements, loader: createLoading((en, ar) => arabic ? ar : en, doc) };
}

test('parallel model completion advances the loading bar without jumping to 100%', () => {
  const { loader, elements } = fixture();
  loader.report(6, 'Preparing the skyline');
  const progress = loader.models();
  progress('visitors', 1 / 3);
  progress('pavilions', 0.5);
  assert.equal(elements.loadFill.style.width, '32%');
  progress('guide');
  progress('visitors');
  progress('player');
  progress('kiosks');
  progress('designs');
  progress('pavilions');
  assert.equal(elements.loadTrack['aria-valuenow'], '80');
  loader.report(96);
  loader.report(90);
  assert.equal(elements.loadPercent.textContent, '96%');
  loader.report(100, 'Ready');
  assert.equal(elements.loadFill.style.width, '100%');
  assert.equal(elements.loading.textContent, 'Ready');
});

test('Arabic errors offer retry and ignore late asset completion', () => {
  const { loader, elements } = fixture(true);
  const progress = loader.models();
  loader.error();
  progress('pavilions');
  assert.equal(elements.load.dir, 'rtl');
  assert.equal(elements.loadTrack.hidden, true);
  assert.equal(elements.loadRetry.hidden, false);
  assert.match(elements.loading.textContent, /تعذّر/);
  assert.equal(typeof elements.loadRetry.onclick, 'function');
});

test('the sign-in and tour pages share the exhibition title and supplied icon', () => {
  for (const page of ['template', 'connect']) {
    const html = readFileSync(new URL('../src/' + page + '.html', import.meta.url), 'utf8');
    assert.ok(html.includes('<title>Live Real Estate Exhibition</title>'));
    assert.ok(html.includes('rel="icon" type="image/png" href="./assets/exhibition.png"'));
  }
  const icon = readFileSync(new URL('../assets/exhibition.png', import.meta.url));
  assert.equal(icon.toString('hex', 0, 8), '89504e470d0a1a0a');
});
