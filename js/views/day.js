import { html, mount, delegate } from '../core/html.js';
import * as store from '../core/store.js';
import * as router from '../core/router.js';
import { dateKey, dateFrom, addDays, hhmm, ua, DAYS } from '../core/dates.js';
import { dayItems, vacationOf, isLive } from '../domain/lessons.js';
import { lessonTopic } from '../domain/plan.js';
import { busyMinutes, fmtDur } from '../domain/dayload.js';
import { addLesson, editLesson, addActivity, editActivity } from './calendar.js';

const COLORS = { 'Заплановано': '#4c6fff', 'Проведено': '#2e9e6b', 'Відпрацювання': '#2e9e6b', 'Пропущено (учень)': '#e6892e', 'Пропущено (викладач)': '#9333ea', 'Перенесено': '#888', 'Скасовано': '#888' };
const label = x => x.kind === 'lesson' ? x.student.firstName : x.data.title;

// Смужка часу: зайняті проміжки дня, перетини лягають у різні смуги
function timeline(items) {
  const live = items.filter(isLive); if (!live.length) return '';
  const a = Math.floor(Math.min(8 * 60, ...live.map(x => x.s)) / 60) * 60, b = Math.ceil(Math.max(20 * 60, ...live.map(x => x.e)) / 60) * 60, span = b - a;
  const lanes = [], placed = live.map(x => { let i = lanes.findIndex(end => end <= x.s); if (i < 0) { i = lanes.length; lanes.push(0); } lanes[i] = x.e; return { x, i }; });
  const ticks = []; for (let h = a / 60; h <= b / 60; h++) ticks.push(h);
  return html`<div class="dtl" style="height:${lanes.length * 26 + 22}px">
    ${ticks.map(h => html`<span class="dtl-t" style="left:${(h * 60 - a) / span * 100}%">${h}</span>`)}
    ${placed.map(({ x, i }) => html`<div class="dtl-b ${x.clash ? 'clash' : ''}" style="left:${(x.s - a) / span * 100}%;width:${(x.e - x.s) / span * 100}%;top:${22 + i * 26}px;background:${x.kind === 'lesson' ? x.student.color : '#9aa0ac'}" title="${label(x)} ${hhmm(x.s)}–${hhmm(x.e)}">${label(x)}</div>`)}</div>`;
}

export function renderDay(el, key) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return router.go('/');
  const db = store.get(), d = dateFrom(key), items = dayItems(db, d), live = items.filter(isLive);
  const vac = db.students.map(s => ({ s, v: vacationOf(s, d) })).filter(x => x.v);
  const lessons = live.filter(x => x.kind === 'lesson').length, acts = live.length - lessons, busy = busyMinutes(items);

  const row = it => {
    const t = `${hhmm(it.s)}–${hhmm(it.e)}`, dur = fmtDur(it.e - it.s), warn = it.clash ? html`<span class="late">⚠ перетин</span>` : '';
    if (it.kind === 'lesson') {
      const l = it.data, s = it.student, off = !isLive(it), topic = off ? '' : lessonTopic(s, l), c = COLORS[l.status] || '#777';
      const hw = l.id != null ? db.homework.filter(h => h.lessonId === l.id) : [];
      return html`<div class="drow ${off ? 'off' : ''}" style="border-left-color:${s.color}">
        <div class="drow-main" data-act="open" data-lid="${l.id ?? ''}" data-sid="${s.id}" data-date="${l.date}" data-slot="${l.slot ?? ''}">
          <div class="drow-time"><b>${t}</b><span class="muted">${dur}</span></div>
          <div class="spacer"><b>${s.name}</b>${l.regular ? '' : html` <span class="muted">· разове</span>`}${topic ? html`<div class="muted">Тема: ${topic}</div>` : ''}</div>
          ${warn}<span class="hwpill" style="background:${c}22;color:${c}">${l.status}</span></div>
        ${hw.length ? html`<div class="dpanel"><b>ДЗ:</b> ${hw.map(h => h.task).join(' · ')}</div>` : ''}
        ${l.comment ? html`<div class="dpanel"><b>Коментар:</b> ${l.comment}</div>` : ''}</div>`;
    }
    const a = it.data;
    return html`<div class="drow" style="border-left-color:#9aa0ac">
      <div class="drow-main" data-act="openAct" data-aid="${a.id}">
        <div class="drow-time"><b>${t}</b><span class="muted">${dur}</span></div>
        <div class="spacer"><b>${a.title}</b><div class="muted">${a.category || 'Справа'}</div></div>${warn}</div>
      ${a.comment ? html`<div class="dpanel"><b>Коментар:</b> ${a.comment}</div>` : ''}</div>`;
  };

  const go = n => router.go('/day/' + dateKey(addDays(d, n)));
  mount(el, html`<div class="pwrap">
    <button data-act="back">← Календар</button>
    <div class="dhead"><div class="spacer"><h2 style="margin:0">${DAYS[d.getDay()]}, ${ua(d)}</h2></div>
      <button data-act="prevD" title="Попередній день">‹<button class="todaybtn" data-act="todayD" title="Сьогодні">${new Date().getDate()}</button><button data-act="nextD" title="Наступний день">›</button>
      <button class="primary" data-act="addL">+ Заняття</button><button data-act="addA">+ Справа</button></div>
    <div class="dsum">${live.length ? html`<span>Зайнято: <b>${fmtDur(busy)}</b></span><span>Занять: <b>${lessons}</b></span><span>Справ: <b>${acts}</b></span>` : html`<span class="muted">Вільний день</span>`}
      ${items.some(x => x.clash) ? html`<span class="late">⚠ Є перетини в розкладі</span>` : ''}</div>
    ${vac.map(x => html`<div class="gwarn">Відпустка: ${x.s.name} (${x.v.reason})</div>`)}
    ${timeline(items)}
    ${items.length ? items.map(row) : html`<div class="card muted">У цей день нічого немає. Додай заняття чи справу кнопками вгорі.</div>`}
  </div>`);

  delegate(el, {
    back: () => router.go('/'),
    prevD: () => go(-1), nextD: () => go(1), todayD: () => router.go('/day/' + dateKey(new Date())),
    addL: () => addLesson(key), addA: () => addActivity(key),
    open: b => editLesson({ id: b.dataset.lid === '' ? null : +b.dataset.lid, studentId: +b.dataset.sid, date: b.dataset.date, slot: b.dataset.slot === '' ? null : +b.dataset.slot }),
    openAct: b => editActivity(+b.dataset.aid)
  });
}