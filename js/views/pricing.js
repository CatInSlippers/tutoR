import { html, mount, delegate } from '../core/html.js';
import * as store from '../core/store.js';
import { askForm, askNotice } from '../core/ui.js';
import { dateKey } from '../core/dates.js';
import { calcPrice, effectiveHourly, autoInputs } from '../domain/pricing.js';
import { setPrice, priceNow } from '../domain/prices.js';

const money = n => (Math.round(n * 100) / 100).toLocaleString('uk-UA') + ' грн';
const FIELDS = [
    ['R', 'Бажана оплата праці', 'грн/год, чиста'],
    ['d', 'Тривалість заняття', 'хв'],
    ['p', 'Підготовка до заняття', 'хв'],
    ['M', 'Матеріали на заняття', 'грн'],
    ['O', 'Накладні витрати на заняття', 'грн'],
    ['q', 'Пропуски без оплати', '%'],
    ['t', 'Податок', '% від доходу'],
    ['step', 'Заокруглення вгору до', 'грн']
];
// Стан сторінки живе в пам'яті: вибраний учень і значення, виправлені вручну
let sid = null, manual = {};

export function renderPricing(el) {
    const db = store.get(), students = db.students.filter(x => !x.archived).sort((a, b) => a.name.localeCompare(b.name, 'uk'));
    if (sid != null && !db.students.some(x => x.id === sid)) sid = null;
    const s = sid == null ? null : db.students.find(x => x.id === sid), A = autoInputs(db, s), I = A.info;

    const vals = () => { const v = {}; FIELDS.forEach(([k]) => { v[k] = Math.max(0, k in manual ? manual[k] : A.vals[k]); }); return v; };
    const conv = v => ({ ...v, q: v.q / 100, t: v.t / 100 });
    const hint = k => ({
        R: 'з налаштувань', t: 'з налаштувань', step: 'з налаштувань',
        d: I.slot ? 'з розкладу учня' : 'за замовчуванням',
        p: I.held ? `${I.prepMin} хв підготовки на ${I.held} проведених занять за ${I.days} дн.` : 'у періоді ще немає проведених занять',
        O: I.held ? `${I.exp} грн витрат (крім матеріалів) на ${I.held} занять за ${I.days} дн.` : 'у періоді ще немає проведених занять',
        q: `${I.unpaid} із ${I.held + I.missed} занять без оплати за ${I.days} дн.`,
        M: s ? (A.mats.length ? A.mats.map(m => `${m.name}: частка ${m.share} грн ÷ ${I.N} = ${m.per} грн (ще ${m.left} зан.)`).join('; ') : `немає матеріалів, що ще окупаються (ближчі ${I.N} занять після додавання)`) : 'оберіть учня'
    })[k];

    mount(el, html`<div class="pwrap">
    <div style="margin:14px 0"><h2 style="margin:0">Ціноутворення</h2>
      <div class="muted">Калькулятор вартості заняття. Значення підставляються автоматично з ваших даних, їх можна змінити, результат перераховується одразу.</div></div>
    <div class="card perbar"><label style="margin:0">Учень</label>
      <select id="pStu" style="max-width:340px"><option value="">Без учня (загальний розрахунок)</option>${students.map(x => html`<option value="${x.id}" ${x.id === sid ? 'selected' : ''}>${x.name}</option>`)}</select></div>
    <div class="prc">
      <div class="card"><div class="sec-h"><h3>Вхідні дані</h3></div>
        ${FIELDS.map(([k, label, unit]) => html`<div class="pin"><div><label style="margin:0">${label}</label><div class="muted pin-h">${k in manual ? 'змінено вручну; ' : 'авто: '}${hint(k)}</div></div>
          <div class="pin-i"><input id="p_${k}" type="number" step="any" min="0" value="${k in manual ? manual[k] : A.vals[k]}"><span>${unit}</span></div>
          <button class="tbtn" id="rs_${k}" data-act="pReset" data-k="${k}" title="Повернути автоматичне значення" ${k in manual ? '' : 'hidden'}>↺</button></div>`)}</div>
      <div class="card" id="res"></div></div></div>`);

    const paintRes = () => {
        const v = vals(), c = calcPrice(conv(v)), cur = s ? priceNow(s) : null, eff = cur != null ? effectiveHourly(cur, conv(v)) : null;
        const segs = [['Викладання', c.T, '#4c6fff'], ['Підготовка', c.P, '#7aa2ff'], ['Матеріали', c.M, '#2e9e6b'], ['Накладні витрати', c.O, '#e6892e'], ['Запас на пропуски', c.reserve, '#9333ea'], ['Податки', c.tax, '#9aa0ac']];
        const pct = x => c.raw > 0 ? Math.round(x / c.raw * 100) : 0;
        mount(el.querySelector('#res'), html`<div class="sec-h"><h3>Рекомендована вартість заняття</h3></div>
      <div class="bigprice">${money(c.rec)}</div>
      <div class="muted" style="margin-bottom:6px">Точний розрахунок ${money(c.raw)}${c.round > 0.005 ? `, заокруглено вгору на ${money(c.round)}` : ''}. Повна собівартість заняття (з вашою оплатою): ${money(c.C)}.</div>
      <div class="pbar">${segs.map(([n, x, col]) => html`<i title="${n}: ${money(x)}" style="width:${c.raw > 0 ? x / c.raw * 100 : 0}%;background:${col}"></i>`)}</div>
      <table class="hist"><tr><th>Складова ціни</th><th>Сума</th><th>Частка</th></tr>
        ${segs.map(([n, x, col]) => html`<tr><td><span class="pleg" style="background:${col}"></span>${n}</td><td>${money(x)}</td><td>${pct(x)}%</td></tr>`)}
        <tr><td><b>Разом (без заокруглення)</b></td><td><b>${money(c.raw)}</b></td><td></td></tr>
        <tr><td>Заокруглення</td><td>${money(c.round)}</td><td></td></tr></table>
      ${s ? html`<div class="pcheck"><div>Поточна ціна учня: <b>${money(cur)}</b>${Math.abs(c.rec - cur) < 0.005 ? '' : html` · ${c.rec > cur ? 'рекомендована на ' + money(c.rec - cur) + ' вища' : 'рекомендована на ' + money(cur - c.rec) + ' нижча'}`}</div>
          <div class="${eff < vals().R ? 'late' : 'good'}">При поточній ціні ви отримуєте приблизно <b>${money(eff)}/год</b> чистими (бажано ${money(vals().R)}/год).</div>
          <button class="primary" data-act="pApply" style="margin-top:10px">Встановити ціну в картці учня</button></div>`
                : html`<p class="muted" style="margin:10px 0 0">Оберіть учня, щоб порівняти з його поточною ціною й зберегти розраховану.</p>`}`);
    };
    paintRes();

    el.querySelector('#pStu').onchange = e => { sid = e.target.value ? +e.target.value : null; manual = {}; renderPricing(el); };
    FIELDS.forEach(([k]) => {
        el.querySelector('#p_' + k).oninput = e => {
            const raw = e.target.value;
            if (raw === '' || !isFinite(Number(raw))) delete manual[k]; else manual[k] = Number(raw);
            el.querySelector('#rs_' + k).hidden = !(k in manual);
            paintRes();
        };
    });
    delegate(el, {
        pReset: b => { delete manual[b.dataset.k]; renderPricing(el); },
        async pApply() {
            if (!s) return;
            const v = vals(), c = calcPrice(conv(v));
            const r = await askForm(`Встановити ціну: ${s.name}`, [
                { k: 'price', label: 'Ціна заняття, грн', type: 'number', min: 0, required: true, value: c.rec },
                { k: 'from', label: 'Діє з дати (заняття до цієї дати лишаються за старою ціною)', type: 'date', required: true, value: dateKey(new Date()) }]);
            if (!r) return;
            try {
                store.update(d => {
                    setPrice(d, s.id, r.price, r.from);
                    d.students.find(x => x.id === s.id).priceCalc = { date: dateKey(new Date()), rec: c.rec, rate: v.R, from: r.from };
                });
            } catch (e) { askNotice(e.message); }
        }
    });
}