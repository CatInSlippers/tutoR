import { html, mount, delegate } from '../core/html.js';
import * as store from '../core/store.js';
import { modal, askConfirm, askNotice } from '../core/ui.js';
import { dateKey, dateFrom, addDays, ua, DAYS_SHORT } from '../core/dates.js';
import { allDebts } from '../domain/debts.js';
import { periodOf, prevPeriod, shiftAnchor, incomeReport, receivedIn, buckets, spanDays } from '../domain/income.js';
import { categoriesOf, expenseReport, saveExpense, deleteExpense } from '../domain/expenses.js';
import { hoursReport } from '../domain/hours.js';
import { fmtDur } from '../domain/dayload.js';
import { historyIn, historySummary } from '../domain/history.js';

const money = n => (Math.round(n * 100) / 100).toLocaleString('uk-UA') + ' грн';
const stat = (n, t, cls = '') => html`<div class="stat ${cls}"><b>${n}</b><span>${t}</span></div>`;
const TABS = [['over', 'Огляд'], ['inc', 'Доходи'], ['exp', 'Витрати'], ['hours', 'Години'], ['debt', 'Борги'], ['hist', 'Історія']];

// Стан сторінки живе в пам'яті
let tab = 'over', mode = 'month', anchor = new Date(), onlyOverdue = false, hq = '', hType = 'all', hLimit = 100;
let range = { from: dateKey(addDays(new Date(), -29)), to: dateKey(new Date()) };
const open = new Set(); // учні з розгорнутою деталізацією боргу

const curPeriod = () => mode === 'all' ? { from: '0000-01-01', to: '9999-12-31' } : periodOf(mode, anchor, range);
const periodLabel = p => mode === 'all' ? 'Весь час' : mode === 'month' ? dateFrom(p.from).toLocaleDateString('uk-UA', { month: 'long', year: 'numeric' }) : `${ua(dateFrom(p.from))} – ${ua(dateFrom(p.to))}`;
const barLabel = (b, p) => { const d = dateFrom(b.from); return { ...b, label: b.daily ? (mode === 'week' ? `${DAYS_SHORT[d.getDay()]} ${d.getDate()}` : String(d.getDate())) : d.toLocaleDateString('uk-UA', { month: 'short' }), title: b.daily ? ua(d) : d.toLocaleDateString('uk-UA', { month: 'long', year: 'numeric' }) }; };

const periodBar = p => html`<div class="card perbar">
  <div class="seg">${[['week', 'Тиждень'], ['month', 'Місяць'], ['range', 'Період'], ...(tab === 'hist' ? [['all', 'Весь час']] : [])].map(([m, t]) => html`<button class="${mode === m ? 'primary' : ''}" data-act="perMode" data-m="${m}">${t}</button>`)}</div>
  ${mode === 'range' ? html`<div class="row" style="gap:6px"><input type="date" id="rf" value="${range.from}"><span>–</span><input type="date" id="rt" value="${range.to}"></div>`
    : mode === 'all' ? ''
      : html`<div class="row" style="gap:6px"><button data-act="perPrev" title="Назад">‹</button><button class="todaybtn" data-act="perToday" title="Сьогодні">${new Date().getDate()}</button><button data-act="perNext" title="Вперед">›</button></div>`}
  <b class="spacer" style="text-align:right">${periodLabel(p)}</b></div>`;

// ---------- огляд ----------
function overview(db, p) {
  const r = incomeReport(db, p.from, p.to), spent = expenseReport(db, p.from, p.to).total, left = r.received - spent;
  const h = hoursReport(db, p.from, p.to), debts = allDebts(db), over = debts.filter(x => x.overdue > 0.005).slice(0, 5);
  const totalDebt = debts.reduce((a, x) => a + x.debt, 0), totalOver = debts.reduce((a, x) => a + x.overdue, 0), recent = historyIn(db, p.from, p.to).slice(0, 6);
  return html`<div class="fstats">${stat(money(r.received), 'отримано', r.received > 0 ? 'good' : '')}${stat(money(spent), 'витрати')}${stat(money(left), 'залишок (до податків)', left < 0 ? 'bad' : left > 0 ? 'good' : '')}${stat(fmtDur(h.total.done), 'робочих годин')}</div>
    <div class="fstats">${stat(money(totalDebt), `заборгованість · ${debts.length} учн.`, totalDebt ? 'bad' : '')}${stat(money(totalOver), 'з них прострочено', totalOver ? 'bad' : '')}${stat(r.payments, 'оплат за період')}${stat(r.lessons, 'оплачуваних занять')}</div>
    <div class="inc-cols">
      <div class="card"><div class="sec-h"><h3>Потребує уваги</h3><button class="tbtn" data-act="finTab" data-t="debt">Усі борги →</button></div>
        ${over.length ? html`<table class="hist">${over.map(x => html`<tr><td><a class="slink" href="#/student/${x.s.id}">${x.s.name}</a></td><td><b class="late">${money(x.overdue)}</b></td><td class="muted">${x.oldest} дн.</td></tr>`)}</table>`
      : html`<p class="muted" style="margin:6px 0 0">Прострочених боргів немає.</p>`}</div>
      <div class="card"><div class="sec-h"><h3>Останні події</h3><button class="tbtn" data-act="finTab" data-t="hist">Уся історія →</button></div>
        ${recent.length ? html`<table class="hist">${recent.map(x => html`<tr><td>${ua(dateFrom(x.date))}</td><td><span class="evt ${x.kind}">${x.title}</span></td><td>${x.who}</td><td class="${x.amount < 0 ? 'late' : 'good'}">${x.amount > 0 ? '+' : '−'}${money(Math.abs(x.amount))}</td></tr>`)}</table>`
      : html`<p class="muted" style="margin:6px 0 0">За цей період подій немає.</p>`}</div></div>`;
}

// ---------- доходи ----------
function incomeCard(db, p) {
  const r = incomeReport(db, p.from, p.to), pp = prevPeriod(mode, anchor, range), prev = receivedIn(db, pp.from, pp.to), diff = r.received - prev;
  const word = mode === 'week' ? 'тиждень' : mode === 'month' ? 'місяць' : `період (${spanDays(p)} дн.)`;
  const cmp = !prev && !r.received ? '' : Math.abs(diff) < 0.005 ? `так само, як за попередній ${word}`
    : `${diff > 0 ? '▲' : '▼'} ${money(Math.abs(diff))} ${diff > 0 ? 'більше' : 'менше'}, ніж за попередній ${word}`;
  const bars = buckets(p, r.days).map(b => ({ ...barLabel(b, p), v: Math.max(0, b.v) }));
  const max = Math.max(0, ...bars.map(b => b.v)), nameOf = id => db.students.find(s => s.id === id)?.name || 'учня видалено';
  return html`<div class="card"><div class="sec-h"><h3>Доходи</h3></div>
    <div class="fstats">${stat(money(r.received), 'отримано (оплати мінус повернення)', r.received > 0 ? 'good' : '')}${stat(r.payments, 'оплат')}${r.refunds ? stat(money(r.refunds), 'повернень') : ''}${stat(money(r.earned), `нараховано за ${r.lessons} зан.`)}</div>
    ${cmp ? html`<p class="${diff < 0 ? 'late' : 'good'}" style="margin:0 0 12px;font-size:13px">${cmp}</p>` : ''}
    <div class="bars">${bars.map(b => html`<div class="bar" title="${b.title}: ${money(b.v)}"><div class="bar-in"><i style="height:${max ? Math.round(b.v / max * 100) : 0}%"></i></div><span>${b.label}</span></div>`)}</div>
    ${r.ops.length ? html`<div class="inc-cols">
      <div><h4 class="subh">За учнями</h4><table class="hist"><tr><th>Учень</th><th>Оплат</th><th>Отримано</th><th>Частка</th></tr>
        ${r.byStudent.map(e => html`<tr><td><a class="slink" href="#/student/${e.id}">${nameOf(e.id)}</a></td><td>${e.n}</td><td>${money(e.sum)}</td><td>${r.received > 0 ? Math.round(e.sum / r.received * 100) + '%' : '—'}</td></tr>`)}</table></div>
      <div><h4 class="subh">Операції періоду</h4><table class="hist"><tr><th>Дата</th><th>Учень</th><th>Сума</th><th>Примітка</th></tr>
        ${r.ops.map(o => html`<tr><td>${ua(dateFrom(o.date))}</td><td>${nameOf(o.studentId)}</td><td>${o.type === 'refund' ? '−' : '+'}${money(o.amount)}</td><td>${o.type === 'refund' ? 'повернення' : ''}${o.note ? ` ${o.note}` : ''}</td></tr>`)}</table></div></div>`
      : html`<p class="muted" style="margin:12px 0 0">Оплат за цей період не було.</p>`}</div>`;
}

// ---------- робочі години ----------
function hoursCard(db, p) {
  const h = hoursReport(db, p.from, p.to), t = h.total;
  const bars = buckets(p, h.days).map(b => barLabel(b, p)), max = Math.max(0, ...bars.map(b => b.v));
  const ratio = h.teach.done && h.prep.done ? Math.round(h.prep.done / (h.teach.done / 60)) : 0;
  const kindName = { prep: 'підготовка', work: 'інша робота', personal: 'не рахується' };
  return html`<div class="card"><div class="sec-h"><h3>Робочі години</h3></div>
    <div class="fstats">${stat(fmtDur(h.teach.done), `викладання · ${h.teach.n} зан.`)}${stat(fmtDur(h.prep.done), 'підготовка')}${stat(fmtDur(h.work.done), 'інша робота')}${stat(fmtDur(t.done), 'разом робочих годин', t.done ? 'good' : '')}</div>
    ${t.planned ? html`<p class="muted" style="margin:0 0 8px;font-size:13px">Ще заплановано в цьому періоді: ${fmtDur(t.planned)} (викладання ${fmtDur(h.teach.planned)}, підготовка й інша робота ${fmtDur(h.prep.planned + h.work.planned)}).</p>` : ''}
    ${ratio ? html`<p class="muted" style="margin:0 0 12px;font-size:13px">На кожну годину викладання припадає приблизно ${ratio} хв підготовки.</p>` : ''}
    <div class="bars">${bars.map(b => html`<div class="bar" title="${b.title}: ${fmtDur(b.v)}"><div class="bar-in"><i style="height:${max ? Math.round(b.v / max * 100) : 0}%"></i></div><span>${b.label}</span></div>`)}</div>
    <div class="inc-cols">
      <div><h4 class="subh">За видами роботи</h4><table class="hist"><tr><th>Вид</th><th>Було</th><th>Заплановано</th></tr>
        <tr><td>Викладання</td><td>${fmtDur(h.teach.done)}</td><td>${h.teach.planned ? fmtDur(h.teach.planned) : '—'}</td></tr>
        ${h.cats.map(c => html`<tr class="${c.kind === 'personal' ? 'muted' : ''}"><td>${c.name} <span class="muted" style="font-size:12px">· ${kindName[c.kind]}</span></td><td>${c.done ? fmtDur(c.done) : '—'}</td><td>${c.planned ? fmtDur(c.planned) : '—'}</td></tr>`)}</table></div>
      <div><h4 class="subh">Викладання за учнями</h4>
        ${h.teach.byStudent.length ? html`<table class="hist"><tr><th>Учень</th><th>Занять</th><th>Годин</th></tr>
          ${h.teach.byStudent.map(e => html`<tr><td><a class="slink" href="#/student/${e.s.id}">${e.s.name}</a></td><td>${e.n}</td><td>${fmtDur(e.min)}</td></tr>`)}</table>`
      : html`<p class="muted">Проведених занять за цей період немає.</p>`}</div></div></div>`;
}

// ---------- витрати ----------
function expensesCard(db, p) {
  const e = expenseReport(db, p.from, p.to);
  return html`<div class="card"><div class="sec-h"><h3>Витрати</h3><button class="primary tbtn" data-act="expAdd">+ Витрата</button></div>
    ${e.list.length ? html`<div class="inc-cols">
      <div><h4 class="subh">За категоріями</h4><table class="hist"><tr><th>Категорія</th><th>Сума</th><th>Частка</th></tr>
        ${e.byCat.map(c => html`<tr><td>${c.name}</td><td>${money(c.sum)}</td><td><div class="shbar"><i style="width:${c.share}%"></i></div>${c.share}%</td></tr>`)}</table></div>
      <div><h4 class="subh">Список</h4><table class="hist"><tr><th>Дата</th><th>Категорія</th><th>Опис</th><th>Сума</th><th></th></tr>
        ${e.list.map(x => html`<tr><td>${ua(dateFrom(x.date))}</td><td>${x.category}</td><td>${x.note}${x.source === 'material' ? html` <span class="skchip">з матеріалів</span>` : ''}</td><td>${money(x.amount)}</td>
          <td>${x.source === 'material' ? html`<a class="tbtn" href="#/materials" title="Редагується в розділі «Матеріали»">↗</a>`
      : html`<button class="tbtn" data-act="expEdit" data-id="${x.id}" title="Редагувати">✎</button> <button class="danger tbtn" data-act="expDel" data-id="${x.id}" title="Видалити">×</button>`}</td></tr>`)}</table></div></div>`
      : html`<p class="muted">Витрат за цей період немає.</p>`}
    <p class="muted" style="margin:10px 0 0">Вартість матеріалів із розділу «Матеріали» потрапляє сюди автоматично на дату додавання, вносити її вдруге не треба.</p></div>`;
}

async function expenseDialog(db, e) {
  const cats = categoriesOf(db), cur = e?.category, list = cur && !cats.includes(cur) ? [cur, ...cats] : cats;
  const inner = html`<div class="grid2"><div><label>Дата</label><input type="date" name="date" value="${e?.date || dateKey(new Date())}" required></div>
      <div><label>Сума, грн</label><input type="number" name="amount" min="0.01" step="any" value="${e?.amount ?? ''}" required></div></div>
    <label>Категорія</label><select name="category">${list.map(c => html`<option ${c === (cur || list[0]) ? 'selected' : ''}>${c}</option>`)}<option value="__new">＋ Нова категорія…</option></select>
    <input name="newcat" placeholder="Назва нової категорії" hidden style="margin-top:6px">
    <label>Опис (необов’язково)</label><input name="note" value="${e?.note || ''}" placeholder="наприклад, збірник Істера, друк тестів">`.s;
  const wire = d => {
    const sel = d.querySelector('[name=category]'), nc = d.querySelector('[name=newcat]');
    sel.onchange = () => { const on = sel.value === '__new'; nc.hidden = !on; nc.required = on; if (on) nc.focus(); };
  };
  const d = await modal(e ? 'Витрата' : 'Нова витрата', inner, 'Зберегти', wire);
  if (d.returnValue !== 'ok') return null;
  const fd = new FormData(d.querySelector('form')), g = k => String(fd.get(k) ?? '').trim();
  return { date: g('date'), amount: Number(g('amount')), category: g('category') === '__new' ? g('newcat') : g('category'), note: g('note') };
}

// ---------- борги ----------
function debtsCard(db) {
  const all = allDebts(db), list = onlyOverdue ? all.filter(x => x.overdue > 0.005) : all;
  const tot = all.reduce((a, x) => ({ debt: a.debt + x.debt, overdue: a.overdue + x.overdue, pending: a.pending + x.pending }), { debt: 0, overdue: 0, pending: 0 });
  const details = x => html`<tr class="debt-det"><td colspan="7">
    ${x.credit > 0.005 ? html`<div class="muted" style="margin-bottom:6px">Частково сплачено ${money(x.credit)}: ця сума вже зарахована на найстаріше заняття, у списку нижче показана повна вартість заняття.</div>` : ''}
    ${x.unpaid.map(r => html`<div class="dline"><span>${ua(dateFrom(r.l.date))}</span><span class="muted">${r.l.status}${r.future ? ' (в пакеті)' : ''}</span><span>${money(r.price)}</span>
      <span>до ${ua(dateFrom(r.due))}</span>${r.late ? html`<b class="late">прострочено ${r.delay} дн.</b>` : html`<span class="muted">очікується</span>`}</div>`)}</td></tr>`;
  return html`<div class="fstats">${stat(money(tot.debt), `загальна заборгованість · ${all.length} учн.`, tot.debt ? 'bad' : '')}${stat(money(tot.overdue), 'з них прострочено', tot.overdue ? 'bad' : '')}${stat(money(tot.pending), 'очікується до оплати')}</div>
    <div class="card"><div class="sec-h"><h3>Борги за учнями</h3><label class="chk"><input type="checkbox" id="fo" ${onlyOverdue ? 'checked' : ''}> Лише прострочені</label></div>
      ${list.length ? html`<div class="hist-wrap"><table class="hist">
        <tr><th>Учень</th><th>Прострочено</th><th>Очікується</th><th>Разом</th><th>Найстарший борг</th><th>Остання оплата</th><th></th></tr>
        ${list.map(x => html`<tr><td><a class="slink" href="#/student/${x.s.id}"><b>${x.s.name}</b></a>${x.s.archived ? html` <span class="skchip">архів</span>` : ''}
            <div class="muted" style="font-size:12px">${x.s.payType === 'Пакет' ? `пакет, ${x.s.packSize} зан.` : 'за заняття'}</div></td>
          <td>${x.overdue > 0.005 ? html`<b class="late">${money(x.overdue)}</b><div class="muted" style="font-size:12px">${x.overdueN} зан.</div>` : '—'}</td>
          <td>${x.pending > 0.005 ? money(x.pending) : '—'}</td>
          <td><b>${money(x.debt)}</b></td>
          <td>${x.oldest ? html`${x.oldest} дн.<div class="muted" style="font-size:12px">з ${ua(dateFrom(x.since))}</div>` : '—'}</td>
          <td>${x.lastPay ? ua(dateFrom(x.lastPay)) : html`<span class="muted">ще не було</span>`}</td>
          <td><button class="tbtn" data-act="finToggle" data-id="${x.s.id}">${open.has(x.s.id) ? 'Сховати' : 'Деталі'}</button></td></tr>
          ${open.has(x.s.id) ? details(x) : ''}`)}
      </table></div>
      <p class="muted" style="margin:10px 0 0">«Очікується»: заняття, строк оплати яких ще не настав. Для пакета це й оплата наперед за поточний пакет. Строк оплати налаштовується на сторінці «Налаштування».</p>`
      : html`<p class="muted">${all.length ? 'Прострочених боргів немає.' : 'Заборгованостей немає: усі оплати вчасні.'}</p>`}</div>`;
}

// ---------- фінансова історія ----------
function filteredHistory(db, p) {
  const words = hq.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return historyIn(db, p.from, p.to).filter(x => (hType === 'all' || x.kind === hType) && words.every(w => `${x.title} ${x.who} ${x.note}`.toLowerCase().includes(w)));
}
function histBody(db, p) {
  const list = filteredHistory(db, p), s = historySummary(list), shown = list.slice(0, hLimit);
  return html`<div class="fstats">${stat(money(s.payments), 'надходження (оплати)', s.payments > 0 ? 'good' : '')}${stat(money(s.refunds), 'повернення')}${stat(money(s.expenses), 'витрати')}${stat((s.net > 0 ? '+' : s.net < 0 ? '−' : '') + money(Math.abs(s.net)), `різниця · ${s.n} подій`, s.net < 0 ? 'bad' : s.net > 0 ? 'good' : '')}</div>
    ${list.length ? html`<div class="hist-wrap"><table class="hist"><tr><th>Дата</th><th>Подія</th><th>Учень / категорія</th><th>Опис</th><th>Сума</th></tr>
      ${shown.map(x => html`<tr><td>${ua(dateFrom(x.date))}</td><td><span class="evt ${x.kind}">${x.title}</span></td>
        <td>${x.studentId ? html`<a class="slink" href="#/student/${x.studentId}">${x.who}</a>` : x.who}</td>
        <td>${x.note}${x.material ? html` <span class="skchip">з матеріалів</span>` : ''}</td>
        <td class="${x.amount < 0 ? 'late' : 'good'}">${x.amount > 0 ? '+' : '−'}${money(Math.abs(x.amount))}</td></tr>`)}</table></div>
      ${list.length > shown.length ? html`<button style="margin-top:10px" data-act="hMore">Показати ще (${list.length - shown.length})</button>` : ''}`
      : html`<p class="muted">Подій за цей період і вибраними фільтрами немає.</p>`}`;
}
const histTab = () => html`<div class="card"><div class="sec-h"><h3>Фінансова історія</h3><button class="tbtn" data-act="hExport">Експорт CSV</button></div>
  <div class="hist-tools"><input id="hq" type="search" placeholder="Пошук за учнем, категорією, описом…" value="${hq}" autocomplete="off">
    <div class="seg">${[['all', 'Усе'], ['payment', 'Оплати'], ['refund', 'Повернення'], ['expense', 'Витрати']].map(([k, t]) => html`<button class="${hType === k ? 'primary' : ''}" data-act="hType" data-k="${k}">${t}</button>`)}</div></div>
  <div id="hlist"></div></div>`;

export function renderFinance(el) {
  const db = store.get();
  if (mode === 'all' && tab !== 'hist') mode = 'month'; // «Весь час» доступний лише в історії
  const p = curPeriod();
  const body = tab === 'over' ? overview(db, p) : tab === 'inc' ? incomeCard(db, p) : tab === 'exp' ? expensesCard(db, p)
    : tab === 'hours' ? hoursCard(db, p) : tab === 'debt' ? debtsCard(db) : histTab();
  mount(el, html`<div class="pwrap">
    <div class="row" style="margin:14px 0"><div class="spacer"><h2 style="margin:0">Фінанси</h2>
      <div class="muted">Оплати вносяться в кабінеті учня на вкладці «Оплата за заняття».</div></div></div>
    <div class="tabs">${TABS.map(([k, t]) => html`<button class="tab ${k === tab ? 'on' : ''}" data-act="finTab" data-t="${k}">${t}</button>`)}</div>
    <div class="panel">${tab === 'debt' ? '' : periodBar(p)}<div style="margin-top:14px">${body}</div></div></div>`);

  const fo = el.querySelector('#fo'); if (fo) fo.onchange = e => { onlyOverdue = e.target.checked; renderFinance(el); };
  const rf = el.querySelector('#rf'), rt = el.querySelector('#rt');
  if (rf) { // довільний період: початок не може бути пізніше за кінець
    const upd = () => { let a = rf.value, b = rt.value; if (!a || !b) return; if (a > b) [a, b] = [b, a]; range = { from: a, to: b }; renderFinance(el); };
    rf.onchange = upd; rt.onchange = upd;
  }
  const hl = el.querySelector('#hlist');
  if (hl) { // історія: перемальовуємо лише список, щоб поле пошуку не втрачало фокус
    mount(hl, histBody(db, p));
    el.querySelector('#hq').oninput = e => { hq = e.target.value; hLimit = 100; mount(hl, histBody(store.get(), p)); };
  }
  const run = fn => { try { store.update(fn); } catch (e) { askNotice(e.message); } };
  delegate(el, {
    finTab: b => { tab = b.dataset.t; renderFinance(el); },
    finToggle: b => { const id = +b.dataset.id; open.has(id) ? open.delete(id) : open.add(id); renderFinance(el); },
    perMode: b => { mode = b.dataset.m; renderFinance(el); },
    perPrev: () => { anchor = shiftAnchor(mode, anchor, -1); renderFinance(el); },
    perNext: () => { anchor = shiftAnchor(mode, anchor, 1); renderFinance(el); },
    perToday: () => { anchor = new Date(); renderFinance(el); },
    hType: b => { hType = b.dataset.k; hLimit = 100; renderFinance(el); },
    hMore: () => { hLimit += 100; renderFinance(el); },
    hExport: () => { // CSV із роздільником «;» і BOM, щоб Excel правильно читав кирилицю
      const list = filteredHistory(store.get(), curPeriod()), q = v => `"${String(v).replace(/"/g, '""')}"`;
      const rows = [['Дата', 'Подія', 'Учень / категорія', 'Опис', 'Сума, грн'], ...list.map(x => [x.date, x.title, x.who, x.note, String(x.amount).replace('.', ',')])];
      const blob = new Blob(['\uFEFF' + rows.map(r => r.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'фінансова-історія.csv'; a.click(); URL.revokeObjectURL(a.href);
    },
    async expAdd() { const v = await expenseDialog(db, null); if (v) run(s => saveExpense(s, null, v)); },
    async expEdit(b) {
      const id = +b.dataset.id, e = store.get().expenses.find(x => x.id === id); if (!e) return;
      const v = await expenseDialog(store.get(), e); if (v) run(s => saveExpense(s, id, v));
    },
    async expDel(b) { const id = +b.dataset.id; if (await askConfirm('Видалити цю витрату?', 'Видалити')) run(s => deleteExpense(s, id)); }
  });
}