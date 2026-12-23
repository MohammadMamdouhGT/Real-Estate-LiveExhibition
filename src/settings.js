const channels = {
  master: ['Master', 'الرئيسي'],
  music: ['Music', 'الموسيقى'],
  ambience: ['Crowd', 'أصوات الزوار'],
  effects: ['Effects', 'المؤثرات'],
  footsteps: ['Footsteps', 'الخطوات'],
  voice: ['Miso & greetings', 'ميسو والترحيب'],
  film: ['Videos', 'الفيديو'],
};
const $ = (id) => document.getElementById(id);
const storageKey = 'exhibition.controls.v1';

export function createSettings({ tr, audio, resize, pause, language, setFast, isFast }) {
  const panel = $('tourSettings');
  let options = {};
  try { options = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch {}
  $('sensitivity').value = Number.isFinite(options.look) ? options.look : 100;
  $('economy').checked = options.eco === true;
  function updateControls() {
    const look = Number($('sensitivity').value);
    $('sensitivity').nextElementSibling.value = look + '%';
    try { localStorage.setItem(storageKey, JSON.stringify({ look, eco: $('economy').checked })); } catch {}
  }
  $('sensitivity').oninput = updateControls;
  $('sensitivity').nextElementSibling.value = $('sensitivity').value + '%';
  $('economy').onchange = () => { updateControls(); resize(); };
  $('fastMode').onchange = () => setFast($('fastMode').checked);
  $('languageChoice').onclick = language;
  $('soundEnabled').onchange = () => {
    audio.setEnabled($('soundEnabled').checked);
    if (audio.enabled) audio.fx('MisoChirp', 0.26);
  };
  const sliders = Object.entries(channels).map(([key, label]) => {
    const row = document.createElement('label');
    row.className = 'mixRow';
    const title = document.createElement('span'), input = document.createElement('input');
    const value = document.createElement('output');
    Object.assign(input, { type: 'range', id: 'mix-' + key, min: 0, max: 100, step: 1, dir: 'ltr' });
    value.setAttribute('for', input.id);
    input.oninput = () => audio.setVolume(key, Number(input.value) / 100);
    row.append(title, input, value);
    $('mixSliders').append(row);
    return { key, label, title, input, value };
  });
  function soundUI() {
    for (const id of ['visitSound', 'sound']) {
      const button = $(id);
      if (!button) continue;
      button.title = audio.enabled ? tr('Mute sound (M)', 'كتم الصوت (M)') : tr('Turn on sound (M)', 'تشغيل الصوت (M)');
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', String(audio.enabled));
      button.querySelector('use').setAttribute('href', audio.enabled ? '#music' : '#muted');
    }
    $('soundEnabled').checked = audio.enabled;
    for (const { key, input, value } of sliders) {
      input.value = Math.round(audio.levels[key] * 100);
      value.value = input.value + '%';
    }
  }
  audio.onChange(soundUI);
  function localize() {
    panel.querySelector('.close').setAttribute('aria-label', tr('Close', 'إغلاق'));
    for (const [id, en, ar] of [
      ['settings', 'Settings', 'الإعدادات'], ['soundSettings', 'Sound settings', 'إعدادات الصوت'],
      ['quickSearch', 'Search companies and projects (/)', 'ابحث عن شركة أو مشروع (/)'],
      ['miso', 'Call or return Miso', 'استدعاء ميسو أو إعادته'],
    ]) {
      $(id).title = tr(en, ar);
      $(id).setAttribute('aria-label', $(id).title);
    }
    $('settingsTitle').textContent = tr('Settings', 'الإعدادات');
    $('showGeneral').querySelector('span').textContent = tr('Tour', 'الجولة');
    $('showMix').querySelector('span').textContent = tr('Sound', 'الصوت');
    $('languageLabel').textContent = tr('Language', 'اللغة');
    $('languageChoice').textContent = tr('العربية', 'English');
    $('qualityLabel').textContent = tr('Lower rendering resolution', 'خفض دقة العرض');
    $('speedLabel').textContent = tr('Fast walk', 'المشي السريع');
    $('sensitivityLabel').textContent = tr('Look sensitivity', 'حساسية النظر');
    $('soundLabel').textContent = tr('Sound on', 'تشغيل الصوت');
    $('settingsHint').textContent = matchMedia('(pointer: coarse)').matches
      ? tr('Use the joystick to walk. Drag anywhere else to look around.', 'استخدم عصا التحكم للمشي واسحب في أي مكان آخر للنظر حولك.')
      : tr('Walk with WASD, hold Shift to speed up and drag to look around. Press B for the map or C to switch character.',
        'تحرّك باستخدام WASD واضغط Shift للإسراع واسحب للنظر حولك. اضغط B للخريطة أو C لتغيير الشخصية.');
    $('mapLabel').textContent = tr('Dubai map data', 'بيانات خريطة دبي');
    for (const { title, label } of sliders) title.textContent = tr(...label);
    soundUI();
  }
  function tab(mix) {
    $('generalControls').hidden = mix;
    $('mixControls').hidden = !mix;
    $('showGeneral').setAttribute('aria-pressed', String(!mix));
    $('showMix').setAttribute('aria-pressed', String(mix));
    panel.scrollTop = 0;
  }
  function open(mix) {
    pause();
    $('fastMode').checked = isFast();
    tab(mix);
    panel.showModal();
  }
  $('settings').onclick = () => open(false);
  $('soundSettings').onclick = () => open(true);
  $('showGeneral').onclick = () => tab(false);
  $('showMix').onclick = () => tab(true);
  return {
    localize,
    get sensitivity() { return Number($('sensitivity').value) / 100; },
    get economy() { return $('economy').checked; },
  };
}
