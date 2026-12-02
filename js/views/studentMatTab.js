import { html, esc } from '../core/html.js';
import * as store from '../core/store.js';
import { modal, askConfirm, askNotice } from '../core/ui.js';
import { dateFrom, ua } from '../core/dates.js';
import { isFree, isUrl, sharePerStudent, attachStudent, detachStudent } from '../domain/materials.js';

const money = n => (Math.round(n * 100) / 100).toLocaleString('uk-UA') + ' грн';

export function materialsTab(s) {
    const db = store.get();
    const list = db.materials.filter(m => m.studentIds.includes(s.id)).sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
    const share = list.reduce((a, m) => a + (sharePerStudent(m) || 0), 0);
    return html`<div class="card"><div class="sec-h"><h3>Використані матеріали <span class="muted">· ${list.length}${share ? ` · частка учня ${money(share)}` : ''}</span></h3>
      <button class="primary tbtn" data-act="matAttach" data-sid="${s.id}">+ Додати зі списку</button></div>
    ${list.length ? html`<div class="hist-wrap"><table class="hist">
      <tr><th>Матеріал</th><th>Тип</th><th>Ціна</th><th>Частка учня</th><th>Додано</th><th></th></tr>
      ${list.map(m => {
        const sh = sharePerStudent(m); return html`<tr class="${m.archived ? 'mat-arch' : ''}">
        <td><b>${m.name}</b>${isUrl(m.link) ? html` <a href="${m.link}" target="_blank" rel="noopener" title="Відкрити матеріал">↗</a>` : ''}${m.archived ? html` <span class="skchip">архів</span>` : ''}${m.note ? html`<div class="muted" style="font-size:12px">${m.note}</div>` : ''}</td>
        <td>${m.type}</td>
        <td>${isFree(m) ? html`<span class="muted">безкоштовно</span>` : money(m.price)}</td>
        <td>${sh ? money(sh) : html`<span class="muted">—</span>`}</td>
        <td>${ua(dateFrom(m.date))}</td>
        <td><button class="danger tbtn" data-act="matDetach" data-sid="${s.id}" data-id="${m.id}" title="Прибрати матеріал з учня">×</button></td></tr>`;
    })}
    </table></div>` : html`<p class="muted">Матеріалів ще немає. Додай їх зі списку занесених на сторінці «Матеріали».</p>`}</div>`;
}

const stu = b => store.get().students.find(x => x.id === +b.dataset.sid);

export const matHandlers = {
    // Додати учню матеріал, уже занесений у список: пошуковий вибір (матеріалів може бути багато)
    async matAttach(b) {
        const s = stu(b); if (!s) return;
        const pool = () => store.get().materials.filter(m => !m.archived && !m.studentIds.includes(s.id));
        if (!pool().length) return askNotice('Немає матеріалів, які можна додати. Спершу занеси їх на сторінці «Матеріали».');
        let chosen = null;
        const inner = `<label>Пошук матеріалу</label><input id="mq2" type="search" autocomplete="off" placeholder="Назва, тип, примітка…"><div id="mres" class="mres"></div>`;
        const wire = d => {
            const q = d.querySelector('#mq2'), res = d.querySelector('#mres');
            const paint = () => {
                const t = q.value.trim().toLowerCase();
                const found = pool().filter(m => !t || `${m.name} ${m.type} ${m.note}`.toLowerCase().includes(t)).sort((x, y) => x.name.localeCompare(y.name, 'uk'));
                res.innerHTML = found.length
                    ? found.slice(0, 30).map(m => `<button type="button" class="sug" data-id="${m.id}">${esc(m.name)} <span class="muted">${esc(m.type)} · ${m.price > 0 ? money(m.price) : 'безкоштовно'}</span></button>`).join('')
                    + (found.length > 30 ? `<div class="muted sug-more">ще ${found.length - 30}: уточни пошук</div>` : '')
                    : '<div class="muted sug-more">Нічого не знайдено</div>';
            };
            q.oninput = paint;
            q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const f = res.querySelector('[data-id]'); if (f) { chosen = +f.dataset.id; d.close('ok'); } } }; // Enter додає першу знахідку
            res.onclick = e => { const x = e.target.closest('[data-id]'); if (x) { chosen = +x.dataset.id; d.close('ok'); } };
            paint(); q.focus();
        };
        const d = await modal(`Додати матеріал: ${s.name}`, inner, 'Готово', wire);
        if (d.returnValue !== 'ok' || chosen == null) return;
        try { store.update(db => attachStudent(db, chosen, s.id)); } catch (e) { askNotice(e.message); }
    },
    async matDetach(b) {
        const id = +b.dataset.id, sid = +b.dataset.sid, m = store.get().materials.find(x => x.id === id); if (!m) return;
        if (await askConfirm(`Прибрати матеріал «${m.name}» з цього учня? Частка вартості для решти учнів перерахується.`, 'Прибрати'))
            store.update(db => detachStudent(db, id, sid));
    }
};