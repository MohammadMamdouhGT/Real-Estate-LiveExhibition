import { lookup } from 'node:dns';
import { get } from 'node:https';
import { isIP, BlockList } from 'node:net';
import { pipeline } from 'node:stream/promises';
import { COMPANIES, UNITS } from './catalogue.mjs';

export class ServiceError extends Error {
  constructor(status) {
    super('Service unavailable');
    this.status = status;
  }
}

// Only these two GETs receive the Flutter bearer credential. Never follow redirects.
export async function readApi(url, token) {
  if (url !== COMPANIES && !(url.startsWith(UNITS) && /^[1-9]\d*$/.test(url.slice(UNITS.length))))
    throw new ServiceError(400);
  const response = await fetch(url, {
    headers: { Accept: 'application/json', Authorization: 'Bearer ' + token, 'Cache-Control': 'no-cache' },
    redirect: 'manual',
    signal: AbortSignal.timeout(url === COMPANIES ? 20000 : 8000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new ServiceError([401, 403, 429].includes(response.status) ? response.status : 502);
  }
  const limit = (url === COMPANIES ? 12 : 5) * 1024 * 1024;
  const chunks = [];
  let bytes = 0;
  for await (const piece of response.body) {
    bytes += piece.length;
    if (bytes > limit) throw new ServiceError(502);
    chunks.push(piece);
  }
  return JSON.parse(
    Buffer.concat(chunks)
      .toString('utf8')
      .replace(/^\uFEFF/, ''),
  );
}

// Only catalogue media may be streamed. Pin each socket to a public address
// from its DNS lookup. Cookies and Authorization are never forwarded.
const reserved = new BlockList();
for (const block of [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.0.2.0/24',
  '192.88.99.0/24',
  '192.168.0.0/16',
  '198.18.0.0/15',
  '198.51.100.0/24',
  '203.0.113.0/24',
  '224.0.0.0/3',
]) {
  const [ip, bits] = block.split('/');
  reserved.addSubnet(ip, +bits);
}
function publicLookup(host, options, done) {
  lookup(host, { family: 4, all: true }, (error, answers) => {
    if (error) return done(error);
    const answer = answers.find((a) => !reserved.check(a.address));
    if (!answer) return done(new ServiceError(502));
    done(null, answer.address, 4);
  });
}
export function allowedMedia(url) {
  return (
    url.protocol === 'https:' &&
    !url.username &&
    !url.password &&
    !url.port &&
    url.hostname.includes('.') &&
    !isIP(url.hostname) &&
    !url.hostname.startsWith('[')
  );
}
export async function sendMedia(entry, range, res) {
  let url = new URL(entry.url);
  const abort = new AbortController();
  res.once('close', () => abort.abort());
  for (let i = 0; i < 4; i++) {
    if (!allowedMedia(url)) throw new ServiceError(502);
    const upstream = await new Promise((resolve, reject) => {
      const req = get(
        url,
        {
          agent: false,
          lookup: publicLookup,
          family: 4,
          signal: abort.signal,
          headers: range ? { Range: range } : {},
          timeout: 20000,
        },
        resolve,
      );
      req.on('timeout', () => req.destroy(new ServiceError(504)));
      req.on('error', reject);
    });
    const { statusCode: status, headers: h } = upstream;
    if ([301, 302, 303, 307, 308].includes(status) && h.location) {
      upstream.destroy();
      url = new URL(h.location, url);
      continue;
    }
    let type = (h['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (!type || type === 'application/octet-stream') {
      const ext = url.pathname.split('.').pop().toLowerCase();
      type = new Map(
        Object.entries({
          mp4: 'video/mp4',
          webm: 'video/webm',
          png: 'image/png',
          jpg: 'image/jpeg',
          jpeg: 'image/jpeg',
          webp: 'image/webp',
          avif: 'image/avif',
        }),
      ).get(ext);
    }
    const allowed =
      entry.kind === 'image'
        ? /^image\/(png|jpe?g|gif|webp|bmp|avif|svg\+xml)$/
        : /^video\/(mp4|webm|ogg|quicktime|x-m4v)$/;
    if (![200, 206].includes(status) || !allowed.test(type)) {
      upstream.destroy();
      throw new ServiceError(status === 416 ? 416 : 502);
    }
    const headers = {
      'Content-Type': type,
      'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'",
    };
    for (const key of ['content-length', 'content-range', 'accept-ranges']) if (h[key]) headers[key] = h[key];
    res.writeHead(status, headers);
    await pipeline(upstream, res);
    return;
  }
  throw new ServiceError(502);
}
