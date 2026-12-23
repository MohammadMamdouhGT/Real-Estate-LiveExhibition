import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate as flush } from 'node:timers/promises';
import { createTourAudio, companyRecording } from '../src/audio.js';
import companies from '../src/companyAudio.json' with { type: 'json' };

const read = (path) => readFileSync(new URL('../' + path, import.meta.url));
const { slots } = JSON.parse(read('preview/catalogue.json'));

test('all preview exhibitors and all name variants have real English and Arabic recordings', () => {
  for (const lang of ['en', 'ar']) {
    const clips = new Set(slots.map((site) => companyRecording(site, lang)));
    assert(!clips.has(null));
    assert.equal(clips.size, 38);
    for (const name of Object.keys(companies)) {
      const path = companyRecording({ name }, lang);
      assert.match(path, /^companies\/(en|ar)_\w+\.wav$/);
      const wav = read('assets/' + path);
      assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
      assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
      assert(wav.length > 1000);
    }
  }
});

test('voice selection matches full Unicode names, never a slot or substring', () => {
  const name = 'Misr Italia Properties | مصر إيطاليا العقارية';
  assert.equal(companyRecording({ name }, 'ar'), 'companies/ar_misr_italia_ar.wav');
  assert.equal(companyRecording({ name }, 'en'), 'companies/en_misr_italia_properties.wav');
  assert.equal(companyRecording({ name: 'الصفوه للاستثمار العقاري' }, 'ar'), 'companies/ar_safwa_ar.wav');
  assert.equal(companyRecording({ name: 'People & Places' }, 'en'), 'companies/en_people_and_places.wav');
  assert.equal(companyRecording({ i: 0, name: 'SODIC nowhere' }, 'en'), null);
  assert.equal(companyRecording({ i: 0, name: '__proto__' }, 'en'), null);
  assert.equal(companyRecording({ ...slots[0], empty: true }, 'ar'), null);
});

// No browser is needed. Load the actual packaged bytes, stub only the Web Audio device and DOM.
function setup(t, saved, native = false) {
  const files = [], sources = [], contexts = [], videos = [];
  const elements = {};
  for (const id of ['cinema', 'kioskVideo', 'filmVideo', 'videoAudio'])
    elements[id] = Object.assign(new EventTarget(), { paused: true, muted: true });
  const doc = Object.assign(new EventTarget(), { getElementById: (id) => elements[id] });
  class Context {
    state = 'suspended';
    sampleRate = 48000;
    destination = {};
    constructor() { contexts.push(this); }
    async resume() { this.state = 'running'; }
    createBuffer(channels, length, sampleRate) {
      return { length, sampleRate, getChannelData: () => new Float32Array(length) };
    }
    async decodeAudioData(bytes) { return { length: bytes.byteLength }; }
    createBufferSource() {
      return {
        connect(output) { this.output = output; },
        start() { sources.push(this); },
        stop() { this.stopped = true; this.onended?.(); },
      };
    }
    createMediaElementSource(video) {
      if (native) throw Error('Use native volume');
      return { connect: (gain) => videos.push({ video, gain }) };
    }
    createGain() { return { gain: {}, connect(node) { this.output = node; } }; }
  }
  const mocks = {
    document: doc,
    AudioContext: undefined,
    webkitAudioContext: Context,
    localStorage: { getItem: () => saved, setItem: (_, value) => { saved = value; } },
    async fetch(path) {
      files.push(path);
      const bytes = read(path);
      return { ok: true, arrayBuffer: async () => Uint8Array.from(bytes).buffer };
    },
  };
  for (const [name, value] of Object.entries(mocks)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, name, previous) : delete globalThis[name]);
  }
  let lang = 'en';
  const audio = createTourAudio(() => lang);
  const live = () => sources.filter((s) => !s.stopped && s.buffer.length > 1);
  return { files, sources, contexts, videos, elements, live, doc, audio,
    saved: () => JSON.parse(saved), arabic: () => { lang = 'ar'; audio.syncAudio(); } };
}

test('muted by default, first gesture primes one context, group changes persist, films take focus', async (t) => {
  const { audio, doc, contexts, files, sources, live, videos, saved, elements } = setup(t);
  doc.dispatchEvent(new Event('touchend'));
  await audio.step();
  assert.equal(audio.enabled, false);
  assert.equal(contexts.length, 0);
  assert.equal(files.length, 0);
  audio.setHall(1);
  audio.toggle();
  assert.equal(sources[0].buffer.length, 1);
  doc.dispatchEvent(new Event('click'));
  audio.unlock();
  await flush();
  assert.equal(contexts.length, 1);
  assert.deepEqual(files, ['./assets/Halls.wav', './assets/ExhibitionCrowd.wav']);
  assert.deepEqual(live().map((s) => s.buffer.sampleRate), [22050, 12000]);
  assert.equal(videos.length, 2);
  audio.setVolume('film', 0.42);
  audio.setVolume('master', 0.5);
  audio.setVolume('music', 0);
  audio.setVolume('film', NaN);
  assert.equal(live().length, 1);
  assert.equal(videos[0].gain.gain.value, 0.42);
  assert.equal(videos[1].gain.output.gain.value, 0.5);
  assert.deepEqual(saved(), { enabled: true, levels: audio.levels });
  const pending = audio.company(slots[0]);
  elements.kioskVideo.paused = false;
  audio.syncAudio();
  await pending;
  assert.equal(live().length, 0);
  elements.kioskVideo.paused = true;
  audio.syncAudio();
  await flush();
  assert.equal(live().length, 1);
  doc.hidden = true;
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(live().length, 0);
  doc.hidden = false;
  doc.dispatchEvent(new Event('visibilitychange'));
  await flush();
  assert.equal(live().length, 1);
  elements.filmVideo.muted = false;
  audio.setEnabled(false);
  assert.equal(elements.filmVideo.muted, true);
  assert.equal(live().length, 0);
  assert.equal(saved().enabled, false);
});

for (const native of [true, false]) {
  test('video mute and explicit unmute work with ' + (native ? 'native volume' : 'Web Audio'), async (t) => {
    const { audio, elements, videos } = setup(t, undefined, native);
    const { kioskVideo, filmVideo, videoAudio } = elements;
    audio.setEnabled(true);
    audio.setVolume('master', 0.5);
    audio.setVolume('film', 0.7);
    kioskVideo.muted = false;
    audio.setVolume('master', 0);
    assert(kioskVideo.muted);
    // The capture listener runs before the existing kiosk button toggles the property.
    videoAudio.dispatchEvent(new Event('click'));
    kioskVideo.muted = !kioskVideo.muted;
    assert.equal(kioskVideo.muted, false);
    assert.equal(audio.levels.master, 0.5);
    assert.equal(audio.levels.film, 0.7);
    if (native) assert.equal(kioskVideo.volume, 0.35);
    else assert.equal(videos[0].gain.gain.value, 0.7);
    audio.setVolume('film', 0);
    assert(kioskVideo.muted);
    audio.setEnabled(false);
    filmVideo.muted = false;
    filmVideo.dispatchEvent(new Event('volumechange'));
    assert.equal(audio.enabled, true);
    assert.equal(audio.levels.film, 0.7);
    assert.equal(filmVideo.muted, false);
    audio.toggle();
    assert(filmVideo.muted);
    if (!native) assert.equal(videos[1].gain.output.gain.value, 0);
    await flush();
  });
}

test('the outdoor entrance keeps music and Miso but drops indoor sounds and stale arrivals', async (t) => {
  const { audio, files, live } = setup(t);
  audio.setEnabled(true);
  await audio.hall(1);
  await audio.fx('Click');
  await audio.fx('MisoChirp');
  assert.deepEqual(files, ['./assets/Halls.wav', './assets/MisoChirp.wav']);
  audio.setHall(1);
  await Promise.all([audio.hall(1), audio.hall(1)]);
  assert.equal(live().length, 4);
  await audio.hall(1);
  assert.equal(live().length, 4);
  const previous = live().at(-1);
  const pending = audio.company(slots[0]);
  assert(previous.stopped);
  audio.setHall(0);
  await pending;
  assert.equal(live().length, 2);
  assert.equal(live().filter((s) => s.loop).length, 1);
});

test('remembered audio waits for a gesture and plays distinct footsteps, effects, hall and company cues', async (t) => {
  const { audio, doc, contexts, files, arabic, live } = setup(t, '{"enabled":true,"levels":{"music":0,"ambience":0}}');
  assert(audio.enabled);
  assert.equal(contexts.length, 0);
  doc.dispatchEvent(new Event('keydown'));
  audio.setHall(1);
  for (let i = 0; i < 7; i++) await audio.step();
  assert.equal(files.length, 6);
  assert.equal(live().length, 7);
  assert(files.includes('./assets/FootstepImpact6.wav'));
  for (const effect of ['Click', 'GlassSlideOpen', 'GlassSlideClose', 'ExhibitionFlyover',
    'MisoBounce', 'MisoCheer', 'MisoChirp', 'MisoInflate', 'MisoLaunch', 'MisoPop', 'MisoTrill', 'MisoTuck'])
    await audio.fx(effect);
  for (const lang of ['en', 'ar']) {
    if (lang === 'ar') arabic();
    for (const number of [1, 2]) {
      audio.setHall(number);
      await audio.hall(number);
      assert.equal(files.at(-1), './assets/' + lang + '_Hall' + number + '.mp3');
    }
    for (const line of ['Hello', 'Follow', 'Welcome']) await audio.voice(line);
    await audio.company({ name: 'Unknown exhibitor' });
    assert.equal(files.at(-1), './assets/' + lang + '_Arrived.wav');
    await audio.company(slots[0]);
    assert.equal(files.at(-1), './assets/' + companyRecording(slots[0], lang));
  }
  audio.toggle();
  assert.equal(live().length, 0);
  contexts[0].state = 'interrupted';
  audio.toggle();
  assert.equal(contexts[0].state, 'running');
});
