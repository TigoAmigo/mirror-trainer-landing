'use strict';
const one = s => document.querySelector(s);
const all = s => Array.from(document.querySelectorAll(s));
const menu = one('#menu');
const nav = one('#nav');
function toggleMenu(open) {
  nav.classList.toggle('open',open);
  menu.setAttribute('aria-expanded', String(open));
}
menu.onclick = () => {
  const open = !nav.classList.contains('open');
  toggleMenu(open);
  if (open) nav.querySelector('a').focus({preventScroll:true});
};
document.addEventListener('click', e => { if (!menu.contains(e.target)) toggleMenu(false); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && nav.classList.contains('open')) {
    toggleMenu(false);
    menu.focus();
  }
});
document.addEventListener('focusin', e => {
  if (!nav.contains(e.target) && e.target !== menu) toggleMenu(false);
});
for (const dialog of all('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.addEventListener('click', e => {
    const rect = dialog.getBoundingClientRect();
    if (e.target === dialog && (e.clientX < rect.left || e.clientX > rect.right ||
        e.clientY < rect.top || e.clientY > rect.bottom)) dialog.close();
  });
}

// В витрину входят только три страницы. Полный блокнот хранится отдельно.
const pages = {'05':'assets/mt/page-05.png','14':'assets/mt/page-14.png','25':'assets/mt/page-25.png'};
const chapters = all('.chapters button');
const viewer = one('#viewer');
const zoom = one('#zoom'), scrollPage = one('.scrollPage');
let chapter = 2;
function setZoom(on, event) {
  const box = zoom.getBoundingClientRect();
  const fx = event?.detail ? (event.clientX - box.left) / box.width : .5;
  const fy = event?.detail ? (event.clientY - box.top) / box.height : .35;
  zoom.setAttribute('aria-pressed',String(on));
  zoom.setAttribute('aria-label',on ? 'Уменьшить страницу' : 'Увеличить страницу');
  if (on) {
    scrollPage.scrollLeft = fx * zoom.offsetWidth - scrollPage.clientWidth / 2;
    scrollPage.scrollTop = fy * zoom.offsetHeight - scrollPage.clientHeight / 2;
  } else scrollPage.scrollTo(0,0);
}
function setChapter(index) {
  chapter = (index + chapters.length) % chapters.length;
  chapters.forEach((b,i) => b.setAttribute('aria-pressed',String(i === chapter)));
  const {page,name,sheet} = chapters[chapter].dataset;
  for (const img of all('#paper, #zoom img')) {
    img.src = pages[page];
    img.alt = 'Задание ' + page + '. ' + name + '. Страница ' + sheet;
  }
  for (const el of all('.sampleTitle')) el.textContent = '№ ' + page + ' · ' + name;
  one('#openPage').setAttribute('aria-label','Открыть задание «' + name + '»');
  setZoom(false);
}
chapters.forEach((b,i) => b.onclick = () => setChapter(i));
for (const b of all('.prev')) b.onclick = () => setChapter(chapter-1);
for (const b of all('.next')) b.onclick = () => setChapter(chapter+1);
one('#openPage').onclick = () => viewer.showModal();
viewer.onclose = () => setZoom(false);
zoom.onclick = e => setZoom(zoom.getAttribute('aria-pressed') !== 'true',e);
for (const scope of [viewer,one('.folio')]) {
  scope.onkeydown = e => {
    if (zoom.getAttribute('aria-pressed') === 'true') return;
    if (e.key === 'ArrowRight') setChapter(chapter+1);
    if (e.key === 'ArrowLeft') setChapter(chapter-1);
  };
  let start = null;
  scope.ontouchstart = e => {
    start = e.touches.length === 1 && zoom.getAttribute('aria-pressed') !== 'true' ? e.touches[0] : null;
  };
  scope.ontouchend = e => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > 48 && Math.abs(dx) > 1.6 * Math.abs(dy)) {
      if (e.cancelable) e.preventDefault();
      setChapter(chapter - Math.sign(dx));
    }
    start = null;
  };
}
setChapter(chapter);
one('#printBtn').onclick = () => window.print();

// Координаты хранятся в пространстве SVG. Отражение вокруг начала каждого штриха.
const pad = one('#pad'), trace = one('#trace'), ghost = one('#oldTrace');
const mirror = one('#mirror'), compare = one('#compare'), nib = one('#nib');
const guide = one('#guide'), centerline = one('#centerline');
const levels = all('.controls button');
const teeth = ['assets/mt/tooth-0.png','assets/mt/tooth-1.png','assets/mt/tooth-2.png'];
const toothType = one('#toothType');
const routes = [
  'M46 115 q83.5 -144 167 0 t167 0 167 0 167 0',
  'M46 115 l83.5 -73 167 146 167 -146 167 146 83.5 -73'
];
const trackHelp = one('#target').textContent, modeHelp = one('#modeDesc').textContent;
let level = 0, active = null, origin, first = '', strokes = '', moved = false;
let frame = 0;
function paint() {
  frame = 0;
  trace.setAttribute('d',strokes);
}
function stop() {
  if (active !== null && pad.hasPointerCapture(active)) pad.releasePointerCapture(active);
  active = null;
  nib.setAttribute('display','none');
  if (frame) cancelAnimationFrame(frame);
  paint();
}
function setStatus(s) { one('#status').textContent = s; }
function updateGuide() {
  const tooth = level === 2;
  one('#guideSwitch').hidden = tooth;
  centerline.setAttribute('display',guide.checked && !tooth ? 'inline' : 'none');
  one('#target').textContent = tooth ? 'Заполните белую область короткими штрихами от центра к краям.'
    : guide.checked ? 'Ведите от точки до кружка по серому пунктиру.'
    : first ? 'Повторите без подсказки. Сохраняйте одинаковый отступ от обоих краёв.' : trackHelp;
}
guide.onchange = updateGuide;
function reset() {
  stop();
  first = strokes = '';
  moved = false;
  paint();
  ghost.removeAttribute('d');
  compare.disabled = true;
  compare.textContent = 'Вторая попытка';
  setStatus('Первая попытка');
  const tooth = level === 2;
  one('#anatomy').setAttribute('display', tooth ? 'inline':'none');
  one('#tracks').setAttribute('display', tooth ? 'none':'inline');
  pad.classList.toggle('tooth',tooth);
  one('#toothChoice').hidden = !tooth;
  if (tooth) one('#anatomy').setAttribute('href',teeth[toothType.value]);
  pad.setAttribute('viewBox',tooth ? '240 -14 280 258':'0 0 760 230');
  pad.setAttribute('aria-label','Поле для рисования. ' + levels[level].textContent);
  guide.checked = true;
  updateGuide();
  one('#modeDesc').textContent = mirror.checked ? modeHelp : 'В прямом режиме линия следует за пальцем, мышью или стилусом. Включите зеркальный режим, чтобы изменить направление по вертикали.';
  // Обе границы и подсказка построены по одной траектории.
  if (!tooth) for (const path of all('#border,#lane,#centerline')) path.setAttribute('d',routes[level]);
  levels.forEach((b,i) => b.setAttribute('aria-pressed',String(i === level)));
}
levels.forEach((b,i) => b.onclick = () => {
  if (i !== level) { level = i; reset(); }
});
toothType.onchange = mirror.onchange = one('#clear').onclick = reset;
compare.onclick = () => {
  stop();
  if (!first) {
    first = strokes;
    strokes = '';
    paint();
    guide.checked = false;
    updateGuide();
    setStatus('Вторая попытка');
    compare.textContent = 'Сравнить';
    compare.disabled = true;
    moved = false;
  } else {
    const show = !ghost.hasAttribute('d');
    if (show) ghost.setAttribute('d',first); else ghost.removeAttribute('d');
    setStatus(show ? 'Синим показана первая попытка' : 'Вторая попытка');
    compare.textContent = show ? 'Скрыть первую' : 'Сравнить';
  }
};
function record(e,initial) {
  const p = new DOMPoint(e.clientX,e.clientY).matrixTransform(pad.getScreenCTM().inverse());
  if (initial) origin = p.y;
  const x = p.x.toFixed(1);
  const y = (mirror.checked ? 2*origin - p.y : p.y).toFixed(1);
  strokes += (initial ? 'M' : 'L') + x + ' ' + y;
  nib.setAttribute('cx',x);
  nib.setAttribute('cy',y);
  nib.setAttribute('display','inline');
  if (!frame) frame = requestAnimationFrame(paint);
}
pad.onpointerdown = e => {
  if (active !== null || e.button !== 0) return;
  active = e.pointerId;
  pad.setPointerCapture(active);
  record(e,true);
};
pad.onpointermove = e => {
  if (active !== e.pointerId) return;
  record(e,false);
  if (!moved) { compare.disabled = false; moved = true; }
};
pad.onpointerup = pad.onlostpointercapture = pad.onpointercancel = e => {
  if (active === e.pointerId) stop();
};
window.addEventListener('blur',stop);
reset();


const kitDialog=one('#order');
for(const b of all('[data-kit]'))b.onclick=()=>{kitDialog.showModal();kitDialog.scrollTop=0};
one('[data-practice]').onclick=()=>{kitDialog.close();one('#try').scrollIntoView()};
const previous={'#inside':'#program','#practice':'#try','#training':'#try','#about':'#program','#how':'#method','#how-it-works':'#method','#order':'#program','#preorder':'#program','#contact':'#faq','#product':'#program','#preview':'#program','#demo':'#try'};
if(Object.hasOwn(previous,location.hash))location.replace(previous[location.hash]);
