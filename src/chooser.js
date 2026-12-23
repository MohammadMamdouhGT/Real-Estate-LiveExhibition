import { roster } from './player.js';
import { asset } from './asset.js';

const icon = (path) => '<svg aria-hidden="true" viewBox="0 0 24 24">' + path + '</svg>';
const globe = icon(
  '<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12h20"/>',
);
const eye = icon(
  '<path d="M1.5 12S5.5 4.8 12 4.8 22.5 12 22.5 12 18.5 19.2 12 19.2 1.5 12 1.5 12Z"/><circle cx="12" cy="12" r="3.4"/>',
);
const man = icon(
  '<path d="M7 9V6.5A5 5 0 0 1 12 2h4.5l-.7 1.8L17 6v3a5 5 0 0 1-10 0ZM7 7l5-2 4.7 2M3 22v-1c0-2.1 2.3-3.6 5.6-4.4L12 21l3.4-4.4C18.7 17.4 21 19 21 21v1"/>',
);
const woman = icon(
  '<path d="M5.5 15V9a6.5 6.5 0 0 1 13 0v6M8 8l3.5-2L16 8v2a4 4 0 0 1-8 0ZM3 22c.4-2.9 2.6-4.7 6.4-5.4a3.1 3.1 0 0 0 5.2 0c3.8.7 6 2.5 6.4 5.4"/>',
);
const arrow = icon('<path d="M4 12h16m-7-7 7 7-7 7"/>');
const check = icon('<path d="m5 12 4 4L19 6"/>');

export function chooser({ player, tr, setArabic, onSelect }) {
  const dialog = document.createElement('dialog');
  dialog.id = 'chooseVisitor';
  dialog.setAttribute('aria-labelledby', 'visitTitle');
  dialog.setAttribute('aria-describedby', 'visitDescription');
  dialog.innerHTML =
    '<div class="visitHead"><i class="exhibitionLogo" aria-hidden="true"></i><strong id="visitBrand"></strong><button id="visitSound"><svg><use href="#muted"/></svg></button><button id="visitLanguage">' +
    globe +
    '<span></span></button><button id="visitClose" hidden>×</button></div>' +
    '<h2 id="visitTitle"></h2><p id="visitDescription"></p>' +
    '<div class="visitModes"><button id="visitSolo" data-player="solo">' +
    eye +
    '<span></span></button>' +
    '<div id="visitGroups" role="group"><button id="visitMen">' +
    man +
    '<span></span></button><button id="visitWomen">' +
    woman +
    '<span></span></button></div></div>' +
    '<div id="visitCards" role="group"></div><div id="visitStatus" role="status" aria-live="polite"></div>';
  document.body.append(dialog);
  const get = (s) => dialog.querySelector('#visit' + s);
  const set = (s, v) => (get(s).textContent = v);
  const caption = (s, v) => (get(s).querySelector('span').textContent = v);
  let selected = null,
    female = false,
    busy = false,
    failed = false;
  const cards = roster.map((person) => {
    const card = document.createElement('button');
    card.dataset.player = person.id;
    card.innerHTML = '<img alt="" width="512" height="384"><span><b></b><i></i></span>';
    const img = card.querySelector('img');
    img.src = asset('players/' + person.id + '.png');
    img.onerror = () => {
      img.hidden = true;
    };
    card.onclick = () => choose(person.id);
    get('Cards').append(card);
    return { person, card };
  });

  function localize() {
    const rtl = tr(false, true);
    dialog.dir = rtl ? 'rtl' : 'ltr';
    dialog.lang = rtl ? 'ar' : 'en';
    set('Brand', tr('LIVE REAL ESTATE EXHIBITION', 'المعرض العقاري المباشر'));
    set('Title', tr('Choose your visitor', 'اختر شخصيتك'));
    set(
      'Description',
      tr(
        'Explore in first person with Solo, or select a portrait to control that visitor.',
        'تجوّل من منظورك الخاص أو اختر صورة للتحكم في الشخصية خلال الجولة.',
      ),
    );
    caption('Language', tr('عربي', 'EN'));
    get('Language').lang = rtl ? 'en' : 'ar';
    get('Language').setAttribute('aria-label', tr('التبديل إلى العربية', 'Switch to English'));
    get('Close').setAttribute('aria-label', tr('Close', 'إغلاق'));
    get('Close').hidden = !selected;
    caption('Solo', tr('Solo view', 'عرض منفرد'));
    get('Solo').setAttribute('aria-pressed', String(selected === 'solo'));
    caption('Men', tr('Men', 'رجال'));
    caption('Women', tr('Women', 'نساء'));
    get('Groups').setAttribute('aria-label', tr('Visitor category', 'فئة الزائر'));
    get('Men').setAttribute('aria-pressed', String(!female));
    get('Women').setAttribute('aria-pressed', String(female));
    get('Cards').setAttribute('aria-label', female ? tr('Women', 'نساء') : tr('Men', 'رجال'));
    for (const { person, card } of cards) {
      card.hidden = person.female !== female;
      const active = person.id === selected;
      card.setAttribute('aria-pressed', String(active));
      card.querySelector('b').textContent = tr('Visitor ' + person.number, 'زائر ' + '٠١٢٣'[person.number]);
      card.querySelector('i').innerHTML = active ? check : arrow;
    }
    get('Status').classList.toggle('visitError', failed);
    set(
      'Status',
      failed
        ? tr(
            'Could not load this visitor. Try another or use Solo view.',
            'تعذّر تحميل الشخصية. اختر شخصية أخرى أو استخدم العرض المنفرد.',
          )
        : busy
          ? tr('Preparing your tour…', 'جارٍ تجهيز جولتك…')
          : selected
            ? tr('Switch views at your current location.', 'يمكنك تغيير المنظور مع البقاء في موقعك الحالي.')
            : tr('You can change your visitor during the tour.', 'يمكنك تغيير شخصيتك أثناء الجولة.'),
    );
  }
  function setBusy(value) {
    busy = value;
    dialog.setAttribute('aria-busy', String(value));
    for (const control of dialog.querySelectorAll('button')) control.disabled = value;
    localize();
  }
  async function choose(id) {
    if (busy) return;
    failed = false;
    setBusy(true);
    try {
      if ((await player.select(id)) === false) throw Error('Selection superseded');
    } catch {
      failed = true;
      setBusy(false);
      dialog.querySelector('[data-player="' + id + '"]').focus({ preventScroll: true });
      return;
    }
    selected = id;
    dialog.close();
    setBusy(false);
    onSelect(id);
  }
  function category(value) {
    female = value;
    failed = false;
    localize();
  }
  get('Men').onclick = () => category(false);
  get('Women').onclick = () => category(true);
  get('Language').onclick = () => {
    setArabic(tr(true, false));
    localize();
  };
  get('Solo').onclick = () => choose('solo');
  get('Sound').onclick = () => document.getElementById('sound').click();
  get('Close').onclick = () => {
    if (selected && !busy) dialog.close();
  };
  dialog.addEventListener('cancel', (event) => {
    if (!selected || busy) event.preventDefault();
  });
  dialog.onclick = (e) => {
    if (!selected || busy || e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dialog.close();
  };
  return {
    localize,
    open() {
      if (dialog.open || busy) return;
      female = !!roster.find((r) => r.id === selected)?.female;
      failed = false;
      localize();
      dialog.showModal();
      dialog.scrollTop = 0;
      const active = dialog.querySelector('[data-player="' + selected + '"]');
      (active || get('Solo')).focus({ preventScroll: true });
    },
  };
}
