import { html, mount } from '../core/html.js';
import * as store from '../core/store.js';
import { priceSettings } from '../domain/pricing.js';

const LIM = {
    hourlyRate: [0, 1000000, false],
    taxPct: [0, 99, false],
    priceN: [1, 500, true],
    roundStep: [0, 1000, false],
    autoDays: [7, 730, true]
};

const PRICE_FIELDS = [
    [
        'hourlyRate',
        'Бажана чиста оплата праці, грн/год',
        'Скільки ви хочете заробляти за годину після податків.'
    ],
    [
        'taxPct',
        'Податок, % від доходу',
        'Одна ставка для розрахунку. Фіксовані платежі можна внести як витрати.'
    ],
    [
        'priceN',
        'Розподіляти вартість матеріалів на ближчі N занять',
        'Матеріал входить у ціну протягом заданої кількості занять.'
    ],
    [
        'roundStep',
        'Заокруглювати ціну вгору до, грн',
        'Наприклад, 10: 380,12 стане 390. Нуль вимикає заокруглення.'
    ],
    [
        'autoDays',
        'Період для автоматичних розрахунків, днів',
        'Підготовка, накладні витрати й частка пропусків беруться з цього періоду.'
    ]
];

function saveSetting(key, value) {
    store.update(db => {
        db.settings[key] = value;
    });
}

export function renderSettings(el) {
    const db = store.get();
    const st = db.settings;
    const P = priceSettings(db);

    mount(el, html`
    <div class="pwrap">
      <div style="margin:14px 0 20px">
        <h2 style="margin:0">Налаштування системи</h2>
        <p class="muted">
          Персональні дані, правила роботи, оплата та параметри ціноутворення.
        </p>
      </div>

      <div class="card">
        <h3>Профіль репетитора</h3>

        <label for="sTutorName">Ім'я або назва профілю</label>
        <input
          id="sTutorName"
          type="text"
          value="${st.tutorName || ''}"
          placeholder="Наприклад, Марія Коваленко"
        >

        <label for="sTutorPhone">Контактний телефон</label>
        <input
          id="sTutorPhone"
          type="tel"
          value="${st.tutorPhone || ''}"
          placeholder="+380..."
        >

        <label for="sSignature">Підпис у повідомленнях</label>
        <input
          id="sSignature"
          type="text"
          value="${st.signature || ''}"
          placeholder="Ваш репетитор"
        >

        <label for="sGreeting">Стандартне звертання</label>
        <input
          id="sGreeting"
          type="text"
          value="${st.defaultGreeting || ''}"
          placeholder="Наприклад, пані Олено"
        >

        <p class="muted">
          Ці дані можна використовувати під час формування повідомлень учням
          та їхнім батькам.
        </p>
      </div>

      <div class="card" style="margin-top:16px">
        <h3>Оплата</h3>

        <label for="sChg">Пропуск учня за замовчуванням</label>
        <select id="sChg">
          <option value="no" ${st.chargeMissed ? '' : 'selected'}>
            Не списувати
          </option>
          <option value="yes" ${st.chargeMissed ? 'selected' : ''}>
            Списувати як проведене
          </option>
        </select>

        <p class="muted">
          Діє, якщо в учня чи в самому занятті не вказано інше.
          Перенесене й скасоване заняття, а також пропуск викладача
          не списуються ніколи.
        </p>

        <label for="sGrace">Строк оплати, днів</label>
        <input
          id="sGrace"
          type="number"
          min="0"
          step="1"
          value="${st.graceDays}"
        >

        <p class="muted">
          Скільки днів після заняття оплата вважається вчасною.
          Для пакета відлік ведеться від першого заняття пакета.
        </p>
      </div>

      <div class="card" style="margin-top:16px">
        <h3>Ціноутворення</h3>

        ${PRICE_FIELDS.map(([key, label, hint]) => html`
          <div style="margin-top:14px">
            <label for="price-${key}">${label}</label>
            <input
              id="price-${key}"
              type="number"
              step="any"
              class="pset"
              data-k="${key}"
              value="${P[key]}"
            >
            <p class="muted">${hint}</p>
          </div>
        `)}
      </div>

      <div class="card" style="margin-top:16px">
        <h3>Дані застосунку</h3>
        <p class="muted">
          Дані учнів, занять, оплат, матеріалів і шаблонів зберігаються
          у файлі застосунку на Google Диску. Для створення резервної копії
          скористайтеся кнопкою «Експорт» у верхній панелі.
        </p>
      </div>
    </div>
  `);

    el.querySelector('#sTutorName').onchange = e =>
        saveSetting('tutorName', e.target.value.trim());

    el.querySelector('#sTutorPhone').onchange = e =>
        saveSetting('tutorPhone', e.target.value.trim());

    el.querySelector('#sSignature').onchange = e =>
        saveSetting('signature', e.target.value.trim());

    el.querySelector('#sGreeting').onchange = e =>
        saveSetting('defaultGreeting', e.target.value.trim());

    el.querySelector('#sChg').onchange = e =>
        saveSetting('chargeMissed', e.target.value === 'yes');

    el.querySelector('#sGrace').onchange = e => {
        const n = Math.max(0, Math.round(Number(e.target.value) || 0));
        e.target.value = n;
        saveSetting('graceDays', n);
    };

    el.querySelectorAll('.pset').forEach(input => {
        input.onchange = () => {
            const key = input.dataset.k;
            const [min, max, integer] = LIM[key];

            let value = Number(input.value);

            if (!Number.isFinite(value)) {
                value = P[key];
            }

            value = Math.min(
                max,
                Math.max(min, integer ? Math.round(value) : value)
            );

            input.value = value;
            saveSetting(key, value);
        };
    });
}