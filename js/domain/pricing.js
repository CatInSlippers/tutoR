import { dateKey, addDays } from '../core/dates.js';
import { finance } from './finance.js';
import { hoursReport } from './hours.js';
import { currentSlots } from './schedule.js';

// Налаштування ціноутворення з settings (з розумними значеннями за замовчуванням)
export const PRICE_DEFAULTS = { hourlyRate: 200, taxPct: 0, priceN: 10, roundStep: 10, autoDays: 90 };
export function priceSettings(db) {
    const o = { ...PRICE_DEFAULTS };
    for (const k in o) { const v = db.settings[k]; if (typeof v === 'number' && isFinite(v)) o[k] = v; }
    return o;
}
const r1 = n => Math.round(n * 10) / 10, r2 = n => Math.round(n * 100) / 100;

// Формула (індивідуальні заняття):
//   T = R·d/60   P = R·p/60   C = T + P + M + O          — повна собівартість заняття
//   C′ = C / (1 − q)                                      — запас на пропуски без оплати
//   Ціна = C′ / (1 − t), округлення вгору до кроку step   — податок із доходу
export function calcPrice({ R, d, p, M, O, q, t, step }) {
    const T = R * d / 60, P = R * p / 60, C = T + P + M + O;
    const qq = Math.min(Math.max(q, 0), 0.99), tt = Math.min(Math.max(t, 0), 0.99);
    const withReserve = C / (1 - qq), raw = withReserve / (1 - tt);
    const rec = step > 0 ? Math.ceil(raw / step - 1e-9) * step : raw;
    return { T, P, M, O, C, reserve: withReserve - C, tax: raw - withReserve, raw, rec, round: rec - raw };
}
// Реальна оплата за годину (після податків і з урахуванням пропусків) при заданій ціні
export function effectiveHourly(price, { d, p, M, O, q, t }) {
    const h = (d + p) / 60, qq = Math.min(Math.max(q, 0), 0.99), tt = Math.min(Math.max(t, 0), 0.99);
    return h > 0 ? (price * (1 - qq) * (1 - tt) - M - O) / h : 0;
}

// Автоматичні вхідні дані з реальних даних. Значення в одиницях інтерфейсу (q і t у відсотках).
export function autoInputs(db, s) {
    const S = priceSettings(db), today = dateKey(new Date()), from = dateKey(addDays(new Date(), -S.autoDays));
    const h = hoursReport(db, from, today), held = h.teach.n;

    // пропуски учня без списання серед усіх занять, що відбулися або були пропущені учнем
    let missed = 0, unpaid = 0;
    db.students.forEach(st => finance(db, st).view.forEach(r => {
        if (r.l.date < from || r.l.date > today || r.l.status !== 'Пропущено (учень)') return;
        missed++; if (!r.charged) unpaid++;
    }));
    const q = held + missed ? unpaid / (held + missed) * 100 : 0;

    // накладні: усі витрати, внесені не через розділ «Матеріали»
    const exp = db.expenses.filter(e => e.date >= from && e.date <= today).reduce((a, e) => a + e.amount, 0);

    // матеріали: частка учня ÷ N, поки після додавання матеріалу в учня було менше N занять
    const N = S.priceN; let M = 0; const mats = [];
    if (s) {
        const rows = finance(db, s).view.filter(r => r.charged && !r.future && r.l.date <= today);
        db.materials.filter(m => !m.archived && m.price > 0 && m.studentIds.includes(s.id)).forEach(m => {
            const share = m.price / m.studentIds.length, left = N - rows.filter(r => r.l.date >= m.date).length;
            if (left > 0) { M += share / N; mats.push({ name: m.name, share: r2(share), per: r2(share / N), left }); }
        });
    }
    const slot = s && currentSlots(s)[0];
    return {
        vals: { R: S.hourlyRate, d: slot ? slot.durationMinutes : 60, p: held ? Math.round(h.prep.done / held) : 0, M: r2(M), O: held ? r2(exp / held) : 0, q: r1(q), t: S.taxPct, step: S.roundStep },
        info: { held, prepMin: h.prep.done, exp: r2(exp), missed, unpaid, days: S.autoDays, N, slot: !!slot },
        mats
    };
}