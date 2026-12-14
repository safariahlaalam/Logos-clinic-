// The start screen of the desktop app. It may call the Rust shell; the clinic app may not.
const call = (name, args) => window.__TAURI_INTERNALS__.invoke(name, args);
const $ = (s) => document.querySelector(s);
const PROBLEMS = {
  'no-records': ['لا توجد سجلات LOGOS في هذا المجلد. اختر المجلد الذي يحوي ‎.logos-data.', 'There are no LOGOS records in that folder. Choose the one that contains .logos-data.'],
  'already-has-records': ['توجد سجلات على هذا الجهاز بالفعل، لذلك لم يُنسخ شيء.', 'This computer already has records, so nothing was copied.'],
  'bad-code': ['استخدم من 4 إلى 12 رقماً لكل رمز.', 'Use 4 to 12 digits for each code.'],
  'same-code': ['اختر رمزاً مختلفاً لكل دور.', 'Choose a different code for each role.'],
  'bad-address': ['اكتب عنواناً يبدأ بـ https، مثل logosclinic.vercel.app.', 'Enter an https address, for example logosclinic.vercel.app.'],
};
let lang = localStorage.getItem('lang') || 'ar';
let step = 'starting';
let local = null; // a step this page opened itself ("connect")
let problem = null;

function draw() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-ar]').forEach((e) => (e.textContent = e.dataset[lang]));
  document.querySelectorAll('[data-ar-label]').forEach((e) => e.setAttribute('aria-label', e.dataset[`${lang}Label`]));
  $('#lang').textContent = lang === 'ar' ? 'English' : 'العربية';
  const now = local || step;
  document.body.dataset.step = now;
  document.querySelectorAll('main [data-step]').forEach((e) => (e.hidden = e.dataset.step !== now));
  const text = problem && PROBLEMS[problem];
  $('#problem').textContent = text ? text[lang === 'ar' ? 0 : 1] : problem || '';
}

async function look() {
  const next = (await call('screen')).step;
  if (next === step) return;
  step = next;
  draw();
}

async function run(name, args) {
  problem = null;
  try {
    if ((await call(name, args)) !== false) local = null;
  } catch (e) {
    problem = String(e);
  }
  await look();
  draw();
}

function open(name) {
  local = name;
  problem = null;
  draw();
}

const GO = {
  main: () => run('become_main'),
  bring: () => run('bring_records'),
  connect: () => open('connect'),
  choose: () => open(null),
  again: () => run('try_again'),
  log: () => call('open_log'),
};
document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-go]');
  if (button) GO[button.dataset.go]();
});
$('#lang').addEventListener('click', () => {
  lang = lang === 'ar' ? 'en' : 'ar';
  localStorage.setItem('lang', lang);
  draw();
});
$('#connect').addEventListener('submit', (e) => {
  e.preventDefault();
  run('connect_to', { address: $('#address').value });
});
$('#codes').addEventListener('submit', (e) => {
  e.preventDefault();
  run('set_codes', Object.fromEntries(new FormData(e.target)));
});
draw();
look();
setInterval(look, 700);
