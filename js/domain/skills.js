// Оцінка навички: 1–5. Навичка в занятті зберігається знімком { sub (підтема), name, score }.
export const SCORES = [1, 2, 3, 4, 5];
export const LEVELS = { 1: 'не засвоєно', 2: 'слабко засвоєно', 3: 'потребує доопрацювання', 4: 'засвоєно', 5: 'добре засвоєно' };
export const RESULTS = ['Пройдено', 'З зауваженням', 'Не пройдено']; // результат заняття, окремо від статусу
export const skillKey = r => `${r.sub}|${r.name}`;

// Залишає лише коректні оцінки; однакова навичка двічі — береться остання
export function cleanSkills(list) {
    const map = new Map();
    (list || []).forEach(r => {
        const name = String(r.name || '').trim(), score = Math.round(Number(r.score));
        if (name && score >= 1 && score <= 5) map.set(skillKey({ sub: String(r.sub || '').trim(), name }), { sub: String(r.sub || '').trim(), name, score });
    });
    return [...map.values()];
}

// Усі навички бібліотеки (для додавання в заняття)
export const catalogSkills = db => db.catalog.flatMap(m => m.topics.flatMap(t => t.subtopics.flatMap(s => s.skills.map(k => ({ sub: s.name, name: k.name, topic: t.name, mod: m.name })))));