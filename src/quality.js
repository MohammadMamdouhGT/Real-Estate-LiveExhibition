// Include iPads that request desktop sites or have a trackpad attached.
export function compactDevice(device, coarsePointer) {
  return coarsePointer || device.deviceMemory < 4 ||
    /iPhone|iPad|iPod|Android/.test(device.userAgent) ||
    (device.platform === 'MacIntel' && device.maxTouchPoints > 1);
}

export function isCompact() {
  return compactDevice(globalThis.navigator ?? {}, globalThis.matchMedia?.('(pointer: coarse)').matches);
}

const resolution = [1, 0.86, 0.73, 0.61];
export function renderScale(width, height, ratio, compact, economy, level = 0) {
  const pixels = economy ? 620000 : compact ? 1040000 : 2050000;
  const area = Math.max(1, width * height);
  const base = Math.min(ratio || 1, economy ? 1 : compact ? 1.5 : 1.65, Math.sqrt(pixels / area));
  // The 3D drawing buffer can shrink. HUD, artwork and texture sizes stay intact.
  return Math.min(base, Math.max(base * resolution[level], Math.sqrt(300000 / area)));
}

// Use sustained frame times to adapt to the actual GPU, including thermal slowdown.
// Ignore tab switches, isolated stalls and the frames that reallocate render targets.
export function frameBudget() {
  let level = 0, elapsed = 0, frames = 0, slow = 0, fast = 0, settle = 0;
  let lastChange = 0, sinceChange = 0, recoveryWindows = 5;
  function reset() {
    frames = elapsed = slow = fast = 0;
    settle = 0.3;
  }
  function sample(dt) {
    if (dt <= 0) {
      reset();
      return false;
    }
    sinceChange += dt;
    if (settle > 0) { settle -= dt; return false; }
    elapsed += Math.min(dt, 0.085);
    frames++;
    if (dt > 0.022) slow++;
    if (elapsed < 1.15) return false;
    const mean = elapsed / frames;
    const taxed = slow >= frames * 0.3 && mean > [0.022, 0.029, 0.037, Infinity][level];
    fast = mean < 0.0186 && slow <= frames * 0.08 ? fast + 1 : 0;
    frames = elapsed = slow = 0;
    const change = taxed ? 1 : level > 0 && fast >= recoveryWindows ? -1 : 0;
    if (!change) return false;
    // Back off repeated attempts to raise resolution at the same bottleneck.
    if (change > 0 && lastChange < 0 && sinceChange < 4)
      recoveryWindows = Math.min(30, recoveryWindows * 2);
    else if (change < 0 && lastChange < 0) recoveryWindows = 5;
    level += change;
    lastChange = change;
    sinceChange = 0;
    reset();
    return true;
  }
  return { sample, reset, get level() { return level; } };
}

// WebGLRenderer.setPixelRatio also sets the canvas size. Resize once per
// actual change, including after rotating the screen or changing quality.
export function drawingBuffer(renderer) {
  let width = 0, height = 0, scale = 0;
  return (w, h, ratio) => {
    if (w === width && h === height && ratio === scale) return;
    width = w;
    height = h;
    scale = ratio;
    renderer.setDrawingBufferSize(w, h, ratio);
  };
}
