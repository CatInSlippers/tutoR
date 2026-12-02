import { dateKey, dateFrom, addDays, getMonday } from '../core/dates.js';
import { finance } from './finance.js';

const net = o => o.type === 'refund' ? -o.amount : o.amount;
const r2 = n => Math.round(n * 100) / 100;

export const spanDays = p => Math.round((dateFrom(p.to) - dateFrom(p.from)) / 864e5) + 1;
export const shiftAnchor = (mode, anchor, n) => mode === 'week' ? addDays(anchor, 7 * n) : new Date(anchor.getFullYear(), anchor.getMonth() + n, 1);

// Період: тиждень (пн–нд), календарний місяць або довільний діапазон range { from, to }
export function periodOf(mode, anchor, range) {
    if (mode === 'range') return { from: range.from, to: range.to };
    if (mode === 'week') { const a = getMonday(anchor); return { from: dateKey(a), to: dateKey(addDays(a, 6)) }; }
    return { from: dateKey(new Date(anchor.getFullYear(), anchor.getMonth(), 1)), to: dateKey(new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0)) };
}
// Попередній період для порівняння (для довільного діапазону це відрізок такої ж тривалості перед ним)
export function prevPeriod(mode, anchor, range) {
    if (mode !== 'range') return periodOf(mode, shiftAnchor(mode, anchor, -1));
    const n = spanDays(range);
    return { from: dateKey(addDays(dateFrom(range.from), -n)), to: dateKey(addDays(dateFrom(range.from), -1)) };
}

// Отримано за період: оплати мінус повернення за датою операції
export const receivedIn = (db, from, to) => r2(db.ops.filter(o => o.date >= from && o.date <= to).reduce((a, o) => a + net(o), 0));

// Стовпчики діаграми: по днях, а для довгих періодів (понад 62 дні) по місяцях
export function buckets(p, byDate) {
    const out = [];
    if (spanDays(p) <= 62) {
        for (let d = dateFrom(p.from); dateKey(d) <= p.to; d = addDays(d, 1)) { const k = dateKey(d); out.push({ from: k, to: k, v: byDate.get(k) || 0, daily: true }); }
        return out;
    }
    const f = dateFrom(p.from);
    for (let d = new Date(f.getFullYear(), f.getMonth(), 1); dateKey(d) <= p.to; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
        const a = dateKey(d), e = dateKey(new Date(d.getFullYear(), d.getMonth() + 1, 0)); let v = 0;
        byDate.forEach((x, k) => { if (k >= a && k <= e && k >= p.from && k <= p.to) v += x; });
        out.push({ from: a, to: e, v, daily: false });
    }
    return out;
}

export function incomeReport(db, from, to) {
    const ops = db.ops.filter(o => o.date >= from && o.date <= to).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    const days = new Map(), by = new Map();
    ops.forEach(o => {
        days.set(o.date, (days.get(o.date) || 0) + net(o));
        const e = by.get(o.studentId) || { id: o.studentId, sum: 0, n: 0 }; e.sum += net(o); if (o.type === 'payment') e.n++; by.set(o.studentId, e);
    });
    // нараховано: платні заняття періоду (проведені й списані пропуски), без майбутніх занять пакета
    let earned = 0, lessons = 0;
  db.students.forEach(s => { finance(db, s).rows.filter(r => !r.future && r.l.date >= from && r.l.date <= to).forEach(r => { earned += r.price; lessons++; }); });
      return {
        ops, days, received: r2(ops.reduce((a, o) => a + net(o), 0)),
        payments: ops.filter(o => o.type === 'payment').length, refunds: r2(ops.filter(o => o.type === 'refund').reduce((a, o) => a + o.amount, 0)),
        byStudent: [...by.values()].sort((a, b) => b.sum - a.sum), earned: r2(earned), lessons
    };
}