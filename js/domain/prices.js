import { dateKey } from '../core/dates.js';

// Історія ціни учня: s.prices = [{ from, price }] за зростанням from. Без історії діє s.lessonPrice.
export function priceOn(s, date) {
    const h = s.prices;
    if (!h || !h.length) return s.lessonPrice;
    let p = h[0].price; // раніше за перший запис діє перша ціна
    for (const x of h) { if (x.from <= date) p = x.price; else break; }
    return p;
}
export const priceNow = s => priceOn(s, dateKey(new Date()));

// Викликати всередині store.update. Заняття до дати from лишаються за старою ціною.
export function setPrice(db, studentId, price, from) {
    const s = db.students.find(x => x.id === studentId); if (!s) throw new Error('Учня не знайдено.');
    const n = Math.round(Number(price) * 100) / 100;
    if (!(n >= 0)) throw new Error('Ціна має бути числом не менше 0.');
    if (!from) throw new Error('Вкажіть дату, з якої діє ціна.');
    const hist = s.prices && s.prices.length ? s.prices.map(x => ({ ...x })) : [{ from: '0000-01-01', price: s.lessonPrice }];
    const i = hist.findIndex(x => x.from === from);
    if (i >= 0) hist[i].price = n; else hist.push({ from, price: n });
    hist.sort((a, b) => a.from.localeCompare(b.from));
    s.prices = hist.filter((x, k) => k === 0 || x.price !== hist[k - 1].price); // однакові ціни підряд зливаються
    s.lessonPrice = priceOn(s, dateKey(new Date()));
}