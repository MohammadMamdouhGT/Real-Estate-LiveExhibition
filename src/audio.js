import { asset } from './asset.js';
import companies from './companyAudio.json' with { type: 'json' };

const preference = 'exhibition.audio.v1';
const defaults = { master: 1, music: 0.22, ambience: 0.18, effects: 1, footsteps: 0.18, voice: 0.76, film: 1 };
const loops = { music: 'Halls.wav', ambience: 'ExhibitionCrowd.wav' };
const clamp = (v) => Math.min(1, Math.max(0, v));

// Mirror MisoSpeech.CleanName. Split bilingual labels only across different
// scripts, so a hyphen in an ordinary company name keeps both halves.
function companyKey(label, lang) {
  if (typeof label !== 'string' || label.length > 120) return '';
  const arabic = /\p{Script=Arabic}/u, latin = /\p{Script=Latin}/u;
  if (arabic.test(label))
    for (const { index } of label.matchAll(/[|/\-–—\n]/g)) {
      const a = label.slice(0, index), b = label.slice(index + 1);
      if (arabic.test(a) === arabic.test(b)) continue;
      const [ar, en] = arabic.test(a) ? [a, b] : [b, a];
      if (!latin.test(en) || latin.test(ar)) continue;
      label = lang === 'ar' ? ar : en;
      break;
    }
  const key = label.toLowerCase().replace(/[^\p{L}\p{Nd}\p{Mn}&']+/gu, '_').replace(/^_|_$/g, '');
  return key === 'الصفوه_للاستثمار_العقاري' ? 'الصفوة_للاستثمار_العقاري' : key;
}

// Each file contains a whole sentence. Never guess from the booth number or
// insert an API-supplied name into a URL. Use only verified recording pairs.
export function companyRecording(site, lang) {
  if (!site || site.empty || !['en', 'ar'].includes(lang)) return null;
  for (const name of lang === 'ar' ? [site.ar, site.name] : [site.name, site.ar]) {
    const key = companyKey(name, lang);
    if (Object.hasOwn(companies, key)) return 'companies/' + lang + '_' + companies[key] + '.wav';
  }
  return null;
}

// Keep the two long, mono PCM16 hall loops at their packaged rates (7.8 MB
// decoded together). decodeAudioData would upsample both to the device rate.
function decode(context, data, loop) {
  if (loop && data.byteLength > 44) {
    const wav = new DataView(data);
    if (
      wav.getUint32(0) === 0x52494646 && wav.getUint32(36) === 0x64617461 &&
      wav.getUint16(20, true) === 1 && wav.getUint16(22, true) === 1 &&
      wav.getUint16(34, true) === 16 && wav.getUint32(40, true) === data.byteLength - 44
    ) {
      const buffer = context.createBuffer(1, (data.byteLength - 44) / 2, wav.getUint32(24, true));
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = wav.getInt16(44 + i * 2, true) / 32768;
      return buffer;
    }
  }
  return context.decodeAudioData(data);
}

export function createTourAudio(language) {
  let enabled = false, context, currentHall = 0, foot = 0, lastClick = -Infinity, lastLanguage = language();
  const levels = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(preference));
    enabled = saved?.enabled === true;
    for (const key of Object.keys(levels)) {
      const value = saved?.levels?.[key];
      if (Number.isFinite(value)) levels[key] = clamp(value);
    }
  } catch { /* Private browsing may restrict storage. */ }

  const kiosk = document.getElementById('kioskVideo'), cinema = document.getElementById('cinema');
  const videos = [kiosk, document.getElementById('filmVideo')];
  const listeners = new Set(), gains = {}, nativeVolume = new Set();
  const mutedByMixer = new Set(), previous = { master: levels.master || 1, film: levels.film || 1 };
  const filmMuted = () => !enabled || !levels.master || !levels.film;
  const sounds = new Map(), arrivals = new Map(), playing = new Set();
  const touring = () => enabled && !document.hidden && !cinema.open && kiosk.paused;
  const active = (group) => context && touring() && levels.master > 0 && levels[group] > 0 &&
    (group !== 'ambience' || currentHall !== 0);

  function changed() {
    try { localStorage.setItem(preference, JSON.stringify({ enabled, levels })); } catch {}
    for (const update of listeners) update();
  }
  function load(file, loop) {
    const cache = file.startsWith('companies/') ? arrivals : sounds;
    if (!cache.has(file)) {
      // Keep a small number of decoded names, even during repeated guided tours.
      if (cache === arrivals && cache.size >= 3) cache.delete(cache.keys().next().value);
      const result = fetch(asset(file)).then(async (response) => {
        if (!response.ok) throw Error('Unavailable sound');
        return decode(context, await response.arrayBuffer(), loop);
      }).catch(() => {
        if (cache.get(file) === result) cache.delete(file);
        return null;
      });
      cache.set(file, result);
    }
    return cache.get(file);
  }
  function stop(track) {
    playing.delete(track);
    track.source?.stop();
  }
  async function play(group, file, volume = 1, loop = false) {
    const indoor = file === 'Click.mp3' || file.startsWith('companies/') || /_(?:Hall[12]\.mp3|Arrived\.wav)$/.test(file);
    if (!active(group) || (indoor && !currentHall)) return;
    if (group === 'voice') {
      for (const old of playing) {
        if (old.group !== group) continue;
        if (old.file === file) return;
        stop(old);
      }
    }
    // Register before fetching, so a mute, new greeting or film cancels pending playback too.
    const track = { group, file, indoor };
    playing.add(track);
    const buffer = await load(file, loop);
    if (!buffer || !playing.has(track) || !active(group)) {
      playing.delete(track);
      return;
    }
    const source = track.source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    if (volume === 1) source.connect(gains[group]);
    else {
      const trim = context.createGain();
      trim.gain.value = clamp(volume);
      source.connect(trim);
      trim.connect(gains[group]);
    }
    source.onended = () => playing.delete(track);
    source.start();
  }

  function syncAudio() {
    // A zero gain must also show as muted on the video controls. Keep a
    // video's own mute choice separate from a temporary mixer mute.
    for (const video of videos) {
      if (filmMuted()) {
        if (!video.muted) {
          mutedByMixer.add(video);
          video.muted = true;
        }
      } else {
        if (nativeVolume.has(video) && video.volume !== levels.master * levels.film) {
          try { video.volume = levels.master * levels.film; } catch {}
        }
        if (mutedByMixer.delete(video)) video.muted = false;
      }
    }
    if (!context) return;
    for (const [key, gain] of Object.entries(gains))
      gain.gain.value = key === 'master' && (!enabled || document.hidden) ? 0 : levels[key];
    for (const track of playing)
      if (!active(track.group) || (track.group === 'voice' && language() !== lastLanguage)) stop(track);
    lastLanguage = language();
    for (const [group, file] of Object.entries(loops))
      if (active(group) && ![...playing].some((track) => track.group === group)) play(group, file, 1, true);
  }
  function unlock() {
    if (!enabled || document.hidden) return;
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) {
      for (const video of videos) nativeVolume.add(video);
      return;
    }
    const first = !context;
    if (first) {
      try { context = new Audio(); } catch { return; }
      for (const key of Object.keys(levels)) {
        gains[key] = context.createGain();
        gains[key].connect(key === 'master' ? context.destination : gains.master);
      }
      // Native video volume is read-only on some iPhones. Route same-origin
      // videos through the same gain graph as the guide and environmental sound.
      for (const video of videos) {
        try { context.createMediaElementSource(video).connect(gains.film); }
        catch { nativeVolume.add(video); }
      }
    }
    if (context.state !== 'running') context.resume().catch(() => {});
    if (first || context.state !== 'running') {
      // Start a one-frame silent buffer inside the gesture, before any async loading.
      const prime = context.createBufferSource();
      prime.buffer = context.createBuffer(1, 1, context.sampleRate);
      prime.connect(context.destination);
      prime.start();
      syncAudio();
    }
  }
  function setEnabled(value) {
    enabled = !!value;
    if (enabled) unlock();
    syncAudio();
    changed();
  }
  function setVolume(key, value) {
    if (!Object.hasOwn(levels, key) || !Number.isFinite(value)) return;
    levels[key] = clamp(value);
    if (Object.hasOwn(previous, key) && levels[key]) previous[key] = levels[key];
    syncAudio();
    changed();
  }
  function setHall(number) {
    const next = number === 1 || number === 2 ? number : 0;
    if (currentHall === next) return;
    currentHall = next;
    // Music and Miso can follow the visitor outdoors. The crowd, UI clicks
    // and place-specific greetings belong to the hall the visitor just left.
    for (const track of playing) if (track.indoor) stop(track);
    syncAudio();
  }
  function fx(name, volume = 0.5) {
    return play('effects', name + (name === 'Click' ? '.mp3' : '.wav'), volume);
  }
  function voice(name, site) {
    const lang = language();
    const arrival = site && (name === 'Arrived' || name === 'Welcome');
    const company = arrival && companyRecording(site, lang);
    return play('voice', company || lang + '_' + (arrival ? 'Arrived' : name) + '.wav');
  }

  // A restored preference still needs a fresh trusted gesture on iOS.
  for (const type of ['pointerup', 'touchend', 'keydown', 'click'])
    document.addEventListener(type, unlock, { capture: true, passive: true });
  document.addEventListener('click', (event) => {
    const button = event.target.closest?.('button');
    if (!button || button.disabled || button.id === 'sound' || performance.now() - lastClick < 80) return;
    lastClick = performance.now();
    fx('Click');
  }, true);
  function unmute(video) {
    if (!filmMuted()) return;
    // An explicit video unmute is itself a user choice. Restore only the
    // silent channels needed to hear it, preserving any other slider levels.
    mutedByMixer.delete(video);
    levels.master ||= previous.master;
    levels.film ||= previous.film;
    setEnabled(true);
  }
  for (const video of videos) {
    video.addEventListener('emptied', () => mutedByMixer.delete(video));
    video.addEventListener('volumechange', () => {
      if (!video.muted) unmute(video);
    });
  }
  // Capture the kiosk control's explicit unmute while the gesture is active.
  document.getElementById('videoAudio').addEventListener('click', () => {
    if (kiosk.muted) unmute(kiosk);
  }, true);
  document.addEventListener('visibilitychange', syncAudio);

  return {
    get enabled() { return enabled; },
    levels, setVolume, setEnabled, setHall, unlock, fx, voice, syncAudio,
    toggle: () => setEnabled(!enabled),
    onChange(update) { listeners.add(update); return () => listeners.delete(update); },
    step() {
      foot = (foot % 6) + 1;
      return play('footsteps', 'FootstepImpact' + (foot === 1 ? '' : foot) + '.wav');
    },
    company: (site) => voice('Arrived', site),
    hall: (n) => currentHall && currentHall === n && play('voice', language() + '_Hall' + n + '.mp3'),
  };
}
