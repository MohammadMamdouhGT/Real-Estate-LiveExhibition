// All five Unity Premium_Kiosk frames share this local coordinate system.
// Positive depth faces the visitor. The booth transform already includes the deck.
export const kioskScale = 84 / 215.775;
const pitch = -8 * Math.PI / 180;
const sin = Math.sin(pitch), cos = Math.cos(pitch);

export function kioskLayout(site) {
  function panel(up, out, w, h, depth = 0) {
    const front = kioskScale * (up * sin + out * cos);
    return {
      ...site.front(site.kioskFront + front, site.kioskSide),
      y: site.deckY + kioskScale * (4.15 + up * cos - out * sin),
      width: w * kioskScale,
      height: h * kioskScale,
      depth: depth * kioskScale,
      pitch,
      yaw: site.a,
    };
  }
  return {
    screen: panel(0, 0.205, 5.6, 3.15),
    // The button mesh crops the outer 9 pixels of the 1024 × 196 artwork.
    button: panel(-2.08, 0.205, 3.82 * (1006 / 1024), 0.73 * (178 / 196)),
    // Recess the frame hit volume to the graphite face, behind both controls.
    frame: panel(-0.415, -0.045, 5.98, 4.38, 0.44),
  };
}
