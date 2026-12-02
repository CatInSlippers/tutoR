import { dateKey, dateFrom, addDays, ua } from '../core/dates.js';
import { allLessons } from './finance.js';
import { lessonTopic } from './plan.js';
import { LEVELS, skillKey } from './skills.js';

const HELD = ['Проведено', 'Відпрацювання'], OFF = ['Перенесено', 'Скасовано'];
const byTime = (a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime);

// Період за замовчуванням: 30 днів до останнього проведеного заняття
export function defaultPeriod(db, s) {
    const today = dateKey(new Date()), held = allLessons(db, s).filter(l => HELD.includes(l.status) && l.date <= today).map(l => l.date).sort();
    const to = held.length ? held[held.length - 1] : today;
    return { from: dateKey(addDays(dateFrom(to), -30)), to };
}

// Текстовий звіт про успішність: відвідуваність, теми, оцінки навичок, ДЗ, що далі
export function reportText(db, s, from, to, comment = '') {
    if (!from || !to) return 'Вкажи період звіту.';
    if (from > to) return 'Початок періоду пізніший за його кінець.';
    const today = dateKey(new Date()), all = allLessons(db, s).filter(l => !OFF.includes(l.status)).sort(byTime);
    const L = all.filter(l => l.date >= from && l.date <= to);
    const held = L.filter(l => HELD.includes(l.status)), missed = L.filter(l => l.status === 'Пропущено (учень)');
    const att = held.length + missed.length ? Math.round(held.length / (held.length + missed.length) * 100) : null;
    const out = [`Звіт про успішність — ${s.name}`, `Період: ${ua(dateFrom(from))} – ${ua(dateFrom(to))}`,
    `Відвідуваність: проведено ${held.length}, пропущено учнем ${missed.length}${att !== null ? ` (${att}%)` : ''}.`, '', 'Що пройшли:'];
    held.forEach(l => out.push(`• ${ua(dateFrom(l.date))} — ${lessonTopic(s, l) || 'Заняття'}${l.result ? ` (${l.result.toLowerCase()})` : ''}`));
    if (!held.length) out.push('— проведених занять у цьому періоді не було');

    const sk = new Map(); // навичка → останній результат у періоді
    L.forEach(l => (l.skills || []).forEach(r => sk.set(skillKey(r), { ...r })));
    if (sk.size) {
        out.push('', 'Навички:');
        const bySub = new Map(); sk.forEach(r => { const g = bySub.get(r.sub) || []; g.push(r); bySub.set(r.sub, g); });
        bySub.forEach((list, sub) => { if (sub) out.push(sub + ':'); list.forEach(r => out.push(`• ${r.name} — ${r.score}/5 — ${LEVELS[r.score]}`)); });
        const weak = [...sk.values()].filter(r => r.score <= 3).map(r => r.name);
        if (weak.length) out.push('', 'Варто повторити: ' + weak.join('; '));
    }

    const hw = db.homework.filter(h => h.studentId === s.id && h.issueDate >= from && h.issueDate <= to);
    out.push('', `Домашні завдання: видано ${hw.length}, виконано ${hw.filter(h => ['Виконано', 'З помилками'].includes(h.status)).length}.`);
    const up = all.filter(l => l.status === 'Заплановано' && l.date >= today).slice(0, 3);
    const last = db.homework.filter(h => h.studentId === s.id && h.status === 'Видано').sort((a, b) => b.issueDate.localeCompare(a.issueDate))[0];
    if (up.length || last) out.push('', 'Далі:');
    if (last) out.push('ДЗ на наступний раз: ' + last.task);
    up.forEach(l => out.push(`• ${ua(dateFrom(l.date))} — ${lessonTopic(s, l) || 'Заняття'}`));
    if (comment.trim()) out.push('', 'Коментар викладача: ' + comment.trim());
    return out.join('\n');
}