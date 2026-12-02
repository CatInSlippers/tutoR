import { html, esc } from '../core/html.js';
import * as store from '../core/store.js';
import { SCORES, LEVELS, RESULTS, skillKey, catalogSkills } from '../domain/skills.js';
import { plannedOn } from '../domain/plan.js';

// Початкові рядки: навички, заплановані на це заняття (без оцінки), плюс уже збережені оцінки
export function initialRows(student, lesson) {
    const pe = student && lesson ? plannedOn(student, lesson.date) : null;
    const rows = pe ? pe.items.flatMap(i => i.skills.map(name => ({ sub: i.name, name, score: '' }))) : [];
    (lesson?.skills || []).forEach(r => {
        const row = rows.find(x => skillKey(x) === skillKey(r));
        if (row) row.score = r.score; else rows.push({ sub: r.sub, name: r.name, score: r.score });
    });
    return rows;
}

export const skillsSection = (lesson, rows) => html`<details class="skdet" ${rows.length || lesson?.result ? 'open' : ''}><summary>Результат і навички</summary>
  <label>Результат заняття</label>
  <select name="result"><option value="">не вказано</option>${RESULTS.map(r => html`<option ${r === (lesson?.result || '') ? 'selected' : ''}>${r}</option>`)}</select>
  <label>Навички на занятті <span class="muted">· оціни після заняття або додай ту, що проявилась</span></label>
  <div id="skRows"></div>
  <div class="stu-add"><input id="skQ" type="search" autocomplete="off" placeholder="Додати навичку з бібліотеки…"><div id="skSug" class="stu-sug" hidden></div></div></details>`;

// Підключає розділ у вікні. Повертає функцію, що віддає оцінені навички для збереження.
export function wireSkills(d, rows0) {
    const db = store.get(), box = d.querySelector('#skRows'), qi = d.querySelector('#skQ'), sug = d.querySelector('#skSug');
    const rows = rows0.map(r => ({ ...r }));
    const paintRows = () => {
        box.innerHTML = rows.length ? rows.map((r, i) => `<div class="skr"><div class="spacer"><b>${esc(r.name)}</b><div class="muted skr-sub">${esc(r.sub)}</div></div>
      <select class="skr-s" data-i="${i}"><option value="">не оцінено</option>${SCORES.map(n => `<option value="${n}" ${+r.score === n ? 'selected' : ''}>${n}/5 — ${LEVELS[n]}</option>`).join('')}</select>
      <button type="button" class="tbtn" data-rm="${i}" title="Прибрати">×</button></div>`).join('') : '<p class="muted" style="margin:4px 0">Навичок поки немає.</p>';
    };
    const pool = () => catalogSkills(db).filter(c => !rows.some(r => skillKey(r) === skillKey(c)));
    let found = [];
    const paintSug = () => {
        const t = qi.value.trim().toLowerCase();
        found = pool().filter(c => !t || `${c.name} ${c.sub} ${c.topic} ${c.mod}`.toLowerCase().includes(t));
        sug.innerHTML = found.length
            ? found.slice(0, 8).map((c, i) => `<button type="button" class="sug" data-k="${i}">${esc(c.name)} <span class="muted">${esc(c.sub)}</span></button>`).join('') + (found.length > 8 ? `<div class="muted sug-more">ще ${found.length - 8}: уточни пошук</div>` : '')
            : `<div class="muted sug-more">${db.catalog.length ? 'Нічого не знайдено' : 'Бібліотека модулів порожня'}</div>`;
        sug.hidden = false;
    };
    const add = c => { rows.push({ sub: c.sub, name: c.name, score: '' }); qi.value = ''; paintRows(); paintSug(); qi.focus(); };
    box.onchange = e => { const s = e.target.closest('.skr-s'); if (s) rows[+s.dataset.i].score = s.value ? +s.value : ''; };
    box.onclick = e => { const b = e.target.closest('[data-rm]'); if (b) { rows.splice(+b.dataset.rm, 1); paintRows(); } };
    sug.onmousedown = e => { const b = e.target.closest('[data-k]'); if (b) { e.preventDefault(); add(found[+b.dataset.k]); } };
    qi.onfocus = paintSug; qi.oninput = paintSug; qi.onblur = () => { sug.hidden = true; };
    qi.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (found[0]) add(found[0]); } }; // Enter не має зберігати заняття
    paintRows();
    return () => rows.filter(r => r.score).map(r => ({ sub: r.sub, name: r.name, score: +r.score }));
}