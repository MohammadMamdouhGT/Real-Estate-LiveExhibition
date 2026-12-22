import assert from 'node:assert/strict';
import test from 'node:test';
import { COMPANIES, UNITS, normalize, extraPhoto } from '../server/catalogue.mjs';

const catalogue = (companies) => ({ isSuccess: true, data: { companies } });
const exhibitors = Array.from({ length: 40 }, (_, i) => ({ id: 500 - i, name: 'Company ' + i }));
const media = (url, kind) => {
  const u = new URL(url);
  assert.equal(u.protocol, 'https:');
  return '/media/' + kind + '/' + u.host + u.pathname + u.search;
};
const single = (fields, map = media) => normalize(catalogue([{ ...exhibitors[0], ...fields }]), map).slots[1];

test('both halls use compact Unity positions in response order for 0–40 companies', () => {
  // Expected physical slots by number of assigned companies in one hall.
  const layouts = [
    [],
    [2],
    [2, 3],
    [1, 2, 3],
    [1, 2, 3, 4],
    [1, 2, 3, 4, 7],
    [1, 2, 3, 4, 7, 8],
    [1, 2, 3, 4, 5, 7, 8],
    [1, 2, 3, 4, 5, 6, 7, 8],
    [1, 2, 3, 4, 5, 6, 7, 8, 9],
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13],
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13],
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14],
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17],
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 18],
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
  ];
  for (let count = 0; count <= exhibitors.length; count++) {
    const { slots, total } = normalize(catalogue(exhibitors.slice(0, count)), assert.fail);
    const first = layouts[Math.min(19, count)];
    const second = layouts[Math.min(19, count - first.length)];
    const expected = Array(38).fill(null);
    first.concat(second.map((n) => n + 19)).forEach((n, i) => (expected[n - 1] = exhibitors[i].id));
    assert.equal(total, count);
    assert.deepEqual(
      slots.map((s) => (s === null ? null : s.id)),
      expected,
      'Count ' + count,
    );
  }
});

test('reject malformed responses and invalid identities before registering media', () => {
  const invalid = [
    null,
    {},
    { isSuccess: true, data: {} },
    { ...catalogue([]), isSuccess: false },
    catalogue(null),
    catalogue({}),
    catalogue([null]),
    catalogue([{ id: 1, name: ' ' }]),
    catalogue([{ id: 0, name: 'Bad' }]),
    catalogue([{ id: 1.5, name: 'Bad' }]),
    catalogue([{ ...exhibitors[0], coverUrl: 'logo.png' }, ...exhibitors.slice(1), exhibitors[0]]),
  ];
  for (const payload of invalid) {
    let calls = 0;
    assert.throws(() => normalize(payload, () => calls++), /catalogue|identity/);
    assert.equal(calls, 0);
  }
});

test('map metadata, application-relative paths, and company and project videos separately', () => {
  assert.equal(COMPANIES, 'https://gulfterminal.com/APi3DShow/api/Companies/v1/GetCompanies');
  assert.equal(UNITS, 'https://gulfterminal.com/APi3DShow/api/Companies/v1/UnitTypes/');
  const details = [{ key: 'Location', value: 'Dubai' }];
  const company = single({
    name: ' Developer ',
    nameAr: 'شركة',
    coverUrl: ' ~\\logos\\A B.png ',
    description: 'Profile',
    descriptionAr: 'وصف',
    projectCount: 12,
    userCount: 22,
    yearsOfExperience: 7,
    offersCount: -1,
    maxDiscountPercent: 12.5,
    kioskVideoUrl: 'ignored.mp4',
    boothContent: {
      details,
      kioskVideoUrl: 'film.mp4?v=2',
      kioskPosterUrl: '/posters/main.jpg',
      projects: [
        null,
        { name: ' ' },
        {
          id: 71,
          name: ' Tower ',
          place: ' Dubai ',
          nameAr: 'برج',
          placeAr: 'دبي',
          coverUrl: 'first.png',
          imageUrls: ['~/first.png', 'second.png'],
          unitTypes: [{ id: 8, coverUrl: 'third.png' }],
          videoUrl: 'https://cdn.example.org/tower.mp4',
        },
      ],
    },
  });
  const { projects, ...profile } = company;
  assert.deepEqual(profile, {
    id: 500,
    name: 'Developer',
    ar: 'شركة',
    logo: '/media/image/gulfterminal.com/APi3DShow/logos/A%20B.png',
    description: 'Profile',
    descriptionAr: 'وصف',
    projectCount: 12,
    userCount: 22,
    yearsOfExperience: 7,
    offersCount: 0,
    maxDiscountPercent: 12.5,
    details,
    kiosk: {
      video: '/media/video/gulfterminal.com/APi3DShow/film.mp4?v=2',
      cover: '/media/image/gulfterminal.com/posters/main.jpg',
      fallback: false,
    },
  });
  assert.equal(projects.length, 1);
  const [p] = projects;
  assert.equal(p.id, 71);
  assert.deepEqual([p.name, p.place, p.ar, p.placeAr], ['Tower', 'Dubai', 'برج', 'دبي']);
  assert.deepEqual(
    p.photos,
    ['first', 'second', 'third'].map((n) => '/media/image/gulfterminal.com/APi3DShow/' + n + '.png'),
  );
  assert.equal(p.cover, p.photos[0]);
  assert.equal(p.video, '/media/video/cdn.example.org/tower.mp4');
  assert.equal(p.unitId, 0);
});

test('explicit top-level projects override nested projects and missing videos fall back only at kiosks', () => {
  const boothContent = { kioskVideoUrl: ' ', projects: [{ name: 'Nested' }] };
  const company = single({ boothContent, projects: [], kioskVideoUrl: 'film.mp4' });
  assert.deepEqual(company.projects, []);
  assert.equal(company.kiosk.video, '/media/video/gulfterminal.com/APi3DShow/film.mp4');
  const empty = single({ boothContent });
  assert.deepEqual(empty.kiosk, {
    video: 'projects/exhibition-intro.mp4',
    cover: 'projects/exhibition-intro.jpg',
    fallback: true,
  });
  assert.equal(empty.projects[0].name, 'Nested');
  assert.equal(empty.projects[0].video, '');
  assert.equal(empty.projects[0].cover, '');
  assert.deepEqual(empty.projects[0].photos, []);
});

test('reject insecure, malformed and credentialed URLs before media registration', () => {
  for (const url of [
    'http://example.org/a',
    'data:image/png,x',
    'file:///tmp/file',
    'https://[',
    'https://user:pass@example.org/a',
  ]) {
    const company = single(
      { coverUrl: url, kioskVideoUrl: url, projects: [{ name: 'A', imageUrls: [url] }] },
      assert.fail,
    );
    assert.equal(company.logo, '');
    assert.equal(company.kiosk.fallback, true);
    assert.deepEqual(company.projects[0].photos, []);
  }
});

test('request only the first valid unit and add its newest distinct non-cover image', () => {
  const [p] = single({
    projects: [
      {
        id: 3,
        name: 'A',
        imageUrls: ['first.jpg'],
        unitTypes: [null, { id: 0 }, { id: 7, coverUrl: 'second.jpg' }, { id: 9 }],
      },
    ],
  }).projects;
  assert.equal(p.unitId, 7);
  assert.equal(p.cover, p.photos[0]);
  const data = {
    id: 7,
    projectId: 3,
    attachments: [
      { id: 50, kind: 'image', url: 'second.jpg' },
      { id: 40, kind: 'Image', url: 'cover.jpg', isCover: true },
      { id: 20, kind: 'iMaGe', url: 'extra.jpg' },
      { id: 30, kind: 'Video', url: 'extra.mp4' },
      { id: 10, kind: 'Image', url: 'old.jpg' },
    ],
  };
  const result = { isSuccess: true, data };
  assert.equal(extraPhoto(result, p, media), '/media/image/gulfterminal.com/APi3DShow/extra.jpg');
  assert.equal(extraPhoto({ ...result, isSuccess: false }, p, assert.fail), '');
  assert.equal(extraPhoto(result, { ...p, id: 4 }, assert.fail), '');
  assert.equal(extraPhoto(result, { ...p, unitId: 9 }, assert.fail), '');
  assert.equal(
    extraPhoto({ isSuccess: true, data: { ...data, attachments: data.attachments.slice(0, 2) } }, p, media),
    '',
  );
});

test('legacy Gulf Terminal artwork uses the HTTPS deployment', () => {
  assert.equal(
    single({ coverUrl: 'http://gulfterminal.com/images/logo.jpg' }).logo,
    '/media/image/gulfterminal.com/images/logo.jpg',
  );
});
