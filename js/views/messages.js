import { html, mount, delegate, esc } from '../core/html.js';
import * as store from '../core/store.js';
import { askConfirm, askNotice, toast } from '../core/ui.js';
import { nextId } from '../core/schema.js';
import { dateFrom, dateKey, ua, DAYS, endTime } from '../core/dates.js';
import { allLessons, finance } from '../domain/finance.js';

const VARIABLES = [
    'учень',
    'звертання',
    'дата_заняття',
    'час',
    'тема',
    'борг',
    'неоплачено_занять',
    'ціна',
    'дз',
    'труднощі',
    'повторити',
    'слабкі_навички',
    'канікули_початок',
    'канікули_кінець',
    'дата_завершення',
    'підпис'
];

const STATE = {
    studentId: null,
    templateId: null,
    asOf: dateKey(new Date()),
    greeting: '',
    signature: '',
    message: null,
    editingId: null
};

const formatMoney = value =>
    new Intl.NumberFormat('uk-UA', {
        maximumFractionDigits: 2
    }).format(Number(value) || 0) + ' грн';

const trimEnd = value =>
    value ? String(value).replace(/[.!\s]+$/, '') : '';

const formatDate = value =>
    value ? ua(dateFrom(value)) : null;

const getStudents = () => store.get().students || [];

const getTemplates = () => store.get().templates || [];

function selectedStudent() {
    return getStudents().find(s => s.id === STATE.studentId) || null;
}

function selectedTemplate() {
    return getTemplates().find(
        t => String(t.id) === String(STATE.templateId)
    ) || null;
}

function getWeakSkills(db, student) {
    const lessons = allLessons(db, student)
        .filter(l => ['Проведено', 'Відпрацювання'].includes(l.status))
        .sort((a, b) =>
            b.date.localeCompare(a.date) ||
            (b.startTime || '').localeCompare(a.startTime || '')
        );

    const latest = new Map();

    lessons.forEach(lesson => {
        (lesson.skills || []).forEach(skill => {
            const key = `${skill.sub || ''}|${skill.name}`;
            if (!latest.has(key)) {
                latest.set(key, skill);
            }
        });
    });

    return [...latest.values()]
        .filter(skill => Number(skill.score) <= 3)
        .sort((a, b) => a.score - b.score)
        .slice(0, 3)
        .map(skill => skill.name);
}

function getMessageVariables(db, student) {
    const asOf = STATE.asOf;
    const f = finance(db, student);

    const lessons = allLessons(db, student);

    const nextLesson = lessons
        .filter(l => l.status === 'Заплановано' && l.date >= asOf)
        .sort((a, b) =>
            a.date.localeCompare(b.date) ||
            (a.startTime || '').localeCompare(b.startTime || '')
        )[0];

    const lastHeldLesson = lessons
        .filter(l =>
            ['Проведено', 'Відпрацювання'].includes(l.status) &&
            l.date <= asOf
        )
        .sort((a, b) => b.date.localeCompare(a.date))[0];

    const homework = db.homework
        .filter(h =>
            h.studentId === student.id &&
            h.status === 'Видано' &&
            h.issueDate <= asOf
        )
        .sort((a, b) =>
            b.issueDate.localeCompare(a.issueDate) ||
            b.id - a.id
        )[0];

    const vacation = (student.vacations || [])
        .filter(v => v.end >= asOf)
        .sort((a, b) => a.start.localeCompare(b.start))[0];

    const guardian = student.guardian || {};
    const defaultGreeting = db.settings.defaultGreeting || '';

    const greeting =
        STATE.greeting.trim() ||
        defaultGreeting ||
        (guardian.name || student.firstName || '').split(/\s+/)[0];

    const weak = getWeakSkills(db, student);

    const unpaidCount = f.rows.filter(row => !row.paid).length;

    const lessonDate = nextLesson
        ? dateFrom(nextLesson.date)
        : null;

    return {
        учень: student.firstName || student.name,

        звертання: greeting,

        дата_заняття: nextLesson
            ? DAYS[lessonDate.getDay()].toLowerCase() +
            ', ' + formatDate(nextLesson.date)
            : null,

        час: nextLesson
            ? `${nextLesson.startTime}–${endTime(
                nextLesson.startTime,
                nextLesson.durationMinutes
            )}`
            : null,

        тема: nextLesson?.topic || null,

        борг: formatMoney(f.debt),

        неоплачено_занять: String(unpaidCount),

        ціна: formatMoney(student.lessonPrice),

        дз: homework ? trimEnd(homework.task) : null,

        труднощі: lastHeldLesson
            ? trimEnd(lastHeldLesson.comment)
            : null,

        повторити: weak.length ? weak.join('; ') : null,

        слабкі_навички: weak.length ? weak.join('; ') : null,

        канікули_початок: vacation
            ? formatDate(vacation.start)
            : null,

        канікули_кінець: vacation
            ? formatDate(vacation.end)
            : null,

        дата_завершення: formatDate(student.studyEnd),

        підпис:
            STATE.signature.trim() ||
            db.settings.signature ||
            'Ваш репетитор'
    };
}

function fillMessage() {
    const db = store.get();
    const student = selectedStudent();
    const template = selectedTemplate();

    if (!student || !template) {
        STATE.message = '';
        return;
    }

    const vars = getMessageVariables(db, student);

    STATE.message = template.body.replace(
        /\{([^}]+)\}/g,
        (match, key) => {
            const value = vars[key];

            return value !== null && value !== undefined && value !== ''
                ? String(value)
                : `[${key.replace(/_/g, ' ')}]`;
        }
    );
}

function getRecipient(student, template) {
    if (template?.to === 'student') {
        return {
            name: student.name || student.firstName,
            phone: student.phone || ''
        };
    }

    const guardian = student.guardian || {};

    if (guardian.name || guardian.phone) {
        return {
            name: [
                guardian.name,
                guardian.relation ? `(${guardian.relation})` : ''
            ].filter(Boolean).join(' '),
            phone: guardian.phone || ''
        };
    }

    return {
        name: student.name || student.firstName,
        phone: student.phone || ''
    };
}

function missingVariables(message) {
    return [
        ...new Set(
            (message.match(/\[[^\]]+\]/g) || [])
        )
    ];
}

function renderTemplateEditor(template) {
    if (!template) return '';

    return html`
    <div class="card" style="margin:14px 0">
      <h3>${template.id ? 'Редагування шаблону' : 'Новий шаблон'}</h3>

      <label for="tplName">Назва</label>
      <input
        id="tplName"
        value="${template.name || ''}"
        placeholder="Назва шаблону"
      >

      <label for="tplTo">Кому надсилати</label>
      <select id="tplTo">
        <option value="guardian" ${template.to === 'guardian' ? 'selected' : ''}>
          Опікуну
        </option>
        <option value="student" ${template.to === 'student' ? 'selected' : ''}>
          Учню
        </option>
      </select>

      <label for="tplBody">Текст повідомлення</label>
      <textarea id="tplBody" rows="7">${template.body || ''}</textarea>

      <div style="margin-top:10px">
        <div class="muted">Вставити змінну:</div>
        <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:7px">
          ${VARIABLES.map(variable => html`
            <button
              type="button"
              class="tbtn"
              data-act="insertVariable"
              data-variable="${variable}"
            >
              {${variable}}
            </button>
          `)}
        </div>
      </div>

      <div class="row" style="margin-top:14px">
        <button data-act="cancelEdit">Скасувати</button>
        <button class="primary" data-act="saveTemplate">Зберегти шаблон</button>
      </div>
    </div>
  `;
}

export function renderMessages(el) {
    const db = store.get();
    const students = getStudents();
    const templates = getTemplates();

    if (!students.length) {
        mount(el, html`
      <div class="pwrap">
        <h2>Повідомлення</h2>
        <div class="card">
          <p>Спочатку додайте учня, щоб створювати повідомлення.</p>
          <a href="#/">Перейти до списку учнів</a>
        </div>
      </div>
    `);
        return;
    }

    if (STATE.studentId == null ||
        !students.some(s => s.id === STATE.studentId)) {
        STATE.studentId = students[0].id;
    }

    if (!templates.length) {
        mount(el, html`
      <div class="pwrap">
        <h2>Повідомлення</h2>
        <div class="card">
          <p>Список шаблонів порожній.</p>
          <button class="primary" data-act="newTemplate">
            Створити шаблон
          </button>
        </div>
      </div>
    `);
        delegate(el, {
            newTemplate: () => {
                STATE.editingId = null;
                renderMessages(el);
            }
        });
        return;
    }

    if (STATE.templateId == null ||
        !templates.some(t => t.id === STATE.templateId)) {
        STATE.templateId = templates[0].id;
    }

    const student = selectedStudent();
    const template = selectedTemplate();

    if (STATE.message === null) {
        fillMessage();
    }

    const recipient = getRecipient(student, template);
    const missing = missingVariables(STATE.message || '');

    const editing = STATE.editingId === 'new'
        ? { id: null, name: '', to: 'guardian', body: '' }
        : STATE.editingId !== null
            ? templates.find(t => t.id === STATE.editingId)
            : null;

    const smsPhone = recipient.phone.replace(/[^\d+]/g, '');

    const smsUrl = `sms:${smsPhone}?body=${encodeURIComponent(
        STATE.message || ''
    )}`;

    mount(el, html`
    <div class="pwrap">
      <div style="margin:14px 0 20px">
        <h2 style="margin:0">Повідомлення</h2>
        <p class="muted">
          Створення повідомлень учням та їхнім батькам на основі даних
          навчального процесу.
        </p>
      </div>

      <div class="grid2">
        <div class="card">
          <h3>Написати повідомлення</h3>

          <label for="msgStudent">Учень</label>
          <select id="msgStudent">
            ${students.map(s => html`
              <option
                value="${s.id}"
                ${s.id === STATE.studentId ? 'selected' : ''}
              >
                ${s.name || s.firstName}
              </option>
            `)}
          </select>

          <label for="msgTemplate">Шаблон</label>
          <select id="msgTemplate">
            ${templates.map(t => html`
              <option
                value="${t.id}"
                ${t.id === STATE.templateId ? 'selected' : ''}
              >
                ${t.name}
              </option>
            `)}
          </select>

          <label for="msgDate">Дані станом на</label>
          <input
            id="msgDate"
            type="date"
            value="${STATE.asOf}"
          >

          <label for="msgGreeting">Звертання до адресата</label>
          <input
            id="msgGreeting"
            value="${STATE.greeting}"
            placeholder="Наприклад, пані Олено"
          >

          <label for="msgSignature">Підпис</label>
          <input
            id="msgSignature"
            value="${STATE.signature || db.settings.signature || ''}"
            placeholder="Ваш репетитор"
          >

          <div style="margin-top:16px;padding-top:12px;border-top:1px solid var(--line)">
            <div class="muted">Отримувач</div>
            <b>${recipient.name || 'Не вказано'}</b>
            <div class="muted">${recipient.phone || 'Номер телефону не вказано'}</div>
          </div>
        </div>

        <div class="card">
          <h3>Текст повідомлення</h3>

          <textarea
            id="msgText"
            rows="13"
            style="width:100%;resize:vertical"
          >${STATE.message || ''}</textarea>

          ${missing.length ? html`
            <div class="errbox" style="margin-top:10px">
              Не вистачає даних:
              ${missing.join(', ')}.
              Ці значення потрібно дописати вручну або перевірити дані учня.
            </div>
          ` : ''}

          <div class="row" style="margin-top:12px;flex-wrap:wrap">
            <button class="primary" data-act="copyMessage">
              Копіювати
            </button>

            <a href="${smsUrl}" class="button" data-act="openSms">
              Відкрити в SMS
            </a>

            <button data-act="regenerate">
              Скинути текст
            </button>
          </div>
        </div>
      </div>

      <div class="card" style="margin-top:16px">
        <div class="row">
          <div style="flex:1">
            <h3 style="margin:0">Шаблони повідомлень</h3>
            <p class="muted">
              Створюй власні шаблони або редагуй наявні.
            </p>
          </div>

          <button class="primary" data-act="newTemplate">
            + Шаблон
          </button>
        </div>

        ${editing ? renderTemplateEditor(editing) : ''}

        <div style="margin-top:12px">
          ${templates.map(t => html`
            <div
              class="row"
              style="padding:12px 0;border-bottom:1px solid var(--line);gap:10px"
            >
              <div style="flex:1;min-width:0">
                <b>${t.name}</b>
                <div class="muted">
                  ${t.to === 'student' ? 'Учню' : 'Опікуну'}
                </div>
                <div class="muted" style="margin-top:4px">
                  ${t.body.slice(0, 130)}${t.body.length > 130 ? '…' : ''}
                </div>
              </div>

              <button
                data-act="editTemplate"
                data-id="${t.id}"
              >
                Редагувати
              </button>

              <button
                class="danger"
                data-act="deleteTemplate"
                data-id="${t.id}"
                title="Видалити шаблон"
              >
                ×
              </button>
            </div>
          `)}
        </div>
      </div>
    </div>
  `);

    delegate(el, {
        changeStudent: () => { },

        regenerate: () => {
            fillMessage();
            renderMessages(el);
        },

        async copyMessage(button) {
            const text = el.querySelector('#msgText').value;

            try {
                await navigator.clipboard.writeText(text);
                toast('Повідомлення скопійовано');
            } catch {
                const textarea = el.querySelector('#msgText');
                textarea.focus();
                textarea.select();
                toast('Виділіть текст і скопіюйте його вручну');
            }
        },

        newTemplate: () => {
            STATE.editingId = 'new';
            renderMessages(el);
        },

        editTemplate: button => {
            STATE.editingId = templates.find(t =>
                String(t.id) === button.dataset.id
            )?.id ?? null;

            renderMessages(el);
        },

        cancelEdit: () => {
            STATE.editingId = null;
            renderMessages(el);
        },

        insertVariable: button => {
            const textarea = el.querySelector('#tplBody');
            if (!textarea) return;

            const variable = `{${button.dataset.variable}}`;

            const start = textarea.selectionStart;
            const end = textarea.selectionEnd;

            textarea.setRangeText(variable, start, end, 'end');
            textarea.focus();
        },

        saveTemplate: () => {
            const name = el.querySelector('#tplName').value.trim();
            const to = el.querySelector('#tplTo').value;
            const body = el.querySelector('#tplBody').value.trim();

            if (!name || !body) {
                askNotice('Вкажіть назву й текст шаблону.');
                return;
            }

            store.update(db => {
                const existing = db.templates.find(t =>
                    t.id === STATE.editingId
                );

                if (existing) {
                    existing.name = name;
                    existing.to = to;
                    existing.body = body;
                } else {
                    db.templates.push({
                        id: nextId(db),
                        name,
                        to,
                        body
                    });
                }
            });

            STATE.editingId = null;
            STATE.message = null;

            toast('Шаблон збережено');
            renderMessages(el);
        },

        async deleteTemplate(button) {
            const id = templates.find(t =>
                String(t.id) === button.dataset.id
            )?.id;

            if (id == null) return;

            const template = templates.find(t => t.id === id);

            if (!await askConfirm(
                `Видалити шаблон «${template.name}»?`,
                'Видалити'
            )) {
                return;
            }

            store.update(db => {
                db.templates = db.templates.filter(t => t.id !== id);
            });

            if (STATE.templateId === id) {
                STATE.templateId = getTemplates()[0]?.id ?? null;
            }

            STATE.message = null;
            STATE.editingId = null;

            toast('Шаблон видалено');
            renderMessages(el);
        }
    });

    el.querySelector('#msgStudent').onchange = e => {
        STATE.studentId = Number(e.target.value);
        STATE.greeting = '';
        STATE.message = null;
        renderMessages(el);
    };

    el.querySelector('#msgTemplate').onchange = e => {
        STATE.templateId = e.target.value;
        STATE.message = null;
        renderMessages(el);
    };

    el.querySelector('#msgDate').onchange = e => {
        if (!e.target.value) return;

        STATE.asOf = e.target.value;
        STATE.message = null;
        renderMessages(el);
    };

    el.querySelector('#msgGreeting').onchange = e => {
        STATE.greeting = e.target.value.trim();
        STATE.message = null;
        renderMessages(el);
    };

    el.querySelector('#msgSignature').onchange = e => {
        STATE.signature = e.target.value.trim();
        STATE.message = null;
        renderMessages(el);
    };

    el.querySelector('#msgText').oninput = e => {
        STATE.message = e.target.value;

        const sms = el.querySelector('[data-act="openSms"]');
        if (sms) {
            sms.href = `sms:${smsPhone}?body=${encodeURIComponent(STATE.message)}`;
        }
    };
}