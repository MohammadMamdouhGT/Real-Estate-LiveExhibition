import { asset } from './asset.js';
import { projectsFor, profileFor, ensurePhotos } from './projects.js';
import { modelView } from './modelView.js';

const $ = (id) => document.getElementById(id);
const text = (id, value) => ($(id).textContent = value);
const caption = (id, value) => ($(id).querySelector('span').textContent = value);
const wrap = (n, length) => (length ? ((n % length) + length) % length : 0);

function element(tag, value = '') {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

function setImage(img, path) {
  img.hidden = !path;
  if (!path) img.removeAttribute('src');
  else img.src = asset(path);
}

export function portfolio({ tr, models, environment, displays, currentName, showWall, film }) {
  const dialog = $('portfolio'),
    full = $('photoViewer'),
    cover = $('cover');
  const viewer = modelView($('stage3D'), models, environment);
  let site,
    record,
    projects,
    index = 0,
    photo = 0,
    tab,
    offset = 0;
  const local = (en, ar) => tr(en || ar, ar || en) || '';
  const items = $('choices');
  const companyTab = element('button');
  companyTab.id = 'companyTab';
  companyTab.onclick = () => selectTab('company');
  $('projectTabs').append(companyTab);
  const companyPanel = element('section');
  companyPanel.id = 'companyPanel';
  $('projectPanel').after(companyPanel);
  const empty = element('p');
  empty.id = 'projectEmpty';
  $('projectPanel').prepend(empty);
  const imageStatus = element('span');
  imageStatus.id = 'imageStatus';
  cover.after(imageStatus);

  function photoControls(parent, prefix) {
    const bar = element('div'),
      prev = element('button', '‹'),
      next = element('button', '›');
    const count = element('span');
    bar.className = 'photoControls';
    prev.id = prefix + 'Prev';
    next.id = prefix + 'Next';
    count.id = prefix + 'Count';
    count.dir = 'ltr';
    count.setAttribute('aria-live', 'polite');
    prev.onclick = () => showPhoto(photo - 1);
    next.onclick = () => showPhoto(photo + 1);
    bar.append(prev, count, next);
    parent.append(bar);
    return (n) => {
      bar.hidden = n < 2;
      count.textContent = photo + 1 + ' / ' + n;
      prev.setAttribute('aria-label', tr('Previous photo', 'الصورة السابقة'));
      next.setAttribute('aria-label', tr('Next photo', 'الصورة التالية'));
    };
  }

  const updateCount = photoControls($('property'), 'photo');
  const updateFullCount = photoControls(full, 'fullPhoto');
  cover.onerror = () => {
    if (!cover.getAttribute('src')) return;
    cover.hidden = true;
    imageStatus.hidden = false;
    imageStatus.textContent = tr('Photo unavailable', 'الصورة غير متاحة');
    if (full.open) full.close();
  };

  function showPhoto(n) {
    const p = projects[index];
    if (!p) return;
    photo = wrap(n, p.photos.length);
    const path = p.photos[photo] || p.cover;
    imageStatus.hidden = !!path;
    imageStatus.textContent = tr('No photos available', 'لا توجد صور متاحة');
    cover.alt = local(p.name, p.ar);
    cover.title = tr('View full image', 'عرض الصورة كاملة');
    setImage(cover, path);
    if (full.open) {
      $('fullCover').alt = cover.alt;
      setImage($('fullCover'), path);
    }
    updateCount(p.photos.length);
    updateFullCount(p.photos.length);
    displays.change(site.i, index, photo);
  }

  function choose(i, initialPhoto = 0) {
    index = wrap(i, projects.length);
    const p = projects[index];
    $('property').hidden = !p;
    empty.hidden = !!p;
    $('watch').hidden = !p?.video;
    if (!p) {
      setImage(cover, '');
      cover.alt = '';
      text('projectName', '');
      text('location', '');
      text('position', '');
      return;
    }
    text('projectName', local(p.name, p.ar));
    text('location', local(p.place, p.placeAr));
    text('position', tr('PROJECT  ', 'المشروع  ') + (index + 1) + ' / ' + projects.length);
    for (const [j, b] of Array.from(items.children).entries())
      b.setAttribute('aria-pressed', String(index === j));
    const selected = items.children[index];
    const y = selected.offsetTop;
    if (y < items.scrollTop) items.scrollTop = y;
    else if (y + selected.offsetHeight > items.scrollTop + items.clientHeight)
      items.scrollTop = y + selected.offsetHeight - items.clientHeight;
    showPhoto(initialPhoto);
    // An optional unit attachment may arrive after a visitor switches booths.
    if (p.extra)
      ensurePhotos(p)
        .then(() => {
          if (!dialog.open || projects[index] !== p || !selected.isConnected) return;
          setImage(selected.querySelector('img'), p.cover);
          showPhoto(photo);
        })
        .catch(() => {
          // Existing project photos still work if the optional attachment fails.
        });
  }

  function selectTab(name) {
    tab = name;
    for (const key of ['project', 'model', 'company']) {
      $(key + 'Tab').setAttribute('aria-pressed', String(key === tab));
      $(key + 'Panel').hidden = key !== tab;
    }
    $('showOnWall').hidden = !projects.length;
    text(
      'showOnWall',
      tab !== 'project' ? tr('View projects', 'عرض المشروعات') : tr('Go to display', 'الذهاب للشاشة'),
    );
    if (tab === 'model') {
      viewer.show(site, offset, tr(false, true));
      text(
        'modelTip',
        tr(
          'Illustrative model  ·  Drag to rotate  ·  Pinch or scroll to zoom  ·  Double-click to reset',
          'مجسم توضيحي  ·  اسحب للتدوير  ·  قرّب بإصبعين  ·  انقر مرتين لإعادة الضبط',
        ),
      );
    } else viewer.close();
  }
  $('modelTab').onclick = () => selectTab('model');
  $('projectTab').onclick = () => selectTab('project');
  $('showOnWall').onclick = () => {
    if (tab !== 'project') return selectTab('project');
    displays.change(site.i, index, photo);
    dialog.close();
    showWall(site.i);
  };
  $('watch').onclick = () => {
    const p = projects[index];
    if (p?.video) film(p);
  };

  function enableSwipe(img, click) {
    let start = null,
      moved = false;
    img.draggable = false;
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.onpointerdown = (e) => {
      if (!e.isPrimary) return;
      start = e.clientX;
      moved = false;
      img.setPointerCapture(e.pointerId);
    };
    img.onpointercancel = () => (start = null);
    img.onpointerup = (e) => {
      if (!e.isPrimary || start === null) return;
      const dx = e.clientX - start;
      start = null;
      moved = Math.abs(dx) > 34;
      if (!moved) return;
      const dir = (dx < 0 ? 1 : -1) * tr(1, -1);
      if (projects[index].photos.length > 1) showPhoto(photo + dir);
      else if (!full.open) choose(index + dir);
    };
    img.onclick = () => {
      if (!moved) click();
    };
    img.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        click();
      }
    };
  }
  enableSwipe(cover, () => {
    if (cover.hidden) return;
    $('fullCover').src = cover.src;
    $('fullCover').alt = cover.alt;
    full.showModal();
  });
  enableSwipe($('fullCover'), () => full.close());
  full.onclose = () => $('fullCover').removeAttribute('src');
  dialog.onclose = () => viewer.close();
  dialog.onkeydown = full.onkeydown = (e) => {
    if (tab !== 'project' || !projects.length || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const dir = (e.key === 'ArrowRight' ? 1 : -1) * tr(1, -1);
      if (full.open || e.target.closest('.photoControls') || projects.length === 1) showPhoto(photo + dir);
      else choose(index + dir);
    }
  };

  function profile() {
    companyPanel.replaceChildren();
    const description = local(record.description, record.descriptionAr);
    if (description) companyPanel.append(element('p', description));
    const fields = element('dl');
    function add(key, value) {
      if (!key || !value) return;
      fields.append(element('dt', key), element('dd', value));
    }
    add(tr('Years of experience', 'سنوات الخبرة'), record.yearsOfExperience);
    add(tr('Projects', 'المشروعات'), record.projectCount);
    add(tr('Users', 'المستخدمون'), record.userCount);
    add(tr('Offers', 'العروض'), record.offersCount);
    if (record.maxDiscountPercent) add(tr('Maximum discount', 'أقصى خصم'), record.maxDiscountPercent + '%');
    for (const d of record.details || []) add(d.key, d.value);
    if (fields.children.length) companyPanel.append(fields);
    if (record.kiosk?.video && !record.kiosk.fallback) {
      const play = element('button', tr('Play company video', 'شاهد فيديو الشركة'));
      play.id = 'companyVideo';
      play.onclick = () =>
        film({
          name: record.name,
          ar: record.ar || record.name,
          place: '',
          placeAr: '',
          video: record.kiosk.video,
        });
      companyPanel.append(play);
    }
    companyTab.hidden = !companyPanel.children.length;
    companyTab.textContent = tr('Company', 'الشركة');
    text(
      'offerNote',
      record.offersCount
        ? tr('Offers  ·  ', 'العروض  ·  ') +
            record.offersCount +
            (record.maxDiscountPercent
              ? tr('  ·  Up to ', '  ·  خصم حتى ') + record.maxDiscountPercent + '%'
              : '')
        : '',
    );
  }

  function open(s, kind = 'projects', at = 0) {
    if (!s || (s.empty && kind !== 'model')) return;
    site = s;
    record = profileFor(site) || {};
    projects = projectsFor(site);
    offset = kind === 'model' ? at : 0;
    text('company', currentName(site));
    $('companyLogo').onerror = () => ($('companyLogo').hidden = true);
    setImage($('companyLogo'), record.logo);
    text(
      'projectLabel',
      tr(
        'HALL ' + site.hall + '    /    BOOTH ' + site.number,
        'القاعة ' + site.hall + '    /    الجناح ' + site.number,
      ),
    );
    $('projectTabs').hidden = !!site.empty;
    caption('projectTab', tr('Projects (' + projects.length + ')', 'المشروعات (' + projects.length + ')'));
    caption('modelTab', tr('3D model', 'المجسم'));
    caption('watch', tr('Play film', 'عرض الفيديو'));
    $('watch').setAttribute('aria-label', tr('Play film', 'عرض الفيديو'));
    for (const d of [dialog, full])
      d.querySelector('.close').setAttribute('aria-label', tr('Close', 'إغلاق'));
    empty.textContent = tr(
      'No projects listed for this company yet.',
      'لا توجد مشروعات مدرجة لهذه الشركة حاليًا.',
    );
    profile();
    items.replaceChildren();
    items.hidden = projects.length < 2;
    for (const [i, p] of projects.entries()) {
      const b = element('button'),
        img = element('img'),
        info = element('span');
      img.alt = '';
      img.loading = 'lazy';
      img.onerror = () => (img.hidden = true);
      setImage(img, p.cover);
      info.append(element('b', local(p.name, p.ar)), element('i', local(p.place, p.placeAr)));
      b.append(img, info);
      b.title = info.firstChild.textContent;
      b.onclick = () => choose(i);
      items.append(b);
    }
    dialog.showModal();
    selectTab(kind === 'model' ? 'model' : 'project');
    const shift = kind === 'screen' || kind === 'projects' ? at : 0;
    if (projects.length) choose(displays.page(site.i) + shift, shift ? 0 : displays.photo(site.i));
    else choose(0);
    dialog.scrollTop = 0;
  }
  return {
    open,
    render: () => {
      if (dialog.open && tab === 'model') viewer.render();
    },
  };
}
