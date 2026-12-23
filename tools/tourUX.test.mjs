import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as T from '../vendor/three.module.js';
import { followCamera, gate, landCamera } from '../src/followCamera.js';
import { flight } from '../src/district.js';
import { compactDevice, renderScale } from '../src/quality.js';
import { misoBalloon } from '../src/misoBalloon.js';
import { asset, modelBytes } from '../src/asset.js';
import { createSettings } from '../src/settings.js';

test('the flight ends on the stationary walking camera for Solo and every shoulder offset', () => {
  for (const aspect of [390/844, 844/390, 16/9, 3/4]) for (const third of [false, true]) {
    const camera = new T.PerspectiveCamera(68, aspect, 0.07, 3600);
    const shot = flight(1);
    camera.position.set(...shot.eye);
    camera.lookAt(...shot.look);
    landCamera(camera, 1, third);
    const eye = camera.position.clone(), direction = camera.quaternion.clone();
    const actor = { setVisible(v) { this.visible = v; }, update(v) { this.pose = v; } };
    const follow = followCamera(actor);
    for (let i = 0; i < 120; ++i) {
      camera.position.set(gate.x, gate.y, gate.z);
      camera.rotation.set(gate.pitch, -gate.yaw, 0, 'YXZ');
      follow(gate, camera, 1/60, -1, third);
      assert.ok(camera.position.distanceTo(eye) < 1e-7);
      assert.ok(camera.quaternion.angleTo(direction) < 1e-6);
      assert.equal(actor.visible, third);
      if (third) assert.equal(actor.pose.speed, 0);
    }
  }
});

test('a guest behind the player cannot force first person', () => {
  const actor = { setVisible(v) { this.visible = v; }, update() {} };
  const follow = followCamera(actor, () => false);
  follow(gate, new T.PerspectiveCamera(), 1/60, -1, true);
  assert.equal(actor.visible, true);
});

test('iPhone and desktop-mode iPad use bounded buffers, including after rotation', () => {
  assert.equal(compactDevice({ userAgent: 'iPhone' }, false), true);
  assert.equal(compactDevice({ platform: 'MacIntel', maxTouchPoints: 5 }, false), true);
  assert.equal(compactDevice({ platform: 'MacIntel', maxTouchPoints: 0 }, false), false);
  assert.equal(compactDevice({ userAgent: 'Win32' }, true), true);
  for (const [w, h] of [[320,568],[375,812],[932,430],[1366,1024],[1024,1366]]) {
    const normal = renderScale(w,h,3,true,false), reduced = renderScale(w,h,3,true,true);
    assert.ok(normal <= 1.5 && normal * normal * w * h <= 1040001);
    assert.ok(reduced < normal && reduced * reduced * w * h <= 620001);
  }
});

test('Pages loads exactly one model representation with or without streaming gzip', async (t) => {
  const gzip = readFileSync(new URL('../assets/miso.bin.gz', import.meta.url));
  const raw = gunzipSync(gzip);
  const { fetch, DecompressionStream } = globalThis;
  t.after(() => {
    Object.assign(globalThis, { fetch, DecompressionStream });
    delete globalThis.__PAGES__;
  });
  globalThis.__PAGES__ = true;
  for (const name of ['Marina', 'Azure', 'Coastal']) {
    for (const ext of ['glb.gz', 'glb.gz.raw', 'png']) {
      const file = 'booths/' + name + '.' + ext;
      assert.equal(asset(file), './assets/' + file + '?v=2');
    }
  }
  const visits = [];
  globalThis.fetch = async (path) => {
    visits.push(path);
    return new Response(path.endsWith('.raw') ? raw : gzip);
  };
  assert.deepEqual(Buffer.from(await modelBytes('miso.bin.gz')), raw);
  globalThis.DecompressionStream = undefined;
  assert.deepEqual(Buffer.from(await modelBytes('miso.bin.gz')), raw);
  assert.deepEqual(visits, ['./assets/miso.bin.gz', './assets/miso.bin.gz.raw']);
});

test('Miso returns to the balloon from a projected position and respects reduced motion', (t) => {
  const root = new T.Group(), camera = new T.PerspectiveCamera(68, 1, .07, 3600);
  root.position.z = -3;
  const media = { matches: false };
  Object.assign(globalThis, { innerWidth: 620, innerHeight: 620, matchMedia: () => media });
  t.after(() => { for (const k of ['matchMedia','innerWidth','innerHeight']) delete globalThis[k]; });
  const sounds = [];
  let animation;
  const button = {
    getBoundingClientRect: () => ({ x: 520, y: 520, width: 60, height: 60 }),
    animate(frames) { return animation = { frames, cancel() {} }; },
  };
  const balloon = misoBalloon(button, root, camera, (name) => sounds.push(name));
  balloon.release();
  for (let i = 0; i < 420; i++) balloon.update(1/60, true);
  balloon.recall();
  assert.match(animation.frames[0].transform, /-240px,-240px/);
  animation.onfinish();
  assert.deepEqual(sounds, ['MisoBounce', 'MisoInflate', 'MisoTuck']);
  media.matches = true;
  balloon.release();
  balloon.update(30, true);
  assert.equal(sounds.length, 3);
});

test('settings, both sound icons, the seven mix channels and Arabic controls stay in sync', (t) => {
  const markup = readFileSync(new URL('../src/template.html', import.meta.url), 'utf8');
  const nodes = new Map();
  function element() {
    const children = [], selectors = new Map();
    return { children, attrs: {}, nextElementSibling: {}, append(...els) { children.push(...els); },
      querySelector(sel) {
        if (!selectors.has(sel)) selectors.set(sel, element());
        return selectors.get(sel);
      },
      showModal() { this.open = true; },
      setAttribute(key, value) { this.attrs[key] = value; },
    };
  }
  for (const [,id] of markup.matchAll(/\bid="([^"]+)"/g)) {
    assert.ok(!nodes.has(id), 'Duplicate id ' + id);
    nodes.set(id, element());
  }
  nodes.set('visitSound', element());
  const $ = (id) => nodes.get(id);
  globalThis.document = { createElement: element, getElementById: $ };
  globalThis.matchMedia = () => ({ matches: true });
  t.after(() => { delete globalThis.document; delete globalThis.matchMedia; });
  let refresh, fast = false, resized = false, ar = false;
  const audio = {
    enabled: false, levels: { master: 1, music: .3, ambience: .4, effects: 1, footsteps: .2, voice: .8, film: 1 },
    onChange(cb) { refresh = cb; }, fx() {},
    setEnabled(v) { this.enabled = v; refresh(); },
    setVolume(k,v) { this.levels[k] = v; refresh(); },
  };
  const settings = createSettings({
    tr: (en, arabic) => ar ? arabic : en, audio, resize() { resized = true; }, pause() {},
    isFast: () => fast, setFast(v) { fast = v; }, language() { ar = !ar; settings.localize(); },
  });
  settings.localize();
  $('soundSettings').onclick();
  assert.ok($('tourSettings').open && !$('mixControls').hidden && $('generalControls').hidden);
  assert.equal($('mixSliders').children.length, 7);
  for (const row of $('mixSliders').children) {
    const input = row.children[1];
    input.value = '61';
    input.oninput();
    assert.equal(audio.levels[input.id.slice(4)], .61);
  }
  $('soundEnabled').checked = true;
  $('soundEnabled').onchange();
  for (const id of ['sound','visitSound']) assert.equal($(id).querySelector('use').attrs.href, '#music');
  $('showGeneral').onclick();
  $('languageChoice').onclick();
  assert.equal($('settingsTitle').textContent, 'الإعدادات');
  $('fastMode').checked = true;
  $('fastMode').onchange();
  $('economy').checked = true;
  $('economy').onchange();
  assert.ok(fast && resized && settings.economy);
  assert.equal(settings.sensitivity, 1);
  assert.ok(!nodes.has('credit'));
  assert.ok(markup.indexOf('© OpenStreetMap contributors') > markup.indexOf('id="tourSettings"'));
});
