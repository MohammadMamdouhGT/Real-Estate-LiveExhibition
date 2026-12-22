const $ = (id) => document.getElementById(id);
let arabic = sessionStorage.getItem('lang') === 'ar';
const tr = (en, ar) => (arabic ? ar : en);
function localize() {
  $('previewLink').textContent = tr(
    'Tour all 38 booths with sample data',
    'استكشف الأجنحة الـ ٣٨ ببيانات تجريبية',
  );
  document.documentElement.lang = arabic ? 'ar' : 'en';
  document.documentElement.dir = arabic ? 'rtl' : 'ltr';
  $('language').textContent = tr('عربي', 'EN');
  $('tag').textContent = tr('DUBAI   /   REAL ESTATE EXHIBITION', 'دبي    /    المعرض العقاري');
  $('welcome').textContent = tr('Enter the exhibition', 'ادخل المعرض');
  $('help').textContent = tr(
    'Use your Gulf Terminal session token to load the companies, projects and films available to you.',
    'استخدم رمز جلستك في جلف تيرمينال لعرض الشركات والمشروعات والفيديوهات المتاحة لك.',
  );
  $('label').textContent = tr('Session token', 'رمز الجلسة');
  $('token').placeholder = tr('Paste your Flutter access token', 'الصق رمز الوصول من تطبيق فلاتر');
  $('action').textContent = tr('Connect to Gulf Terminal', 'الاتصال بجلف تيرمينال');
  $('privacy').textContent = tr(
    'Held in memory on this PC. Sent only to gulfterminal.com for read-only requests.',
    'يُحفظ في الذاكرة مؤقتًا على هذا الكمبيوتر، ويُرسل فقط إلى gulfterminal.com لقراءة البيانات.',
  );
  $('capacity').textContent = tr('02 HALLS   /   38 BOOTHS', 'قاعتان    /    ٣٨ جناحًا');
}
$('language').onclick = () => {
  arabic = !arabic;
  sessionStorage.setItem('lang', arabic ? 'ar' : 'en');
  localize();
};
localize();
document.querySelector('form').onsubmit = async (event) => {
  event.preventDefault();
  if ($('connect').disabled) return;
  $('connect').disabled = $('language').disabled = true;
  $('error').hidden = true;
  $('action').textContent = tr('Loading catalogue…', 'جارٍ تحميل الدليل…');
  let status;
  try {
    const request = fetch('/api/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: $('token').value }),
    });
    $('token').value = '';
    const response = await request;
    if (response.ok) {
      location.replace('/');
      return;
    }
    status = response.status;
  } catch {}
  $('error').textContent = [400, 401, 403].includes(status)
    ? tr(
        'Access denied. Use a current session token with access to the company catalogue.',
        'تعذّر الدخول. استخدم رمز جلسة ساريًا له صلاحية عرض دليل الشركات.',
      )
    : status === 429
      ? tr('Please wait a minute before trying again.', 'يرجى الانتظار دقيقة قبل إعادة المحاولة.')
      : tr(
          'Could not load the catalogue. Check the connection and try again.',
          'تعذّر تحميل الدليل. تحقق من الاتصال وأعد المحاولة.',
        );
  $('error').hidden = false;
  $('connect').disabled = $('language').disabled = false;
  $('token').focus();
  localize();
};
