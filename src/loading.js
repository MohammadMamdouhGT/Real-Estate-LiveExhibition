// Track completed work, including parallel model loads. The last step is the
// first rendered frame, so a slow GPU cannot report completion prematurely.
export function createLoading(tr, doc = document) {
  const get = (id) => doc.getElementById(id);
  const screen = get('load');
  screen.dir = tr('ltr', 'rtl');
  screen.lang = tr('en', 'ar');
  let percent = 0, failed = false;

  function report(value, message) {
    if (failed) return;
    percent = Math.max(percent, Math.min(100, Math.round(value)));
    get('loadTrack').setAttribute('aria-valuenow', String(percent));
    get('loadFill').style.width = percent + '%';
    get('loadPercent').textContent = percent + '%';
    if (message) get('loading').textContent = message;
  }

  // Each callback receives a fraction of its own group, in any completion order.
  function models() {
    const weights = { pavilions: 26, designs: 9, visitors: 27, guide: 3, kiosks: 3, player: 2 };
    const parts = {};
    report(10, tr('Loading booths and visitors…', 'جارٍ تحميل الأجنحة والزوار…'));
    return (name, fraction = 1) => {
      parts[name] = weights[name] * fraction;
      report(10 + Object.values(parts).reduce((a, b) => a + b, 0));
    };
  }
  function error() {
    failed = true;
    get('loadTrack').hidden = get('loadPercent').hidden = true;
    get('loading').textContent = tr(
      'The exhibition couldn’t load. Check your connection and WebGL support.',
      'تعذّر تحميل المعرض. تحقّق من الاتصال ودعم المتصفح لتقنية WebGL.',
    );
    const retry = get('loadRetry');
    retry.hidden = false;
    retry.textContent = tr('Try again', 'إعادة المحاولة');
    retry.onclick = () => location.reload();
  }
  return { report, models, error };
}
