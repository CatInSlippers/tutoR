import { html, mount } from '../core/html.js';
import * as store from '../core/store.js';
import { modal } from '../core/ui.js';
import { dateKey, dateFrom, addDays, ua } from '../core/dates.js';
import { allDebts } from '../domain/debts.js';
import { periodOf, shiftAnchor, incomeReport } from '../domain/income.js';
import { categoriesOf, expenseReport } from '../domain/expenses.js';
import { hoursReport } from '../domain/hours.js';
import { fmtDur } from '../domain/dayload.js';
import { historyIn, historySummary } from '../domain/history.js';

const money = n => (Math.round(n * 100) / 100).toLocaleString('uk-UA') + ' грн';
const stat = (n, t, cls = '') => html`<div class="stat ${cls}"><b>${n}</b><span>${t}</span></div>`;
const TABS = [['over', 'Огляд'], ['inc', 'Доходи'], ['exp', 'Витрати'], ['hours', 'Години'], ['debt', 'Борги'], ['hist', 'Історія']];

// Стан сторінки живе в пам'яті
let tab = 'over', mode = 'month', anchor = new Date(), onlyOverdue = false, onlyOverdueHw = false;
let expCat = 'all', expStudent = 'all';
let hq = '', hType = 'all', hLimit = 100;
let range = { from: dateKey(addDays(new Date(), -29)), to: dateKey(new Date()) };
const open = new Set(); // учні з розгорнутою деталізацією боргу

const curPeriod = () => mode === 'all' ? { from: '0000-01-01', to: '9999-12-31' } : periodOf(mode, anchor, range);
const periodLabel = p => mode === 'all' ? 'Весь час' : mode === 'month' ? dateFrom(p.from).toLocaleDateString('uk-UA', { month: 'long', year: 'numeric' }) : `${ua(dateFrom(p.from))} – ${ua(dateFrom(p.to))}`;
const studentName = (db, id) => db.students.find(s => s.id === id)?.name || 'учня видалено';
const activeStudentsCount = db => db.students.filter(s => !s.archived).length;
const daysAgo = (fromKey, todayKey) => Math.max(0, Math.round((dateFrom(todayKey) - dateFrom(fromKey)) / 864e5));

const periodBar = p => html`<div class="card perbar">
  <div class="seg">${[['week', 'Тиждень'], ['month', 'Місяць'], ['range', 'Період'], ...(tab === 'hist' ? [['all', 'Весь час']] : [])].map(([m, t]) => html`<button class="${mode === m ? 'primary' : ''}" data-act="perMode" data-m="${m}">${t}</button>`)}</div>
  ${mode === 'range' ? html`<div class="row" style="gap:6px"><input type="date" id="rf" value="${range.from}"><span>–</span><input type="date" id="rt" value="${range.to}"></div>`
    : mode === 'all' ? ''
      : html`<div class="row" style="gap:6px"><button data-act="perPrev" title="Назад">‹</button><button class="todaybtn" data-act="perToday" title="Сьогодні">${new Date().getDate()}</button><button data-act="perNext" title="Вперед">›</button></div>`}
  <b class="spacer" style="text-align:right">${periodLabel(p)}</b></div>`;

// ДЗ, які потребують уваги викладача, та визначення прострочених
function homeworkAttention(db) {
  const today = dateKey(new Date());
  const hwList = db.homework || [];
  const lessonMap = new Map((db.lessons || []).map(l => [l.id, l]));
  return hwList
    .filter(h => h.status === 'Не виконано' || h.status === 'З помилками' || h.status === 'Видано')
    .map(h => {
      const student = db.students.find(s => s.id === h.studentId);
      const lesson = lessonMap.get(h.lessonId);
      const overdueDays = (h.status === 'Видано' && lesson?.date && lesson.date < today)
        ? daysAgo(lesson.date, today)
        : 0;
      const isOverdue = overdueDays > 0 || h.status === 'Не виконано';
      return { h, student, lesson, overdueDays, isOverdue };
    })
    .filter(x => x.student && !x.student.archived)
    .sort((a, b) => (b.overdueDays - a.overdueDays) || (Number(b.isOverdue) - Number(a.isOverdue)) || (b.lesson?.date || '').localeCompare(a.lesson?.date || ''));
}

// ---------- огляд ----------
function overview(db, p) {
  const r = incomeReport(db, p.from, p.to);
  const spent = expenseReport(db, p.from, p.to).total;
  const left = r.received - spent;
  const h = hoursReport(db, p.from, p.to);
  const activeN = activeStudentsCount(db);
  const debts = allDebts(db);
  const totalDebt = debts.reduce((a, x) => a + x.debt, 0);
  const totalOver = debts.reduce((a, x) => a + x.overdue, 0);
  const attnDebts = debts.slice(0, 5);
  const allHw = homeworkAttention(db);
  const overdueHwCount = allHw.filter(x => x.isOverdue).length;
  const attnHw = (onlyOverdueHw ? allHw.filter(x => x.isOverdue) : allHw).slice(0, 5);

  const debtStat = html`<div class="stat ${totalOver > 0 ? 'bad' : ''}">
    <b>${money(totalDebt)}</b>
    <span>заборгованість${totalOver > 0 ? ` · ${money(totalOver)} простр.` : ''}</span>
  </div>`;

  return html`
    <div class="fstats">
      ${stat(money(r.received), 'отримано', r.received > 0 ? 'good' : '')}
      ${stat(money(spent), 'витрати')}
      ${stat(money(left), 'залишок', left < 0 ? 'bad' : left > 0 ? 'good' : '')}
      ${stat(fmtDur(h.total.done), 'робочих годин')}
      ${stat(activeN, 'активних учнів')}
      ${debtStat}
    </div>
    <div class="inc-cols">
      <div class="card">
        <div class="sec-h"><h3>Потребує уваги · Борги</h3><button class="tbtn" data-act="finTab" data-t="debt">Усі борги →</button></div>
        ${attnDebts.length
      ? html`<table class="hist">${attnDebts.map(x => html`<tr>
              <td><a class="slink" href="#/student/${x.s.id}">${x.s.name}</a></td>
              <td>${x.overdue > 0.005 ? html`<b class="late">${money(x.overdue)}</b>` : html`<span>${money(x.debt)}</span>`}</td>
              <td class="muted">${x.overdue > 0.005 ? `${x.oldest} дн.` : 'очікується'}</td>
            </tr>`)}</table>`
      : html`<p class="muted" style="margin:6px 0 0">Грошових боргів немає.</p>`}
      </div>
      <div class="card">
        <div class="sec-h">
          <h3>Потребує уваги · ДЗ${overdueHwCount ? html` <span class="late">(${overdueHwCount} простр.)</span>` : ''}</h3>
          <label class="chk"><input type="checkbox" id="fhw" ${onlyOverdueHw ? 'checked' : ''}> Лише прострочені</label>
        </div>
        ${attnHw.length
      ? html`<table class="hist">${attnHw.map(({ h: item, student, lesson, overdueDays, isOverdue }) => html`<tr>
              <td><a class="slink" href="#/student/${student.id}">${student.name}</a></td>
              <td><span class="skchip">${item.status}</span>${overdueDays ? html` <b class="late">${overdueDays} дн.</b>` : isOverdue ? html` <b class="late">простр.</b>` : ''}</td>
              <td class="muted">${lesson?.date ? ua(dateFrom(lesson.date)) : '—'}</td>
            </tr>`)}</table>`
      : html`<p class="muted" style="margin:6px 0 0">${onlyOverdueHw ? 'Прострочених ДЗ немає.' : 'Незакритих або проблемних ДЗ немає.'}</p>`}
      </div>
    </div>`;
}

// ---------- доходи ----------
function incomeCard(db, p) {
  const r = incomeReport(db, p.from, p.to);
  return html`<div class="card">
    <div class="sec-h"><h3>Операції за період</h3></div>
    ${r.ops.length
      ? html`<div class="hist-wrap"><table class="hist">
          <tr><th>Дата</th><th>Учень</th><th>Сума</th><th>Примітка</th></tr>
          ${r.ops.map(o => html`<tr>
            <td>${ua(dateFrom(o.date))}</td>
            <td><a class="slink" href="#/student/${o.studentId}">${studentName(db, o.studentId)}</a></td>
            <td class="${o.type === 'refund' ? 'late' : 'good'}">${o.type === 'refund' ? '−' : '+'}${money(o.amount)}</td>
            <td>${o.type === 'refund' ? 'повернення' : ''}${o.note ? ` ${o.note}` : ''}</td>
          </tr>`)}
        </table></div>`
      : html`<p class="muted" style="margin:6px 0 0">Операцій за цей період не було.</p>`}
  </div>`;
}

// ---------- робочі години ----------
function hoursCard(db, p) {
  const h = hoursReport(db, p.from, p.to), t = h.total;
  const kindName = { prep: 'підготовка', work: 'інша робота', personal: 'не рахується' };
  return html`<div class="card">
    <div class="sec-h"><h3>Робочі години</h3></div>
    <div class="fstats">
      ${stat(fmtDur(h.teach.done), `викладання · ${h.teach.n} зан.`)}
      ${stat(fmtDur(h.prep.done), 'підготовка')}
      ${stat(fmtDur(h.work.done), 'інша робота')}
      ${stat(fmtDur(t.done), 'разом робочих годин', t.done ? 'good' : '')}
    </div>
    ${t.planned ? html`<p class="muted" style="margin:0 0 12px;font-size:13px">Заплановано в періоді: ${fmtDur(t.planned)} (викладання ${fmtDur(h.teach.planned)}, інше ${fmtDur(h.prep.planned + h.work.planned)}).</p>` : ''}
    <h4 class="subh">За видами роботи</h4>
    <table class="hist">
      <tr><th>Вид</th><th>Було</th><th>Заплановано</th></tr>
      <tr><td>Викладання</td><td>${fmtDur(h.teach.done)}</td><td>${h.teach.planned ? fmtDur(h.teach.planned) : '—'}</td></tr>
      ${h.cats.map(c => html`<tr class="${c.kind === 'personal' ? 'muted' : ''}">
        <td>${c.name} <span class="muted" style="font-size:12px">· ${kindName[c.kind]}</span></td>
        <td>${c.done ? fmtDur(c.done) : '—'}</td>
        <td>${c.planned ? fmtDur(c.planned) : '—'}</td>
      </tr>`)}
    </table>
  </div>`;
}

// ---------- витрати ----------
function expensesCard(db, p) {
  const rep = expenseReport(db, p.from, p.to);
  const cats = [...new Set([...categoriesOf(db), ...rep.byCat.map(c => c.name)])];
  const hasStudentField = rep.list.some(x => x.studentId != null);
  const filtered = rep.list.filter(x =>
    (expCat === 'all' || x.category === expCat) &&
    (expStudent === 'all' || String(x.studentId ?? '') === expStudent)
  );
  const sumFiltered = filtered.reduce((a, x) => a + x.amount, 0);

  return html`<div class="card">
    <div class="sec-h">
      <h3>Витрати · ${money(sumFiltered)}</h3>
      <button class="primary tbtn" data-act="expAdd">+ Витрата</button>
    </div>
    <div class="hist-tools" style="margin-bottom:12px">
      <select id="expCat">
        <option value="all" ${expCat === 'all' ? 'selected' : ''}>Усі категорії</option>
        ${cats.map(c => html`<option value="${c}" ${expCat === c ? 'selected' : ''}>${c}</option>`)}
      </select>
      ${hasStudentField ? html`<select id="expStu">
        <option value="all" ${expStudent === 'all' ? 'selected' : ''}>Усі учні</option>
        ${db.students.map(s => html`<option value="${s.id}" ${expStudent === String(s.id) ? 'selected' : ''}>${s.name}</option>`)}
      </select>` : ''}
    </div>
    ${filtered.length
      ? html`<div class="inc-cols">
          <div><h4 class="subh">За категоріями</h4><table class="hist"><tr><th>Категорія</th><th>Сума</th></tr>
            ${rep.byCat.map(c => html`<tr><td>${c.name}</td><td>${money(c.sum)}</td></tr>`)}</table></div>
          <div><h4 class="subh">Список</h4><table class="hist"><tr><th>Дата</th><th>Категорія</th><th>Опис</th><th>Сума</th><th></th></tr>
            ${filtered.map(x => html`<tr>
              <td>${ua(dateFrom(x.date))}</td>
              <td>${x.category}</td>
              <td>${x.note}${x.studentId ? html` <span class="skchip">${studentName(db, x.studentId)}</span>` : ''}${x.source === 'material' ? html` <span class="skchip">з матеріалів</span>` : ''}</td>
              <td>${money(x.amount)}</td>
              <td>${x.source === 'material'
          ? html`<a class="tbtn" href="#/materials" title="Редагується в розділі «Матеріали»">↗</a>`
          : html`<button class="tbtn" data-act="expEdit" data-id="${x.id}" title="Редагувати">✎</button> <button class="danger tbtn" data-act="expDel" data-id="${x.id}" title="Видалити">×</button>`}</td>
            </tr>`)}</table></div>
        </div>`
      : html`<p class="muted">Витрат за цей період і вибраними фільтрами немає.</p>`}
    <p class="muted" style="margin:10px 0 0">Місячні підписки на сервіси можна вносити як звичайну витрату в категорії на кшталт «Сервіси та підписки». Вартість матеріалів із розділу «Матеріали» додається автоматично.</p>
  </div>`;
}

async function expenseDialog(db, e) {
  const cats = categoriesOf(db), cur = e?.category, list = cur && !cats.includes(cur) ? [cur, ...cats] : cats;
  const inner = html`<div class="grid2"><div><label>Дата</label><input type="date" name="date" value="${e?.date || dateKey(new Date())}" required></div>
      <div><label>Сума, грн</label><input type="number" name="amount" min="0.01" step="any" value="${e?.amount ?? ''}" required></div></div>
    <label>Категорія</label><select name="category">${list.map(c => html`<option ${c === (cur || list[0]) ? 'selected' : ''}>${c}</option>`)}<option value="__new">＋ Нова категорія…</option></select>
    <input name="newcat" placeholder="Назва нової категорії" hidden style="margin-top:6px">
    <label>Учень (необов’язково)</label><select name="studentId"><option value="">— Загальна витрата —</option>${db.students.map(s => html`<option value="${s.id}" ${String(e?.studentId ?? '') === String(s.id) ? 'selected' : ''}>${s.name}</option>`)}</select>
    <label>Опис (необов’язково)</label><input name="note" value="${e?.note || ''}" placeholder="наприклад, підписка на сервіс або зошит">`.s;
  const wire = d => {
    const sel = d.querySelector('[name=category]'), nc = d.querySelector('[name=newcat]');
    sel.onchange = () => { const on = sel.value === '__new'; nc.hidden = !on; nc.required = on; if (on) nc.focus(); };
  };
  const d = await modal(e ? 'Витрата' : 'Нова витрата', inner, 'Зберегти', wire);
  if (d.returnValue !== 'ok') return null;
  const fd = new FormData(d.querySelector('form')), g = k => String(fd.get(k) ?? '').trim();
  const sid = g('studentId');
  return {
    date: g('date'),
    amount: Number(g('amount')),
    category: g('category') === '__new' ? g('newcat') : g('category'),
    studentId: sid ? Number(sid) : null,
    note: g('note')
  };
}

// ---------- борги ----------
function debtsCard(db) {
  const all = allDebts(db), list = onlyOverdue ? all.filter(x => x.overdue > 0.005) : all;
  const tot = all.reduce((a, x) => ({ debt: a.debt + x.debt, overdue: a.overdue + x.overdue, pending: a.pending + x.pending }), { debt: 0, overdue: 0, pending: 0 });
  const details = x => html`<tr class="debt-det"><td colspan="7">
    ${x.credit > 0.005 ? html`<div class="muted" style="margin-bottom:6px">Частково сплачено ${money(x.credit)}: сума зарахована на найстаріше неоплачене заняття.</div>` : ''}
    ${x.unpaid.map(r => html`<div class="dline">
      <span>${ua(dateFrom(r.l.date))}</span>
      <span class="muted">${r.l.status}${r.future ? ' (в пакеті)' : ''}</span>
      <span>${money(r.price)}</span>
      <span>до ${ua(dateFrom(r.due))}</span>
      ${r.late ? html`<b class="late">прострочено ${r.delay} дн.</b>` : html`<span class="muted">очікується</span>`}
    </div>`)}</td></tr>`;

  return html`
    <div class="fstats">
      ${stat(money(tot.debt), `загальна заборгованість · ${all.length} учн.`, tot.debt ? 'bad' : '')}
      ${stat(money(tot.overdue), 'з них прострочено', tot.overdue ? 'bad' : '')}
      ${stat(money(tot.pending), 'очікується до оплати')}
    </div>
    <div class="card">
      <div class="sec-h"><h3>Борги за учнями</h3><label class="chk"><input type="checkbox" id="fo" ${onlyOverdue ? 'checked' : ''}> Лише прострочені</label></div>
      ${list.length ? html`<div class="hist-wrap"><table class="hist">
        <tr><th>Учень</th><th>Прострочено</th><th>Очікується</th><th>Разом</th><th>Найстарший борг</th><th>Остання оплата</th><th></th></tr>
        ${list.map(x => html`<tr>
          <td><a class="slink" href="#/student/${x.s.id}"><b>${x.s.name}</b></a>${x.s.archived ? html` <span class="skchip">архів</span>` : ''}
            <div class="muted" style="font-size:12px">${x.s.payType === 'Пакет' ? `пакет, ${x.s.packSize} зан.` : 'за заняття'}</div></td>
          <td>${x.overdue > 0.005 ? html`<b class="late">${money(x.overdue)}</b><div class="muted" style="font-size:12px">${x.overdueN} зан.</div>` : '—'}</td>
          <td>${x.pending > 0.005 ? money(x.pending) : '—'}</td>
          <td><b>${money(x.debt)}</b></td>
          <td>${x.oldest ? html`${x.oldest} дн.<div class="muted" style="font-size:12px">з ${ua(dateFrom(x.since))}</div>` : '—'}</td>
          <td>${x.lastPay ? ua(dateFrom(x.lastPay)) : html`<span class="muted">ще не було</span>`}</td>
          <td><button class="tbtn" data-act="finToggle" data-id="${x.s.id}">${open.has(x.s.id) ? 'Сховати' : 'Деталі'}</button></td>
        </tr>${open.has(x.s.id) ? details(x) : ''}`)}
      </table></div>`
      : html`<p class="muted">${all.length ? 'Прострочених боргів немає.' : 'Заборгованостей немає.'}</p>`}
    </div>`;
}

// ---------- фінансова історія ----------
function filteredHistory(db, p) {
  const words = hq.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return historyIn(db, p.from, p.to).filter(x =>
    (hType === 'all' || x.kind === hType) &&
    words.every(w => `${x.title} ${x.who} ${x.note}`.toLowerCase().includes(w))
  );
}
function histBody(db, p) {
  const list = filteredHistory(db, p), s = historySummary(list), shown = list.slice(0, hLimit);
  return html`
    <div class="fstats">
      ${stat(money(s.payments), 'надходження', s.payments > 0 ? 'good' : '')}
      ${stat(money(s.refunds), 'повернення')}
      ${stat(money(s.expenses), 'витрати')}
      ${stat((s.net > 0 ? '+' : s.net < 0 ? '−' : '') + money(Math.abs(s.net)), `різниця · ${s.n} подій`, s.net < 0 ? 'bad' : s.net > 0 ? 'good' : '')}
    </div>
    ${list.length ? html`<div class="hist-wrap"><table class="hist">
      <tr><th>Дата</th><th>Подія</th><th>Учень / категорія</th><th>Опис</th><th>Сума</th></tr>
      ${shown.map(x => html`<tr>
        <td>${ua(dateFrom(x.date))}</td>
        <td><span class="evt ${x.kind}">${x.title}</span></td>
        <td>${x.studentId ? html`<a class="slink" href="#/student/${x.studentId}">${x.who}</a>` : x.who}</td>
        <td>${x.note}${x.material ? html` <span class="skchip">з матеріалів</span>` : ''}</td>
        <td class="${x.amount < 0 ? 'late' : 'good'}">${x.amount > 0 ? '+' : '−'}${money(Math.abs(x.amount))}</td>
      </tr>`)}
    </table></div>
    ${list.length > shown.length ? html`<button style="margin-top:10px" data-act="hMore">Показати ще (${list.length - shown.length})</button>` : ''}`
      : html`<p class="muted">Подій за цей період і вибраними фільтрами немає.</p>`}`;
}
const histTab = () => html`<div class="card">
  <div class="sec-h"><h3>Фінансова історія</h3><button class="tbtn" data-act="hExport">Експорт CSV</button></div>
  <div class="hist-tools">
    <input id="hq" type="search" placeholder="Пошук за учнем, категорією, описом…" value="${hq}" autocomplete="off">
    <div class="seg">${[['all', 'Усе'], ['payment', 'Оплати'], ['refund', 'Повернення'], ['expense', 'Витрати']].map(([k, t]) => html`<button class="${hType === k ? 'primary' : ''}" data-act="hType" data-k="${k}">${t}</button>`)}</div>
  </div>
  <div id="hlist"></div>
</div>`;

export function renderFinance(el) {
  const db = store.get();
  if (mode === 'all' && tab !== 'hist') mode = 'month';
  const p = curPeriod();
  const body = tab === 'over' ? overview(db, p)
    : tab === 'inc' ? incomeCard(db, p)
      : tab === 'exp' ? expensesCard(db, p)
        : tab === 'hours' ? hoursCard(db, p)
          : tab === 'debt' ? debtsCard(db)
            : histTab();

  mount(el, html`<div class="pwrap">
    <div class="row" style="margin:14px 0"><div class="spacer">
      <h2 style="margin:0">Аналіз</h2>
      <div class="muted">Оплати вносяться в кабінеті учня на вкладці «Оплата за заняття».</div>
    </div></div>
    <div class="tabs">${TABS.map(([k, t]) => html`<button class="tab ${k === tab ? 'on' : ''}" data-act="finTab" data-t="${k}">${t}</button>`)}</div>
    <div class="panel">${tab === 'debt' ? '' : periodBar(p)}<div style="margin-top:14px">${body}</div></div>
  </div>`);

  el.querySelector('.pwrap').onclick = e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const d = b.dataset;

    switch (d.act) {
      case 'finTab': tab = d.t; break;
      case 'perMode': mode = d.m; hLimit = 100; break;
      case 'perPrev': anchor = shiftAnchor(mode, anchor, -1); break;
      case 'perNext': anchor = shiftAnchor(mode, anchor, 1); break;
      case 'perToday': anchor = new Date(); break;
      case 'finToggle': {
        const id = Number(d.id);
        open.has(id) ? open.delete(id) : open.add(id);
        break;
      }
      case 'hType': hType = d.k; hLimit = 100; break;
      case 'hMore': hLimit += 100; break;
      default: return;
    }
    renderFinance(el);
  };

  const fo = el.querySelector('#fo');
  if (fo) fo.onchange = e => { onlyOverdue = e.target.checked; renderFinance(el); };

  const fhw = el.querySelector('#fhw');
  if (fhw) fhw.onchange = e => { onlyOverdueHw = e.target.checked; renderFinance(el); };

  const ec = el.querySelector('#expCat');
  if (ec) ec.onchange = e => { expCat = e.target.value; renderFinance(el); };

  const es = el.querySelector('#expStu');
  if (es) es.onchange = e => { expStudent = e.target.value; renderFinance(el); };

  const rf = el.querySelector('#rf'), rt = el.querySelector('#rt');
  if (rf) {
    const upd = () => {
      let a = rf.value, b = rt.value;
      if (!a || !b) return;
      if (a > b) [a, b] = [b, a];
      range = { from: a, to: b };
      renderFinance(el);
    };
    rf.onchange = upd; rt.onchange = upd;
  }

  const hl = el.querySelector('#hlist');
  if (hl) {
    const paint = () => mount(hl, histBody(db, p));
    paint();
    const hqEl = el.querySelector('#hq');
    if (hqEl) hqEl.oninput = e => { hq = e.target.value; hLimit = 100; paint(); };
  }
}