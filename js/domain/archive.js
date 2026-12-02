import { dateKey, dateFrom, addDays } from '../core/dates.js';

const find = (db, id) => { const st = db.students.find(x => x.id === id); if (!st) throw new Error('Учня не знайдено.'); return st; };

// Викликати всередині store.update. from — перший день, коли занять уже немає.
export function archiveStudent(db, id, from) {
    const st = find(db, id);
    if (st.archived) return;
    if (!from) throw new Error('Вкажіть дату завершення.');
    if (from <= st.studyStart) throw new Error('Дата завершення має бути пізнішою за початок навчання.');
    const last = dateKey(addDays(dateFrom(from), -1));
    st.archived = true; st.archivedAt = from; st.studyEndBefore = st.studyEnd;
    if (last < st.studyEnd) st.studyEnd = last;
    db.lessons = db.lessons.filter(l => !(l.studentId === id && l.date >= from && l.status === 'Заплановано')); // майбутні плани
    st.lessonPlan = (st.lessonPlan || []).filter(e => e.date < from);
}

export function restoreStudent(db, id) {
    const st = find(db, id);
    if (!st.archived) return;
    const before = st.studyEndBefore;
    st.archived = false;
    st.studyEnd = before && before > st.studyEnd ? before : dateKey(addDays(new Date(), 365)); // старий кінець, а якщо він уже минув, то рік уперед
    delete st.archivedAt; delete st.studyEndBefore;
}