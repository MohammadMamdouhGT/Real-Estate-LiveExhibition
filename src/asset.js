const cache = new Map();
function embedded(name) {
  const assets = globalThis.__galleryAssets;
  if (!assets) return './assets/' + name;
  if (!cache.has(name)) {
    if (!assets[name]) throw Error('Missing asset ' + name);
    const mime = {
      jpg: 'image/jpeg',
      png: 'image/png',
      wav: 'audio/wav',
      mp3: 'audio/mpeg',
      glb: 'model/gltf-binary',
      mp4: 'video/mp4',
      gz: 'application/gzip',
    }[name.split('.').pop()];
    const data = assets[name],
      chunks = [];
    for (let i = 0; i < data.length; i += 131072) {
      const encoded = data.slice(i, i + 131072);
      if (Uint8Array.fromBase64) {
        chunks.push(Uint8Array.fromBase64(encoded));
        continue;
      }
      const part = atob(encoded),
        a = new Uint8Array(part.length);
      for (let j = 0; j < a.length; j++) a[j] = part.charCodeAt(j);
      chunks.push(a);
    }
    cache.set(name, URL.createObjectURL(new Blob(chunks, { type: mime })));
    delete assets[name];
  }
  return cache.get(name);
}

export function asset(name) {
  if (!name) return '';
  if (globalThis.__galleryAssets) return embedded(name);
  if (/^\/media\/[a-f0-9]{64}$/.test(name)) return name;
  if (!/^[a-zA-Z0-9_./ -]+$/.test(name) || name.includes('..') || name.startsWith('/'))
    throw Error('Unrecognized asset');
  const revised = name.startsWith('guests/') || /^booths\/(Marina|Azure|Coastal)\.(glb\.gz(\.raw)?|png)$/.test(name);
  const version = typeof __PAGES__ !== 'undefined' && __PAGES__ && revised ? '?v=2' : '';
  return './assets/' + name + version;
}

// Some static hosts serve .gz as an already decoded HTTP response.
export async function modelBytes(name) {
  const needsRaw = typeof __PAGES__ !== 'undefined' && __PAGES__ && name.endsWith('.gz') &&
    (typeof DecompressionStream !== 'function' || typeof Blob.prototype.stream !== 'function');
  const response = await fetch(asset(needsRaw ? name + '.raw' : name));
  if (!response.ok) throw Error('Missing model ' + name);
  if (needsRaw) return response.arrayBuffer();
  const file = await response.blob();
  const [a, b] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (a !== 31 || b !== 139) return file.arrayBuffer();
  return new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export function logoFor(img, site) {
  img.hidden = !site.logo;
  img.onerror = () => (img.hidden = true);
  if (site.logo) img.src = asset(site.logo);
  else img.removeAttribute('src');
}
