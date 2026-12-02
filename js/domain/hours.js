import { dateKey } from '../core/dates.js';
import { allLessons } from './finance.js';

const HELD = ['Проведено', 'Відпрацювання'];
// Як справи за категоріями потрапляють у робочі години: підготовка, особисте (не рахується), решта — інша робота
export const PREP_CATEGORIES = ['Підготовка матеріалів'];
export const PERSONAL_CATEGORIES = ['Особиста справа'];
export const kindOfCategory = c => PREP_CATEGORIES.includes(c) ? 'prep' : PERSONAL_CATEGORIES.includes(c) ? 'personal' : 'work';

// Години за період (у хвилинах). «done» — вже було (проведені заняття, справи до сьогодні включно), «planned» — ще попереду.
export function hoursReport(db, from, to) {
  const today = dateKey(new Date()), days = new Map();
  const add = (date, min) => days.set(date, (days.get(date) || 0) + min);

  const teach = { done: 0, planned: 0, n: 0, byStudent: [] };
  db.students.forEach(s => {
    const e = { s, min: 0, n: 0 };
    allLessons(db, s).filter(l => l.date >= from && l.date <= to).forEach(l => {
      if (HELD.includes(l.status)) { teach.done += l.durationMinutes; teach.n++; e.min += l.durationMinutes; e.n++; add(l.date, l.durationMinutes); }
      else if (l.status === 'Заплановано' && l.date >= today) { teach.planned += l.durationMinutes; add(l.date, l.durationMinutes); }
    });
    if (e.n) teach.byStudent.push(e);
  });
  teach.byStudent.sort((a, b) => b.min - a.min);

  const kinds = { prep: { done: 0, planned: 0 }, work: { done: 0, planned: 0 }, personal: { done: 0, planned: 0 } }, byCat = new Map();
  db.activities.filter(a => a.date >= from && a.date <= to).forEach(a => {
    const cat = a.category || 'Інше', kind = kindOfCategory(cat), key = a.date <= today ? 'done' : 'planned';
    kinds[kind][key] += a.durationMinutes;
    const c = byCat.get(cat) || { name: cat, kind, done: 0, planned: 0 }; c[key] += a.durationMinutes; byCat.set(cat, c);
    if (kind !== 'personal') add(a.date, a.durationMinutes);
  });

  return {
    teach, prep: kinds.prep, work: kinds.work, personal: kinds.personal, days,
    total: { done: teach.done + kinds.prep.done + kinds.work.done, planned: teach.planned + kinds.prep.planned + kinds.work.planned },
    cats: [...byCat.values()].sort((a, b) => (b.done + b.planned) - (a.done + a.planned))
  };
}