import { html } from '../core/html.js';
import * as store from '../core/store.js';
import { askForm, askNotice } from '../core/ui.js';
import { dateKey, dateFrom, ua } from '../core/dates.js';
import { priceNow, setPrice } from '../domain/prices.js';

// Рядок ціни для картки «Оплата»: поточна ціна, кнопка зміни й історія змін
export function priceBlock(s) {
    const h = s.prices || [];
    return html`<div class="irow"><span class="muted">Ціна заняття</span><span><b>${priceNow(s)} грн</b> <button class="tbtn" data-act="priceChange" data-sid="${s.id}">Змінити ціну</button></span></div>
    ${s.priceCalc ? html`<div class="muted" style="font-size:12px;margin:2px 0 6px">Остання калькуляція від ${ua(dateFrom(s.priceCalc.date))}: рекомендовано ${s.priceCalc.rec} грн при оплаті ${s.priceCalc.rate} грн/год</div>` : ''}
    ${h.length > 1 ? html`<details style="margin:4px 0 8px"><summary class="muted">Історія цін</summary>
      ${h.map(x => html`<div class="irow"><span class="muted">${x.from === '0000-01-01' ? 'від початку' : 'з ' + ua(dateFrom(x.from))}</span><span>${x.price} грн</span></div>`)}</details>` : ''}`;
}

export const priceHandlers = {
    async priceChange(b) {
        const s = store.get().students.find(x => x.id === +b.dataset.sid); if (!s) return;
        const v = await askForm('Змінити ціну заняття', [
            { k: 'price', label: 'Нова ціна, грн', type: 'number', min: 0, required: true, value: priceNow(s) },
            { k: 'from', label: 'Діє з дати (заняття до цієї дати лишаються за старою ціною)', type: 'date', required: true, value: dateKey(new Date()) }]);
        if (v) try { store.update(db => setPrice(db, s.id, v.price, v.from)); } catch (e) { askNotice(e.message); }
    }
};