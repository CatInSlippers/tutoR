import { finance } from './finance.js';

const r2 = n => Math.round(n * 100) / 100;

// Борг учня: усього, прострочена частина, частина, строк якої ще не настав, та неоплачені заняття для деталізації
export function debtOf(db, s) {
    const f = finance(db, s);
    const unpaid = f.rows.filter(r => !r.paid), over = unpaid.filter(r => r.late);
    const paidSum = f.rows.filter(r => r.paid).reduce((a, r) => a + r.price, 0);
    const credit = Math.max(0, f.received - paidSum); // часткова оплата йде на найстаріше неоплачене заняття
    const overdue = r2(Math.min(f.debt, Math.max(0, over.reduce((a, r) => a + r.price, 0) - credit)));
    const lastPay = db.ops.filter(o => o.studentId === s.id && o.type === 'payment').map(o => o.date).sort().pop() || '';
    return {
        debt: r2(f.debt), overdue, pending: r2(Math.max(0, f.debt - overdue)), overdueN: over.length,
        oldest: over.length ? Math.max(...over.map(r => r.delay)) : 0, since: over[0]?.due || '', credit: r2(credit), unpaid, lastPay
    };
}

// Усі учні з боргом: спершу з найбільшою простроченою сумою
export const allDebts = db => db.students.map(s => ({ s, ...debtOf(db, s) })).filter(x => x.debt > 0.005)
    .sort((a, b) => b.overdue - a.overdue || b.debt - a.debt);