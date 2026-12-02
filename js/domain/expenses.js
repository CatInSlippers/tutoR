import { nextId } from '../core/schema.js';

// Витрата: { id, date, amount, category, note }. Категорії зберігаються в settings.expenseCategories.
export const DEFAULT_CATEGORIES = ['Підручники', 'Роздруківки', 'Інтернет і зв’язок', 'Канцелярія', 'Інше'];
export const categoriesOf = db => db.settings.expenseCategories?.length ? db.settings.expenseCategories : DEFAULT_CATEGORIES;
const r2 = n => Math.round(n * 100) / 100;

// Матеріал із ціною теж є витратою (на дату додавання); категорія залежить від типу
const BOOKS = ['Підручник', 'Збірник задач', 'Зошит'];
export const materialCategory = m => BOOKS.includes(m.type) ? 'Підручники' : m.type === 'Власний матеріал' ? 'Роздруківки' : 'Матеріали (інше)';

// Усі витрати періоду: внесені вручну та вартість матеріалів (архівні теж)
export function expensesIn(db, from, to) {
    const manual = db.expenses.filter(e => e.date >= from && e.date <= to).map(e => ({ ...e, source: 'manual' }));
    const mats = db.materials.filter(m => m.price > 0 && m.date >= from && m.date <= to)
        .map(m => ({ id: 'm' + m.id, date: m.date, amount: m.price, category: materialCategory(m), note: m.name, source: 'material' }));
    return [...manual, ...mats].sort((a, b) => b.date.localeCompare(a.date));
}

export function expenseReport(db, from, to) {
    const list = expensesIn(db, from, to), total = r2(list.reduce((a, x) => a + x.amount, 0)), m = new Map();
    list.forEach(x => m.set(x.category, (m.get(x.category) || 0) + x.amount));
    const byCat = [...m].map(([name, sum]) => ({ name, sum: r2(sum), share: total ? Math.round(sum / total * 100) : 0 })).sort((a, b) => b.sum - a.sum);
    return { list, total, byCat };
}

// Зміни (викликати всередині store.update; перевірки до змін)
export function saveExpense(db, id, v) {
    const category = String(v.category || '').trim();
    if (!category) throw new Error('Вкажіть категорію.');
    if (!(v.amount > 0)) throw new Error('Сума має бути більшою за 0.');
    if (!v.date) throw new Error('Вкажіть дату.');
    const rec = { date: v.date, amount: r2(v.amount), category, note: String(v.note || '').trim() };
    const e = id == null ? null : db.expenses.find(x => x.id === id);
    if (id != null && !e) throw new Error('Витрату не знайдено.');
    if (!categoriesOf(db).includes(category)) db.settings.expenseCategories = [...categoriesOf(db), category]; // нова категорія запам'ятовується
    if (e) Object.assign(e, rec); else db.expenses.push({ id: nextId(db), ...rec });
}
export const deleteExpense = (db, id) => { db.expenses = db.expenses.filter(e => e.id !== id); };