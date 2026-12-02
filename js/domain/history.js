import { expensesIn } from './expenses.js';

const r2 = n => Math.round(n * 100) / 100;

// Єдина стрічка грошових подій періоду: оплати, повернення та витрати (разом із вартістю матеріалів).
// amount зі знаком: надходження додатні, повернення й витрати від'ємні. Найновіші зверху.
export function historyIn(db, from, to) {
    const nameOf = id => db.students.find(s => s.id === id)?.name || 'учня видалено';
    const ops = db.ops.filter(o => o.date >= from && o.date <= to).map(o => ({
        n: o.id, date: o.date, kind: o.type === 'refund' ? 'refund' : 'payment', title: o.type === 'refund' ? 'Повернення' : 'Оплата',
        who: nameOf(o.studentId), studentId: o.studentId, note: o.note || '', amount: o.type === 'refund' ? -o.amount : o.amount, material: false
    }));
    const exps = expensesIn(db, from, to).map(e => ({
        n: Number(String(e.id).replace(/\D/g, '')), date: e.date, kind: 'expense', title: 'Витрата',
        who: e.category, studentId: null, note: e.note || '', amount: -e.amount, material: e.source === 'material'
    }));
    return [...ops, ...exps].sort((a, b) => b.date.localeCompare(a.date) || b.n - a.n);
}

export function historySummary(list) {
    const sum = k => r2(list.filter(x => x.kind === k).reduce((a, x) => a + Math.abs(x.amount), 0));
    const payments = sum('payment'), refunds = sum('refund'), expenses = sum('expense');
    return { payments, refunds, expenses, net: r2(payments - refunds - expenses), n: list.length };
}