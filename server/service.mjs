import { createServer } from 'node:http';
import { randomBytes, createHmac } from 'node:crypto';
import { createReadStream, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { readApi, sendMedia, allowedMedia, ServiceError } from './transport.mjs';
import { COMPANIES, UNITS, normalize, extraPhoto } from './catalogue.mjs';

const pathOf = (file) => fileURLToPath(new URL('../' + file, import.meta.url));
const mime = {
  js: 'text/javascript',
  json: 'application/json',
  html: 'text/html; charset=utf-8',
  woff2: 'font/woff2',
  gz: 'application/gzip',
  jpg: 'image/jpeg',
  png: 'image/png',
  glb: 'model/gltf-binary',
  mp4: 'video/mp4',
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
};
const cookieName = 'live_real_estate_exhibition';
const cookie = (value) =>
  cookieName + '=' + value + '; Path=/; HttpOnly; SameSite=Strict' + (value ? '' : '; Max-Age=0');
const idle = 20 * 60 * 1000;
const secret = () => randomBytes(32).toString('hex');

function reply(res, status, value = {}) {
  if (res.destroyed) return;
  if (res.headersSent) {
    res.destroy();
    return;
  }
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(value));
}

async function file(res, path, range) {
  const file = pathOf(path);
  const size = statSync(file).size;
  let start = 0,
    end = size - 1;
  if (range) {
    const [a, b] = range.slice(6).split('-');
    start = a ? Number(a) : Math.max(0, size - Number(b));
    end = a && b ? Math.min(end, Number(b)) : end;
    if (start > end) {
      res.setHeader('Content-Range', 'bytes */' + size);
      return reply(res, 416);
    }
    res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
  }
  res.writeHead(range ? 206 : 200, {
    'Content-Type': mime[path.split('.').pop()] || 'application/octet-stream',
    'Accept-Ranges': 'bytes',
    'Content-Length': end - start + 1,
  });
  await pipeline(createReadStream(file, { start, end }), res);
}

async function credential(req) {
  let body = '';
  for await (const part of req) {
    body += part.toString('utf8');
    if (body.length > 16384) throw new ServiceError(400);
  }
  let token;
  try {
    token = JSON.parse(body).token;
  } catch {}
  if (typeof token !== 'string') throw new ServiceError(400);
  token = token.trim().replace(/^Bearer[ \t]+/i, '');
  if (!/^[\x21-\x7E]{1,12288}$/.test(token)) throw new ServiceError(400);
  return token;
}

function snapshot(payload, key) {
  const files = new Map(),
    units = new Map();
  const media = (url, kind) => {
    if (!allowedMedia(new URL(url))) return '';
    const path =
      '/media/' +
      createHmac('sha256', key)
        .update(kind + url)
        .digest('hex');
    files.set(path, { url, kind });
    return path;
  };
  const data = normalize(payload, media);
  for (const company of data.slots) {
    for (const p of company?.projects || []) {
      p.extra = p.unitId ? '/api/photo/' + p.key : null;
      if (p.extra) units.set(p.extra, p);
    }
  }
  data.version = createHmac('sha256', key).update(JSON.stringify(data)).digest('hex');
  return { data, files, units, media, photos: new Map() };
}

export function makeServer({ api = readApi, stream = sendMedia } = {}) {
  const sessions = new Map();
  const publicFiles = new Map([
    ['/font.woff2', 'vendor/manrope.woff2'],
    ['/skyline.jpg', 'assets/skyline.jpg'],
    ['/connect.js', 'src/connect.js'],
  ]);
  const files = new Map([['/app.js', 'dist/app.js']]);
  for (const p of readdirSync(pathOf('assets/'), { recursive: true })) {
    const name = 'assets/' + p.replaceAll('\\', '/');
    if (statSync(pathOf(name)).isFile()) files.set('/' + name, name);
  }
  // The public preview only uses files included in the package. API responses
  // and the /media/ namespace remain behind the local sign-in.
  publicFiles.set('/preview', 'dist/index.html');
  publicFiles.set('/sample/catalogue.json', 'preview/catalogue.json');
  for (const item of readdirSync(pathOf('preview/'), { recursive: true })) {
    const name = item.replaceAll('\\', '/');
    if (!name.endsWith('.json') && statSync(pathOf('preview/' + name)).isFile())
      files.set('/assets/' + name, 'preview/' + name);
  }
  function forget(id) {
    const s = sessions.get(id);
    if (s) {
      s.token = '';
      s.key = '';
      sessions.delete(id);
    }
  }
  const timer = setInterval(() => {
    for (const [id, s] of sessions) if (Date.now() - s.last > idle) forget(id);
  }, 30000).unref();
  const server = createServer((req, res) =>
    handle(req, res).catch((error) => reply(res, error instanceof ServiceError ? error.status : 502)),
  );
  server.on('close', () => {
    clearInterval(timer);
    for (const id of sessions.keys()) forget(id);
  });
  async function handle(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' blob: data:; worker-src blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    );
    const host = '127.0.0.1:' + server.address().port;
    const h = req.headers,
      path = req.url,
      post = req.method === 'POST';
    if (
      h.host !== host ||
      (h.origin && h.origin !== 'http://' + host) ||
      (h['sec-fetch-site'] && !['none', 'same-origin'].includes(h['sec-fetch-site']) && path !== '/')
    )
      return reply(res, 403);
    if (post) {
      if (h.origin !== 'http://' + host || h['content-type'] !== 'application/json') return reply(res, 403);
    } else if (req.method !== 'GET') return reply(res, 405);
    const range = h.range;
    if (range && !/^bytes=(?:\d{1,15}-\d{0,15}|-\d{1,15})$/.test(range)) return reply(res, 416);
    const id = (h.cookie || '')
      .split(';')
      .map((s) => s.trim())
      .find((v) => v.startsWith(cookieName + '='))
      ?.slice(cookieName.length + 1);
    if (id && Date.now() - sessions.get(id)?.last > idle) forget(id);
    const session = sessions.get(id);
    if (!post && path === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (!post && path === '/') return file(res, session ? 'dist/index.html' : 'src/connect.html');
    if (!post && publicFiles.has(path)) return file(res, publicFiles.get(path), range);
    if (!post && path === '/ready') return reply(res, 200, { app: 'Live Real Estate Exhibition' });
    if (post && path === '/api/logout') {
      forget(id);
      res.setHeader('Set-Cookie', cookie(''));
      return reply(res, 200);
    }
    if (post && path === '/api/connect') {
      const token = await credential(req);
      const key = secret(),
        newId = secret();
      const catalog = snapshot(await api(COMPANIES, token), key);
      if (res.destroyed) return;
      forget(id);
      sessions.set(newId, { key, token, catalog, last: Date.now() });
      res.setHeader('Set-Cookie', cookie(newId));
      return reply(res, 200, { total: catalog.data.total });
    }
    if (!post && files.has(path)) return file(res, files.get(path), range);
    if (!session) return reply(res, 401);
    session.last = Date.now();
    const { catalog } = session;
    if (!post && path === '/api/catalogue') {
      if (session.pending) {
        session.catalog = session.pending;
        session.pending = null;
      }
      return reply(res, 200, session.catalog.data);
    }
    try {
      if (post && path === '/api/check') {
        session.check ??= api(COMPANIES, session.token)
          .then((data) => snapshot(data, session.key))
          .finally(() => (session.check = null));
        const next = await session.check;
        if (!sessions.has(id)) return reply(res, 401);
        session.pending = next.data.version === session.catalog.data.version ? null : next;
        return reply(res, 200, { version: next.data.version });
      }
      if (!post && catalog.units.has(path)) {
        const p = catalog.units.get(path);
        if (!catalog.photos.has(path)) {
          const task = api(UNITS + p.unitId, session.token)
            .then((data) => extraPhoto(data, p, catalog.media))
            .catch(() => {
              // A unit may be restricted even when the catalogue is authorized.
              // A missing extra photo must not end the exhibition session.
              catalog.photos.delete(path);
              return '';
            });
          catalog.photos.set(path, task);
        }
        const photo = await catalog.photos.get(path);
        return sessions.has(id) ? reply(res, 200, { photo }) : reply(res, 401);
      }
      if (!post && catalog.files.has(path)) return await stream(catalog.files.get(path), range, res);
      return reply(res, 404);
    } catch (error) {
      if ([401, 403].includes(error.status)) forget(id);
      throw error;
    }
  }
  return server;
}
