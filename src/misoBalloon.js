// The waiting sprite is the same Miso wave atlas used by the tour.
// Project the live rig into the HUD so the bubble returns from its last position.
export function misoBalloon(button, root, camera, fx) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const point = root.position.clone();
  const flips = ['MisoBounce', 'MisoTrill', 'MisoChirp'];
  let returning, elapsed = 0, nextFlip = 6, flip = 0, spin = 1;
  function release() {
    returning?.cancel();
    returning = null;
    elapsed = 0;
    nextFlip = 6;
    spin = 1;
  }
  function recall() {
    if (!root.visible) return;
    const box = button.getBoundingClientRect();
    if (!box.width || reduced.matches || !button.animate) {
      fx('MisoTuck', 0.32);
      return;
    }
    point.copy(root.position).project(camera);
    const visible = Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1 && Math.abs(point.z) <= 1;
    const dx = visible ? (point.x + 1) * innerWidth / 2 - box.x - box.width / 2 : 0;
    const dy = visible ? (1 - point.y) * innerHeight / 2 - box.y - box.height / 2 : -30;
    fx('MisoInflate', 0.43);
    const delta = (x, y, size) => 'translate(' + x + 'px,' + y + 'px) scale(' + size + ')';
    const flight = returning = button.animate([
      { transform: delta(dx, dy, .48), opacity: .6 },
      { transform: delta(dx, dy - 12, 1.27), opacity: 1, offset: .32 },
      { transform: delta(dx * .55, dy * .55 - 44, 1.1), offset: .61 },
      { transform: delta(0, 0, 1) },
    ], { duration: 1320, easing: 'ease-in-out' });
    flight.onfinish = () => {
      if (returning !== flight) return;
      returning = null;
      fx('MisoTuck', 0.37);
    };
  }
  function update(dt, active) {
    if (!active || !root.visible || reduced.matches) return;
    elapsed += dt;
    if (elapsed >= nextFlip) {
      spin = 0;
      nextFlip = elapsed + 9.5;
      fx(flips[flip++ % flips.length], 0.29);
    }
    if (spin < 1) {
      spin = Math.min(1, spin + dt / .86);
      root.rotation.z += 2 * Math.PI * spin * spin * (3 - 2 * spin);
    }
  }
  return { release, recall, update };
}
