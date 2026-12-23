import { assignCatalogue, sites } from './sites.js';
const $ = (id) => document.getElementById(id);
const post = (path) =>
  fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });

export async function connect(tr) {
  // The Pages bundle is compiled without the server session code.
  if (!__PAGES__ && !globalThis.__previewCatalogue && location.pathname !== '/preview')
    return connectLive(tr);
  let catalogue = __PAGES__ ? null : globalThis.__previewCatalogue;
  if (!catalogue) {
    const response = await fetch(__PAGES__ ? './assets/catalogue.json' : '/sample/catalogue.json');
    if (!response.ok) throw Error('The sample catalogue is unavailable.');
    catalogue = await response.json();
  }
  assignCatalogue(catalogue);
  $('check').hidden = true;
  $('disconnect').hidden = __PAGES__ || location.protocol === 'file:';
  if (!$('disconnect').hidden) $('disconnect').onclick = () => location.replace('/');
  $('status').dataset.state = 'preview';
  const render = () => {
    $('status').querySelector('span').textContent = tr('Preview', 'معاينة');
    if (!$('disconnect').hidden) $('disconnect').textContent = tr('Live sign-in', 'الدخول المباشر');
    $('status').title = tr('Sample companies · Directory', 'شركات تجريبية · الدليل');
    $('hallLabel').textContent = tr(
      'TOUR PREVIEW   /   SAMPLE COMPANIES & PROJECTS',
      'معاينة الجولة   /   شركات ومشروعات تجريبية',
    );
  };
  render();
  return render;
}

async function connectLive(tr) {
  const r = await fetch('/api/catalogue');
  if (!r.ok) {
    location.replace('/');
    throw Error('Session unavailable');
  }
  const catalog = await r.json();
  assignCatalogue(catalog);
  const count = sites.filter((s) => !s.empty).length;
  let state = 'ready',
    checking = false;
  function render() {
    const status = $('status');
    status.dataset.state = state;
    status.querySelector('span').textContent = count + ' / 38';
    const labels = {
      ready: tr('Connected', 'متصل'),
      changed: tr('Catalogue updated · Load changes', 'تم تحديث الدليل · تحميل التغييرات'),
      offline: tr('Showing last catalogue · Retry', 'آخر دليل متاح · إعادة المحاولة'),
      expired: tr('Session ended · Reconnect', 'انتهت الجلسة · إعادة الاتصال'),
    };
    const label = labels[state];
    status.title = label + ' · ' + tr('Exhibition directory', 'دليل المعرض');
    status.setAttribute('aria-label', status.title);
    $('update').hidden = state === 'ready';
    $('update').textContent = label;
    $('check').textContent = checking
      ? tr('Checking…', 'جارٍ التحقق…')
      : state === 'changed'
        ? tr('Load changes', 'تحميل التغييرات')
        : state === 'expired'
          ? tr('Reconnect', 'إعادة الاتصال')
          : tr('Refresh', 'تحديث');
    $('check').disabled = checking;
    $('disconnect').textContent = tr('Sign out', 'تسجيل الخروج');
    $('hallLabel').textContent = tr(
      'LIVE REAL ESTATE EXHIBITION   /   ' +
        (catalog.total > 38 ? 'FIRST 38 OF ' + catalog.total + ' COMPANIES' : '38 BOOTHS'),
      'المعرض العقاري المباشر   /   ' + (catalog.total > 38 ? 'أول 38 شركة من ' + catalog.total : '٣٨ جناحًا'),
    );
  }
  const expire = () => {
    state = 'expired';
    render();
  };
  async function check() {
    if (checking || state === 'expired' || state === 'changed') return;
    checking = true;
    render();
    try {
      const r = await post('/api/check');
      if ([401, 403].includes(r.status)) return expire();
      if (!r.ok) throw Error();
      state = (await r.json()).version === catalog.version ? 'ready' : 'changed';
    } catch {
      state = 'offline';
    } finally {
      checking = false;
      render();
    }
  }
  $('update').onclick = $('check').onclick = () => {
    if (state === 'changed' || state === 'expired') location.reload();
    else check();
  };
  $('disconnect').onclick = async () => {
    try {
      await post('/api/logout');
      location.replace('/');
    } catch {
      state = 'offline';
      render();
    }
  };
  addEventListener('expired', expire);
  let last = Date.now();
  function poll() {
    if (document.hidden || Date.now() - last < 59500) return;
    last = Date.now();
    check();
  }
  setInterval(poll, 60000);
  document.addEventListener('visibilitychange', poll);
  render();
  return render;
}
