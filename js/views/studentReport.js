import { html } from '../core/html.js';
import * as store from '../core/store.js';
import { toast } from '../core/ui.js';
import { defaultPeriod, reportText } from '../domain/report.js';

let rep = null; // { sid, from, to, comment }: живе між перемальовуваннями, для кожного учня заново

export function reportTab(s) {
    const db = store.get();
    if (!rep || rep.sid !== s.id) rep = { sid: s.id, ...defaultPeriod(db, s), comment: '' };
    const text = reportText(db, s, rep.from, rep.to, rep.comment);
    queueMicrotask(() => wire(s.id)); // підключаємо поля одразу після монтування вкладки
    return html`<div class="card"><div class="sec-h"><h3>Звіт про успішність</h3><button class="primary tbtn" data-act="repCopy">Копіювати текст</button></div>
    <p class="muted" style="margin:0 0 10px">Звіт збирається із занять у календарі: відвідуваність, теми, оцінки навичок (1–5) та ДЗ за вибраний період.</p>
    <div class="grid2"><div><label>Від</label><input type="date" id="repFrom" value="${rep.from}"></div><div><label>До</label><input type="date" id="repTo" value="${rep.to}"></div></div>
    <label>Коментар викладача (необов’язково)</label><textarea id="repComment" rows="2">${rep.comment}</textarea>
    <label>Текст звіту</label><textarea id="repText" rows="22" readonly>${text}</textarea></div>`;
}

function wire(sid) {
    const f = document.getElementById('repFrom'), t = document.getElementById('repTo'), c = document.getElementById('repComment'), out = document.getElementById('repText');
    if (!f || !rep || rep.sid !== sid) return;
    const upd = () => { rep.from = f.value; rep.to = t.value; rep.comment = c.value; out.value = reportText(store.get(), store.get().students.find(x => x.id === sid), rep.from, rep.to, rep.comment); };
    f.onchange = upd; t.onchange = upd; c.oninput = upd;
}

export const repHandlers = {
    async repCopy() {
        const out = document.getElementById('repText'); if (!out) return;
        try { await navigator.clipboard.writeText(out.value); } catch { out.select(); document.execCommand('copy'); }
        toast('Текст скопійовано');
    }
};