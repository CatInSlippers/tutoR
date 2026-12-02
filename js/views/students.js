import { html, mount, delegate } from '../core/html.js';
import * as store from '../core/store.js';
import { askForm, askConfirm } from '../core/ui.js';
import { makeStudent } from '../domain/students.js';
import { DAYS, DAYS_SHORT, WEEK_ORDER, endTime } from '../core/dates.js';
import { currentSlots } from '../domain/schedule.js';
import { priceNow } from '../domain/prices.js';

const NONE = 'Без постійного розкладу';
let q = '', showArch = false; // пошук і перемикач архіву живуть у пам'яті сторінки

// Усі слова запиту мають зустрітися десь у даних учня, у будь-якому порядку
const matches = (x, t) => {
  if (!t) return true;
  const hay = [x.name, x.phone, x.email, x.learningGoal, x.stage].join(' ').toLowerCase();
  return t.split(/\s+/).every(w => hay.includes(w));
};

function listView(list) {
  const t = q.trim().toLowerCase(), base = list.filter(x => showArch || !x.archived), shown = base.filter(x => matches(x, t));
  if (!shown.length) return html`<div class="card muted" style="margin-top:12px">Нікого не знайдено.</div>`;
  return html`${t ? html`<div class="muted" style="margin:8px 0">Знайдено ${shown.length} з ${base.length}</div>` : ''}
    <div class="list">${shown.map(x => html`<div class="sitem ${x.archived ? 'arch' : ''}" style="border-left-color:${x.color}">
      <div class="spacer"><a class="slink" href="#/student/${x.id}"><b>${x.name}</b></a>${x.archived ? html` <span class="skchip">архів</span>` : ''}<div class="muted">${x.learningGoal || 'ціль не вказана'} · ${priceNow(x)} грн</div>
      <div class="muted">${currentSlots(x).map(s => `${DAYS_SHORT[s.weekday]} ${s.startTime}–${endTime(s.startTime, s.durationMinutes)}`).join(', ') || NONE}</div></div>
      <button class="danger" data-act="del" data-id="${x.id}" title="Видалити назавжди">×</button></div>`)}</div>`;
}

export function renderStudents(el) {
  const list = store.get().students, nArch = list.filter(x => x.archived).length;
  mount(el, html`<div class="row"><h2 class="spacer">Учні</h2><button class="primary" data-act="add">+ Учень</button></div>
    ${list.length ? html`<input id="sq" type="search" class="ssearch" placeholder="Пошук учня…" value="${q}" autocomplete="off">
      ${nArch ? html`<label class="chk" style="margin-bottom:6px"><input type="checkbox" id="sa" ${showArch ? 'checked' : ''}> Показувати архівних (${nArch})</label>` : ''}<div id="slist"></div>`
      : html`<div class="card muted" style="margin-top:16px">Учнів ще немає. Додайте першого.</div>`}`);

  const box = el.querySelector('#slist'), input = el.querySelector('#sq'), arch = el.querySelector('#sa');
  const paint = () => { if (box) mount(box, listView(list)); }; // перемальовуємо лише список, щоб поле пошуку не втрачало фокус
  paint();
  if (input) input.oninput = e => { q = e.target.value; paint(); };
  if (arch) arch.onchange = e => { showArch = e.target.checked; paint(); };

  delegate(el, {
    async add() {
      const v = await askForm('Новий учень', [
        { k: 'firstName', label: 'Ім’я', required: true }, { k: 'lastName', label: 'Прізвище' }, { k: 'phone', label: 'Телефон' },
        { k: 'lessonPrice', label: 'Ціна заняття, грн', type: 'number', value: 250, min: 0, required: true },
        { k: 'weekday', label: 'День занять', options: [NONE, ...WEEK_ORDER.map(d => DAYS[d])], value: NONE },
        { k: 'startTime', label: 'Початок', type: 'time', value: '15:00' },
        { k: 'durationMinutes', label: 'Тривалість, хв', type: 'number', value: 60, min: 15 }]);
      if (!v) return;
      const slots = v.weekday === NONE ? [] : [{ weekday: DAYS.indexOf(v.weekday), startTime: v.startTime || '15:00', durationMinutes: v.durationMinutes || 60 }];
      store.update(s => s.students.push(Object.assign(makeStudent(s, v), { slots })));
    },
    async del(b) {
      const st = list.find(x => x.id === +b.dataset.id);
      if (st && await askConfirm(`Видалити учня «${st.name}» назавжди разом з усією історією? Щоб історію зберегти, використайте «Архівувати» на сторінці учня.`, 'Видалити'))
        store.update(s => {
          s.students = s.students.filter(x => x.id !== st.id);
          s.lessons = s.lessons.filter(l => l.studentId !== st.id);
          s.homework = s.homework.filter(h => h.studentId !== st.id);
          s.ops = s.ops.filter(o => o.studentId !== st.id);
          s.materials.forEach(m => { m.studentIds = m.studentIds.filter(i => i !== st.id); });
        });
    }
  });
}