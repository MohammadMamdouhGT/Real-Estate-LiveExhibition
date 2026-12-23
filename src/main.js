import { createPlayer } from './player.js';
import { chooser } from './chooser.js';
import { followCamera } from './followCamera.js';
import { loadKiosks } from './fittings.js';
import { addBoothDetails } from './boothDetails.js';
import * as T from '../vendor/three.module.js';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';
import { connect } from './live.js';
import { asset, logoFor } from './asset.js';
import { createDistrict, flight } from './district.js';
import { loadPavilions } from './pavilions.js';
import { createGuests } from './guests.js';
import { buildHall } from './hall.js';
import { guests } from './crowd.js';
import { sites } from './sites.js';
import { rooms, boothAt, ground, canEnter, path as walkPath } from './walk.js';
import { createHotspots } from './hotspots.js';
import { createDisplays } from './displays.js';
import { portfolio } from './portfolio.js';
import { directory, drawPlan } from './directory.js';
import { loadDesigns } from './designs.js';
import { makeMiso } from './miso.js';
import { lighting } from './lighting.js';
import { createLoading } from './loading.js';
const $ = (id) => document.getElementById(id),
  body = document.body;
const clamp = T.MathUtils.clamp,
  lerp = T.MathUtils.lerp;
const sync = (name, on) => body.classList.toggle(name, on);
const tr = (en, ar) => (arabic ? ar : en);
let arabic = sessionStorage.getItem('lang') === 'ar',
  audible = false;
const music = new Audio(asset('Halls.wav')),
  people = new Audio(asset('ExhibitionCrowd.wav'));
music.loop = people.loop = true;
music.volume = 0.22;
people.volume = 0.18;
let played = [];
function fx(name, volume = 0.5) {
  if (!audible) return;
  const a = new Audio(asset(name + '.wav'));
  a.volume = volume;
  a.play().catch(() => {});
  played = played.filter((x) => !x.ended);
  played.push(a);
}
const voice = (name) => fx((arabic ? 'ar' : 'en') + '_' + name, 0.76);
function syncAudio() {
  const active = audible && !document.hidden && !$('cinema').open && $('kioskVideo').paused;
  for (const a of [music, people])
    if (active) a.play().catch(() => {});
    else a.pause();
  if (!active) for (const a of played) a.pause();
  $('sound')
    .querySelector('use')
    .setAttribute('href', audible ? '#music' : '#muted');
}
const loading = createLoading(tr);
// Let the browser paint between CPU-heavy scene construction steps.
const paint = () => document.hidden ? Promise.resolve() :
  new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
async function main() {
  loading.report(2, tr('Opening the directory…', 'جارٍ فتح دليل المعرض…'));
  const showConnection = await connect(tr);
  loading.report(6, tr('Preparing the skyline…', 'جارٍ تجهيز أفق المدينة…'));
  await paint();
  const occupied = sites.filter((s) => !s.empty);
  const available = occupied.length ? occupied : sites;
  function nextSlot(from, dir = 1) {
    return (
      dir === 1
        ? available.find((s) => s.i > from) || available[0]
        : available.findLast((s) => s.i < from) || available.at(-1)
    ).i;
  }
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  const canvas = renderer.domElement;
  $('stage').append(canvas);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(68, 1, 0.07, 3600);
  scene.fog = new T.FogExp2(0xe6a992, 0.00064);
  const pm = new T.PMREMGenerator(renderer),
    env = new RoomEnvironment();
  const map = pm.fromScene(env, 0.04);
  scene.environment = map.texture;
  scene.environmentIntensity = 0.44;
  pm.dispose();
  env.dispose();
  const sun = new T.DirectionalLight(0xffe3bb, 1.7);
  sun.position.set(-67, 166, -116);
  scene.add(sun, new T.HemisphereLight(0xfff0de, 0xa9a5b4, 1.15));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  sun.castShadow = true;
  sun.shadow.mapSize.set(3072, 3072);
  Object.assign(sun.shadow.camera, { left: -114, right: 114, top: 112, bottom: -112, near: 20, far: 325 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.026;
  sun.shadow.bias = -0.0002;
  sun.target.position.set(0, 0, -72);
  scene.add(sun.target);
  const outside = createDistrict(scene, renderer);
  await document.fonts.load('600 18px Manrope');
  const progress = loading.models();
  await paint();
  async function track(name, task) {
    const result = await task;
    progress(name);
    return result;
  }
  const [pavilions, designs, animateGuests, miso, kiosks, player] = await Promise.all([
    loadPavilions((fraction) => progress('pavilions', fraction)),
    track('designs', loadDesigns()),
    createGuests(scene, guests, (fraction) => progress('visitors', fraction)),
    track('guide', makeMiso(scene)),
    track('kiosks', loadKiosks()),
    track('player', createPlayer(scene)),
  ]);
  loading.report(82, tr('Setting up both halls…', 'جارٍ تجهيز القاعتين…'));
  await paint();
  const models = [...pavilions.slice(0, 5), ...designs, pavilions[5]];
  for (const m of models)
    m.root.traverse((n) => {
      if (n.isMesh) n.castShadow = !n.material.transparent;
    });
  const hall = buildHall(scene, models, kiosks);
  const updateDetails = addBoothDetails(scene, sites, tr);
  const followBody = followCamera(player);
  let character = 'solo',
    firstSelection = true;
  renderer.shadowMap.needsUpdate = true;
  const attendees = scene.children.filter((obj) => obj.name.startsWith('Visitor '));
  const renderView = lighting(renderer, scene, camera);
  const home = { x: -16.24, y: 1.69, z: -6.7, yaw: -0.128, pitch: 0.079 };
  const deck = { x: 0, y: 1.8, z: -169.8, yaw: -0.121, pitch: 0.29 };
  const gate = { x: 0, y: 1.65, z: 22, yaw: 0, pitch: 0.061 };
  function startingView(hall) {
    const assigned = occupied.filter((s) => s.hall === hall);
    if (assigned.length && assigned.length < 7) return assigned[0].view;
    return hall === 1 ? home : { ...home, x: 16.8, z: home.z - 84, yaw: 0.027 };
  }
  const p = { ...startingView(1) };
  let desiredZoom = 1,
    route = [],
    mode = 'walk',
    focus = -1,
    motion = null,
    autoIndex = -1,
    wait = 0,
    guide = -1,
    leading = false,
    flightTime = 0;
  let drag = null,
    clock = 0,
    prev = 0,
    frameNo = 0,
    mutedTip = false,
    joystick = [0, 0],
    step = 0,
    speechAt = 0;
  const held = new Set();
  const aim = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const currentName = (s) => (arabic ? s.ar : s.name);
  function size() {
    const aspect = innerWidth / innerHeight;
    camera.aspect = aspect;
    camera.fov =
      mode === 'focus'
        ? clamp((2 * Math.atan(0.86 / aspect) * 180) / Math.PI, 62, 116)
        : aspect < 0.8
          ? 85
          : 68;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(1.65, devicePixelRatio, Math.sqrt(2050000 / (innerWidth * innerHeight))));
    renderer.setSize(innerWidth, innerHeight, false);
  }
  addEventListener('resize', size);
  size();
  function say(s, d = 2.2) {
    $('guide').textContent = s;
    speechAt = clock + d;
  }
  function quiet() {
    mutedTip = true;
    $('tip').style.opacity = 0;
  }
  function localize() {
    document.documentElement.lang = arabic ? 'ar' : 'en';
    document.documentElement.dir = arabic ? 'rtl' : 'ltr';
    $('character').title = tr('Choose character (C)', 'اختيار الشخصية (C)');
    $('character').setAttribute('aria-label', $('character').title);
    $('character').querySelector('span').textContent = tr('Character', 'الشخصية');
    $('lang').textContent = tr('عربي', 'EN');
    for (const [id, en, ar] of [
      ['browse', 'Directory', 'الدليل'],
      ['insideBrowse', 'Directory', 'الدليل'],
      [
        'tour',
        autoIndex === -1 ? 'Guided tour' : 'End tour',
        autoIndex === -1 ? 'جولة إرشادية' : 'إنهاء الجولة',
      ],
      ['deck', 'Skyline', 'الإطلالة'],
      ['fly', 'Flyover', 'جولة جوية'],
      ['enter', 'Enter booth', 'دخول الجناح'],
      ['viewProjects', 'Projects', 'المشروعات'],
      ['movie', 'Film', 'الفيلم'],
      ['return', 'Back', 'رجوع'],
    ]) {
      const el = $(id),
        t = tr(en, ar);
      el.title = t;
      el.setAttribute('aria-label', t);
      el.querySelector('span').textContent = t;
    }
    $('tip').textContent = !occupied.length
      ? tr(
          'No companies were returned   ·   Both halls are open to explore',
          'لا توجد شركات حاليًا   ·   يمكنك استكشاف القاعتين',
        )
      : tr(
          'WASD to walk inside   ·   Drag to look   ·   Select a booth',
          'ادخل أي جناح واختر شاشة أو مجسّمًا',
        );
    $('skip').textContent = tr('Skip flight', 'تخطي الجولة');
    $('videoProjects').textContent = tr('Start exploring', 'ابدأ الاستكشاف');
    $('listTitle').textContent = tr('Exhibition directory', 'دليل المعرض');
    showConnection();
    $('one').textContent = tr('Hall 1', 'القاعة ١');
    $('two').textContent = tr('Hall 2', 'القاعة ٢');
    $('stopGuide').hidden = guide < 0;
    if (guide >= 0)
      $('stopGuide').textContent =
        (guided ? tr('Following Miso   ·   ', 'اتبع ميسو   ·   ') : tr('Walking   ·   ', 'المشي   ·   ')) +
        sites[guide].number +
        '   ' +
        currentName(sites[guide]) +
        tr('    ·    Stop  ×', '   ·   إيقاف ×');
    $('query').placeholder = tr('Search companies, projects or booths', 'ابحث عن شركة أو مشروع أو جناح');

    $('miso').querySelector('span').textContent = tr('Miso', 'ميسو');
    $('full').title = tr('Full screen', 'ملء الشاشة');
    $('sound').title = tr('Sound', 'الصوت');
    if (mode === 'focus') {
      const s = sites[focus];
      $('title').textContent = currentName(s);
      $('movie').hidden = $('viewProjects').hidden = s.empty;
      $('movie').querySelector('span').textContent = s.profile?.kiosk.fallback
        ? tr('Intro', 'المقدمة')
        : tr('Film', 'الفيلم');
      $('count').textContent = tr(
        'HALL ' + s.hall + '   /   BOOTH ' + s.number + ' OF 38',
        'القاعة ' + s.hall + '   /   الجناح ' + s.number + ' من 38',
      );
      $('return').querySelector('span').textContent =
        autoIndex >= 0 ? tr('End tour', 'إنهاء الجولة') : tr('Back', 'رجوع');
    }
  }
  function refresh() {
    sync('film', mode === 'flight');
    sync('focus', mode === 'focus');
    $('detail').hidden = mode !== 'focus';
    $('miso').classList.toggle('on', leading);
    localize();
    size();
  }
  function end() {
    displays.stop();
    desiredZoom = camera.zoom = 1;
    stopRoute();
    held.clear();
    motion = null;
    mode = 'walk';
    focus = autoIndex = guide = -1;
    wait = 0;
    $('guide').textContent = '';
    refresh();
  }
  function go(to, duration, after) {
    motion = { from: { ...p }, to, duration, k: 0, after };
    held.clear();
    quiet();
  }
  function changeHall(hall) {
    end();
    Object.assign(p, startingView(hall));
    drawMap();
  }
  function reset() {
    changeHall(1);
  }
  function select(i, tour = false) {
    if ($('directory').open) $('directory').close();
    desiredZoom = camera.zoom = 1;
    displays.stop();
    const s = sites[i],
      target = s.view;
    stopRoute();
    focus = i;
    mode = 'focus';
    autoIndex = tour ? i : -1;
    wait = 0;
    $('guide').textContent = '';
    // A cut keeps distant or inter-hall transfers clear of intervening structures.
    // Only dolly to the final position if the entire move is unobstructed.
    const d = Math.hypot(p.x - target.x, p.z - target.z);
    const jump = d > 3 || boothAt(p, 0.24) >= 0 || walkPath(p, target).length !== 2;
    if (jump) Object.assign(p, { ...target, y: target.y + 0.19, pitch: target.pitch - 0.036 });
    // A slow, short camera move for the automated tour. Every take stays
    // within the tested aisle and looks at the centre of the pavilion.
    const drift = s.n === 1 || s.n === 4 || s.n === 16 ? 0 : (s.i % 2 === 0 ? 1 : -1) * 0.91;
    const take = {
      ...target,
      x: target.x + s.nz * drift - s.nx * 0.53,
      z: target.z - s.nx * drift - s.nz * 0.53,
      y: 1.63,
      pitch: target.pitch + 0.018,
    };
    take.yaw = Math.atan2(s.rect.x - take.x, take.z - s.rect.z);
    if (tour && walkPath(target, take).length === 2) {
      Object.assign(p, target);
      go(take, 5.85, () => {
        wait = 0.63;
      });
    } else
      go(target, 0.68, () => {
        wait = 5.8;
      });
    refresh();
  }
  function stopFocus() {
    end();
    go({ ...p, y: 1.69, pitch: 0.044 }, 0.44);
  }
  function toDeck() {
    end();
    Object.assign(p, { x: 0, y: 1.68, z: -152.8, yaw: 0, pitch: 0.035 });
    go(deck, 3.2, () =>
      say(tr('Downtown Dubai   ·   Select a hall to return', 'وسط دبي   ·   اختر قاعة للعودة'), 3),
    );
  }
  function beginFlight() {
    end();
    mode = 'flight';
    flightTime = 0;
    quiet();
    refresh();
    fx('ExhibitionFlyover', 0.55);
  }
  function land() {
    end();
    Object.assign(p, gate);
    say(tr('Gate 1    ·    Enter the exhibition', 'البوابة ١    ·    ادخل المعرض'));
    go({ x: 0, y: 1.69, z: 6, yaw: 0, pitch: 0.066 }, 3.25, () => go({ ...home, x: 0, z: 1, yaw: 0 }, 1.37));
  }
  function tour() {
    if (autoIndex >= 0) stopFocus();
    else select(available[0].i, true);
  }
  let landing = null,
    guided = false,
    active = -1,
    lastStop = '';
  const hotspots = createHotspots(scene, sites);
  loading.report(90, tr('Preparing the project screens…', 'جارٍ تجهيز شاشات المشروعات…'));
  await paint();
  const displays = await createDisplays(scene, sites, hotspots.targets, tr, syncAudio);
  const story = portfolio({
    tr,
    models,
    environment: scene.environment,
    displays,
    currentName,
    showWall: (i) => visitSpot(i, 'screen'),
    film: playVideo,
  });
  function roomUI() {
    const i = mode === 'walk' && guide < 0 ? boothAt(p) : -1;
    if (i === active) return;
    active = i;
    sync('indoors', i >= 0);
    $('inside').hidden = i < 0;
    if (i < 0) return;
    const s = sites[i];
    logoFor($('boothLogo'), s);
    $('insideProjects').hidden = s.empty;
    $('insideNum').textContent = tr(
      'HALL ' + s.hall + '   /   BOOTH ' + s.number,
      'القاعة ' + s.hall + '   /   الجناح ' + s.number,
    );
    $('insideName').textContent = currentName(s);
    const close = lastStop === 'screen';
    for (const [id, label] of [
      ['insideProjects', tr('Projects', 'المشروعات')],
      ['insideModel', tr('3D model', 'المجسم')],
      ['closer', close ? tr('Model table', 'طاولة المجسم') : tr('Wall display', 'شاشة العرض')],
      ['leave', tr('Exit', 'خروج')],
    ]) {
      $(id).querySelector('span').textContent = label;
      $(id).title = label;
      $(id).setAttribute('aria-label', label);
    }
  }
  function openProjects(i, kind = 'projects', offset = 0) {
    if (i < 0) return;
    held.clear();
    displays.stop();
    if (guide >= 0) end();
    if (sites[i].empty && kind !== 'model') {
      say(tr('Booth ' + sites[i].number + ' is unassigned', 'الجناح ' + sites[i].number + ' غير محجوز'));
      return;
    }
    story.open(sites[i], kind, offset);
  }
  function stopRoute() {
    landing = null;
    guided = false;
    route = [];
    guide = -1;
    leading = false;
    $('stopGuide').hidden = true;
    $('miso').classList.remove('on');
  }
  function pose(q) {
    return { ...q, y: ground(q) + 1.68 };
  }
  function frameWall(i, q) {
    const s = sites[i],
      origin = new T.Vector3(q.x, q.y, q.z);
    const forward = new T.Vector3(Math.sin(q.yaw), Math.tan(q.pitch), -Math.cos(q.yaw)).normalize();
    let best = -Infinity,
      panel;
    for (const t of hotspots.targets[i]) {
      if (t.kind !== 'screen' || t.kioskScreen) continue;
      const vector = new T.Vector3(t.x, t.y, t.z).sub(origin);
      if (vector.x * s.nx + vector.z * s.nz >= 0) continue;
      const score = forward.dot(vector.normalize());
      if (score > best) {
        best = score;
        panel = t;
      }
    }
    if (!panel) return;
    // Preserve the visitor's chosen project on the display in front of
    // the stopping point, even when this booth has several offset screens.
    displays.focusWall(i, panel.offset, true);
    const view = new T.PerspectiveCamera(camera.fov, camera.aspect, 0.05, 150);
    view.position.copy(origin);
    view.lookAt(panel.x, panel.y, panel.z);
    view.updateMatrixWorld();
    let scale = 1;
    for (const side of [-0.5, 0.5])
      for (const dy of [-0.5, 0.5]) {
        const v = new T.Vector3(
          panel.x + s.nz * side * panel.width,
          panel.y + dy * panel.height,
          panel.z - s.nx * side * panel.width,
        ).project(view);
        scale = Math.max(scale, Math.abs(v.x) / 0.92, Math.abs(v.y) / 0.73);
      }
    desiredZoom = clamp(1 / scale, camera.aspect < 0.8 ? 0.4 : 0.47, 1);
    q.yaw = Math.atan2(panel.x - q.x, q.z - panel.z);
    q.pitch = Math.atan2(panel.y - q.y, Math.hypot(panel.x - q.x, panel.z - q.z));
  }
  function arrive() {
    const { i, kind, to } = landing;
    if (guided) voice('Arrived');
    stopRoute();
    lastStop = kind;
    active = -2;
    roomUI();
    const finalPose = pose(to);
    if (kind === 'screen') frameWall(i, finalPose);
    go(finalPose, 0.56, () => {
      if (kind === 'screen')
        say(
          tr('Swipe the display to browse  ·  Tap for details', 'اسحب على الشاشة للتصفح واضغط للتفاصيل'),
          3,
        );
      if (kind === 'entry')
        say(tr('Walk freely  ·  Select a screen or model', 'تجوّل واختر شاشة أو مجسّمًا'), 3);
    });
  }
  function visitSpot(i, kind = 'entry', misoGuide = false, quick = false) {
    if (i < 0) return;
    if ($('directory').open) $('directory').close();
    const r = rooms[i],
      s = sites[i];
    const to =
      kind === 'exit' ? s.view : kind === 'screen' ? r.spots[1] : kind === 'model' ? r.spots[0] : r.entry;
    end();
    quiet();
    if (quick || (!misoGuide && Math.hypot(p.x - to.x, p.z - to.z) > 23)) {
      Object.assign(p, pose(kind === 'entry' ? { ...r.entry, ...r.approach } : r.entry));
    }
    const trail = walkPath(p, to);
    if (trail.length === 0) {
      Object.assign(p, pose(to));
      lastStop = kind;
      active = -2;
      roomUI();
      return;
    }
    route = trail.slice(1);
    landing = { i, kind, to };
    guide = i;
    leading = guided = misoGuide;
    if (!route.length) {
      arrive();
      return;
    }
    if (guided) voice('Follow');
    refresh();
    roomUI();
    const first = route[0];
    const yaw = Math.atan2(first.x - p.x, p.z - first.z);
    go({ ...p, y: 1.68 + ground(p), yaw, pitch: -0.055 }, Math.max(0.16, Math.abs(aim(p.yaw, yaw)) * 0.32));
  }
  function guideTo(i) {
    visitSpot(i, 'entry', true);
  }
  function follow(dt) {
    let left = dt * (character !== 'solo' ? 2.44 : boothAt(p, 1.6) >= 0 ? 2.4 : guided ? 5.65 : 4.2);
    while (route.length) {
      const q = route[0],
        d = Math.hypot(q.x - p.x, q.z - p.z);
      if (left < d) {
        p.x += ((q.x - p.x) * left) / d;
        p.z += ((q.z - p.z) * left) / d;
        break;
      }
      p.x = q.x;
      p.z = q.z;
      left -= d;
      route.shift();
    }
    if (!route.length) {
      arrive();
      return;
    }
    const next = route[0],
      further = route[1] || next;
    const d = Math.hypot(next.x - p.x, next.z - p.z);
    const w = clamp((2.3 - d) / Math.max(0.001, Math.hypot(further.x - next.x, further.z - next.z)), 0, 1);
    const yaw = Math.atan2(lerp(next.x, further.x, w) - p.x, p.z - lerp(next.z, further.z, w));
    p.yaw += aim(p.yaw, yaw) * (1 - Math.exp(-dt * 7.4));
    p.y = lerp(p.y, ground(p) + 1.68 + Math.sin(clock * 8) * 0.016, 1 - Math.exp(-dt * 14));
  }
  const list = directory(tr, select, guideTo, currentName, (i) => visitSpot(i, 'entry', false, true));
  function openList(hall = 0) {
    displays.stop();
    held.clear();
    list(hall);
  }
  const video = $('filmVideo');
  function playVideo(project) {
    displays.stop();
    held.clear();
    if (!project && focus < 0) return;
    const film = project || sites[focus].profile?.kiosk;
    if (!film?.video) return;
    video.src = asset(film.video);
    if (film.cover) video.poster = asset(film.cover);
    $('filmLabel').textContent = project
      ? [tr(project.name, project.ar || project.name), tr(project.place, project.placeAr || project.place)]
          .filter(Boolean)
          .join('   ·   ')
      : film.fallback
        ? tr('Exhibition intro   ·   No company film supplied', 'مقدمة المعرض   ·   لا يوجد فيلم للشركة')
        : currentName(sites[focus]);
    video.onerror = () => {
      if (video.error) $('filmLabel').textContent = tr('This video is unavailable.', 'الفيديو غير متاح.');
    };
    $('cinema').showModal();
    syncAudio();
    video.play().catch(() => {});
  }
  $('cinema').onclose = () => {
    video.onerror = null;
    video.pause();
    video.removeAttribute('src');
    video.removeAttribute('poster');
    video.load();
    syncAudio();
    wait = 5.8;
  };
  for (const dlg of document.querySelectorAll('dialog')) {
    dlg.querySelector('.close').onclick = () => dlg.close();
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) {
        const q = dlg.getBoundingClientRect();
        if (e.clientX < q.left || e.clientX > q.right || e.clientY < q.top || e.clientY > q.bottom)
          dlg.close();
      }
    });
  }
  $('home').onclick = reset;
  $('fly').onclick = beginFlight;
  $('skip').onclick = land;
  $('tour').onclick = tour;
  $('deck').onclick = toDeck;
  $('status').onclick = () => openList();
  $('browse').onclick = () => openList();
  $('insideBrowse').onclick = () => openList();
  $('radar').onclick = () => openList(p.z < -72 ? 2 : 1);
  $('one').onclick = () => changeHall(1);
  $('two').onclick = () => changeHall(2);
  $('stopGuide').onclick = end;
  $('return').onclick = stopFocus;
  $('movie').onclick = () => playVideo();
  $('enter').onclick = () => visitSpot(focus);
  $('viewProjects').onclick = () => openProjects(focus);
  $('insideProjects').onclick = () => openProjects(active);
  $('videoProjects').onclick = () => openProjects(displays.playing);
  $('insideModel').onclick = () => openProjects(active, 'model');
  $('closer').onclick = () => visitSpot(active, lastStop === 'screen' ? 'model' : 'screen');
  $('leave').onclick = () => visitSpot(active, 'exit');
  $('nextBtn').onclick = () => select(nextSlot(focus), autoIndex >= 0);
  $('prev').onclick = () => select(nextSlot(focus, -1), autoIndex >= 0);
  function setArabic(value) {
    arabic = value;
    sessionStorage.setItem('lang', arabic ? 'ar' : 'en');
    active = -2;
    roomUI();
    $('guide').textContent = '';
    localize();
    drawMap();
    if (!mutedTip) $('tip').style.opacity = 1;
  }
  $('lang').onclick = () => setArabic(!arabic);
  const picker = chooser({
    player,
    tr,
    setArabic,
    onSelect(id) {
      character = id;
      const avatar = $('currentPortrait');
      avatar.hidden = id === 'solo';
      $('character')
        .querySelector('svg')
        .toggleAttribute('hidden', id !== 'solo');
      if (id !== 'solo') avatar.src = asset('players/' + id + '.png');
      if (firstSelection) {
        firstSelection = false;
        beginFlight();
      } else {
        say(
          id === 'solo'
            ? tr('Solo view', 'عرض فردي')
            : tr(
                'WASD to walk   ·   Shift for fast walk',
                'تحرّك باستخدام WASD   ·   اضغط Shift للمشي السريع',
              ),
        );
      }
    },
  });
  $('character').onclick = () => {
    held.clear();
    displays.stop();
    if (guide >= 0 || mode !== 'walk') end();
    picker.open();
  };
  $('sound').onclick = () => {
    audible = !audible;
    syncAudio();
    if (audible) fx('MisoChirp', 0.26);
  };
  $('full').onclick = () =>
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen().catch(() => say('F11'));
  $('full').hidden = !document.fullscreenEnabled;
  $('miso').querySelector('i').style.backgroundImage = 'url(' + asset('wave.png') + ')';
  $('miso').onclick = () => {
    leading = !leading;
    if (!leading) {
      stopRoute();
      motion = null;
      say(tr('Guide off', 'إيقاف المرشد'));
    } else {
      voice('Hello');
      say(tr('Choose a destination in the directory', 'اختر وجهتك من دليل المعرض'), 3);
    }
    refresh();
  };
  const ray = new T.Raycaster();
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (mode === 'flight' || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      desiredZoom = clamp(desiredZoom * Math.exp(-e.deltaY * 0.0014), 1, 2.55);
      quiet();
    },
    { passive: false },
  );
  function input() {
    if (lastStop === 'screen') lastStop = '';
    displays.stop();
    if (desiredZoom < 1) desiredZoom = 1;
    if (guide >= 0) stopRoute();
    if (mode === 'focus') {
      end();
    }
    motion = null;
    quiet();
  }
  function rayAt(e) {
    ray.setFromCamera(
      new T.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2),
      camera,
    );
  }
  function interact(hit) {
    const { index: i, kind, target } = hit.object.userData;
    if (kind === 'screen' && target.kioskScreen) {
      if (guide >= 0) end();
      if (mode === 'focus' && autoIndex >= 0) {
        autoIndex = -1;
        motion = null;
        refresh();
      }
      if (!displays.play(i)) openProjects(i);
      return;
    }
    if (kind === 'screen' && hit.uv && hit.object.geometry.type === 'PlaneGeometry') {
      if (hit.uv.x < 0.085 || hit.uv.x > 0.915) {
        displays.step(i, hit.uv.x > 0.5 ? 1 : -1, target.offset);
        return;
      }
    }
    if (kind === 'kiosk' && target.sign) {
      select(i);
      return;
    }
    if (kind === 'screen') displays.focusWall(i, target.offset);
    openProjects(i, kind, kind === 'screen' ? 0 : target.offset || 0);
  }
  // Touch browsers can send a compatibility click at the same position
  // after pointerup has opened a dialog. Only a new gesture may operate it.
  let sceneTap = false;
  window.addEventListener(
    'pointerdown',
    () => {
      sceneTap = false;
    },
    true,
  );
  window.addEventListener(
    'click',
    (e) => {
      if (sceneTap && e.detail > 0) {
        sceneTap = false;
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  canvas.onpointerdown = (e) => {
    if (mode === 'flight') return;
    canvas.setPointerCapture(e.pointerId);
    rayAt(e);
    const hit = hotspots.getHit(ray);
    const target = hit?.object.userData.target;
    drag = {
      x: e.clientX,
      y: e.clientY,
      a: p.yaw,
      b: p.pitch,
      moved: false,
      offset: target?.offset || 0,
      hit,
      wall:
        target?.kind === 'screen' &&
        !target.kioskScreen &&
        e.clientX > innerWidth * 0.07 &&
        e.clientX < innerWidth * 0.93
          ? target.index
          : -1,
    };
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    if (!drag.moved) drag.swipe = drag.wall >= 0 && Math.abs(dx) > Math.abs(dy) * 1.18;
    drag.moved = true;
    if (drag.swipe) return;
    input();
    p.yaw = drag.a - dx * 0.0043;
    p.pitch = clamp(drag.b + dy * 0.0035, -1.12, 1.28);
  };
  canvas.onpointerup = (e) => {
    if (!drag) return;
    sceneTap = true;
    const d = drag;
    drag = null;
    if (d.swipe) {
      const dx = e.clientX - d.x;
      if (Math.abs(dx) > 24) displays.step(d.wall, dx < 0 ? 1 : -1, d.offset);
      return;
    }
    if (d.moved) return;
    if (d.hit) {
      interact(d.hit);
      return;
    }
    if (displays.playing >= 0) {
      displays.stop();
      return;
    }
    if (active >= 0) return;
    rayAt(e);
    const hit = ray.intersectObjects(hall.hit, false)[0];
    if (
      hit &&
      hit.distance < 46 &&
      p.z < 12 &&
      p.z > -156 &&
      sites[hit.object.userData.index]?.hall === (p.z < -72 ? 2 : 1)
    ) {
      const id = hit.object.userData.index;
      if (focus === id) visitSpot(id);
      else select(id);
    } else if (mode === 'focus') stopFocus();
  };
  canvas.onlostpointercapture = () => (drag = null);
  const stick = $('joystick');
  function steer(e) {
    const r = stick.getBoundingClientRect(),
      x = (e.clientX - r.left - r.width / 2) / 32,
      z = (e.clientY - r.top - r.height / 2) / 32,
      k = Math.max(1, Math.hypot(x, z));
    joystick = [x / k, z / k];
    stick.firstChild.style.transform = 'translate(' + joystick[0] * 24 + 'px,' + joystick[1] * 24 + 'px)';
  }
  stick.onpointerdown = (e) => {
    input();
    stick.setPointerCapture(e.pointerId);
    steer(e);
  };
  stick.onpointermove = (e) => {
    if (stick.hasPointerCapture(e.pointerId)) steer(e);
  };
  stick.onlostpointercapture = () => {
    joystick = [0, 0];
    stick.firstChild.style.transform = '';
  };
  addEventListener('keydown', (e) => {
    if (!$('load').hidden) return;
    if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return;
    if (e.code === 'Escape' && displays.playing >= 0) {
      if ($('player').classList.contains('large')) displays.expand();
      else displays.stop();
      return;
    }
    if ($('player').classList.contains('large')) return;
    if (displays.playing >= 0 && e.code === 'Space') {
      e.preventDefault();
      displays.toggle();
      return;
    }
    if (e.code === 'Escape') {
      if (mode === 'flight') land();
      else if (mode === 'focus') stopFocus();
      else {
        end();
        leading = false;
        body.classList.remove('clean');
      }
      return;
    }
    if (mode === 'flight') return;
    if (
      [
        'KeyW',
        'KeyS',
        'KeyA',
        'KeyD',
        'ArrowUp',
        'ArrowDown',
        'ArrowRight',
        'ArrowLeft',
        'ShiftLeft',
        'ShiftRight',
      ].includes(e.code)
    ) {
      e.preventDefault();
      input();
      held.add(e.code);
    }
    if (e.repeat) return;
    if (e.code === 'Enter' && mode === 'focus') {
      visitSpot(focus);
      return;
    }
    if (e.code === 'KeyC') $('character').click();
    if (e.code === 'KeyP') openProjects(active >= 0 ? active : focus);
    if (e.code === 'KeyV' && active >= 0) visitSpot(active, lastStop === 'screen' ? 'model' : 'screen');
    if (e.code === 'Digit1') changeHall(1);
    if (e.code === 'Digit2') changeHall(2);
    if (e.code === 'KeyR') reset();
    if (e.code === 'KeyH') body.classList.toggle('clean');
    if (e.code === 'KeyM') $('sound').click();
    if (e.code === 'KeyF') beginFlight();
    if (e.code === 'KeyT') tour();
    if (e.code === 'KeyE') openList();
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => held.clear());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      $('kioskVideo').pause();
      $('filmVideo').pause();
    }
    syncAudio();
  });

  function move(dt) {
    if (mode === 'flight') {
      flightTime += dt;
      const shot = flight(flightTime / 6);
      camera.position.set(...shot.eye);
      camera.lookAt(...shot.look);
      if (flightTime >= 6) land();
      return;
    }
    const oldZ = p.z,
      oldX = p.x;
    if (camera.zoom !== desiredZoom) {
      camera.zoom = lerp(camera.zoom, desiredZoom, 1 - Math.exp(-dt * 13));
      if (Math.abs(camera.zoom - desiredZoom) < 0.001) camera.zoom = desiredZoom;
      camera.updateProjectionMatrix();
    }
    if (motion) {
      let m = motion;
      m.k = clamp(m.k + dt / m.duration, 0, 1);
      let u = m.k * m.k * (3 - 2 * m.k);
      for (let key of ['x', 'y', 'z', 'yaw', 'pitch'])
        p[key] =
          key === 'yaw' ? m.from[key] + aim(m.from[key], m.to[key]) * u : lerp(m.from[key], m.to[key], u);
      if (m.k >= 1) {
        motion = null;
        m.after?.();
      }
    } else if (autoIndex >= 0) {
      wait -= dt;
      if (wait <= 0) {
        if (autoIndex < available.at(-1).i) select(nextSlot(autoIndex), true);
        else {
          end();
          toDeck();
        }
      }
    } else if (guide >= 0) {
      follow(dt);
    } else if (mode === 'walk') {
      const key = (k) => (held.has(k) ? 1 : 0);
      p.yaw += (key('ArrowRight') - key('ArrowLeft')) * dt * 1.44;
      const right = key('KeyD') - key('KeyA') + joystick[0],
        forward = key('KeyW') + key('ArrowUp') - key('KeyS') - key('ArrowDown') - joystick[1];
      const ds =
        ((character !== 'solo'
          ? key('ShiftLeft') || key('ShiftRight')
            ? 2.44
            : 1.88
          : boothAt(p, 0.6) >= 0
            ? 2.3
            : key('ShiftLeft') || key('ShiftRight')
              ? 7.8
              : 4.45) *
          dt) /
        Math.max(1, Math.hypot(right, forward));
      const dx = (Math.sin(p.yaw) * forward + Math.cos(p.yaw) * right) * ds,
        dz = (-Math.cos(p.yaw) * forward + Math.sin(p.yaw) * right) * ds;
      const slices = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2));
      for (let j = 0; j < slices; j++) {
        if (canEnter(p.x + dx / slices, p.z)) p.x += dx / slices;
        if (canEnter(p.x, p.z + dz / slices)) p.z += dz / slices;
      }
      const walked = Math.hypot(p.x - oldX, p.z - oldZ);
      step += walked;
      if (step > 1.95) {
        step = 0;
        fx(clock % 1 < 0.5 ? 'FootstepImpact' : 'FootstepImpact2', 0.18);
      }
      const bob = walked > 0 ? 0.019 * Math.sin((step * 4 * Math.PI) / 1.95) : 0;
      p.y = lerp(p.y, 1.68 + ground(p) + bob, 1 - Math.exp(-dt * 12));
    }
    for (const gate of [12, -72, -156])
      if (Math.abs(oldZ - gate) >= 4.9 && Math.abs(p.z - gate) < 4.9 && Math.abs(p.x) < 5)
        fx('GlassSlideOpen', 0.45);
    camera.position.set(p.x, p.y, p.z);
    camera.rotation.set(p.pitch, -p.yaw, 0, 'YXZ');
  }
  const marker = new T.Shape();
  marker.moveTo(0, 0.26);
  for (const [x, y] of [
    [0.32, -0.06],
    [0.32, -0.21],
    [0, 0.05],
    [-0.32, -0.21],
    [-0.32, -0.06],
  ])
    marker.lineTo(x, y);
  marker.closePath();
  const arrows = new T.InstancedMesh(
    new T.ShapeGeometry(marker).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xffbe4c, toneMapped: false, side: T.DoubleSide }),
    50,
  );
  arrows.frustumCulled = false;
  scene.add(arrows);
  const matrix = new T.Matrix4();
  function guideView() {
    miso.root.visible = leading && mode === 'walk';
    arrows.count = 0;
    let direction = p.yaw,
      leadX = p.x + 2.2 * Math.sin(p.yaw) + 0.94 * Math.cos(p.yaw),
      leadZ = p.z - 2.2 * Math.cos(p.yaw) + 0.94 * Math.sin(p.yaw);
    if (guide >= 0) {
      let at = p,
        dist = (clock * 1.35) % 1.74,
        lead = 3.28;
      for (const q of route) {
        const dx = q.x - at.x,
          dz = q.z - at.z,
          len = Math.hypot(dx, dz);
        if (len < 0.001) {
          at = q;
          continue;
        }
        const yaw = Math.atan2(dx, -dz);
        if (lead >= 0) {
          direction = yaw;
          const t = Math.min(1, lead / len);
          leadX = lerp(at.x, q.x, t);
          leadZ = lerp(at.z, q.z, t);
          lead -= len;
        }
        while (dist < len && arrows.count < 50) {
          const pt = { x: at.x + (dx * dist) / len, z: at.z + (dz * dist) / len };
          matrix.makeRotationY(-yaw).setPosition(pt.x, 0.034 + ground(pt), pt.z);
          arrows.setMatrixAt(arrows.count++, matrix);
          dist += 1.74;
        }
        dist -= len;
        at = q;
      }
      arrows.instanceMatrix.needsUpdate = true;
    }
    if (miso.root.visible) {
      miso.root.position.set(
        leadX,
        ground({ x: leadX, z: leadZ }) + 1.43 + 0.08 * Math.sin(clock * 2.4),
        leadZ,
      );
      miso.root.rotation.y = -direction + 0.23 * Math.sin(clock * 1.6);
      miso.root.scale.setScalar(0.87);
      miso.update(clock);
    }
  }
  const radar = $('map').getContext('2d');
  function drawMap() {
    drawPlan(radar, p, route, guide);
    const h = p.z < -72 ? 2 : 1;
    $('where').textContent =
      p.z > 12
        ? tr('Gate 1', 'البوابة ١')
        : p.z < -156
          ? tr('Terrace', 'الشرفة')
          : tr('Hall ', 'القاعة ') + h;
    for (const [id, n] of [
      ['one', 1],
      ['two', 2],
    ]) {
      $(id).setAttribute('aria-pressed', String(h === n && p.z <= 12 && p.z >= -156));
    }
    $('miso').querySelector('i').style.backgroundPosition =
      (Math.floor(clock * 12) % 6) * 20 + '% ' + (Math.floor(clock * 2) % 6) * 20 + '%';
  }
  refresh();
  let watching = false;
  // The kiosk close-up is a camera override. Player position, heading and
  // zoom are held until the film is closed or walking resumes.
  function kioskCamera() {
    const kiosk = sites[displays.playing];
    if (!kiosk) {
      if (watching) {
        watching = false;
        sync('watching', false);
        camera.zoom = desiredZoom;
        size();
      }
      return false;
    }
    watching = true;
    sync('watching', true);
    const eye = kiosk.front(kiosk.kioskFront + 2.48, kiosk.kioskSide);
    const point = kiosk.front(kiosk.kioskFront + 0.109, kiosk.kioskSide);
    camera.position.set(eye.x, kiosk.deckY + 1.98, eye.z);
    camera.lookAt(point.x, kiosk.deckY + 1.64, point.z);
    const span = Math.max(2.21, 1.88 / camera.aspect);
    camera.zoom = 1;
    camera.fov = (2 * Math.atan(span / 3.15) * 180) / Math.PI;
    camera.updateProjectionMatrix();
    return true;
  }
  function frame(now) {
    const dt = clamp((now - prev) * 0.001, 0, 0.25);
    prev = now;
    if (
      !document.hidden &&
      !document.querySelector('dialog[open]') &&
      !$('player').classList.contains('large')
    ) {
      clock += dt;
      if (!kioskCamera()) move(dt);
      followBody(
        p,
        camera,
        dt,
        boothAt(p),
        character !== 'solo' &&
          !watching &&
          mode === 'walk' &&
          p.y < 2.4 &&
          !(lastStop === 'screen' && desiredZoom !== 1),
      );
      updateDetails?.(dt, camera);
      if (clock > speechAt) $('guide').textContent = '';
      if (clock > 10 && !mutedTip) quiet();
      outside(clock);
      hall.animate(dt, camera.position);
      animateGuests(dt, clock, mode === 'walk' && !watching ? p : camera.position, camera);
      for (const guest of attendees) {
        if ((mode === 'focus' || watching) && guest.position.distanceToSquared(camera.position) < 64)
          guest.visible = false;
      }
      roomUI();
      guideView();
      displays.update(dt, camera, landing?.kind === 'screen' ? landing.i : (drag?.wall ?? -1));
      hotspots.update(
        camera,
        watching ? displays.playing : mode === 'focus' ? focus : active,
        mode !== 'flight' && guide < 0,
        arabic,
        watching || body.classList.contains('clean'),
      );
      if (frameNo++ % 2 === 0 || mode === 'focus') drawMap();
      renderView();
      if (frameNo === 1) {
        loading.report(100, tr('Ready to explore', 'المعرض جاهز'));
        setTimeout(() => {
          $('load').hidden = true;
          picker.open();
          requestAnimationFrame(frame);
        }, 300);
        return;
      }
    }
    if (!document.hidden) story.render();
    requestAnimationFrame(frame);
  }
  loading.report(96, tr('Rendering the first view…', 'جارٍ عرض المشهد الأول…'));
  await paint();
  requestAnimationFrame((now) => {
    try { frame(now); } catch (err) {
      console.error(err);
      loading.error();
    }
  });
}
main().catch((err) => {
  console.error(err);
  loading.error();
});
