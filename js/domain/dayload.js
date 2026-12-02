import { isLive } from './lessons.js';

// Скільки хвилин день зайнятий: об'єднання проміжків, тож перетини не рахуються двічі; скасовані й перенесені не враховуються
export function busyMinutes(items) {
    const iv = items.filter(isLive).map(x => [x.s, x.e]).sort((a, b) => a[0] - b[0]);
    let total = 0, cur = null;
    for (const [s, e] of iv) {
        if (!cur || s > cur[1]) { if (cur) total += cur[1] - cur[0]; cur = [s, e]; }
        else cur[1] = Math.max(cur[1], e);
    }
    return cur ? total + cur[1] - cur[0] : total;
}
export const fmtDur = m => { const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h} год ${r} хв` : `${h} год`) : `${m} хв`; };