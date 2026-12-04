export const SCHEMA_VERSION = 3;

export const DEFAULT_TEMPLATES = [
  {
    id: 'default-lesson',
    name: 'Нагадування про заняття',
    to: 'guardian',
    body: 'Доброго дня, {звертання}! Нагадую про наступне заняття. Учень: {учень}. Дата й час: {дата_заняття}, {час}. Тема: {тема}. До зустрічі!\n{підпис}'
  },
  {
    id: 'default-payment',
    name: 'Нагадування про оплату',
    to: 'guardian',
    body: 'Доброго дня, {звертання}! Нагадую про оплату занять (учень: {учень}). Неоплачених занять: {неоплачено_занять}, до сплати {борг}. Дякую!\n{підпис}'
  },
  {
    id: 'default-overdue',
    name: 'Прострочена оплата',
    to: 'guardian',
    body: 'Доброго дня, {звертання}! Станом на сьогодні є заборгованість {борг} (учень: {учень}, неоплачених занять: {неоплачено_занять}). Будь ласка, підтвердіть, коли зможете оплатити, або напишіть, якщо потрібно домовитися про інший графік.\n{підпис}'
  },
  {
    id: 'default-homework',
    name: 'Домашнє завдання',
    to: 'student',
    body: '{учень}, нагадую про домашнє завдання: {дз}. Наступне заняття: {дата_заняття}. Надішли фото виконаного до цього часу.\n{підпис}'
  },
  {
    id: 'default-summary',
    name: 'Підсумок заняття',
    to: 'guardian',
    body: 'Доброго дня, {звертання}! Підсумок останнього заняття (учень: {учень}). Складнощі: {труднощі}. Варто повторити: {повторити}.\n{підпис}'
  },
  {
    id: 'default-reschedule',
    name: 'Перенесення заняття',
    to: 'guardian',
    body: 'Доброго дня, {звертання}! Пропоную перенести заняття ({учень}) з {дата_заняття}, {час} на [нова дата й час]. Чи підходить вам?\n{підпис}'
  },
  {
    id: 'default-report',
    name: 'Звіт про успішність готовий',
    to: 'guardian',
    body: 'Доброго дня, {звертання}! Звіт про успішність (учень: {учень}) готовий. Зараз найбільше уваги потребують: {слабкі_навички}. Можу надіслати докладний звіт або обговорити на зустрічі.\n{підпис}'
  },
  {
    id: 'default-vacation',
    name: 'Канікули',
    to: 'guardian',
    body: 'Доброго дня, {звертання}! Нагадую про канікули (учень: {учень}): з {канікули_початок} по {канікули_кінець}. У цей період заняття не проводяться.\n{підпис}'
  },
  {
    id: 'default-finish',
    name: 'Завершення навчання',
    to: 'guardian',
    body: 'Доброго дня, {звертання}! Навчання за планом завершується {дата_завершення} (учень: {учень}). Пропоную обговорити підсумки й подальші кроки.\n{підпис}'
  }
];

export const emptyData = () => ({
  schemaVersion: SCHEMA_VERSION,
  seq: 1,

  settings: {
    chargeMissed: false,
    graceDays: 0,
    debtDays: 3,
    taxPct: 0,
    taxFixed: 0,

    hourlyRate: 200,
    priceN: 10,
    roundStep: 10,
    autoDays: 90,

    tutorName: '',
    tutorPhone: '',
    signature: 'Ваш репетитор',
    defaultGreeting: '',
    defaultRecipient: 'guardian'
  },

  students: [],
  lessons: [],
  activities: [],
  ops: [],
  plan: [],
  homework: [],
  notes: [],
  materials: [],
  expenses: [],
  catalog: [],
  templates: DEFAULT_TEMPLATES.map(t => ({ ...t }))
});

export const nextId = s => s.seq++;

export function migrate(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) {
    throw new Error('Некоректний формат даних');
  }

  const v = d.schemaVersion || 0;

  if (v > SCHEMA_VERSION) {
    throw new Error('Дані створені новішою версією застосунку');
  }

  // v2: у бібліотеці між темою й навичками з'явилась підтема.
  if (v < 2) {
    d = {
      ...d,
      catalog: (d.catalog || []).map(m => ({
        ...m,
        topics: (m.topics || []).map(({ skills = [], ...t }) => ({
          ...t,
          subtopics: skills.map(k => ({
            id: k.id,
            name: k.name,
            weight: null,
            skills: []
          }))
        }))
      }))
    };
  }

  const base = emptyData();

  return {
    ...base,
    ...d,

    settings: {
      ...base.settings,
      ...(d.settings || {})
    },

    templates: Array.isArray(d.templates)
      ? d.templates
      : base.templates,

    schemaVersion: SCHEMA_VERSION
  };
}