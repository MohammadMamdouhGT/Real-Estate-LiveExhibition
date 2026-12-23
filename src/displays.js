import * as T from '../vendor/three.module.js';
import { asset } from './asset.js';
import { ensurePhotos, projectsFor } from './projects.js';
import { isCompact } from './quality.js';

const $ = (id) => document.getElementById(id);
const wrap = (i, n) => (n ? ((i % n) + n) % n : 0);
const slot = (s) => (typeof s === 'number' ? s : s.i);

async function image(path) {
  if (!path) return null;
  try {
    const pic = new Image();
    pic.src = asset(path);
    await pic.decode();
    return pic.naturalWidth && pic.naturalHeight ? pic : null;
  } catch {
    return null;
  }
}
function texture(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  if (paint) paint(c.getContext('2d'));
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
function screenTexture(w, h, small) {
  if (!small) return texture(w, h);
  const map = texture(w / 2, Math.round(h / 2));
  map.image.getContext('2d').scale(map.image.width / w, map.image.height / h);
  return map;
}
function cover(g, pic, w, h) {
  const k = Math.max(w / pic.naturalWidth, h / pic.naturalHeight);
  const u = pic.naturalWidth * k,
    v = pic.naturalHeight * k;
  g.drawImage(pic, (w - u) / 2, (h - v) / 2, u, v);
}

export async function createDisplays(scene, sites, targets, tr, syncAudio) {
  const compact = isCompact();
  const screens = [];
  const slides = sites.map(() => ({ anchor: 0, walls: [] }));
  const v = $('kioskVideo');
  v.muted = true;
  v.loop = true;
  let current = null,
    videoTexture = null,
    language = tr('en', 'ar');

  // Keep text, arrows and play symbols in the same coordinates at both resolutions.
  function paint(d, pic = null) {
    const { site, target, map, page, w, h } = d;
    const g = map.image.getContext('2d');
    const rtl = tr(false, true);
    const company = tr(site.name, site.ar || site.name);
    const kiosk = target.kioskScreen;
    const film = site.profile?.kiosk;
    const projects = projectsFor(site);
    const p = projects[page];
    const canPlay = kiosk && film?.video;
    const band = Math.min(70, h * 0.215);
    g.direction = rtl ? 'rtl' : 'ltr';
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.fillStyle = '#102b3d';
    g.fillRect(0, 0, w, h);
    if (pic) cover(g, pic, w, h);
    else {
      g.fillStyle = 'white';
      g.font = '650 ' + Math.round(w * 0.051) + 'px Manrope,Tahoma';
      g.fillText(company, w / 2, h * (canPlay ? 0.21 : 0.53), w * 0.78);
      g.fillStyle = '#e4c287';
      g.font = '500 ' + Math.round(w * 0.034) + 'px Manrope,Tahoma';
      if (!canPlay && !p) g.fillText(tr('No projects available', 'لا توجد مشروعات متاحة'), w / 2, h * 0.72);
      else if (kiosk && !canPlay) g.fillText(tr('Browse projects', 'تصفح المشروعات'), w / 2, h * 0.72);
    }
    if (kiosk) {
      if (canPlay) {
        g.fillStyle = '#071a2ad9';
        g.beginPath();
        g.arc(w / 2, h / 2, h * 0.16, 0, 2 * Math.PI);
        g.fill();
        g.fillStyle = 'white';
        g.beginPath();
        g.moveTo(w * 0.48, h * 0.43);
        g.lineTo(w * 0.54, h * 0.5);
        g.lineTo(w * 0.48, h * 0.57);
        g.fill();
        if (film.fallback) {
          g.fillStyle = '#081b2ad9';
          g.fillRect(0, h * 0.8, w, h * 0.2);
          g.fillStyle = '#f8d6a1';
          g.font = '600 20px Manrope,Tahoma';
          g.fillText(tr('Exhibition film', 'فيلم المعرض'), w / 2, h * 0.9);
        }
      }
    } else if (p) {
      g.fillStyle = 'rgba(8,25,41,.92)';
      g.fillRect(0, 0, w, band);
      g.fillStyle = '#dab470';
      g.fillRect(0, band - 3, w, 3);
      g.textAlign = 'start';
      g.fillStyle = 'white';
      g.font = '650 ' + Math.round(band * 0.43) + 'px Manrope,Tahoma';
      const title = [tr(p.name, p.ar || p.name), tr(p.place, p.placeAr || p.place)]
        .filter(Boolean)
        .join('   ·   ');
      g.fillText(title || company, rtl ? w - 24 : 24, band / 2, w * 0.66);
      g.font = '700 ' + Math.round(band * 0.37) + 'px Manrope,Tahoma';
      g.fillStyle = '#f8d6a1';
      g.textAlign = 'end';
      const counter = tr('Projects', 'المشروعات') + '   ' + (page + 1) + ' / ' + projects.length;
      g.fillText(counter, rtl ? 24 : w - 24, band / 2, w * 0.25);
      if (projects.length > 1 || p.photos?.length > 1) {
        for (const side of [-1, 1]) {
          const x = w / 2 + side * (w / 2 - 31),
            y = (band + h) / 2;
          g.fillStyle = 'rgba(9,26,42,.67)';
          g.beginPath();
          g.arc(x, y, 20, 0, 2 * Math.PI);
          g.fill();
          g.strokeStyle = 'white';
          g.lineWidth = 3;
          g.beginPath();
          g.moveTo(x - 4 * side, y - 8);
          g.lineTo(x + 4 * side, y);
          g.lineTo(x - 4 * side, y + 8);
          g.stroke();
        }
      }
    }
    map.needsUpdate = true;
  }

  // Defer API calls until visitors approach. Replace queued selections in-place
  // and ignore late responses when someone swipes to a different photograph.
  const queue = new Map();
  let loading = 0;
  async function artwork(d, revision) {
    if (d.target.kioskScreen) return image(d.site.profile?.kiosk?.cover);
    const p = projectsFor(d.site)[d.page];
    if (!p) return null;
    if (p.extra) {
      try {
        await ensurePhotos(p);
      } catch {
        // The original project cover can still be used without the full gallery.
      }
    }
    if (d.revision !== revision) return null;
    d.photo = wrap(d.photo, p.photos?.length);
    const path = p.photos?.[d.photo] || p.cover;
    const pic = await image(path);
    if (!pic && d.revision === revision && path !== p.cover) return image(p.cover);
    return pic;
  }
  function pump() {
    while (loading < 5 && queue.size) {
      const [d, revision] = queue.entries().next().value;
      queue.delete(d);
      loading++;
      artwork(d, revision)
        .then((pic) => {
          if (d.revision === revision) paint(d, pic);
        })
        .finally(() => {
          if (d.revision === revision) d.ready = true;
          loading--;
          pump();
        });
    }
  }
  function request(d) {
    if (d.requested) return;
    d.requested = true;
    queue.set(d, d.revision);
    pump();
  }
  // Keep a single poster per screen. Preserve the current frame while the
  // close-up artwork decodes and leave an active video texture untouched.
  function resizePoster(d, small) {
    const old = d.map;
    d.map = screenTexture(d.w, d.h, small);
    d.map.image.getContext('2d').drawImage(old.image, 0, 0, d.w, d.h);
    if (d.mesh.material.map === old) d.mesh.material.map = d.map;
    old.dispose();
    old.image.width = old.image.height = 0;
    if (!small && d.ready) d.requested = d.ready = false;
  }
  function select(d, page, photo = 0, fetchNow = true) {
    d.seconds = 0;
    const index = wrap(page, projectsFor(d.site).length);
    if (d.page === index && d.photo === photo && d.language === language && d.requested) return;
    d.language = language;
    d.page = index;
    d.photo = photo;
    d.revision++;
    d.ready = d.requested = false;
    queue.delete(d);
    paint(d);
    if (fetchNow) request(d);
  }
  function advance(d) {
    const projects = projectsFor(d.site);
    const p = projects[d.page];
    d.seconds = 0;
    if (!p) return;
    if (d.photo + 1 < p.photos?.length) select(d, d.page, d.photo + 1);
    else if (projects.length > 1 || d.photo) select(d, d.page + 1);
  }
  const symbols = [false, true].map((replay) =>
    texture(180, 180, (g) => {
      g.fillStyle = '#0a1e30d9';
      g.beginPath();
      g.arc(90, 90, 85, 0, 2 * Math.PI);
      g.fill();
      g.fillStyle = 'white';
      g.beginPath();
      if (replay) {
        g.strokeStyle = 'white';
        g.lineWidth = 9;
        g.arc(90, 90, 38, -0.74 * Math.PI, 0.9 * Math.PI);
        g.stroke();
        g.beginPath();
        g.moveTo(49, 75);
        g.lineTo(57, 38);
        g.lineTo(85, 65);
      } else {
        g.moveTo(69, 55);
        g.lineTo(126, 90);
        g.lineTo(69, 125);
      }
      g.fill();
    }),
  );
  const symbol = new T.Mesh(
    new T.PlaneGeometry(0.193, 0.193),
    new T.MeshBasicMaterial({ map: symbols[0], toneMapped: false, transparent: true, depthWrite: false }),
  );
  symbol.visible = false;
  scene.add(symbol);
  const englishButton = await image('start-exploring.png');
  const buttons = new Map();
  function actionTexture() {
    const title = tr('START EXPLORING', 'ابدأ الاستكشاف');
    if (buttons.has(title)) return buttons.get(title);
    buttons.set(
      title,
      texture(1006, 178, (g) => {
        const rtl = tr(false, true);
        g.beginPath();
        g.roundRect(0, 0, 1006, 178, 89);
        g.clip();
        if (englishButton && !rtl) {
          g.drawImage(englishButton, -9, -9);
          return;
        }
        const red = g.createLinearGradient(0, 0, 0, 178);
        red.addColorStop(0, '#ff7266');
        red.addColorStop(0.5, '#f00');
        red.addColorStop(1, '#c00000');
        g.fillStyle = red;
        g.fillRect(0, 0, 1006, 178);
        g.fillStyle = '#fff';
        g.direction = rtl ? 'rtl' : 'ltr';
        g.font = '800 64px Manrope,Tahoma';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(title, rtl ? 567 : 439, 90, 610);
        g.translate(rtl ? 184 : 822, 89);
        if (rtl) g.scale(-1, 1);
        g.beginPath();
        g.arc(0, 0, 49, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#cd0b0b';
        g.lineWidth = 8;
        g.beginPath();
        g.moveTo(-20, 0);
        g.lineTo(15, 0);
        g.moveTo(0, -16);
        g.lineTo(16, 0);
        g.lineTo(0, 16);
        g.stroke();
      }),
    );
    return buttons.get(title);
  }
  function plane(t, tex) {
    const screen = new T.Mesh(
      new T.PlaneGeometry(t.width, t.height),
      new T.MeshBasicMaterial({ map: tex, toneMapped: false }),
    );
    screen.position.set(t.x, t.y, t.z);
    screen.rotation.set(t.pitch || 0, t.yaw, 0, 'YXZ');
    screen.name = t.kioskScreen ? 'Kiosk cinema' : 'Project display';
    scene.add(screen);
    return screen;
  }
  for (const site of sites) {
    const state = slides[site.i];
    for (const target of targets[site.i]) {
      if (target.startExploring) {
        const button = plane(target, actionTexture());
        button.name = 'Start exploring';
        button.material.alphaTest = 0.5;
        button.visible = !site.empty;
        state.button = button;
        continue;
      }
      if (target.kind !== 'screen') continue;
      const w = target.kioskScreen ? 512 : 768,
        h = Math.round((w * target.height) / target.width);
      const map = screenTexture(w, h, compact);
      const d = { site, target, w, h, map, mesh: plane(target, map), revision: 0 };
      if (target.kioskScreen) state.kiosk = d;
      else state.walls.push(d);
      select(d, target.offset || 0, 0, false);
      screens.push(d);
    }
  }

  // Wall clocks run independently so a panel with more photos can finish its
  // gallery. The selected physical wall is the reference for portfolio actions.
  function selected(s) {
    const state = slides[slot(s)];
    return state.walls[state.anchor];
  }
  function change(s, index, photoIndex = 0) {
    const state = slides[slot(s)];
    state.walls.forEach((d, j) => {
      select(d, index + j - state.anchor, j === state.anchor ? photoIndex : 0);
    });
  }
  function focusWall(s, offset = 0, keepCurrent = false) {
    const state = slides[slot(s)];
    const old = selected(s);
    state.anchor = wrap(offset, state.walls.length);
    if (keepCurrent && old) change(s, old.page, old.photo);
  }
  function step(s, direction, offset) {
    if (offset != null) focusWall(s, offset);
    const d = selected(s);
    if (!d) return;
    const projects = projectsFor(d.site);
    if (!projects.length) return;
    const next = d.photo + direction;
    if (next >= 0 && next < projects[d.page].photos.length) change(s, d.page, next);
    else {
      const page = wrap(d.page + direction, projects.length);
      change(s, page, direction < 0 ? Math.max(0, projects[page].photos.length - 1) : 0);
    }
  }
  function format(t) {
    const n = Math.max(0, Math.floor(t || 0));
    return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
  }
  function controls() {
    symbol.visible = !!current && !!videoTexture && (v.ended || v.paused);
    if (symbol.visible) {
      symbol.material.map = symbols[v.ended ? 1 : 0];
      symbol.position.copy(current.mesh.position);
      symbol.position.x += 0.03 * current.site.nx;
      symbol.position.z += 0.03 * current.site.nz;
      symbol.rotation.copy(current.mesh.rotation);
    }
    const t = current?.failed
      ? tr('Retry', 'إعادة المحاولة')
      : v.ended
        ? tr('Replay', 'إعادة')
        : v.paused
          ? tr('Play', 'تشغيل')
          : tr('Pause', 'إيقاف مؤقت');
    $('videoToggle').textContent = t;
    $('videoAudio').title = v.muted ? tr('Unmute', 'تشغيل الصوت') : tr('Mute', 'كتم الصوت');
    $('videoAudio')
      .querySelector('use')
      .setAttribute('href', v.muted ? '#muted' : '#music');
    const duration = Number.isFinite(v.duration) ? v.duration : 0;
    $('videoSeek').disabled = !duration || current?.failed;
    $('videoSeek').max = duration || 1;
    $('videoSeek').value = v.currentTime;
    $('videoTime').textContent = format(v.currentTime) + ' / ' + format(duration);
    $('videoExpand').title = tr('Full screen', 'ملء الشاشة');
    $('videoSeek').setAttribute('aria-label', tr('Seek', 'تقديم أو تأخير'));
  }
  function restorePoster() {
    current.mesh.material.map = current.map;
    current.mesh.material.needsUpdate = true;
    videoTexture?.dispose();
    videoTexture = null;
  }
  function stop() {
    if (!current) return;
    slides[current.site.i].button.visible = !current.site.empty;
    restorePoster();
    current = null;
    v.pause();
    v.removeAttribute('src');
    v.removeAttribute('poster');
    v.load();
    symbol.visible = false;
    $('player').hidden = true;
    $('player').classList.remove('large');
    if (document.fullscreenElement === $('player')) document.exitFullscreen().catch(() => {});
    syncAudio();
  }
  function failed() {
    if (!current) return;
    restorePoster();
    current.failed = true;
    controls();
    syncAudio();
  }
  function toggle() {
    if (!current) return;
    if (current.failed) {
      const i = current.site.i;
      stop();
      play(i);
      return;
    }
    if (v.paused || v.ended) {
      if (v.ended) v.currentTime = 0;
      const active = current;
      v.play().catch((err) => {
        if (current === active && err.name !== 'AbortError') failed();
      });
    } else v.pause();
  }
  function play(s) {
    const next = slides[slot(s)].kiosk;
    const film = next?.site.profile?.kiosk;
    if (!film?.video) return false;
    if (current !== next) {
      stop();
      current = next;
      // The close-up uses one accessible HTML control over this exact spot.
      slides[current.site.i].button.visible = false;
      current.failed = false;
      request(next);
      v.muted = true;
      $('player').hidden = false;
      if (film.cover) v.poster = asset(film.cover);
      v.src = asset(film.video);
    }
    toggle();
    controls();
    return true;
  }
  // Keep the poster until the new source has a frame. Recreate the texture on
  // source changes because the next film may have a different resolution.
  v.addEventListener('loadeddata', () => {
    if (!current || current.failed || v.readyState < 2 || videoTexture) return;
    videoTexture = new T.VideoTexture(v);
    videoTexture.colorSpace = T.SRGBColorSpace;
    current.mesh.material.map = videoTexture;
    current.mesh.material.needsUpdate = true;
    controls();
  });
  v.addEventListener('error', () => {
    if (v.error) failed();
  });
  function expand() {
    const large = $('player').classList.toggle('large');
    if (large && !document.fullscreenElement)
      $('player')
        .requestFullscreen?.()
        .catch(() => {});
    if (!large && document.fullscreenElement === $('player')) document.exitFullscreen().catch(() => {});
  }
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) $('player').classList.remove('large');
  });
  v.onclick = toggle;
  $('videoToggle').onclick = toggle;
  $('videoExpand').onclick = expand;
  $('videoAudio').onclick = () => {
    v.muted = !v.muted;
    controls();
  };
  v.addEventListener('volumechange', () => {
    if (current) controls();
  });
  $('videoSeek').oninput = () => {
    v.currentTime = Number($('videoSeek').value);
  };
  $('videoClose').onclick = stop;
  for (const name of ['play', 'pause', 'ended', 'loadedmetadata', 'timeupdate'])
    v.addEventListener(name, () => {
      if (name !== 'timeupdate') syncAudio();
      if (current) controls();
    });
  const forward = new T.Vector3(),
    delta = new T.Vector3();
  return {
    stop,
    play,
    change,
    step,
    toggle,
    expand,
    focusWall,
    get buttonArtwork() {
      return actionTexture().image;
    },
    get playing() {
      return current?.site.i ?? -1;
    },
    page: (s) => selected(s)?.page ?? 0,
    photo: (s) => selected(s)?.photo ?? 0,
    update(dt, camera, hold) {
      if (language !== tr('en', 'ar')) {
        language = tr('en', 'ar');
        controls();
        for (const state of slides) state.button.material.map = actionTexture();
        for (const d of screens) select(d, d.page, d.photo, d === current);
      }
      if (current && current.mesh.position.distanceToSquared(camera.position) > 18 * 18) stop();
      camera.getWorldDirection(forward);
      for (const d of screens) {
        delta.subVectors(d.mesh.position, camera.position);
        const dist = delta.length();
        // Separate thresholds avoid reallocating on every step at the boundary.
        if (compact && dist > 12 && d.map.image.width === d.w) resizePoster(d, true);
        if (dist > 28 || forward.dot(delta) < dist * 0.4 || delta.x * d.site.nx + delta.z * d.site.nz > 0)
          continue;
        if (compact && dist < 8 && d.map.image.width < d.w) resizePoster(d, false);
        request(d);
        if (d.target.kioskScreen || !d.ready || hold === d.site.i || dist > 16) continue;
        if ((d.seconds += dt) >= 8) advance(d);
      }
    },
  };
}
