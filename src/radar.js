import { buildings, sites } from './sites.js';
import { boothAt, path, rooms } from './walk.js';
import { logoFor } from './asset.js';

const width = 600, height = 500, scale = 5;
const gold = '#ffcf77', mint = '#66ffdf';
const floors = [1, 2].map((h) => buildings.filter((s) => s.hall === h));
const hallOf = (p) => p.z < -72 ? 2 : 1;
const hallName = (tr, n) => tr('Hall ', 'القاعة ') + n;
const $ = (id) => document.getElementById(id);

// Both canvases and their touch targets share one metric projection. The floor
// edges are inset so that the two portals line up even on the smallest display.
export function project(p, hall) {
  return { x: width / 2 + p.x * scale, y: height / 2 + (p.z + 30 + (hall - 1) * 84) * scale };
}

export function routeLength(p, points) {
  let distance = 0;
  for (const q of points) {
    distance += Math.hypot(q.x - p.x, q.z - p.z);
    p = q;
  }
  return Math.round(distance);
}

function floorArtwork(ctx, hall, target, tr, large) {
  ctx.fillStyle = '#0b1c2b';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#18344a';
  ctx.fillRect(25, 40, 550, 420);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#7490a1';
  ctx.strokeRect(25, 40, 550, 420);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const labels = hall === 1
    ? [hallName(tr, 2), tr('Gate 1 · Exit', 'بوابة ١ · مخرج')]
    : [tr('Terrace', 'الشرفة'), hallName(tr, 1)];
  for (const [i, label] of labels.entries()) {
    const dy = i ? 1 : -1, edge = i ? 460 : 40;
    ctx.fillStyle = '#32546b';
    ctx.fillRect(279, edge - 2, 42, 4);
    ctx.fillStyle = gold;
    ctx.font = '800 ' + (large ? 19 : 28) + 'px Manrope, Tahoma, sans-serif';
    ctx.fillText(label, 175, edge + dy * 19, 194);
    ctx.beginPath();
    ctx.moveTo(288, edge + dy * 12);
    ctx.lineTo(300, edge + dy * 25);
    ctx.lineTo(312, edge + dy * 12);
    ctx.lineWidth = 5;
    ctx.strokeStyle = gold;
    ctx.stroke();
  }
  for (const s of floors[hall - 1]) {
    const { x, y } = project(s.rect, hall);
    const w = s.rect.w * scale, h = s.rect.d * scale;
    const forum = s.n === 20, active = s.i === target;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, 5);
    ctx.fillStyle = active ? gold : forum ? '#174b54' : s.empty ? '#1d394d' : '#42647c';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = active ? '#fff1cd' : forum ? '#55959a' : '#7895a9';
    ctx.stroke();
    if (large && !forum) {
      // The short notch identifies which side of the stand opens to the aisle.
      ctx.fillStyle = active ? '#523304' : '#c5e8f2';
      const a = s.nx ? 3 : 14, b = s.nz ? 3 : 14;
      ctx.fillRect(x + s.nx * w / 2 - a / 2, y + s.nz * h / 2 - b / 2, a, b);
    }
    ctx.fillStyle = active ? '#102331' : forum ? '#b6fff1' : '#ffffff';
    ctx.font = '800 ' + (large ? 21 : 29) + 'px Manrope, Tahoma, sans-serif';
    ctx.fillText(forum ? tr('Forum', 'المنتدى') : s.number, x, y + 1, w - (large ? 5 : 2));
  }
}

function drawFloor(ctx, hall, p, points, target, tr, large, artwork) {
  const resolution = large ? 2 : 1;
  if (ctx.canvas.width !== width * resolution || ctx.canvas.height !== height * resolution) {
    ctx.canvas.width = width * resolution;
    ctx.canvas.height = height * resolution;
  }
  ctx.setTransform(resolution, 0, 0, resolution, 0, 0);
  if (artwork) ctx.drawImage(artwork, 0, 0);
  else floorArtwork(ctx, hall, target, tr, large);
  if (points.length) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 30, width, 440);
    ctx.clip();
    ctx.beginPath();
    const start = project(p, hall);
    ctx.moveTo(start.x, start.y);
    for (const point of points) {
      const q = project(point, hall);
      ctx.lineTo(q.x, q.y);
    }
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.strokeStyle = '#081b2cee';
    ctx.lineWidth = large ? 8 : 13;
    ctx.stroke();
    ctx.setLineDash(large ? [8, 8] : [11, 11]);
    ctx.strokeStyle = gold;
    ctx.lineWidth = large ? 4 : 7;
    ctx.stroke();
    ctx.restore();
  }
  if (hallOf(p) !== hall) return;
  const { x, y } = project(p, hall);
  ctx.save();
  ctx.translate(x, Math.max(24, Math.min(height - 24, y)));
  ctx.rotate(p.yaw);
  // Positive yaw faces east. The arrow and its viewing cone rotate together.
  const beam = ctx.createRadialGradient(0, 0, 5, 0, 0, 98);
  beam.addColorStop(0, '#54ffe6ca');
  beam.addColorStop(1, '#54ffe60a');
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 98, -Math.PI / 2 - 0.57, -Math.PI / 2 + 0.57);
  ctx.closePath();
  ctx.fillStyle = beam;
  ctx.fill();
  if (large) ctx.scale(0.78, 0.78);
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.lineTo(15, 15);
  ctx.lineTo(0, 9);
  ctx.lineTo(-15, 15);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#072438';
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#fff';
  ctx.stroke();
  ctx.fillStyle = mint;
  ctx.fill();
  ctx.restore();
}

const lastFrame = new WeakMap();
export function drawPlan(ctx, p, route, guide, tr = (en) => en) {
  const hall = hallOf(p), language = tr('en', 'ar');
  let last = lastFrame.get(ctx);
  if (!last) {
    last = { artwork: ctx.canvas.ownerDocument?.createElement('canvas') };
    lastFrame.set(ctx, last);
    if (last.artwork) {
      last.artwork.width = width;
      last.artwork.height = height;
    }
  }
  // Reuse all booth numbers and floor geometry as the player turns or walks.
  if (last.hall !== hall || last.language !== language || last.guide !== guide) {
    last.hall = hall;
    last.language = language;
    last.guide = guide;
    if (last.artwork) floorArtwork(last.artwork.getContext('2d'), hall, guide, tr, false);
    const button = ctx.canvas.parentElement;
    button.title = tr('Open exhibition map', 'افتح خريطة المعرض');
    button.setAttribute('aria-label', button.title + ' · ' + hallName(tr, hall));
  } else if (last.x === p.x && last.z === p.z && last.yaw === p.yaw &&
    last.route === route && last.length === route.length) return;
  last.x = p.x;
  last.z = p.z;
  last.yaw = p.yaw;
  last.route = route;
  last.length = route.length;
  drawFloor(ctx, hall, p, route, guide, tr, false, last.artwork);
}

// Opening a native dialog pauses the scene. Only trusted, constant markup
// is parsed. Company names from the live catalogue are always text nodes.
export function createRadar({ tr, currentName, select, guideTo, enter, openList, state, pause }) {
  const button = $('radar');
  button.setAttribute('aria-haspopup', 'dialog');
  button.insertAdjacentHTML('beforeend', '<svg aria-hidden="true"><use href="#expand"/></svg>');
  return () => {
    pause();
    const { p, route, guide, focus } = state();
    const hall = hallOf(p), inside = boothAt(p);
    let selected = guide >= 0 ? guide : focus >= 0 ? focus : inside;
    const panel = document.createElement('dialog');
    panel.id = 'floorMap';
    panel.setAttribute('aria-labelledby', 'floorMapTitle');
    panel.innerHTML = `
      <div class="mapHead">
        <div><h2 id="floorMapTitle"></h2><div class="mapLocation"></div></div>
        <button class="mapDirectory"><svg><use href="#glass"/></svg><span></span></button>
        <button class="close" autofocus>×</button>
      </div>
      <div class="mapTabs"></div><div class="mapFloors"></div>
      <div class="mapFoot">
        <div class="mapDestination" aria-live="polite">
          <img alt="" hidden><div><small></small><strong></strong></div>
        </div>
        <div class="mapActions">
          <button><svg><use href="#expand"/></svg><span></span></button>
          <button><svg><use href="#route"/></svg><span></span></button>
          <button><svg><use href="#walk"/></svg><span></span></button>
        </div>
      </div>`;
    const el = (selector) => panel.querySelector(selector);
    const close = () => panel.close();
    el('.close').onclick = close;
    el('.close').setAttribute('aria-label', tr('Close map', 'إغلاق الخريطة'));
    panel.onclose = () => panel.remove();
    panel.onclick = (e) => {
      if (e.target !== panel) return;
      const r = panel.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
    };
    el('#floorMapTitle').textContent = tr('Exhibition map', 'خريطة المعرض');
    const booth = (s) => hallName(tr, s.hall) + ' · ' + tr('Booth ', 'الجناح ') + s.number;
    const here = p.z > 12 ? tr('Gate 1', 'بوابة ١') : p.z < -156 ? tr('Terrace', 'الشرفة')
      : inside >= 0 ? booth(sites[inside]) : hallName(tr, hall);
    el('.mapLocation').textContent = tr('You are here', 'أنت هنا') + ' · ' + here;
    el('.mapDirectory span').textContent = tr('Directory', 'الدليل');
    el('.mapDirectory').onclick = () => { close(); openList(); };
    const tabs = [], contexts = [], buttons = [];
    function showHall(index) {
      panel.dataset.hall = index;
      tabs.forEach((tab, n) => tab.setAttribute('aria-pressed', String(n + 1 === index)));
    }
    for (const n of [1, 2]) {
      const tab = document.createElement('button');
      tab.textContent = hallName(tr, n);
      tab.classList.toggle('mapHere', n === hall);
      tab.onclick = () => showHall(n);
      tabs.push(tab);
      el('.mapTabs').append(tab);
      const section = document.createElement('section');
      section.innerHTML = '<h3></h3><div class="mapFloor"><canvas aria-hidden="true"></canvas></div>';
      section.querySelector('h3').textContent = hallName(tr, n) + '   /   ' + (n === 1 ? '01–19' : '20–38');
      const floor = section.querySelector('.mapFloor');
      contexts.push(floor.firstChild.getContext('2d'));
      for (const s of floors[n - 1]) {
        if (s.n === 20) continue;
        const spot = document.createElement('button');
        const { x, y } = project(s.rect, n);
        Object.assign(spot.style, {
          left: x / width * 100 + '%', top: y / height * 100 + '%',
          width: s.rect.w * scale / width * 100 + '%',
          height: s.rect.d * scale / height * 100 + '%',
        });
        spot.title = booth(s) + ' · ' + currentName(s);
        spot.setAttribute('aria-label', spot.title);
        spot.onclick = () => { selected = s.i; showHall(n); redraw(); };
        floor.append(spot);
        buttons.push(spot);
      }
      el('.mapFloors').append(section);
    }
    const actions = [...panel.querySelectorAll('.mapActions button')];
    const labels = [tr('Overview', 'نظرة عامة'), tr('Guide me', 'أرشدني'), tr('Enter', 'دخول')];
    actions.forEach((action, i) => {
      action.querySelector('span').textContent = labels[i];
      action.onclick = () => { close(); [select, guideTo, enter][i](selected); };
    });
    function redraw() {
      const s = sites[selected];
      const points = !s ? [] : selected === guide ? route : path(p, rooms[selected].entry).slice(1);
      contexts.forEach((ctx, i) => drawFloor(ctx, i + 1, p, points, selected, tr, true));
      buttons.forEach((spot, i) => spot.setAttribute('aria-pressed', String(i === selected)));
      actions.forEach((action) => { action.disabled = !s; });
      const distance = points.length ? ' · ' + routeLength(p, points) + tr(' m', ' م') : '';
      el('.mapDestination small').textContent = s ? booth(s) + distance : tr('Both halls', 'القاعتان');
      el('.mapDestination strong').textContent = s ? currentName(s)
        : tr('Select a numbered booth', 'اختر جناحًا مرقّمًا');
      logoFor(el('.mapDestination img'), s || {});
    }
    showHall(hall);
    redraw();
    document.body.append(panel);
    panel.showModal();
  };
}
