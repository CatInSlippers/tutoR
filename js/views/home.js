import { html, mount } from '../core/html.js';
import * as store from '../core/store.js';
import { dateKey, dateFrom, ua } from '../core/dates.js';
import { allDebts } from '../domain/debts.js';
import { overdueHomework } from '../domain/homework.js';
import { renderStudents } from './students.js';
import { renderCalendar } from './calendar.js';

const money = n => n.toLocaleString('uk-UA', { maximumFractionDigits: 2 }) + ' грн';
const link = s => html`<a class="slink" href="#/student/${s.id}"><b>${s.name}</b></a>`;
const box = (title, rows) => rows.length ? html`<div class="banner bad alert">
  <b>${title}</b>
  <ul>${rows.map(r => html`<li>${r}</li>`)}</ul>
</div>` : '';

// Повідомлення про прострочену оплату та ДЗ. Якщо прострочень немає, нічого не виводиться.
function alerts(db) {
  const debts = allDebts(db).filter(x => x.overdue > 0.005);
  const hw = overdueHomework(db, dateKey(new Date()));
  if (!debts.length && !hw.length) return '';
  return html`<div class="alerts">
    ${box(`Прострочена оплата: ${money(debts.reduce((a, x) => a + x.overdue, 0))}`,
    debts.map(x => html`${link(x.s)}: ${money(x.overdue)}, прострочено ${x.oldest} дн.`))}
    ${box(`Прострочене домашнє завдання: ${hw.length}`,
      hw.map(({ h, student }) => html`${link(student)}: ${h.task} (здати до ${ua(dateFrom(h.dueDate))})`))}
  </div>`;
}

export function renderHome(el) {
  mount(el, html`${alerts(store.get())}<div class="split"><section id="pane-students"></section><section id="pane-cal"></section></div>`);
  renderStudents(el.querySelector('#pane-students'));
  renderCalendar(el.querySelector('#pane-cal'));
}
