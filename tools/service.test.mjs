import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { makeServer } from '../server/service.mjs';
import { ServiceError, readApi, allowedMedia } from '../server/transport.mjs';
import { COMPANIES, UNITS } from '../server/catalogue.mjs';

const companies = [
  {
    id: 900,
    name: 'Company',
    coverUrl: 'logo.jpg',
    kioskVideoUrl: 'https://media.example.org/hosted.mp4?private=test',
    projects: [{ id: 7, name: 'Flat', coverUrl: 'flat.jpg', unitTypes: [{ id: 43 }] }],
  },
];
const valid = { isSuccess: true, data: { companies } };
const fakeToken = 'test-in-memory-value';
async function start(t) {
  const calls = [];
  const context = { catalogue: valid, expired: false };
  const server = makeServer({
    async api(url, auth) {
      assert.equal(auth, fakeToken);
      calls.push(url);
      if (context.expired) throw new ServiceError(401);
      if (url === COMPANIES) return context.catalogue;
      assert.equal(url, UNITS + '43');
      if (context.denyPhoto) throw new ServiceError(403);
      return {
        isSuccess: true,
        data: { id: 43, projectId: 7, attachments: [{ id: 99, kind: 'image', url: 'extra.jpg' }] },
      };
    },
    async stream({ url, kind }, range, res) {
      assert.equal(url, 'https://media.example.org/hosted.mp4?private=test');
      assert.equal(kind, 'video');
      assert.equal(range, 'bytes=5-10');
      res.writeHead(206, { 'Content-Type': 'video/mp4' });
      res.end('sample');
    },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const root = 'http://127.0.0.1:' + server.address().port;
  let cookie = '';
  const request = (path, options = {}) =>
    fetch(root + path, { ...options, headers: { cookie, ...options.headers } });
  const post = (path, body = {}, origin = root) =>
    request(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify(body),
    });
  async function login() {
    const r = await post('/api/connect', { token: 'Bearer ' + fakeToken });
    assert.equal(r.status, 200);
    const header = r.headers.get('set-cookie');
    assert.match(header, /HttpOnly; SameSite=Strict/);
    assert(!header.includes(fakeToken));
    assert(!(await r.text()).includes(fakeToken));
    cookie = header.split(';')[0];
  }
  const catalogue = async () => (await request('/api/catalogue')).json();
  return { calls, context, request, post, catalogue, login };
}

test('a protected local session is needed, and logout revokes access', async (t) => {
  const { request, post, calls, login, catalogue } = await start(t);
  assert.equal((await request('/api/catalogue')).status, 401);
  assert.equal((await post('/api/connect', { token: fakeToken }, 'https://example.org')).status, 403);
  assert.equal((await post('/api/connect', { token: 'bad\nvalue' })).status, 400);
  assert.deepEqual(calls, []);
  await login();
  const data = await catalogue();
  assert.equal(data.slots.length, 38);
  assert.equal(data.slots[1].id, 900);
  assert(!JSON.stringify(data).includes('private=test'));
  assert(!JSON.stringify(data).includes(fakeToken));
  const video = data.slots[1].kiosk.video;
  assert.match(video, /^\/media\/[a-f0-9]{64}$/);
  assert.equal((await request(video, { headers: { Range: 'bytes=5-10' } })).status, 206);
  assert.equal((await request('/server/service.mjs')).status, 404);
  assert.equal((await request('/media/unknown')).status, 404);
  assert.equal((await request('/api/photo/unlisted')).status, 404);
  assert.equal((await request('/media/https://example.org/movie')).status, 404);
  const b = await request('/assets/projects/exhibition-intro.mp4', { headers: { range: 'bytes=20-54' } });
  assert.equal(b.status, 206);
  assert.equal((await b.arrayBuffer()).byteLength, 35);
  assert.equal((await post('/api/logout')).status, 200);
  assert.equal((await request(video)).status, 401);
  assert.equal((await request('/api/catalogue')).status, 401);
  assert.deepEqual(calls, [COMPANIES]);
});

test('on-demand gallery requests are scoped to published units and coalesced', async (t) => {
  const { request, calls, login, catalogue } = await start(t);
  await login();
  const { extra } = (await catalogue()).slots[1].projects[0];
  const photos = await Promise.all([request(extra), request(extra)]);
  const a = await photos[0].json(),
    b = await photos[1].json();
  assert.match(a.photo, /^\/media\//);
  assert.equal(a.photo, b.photo);
  assert.deepEqual(calls, [COMPANIES, UNITS + '43']);
});

test('invalid refresh keeps the last valid selection, changes are staged, expired sessions clear', async (t) => {
  const { context, post, request, login, catalogue } = await start(t);
  await login();
  const old = await catalogue();
  assert.equal((await (await post('/api/check')).json()).version, old.version);
  context.catalogue = { isSuccess: true, data: {} };
  assert.equal((await post('/api/check')).status, 502);
  assert.deepEqual(await catalogue(), old);
  context.catalogue = { isSuccess: true, data: { companies: [] } };
  assert.notEqual((await (await post('/api/check')).json()).version, old.version);
  assert.equal((await catalogue()).total, 0);
  context.expired = true;
  assert.equal((await post('/api/check')).status, 401);
  assert.equal((await request('/api/catalogue')).status, 401);
});

test('only the two company endpoints can receive the credential', async () => {
  for (const source of [
    'https://example.org',
    UNITS + '../Activity',
    COMPANIES + '?redirect=1',
    UNITS + '0',
  ]) {
    await assert.rejects(readApi(source, fakeToken), (error) => error.status === 400);
  }
  for (const source of [
    'http://example.org/',
    'https://127.0.0.1/',
    'https://[::1]/',
    'https://user:pass@host.example.org/',
    'https://example.org:8443/',
  ]) {
    assert.equal(allowedMedia(new URL(source)), false);
  }
});

test('a restricted optional unit cannot sign the visitor out of the catalogue', async (t) => {
  const { request, context, login, catalogue } = await start(t);
  await login();
  const first = await catalogue();
  context.denyPhoto = true;
  const res = await request(first.slots[1].projects[0].extra);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { photo: '' });
  assert.deepEqual(await catalogue(), first);
});
