import { html, mount } from '../core/html.js';
import * as store from '../core/store.js';
import { priceSettings } from '../domain/pricing.js';

// Межі значень налаштувань ціноутворення: [мін, макс, ціле?]
const LIM = { hourlyRate: [0, 1e6, false], taxPct: [0, 99, false], priceN: [1, 500, true], roundStep: [0, 1000, false], autoDays: [7, 730, true] };
const PRICE_FIELDS = [
    ['hourlyRate', 'Бажана чиста оплата праці, грн/год', 'Скільки ви хочете заробляти за годину після податків.'],
    ['taxPct', 'Податок, % від доходу', 'Одна ставка для розрахунку. Фіксовані щомісячні платежі краще внести як витрати: вони потраплять у накладні.'],
    ['priceN', 'Розподіляти вартість матеріалів на ближчі N занять', 'Матеріал входить у ціну, поки після його додавання в учня було менше N занять.'],
    ['roundStep', 'Заокруглювати ціну вгору до, грн', 'Наприклад, 10: 380,12 стане 390. Нуль вимикає заокруглення.'],
    ['autoDays', 'Період для автоматичних розрахунків, днів', 'Підготовка, накладні витрати й частка пропусків беруться з даних за цей період.']
];

export function renderSettings(el) {
    const db = store.get(), st = db.settings, P = priceSettings(db);
    mount(el, html`<div class="pwrap"><h2 style="margin:14px 0">Налаштування</h2>
    <div class="card"><div class="sec-h"><h3>Оплата</h3></div>
      <label>Пропуск учня за замовчуванням</label>
      <select id="sChg"><option value="no" ${st.chargeMissed ? '' : 'selected'}>Не списувати</option><option value="yes" ${st.chargeMissed ? 'selected' : ''}>Списувати як проведене</option></select>
      <p class="muted">Діє, якщо в учня чи в самому занятті не вказано інше. Перенесене й скасоване заняття, а також пропуск викладача не списуються ніколи.</p>
      <label>Строк оплати, днів</label>
      <input id="sGrace" type="number" min="0" step="1" value="${st.graceDays}">
      <p class="muted">Скільки днів після заняття (для пакета — після першого заняття пакета) оплата вважається вчасною.</p></div>
    <div class="card" style="margin-top:16px"><div class="sec-h"><h3>Ціноутворення</h3></div>
      ${PRICE_FIELDS.map(([k, l, h]) => html`<label>${l}</label><input type="number" step="any" class="pset" data-k="${k}" value="${P[k]}"><p class="muted">${h}</p>`)}</div></div>`);

    el.querySelector('#sChg').onchange = e => store.update(s => { s.settings.chargeMissed = e.target.value === 'yes'; });
    el.querySelector('#sGrace').onchange = e => { const n = Math.max(0, Math.round(Number(e.target.value) || 0)); store.update(s => { s.settings.graceDays = n; }); };
    el.querySelectorAll('.pset').forEach(inp => {
        inp.onchange = () => {
            const k = inp.dataset.k, [lo, hi, int] = LIM[k]; let n = Number(inp.value);
            if (!isFinite(n)) n = P[k];
            n = Math.min(hi, Math.max(lo, int ? Math.round(n) : n));
            store.update(s => { s.settings[k] = n; });
        };
    });
}