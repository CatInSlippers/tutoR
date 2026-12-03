import { emptyData, nextId } from '../core/schema.js';
import { makeStudent } from '../domain/students.js';
import { moduleUnits, distribute, toEntries } from '../domain/plan.js';
import { dateKey, addDays, getMonday } from '../core/dates.js';
// Демо-дані: усі дати рахуються від сьогодні, тож календар, борги й плани завжди «живі».
// Навмисно закладені різні ситуації: прострочена оплата, прострочене ДЗ, пакет, канікули, пропуски, пробне заняття, перетин у розкладі.
const T = new Date(), rel = n => dateKey(addDays(T, n));
const onWeekday = (wd, weeksAgo) => dateKey(addDays(getMonday(addDays(T, -7 * weeksAgo)), (wd + 6) % 7)); // день тижня (0=Нд) у тижні «weeksAgo тому»
const nextDates = (weekdays, n) => { const out = []; for (let i = 0; out.length < n && i < 200; i++) { const d = addDays(T, i); if (weekdays.includes(d.getDay())) out.push(dateKey(d)); } return out; };

const ROWS = [
  ['Максим', 'Олегів', '050-000-0001', 300, { email: 'maksym.demo@example.com', learningGoal: 'Підготовка до НМТ з математики (цільовий бал — 180+)', learningLevel: 'Впевнено розв’язує базові завдання. Слабкі місця: тригонометрія, задачі з параметрами.', stage: 'Навчається', studyStart: rel(-42), studyEnd: rel(120), slots: [{ weekday: 5, startTime: '14:00', durationMinutes: 90 }], guardian: { name: 'Анастасія Олегів', relation: 'мати', phone: '050-000-1001' } }],
  ['Дарина', 'Мельник', '050-000-0002', 350, { learningGoal: 'Підготовка до НМТ (математика)', learningLevel: 'Хороша база з алгебри, геометрія потребує повторення.', stage: 'Навчається', format: 'Онлайн', payType: 'Пакет', packSize: 4, studyStart: rel(-42), studyEnd: rel(120), slots: [{ weekday: 2, startTime: '16:00', durationMinutes: 60 }], guardian: { name: 'Ірина Мельник', relation: 'мати', phone: '050-000-2002' }, vacations: [{ start: rel(10), end: rel(16), reason: 'Сімейна поїздка' }] }],
  ['Андрій', 'Шевчук', '050-000-0003', 250, { learningGoal: 'Підтягнути алгебру (8 клас)', learningLevel: 'Помиляється в діях із дробами та розкладанні на множники.', stage: 'Навчається', payMethod: 'Готівка', studyStart: rel(-42), studyEnd: rel(90), slots: [{ weekday: 6, startTime: '10:00', durationMinutes: 60 }], guardian: { name: 'Віктор Шевчук', relation: 'батько', phone: '050-000-3003' } }],
  ['Софія', 'Коваленко', '050-000-0004', 300, { learningGoal: 'Підготовка до ДПА з математики (9 клас)', learningLevel: 'Середній рівень. Потрібне системне повторення нерівностей і систем рівнянь.', stage: 'Навчається', studyStart: rel(-28), studyEnd: rel(100), slots: [{ weekday: 1, startTime: '17:00', durationMinutes: 60 }, { weekday: 4, startTime: '17:00', durationMinutes: 60 }], guardian: { name: 'Наталія Коваленко', relation: 'мати', phone: '050-000-4004' } }],
  ['Тимофій', 'Бондар', '050-000-0005', 300, { learningGoal: 'Підтягнути геометрію (7 клас)', stage: 'Пробний', studyStart: rel(2), studyEnd: rel(60), slots: [], guardian: { name: 'Олена Бондар', relation: 'мати', phone: '050-000-5005' } }]
];

// Бібліотека модулів: [назва теми, складність, [[назва підтеми, складність | null, [навички]]]]
const MODULES = [
  ['Математика: підготовка до НМТ', [
    ['Функції', 3, [['Лінійна функція', 2, ['Будувати графік лінійної функції', 'Знаходити коефіцієнти за графіком']], ['Квадратична функція', 3, ['Знаходити вершину параболи', 'Досліджувати знак функції']]]],
    ['Тригонометрія', 4, [['Основні формули', 4, ['Застосовувати тригонометричні тотожності', 'Використовувати формули зведення']], ['Тригонометричні рівняння', 5, ['Розв’язувати найпростіші рівняння', 'Відбирати корені на проміжку']]]],
    ['Планіметрія', 3, [['Трикутники', 3, ['Застосовувати теорему Піфагора', 'Використовувати подібність трикутників']], ['Кола', 4, ['Знаходити вписані кути', 'Працювати з дотичною до кола']]]]
  ]],
  ['Алгебра 8 клас', [
    ['Раціональні вирази', 3, [['Скорочення дробів', 2, ['Розкладати на множники', 'Скорочувати алгебраїчні дроби']], ['Дії з дробами', null, ['Додавати дроби з різними знаменниками', 'Спрощувати вирази']]]],
    ['Квадратні рівняння', 4, [['Розв’язування рівнянь', 3, ['Знаходити дискримінант', 'Застосовувати теорему Вієта']], ['Задачі на складання рівнянь', 5, ['Складати рівняння за умовою', 'Перевіряти знайдені корені']]]]
  ]],
  ['Підготовка до ДПА (9 клас)', [
    ['Алгебра', 3, [['Нерівності', 3, ['Розв’язувати лінійні нерівності', 'Застосовувати метод інтервалів']], ['Системи рівнянь', 4, ['Розв’язувати системи способом підстановки', 'Розв’язувати системи способом додавання']]]],
    ['Геометрія', 3, [['Розв’язування трикутників', 4, ['Застосовувати теореми синусів і косинусів', 'Знаходити невідомі сторони й кути']], ['Площі фігур', 3, ['Обчислювати площі многокутників', 'Обчислювати площу круга']]]]
  ]]
];

export function seed() {
  const s = emptyData();
  ROWS.forEach(([firstName, lastName, phone, lessonPrice, extra]) => s.students.push(Object.assign(makeStudent(s, { firstName, lastName, phone, lessonPrice }), extra)));
  const [max, dar, and, sof, tym] = s.students;

  // --- бібліотека модулів ---
  MODULES.forEach(([name, topics]) => s.catalog.push({
    id: nextId(s), name,
    topics: topics.map(([tn, weight, subs]) => ({ id: nextId(s), name: tn, weight, subtopics: subs.map(([sn, w, skills]) => ({ id: nextId(s), name: sn, weight: w, skills: skills.map(k => ({ id: nextId(s), name: k })) })) }))
  }));
  const [modNMT, modAlg, modDPA] = s.catalog;

  // --- заняття (збережені записи; решта генерується з розкладу, минулі без відмітки вважаються проведеними) ---
  const L = (st, wd, w, start, dur, status, extra = {}) => { const r = { id: nextId(s), studentId: st.id, regular: true, slot: 0, date: onWeekday(wd, w), startTime: start, durationMinutes: dur, topic: 'Заняття', status, comment: '', ...extra }; s.lessons.push(r); return r; };
  const sk = (sub, name, score) => ({ sub, name, score });

  const m4 = L(max, 5, 4, '14:00', 90, 'Проведено', { topic: 'Лінійна та квадратична функції', result: 'Пройдено', skills: [sk('Лінійна функція', 'Будувати графік лінійної функції', 5), sk('Квадратична функція', 'Знаходити вершину параболи', 4)] });
  const m3 = L(max, 5, 3, '14:00', 90, 'Проведено', { topic: 'Тригонометрія: основні формули', result: 'З зауваженням', comment: 'Плутає формули зведення.', skills: [sk('Основні формули', 'Застосовувати тригонометричні тотожності', 4), sk('Основні формули', 'Використовувати формули зведення', 2)] });
  const m2 = L(max, 5, 2, '14:00', 90, 'Проведено', { topic: 'Тригонометричні рівняння', result: 'Пройдено', skills: [sk('Тригонометричні рівняння', 'Розв’язувати найпростіші рівняння', 4)] });
  const m1 = L(max, 5, 1, '14:00', 90, 'Проведено', { topic: 'Відбір коренів на проміжку', result: 'Не пройдено', comment: 'Не вистачило часу, повторимо.' });
  L(max, 3, 0, '18:00', 60, 'Заплановано', { regular: false, slot: undefined, topic: 'Додаткове заняття' });

  const d3 = L(dar, 2, 3, '16:00', 60, 'Проведено', { topic: 'Лінійна функція', result: 'Пройдено', skills: [sk('Лінійна функція', 'Знаходити коефіцієнти за графіком', 4)] });
  const d2 = L(dar, 2, 2, '16:00', 60, 'Проведено', { topic: 'Квадратична функція', result: 'З зауваженням', skills: [sk('Квадратична функція', 'Досліджувати знак функції', 3)] });
  L(dar, 2, 1, '16:00', 60, 'Пропущено (учень)', { comment: 'Захворіла.' });

  const a2 = L(and, 6, 2, '10:00', 60, 'Проведено', { topic: 'Розкладання на множники', result: 'Пройдено', skills: [sk('Скорочення дробів', 'Розкладати на множники', 4)] });
  const a1 = L(and, 6, 1, '10:00', 60, 'Пропущено (викладач)', { comment: 'Заняття відпрацьовано окремо.' });
  L(and, 6, 1, '19:00', 60, 'Відпрацювання', { regular: false, slot: undefined, topic: 'Скорочення алгебраїчних дробів', result: 'Пройдено', skills: [sk('Скорочення дробів', 'Скорочувати алгебраїчні дроби', 3)] });

  const s2 = L(sof, 1, 2, '17:00', 60, 'Проведено', { topic: 'Лінійні нерівності', result: 'Пройдено', skills: [sk('Нерівності', 'Розв’язувати лінійні нерівності', 4)] });
  L(sof, 4, 2, '17:00', 60, 'Пропущено (учень)', { slot: 1, charge: 'no', comment: 'Шкільний захід.' });
  const s1 = L(sof, 1, 1, '17:00', 60, 'Проведено', { topic: 'Метод інтервалів', result: 'З зауваженням', skills: [sk('Нерівності', 'Застосовувати метод інтервалів', 3)] });
  const s1b = L(sof, 4, 1, '17:00', 60, 'Проведено', { slot: 1, topic: 'Системи рівнянь: підстановка', result: 'Пройдено', skills: [sk('Системи рівнянь', 'Розв’язувати системи способом підстановки', 5)] });

  s.lessons.push({ id: nextId(s), studentId: tym.id, regular: false, date: rel(2), startTime: '16:00', durationMinutes: 60, topic: 'Пробне заняття', status: 'Заплановано', comment: 'Познайомитись, визначити рівень.' });

  // --- домашні завдання (є і виконані, і прострочені) ---
  const H = (lesson, v) => s.homework.push({ id: nextId(s), studentId: lesson.studentId, lessonId: lesson.id, status: 'Видано', submittedDate: '', grade: '', comment: '', link: '', issueDate: lesson.date, ...v });
  H(m4, { task: 'Збірник, задачі 5–12 (функції)', dueDate: onWeekday(0, 3), status: 'Виконано', submittedDate: onWeekday(0, 3), grade: '11/12', comment: 'Чудово.' });
  H(m3, { task: 'Збірник, задачі 20–28 (формули)', dueDate: onWeekday(0, 2), status: 'З помилками', submittedDate: onWeekday(1, 2), grade: '7/12', comment: 'Повторити формули зведення.' });
  H(m2, { task: 'Тригонометричні рівняння: 10 задач', dueDate: rel(-3), status: 'Видано' }); // прострочене
  H(m1, { task: 'Відбір коренів: 6 задач із тесту НМТ', dueDate: rel(3), status: 'Видано' });
  H(d3, { task: 'Побудувати 5 графіків лінійних функцій', dueDate: onWeekday(4, 3), status: 'Виконано', submittedDate: onWeekday(4, 3), grade: '12/12' });
  H(d2, { task: 'Знак квадратичної функції: 8 прикладів', dueDate: onWeekday(4, 2), status: 'Не виконано', comment: 'Учениця не встигла.' });
  H(a2, { task: 'Розкласти на множники: вправи 1–10', dueDate: onWeekday(3, 2), status: 'Виконано', submittedDate: onWeekday(3, 2), grade: '8/10' });
  H(a1, { task: 'Скоротити дроби: вправи 11–20', dueDate: rel(-1), status: 'Видано' }); // прострочене
  H(s1, { task: 'Метод інтервалів: 8 нерівностей', dueDate: onWeekday(3, 1), status: 'Виконано', submittedDate: onWeekday(3, 1), grade: '9/12' });
  H(s1b, { task: 'Системи рівнянь: 6 завдань', dueDate: rel(1), status: 'Видано' });

  // --- оплати: у Максима прострочений борг, у Дарини оплачено 2 пакети, в Андрія й Софії все оплачено ---
  const P = (st, date, amount, note = '') => s.ops.push({ id: nextId(s), studentId: st.id, type: 'payment', date, amount, note });
  P(max, rel(-35), 900, 'Переказ на картку');
  P(dar, rel(-41), 1400, 'Пакет 4 заняття');
  P(dar, rel(-13), 1400, 'Пакет 4 заняття');
  P(and, rel(-35), 500); P(and, rel(-21), 500); P(and, rel(-10), 500); P(and, rel(-3), 250);
  P(sof, rel(-27), 2400, 'Передоплата за 8 занять');

  // --- матеріали та витрати ---
  const M = (name, type, price, studentIds, date, extra = {}) => s.materials.push({ id: nextId(s), name, type, price, link: '', note: '', date, studentIds, archived: false, ...extra });
  M('Збірник завдань для підготовки до НМТ', 'Збірник задач', 450, [max.id, dar.id], rel(-40), { note: 'Вартість ділиться порівну між учнями.' });
  M('Відеоуроки з тригонометрії', 'Відео', 0, [max.id, dar.id], rel(-38), { link: 'https://example.com/trigonometry', note: 'Безкоштовний плейлист.' });
  M('Алгебра 8 клас (підручник)', 'Підручник', 320, [and.id], rel(-40));
  M('Тренувальні тести ДПА', 'Тести', 120, [sof.id], rel(-27));
  M('Конспект: формули скороченого множення', 'Власний матеріал', 0, [and.id, sof.id], rel(-20), { note: 'Власна шпаргалка.' });
  const E = (date, amount, category, note) => s.expenses.push({ id: nextId(s), date, amount, category, note });
  E(rel(-30), 85, 'Роздруківки', 'Друк тестів');
  E(rel(-20), 250, 'Інтернет і зв’язок', 'Інтернет за місяць');
  E(rel(-12), 130, 'Канцелярія', 'Маркери, блокноти');
  E(rel(-5), 60, 'Роздруківки', 'Друк завдань для Софії');

  // --- плани занять на найближчі дати (за складністю підтем модуля) ---
  const plan = (st, mod, weekdays, n, skip = 0) => { const units = moduleUnits(mod).slice(skip), dates = nextDates(weekdays, n); st.lessonPlan = toEntries(units, dates, distribute(units, dates.length)); };
  plan(max, modNMT, [5], 6, 4); // перші 4 підтеми вже пройдені в історії занять
  plan(and, modAlg, [6], 6, 1);
  plan(sof, modDPA, [1, 4], 8, 1);

  // --- справи викладача ---
  s.activities.push(
    { id: nextId(s), date: onWeekday(4, 0), startTime: '13:00', durationMinutes: 45, title: 'Підготовка матеріалів', category: 'Підготовка матеріалів' },
    { id: nextId(s), date: onWeekday(3, 0), startTime: '18:30', durationMinutes: 30, title: 'Підготовка звіту', category: 'Формування звітності' }, // перетинається з додатковим заняттям
    { id: nextId(s), date: rel(1), startTime: '12:00', durationMinutes: 30, title: 'Розмова з мамою Тимофія', category: 'Зустріч з опікунами' },
    { id: nextId(s), date: onWeekday(0, 0), startTime: '11:00', durationMinutes: 60, title: 'Особисті справи', category: 'Особиста справа' });
  return s;
}