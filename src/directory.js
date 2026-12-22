import { sites, buildings } from './sites.js';
import { logoFor } from './asset.js';
const $ = (id) => document.getElementById(id);
export function directory(tr, select, guideTo, currentName, enter) {
  let filter = 0;
  const tabs = [...document.querySelectorAll('#filters button')];
  const hallName = (h) => tr('Hall ', 'القاعة ') + h;
  function floorplan(hall, matches) {
    const section = document.createElement('section');
    const title = document.createElement('h3');
    title.textContent = hallName(hall) + (hall === 1 ? '   /   01–19' : '   /   20–38');
    const map = document.createElement('div');
    map.className = 'plan';
    map.dir = 'ltr';
    section.append(title, map);
    for (const s of buildings.filter((s) => s.hall === hall)) {
      const { x, z, w, d } = s.rect;
      const b = document.createElement(s.n === 20 ? 'span' : 'button');
      Object.assign(b.style, {
        left: ((x - w / 2 + 55) * 100) / 110 + '%',
        top: ((z - d / 2 + 156 - (hall === 1 ? 84 : 0)) * 100) / 84 + '%',
        width: (w * 100) / 110 + '%',
        height: (d * 100) / 84 + '%',
      });
      if (s.n === 20) {
        b.textContent = tr('Forum', 'المنتدى');
      } else {
        b.disabled = !matches.includes(s);
        b.classList.toggle('vacant', s.empty);
        b.textContent = s.number;
        b.title = currentName(s);
        b.setAttribute('aria-label', s.number + ' ' + b.title);
        b.dataset.id = s.i;
        b.onclick = () => select(s.i);
        b.onmouseenter = b.onfocus = () => {
          const row = $('row' + s.i);
          if (row) {
            row.scrollIntoView({ block: 'nearest' });
            row.classList.add('lit');
          }
        };
        b.onmouseleave = b.onblur = () => $('row' + s.i)?.classList.remove('lit');
      }
      map.append(b);
    }
    return section;
  }
  function show() {
    const q = $('query')
      .value.toLowerCase()
      .trim()
      .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632));
    const list = $('results'),
      plans = $('plans');
    tabs.forEach((b, i) => {
      b.textContent = i === 0 ? tr('All 38', 'الكل 38') : hallName(i);
      b.setAttribute('aria-pressed', String(i === filter));
    });
    const matches = sites.filter(
      (s) =>
        (!filter || filter === s.hall) &&
        (
          s.ar +
          ' ' +
          s.name +
          ' ' +
          s.type +
          ' ' +
          s.number +
          ' ' +
          s.projects.map((p) => [p.name, p.ar, p.place, p.placeAr].join(' ')).join(' ')
        )
          .toLowerCase()
          .includes(q),
    );
    matches.sort((a, b) => Number(a.empty) - Number(b.empty));
    list.replaceChildren();
    plans.replaceChildren();
    for (const hall of filter ? [filter] : [1, 2]) plans.append(floorplan(hall, matches));
    for (const s of matches) {
      const row = document.createElement('article');
      row.id = 'row' + s.i;
      row.innerHTML =
        '<img alt=""><div><em></em><b></b><button></button><button></button><button></button></div>';
      row.querySelector('em').textContent =
        hallName(s.hall) + '   /   ' + tr('Booth ', 'جناح ') + s.number + '   ·   ' + s.type;
      row.querySelector('b').textContent = currentName(s);
      row.querySelector('img').loading = 'lazy';
      logoFor(row.querySelector('img'), s);
      row.classList.toggle('vacant', s.empty);
      const [inside, g, q] = row.querySelectorAll('button');
      inside.textContent = tr('Enter', 'دخول');
      inside.onclick = () => enter(s.i);
      g.textContent = tr('Guide me', 'أرشدني');
      q.textContent = tr('Overview', 'نظرة عامة');
      g.onclick = () => guideTo(s.i);
      q.onclick = () => select(s.i);
      row.querySelector('img').onclick = q.onclick;
      const spot = plans.querySelector('[data-id="' + s.i + '"]');
      row.onmouseenter = () => spot.classList.add('lit');
      row.onmouseleave = () => spot.classList.remove('lit');
      list.append(row);
    }
    if (!matches.length) list.textContent = tr('No matching booths', 'لا توجد نتائج');
    list.scrollTop = 0;
  }
  tabs.forEach(
    (b, i) =>
      (b.onclick = () => {
        filter = i;
        show();
      }),
  );
  $('query').oninput = show;
  return (hall = 0) => {
    $('query').value = '';
    filter = hall;
    const occupied = sites.filter((s) => !s.empty);
    const count = occupied.reduce((n, s) => n + s.projects.length, 0);
    const films = occupied.filter((s) => !s.profile.kiosk.fallback).length;
    $('sample').textContent = tr(
      occupied.length +
        ' of 38 booths assigned   ·   ' +
        count +
        ' projects   ·   ' +
        films +
        ' company films',
      occupied.length +
        ' من 38 جناحًا محجوزًا    ·    المشروعات ' +
        count +
        '    ·    أفلام الشركات ' +
        films,
    );
    show();
    $('directory').showModal();
  };
}
export function drawPlan(g, p, route, guide) {
  const hall = p.z < -72 ? 2 : 1;
  const x = (v) => 150 + v * 2.15,
    z = (v) => 150 + (v + 30 + (hall - 1) * 84) * 2.15;
  g.clearRect(0, 0, 300, 300);
  g.fillStyle = '#0c2030';
  g.fillRect(0, 0, 300, 300);
  g.fillStyle = '#21394b';
  g.fillRect(31.75, 59.7, 236.5, 180.6);
  g.strokeStyle = '#ad956e';
  g.lineWidth = 2;
  g.strokeRect(31.75, 59.7, 236.5, 180.6);
  g.fillStyle = '#435a69';
  g.fillRect(143, 35, 14, 25);
  g.fillRect(143, 240, 14, 25);
  g.textAlign = 'center';
  g.font = '600 15px Manrope,Arial';
  for (const s of buildings.filter((s) => s.hall === hall)) {
    const r = s.rect,
      X = x(r.x),
      Z = z(r.z),
      w = r.w * 2.15,
      d = r.d * 2.15;
    g.fillStyle = s.i === guide ? '#bc8646' : s.n === 20 ? '#2c4c58' : s.empty ? '#263c4d' : '#50687a';
    g.fillRect(X - w / 2, Z - d / 2, w, d);
    g.fillStyle = s.n === 20 ? '#f5d09a' : 'white';
    g.fillText(s.n === 20 ? '◆' : s.number, X, Z + 5);
  }
  if (guide >= 0) {
    g.beginPath();
    g.moveTo(x(p.x), z(p.z));
    for (const v of route) g.lineTo(x(v.x), z(v.z));
    g.lineWidth = 3;
    g.strokeStyle = '#fed293';
    g.stroke();
  }
  g.save();
  g.translate(x(p.x), Math.min(268, Math.max(28, z(p.z))));
  g.rotate(p.yaw);
  g.beginPath();
  g.moveTo(0, -16);
  g.lineTo(-11, 12);
  g.lineTo(0, 7);
  g.lineTo(11, 12);
  g.closePath();
  g.lineWidth = 4;
  g.strokeStyle = '#112631';
  g.stroke();
  g.fillStyle = '#ffce79';
  g.fill();
  g.restore();
}
