import { html, mount, delegate } from '../core/html.js';
import * as store from '../core/store.js';
import * as router from '../core/router.js';
import { dateKey, dateFrom, addDays, getMonday, ua, DAYS_SHORT, hhmm } from '../core/dates.js';
import { askNotice, askConfirm } from '../core/ui.js';
import { openLessonForm } from './lessonForm.js';
import { openActivityForm } from './activityForm.js';
import { saveHomework } from '../domain/homework.js';
import { createActivity, updateActivity, deleteActivity } from '../domain/activities.js';
import { lessonTopic } from '../domain/plan.js';
import { busyMinutes, fmtDur } from '../domain/dayload.js';
import { dayItems, vacationOf, statusClass, isLive, createLesson, findLesson, updateLesson, deleteLesson } from '../domain/lessons.js';

let mode = 'week', anchor = new Date(); // стан навігації живе між перемальовуваннями
const pad = n => String(n).padStart(2, '0');

function chip(it, compact) {
  const t = hhmm(it.s) + '–' + hhmm(it.e), warn = it.clash ? '⚠ перетин' : '';
  if (it.kind === 'lesson') {
    const l = it.data, s = it.student, sub = l.status !== 'Заплановано' && !l.auto ? l.status : '';
    const hw = l.id != null && store.get().homework.some(h => h.lessonId === l.id);
    const topic = ['Перенесено', 'Скасовано'].includes(l.status) ? '' : lessonTopic(s, l);
    return html`<div class="chip ${statusClass(l)} ${it.clash ? 'conflict' : ''}" style="border-left-color:${s.color}" data-act="open" data-lid="${l.id ?? ''}" data-sid="${s.id}" data-date="${l.date}" data-slot="${l.slot ?? ''}" title="${s.name} ${t}${topic ? ' · ' + topic : ''}${sub ? ' · ' + sub : ''}${hw ? ' · є ДЗ' : ''}"><b>${s.firstName}</b>${hw ? ' 📝' : ''} ${t}${!compact && topic ? html`<small class="ctopic">${topic}</small>` : ''}${!compact && (sub || warn) ? html`<small>${[sub, warn].filter(Boolean).join(' · ')}</small>` : ''}</div>`;
  }
  const a = it.data;
  return html`<div class="chip act ${it.clash ? 'conflict' : ''}" data-act="openAct" data-aid="${a.id}" title="${a.title} ${t}"><b>${a.title}</b> ${t}${!compact && warn ? html`<small>${warn}</small>` : ''}</div>`;
}

const LEGEND = [['#e8eefc', 'заплановано'], ['#e3f4e6', 'проведено'], ['#fde4e4', 'пропустив учень'], ['#efe3fb', 'пропустив викладач'], ['#fff1dc', 'не відмічено'], ['#eee', 'справа викладача']];

// Дата за замовчуванням для нового заняття: сьогодні, якщо воно в поточному діапазоні, інакше початок діапазону
const defaultDate = () => {
  const t = new Date();
  if (mode === 'week') { const ws = getMonday(anchor); return dateKey(t >= ws && t < addDays(ws, 7) ? t : ws); }
  return dateKey(t.getMonth() === anchor.getMonth() && t.getFullYear() === anchor.getFullYear() ? t : new Date(anchor.getFullYear(), anchor.getMonth(), 1));
};

async function addLesson(date) {
  const v = await openLessonForm(date); if (!v) return;
  anchor = dateFrom(v.date); // після збереження календар переходить до дати нового заняття
  try { store.update(s => { const rec = createLesson(s, v); saveHomework(s, rec, v.homework); }); } catch (e) { askNotice(e.message); }
}

async function editLesson(ref) {
  const l = findLesson(store.get(), ref); if (!l) return askNotice('Заняття не знайдено.');
  const v = await openLessonForm(l.date, l); if (!v) return;
  try {
    if (v.delete) {
      if (!await askConfirm(l.regular ? 'Скасувати це заняття за розкладом? Воно залишиться в історії зі статусом «Скасовано».' : 'Видалити це заняття?', l.regular ? 'Скасувати заняття' : 'Видалити')) return;
      store.update(s => deleteLesson(s, l));
    } else {
      anchor = dateFrom(v.date);
      store.update(s => { const rec = updateLesson(s, l, v); saveHomework(s, rec, v.homework, l.id); });
    }
  } catch (e) { askNotice(e.message); }
}

async function addActivity(date) {
  const v = await openActivityForm(date); if (!v) return;
  anchor = dateFrom(v.date);
  try { store.update(s => createActivity(s, v)); } catch (e) { askNotice(e.message); }
}

async function editActivity(id) {
  const a = store.get().activities.find(x => x.id === id); if (!a) return askNotice('Справу не знайдено.');
  const v = await openActivityForm(a.date, a); if (!v) return;
  try {
    if (v.delete) {
      if (!await askConfirm('Видалити цю справу?', 'Видалити')) return;
      store.update(s => deleteActivity(s, id));
    } else {
      anchor = dateFrom(v.date);
      store.update(s => updateActivity(s, id, v));
    }
  } catch (e) { askNotice(e.message); }
}

export function renderCalendar(el) {
  const st = store.get(), today = dateKey(new Date());
  let title, body;
  if (mode === 'week') {
    const ws = getMonday(anchor); title = `${ua(ws)} – ${ua(addDays(ws, 6))}`;
    body = html`<div class="wk">${[0, 1, 2, 3, 4, 5, 6].map(i => {
      const d = addDays(ws, i), key = dateKey(d), items = dayItems(st, d);
      const vac = st.students.map(s => ({ s, v: vacationOf(s, d) })).filter(x => x.v);
      return html`<div class="wday ${key === today ? 'today' : ''}"><div class="wh" data-act="day" data-day="${key}" title="Відкрити день">${DAYS_SHORT[d.getDay()]} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}${items.some(isLive) ? html` <span class="wload">${fmtDur(busyMinutes(items))}</span>` : ''}</div>
        ${vac.map(x => html`<span class="vac">${x.s.firstName}: ${x.v.reason}</span>`)}
        ${items.length ? items.map(x => chip(x, false)) : html`<div class="none">—</div>`}<button class="addday" data-act="addday" data-day="${key}" title="Додати заняття">+</button></div>`;
    })}</div>`;
  } else {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1), gs = getMonday(first), m = first.getMonth(), cells = [];
    title = first.toLocaleDateString('uk-UA', { month: 'long', year: 'numeric' });
    for (let i = 0; i < 42; i++) {
      const d = addDays(gs, i); if (i >= 35 && d.getMonth() !== m) break;
      const key = dateKey(d), items = dayItems(st, d);
      cells.push(html`<div class="mcell ${d.getMonth() !== m ? 'out' : ''} ${key === today ? 'today' : ''}" data-act="day" data-day="${key}" title="Відкрити день"><span class="mnum">${d.getDate()}</span>
        ${items.slice(0, 3).map(x => chip(x, true))}${items.length > 3 ? html`<span class="more">+${items.length - 3} ще</span>` : ''}</div>`);
    }
    body = html`<div class="mgrid">${DAYS_SHORT.slice(1).concat(DAYS_SHORT[0]).map(n => html`<div class="mh">${n}</div>`)}${cells}</div>`;
  }
  const modeIcon = html`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>${mode === 'week' ? html`<path d="M7 15.5h10" stroke-width="3"/>` : html`<path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01" stroke-width="3"/>`}</svg>`;
  mount(el, html`<div class="cal-head"><div><h2>Календар</h2><div class="muted">${title}</div></div>
       <div class="row"><button class="primary" data-act="add">+ Заняття</button><button data-act="addact">+ Справа</button><button data-act="prev" title="Назад">‹</button><button class="todaybtn" data-act="today" title="Сьогодні">${new Date().getDate()}</button><button data-act="next" title="Вперед">›</button>
    <button class="modebtn" data-act="toggle" title="${mode === 'week' ? 'Показати місяць' : 'Показати тиждень'}">${modeIcon}</button></div></div>
    ${body}<div class="legend">${LEGEND.map(([c, t]) => html`<span><i style="background:${c}"></i>${t}</span>`)}</div>`);

  const shift = n => { anchor = mode === 'week' ? addDays(anchor, 7 * n) : new Date(anchor.getFullYear(), anchor.getMonth() + n, 1); renderCalendar(el); };
  delegate(el, {
    add: () => addLesson(defaultDate()),
    addact: () => addActivity(defaultDate()),
    open: b => editLesson({ id: b.dataset.lid === '' ? null : +b.dataset.lid, studentId: +b.dataset.sid, date: b.dataset.date, slot: b.dataset.slot === '' ? null : +b.dataset.slot }),
    openAct: b => editActivity(+b.dataset.aid),
    addday: b => addLesson(b.dataset.day),
    prev: () => shift(-1), next: () => shift(1),
    today: () => { anchor = new Date(); renderCalendar(el); },
    toggle: () => {
      if (mode === 'week') { mode = 'month'; return renderCalendar(el); }
      const t = new Date(); // повертаючись до тижня, показуємо сьогоднішній тиждень, якщо ми в поточному місяці, інакше перший тиждень місяця
      anchor = anchor.getFullYear() === t.getFullYear() && anchor.getMonth() === t.getMonth() ? t : new Date(anchor.getFullYear(), anchor.getMonth(), 1);
      mode = 'week'; renderCalendar(el);
    },
    day: b => router.go('/day/' + b.dataset.day)
  });
}

// Для сторінки дня
export { addLesson, editLesson, addActivity, editActivity };