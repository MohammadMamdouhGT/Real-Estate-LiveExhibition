import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { normalize } from '../server/catalogue.mjs';
import { assignCatalogue, sites } from '../src/sites.js';
import { rooms, path, canEnter, boothAt, ground } from '../src/walk.js';
import { projectsFor, profileFor } from '../src/projects.js';

// Exercise empty, single-project, and longer portfolios in both halls.
const exhibitors = Array.from({ length: 38 }, (_, i) => ({
  id: 100 - i,
  name: 'Exhibitor ' + i,
  kioskVideoUrl: i % 2 ? 'movies/' + i + '.mp4' : '',
  projects: Array.from({ length: i % 6 }, (_, j) => ({
    id: i * 10 + j + 1,
    name: 'Project ' + i + '-' + j,
    place: 'District ' + i,
    coverUrl: 'photos/' + i + '-' + j + '.jpg',
    videoUrl: j % 2 ? 'movies/' + i + '-' + j + '.mp4' : '',
  })),
}));
function assign(companies) {
  const media = (url, kind) => '/media/' + kind + new URL(url).pathname;
  assignCatalogue(normalize({ isSuccess: true, data: { companies } }, media));
}
assign(exhibitors);

let samples = 0,
  walks = 0,
  companies = 0;
const ids = new Set();
const file = (p) => assert(existsSync(new URL('../assets/' + p, import.meta.url)), p);
function check(a, b, id, inside = -1) {
  const points = path(a, b);
  assert(points.length > 1, 'No route for ' + id);
  const start = points[0],
    end = points.at(-1);
  assert(a.x === start.x && a.z === start.z && b.x === end.x && b.z === end.z, id);
  for (let j = 1; j < points.length; j++) {
    const u = points[j - 1],
      v = points[j],
      n = Math.ceil(Math.hypot(u.x - v.x, u.z - v.z) / 0.025);
    for (let k = 0; k <= n; k++) {
      const x = u.x + ((v.x - u.x) * k) / n,
        z = u.z + ((v.z - u.z) * k) / n;
      assert(canEnter(x, z), 'Blocked path at ' + id);
      if (inside >= 0) assert.equal(boothAt({ x, z }), inside, 'Left the booth at ' + id);
      samples++;
    }
  }
  walks++;
}
for (const s of sites) {
  const i = s.i,
    r = rooms[i];
  assert.equal(boothAt(r.entry), i);
  assert.equal(ground(r.entry), r.height);
  assert(ground(r.entry) > 0.08 && ground(r.entry) < 0.56);
  assert.equal(ground(r.approach), 0);
  const points = [s.view, r.approach, r.entry, ...r.spots];
  for (let j = 0; j < points.length; j++)
    for (let k = 0; k < points.length; k++) {
      if (j !== k) check(points[j], points[k], s.number + ' ' + j + ' to ' + k, j >= 2 && k >= 2 ? i : -1);
    }
  const profile = profileFor(s);
  const expected = exhibitors[i];
  assert.equal(profile.id, expected.id);
  assert.equal(profile.name, s.name);
  assert.equal(profile.kiosk.fallback, !expected.kioskVideoUrl);
  if (profile.kiosk.fallback) {
    file(profile.kiosk.cover);
    file(profile.kiosk.video);
  } else assert.equal(profile.kiosk.video, '/media/video/APi3DShow/' + expected.kioskVideoUrl);
  assert.equal(projectsFor(s).length, expected.projects.length);
  for (const [j, p] of projectsFor(s).entries()) {
    const project = expected.projects[j];
    assert.equal(p.id, project.id);
    assert.equal(p.name, project.name);
    assert.equal(p.place, project.place);
    assert.equal(p.cover, '/media/image/APi3DShow/' + project.coverUrl);
    assert.deepEqual(p.photos, [p.cover]);
    assert.equal(p.video, project.videoUrl ? '/media/video/APi3DShow/' + project.videoUrl : '');
    ids.add(p.id);
  }
  for (const b of r.obstacles) assert(!canEnter(b.x, b.z));
  const eye = s.front(2.4, s.kioskSide);
  assert(canEnter(eye.x, eye.z), 'Kiosk camera ' + s.number);
  companies++;
}
assert.equal(
  ids.size,
  exhibitors.reduce((sum, c) => sum + c.projects.length, 0),
);
assert.equal(walks, 760);
console.log(
  companies + ' interiors, ' + ids.size + ' project assignments, ' + walks + ' local routes passed.',
);
for (let i = 0; i < 19; i++) {
  check(rooms[i].spots[1], rooms[i + 19].entry, 'Between halls ' + i);
  check(rooms[i + 19].spots[0], rooms[i].entry, 'Between halls ' + (i + 19));
}
console.log('38 cross-hall trips passed. ' + samples + ' total position samples at 2.5 cm intervals.');

// Reassigning fewer companies must clear previous identities and project data.
assign(exhibitors.slice(0, 20));
assert.equal(profileFor(sites[20]).id, exhibitors[19].id);
for (const s of sites.slice(19).filter((s) => s.i !== 20)) {
  assert.equal(profileFor(s), null);
  assert.deepEqual(projectsFor(s), []);
}
assign([]);
assert.equal(sites.length, 38);
for (const s of sites) {
  assert.equal(profileFor(s), null);
  assert.deepEqual(projectsFor(s), []);
}
